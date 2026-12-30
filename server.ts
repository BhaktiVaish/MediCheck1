import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import QRCode from 'qrcode';
import { ZipArchive } from 'archiver';
import { db, initDatabase, hashPassword, verifyPassword, logAudit, UPLOAD_DIR } from './server/db.ts';
import {
  requireAuth,
  requireRole,
  attachOptionalUser,
  signToken,
  type AuthedRequest,
  type UserRole,
} from './server/auth.ts';
import { analyzeBatchWithAI, type BatchContext, type TestResultRow } from './server/analysis.ts';
import { generateReportPdfBuffer } from './server/pdf.ts';
import { getFlaskProjectFiles } from './server/flaskBundle.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Minimal security headers without blocking iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Safe image upload configuration
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const EXT_MAP: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = EXT_MAP[file.mimetype] || '.bin';
    cb(null, `med-${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error('Only PNG, JPEG, or WebP medicine images are allowed (max 2 MB).'));
      return;
    }
    cb(null, true);
  },
});

function getBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${host}`;
}

function generateVerificationId(batchNumber: string): string {
  const clean = batchNumber.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase();
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `VRF-${clean}-${rand}`;
}

function generateReportUid(): string {
  const year = new Date().getUTCFullYear();
  const row = db.prepare('SELECT COUNT(*) as c FROM reports').get() as { c: number };
  const seq = String(row.c + 1).padStart(4, '0');
  const suffix = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `MC-RPT-${year}-${seq}${suffix}`;
}

function computeDaysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T12:00:00Z`).getTime();
  const now = Date.now();
  return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
}

function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  return !Number.isNaN(new Date(`${val}T00:00:00Z`).getTime());
}

function isValidEmail(val: unknown): val is string {
  return typeof val === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

// Serve uploaded medicine images with strict path traversal protection
app.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  res.sendFile(resolved);
});

// Serve ready-made MediCheck HD walkthrough video with HTTP Range support & download mode
app.get('/api/demo-video', (req, res) => {
  const videoPath = path.resolve(UPLOAD_DIR, 'medicheck-demo.mp4');
  if (!videoPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(videoPath)) {
    res.status(404).json({ error: 'Demo video is not available.' });
    return;
  }

  const stat = fs.statSync(videoPath);
  const totalSize = stat.size;
  const isDownload = req.query.download === '1';

  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (isDownload) {
    res.setHeader('Content-Disposition', 'attachment; filename="MediCheck-Demo-Video.mp4"');
  } else {
    res.setHeader('Content-Disposition', 'inline; filename="MediCheck-Demo-Video.mp4"');
  }

  const range = req.headers.range;
  if (range && !isDownload) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= totalSize) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(videoPath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(totalSize));
  fs.createReadStream(videoPath).pipe(res);
});

// ==================== HEALTH & META ====================
app.get('/api/health', (_req, res) => {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  res.json({
    status: 'ok',
    database: 'SQLite (node:sqlite)',
    aiConfigured: hasGemini,
    flaskRuntimeAvailable: false,
    timestamp: new Date().toISOString(),
  });
});

// ==================== PUBLIC CONTACT ====================
app.post('/api/contact', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const organization = typeof req.body?.organization === 'string' ? req.body.organization.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (name.length < 2 || !isValidEmail(email) || message.length < 10) {
    res.status(400).json({ error: 'Please provide your name, a valid email, and a message of at least 10 characters.' });
    return;
  }

  db.prepare(`
    INSERT INTO contact_messages (name, email, organization, message)
    VALUES (?, ?, ?, ?)
  `).run(name, email, organization, message);

  logAudit({
    userId: null,
    userName: name,
    userRole: 'Public',
    action: 'CONTACT_SUBMITTED',
    entityType: 'contact',
    details: `Inquiry received from ${email}${organization ? ` (${organization})` : ''}.`,
  });

  res.status(201).json({ message: 'Thank you. Your inquiry has been recorded.' });
});

// ==================== PUBLIC QR VERIFICATION ====================
app.get('/api/verify/:verificationId', (req, res) => {
  const code = req.params.verificationId.trim().toUpperCase();
  if (!code || code.length > 64) {
    res.status(400).json({ error: 'Invalid verification ID.' });
    return;
  }

  const batch = db.prepare(`
    SELECT b.id, b.batch_number, b.manufacturing_date, b.expiry_date, b.status, b.verification_id,
           m.name as medicine_name, m.manufacturer, m.category
    FROM batches b
    JOIN medicines m ON m.id = b.medicine_id
    WHERE UPPER(b.verification_id) = ? OR UPPER(b.batch_number) = ?
    LIMIT 1
  `).get(code, code) as {
    id: number;
    batch_number: string;
    manufacturing_date: string;
    expiry_date: string;
    status: string;
    verification_id: string;
    medicine_name: string;
    manufacturer: string;
    category: string;
  } | undefined;

  if (!batch) {
    res.status(404).json({ error: 'No matching batch or verification record was found for that ID.' });
    return;
  }

  const tests = db.prepare(`
    SELECT parameter_name, status, test_date
    FROM test_results
    WHERE batch_id = ?
    ORDER BY test_date DESC, id DESC
  `).all(batch.id) as Array<{ parameter_name: string; status: string; test_date: string }>;

  const report = db.prepare(`
    SELECT report_uid, overall_status, summary, created_at
    FROM reports
    WHERE batch_id = ?
    ORDER BY id DESC
    LIMIT 1
  `).get(batch.id) as { report_uid: string; overall_status: string; summary: string; created_at: string } | undefined;

  const recall = db.prepare(`
    SELECT severity, status, issued_date, reason
    FROM recalls
    WHERE batch_id = ? AND status = 'Active'
    ORDER BY id DESC
    LIMIT 1
  `).get(batch.id) as { severity: string; status: string; issued_date: string; reason: string } | undefined;

  const passCount = tests.filter((t) => t.status === 'PASS').length;
  const failCount = tests.filter((t) => t.status === 'FAIL').length;
  const daysToExpiry = computeDaysUntil(batch.expiry_date);

  // Strictly expose ONLY public-safe information (no user emails, IDs, or private notes)
  res.json({
    verificationId: batch.verification_id,
    medicineName: batch.medicine_name,
    manufacturer: batch.manufacturer,
    category: batch.category,
    batchNumber: batch.batch_number,
    manufacturingDate: batch.manufacturing_date,
    expiryDate: batch.expiry_date,
    daysToExpiry,
    batchStatus: daysToExpiry < 0 && batch.status === 'Active' ? 'Expired' : batch.status,
    testSummary: {
      totalRecorded: tests.length,
      passed: passCount,
      failed: failCount,
      parameters: tests.map((t) => ({ name: t.parameter_name, status: t.status, testDate: t.test_date })),
    },
    report: report
      ? {
          reportUid: report.report_uid,
          overallStatus: report.overall_status,
          summary: report.summary,
          issuedAt: report.created_at,
        }
      : null,
    activeRecall: recall ?? null,
    disclaimer: 'Public verification reflects software-recorded screening data only and does not certify physical drug authenticity or regulatory approval.',
  });
});

app.get('/api/qr/:verificationId', async (req, res) => {
  const code = req.params.verificationId.trim();
  if (!code || code.length > 64) {
    res.status(400).json({ error: 'Invalid verification ID.' });
    return;
  }
  const verifyUrl = `${getBaseUrl(req)}/verify/${encodeURIComponent(code)}`;
  try {
    const dataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 280,
      margin: 1,
      color: { dark: '#142B3B', light: '#FFFFFF' },
    });
    res.json({ verificationId: code, verifyUrl, dataUrl });
  } catch {
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

// ==================== FLASK PROJECT BUNDLE ====================
app.get('/api/flask-project/files', (_req, res) => {
  res.json({ files: getFlaskProjectFiles() });
});

app.get('/api/flask-project/download', attachOptionalUser, (req: AuthedRequest, res) => {
  const files = getFlaskProjectFiles();
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="MediCheck-Flask-Project.zip"');

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (err: Error) => {
    if (!res.headersSent) res.status(500).json({ error: err.message });
  });
  archive.pipe(res);
  for (const file of files) {
    archive.append(file.content, { name: file.path });
  }
  void archive.finalize();

  logAudit({
    userId: req.user?.id ?? null,
    userName: req.user?.full_name ?? 'Guest Reviewer',
    userRole: req.user?.role ?? 'Public',
    action: 'FLASK_BUNDLE_DOWNLOADED',
    entityType: 'system',
    details: 'Downloaded complete MediCheck Python Flask + SQLite source package.',
  });
});

// ==================== AUTHENTICATION ====================
app.get('/api/auth/status', (_req, res) => {
  const row = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'Admin'").get() as { c: number };
  const passcodeConfigured = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
  res.json({
    hasAdmin: row.c > 0,
    passcodeRequired: passcodeConfigured && row.c === 0,
  });
});

app.post('/api/auth/claim-admin', (req, res) => {
  const existing = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'Admin'").get() as { c: number };
  if (existing.c > 0) {
    res.status(409).json({ error: 'An Administrator account has already been initialized. Please sign in.' });
    return;
  }

  const configuredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
  if (configuredPasscode) {
    const provided = typeof req.body?.bootstrapPasscode === 'string' ? req.body.bootstrapPasscode : '';
    const a = Buffer.from(provided);
    const b = Buffer.from(configuredPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Invalid administrator setup passcode.' });
      return;
    }
  }

  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (fullName.length < 2 || !isValidEmail(email) || password.length < 8) {
    res.status(400).json({ error: 'Provide full name, valid email, and password (minimum 8 characters).' });
    return;
  }

  const dup = db.prepare('SELECT 1 FROM users WHERE email = ?').get(email);
  if (dup) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const hash = hashPassword(password);
  const info = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role)
    VALUES (?, ?, ?, 'Admin')
  `).run(fullName, email, hash);

  const userId = Number(info.lastInsertRowid);
  const token = signToken(userId, true);

  logAudit({
    userId,
    userName: fullName,
    userRole: 'Admin',
    action: 'ADMIN_CLAIMED',
    entityType: 'user',
    entityId: String(userId),
    details: `Initial Administrator account created for ${email}.`,
  });

  res.status(201).json({
    token,
    user: { id: userId, full_name: fullName, email, role: 'Admin' },
  });
});

app.post('/api/auth/register', (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const requestedRole = typeof req.body?.role === 'string' ? req.body.role : 'Public Viewer';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const dup = db.prepare('SELECT 1 FROM users WHERE email = ?').get(email);
  if (dup) {
    res.status(409).json({ error: 'An account with this email is already registered.' });
    return;
  }

  const existingAdmin = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'Admin'").get() as { c: number };
  let role: UserRole = 'Public Viewer';
  if (requestedRole === 'Laboratory Staff') {
    role = 'Laboratory Staff';
  } else if (requestedRole === 'Admin') {
    if (existingAdmin.c === 0 && !process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim()) {
      role = 'Admin';
    } else {
      res.status(403).json({
        error: 'Administrator accounts can only be claimed during initial setup or provisioned by an existing Admin. Please register as Laboratory Staff or Public Viewer.',
      });
      return;
    }
  }

  const hash = hashPassword(password);
  const info = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role)
    VALUES (?, ?, ?, ?)
  `).run(fullName, email, hash, role);

  const userId = Number(info.lastInsertRowid);
  const token = signToken(userId, false);

  logAudit({
    userId,
    userName: fullName,
    userRole: role,
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: String(userId),
    details: `Registered new ${role} account (${email}).`,
  });

  res.status(201).json({
    token,
    user: { id: userId, full_name: fullName, email, role },
  });
});

app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const remember = Boolean(req.body?.remember);

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ error: 'Please enter both email and password.' });
    return;
  }

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as {
    id: number;
    full_name: string;
    email: string;
    password_hash: string;
    role: UserRole;
  } | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }

  const token = signToken(row.id, remember);

  logAudit({
    userId: row.id,
    userName: row.full_name,
    userRole: row.role,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: String(row.id),
    details: `Signed in (${remember ? 'extended session' : 'standard session'}).`,
  });

  res.json({
    token,
    user: {
      id: row.id,
      full_name: row.full_name,
      email: row.email,
      role: row.role,
    },
  });
});

app.post('/api/auth/logout', attachOptionalUser, (req: AuthedRequest, res) => {
  if (req.user) {
    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'USER_LOGOUT',
      entityType: 'user',
      entityId: String(req.user.id),
      details: 'User signed out.',
    });
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Enter a valid registered email address.' });
    return;
  }
  const user = db.prepare('SELECT id, full_name, role FROM users WHERE email = ?').get(email) as { id: number; full_name: string; role: string } | undefined;
  let demoResetCode: string | undefined;
  if (user) {
    const rawCode = crypto.randomBytes(6).toString('hex').toUpperCase();
    const tokenHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(user.id, tokenHash, expiresAt);
    demoResetCode = rawCode;
    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'user',
      entityId: String(user.id),
      details: 'Generated single-use password reset verification code.',
    });
  }
  res.json({
    message: 'If the email is registered, a single-use reset code has been generated.',
    // Returned strictly because no external SMTP mail server is configured in this demo environment
    ...(demoResetCode ? { demoNote: 'Local preview mode (no SMTP configured)', resetCode: demoResetCode } : {}),
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!isValidEmail(email) || !code || newPassword.length < 8) {
    res.status(400).json({ error: 'Provide email, reset code, and a new password (min 8 chars).' });
    return;
  }

  const user = db.prepare('SELECT id, full_name, role FROM users WHERE email = ?').get(email) as { id: number; full_name: string; role: string } | undefined;
  if (!user) {
    res.status(400).json({ error: 'Invalid email or reset code.' });
    return;
  }

  const tokenHash = crypto.createHash('sha256').update(code).digest('hex');
  const reset = db.prepare(`
    SELECT id, expires_at, used FROM password_resets
    WHERE user_id = ? AND token_hash = ?
    ORDER BY id DESC LIMIT 1
  `).get(user.id, tokenHash) as { id: number; expires_at: string; used: number } | undefined;

  if (!reset || reset.used === 1 || new Date(reset.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Reset code is invalid or expired.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
  db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(reset.id);

  logAudit({
    userId: user.id,
    userName: user.full_name,
    userRole: user.role,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'user',
    entityId: String(user.id),
    details: 'Password updated via reset verification code.',
  });

  res.json({ message: 'Your password has been updated. You can now sign in.' });
});

// ==================== DASHBOARD ====================
app.get('/api/dashboard', requireAuth, (_req, res) => {
  const totalMedicines = (db.prepare('SELECT COUNT(*) as c FROM medicines').get() as { c: number }).c;
  const totalBatches = (db.prepare('SELECT COUNT(*) as c FROM batches').get() as { c: number }).c;
  const testedMedicines = (db.prepare('SELECT COUNT(DISTINCT b.medicine_id) as c FROM test_results tr JOIN batches b ON b.id = tr.batch_id').get() as { c: number }).c;
  const pendingBatches = (db.prepare('SELECT COUNT(*) as c FROM batches b WHERE NOT EXISTS (SELECT 1 FROM test_results tr WHERE tr.batch_id = b.id)').get() as { c: number }).c;
  const failedTests = (db.prepare("SELECT COUNT(*) as c FROM test_results WHERE status = 'FAIL'").get() as { c: number }).c;
  const passedTests = (db.prepare("SELECT COUNT(*) as c FROM test_results WHERE status = 'PASS'").get() as { c: number }).c;
  const totalReports = (db.prepare('SELECT COUNT(*) as c FROM reports').get() as { c: number }).c;

  // Monthly activity (last 6 months dynamically from test_results)
  const monthlyRows = db.prepare(`
    SELECT strftime('%Y-%m', test_date) as month,
           SUM(CASE WHEN status = 'PASS' THEN 1 ELSE 0 END) as pass_count,
           SUM(CASE WHEN status = 'FAIL' THEN 1 ELSE 0 END) as fail_count,
           COUNT(*) as total
    FROM test_results
    GROUP BY month
    ORDER BY month ASC
    LIMIT 12
  `).all() as Array<{ month: string; pass_count: number; fail_count: number; total: number }>;

  const recentTests = db.prepare(`
    SELECT tr.id, tr.parameter_name, tr.measured_value, tr.measured_text, tr.unit, tr.status, tr.test_date,
           b.batch_number, b.id as batch_id, m.name as medicine_name
    FROM test_results tr
    JOIN batches b ON b.id = tr.batch_id
    JOIN medicines m ON m.id = b.medicine_id
    ORDER BY tr.test_date DESC, tr.id DESC
    LIMIT 8
  `).all();

  const recentReports = db.prepare(`
    SELECT r.id, r.report_uid, r.verification_id, r.overall_status, r.created_at, r.ai_engine,
           b.batch_number, m.name as medicine_name
    FROM reports r
    JOIN batches b ON b.id = r.batch_id
    JOIN medicines m ON m.id = b.medicine_id
    ORDER BY r.id DESC
    LIMIT 5
  `).all();

  const activity = db.prepare(`
    SELECT id, user_name, user_role, action, entity_type, details, created_at
    FROM audit_logs
    ORDER BY id DESC
    LIMIT 8
  `).all();

  const notifications = db.prepare(`
    SELECT id, title, message, severity, is_read, related_batch_id, created_at
    FROM notifications
    ORDER BY is_read ASC, id DESC
    LIMIT 6
  `).all();

  res.json({
    kpis: {
      totalMedicines,
      totalBatches,
      testedMedicines,
      pendingTests: pendingBatches,
      failedTests,
      passedTests,
      totalReports,
    },
    monthlyTesting: monthlyRows,
    recentTests,
    recentReports,
    activity,
    notifications,
  });
});

// ==================== MEDICINES & BATCHES ====================
app.get('/api/medicines', requireAuth, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const expiryFilter = typeof req.query.expiry === 'string' ? req.query.expiry.trim() : '';

  const medicines = db.prepare(`
    SELECT m.*,
           COUNT(DISTINCT b.id) as batch_count,
           (SELECT b2.batch_number FROM batches b2 WHERE b2.medicine_id = m.id ORDER BY b2.id DESC LIMIT 1) as latest_batch,
           (SELECT b2.expiry_date FROM batches b2 WHERE b2.medicine_id = m.id ORDER BY b2.expiry_date ASC LIMIT 1) as earliest_expiry,
           (SELECT b2.status FROM batches b2 WHERE b2.medicine_id = m.id ORDER BY b2.id DESC LIMIT 1) as latest_status
    FROM medicines m
    LEFT JOIN batches b ON b.medicine_id = m.id
    WHERE (? = '' OR m.name LIKE ? OR m.manufacturer LIKE ? OR EXISTS (
      SELECT 1 FROM batches bx WHERE bx.medicine_id = m.id AND bx.batch_number LIKE ?
    ))
    AND (? = '' OR m.category = ?)
    GROUP BY m.id
    ORDER BY m.id DESC
  `).all(q, `%${q}%`, `%${q}%`, `%${q}%`, category, category) as Array<Record<string, unknown>>;

  const enriched = medicines
    .map((m) => {
      const earliest = typeof m.earliest_expiry === 'string' ? m.earliest_expiry : null;
      const days = earliest ? computeDaysUntil(earliest) : null;
      return { ...m, days_to_earliest_expiry: days };
    })
    .filter((m) => {
      if (!expiryFilter) return true;
      const d = m.days_to_earliest_expiry;
      if (expiryFilter === 'expired') return d !== null && d < 0;
      if (expiryFilter === '30d') return d !== null && d >= 0 && d <= 30;
      if (expiryFilter === '60d') return d !== null && d >= 0 && d <= 60;
      if (expiryFilter === 'active') return d === null || d > 60;
      return true;
    });

  const categories = db.prepare('SELECT DISTINCT category FROM medicines ORDER BY category').all() as Array<{ category: string }>;

  res.json({ medicines: enriched, categories: categories.map((c) => c.category) });
});

app.get('/api/medicines/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }

  const medicine = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id);
  if (!medicine) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const batches = db.prepare(`
    SELECT b.*,
           COUNT(tr.id) as test_count,
           SUM(CASE WHEN tr.status = 'FAIL' THEN 1 ELSE 0 END) as fail_count,
           SUM(CASE WHEN tr.status = 'PASS' THEN 1 ELSE 0 END) as pass_count,
           (SELECT r.report_uid FROM reports r WHERE r.batch_id = b.id ORDER BY r.id DESC LIMIT 1) as latest_report_uid,
           (SELECT r.id FROM reports r WHERE r.batch_id = b.id ORDER BY r.id DESC LIMIT 1) as latest_report_id
    FROM batches b
    LEFT JOIN test_results tr ON tr.batch_id = b.id
    WHERE b.medicine_id = ?
    GROUP BY b.id
    ORDER BY b.id DESC
  `).all(id) as Array<Record<string, unknown>>;

  res.json({
    medicine,
    batches: batches.map((b) => ({
      ...b,
      days_to_expiry: computeDaysUntil(String(b.expiry_date)),
    })),
  });
});

app.post('/api/medicines', requireAuth, requireRole('Admin', 'Laboratory Staff'), upload.single('image'), (req: AuthedRequest, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const manufacturer = typeof req.body?.manufacturer === 'string' ? req.body.manufacturer.trim() : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
  const batchNumber = typeof req.body?.batchNumber === 'string' ? req.body.batchNumber.trim().toUpperCase() : '';
  const mfgDate = req.body?.manufacturingDate;
  const expDate = req.body?.expiryDate;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const qty = Math.max(1, Number(req.body?.quantityUnits) || 1000);

  if (name.length < 2 || manufacturer.length < 2 || category.length < 2 || batchNumber.length < 3) {
    res.status(400).json({ error: 'Medicine name, manufacturer, category, and batch number are required.' });
    return;
  }
  if (!isValidIsoDate(mfgDate) || !isValidIsoDate(expDate)) {
    res.status(400).json({ error: 'Valid manufacturing and expiry dates (YYYY-MM-DD) are required.' });
    return;
  }
  if (expDate <= mfgDate) {
    res.status(400).json({ error: 'Expiry date must be later than manufacturing date.' });
    return;
  }

  const dup = db.prepare('SELECT 1 FROM batches WHERE UPPER(batch_number) = ?').get(batchNumber);
  if (dup) {
    res.status(409).json({ error: `Batch number "${batchNumber}" is already registered. Duplicate batch numbers are not allowed.` });
    return;
  }

  const imagePath = req.file ? `/uploads/${req.file.filename}` : '';
  const verifyId = generateVerificationId(batchNumber);

  const medInfo = db.prepare(`
    INSERT INTO medicines (name, manufacturer, category, description, image_path, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(name, manufacturer, category, description, imagePath, req.user!.id);

  const medicineId = Number(medInfo.lastInsertRowid);
  const initialStatus = computeDaysUntil(expDate) < 0 ? 'Expired' : 'Active';

  const batchInfo = db.prepare(`
    INSERT INTO batches (medicine_id, batch_number, manufacturing_date, expiry_date, quantity_units, status, verification_id, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(medicineId, batchNumber, mfgDate, expDate, qty, initialStatus, verifyId, req.user!.id);

  const batchId = Number(batchInfo.lastInsertRowid);

  db.prepare(`
    INSERT INTO notifications (title, message, severity, related_batch_id)
    VALUES (?, ?, 'info', ?)
  `).run(`Pending Test: ${batchNumber}`, `${name} batch ${batchNumber} was registered and awaits parameter screening.`, batchId);

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'MEDICINE_REGISTERED',
    entityType: 'medicine',
    entityId: batchNumber,
    details: `Registered ${name} (${manufacturer}) with batch ${batchNumber}.`,
  });

  res.status(201).json({ id: medicineId, batchId, verificationId: verifyId });
});

app.put('/api/medicines/:id', requireAuth, requireRole('Admin', 'Laboratory Staff'), upload.single('image'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id) as { id: number; name: string; image_path: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const manufacturer = typeof req.body?.manufacturer === 'string' ? req.body.manufacturer.trim() : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

  if (name.length < 2 || manufacturer.length < 2 || category.length < 2) {
    res.status(400).json({ error: 'Name, manufacturer, and category are required.' });
    return;
  }

  const imagePath = req.file ? `/uploads/${req.file.filename}` : existing.image_path;

  db.prepare(`
    UPDATE medicines
    SET name = ?, manufacturer = ?, category = ?, description = ?, image_path = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(name, manufacturer, category, description, imagePath, id);

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'MEDICINE_UPDATED',
    entityType: 'medicine',
    entityId: String(id),
    details: `Updated medicine record: ${name} (${category}).`,
  });

  res.json({ ok: true });
});

app.delete('/api/medicines/:id', requireAuth, requireRole('Admin'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, name FROM medicines WHERE id = ?').get(id) as { id: number; name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  db.prepare('DELETE FROM medicines WHERE id = ?').run(id);

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'MEDICINE_DELETED',
    entityType: 'medicine',
    entityId: String(id),
    details: `Deleted medicine "${existing.name}" and associated batches/results.`,
  });

  res.json({ ok: true });
});

app.post('/api/medicines/:id/batches', requireAuth, requireRole('Admin', 'Laboratory Staff'), (req: AuthedRequest, res) => {
  const medicineId = Number(req.params.id);
  const med = db.prepare('SELECT id, name FROM medicines WHERE id = ?').get(medicineId) as { id: number; name: string } | undefined;
  if (!med) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const batchNumber = typeof req.body?.batchNumber === 'string' ? req.body.batchNumber.trim().toUpperCase() : '';
  const mfgDate = req.body?.manufacturingDate;
  const expDate = req.body?.expiryDate;
  const qty = Math.max(1, Number(req.body?.quantityUnits) || 1000);

  if (batchNumber.length < 3 || !isValidIsoDate(mfgDate) || !isValidIsoDate(expDate) || expDate <= mfgDate) {
    res.status(400).json({ error: 'Provide valid batch number and dates (expiry must follow manufacturing date).' });
    return;
  }

  const dup = db.prepare('SELECT 1 FROM batches WHERE UPPER(batch_number) = ?').get(batchNumber);
  if (dup) {
    res.status(409).json({ error: `Duplicate batch number "${batchNumber}".` });
    return;
  }

  const verifyId = generateVerificationId(batchNumber);
  const status = computeDaysUntil(expDate) < 0 ? 'Expired' : 'Active';

  const info = db.prepare(`
    INSERT INTO batches (medicine_id, batch_number, manufacturing_date, expiry_date, quantity_units, status, verification_id, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(medicineId, batchNumber, mfgDate, expDate, qty, status, verifyId, req.user!.id);

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'BATCH_REGISTERED',
    entityType: 'batch',
    entityId: batchNumber,
    details: `Added batch ${batchNumber} for ${med.name}.`,
  });

  res.status(201).json({ id: Number(info.lastInsertRowid), verificationId: verifyId });
});

app.get('/api/batches', requireAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT b.*, m.name as medicine_name, m.manufacturer, m.category,
           COUNT(tr.id) as test_count,
           SUM(CASE WHEN tr.status = 'FAIL' THEN 1 ELSE 0 END) as fail_count,
           SUM(CASE WHEN tr.status = 'PASS' THEN 1 ELSE 0 END) as pass_count
    FROM batches b
    JOIN medicines m ON m.id = b.medicine_id
    LEFT JOIN test_results tr ON tr.batch_id = b.id
    GROUP BY b.id
    ORDER BY b.id DESC
  `).all() as Array<Record<string, unknown>>;

  res.json({
    batches: rows.map((b) => ({
      ...b,
      days_to_expiry: computeDaysUntil(String(b.expiry_date)),
    })),
  });
});

// ==================== TESTING PARAMETERS & RESULTS ====================
app.get('/api/parameters', requireAuth, (_req, res) => {
  const parameters = db.prepare('SELECT * FROM testing_parameters ORDER BY id ASC').all();
  res.json({ parameters });
});

app.get('/api/tests', requireAuth, (req, res) => {
  const batchId = req.query.batchId ? Number(req.query.batchId) : null;
  const rows = batchId
    ? db.prepare(`
        SELECT tr.*, b.batch_number, m.name as medicine_name, u.full_name as tested_by_name
        FROM test_results tr
        JOIN batches b ON b.id = tr.batch_id
        JOIN medicines m ON m.id = b.medicine_id
        LEFT JOIN users u ON u.id = tr.tested_by
        WHERE tr.batch_id = ?
        ORDER BY tr.test_date DESC, tr.id DESC
      `).all(batchId)
    : db.prepare(`
        SELECT tr.*, b.batch_number, m.name as medicine_name, u.full_name as tested_by_name
        FROM test_results tr
        JOIN batches b ON b.id = tr.batch_id
        JOIN medicines m ON m.id = b.medicine_id
        LEFT JOIN users u ON u.id = tr.tested_by
        ORDER BY tr.test_date DESC, tr.id DESC
        LIMIT 100
      `).all();

  res.json({ tests: rows });
});

app.post('/api/tests', requireAuth, requireRole('Admin', 'Laboratory Staff'), (req: AuthedRequest, res) => {
  const batchId = Number(req.body?.batchId);
  const parameterId = req.body?.parameterId ? Number(req.body.parameterId) : null;
  const parameterName = typeof req.body?.parameterName === 'string' ? req.body.parameterName.trim() : '';
  const unit = typeof req.body?.unit === 'string' ? req.body.unit.trim() : '';
  const testDate = isValidIsoDate(req.body?.testDate) ? req.body.testDate : new Date().toISOString().slice(0, 10);
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
  const isQualitative = unit === 'Grade' || parameterName.toLowerCase() === 'visual inspection';

  const batch = db.prepare(`
    SELECT b.id, b.batch_number, m.name as medicine_name
    FROM batches b JOIN medicines m ON m.id = b.medicine_id
    WHERE b.id = ?
  `).get(batchId) as { id: number; batch_number: string; medicine_name: string } | undefined;

  if (!batch || !parameterName || !unit) {
    res.status(400).json({ error: 'Valid batch, testing parameter, and unit are required.' });
    return;
  }

  let measuredValue: number | null = null;
  let measuredText = '';
  let minLimit: number | null = null;
  let maxLimit: number | null = null;
  let status: 'PASS' | 'FAIL' = 'PASS';
  let explanation = '';

  if (isQualitative) {
    const conforms = req.body?.visualOutcome !== 'Non-conforming';
    measuredValue = conforms ? 1 : 0;
    measuredText = conforms
      ? (typeof req.body?.measuredText === 'string' && req.body.measuredText.trim() ? req.body.measuredText.trim() : 'Conforms')
      : (typeof req.body?.measuredText === 'string' && req.body.measuredText.trim() ? req.body.measuredText.trim() : 'Non-conforming observed');
    minLimit = 1;
    maxLimit = 1;
    status = conforms ? 'PASS' : 'FAIL';
    explanation = conforms
      ? 'Visual appearance conforms to reference inspection criteria (Grade 1).'
      : `Visual inspection flagged non-conforming: ${measuredText}.`;
  } else {
    measuredValue = Number(req.body?.measuredValue);
    minLimit = Number(req.body?.minLimit);
    maxLimit = Number(req.body?.maxLimit);
    if (!Number.isFinite(measuredValue) || !Number.isFinite(minLimit) || !Number.isFinite(maxLimit)) {
      res.status(400).json({ error: 'Measured value, minimum limit, and maximum limit must be valid numbers.' });
      return;
    }
    if (minLimit > maxLimit) {
      res.status(400).json({ error: 'Minimum reference limit cannot exceed maximum limit.' });
      return;
    }
    if (measuredValue < minLimit) {
      status = 'FAIL';
      explanation = `Measured value ${measuredValue.toFixed(2)} ${unit} is ${(minLimit - measuredValue).toFixed(2)} ${unit} below the minimum reference limit (${minLimit.toFixed(2)} ${unit}).`;
    } else if (measuredValue > maxLimit) {
      status = 'FAIL';
      explanation = `Measured value ${measuredValue.toFixed(2)} ${unit} exceeds the maximum reference limit (${maxLimit.toFixed(2)} ${unit}) by ${(measuredValue - maxLimit).toFixed(2)} ${unit}.`;
    } else {
      status = 'PASS';
      const clearance = Math.min(measuredValue - minLimit, maxLimit - measuredValue);
      explanation = `Within reference range (${minLimit.toFixed(2)} – ${maxLimit.toFixed(2)} ${unit}). Nearest limit clearance: ${clearance.toFixed(2)} ${unit}.`;
    }
  }

  const info = db.prepare(`
    INSERT INTO test_results
      (batch_id, parameter_id, parameter_name, measured_value, measured_text, min_limit, max_limit, unit, status, explanation, notes, test_date, tested_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(batchId, parameterId, parameterName, measuredValue, measuredText, minLimit, maxLimit, unit, status, explanation, notes, testDate, req.user!.id);

  if (status === 'FAIL') {
    db.prepare(`
      INSERT INTO notifications (title, message, severity, related_batch_id)
      VALUES (?, ?, 'danger', ?)
    `).run(`Out-of-Range Check: ${batch.batch_number}`, `${parameterName} failed configured limit on ${batch.medicine_name} (${batch.batch_number}).`, batchId);
  }

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'QUALITY_TEST_RECORDED',
    entityType: 'test_result',
    entityId: String(info.lastInsertRowid),
    details: `${batch.batch_number} · ${parameterName}: ${isQualitative ? measuredText : `${measuredValue} ${unit}`} (${status})`,
  });

  res.status(201).json({
    id: Number(info.lastInsertRowid),
    status,
    explanation,
  });
});

app.delete('/api/tests/:id', requireAuth, requireRole('Admin'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, parameter_name FROM test_results WHERE id = ?').get(id) as { id: number; parameter_name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Test record not found.' });
    return;
  }
  db.prepare('DELETE FROM test_results WHERE id = ?').run(id);
  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'QUALITY_TEST_DELETED',
    entityType: 'test_result',
    entityId: String(id),
    details: `Removed test record #${id} (${existing.parameter_name}).`,
  });
  res.json({ ok: true });
});

// ==================== AI-ASSISTED QUALITY ANALYSIS ====================
app.post('/api/analysis/:batchId', requireAuth, async (req: AuthedRequest, res) => {
  const batchId = Number(req.params.batchId);
  const batch = db.prepare(`
    SELECT m.name as medicine_name, m.manufacturer, m.category,
           b.batch_number, b.manufacturing_date, b.expiry_date, b.status, b.verification_id
    FROM batches b
    JOIN medicines m ON m.id = b.medicine_id
    WHERE b.id = ?
  `).get(batchId) as BatchContext | undefined;

  if (!batch) {
    res.status(404).json({ error: 'Batch not found.' });
    return;
  }

  const tests = db.prepare(`
    SELECT id, parameter_name, measured_value, measured_text, min_limit, max_limit, unit, status, explanation, notes, test_date
    FROM test_results
    WHERE batch_id = ?
    ORDER BY test_date ASC, id ASC
  `).all(batchId) as unknown as TestResultRow[];

  const analysis = await analyzeBatchWithAI(batch, tests);

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'AI_ANALYSIS_RUN',
    entityType: 'batch',
    entityId: batch.batch_number,
    details: `Generated ${analysis.engine} decision-support review (Risk: ${analysis.riskLevel}).`,
  });

  res.json({ batch, tests, analysis });
});

// ==================== REPORTS & PDF ====================
app.get('/api/reports', requireAuth, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  const rows = db.prepare(`
    SELECT r.*, b.batch_number, b.manufacturing_date, b.expiry_date,
           m.name as medicine_name, m.manufacturer, m.category,
           COALESCE(u.full_name, 'System Bootstrap') as generated_by_name,
           COALESCE(u.role, 'System') as generated_by_role,
           (SELECT COUNT(*) FROM test_results tr WHERE tr.batch_id = r.batch_id) as test_count
    FROM reports r
    JOIN batches b ON b.id = r.batch_id
    JOIN medicines m ON m.id = b.medicine_id
    LEFT JOIN users u ON u.id = r.generated_by
    WHERE (? = '' OR r.report_uid LIKE ? OR b.batch_number LIKE ? OR m.name LIKE ? OR r.verification_id LIKE ?)
    AND (? = '' OR r.overall_status = ?)
    ORDER BY r.id DESC
  `).all(q, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, status, status);

  res.json({ reports: rows });
});

app.get('/api/reports/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const report = db.prepare(`
    SELECT r.*, b.batch_number, b.manufacturing_date, b.expiry_date, b.status as batch_status, b.quantity_units,
           m.name as medicine_name, m.manufacturer, m.category,
           COALESCE(u.full_name, 'System Bootstrap') as generated_by_name,
           COALESCE(u.role, 'System') as generated_by_role
    FROM reports r
    JOIN batches b ON b.id = r.batch_id
    JOIN medicines m ON m.id = b.medicine_id
    LEFT JOIN users u ON u.id = r.generated_by
    WHERE r.id = ?
  `).get(id) as Record<string, unknown> | undefined;

  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  const tests = db.prepare(`
    SELECT tr.*, COALESCE(u.full_name, 'Laboratory Archive') as tested_by_name
    FROM test_results tr
    LEFT JOIN users u ON u.id = tr.tested_by
    WHERE tr.batch_id = ?
    ORDER BY tr.test_date ASC, tr.id ASC
  `).all(Number(report.batch_id));

  let parsedAnalysis: unknown = null;
  if (typeof report.ai_analysis_json === 'string' && report.ai_analysis_json) {
    try {
      parsedAnalysis = JSON.parse(report.ai_analysis_json);
    } catch {
      parsedAnalysis = null;
    }
  }

  const verifyUrl = `${getBaseUrl(req)}/verify/${encodeURIComponent(String(report.verification_id))}`;
  res.json({ report: { ...report, ai_analysis: parsedAnalysis, verifyUrl }, tests });
});

app.post('/api/reports', requireAuth, requireRole('Admin', 'Laboratory Staff'), async (req: AuthedRequest, res) => {
  const batchId = Number(req.body?.batchId);
  const batch = db.prepare(`
    SELECT b.*, m.name as medicine_name, m.manufacturer, m.category
    FROM batches b
    JOIN medicines m ON m.id = b.medicine_id
    WHERE b.id = ?
  `).get(batchId) as (BatchContext & { id: number }) | undefined;

  if (!batch) {
    res.status(404).json({ error: 'Batch not found.' });
    return;
  }

  const tests = db.prepare(`
    SELECT id, parameter_name, measured_value, measured_text, min_limit, max_limit, unit, status, explanation, notes, test_date
    FROM test_results
    WHERE batch_id = ?
    ORDER BY test_date ASC, id ASC
  `).all(batchId) as unknown as TestResultRow[];

  const hasFail = tests.some((t) => t.status === 'FAIL');
  const overallStatus = tests.length === 0 ? 'PENDING' : hasFail ? 'FAIL' : 'PASS';

  const analysis = await analyzeBatchWithAI(batch, tests);
  const reportUid = generateReportUid();
  // Ensure unique report verification_id (reuse batch verification_id if not yet used in reports, else create report-specific ID)
  const existingVerify = db.prepare('SELECT 1 FROM reports WHERE verification_id = ?').get(batch.verification_id);
  const verificationId = existingVerify ? `${batch.verification_id}-${crypto.randomBytes(1).toString('hex').toUpperCase()}` : batch.verification_id;

  const info = db.prepare(`
    INSERT INTO reports (report_uid, verification_id, batch_id, overall_status, summary, ai_analysis_json, ai_engine, generated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    reportUid,
    verificationId,
    batchId,
    overallStatus,
    analysis.summary,
    JSON.stringify(analysis),
    analysis.engine,
    req.user!.id
  );

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'REPORT_GENERATED',
    entityType: 'report',
    entityId: reportUid,
    details: `Generated report ${reportUid} for ${batch.batch_number} (${overallStatus}).`,
  });

  res.status(201).json({
    id: Number(info.lastInsertRowid),
    reportUid,
    verificationId,
    overallStatus,
  });
});

app.get('/api/reports/:id/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const report = db.prepare(`
    SELECT r.*, b.batch_number, b.manufacturing_date, b.expiry_date, b.status as batch_status, b.quantity_units,
           m.name as medicine_name, m.manufacturer, m.category,
           COALESCE(u.full_name, 'System Bootstrap') as generated_by_name,
           COALESCE(u.role, 'System') as generated_by_role
    FROM reports r
    JOIN batches b ON b.id = r.batch_id
    JOIN medicines m ON m.id = b.medicine_id
    LEFT JOIN users u ON u.id = r.generated_by
    WHERE r.id = ?
  `).get(id) as Record<string, unknown> | undefined;

  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  const tests = db.prepare(`
    SELECT parameter_name, measured_value, measured_text, min_limit, max_limit, unit, status, test_date, notes
    FROM test_results
    WHERE batch_id = ?
    ORDER BY test_date ASC, id ASC
  `).all(Number(report.batch_id)) as Array<{
    parameter_name: string;
    measured_value: number | null;
    measured_text: string;
    min_limit: number | null;
    max_limit: number | null;
    unit: string;
    status: string;
    test_date: string;
    notes: string;
  }>;

  let aiNotes: string[] = [];
  if (typeof report.ai_analysis_json === 'string' && report.ai_analysis_json) {
    try {
      const parsed = JSON.parse(report.ai_analysis_json) as { recommendations?: string[]; anomalies?: string[] };
      aiNotes = [...(parsed.anomalies ?? []), ...(parsed.recommendations ?? [])];
    } catch {
      aiNotes = [];
    }
  }

  const verifyUrl = `${getBaseUrl(req)}/verify/${encodeURIComponent(String(report.verification_id))}`;
  const pdfBuffer = await generateReportPdfBuffer({
    reportUid: String(report.report_uid),
    verificationId: String(report.verification_id),
    verificationUrl: verifyUrl,
    overallStatus: String(report.overall_status),
    summary: String(report.summary),
    aiEngine: String(report.ai_engine),
    createdAt: String(report.created_at),
    generatedByName: String(report.generated_by_name),
    generatedByRole: String(report.generated_by_role),
    medicine: {
      name: String(report.medicine_name),
      manufacturer: String(report.manufacturer),
      category: String(report.category),
    },
    batch: {
      batchNumber: String(report.batch_number),
      manufacturingDate: String(report.manufacturing_date),
      expiryDate: String(report.expiry_date),
      status: String(report.batch_status),
      quantityUnits: Number(report.quantity_units ?? 0),
    },
    tests,
    aiNotes,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${String(report.report_uid)}.pdf"`);
  res.send(pdfBuffer);
});

// ==================== EXPIRY, RECALLS & NOTIFICATIONS ====================
app.get('/api/expiry', requireAuth, (_req, res) => {
  const batches = db.prepare(`
    SELECT b.*, m.name as medicine_name, m.manufacturer, m.category
    FROM batches b
    JOIN medicines m ON m.id = b.medicine_id
    ORDER BY b.expiry_date ASC
  `).all() as Array<Record<string, unknown>>;

  const expired: Array<Record<string, unknown>> = [];
  const expiring30: Array<Record<string, unknown>> = [];
  const expiring60: Array<Record<string, unknown>> = [];
  const active: Array<Record<string, unknown>> = [];

  for (const b of batches) {
    const days = computeDaysUntil(String(b.expiry_date));
    const item = { ...b, days_to_expiry: days };
    if (days < 0) expired.push(item);
    else if (days <= 30) expiring30.push(item);
    else if (days <= 60) expiring60.push(item);
    else active.push(item);
  }

  const recalls = db.prepare(`
    SELECT rc.*, b.batch_number, m.name as medicine_name, m.manufacturer,
           COALESCE(u.full_name, 'System Bootstrap') as issued_by_name
    FROM recalls rc
    JOIN batches b ON b.id = rc.batch_id
    JOIN medicines m ON m.id = b.medicine_id
    LEFT JOIN users u ON u.id = rc.issued_by
    ORDER BY rc.status ASC, rc.id DESC
  `).all();

  res.json({ expired, expiring30, expiring60, active, recalls });
});

app.post('/api/recalls', requireAuth, requireRole('Admin', 'Laboratory Staff'), (req: AuthedRequest, res) => {
  const batchId = Number(req.body?.batchId);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  const severity = req.body?.severity;
  const issuedDate = isValidIsoDate(req.body?.issuedDate) ? req.body.issuedDate : new Date().toISOString().slice(0, 10);

  if (!Number.isInteger(batchId) || reason.length < 10 || !['Class I', 'Class II', 'Class III'].includes(severity)) {
    res.status(400).json({ error: 'Select a batch, recall class, and provide a reason (minimum 10 characters).' });
    return;
  }

  const batch = db.prepare('SELECT b.id, b.batch_number, m.name as medicine_name FROM batches b JOIN medicines m ON m.id = b.medicine_id WHERE b.id = ?').get(batchId) as { id: number; batch_number: string; medicine_name: string } | undefined;
  if (!batch) {
    res.status(404).json({ error: 'Batch not found.' });
    return;
  }

  const info = db.prepare(`
    INSERT INTO recalls (batch_id, reason, severity, status, issued_by, issued_date)
    VALUES (?, ?, ?, 'Active', ?, ?)
  `).run(batchId, reason, severity, req.user!.id, issuedDate);

  db.prepare("UPDATE batches SET status = 'Recalled' WHERE id = ?").run(batchId);
  db.prepare(`
    INSERT INTO notifications (title, message, severity, related_batch_id)
    VALUES (?, ?, 'danger', ?)
  `).run(`${severity} Recall: ${batch.batch_number}`, `${batch.medicine_name} (${batch.batch_number}) recalled: ${reason.slice(0, 120)}`, batchId);

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'RECALL_ISSUED',
    entityType: 'recall',
    entityId: batch.batch_number,
    details: `Issued ${severity} recall for ${batch.batch_number}.`,
  });

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.patch('/api/recalls/:id/resolve', requireAuth, requireRole('Admin'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const rc = db.prepare('SELECT id, batch_id FROM recalls WHERE id = ?').get(id) as { id: number; batch_id: number } | undefined;
  if (!rc) {
    res.status(404).json({ error: 'Recall record not found.' });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  db.prepare("UPDATE recalls SET status = 'Resolved', resolved_date = ? WHERE id = ?").run(today, id);
  db.prepare("UPDATE batches SET status = 'Quarantined' WHERE id = ?").run(rc.batch_id);

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'RECALL_RESOLVED',
    entityType: 'recall',
    entityId: String(id),
    details: `Marked recall #${id} as resolved; batch set to Quarantined.`,
  });

  res.json({ ok: true });
});

app.get('/api/notifications', requireAuth, (_req, res) => {
  const notifications = db.prepare(`
    SELECT * FROM notifications ORDER BY is_read ASC, id DESC LIMIT 30
  `).all();
  res.json({ notifications });
});

app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (_req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1').run();
  res.json({ ok: true });
});

// ==================== ANALYTICS ====================
app.get('/api/analytics', requireAuth, (_req, res) => {
  const totalBatches = (db.prepare('SELECT COUNT(*) as c FROM batches').get() as { c: number }).c;
  const totalTests = (db.prepare('SELECT COUNT(*) as c FROM test_results').get() as { c: number }).c;
  const passCount = (db.prepare("SELECT COUNT(*) as c FROM test_results WHERE status = 'PASS'").get() as { c: number }).c;
  const failCount = (db.prepare("SELECT COUNT(*) as c FROM test_results WHERE status = 'FAIL'").get() as { c: number }).c;
  const totalReports = (db.prepare('SELECT COUNT(*) as c FROM reports').get() as { c: number }).c;

  const monthly = db.prepare(`
    SELECT strftime('%Y-%m', test_date) as month,
           SUM(CASE WHEN status = 'PASS' THEN 1 ELSE 0 END) as pass_count,
           SUM(CASE WHEN status = 'FAIL' THEN 1 ELSE 0 END) as fail_count,
           COUNT(*) as total
    FROM test_results
    GROUP BY month
    ORDER BY month ASC
  `).all();

  const byParameter = db.prepare(`
    SELECT parameter_name,
           SUM(CASE WHEN status = 'PASS' THEN 1 ELSE 0 END) as pass_count,
           SUM(CASE WHEN status = 'FAIL' THEN 1 ELSE 0 END) as fail_count
    FROM test_results
    GROUP BY parameter_name
    ORDER BY (pass_count + fail_count) DESC
  `).all();

  const allBatches = db.prepare('SELECT expiry_date, status FROM batches').all() as Array<{ expiry_date: string; status: string }>;
  const expiryBuckets = { expired: 0, within30: 0, within60: 0, beyond60: 0 };
  for (const b of allBatches) {
    const d = computeDaysUntil(b.expiry_date);
    if (d < 0) expiryBuckets.expired++;
    else if (d <= 30) expiryBuckets.within30++;
    else if (d <= 60) expiryBuckets.within60++;
    else expiryBuckets.beyond60++;
  }

  const byCategory = db.prepare(`
    SELECT m.category, COUNT(DISTINCT b.id) as batch_count
    FROM medicines m
    LEFT JOIN batches b ON b.medicine_id = m.id
    GROUP BY m.category
    ORDER BY batch_count DESC
  `).all();

  res.json({
    summary: { totalBatches, totalTests, passCount, failCount, totalReports },
    monthly,
    byParameter,
    expiryBuckets,
    byCategory,
  });
});

// ==================== AUDIT LOG (Admin only) ====================
app.get('/api/audit', requireAuth, requireRole('Admin'), (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';

  const logs = db.prepare(`
    SELECT id, user_id, user_name, user_role, action, entity_type, entity_id, details, created_at
    FROM audit_logs
    WHERE (? = '' OR details LIKE ? OR user_name LIKE ? OR action LIKE ? OR entity_id LIKE ?)
    AND (? = '' OR action = ?)
    ORDER BY id DESC
    LIMIT 250
  `).all(q, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, action, action);

  const actions = db.prepare('SELECT DISTINCT action FROM audit_logs ORDER BY action').all() as Array<{ action: string }>;

  res.json({ logs, actions: actions.map((a) => a.action) });
});

// Multer & global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded image exceeds 2 MB limit.' : err.message });
    return;
  }
  if (err) {
    res.status(400).json({ error: err.message || 'Request failed.' });
    return;
  }
});

// Mount Vite dev server or production static bundle
async function start() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediCheck server running on http://localhost:${PORT}`);
  });
}

void start();
