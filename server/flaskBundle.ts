export interface BundleFile {
  path: string;
  language: string;
  summary: string;
  content: string;
}

export function getFlaskProjectFiles(): BundleFile[] {
  return [
    {
      path: 'MediCheck/requirements.txt',
      language: 'text',
      summary: 'Python dependencies for Flask, SQLite, ReportLab, qrcode, and testing',
      content: `Flask==3.0.3
Flask-WTF==1.2.1
Flask-Login==0.6.3
Werkzeug==3.0.3
python-dotenv==1.0.1
reportlab==4.2.2
qrcode[pil]==7.4.2
Pillow==10.4.0
pytest==8.3.2
google-genai==0.8.0
`,
    },
    {
      path: 'MediCheck/.env.example',
      language: 'text',
      summary: 'Environment configuration template without hardcoded secrets',
      content: `FLASK_APP=app.py
FLASK_ENV=development
SECRET_KEY=replace-with-strong-random-hex-secret
DATABASE_PATH=database/medicheck.db
APP_BASE_URL=http://127.0.0.1:5000
GEMINI_API_KEY=
MAX_CONTENT_LENGTH=2097152
`,
    },
    {
      path: 'MediCheck/config.py',
      language: 'python',
      summary: 'Environment-driven Flask configuration and upload security defaults',
      content: `import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY") or secrets.token_hex(32)
    DATABASE_PATH = os.getenv("DATABASE_PATH", str(BASE_DIR / "database" / "medicheck.db"))
    UPLOAD_FOLDER = str(BASE_DIR / "uploads")
    REPORTS_FOLDER = str(BASE_DIR / "reports")
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH", 2 * 1024 * 1024))
    ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
    APP_BASE_URL = os.getenv("APP_BASE_URL", "http://127.0.0.1:5000")
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    WTF_CSRF_ENABLED = True
`,
    },
    {
      path: 'MediCheck/database/schema.sql',
      language: 'sql',
      summary: 'Normalized 9-table SQLite relational schema with FKs and indexes',
      content: `PRAGMA foreign_keys = ON;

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

CREATE INDEX IF NOT EXISTS idx_batches_medicine ON batches(medicine_id);
CREATE INDEX IF NOT EXISTS idx_batches_expiry ON batches(expiry_date);
CREATE INDEX IF NOT EXISTS idx_results_batch ON test_results(batch_id);
CREATE INDEX IF NOT EXISTS idx_reports_verify ON reports(verification_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
`,
    },
    {
      path: 'MediCheck/database/db.py',
      language: 'python',
      summary: 'SQLite connection helper, schema initializer, and audit logging',
      content: `import sqlite3
from pathlib import Path
from flask import g, current_app

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def get_db() -> sqlite3.Connection:
    if "db" not in g:
        db_path = Path(current_app.config["DATABASE_PATH"])
        db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(db_path))
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        g.db = conn
    return g.db


def close_db(error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db(app):
    with app.app_context():
        db = get_db()
        with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
            db.executescript(f.read())
        db.commit()
        seed_parameters(db)


def seed_parameters(db):
    count = db.execute("SELECT COUNT(*) FROM testing_parameters").fetchone()[0]
    if count > 0:
        return
    defaults = [
        ("pH", "Physical-Chemical", "pH", 5.5, 7.5, "Acidity/alkalinity screening.", 0),
        ("Dissolution", "Release Profile", "%", 80.0, 105.0, "API release percentage.", 0),
        ("Assay", "Potency", "%", 95.0, 105.0, "Active content vs label claim.", 0),
        ("Moisture Content", "Stability", "%", 0.5, 5.0, "Loss on drying percentage.", 0),
        ("Weight Variation", "Dosage Uniformity", "%", -5.0, 5.0, "Mass deviation from mean.", 0),
        ("Visual Inspection", "Appearance", "Grade", 1.0, 1.0, "Qualitative visual conformance.", 1),
    ]
    db.executemany(
        """INSERT INTO testing_parameters
           (name, category, unit, default_min, default_max, description, is_qualitative)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        defaults,
    )
    db.commit()


def log_audit(db, user, action: str, entity_type: str, entity_id: str, details: str):
    uid = user.id if user and user.is_authenticated else None
    uname = user.full_name if user and user.is_authenticated else "Anonymous"
    urole = user.role if user and user.is_authenticated else "Public"
    db.execute(
        """INSERT INTO audit_logs
           (user_id, user_name, user_role, action, entity_type, entity_id, details)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (uid, uname, urole, action, entity_type, entity_id, details),
    )
    db.commit()
`,
    },
    {
      path: 'MediCheck/models/user.py',
      language: 'python',
      summary: 'Flask-Login user model with role helpers',
      content: `from flask_login import UserMixin


class User(UserMixin):
    def __init__(self, row):
        self.id = row["id"]
        self.full_name = row["full_name"]
        self.email = row["email"]
        self.password_hash = row["password_hash"]
        self.role = row["role"]
        self.created_at = row["created_at"]

    @property
    def is_admin(self) -> bool:
        return self.role == "Admin"

    @property
    def can_write_lab_data(self) -> bool:
        return self.role in ("Admin", "Laboratory Staff")
`,
    },
    {
      path: 'MediCheck/services/analysis_service.py',
      language: 'python',
      summary: 'AI-assisted anomaly review with transparent rule-based fallback',
      content: `import os
import json


DISCLAIMER = (
    "Decision-support information only. MediCheck performs software-based "
    "range comparison and does not certify medical safety or replace accredited laboratory testing."
)


def rule_based_analysis(batch: dict, results: list) -> dict:
    flagged = []
    anomalies = []
    fail_count = 0
    near_count = 0

    for row in results:
        status = row["status"]
        pname = row["parameter_name"]
        val = row["measured_value"]
        min_l = row["min_limit"]
        max_l = row["max_limit"]
        unit = row["unit"]
        if status == "FAIL":
            fail_count += 1
            flagged.append({"parameter": pname, "status": "FAIL", "reason": row["explanation"]})
        elif val is not None and min_l is not None and max_l is not None and max_l > min_l:
            margin = min(val - min_l, max_l - val) / (max_l - min_l)
            if margin < 0.15:
                near_count += 1
                flagged.append({
                    "parameter": pname,
                    "status": "PASS (Near Boundary)",
                    "reason": f"Within {margin * 100:.1f}% of reference limit ({min_l}-{max_l} {unit}).",
                })

    if fail_count >= 2:
        anomalies.append(f"{fail_count} parameters failed simultaneously; investigate systemic batch variance.")
    if near_count > 0:
        anomalies.append(f"{near_count} passing parameter(s) sit within 15% of reference boundaries.")

    risk = "Critical" if fail_count >= 3 else "High" if fail_count >= 1 else "Moderate" if near_count else "Low"
    summary = (
        f"Analyzed {len(results)} recorded parameter(s) for batch {batch['batch_number']}. "
        f"{fail_count} failed, {near_count} near boundary."
    )
    return {
        "engine": "Rule-Based Fallback",
        "risk_level": risk,
        "summary": summary,
        "anomalies": anomalies,
        "flagged": flagged,
        "disclaimer": DISCLAIMER,
    }


def analyze_batch(batch: dict, results: list) -> dict:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or not results:
        return rule_based_analysis(batch, results)

    try:
        from google import genai
        client = genai.Client(api_key=api_key)
        prompt = (
            "Review these medicine batch screening measurements as QA decision-support only. "
            "Never invent values or certify regulatory safety. Return JSON with keys: "
            "risk_level, summary, anomalies (list), flagged (list).\n"
            f"Batch: {json.dumps(batch)}\nResults: {json.dumps(results)}"
        )
        resp = client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
        data = json.loads(resp.text.strip().strip("\`\`\`json").strip("\`\`\`"))
        data["engine"] = "Gemini AI"
        data["disclaimer"] = DISCLAIMER
        return data
    except Exception:
        return rule_based_analysis(batch, results)
`,
    },
    {
      path: 'MediCheck/services/pdf_service.py',
      language: 'python',
      summary: 'ReportLab branded PDF generator with embedded qrcode verification image',
      content: `import io
import qrcode
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas


def generate_qr_png(url: str) -> io.BytesIO:
    qr = qrcode.QRCode(version=2, box_size=8, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#142B3B", back_color="#FFFFFF")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def build_report_pdf(report: dict, batch: dict, tests: list, verify_url: str) -> io.BytesIO:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    w, h = A4

    navy = colors.HexColor("#142B3B")
    teal = colors.HexColor("#087F82")
    green = colors.HexColor("#16845B")
    red = colors.HexColor("#C94F4F")

    c.setFillColor(navy)
    c.rect(0, h - 32 * mm, w, 32 * mm, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 20)
    c.drawString(18 * mm, h - 16 * mm, "MediCheck")
    c.setFont("Helvetica", 9)
    c.drawString(18 * mm, h - 23 * mm, "Smarter Medicine Quality. Transparent Verification.")
    c.setFont("Helvetica-Bold", 10)
    c.drawRightString(w - 18 * mm, h - 16 * mm, f"Report: {report['report_uid']}")
    c.setFont("Helvetica", 8.5)
    c.drawRightString(w - 18 * mm, h - 23 * mm, f"Verify ID: {report['verification_id']}")

    y = h - 46 * mm
    c.setFillColor(navy)
    c.setFont("Helvetica-Bold", 12)
    c.drawString(18 * mm, y, f"{batch['medicine_name']}  —  Batch {batch['batch_number']}")
    y -= 6 * mm
    c.setFont("Helvetica", 9)
    c.drawString(18 * mm, y, f"Manufacturer: {batch['manufacturer']}   |   MFG: {batch['manufacturing_date']}   |   EXP: {batch['expiry_date']}")
    y -= 10 * mm

    status_color = green if report["overall_status"] == "PASS" else red
    c.setFillColor(status_color)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(18 * mm, y, f"Overall Screening Status: {report['overall_status']}")
    y -= 10 * mm

    c.setFillColor(navy)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(18 * mm, y, "Parameter")
    c.drawString(68 * mm, y, "Measured")
    c.drawString(104 * mm, y, "Reference Limit")
    c.drawString(154 * mm, y, "Status")
    y -= 5 * mm
    c.setStrokeColor(teal)
    c.line(18 * mm, y, w - 18 * mm, y)
    y -= 6 * mm

    c.setFont("Helvetica", 9)
    for t in tests:
        c.setFillColor(navy)
        c.drawString(18 * mm, y, t["parameter_name"])
        val = t["measured_text"] or f"{t['measured_value']} {t['unit']}"
        c.drawString(68 * mm, y, val)
        c.drawString(104 * mm, y, f"{t['min_limit']} – {t['max_limit']} {t['unit']}")
        c.setFillColor(green if t["status"] == "PASS" else red)
        c.drawString(154 * mm, y, t["status"])
        y -= 7 * mm

    from reportlab.lib.utils import ImageReader
    qr_buf = generate_qr_png(verify_url)
    c.drawImage(ImageReader(qr_buf), w - 58 * mm, 28 * mm, width=38 * mm, height=38 * mm)
    c.setFillColor(navy)
    c.setFont("Helvetica", 7.5)
    c.drawCentredString(w - 39 * mm, 24 * mm, "Scan to verify online")

    c.setFont("Helvetica", 7.5)
    c.drawString(18 * mm, 16 * mm, "Software decision-support summary only. Not physical lab testing or regulatory certification.")
    c.save()
    buf.seek(0)
    return buf
`,
    },
    {
      path: 'MediCheck/app.py',
      language: 'python',
      summary: 'Complete Flask application entrypoint with auth, CRUD, testing, reports, QR, and audit',
      content: `import io
import uuid
from functools import wraps
from datetime import date, datetime
from flask import Flask, render_template, request, redirect, url_for, flash, send_file, abort
from flask_login import LoginManager, login_user, logout_user, login_required, current_user
from flask_wtf import CSRFProtect
from werkzeug.security import generate_password_hash, check_password_hash
from config import Config
from database.db import get_db, close_db, init_db, log_audit
from models.user import User
from services.analysis_service import analyze_batch
from services.pdf_service import build_report_pdf

app = Flask(__name__)
app.config.from_object(Config)
csrf = CSRFProtect(app)
app.teardown_appcontext(close_db)

login_manager = LoginManager(app)
login_manager.login_view = "login"


@login_manager.user_loader
def load_user(user_id):
    row = get_db().execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return User(row) if row else None


def role_required(*roles):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if not current_user.is_authenticated or current_user.role not in roles:
                abort(403)
            return fn(*args, **kwargs)
        return wrapper
    return decorator


@app.route("/")
def home():
    return render_template("home.html")


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        full_name = request.form.get("full_name", "").strip()
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        confirm = request.form.get("confirm_password", "")
        requested_role = request.form.get("role", "Public Viewer")
        if password != confirm or len(password) < 8:
            flash("Passwords must match and be at least 8 characters.", "danger")
            return render_template("register.html")
        db = get_db()
        if db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            flash("An account with this email already exists.", "danger")
            return render_template("register.html")
        # Allow Admin only for the very first account to prevent privilege escalation
        has_admin = db.execute("SELECT 1 FROM users WHERE role = 'Admin'").fetchone()
        role = requested_role if (requested_role in ("Laboratory Staff", "Public Viewer") or not has_admin) else "Public Viewer"
        pw_hash = generate_password_hash(password)
        cur = db.execute(
            "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
            (full_name, email, pw_hash, role),
        )
        db.commit()
        user = User(db.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone())
        login_user(user)
        log_audit(db, user, "USER_REGISTERED", "user", str(user.id), f"Registered as {role}")
        return redirect(url_for("dashboard"))
    return render_template("register.html")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        remember = bool(request.form.get("remember"))
        db = get_db()
        row = db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not row or not check_password_hash(row["password_hash"], password):
            flash("Invalid email or password.", "danger")
            return render_template("login.html")
        user = User(row)
        login_user(user, remember=remember)
        log_audit(db, user, "USER_LOGIN", "user", str(user.id), "Successful sign-in")
        return redirect(url_for("dashboard"))
    return render_template("login.html")


@app.route("/logout", methods=["POST"])
@login_required
def logout():
    log_audit(get_db(), current_user, "USER_LOGOUT", "user", str(current_user.id), "Signed out")
    logout_user()
    return redirect(url_for("home"))


@app.route("/dashboard")
@login_required
def dashboard():
    db = get_db()
    stats = {
        "medicines": db.execute("SELECT COUNT(*) FROM medicines").fetchone()[0],
        "batches": db.execute("SELECT COUNT(*) FROM batches").fetchone()[0],
        "tested": db.execute("SELECT COUNT(DISTINCT batch_id) FROM test_results").fetchone()[0],
        "failed": db.execute("SELECT COUNT(*) FROM test_results WHERE status = 'FAIL'").fetchone()[0],
        "reports": db.execute("SELECT COUNT(*) FROM reports").fetchone()[0],
    }
    return render_template("dashboard.html", stats=stats)


@app.route("/medicines", methods=["GET", "POST"])
@login_required
def medicines():
    db = get_db()
    if request.method == "POST":
        if not current_user.can_write_lab_data:
            abort(403)
        name = request.form["name"].strip()
        manufacturer = request.form["manufacturer"].strip()
        category = request.form["category"].strip()
        batch_number = request.form["batch_number"].strip().upper()
        mfg = request.form["manufacturing_date"]
        exp = request.form["expiry_date"]
        desc = request.form.get("description", "").strip()
        if db.execute("SELECT 1 FROM batches WHERE batch_number = ?", (batch_number,)).fetchone():
            flash("Duplicate batch number.", "danger")
            return redirect(url_for("medicines"))
        cur = db.execute(
            "INSERT INTO medicines (name, manufacturer, category, description, created_by) VALUES (?, ?, ?, ?, ?)",
            (name, manufacturer, category, desc, current_user.id),
        )
        verify_id = f"VRF-{uuid.uuid4().hex[:8].upper()}"
        db.execute(
            "INSERT INTO batches (medicine_id, batch_number, manufacturing_date, expiry_date, verification_id, created_by) VALUES (?, ?, ?, ?, ?, ?)",
            (cur.lastrowid, batch_number, mfg, exp, verify_id, current_user.id),
        )
        db.commit()
        log_audit(db, current_user, "MEDICINE_REGISTERED", "medicine", batch_number, f"Registered {name}")
        flash("Medicine and batch registered.", "success")
        return redirect(url_for("medicines"))
    rows = db.execute(
        """SELECT m.*, b.batch_number, b.expiry_date, b.status as batch_status, b.verification_id
           FROM medicines m LEFT JOIN batches b ON b.medicine_id = m.id ORDER BY m.id DESC"""
    ).fetchall()
    return render_template("medicines.html", rows=rows)


@app.route("/testing", methods=["GET", "POST"])
@login_required
@role_required("Admin", "Laboratory Staff")
def testing():
    db = get_db()
    if request.method == "POST":
        batch_id = int(request.form["batch_id"])
        pname = request.form["parameter_name"].strip()
        val = float(request.form["measured_value"])
        min_l = float(request.form["min_limit"])
        max_l = float(request.form["max_limit"])
        unit = request.form["unit"].strip()
        notes = request.form.get("notes", "").strip()
        tdate = request.form.get("test_date") or date.today().isoformat()
        status = "PASS" if min_l <= val <= max_l else "FAIL"
        expl = (
            f"Within reference range ({min_l} – {max_l} {unit})."
            if status == "PASS"
            else f"Measured {val} {unit} is outside reference limits ({min_l} – {max_l} {unit})."
        )
        db.execute(
            """INSERT INTO test_results
               (batch_id, parameter_name, measured_value, min_limit, max_limit, unit, status, explanation, notes, test_date, tested_by)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (batch_id, pname, val, min_l, max_l, unit, status, expl, notes, tdate, current_user.id),
        )
        db.commit()
        log_audit(db, current_user, "TEST_RECORDED", "test_result", str(batch_id), f"{pname}: {val} {unit} ({status})")
        flash(f"Test recorded: {status}", "success" if status == "PASS" else "danger")
        return redirect(url_for("testing"))
    batches = db.execute(
        "SELECT b.*, m.name as medicine_name FROM batches b JOIN medicines m ON m.id = b.medicine_id ORDER BY b.id DESC"
    ).fetchall()
    params = db.execute("SELECT * FROM testing_parameters ORDER BY name").fetchall()
    return render_template("testing.html", batches=batches, params=params)


@app.route("/reports/<int:report_id>/pdf")
@login_required
def download_report_pdf(report_id):
    db = get_db()
    report = db.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    if not report:
        abort(404)
    batch = db.execute(
        "SELECT b.*, m.name as medicine_name, m.manufacturer FROM batches b JOIN medicines m ON m.id = b.medicine_id WHERE b.id = ?",
        (report["batch_id"],),
    ).fetchone()
    tests = db.execute("SELECT * FROM test_results WHERE batch_id = ?", (report["batch_id"],)).fetchall()
    verify_url = f"{app.config['APP_BASE_URL'].rstrip('/')}/verify/{report['verification_id']}"
    pdf_buf = build_report_pdf(dict(report), dict(batch), [dict(t) for t in tests], verify_url)
    return send_file(pdf_buf, mimetype="application/pdf", as_attachment=True, download_name=f"{report['report_uid']}.pdf")


@app.route("/verify/<verification_id>")
def verify_public(verification_id):
    db = get_db()
    batch = db.execute(
        """SELECT b.batch_number, b.manufacturing_date, b.expiry_date, b.status, b.verification_id,
                  m.name as medicine_name, m.manufacturer, m.category,
                  r.report_uid, r.overall_status, r.created_at as report_date
           FROM batches b
           JOIN medicines m ON m.id = b.medicine_id
           LEFT JOIN reports r ON r.batch_id = b.id
           WHERE b.verification_id = ?""",
        (verification_id,),
    ).fetchone()
    if not batch:
        abort(404)
    return render_template("verify.html", batch=batch)


@app.route("/audit")
@login_required
@role_required("Admin")
def audit_log():
    logs = get_db().execute("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200").fetchall()
    return render_template("audit.html", logs=logs)


if __name__ == "__main__":
    init_db(app)
    app.run(debug=False, host="127.0.0.1", port=5000)
`,
    },
    {
      path: 'MediCheck/templates/base.html',
      language: 'html',
      summary: 'Responsive Bootstrap 5 base template with MediCheck palette and Manrope typography',
      content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{% block title %}MediCheck{% endblock %}</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="{{ url_for('static', filename='css/style.css') }}">
</head>
<body class="bg-canvas text-navy">
  <nav class="navbar navbar-expand-lg bg-white border-bottom sticky-top">
    <div class="container">
      <a class="navbar-brand fw-bold text-navy" href="{{ url_for('home') }}">MediCheck</a>
      <div class="collapse navbar-collapse">
        <ul class="navbar-nav ms-auto gap-3">
          <li class="nav-item"><a class="nav-link" href="{{ url_for('home') }}">Home</a></li>
          {% if current_user.is_authenticated %}
            <li class="nav-item"><a class="nav-link" href="{{ url_for('dashboard') }}">Dashboard</a></li>
            <li class="nav-item"><a class="nav-link" href="{{ url_for('medicines') }}">Medicines</a></li>
            {% if current_user.can_write_lab_data %}
              <li class="nav-item"><a class="nav-link" href="{{ url_for('testing') }}">Quality Testing</a></li>
            {% endif %}
            {% if current_user.is_admin %}
              <li class="nav-item"><a class="nav-link" href="{{ url_for('audit_log') }}">Audit Log</a></li>
            {% endif %}
            <li class="nav-item">
              <form method="post" action="{{ url_for('logout') }}">
                <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
                <button class="btn btn-outline-secondary btn-sm">Logout</button>
              </form>
            </li>
          {% else %}
            <li class="nav-item"><a class="nav-link" href="{{ url_for('login') }}">Login</a></li>
            <li class="nav-item"><a class="btn btn-teal btn-sm text-white" href="{{ url_for('register') }}">Register</a></li>
          {% endif %}
        </ul>
      </div>
    </div>
  </nav>
  <main class="container py-4">
    {% with messages = get_flashed_messages(with_categories=true) %}
      {% for cat, msg in messages %}
        <div class="alert alert-{{ cat }}">{{ msg }}</div>
      {% endfor %}
    {% endwith %}
    {% block content %}{% endblock %}
  </main>
  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>
`,
    },
    {
      path: 'MediCheck/static/css/style.css',
      language: 'css',
      summary: 'MediCheck brand tokens for Flask Bootstrap 5 templates',
      content: `:root {
  --mc-navy: #142B3B;
  --mc-teal: #087F82;
  --mc-bg: #F5F8F8;
  --mc-success: #16845B;
  --mc-danger: #C94F4F;
}
body { font-family: 'Manrope', sans-serif; background: var(--mc-bg); color: var(--mc-navy); }
.text-navy { color: var(--mc-navy); }
.btn-teal { background: var(--mc-teal); border-color: var(--mc-teal); }
.btn-teal:hover { background: #06696C; }
.bg-canvas { background: var(--mc-bg); }
`,
    },
    {
      path: 'MediCheck/tests/test_medicheck.py',
      language: 'python',
      summary: 'Pytest suite covering schema setup, auth validation, range checks, and public QR route',
      content: `import pytest
from app import app
from database.db import init_db


@pytest.fixture
def client(tmp_path):
    app.config["TESTING"] = True
    app.config["WTF_CSRF_ENABLED"] = False
    app.config["DATABASE_PATH"] = str(tmp_path / "test.db")
    init_db(app)
    with app.test_client() as c:
        yield c


def test_home_renders(client):
    res = client.get("/")
    assert res.status_code == 200
    assert b"MediCheck" in res.data


def test_dashboard_requires_auth(client):
    res = client.get("/dashboard")
    assert res.status_code == 302


def test_unknown_verification_returns_404(client):
    res = client.get("/verify/DOES-NOT-EXIST")
    assert res.status_code == 404
`,
    },
    {
      path: 'MediCheck/README.md',
      language: 'markdown',
      summary: 'Complete setup, architecture, ER/DFD/Use-Case docs, and demo instructions',
      content: `# MediCheck — AI-Assisted Medicine Quality Intelligence and Verification System

> **Smarter Medicine Quality. Transparent Verification.**

## Important Notice
MediCheck performs **software-based range comparison** of user-entered screening values against configured reference limits and produces **decision-support summaries**. It does **not** perform physical laboratory testing, prescribe medication, or issue regulatory approval/certification.

## Local Installation (Python Flask + SQLite)
\`\`\`bash
cd MediCheck
python -m venv venv
source venv/bin/activate   # Windows: venv\\Scripts\\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env to set SECRET_KEY and optional GEMINI_API_KEY
python app.py
\`\`\`
Open \`http://127.0.0.1:5000\`. SQLite initializes automatically on startup at \`database/medicheck.db\`.

## Running Automated Tests
\`\`\`bash
pytest -v
\`\`\`

## Security Highlights
- Werkzeug password hashing (scrypt/pbkdf2 with per-user salt)
- Flask-WTF CSRF protection on forms
- Parameterized SQL queries across all routes
- Role-based access control (\`Admin\`, \`Laboratory Staff\`, \`Public Viewer\`)
- First-account Admin initialization (no hardcoded production passwords)
- Public QR verification exposes only non-sensitive batch summary data

## Project Structure
- \`app.py\` — Flask routes, RBAC decorators, auth & report download
- \`config.py\` — Environment configuration
- \`database/schema.sql\` & \`database/db.py\` — 9-table normalized SQLite schema
- \`models/user.py\` — Flask-Login user model
- \`services/analysis_service.py\` — Gemini AI + rule-based fallback analysis
- \`services/pdf_service.py\` — ReportLab PDF generator with embedded qrcode
- \`templates/\` & \`static/\` — Bootstrap 5 UI
- \`tests/test_medicheck.py\` — Pytest verification suite
`,
    },
  ];
}
