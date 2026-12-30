import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'medicheck.db');
export const db = new DatabaseSync(DB_PATH);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function isoTimestampOffset(daysOffset: number, hour = 10, minute = 15): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function initDatabase(): void {
  db.exec(`PRAGMA foreign_keys = ON;`);
  db.exec(`PRAGMA journal_mode = WAL;`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('Admin', 'Laboratory Staff', 'Public Viewer')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      manufacturer TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT DEFAULT '',
      image_path TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
      batch_number TEXT NOT NULL UNIQUE,
      manufacturing_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      quantity_units INTEGER DEFAULT 1000,
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Quarantined', 'Recalled', 'Expired')),
      verification_id TEXT NOT NULL UNIQUE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS testing_parameters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      unit TEXT NOT NULL,
      default_min REAL,
      default_max REAL,
      description TEXT DEFAULT '',
      is_qualitative INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS test_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      parameter_id INTEGER REFERENCES testing_parameters(id) ON DELETE SET NULL,
      parameter_name TEXT NOT NULL,
      measured_value REAL,
      measured_text TEXT DEFAULT '',
      min_limit REAL,
      max_limit REAL,
      unit TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PASS', 'FAIL')),
      explanation TEXT NOT NULL,
      notes TEXT DEFAULT '',
      test_date TEXT NOT NULL,
      tested_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_uid TEXT NOT NULL UNIQUE,
      verification_id TEXT NOT NULL UNIQUE,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      overall_status TEXT NOT NULL CHECK(overall_status IN ('PASS', 'FAIL', 'PENDING')),
      summary TEXT NOT NULL,
      ai_analysis_json TEXT DEFAULT '',
      ai_engine TEXT DEFAULT 'Rule-Based Fallback',
      generated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('info', 'warning', 'danger', 'success')),
      related_batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recalls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('Class I', 'Class II', 'Class III')),
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Resolved')),
      issued_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      issued_date TEXT NOT NULL,
      resolved_date TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT DEFAULT '',
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      organization TEXT DEFAULT '',
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_batches_medicine ON batches(medicine_id);
    CREATE INDEX IF NOT EXISTS idx_batches_expiry ON batches(expiry_date);
    CREATE INDEX IF NOT EXISTS idx_batches_number ON batches(batch_number);
    CREATE INDEX IF NOT EXISTS idx_results_batch ON test_results(batch_id);
    CREATE INDEX IF NOT EXISTS idx_results_date ON test_results(test_date);
    CREATE INDEX IF NOT EXISTS idx_reports_batch ON reports(batch_id);
    CREATE INDEX IF NOT EXISTS idx_reports_verify ON reports(verification_id);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
  `);

  seedTestingParameters();
  seedSampleRecords();
}

function seedTestingParameters(): void {
  const count = db.prepare('SELECT COUNT(*) as c FROM testing_parameters').get() as { c: number };
  if (count.c > 0) return;

  const insert = db.prepare(`
    INSERT INTO testing_parameters (name, category, unit, default_min, default_max, description, is_qualitative)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const params: Array<[string, string, string, number | null, number | null, string, number]> = [
    ['pH', 'Physical-Chemical', 'pH', 5.5, 7.5, 'Measures acidity or alkalinity of aqueous sample solution against monograph limits.', 0],
    ['Dissolution', 'Release Profile', '%', 80.0, 105.0, 'Percentage of labelled active pharmaceutical ingredient dissolved within specified time.', 0],
    ['Assay', 'Potency', '%', 95.0, 105.0, 'Quantitative measurement of active ingredient content relative to label claim.', 0],
    ['Moisture Content', 'Stability', '%', 0.5, 5.0, 'Loss on drying / Karl Fischer water content affecting shelf-life stability.', 0],
    ['Weight Variation', 'Dosage Uniformity', '%', -5.0, 5.0, 'Percentage deviation of individual dosage unit mass from mean batch mass.', 0],
    ['Visual Inspection', 'Appearance', 'Grade', 1.0, 1.0, 'Qualitative appearance check (1 = Conforms, no discoloration/cracks/foreign matter; 0 = Non-conforming).', 1],
    ['Disintegration Time', 'Release Profile', 'min', 1.0, 15.0, 'Time required for uncoated tablet disintegration under standard test conditions.', 0],
    ['Hardness', 'Mechanical', 'kp', 4.0, 12.0, 'Diametral crushing force indicating tablet mechanical integrity during transport.', 0],
  ];

  for (const p of params) {
    insert.run(...p);
  }
}

function seedSampleRecords(): void {
  const medCount = db.prepare('SELECT COUNT(*) as c FROM medicines').get() as { c: number };
  if (medCount.c > 0) return;

  const insertMed = db.prepare(`
    INSERT INTO medicines (name, manufacturer, category, description, image_path, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
  `);

  const insertBatch = db.prepare(`
    INSERT INTO batches (medicine_id, batch_number, manufacturing_date, expiry_date, quantity_units, status, verification_id, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);

  const insertTest = db.prepare(`
    INSERT INTO test_results (batch_id, parameter_id, parameter_name, measured_value, measured_text, min_limit, max_limit, unit, status, explanation, notes, test_date, tested_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);

  const insertReport = db.prepare(`
    INSERT INTO reports (report_uid, verification_id, batch_id, overall_status, summary, ai_analysis_json, ai_engine, generated_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);

  const insertRecall = db.prepare(`
    INSERT INTO recalls (batch_id, reason, severity, status, issued_by, issued_date, resolved_date)
    VALUES (?, ?, ?, ?, NULL, ?, ?)
  `);

  const insertNotif = db.prepare(`
    INSERT INTO notifications (title, message, severity, related_batch_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, details, created_at)
    VALUES (NULL, ?, ?, ?, ?, ?, ?, ?)
  `);

  const paramMap = new Map<string, number>();
  const rows = db.prepare('SELECT id, name FROM testing_parameters').all() as Array<{ id: number; name: string }>;
  for (const r of rows) paramMap.set(r.name, r.id);

  // Sample pharmaceutical catalog (reference showcase data)
  const m1 = Number(insertMed.run('Paracetamol 500mg Tablets', 'Vertex Pharma Labs', 'Analgesic', 'Oral antipyretic and analgesic immediate-release tablets, blister-packed.', '/src/assets/images/medicheck_tablet_assay_1798648667031.jpg', isoTimestampOffset(-140), isoTimestampOffset(-140)).lastInsertRowid);
  const m2 = Number(insertMed.run('Amoxicillin 250mg Capsules', 'NovaCare Formulations', 'Antibiotic', 'Broad-spectrum beta-lactam oral antibiotic capsules in aluminum strips.', '/src/assets/images/medicheck_batch_sample_1798648665535.jpg', isoTimestampOffset(-120), isoTimestampOffset(-120)).lastInsertRowid);
  const m3 = Number(insertMed.run('Metformin HCl 500mg ER', 'CrestMed Therapeutics', 'Antidiabetic', 'Extended-release oral antihyperglycemic film-coated tablets.', '/src/assets/images/medicheck_tablet_assay_1798648667031.jpg', isoTimestampOffset(-95), isoTimestampOffset(-95)).lastInsertRowid);
  const m4 = Number(insertMed.run('Azithromycin 500mg Tablets', 'Helix BioSciences', 'Antibiotic', 'Macrolide antibiotic film-coated oral tablets in moisture-barrier foil.', '/src/assets/images/medicheck_workflow_qc_1798648666287.jpg', isoTimestampOffset(-78), isoTimestampOffset(-78)).lastInsertRowid);
  const m5 = Number(insertMed.run('Oral Rehydration Salts (ORS)', 'CivicHealth Remedies', 'Electrolyte', 'Low-osmolarity oral rehydration powder sachets for fluid restoration.', '/src/assets/images/medicheck_batch_sample_1798648665535.jpg', isoTimestampOffset(-60), isoTimestampOffset(-60)).lastInsertRowid);
  const m6 = Number(insertMed.run('Ibuprofen 400mg Tablets', 'Apex Generics', 'Anti-inflammatory', 'Non-steroidal anti-inflammatory sugar-coated tablets.', '/src/assets/images/medicheck_tablet_assay_1798648667031.jpg', isoTimestampOffset(-45), isoTimestampOffset(-45)).lastInsertRowid);

  // Batches across active, expiring <=30d, expiring <=60d, expired, and recalled
  const b1 = Number(insertBatch.run(m1, 'MC-PAR-2601', isoDateOffset(-160), isoDateOffset(320), 25000, 'Active', 'VRF-PAR-2601A', isoTimestampOffset(-135)).lastInsertRowid);
  const b2 = Number(insertBatch.run(m1, 'MC-PAR-2602', isoDateOffset(-45), isoDateOffset(420), 18000, 'Active', 'VRF-PAR-2602B', isoTimestampOffset(-40)).lastInsertRowid);
  const b3 = Number(insertBatch.run(m2, 'MC-AMX-2509', isoDateOffset(-340), isoDateOffset(19), 12000, 'Active', 'VRF-AMX-2509C', isoTimestampOffset(-112)).lastInsertRowid);
  const b4 = Number(insertBatch.run(m3, 'MC-MET-2603', isoDateOffset(-110), isoDateOffset(280), 30000, 'Active', 'VRF-MET-2603D', isoTimestampOffset(-88)).lastInsertRowid);
  const b5 = Number(insertBatch.run(m4, 'MC-AZM-2512', isoDateOffset(-180), isoDateOffset(48), 15000, 'Quarantined', 'VRF-AZM-2512E', isoTimestampOffset(-72)).lastInsertRowid);
  const b6 = Number(insertBatch.run(m5, 'MC-ORS-2407', isoDateOffset(-390), isoDateOffset(-14), 8500, 'Expired', 'VRF-ORS-2407F', isoTimestampOffset(-56)).lastInsertRowid);
  const b7 = Number(insertBatch.run(m6, 'MC-IBU-2604', isoDateOffset(-70), isoDateOffset(210), 22000, 'Recalled', 'VRF-IBU-2604G', isoTimestampOffset(-40)).lastInsertRowid);
  const b8 = Number(insertBatch.run(m2, 'MC-AMX-2605', isoDateOffset(-15), isoDateOffset(510), 14000, 'Active', 'VRF-AMX-2605H', isoTimestampOffset(-12)).lastInsertRowid);

  // Test results spanning past 5 months for meaningful Chart.js monthly trend visualizations
  const seedTests: Array<[number, string, number | null, string, number, number, string, string, string, string, number]> = [
    [b1, 'Assay', 99.4, '', 95, 105, '%', 'PASS', 'Within reference range (95.00 – 105.00 %). Margin to nearest limit: 4.40 %.', 'HPLC reference sample check.', -130],
    [b1, 'Dissolution', 92.8, '', 80, 105, '%', 'PASS', 'Within reference range (80.00 – 105.00 %).', '30-minute paddle apparatus.', -129],
    [b1, 'Moisture Content', 2.1, '', 0.5, 5.0, '%', 'PASS', 'Within reference range (0.50 – 5.00 %).', 'Karl Fischer titration.', -128],
    [b1, 'Visual Inspection', 1, 'Conforms', 1, 1, 'Grade', 'PASS', 'Conforms to visual appearance criteria (no chipping or discoloration).', '100-unit visual tray inspection.', -128],

    [b3, 'Assay', 97.1, '', 95, 105, '%', 'PASS', 'Within reference range (95.00 – 105.00 %).', 'Acceptable potency prior to short-expiry watch.', -108],
    [b3, 'pH', 5.8, '', 5.5, 7.5, 'pH', 'PASS', 'Within reference range (5.50 – 7.50 pH). Approaching lower boundary.', 'Monitor during remaining shelf life.', -107],
    [b3, 'Weight Variation', 2.4, '', -5, 5, '%', 'PASS', 'Within reference range (-5.00 – 5.00 %).', '20 capsules averaged.', -106],

    [b4, 'Assay', 100.8, '', 95, 105, '%', 'PASS', 'Within reference range (95.00 – 105.00 %).', 'Nominal ER potency.', -82],
    [b4, 'Dissolution', 86.2, '', 80, 105, '%', 'PASS', 'Within reference range (80.00 – 105.00 %).', 'Sustained-release profile logged.', -81],
    [b4, 'Weight Variation', -1.8, '', -5, 5, '%', 'PASS', 'Within reference range (-5.00 – 5.00 %).', 'Uniform coating weight.', -80],

    [b5, 'Dissolution', 72.4, '', 80, 105, '%', 'FAIL', 'Measured value 72.40 % is 7.60 % below minimum limit (80.00 %).', 'Flagged for secondary laboratory investigation.', -65],
    [b5, 'Moisture Content', 6.3, '', 0.5, 5.0, '%', 'FAIL', 'Measured value 6.30 % exceeds maximum limit (5.00 %) by 1.30 %.', 'Possible foil seal humidity ingress.', -64],
    [b5, 'Assay', 96.4, '', 95, 105, '%', 'PASS', 'Within reference range (95.00 – 105.00 %). Near lower threshold.', 'Hold batch pending dissolution re-evaluation.', -64],

    [b6, 'pH', 7.1, '', 5.5, 7.5, 'pH', 'PASS', 'Within reference range (5.50 – 7.50 pH).', 'Historical pre-expiry verification record.', -52],
    [b6, 'Moisture Content', 4.6, '', 0.5, 5.0, '%', 'PASS', 'Within reference range (0.50 – 5.00 %). Close to upper limit.', 'Batch has now reached expiry date.', -51],

    [b7, 'Assay', 88.6, '', 95, 105, '%', 'FAIL', 'Measured value 88.60 % is 6.40 % below minimum limit (95.00 %).', 'Sub-potent screening variance triggered recall review.', -34],
    [b7, 'Visual Inspection', 0, 'Discoloration observed', 1, 1, 'Grade', 'FAIL', 'Visual inspection marked Non-Conforming (surface mottling).', 'Documented alongside potency failure.', -33],
    [b7, 'Weight Variation', 5.8, '', -5, 5, '%', 'FAIL', 'Measured value 5.80 % exceeds maximum limit (5.00 %) by 0.80 %.', 'Coating uniformity variance.', -32],

    [b2, 'Assay', 99.9, '', 95, 105, '%', 'PASS', 'Within reference range (95.00 – 105.00 %).', 'Centered tightly at nominal claim.', -18],
    [b2, 'Dissolution', 94.5, '', 80, 105, '%', 'PASS', 'Within reference range (80.00 – 105.00 %).', 'Consistent with prior batch MC-PAR-2601.', -17],
    [b2, 'pH', 6.4, '', 5.5, 7.5, 'pH', 'PASS', 'Within reference range (5.50 – 7.50 pH).', 'Balanced aqueous dispersion.', -15],
    [b2, 'Weight Variation', 1.1, '', -5, 5, '%', 'PASS', 'Within reference range (-5.00 – 5.00 %).', 'Low unit variance.', -14],
    [b2, 'Visual Inspection', 1, 'Conforms', 1, 1, 'Grade', 'PASS', 'Conforms to visual appearance criteria.', 'Clean white debossed surface.', -14],
  ];

  for (const [bid, pname, val, mtext, minL, maxL, unit, status, expl, notes, dayOff] of seedTests) {
    insertTest.run(bid, paramMap.get(pname) ?? null, pname, val, mtext, minL, maxL, unit, status, expl, notes, isoDateOffset(dayOff), isoTimestampOffset(dayOff));
  }

  // Note: b8 (MC-AMX-2605) intentionally has NO test results yet -> appears as Pending Tests!

  // Pre-generated reports with public verification IDs
  insertReport.run(
    'MC-RPT-2026-0001',
    'VRF-PAR-2601A',
    b1,
    'PASS',
    'All 4 recorded screening parameters for Paracetamol 500mg Tablets (MC-PAR-2601) fall within configured reference limits. Decision-support record only.',
    JSON.stringify({
      engine: 'Rule-Based Analytical Engine',
      riskLevel: 'Low',
      summary: 'Batch MC-PAR-2601 demonstrates balanced results across all 4 recorded parameters with healthy margins inside reference bounds.',
      anomalies: [],
      flaggedResults: [],
      recommendations: ['Archive report for batch traceability.', 'Schedule routine stability check prior to mid-shelf-life milestone.'],
      disclaimer: 'Software-based decision-support analysis only. This does not represent physical laboratory certification or regulatory approval.'
    }),
    'Rule-Based Fallback',
    isoTimestampOffset(-126)
  );

  insertReport.run(
    'MC-RPT-2026-0002',
    'VRF-AZM-2512E',
    b5,
    'FAIL',
    '2 of 3 recorded parameters fell outside configured limits for Azithromycin 500mg Tablets (MC-AZM-2512). Quarantine review recommended.',
    JSON.stringify({
      engine: 'Rule-Based Analytical Engine',
      riskLevel: 'High',
      summary: 'Batch MC-AZM-2512 presents out-of-specification dissolution (72.40%) and elevated moisture content (6.30%), indicating possible storage humidity impact.',
      anomalies: ['Elevated moisture content correlates inversely with reduced dissolution rate.'],
      flaggedResults: [
        { parameter: 'Dissolution', status: 'FAIL', reason: '7.60 % below minimum limit of 80.00 %.' },
        { parameter: 'Moisture Content', status: 'FAIL', reason: '1.30 % above maximum limit of 5.00 %.' }
      ],
      recommendations: ['Maintain batch quarantine status until accredited laboratory re-testing.', 'Inspect packaging foil integrity and warehouse humidity logs.'],
      disclaimer: 'Software-based decision-support analysis only. This does not represent physical laboratory certification or regulatory approval.'
    }),
    'Rule-Based Fallback',
    isoTimestampOffset(-62)
  );

  insertReport.run(
    'MC-RPT-2026-0003',
    'VRF-IBU-2604G',
    b7,
    'FAIL',
    '3 of 3 recorded parameters failed configured checks for Ibuprofen 400mg Tablets (MC-IBU-2604). Active Class II recall documented.',
    JSON.stringify({
      engine: 'Rule-Based Analytical Engine',
      riskLevel: 'Critical',
      summary: 'Batch MC-IBU-2604 failed Assay potency (88.60%), Visual Inspection (discoloration), and Weight Variation (5.80%). Consistent with active recall notice.',
      anomalies: ['Multiple correlated non-conformances across chemical, physical, and visual attributes.'],
      flaggedResults: [
        { parameter: 'Assay', status: 'FAIL', reason: '6.40 % below minimum limit of 95.00 %.' },
        { parameter: 'Visual Inspection', status: 'FAIL', reason: 'Surface discoloration observed.' },
        { parameter: 'Weight Variation', status: 'FAIL', reason: '0.80 % above maximum limit of 5.00 %.' }
      ],
      recommendations: ['Keep batch segregated from distribution.', 'Complete manufacturer root-cause investigation and regulatory filing.'],
      disclaimer: 'Software-based decision-support analysis only. This does not represent physical laboratory certification or regulatory approval.'
    }),
    'Rule-Based Fallback',
    isoTimestampOffset(-30)
  );

  insertReport.run(
    'MC-RPT-2026-0004',
    'VRF-PAR-2602B',
    b2,
    'PASS',
    'All 5 recorded parameters for Paracetamol 500mg Tablets (MC-PAR-2602) conform to configured reference ranges.',
    JSON.stringify({
      engine: 'Rule-Based Analytical Engine',
      riskLevel: 'Low',
      summary: 'Batch MC-PAR-2602 closely tracks historical benchmark MC-PAR-2601 with tightly centered assay (99.90%) and strong dissolution (94.50%).',
      anomalies: [],
      flaggedResults: [],
      recommendations: ['Maintain standard monitoring schedule.', 'Link verification QR code to batch shipping dossier.'],
      disclaimer: 'Software-based decision-support analysis only. This does not represent physical laboratory certification or regulatory approval.'
    }),
    'Rule-Based Fallback',
    isoTimestampOffset(-12)
  );

  insertRecall.run(
    b7,
    'Class II precautionary recall initiated following recorded assay variance (88.6%), coating weight deviation, and visual tablet mottling.',
    'Class II',
    'Active',
    isoDateOffset(-28),
    null
  );

  insertNotif.run('Active Recall: MC-IBU-2604', 'Ibuprofen 400mg Tablets batch MC-IBU-2604 is under Class II recall due to Assay & visual non-conformance.', 'danger', b7, 0, isoTimestampOffset(-28));
  insertNotif.run('Expiring Soon: MC-AMX-2509', 'Amoxicillin 250mg Capsules batch MC-AMX-2509 expires in 19 days.', 'warning', b3, 0, isoTimestampOffset(-3));
  insertNotif.run('Expired Batch: MC-ORS-2407', 'Oral Rehydration Salts batch MC-ORS-2407 passed its expiry date 14 days ago.', 'danger', b6, 0, isoTimestampOffset(-14));
  insertNotif.run('Pending Test: MC-AMX-2605', 'Newly registered batch MC-AMX-2605 has no recorded screening test results yet.', 'info', b8, 0, isoTimestampOffset(-12));

  insertAudit.run('System Bootstrap', 'System', 'DATABASE_INITIALIZED', 'system', 'schema', 'Initialized 9 relational SQLite tables with reference pharmacopoeial parameters and sample batch dataset.', isoTimestampOffset(-140));
  insertAudit.run('System Bootstrap', 'System', 'REPORT_GENERATED', 'report', 'MC-RPT-2026-0001', 'Sample verification report generated for batch MC-PAR-2601 (PASS).', isoTimestampOffset(-126));
  insertAudit.run('System Bootstrap', 'System', 'RECALL_LOGGED', 'recall', 'MC-IBU-2604', 'Recorded Class II recall entry for batch MC-IBU-2604.', isoTimestampOffset(-28));
  insertAudit.run('System Bootstrap', 'System', 'REPORT_GENERATED', 'report', 'MC-RPT-2026-0004', 'Sample verification report generated for batch MC-PAR-2602 (PASS).', isoTimestampOffset(-12));
}

export function logAudit(params: {
  userId: number | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  details: string;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.userId,
    params.userName,
    params.userRole,
    params.action,
    params.entityType,
    params.entityId ?? '',
    params.details
  );
}
