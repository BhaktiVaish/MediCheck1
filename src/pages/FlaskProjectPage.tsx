import { useEffect, useState } from 'react';
import { Download, ArrowLeft, FileCode2, Info, CheckCircle2 } from 'lucide-react';
import { Logo } from '../components/Logo';
import { AppShell } from '../components/AppShell';
import { apiFetch, downloadAuthenticatedFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { FlaskBundleFile } from '../lib/types';

export function FlaskProjectPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const [files, setFiles] = useState<FlaskBundleFile[]>([]);
  const [activePath, setActivePath] = useState<string>('');
  const [tab, setTab] = useState<'bundle' | 'docs'>('bundle');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    apiFetch<{ files: FlaskBundleFile[] }>('/api/flask-project/files')
      .then((res) => {
        setFiles(res.files);
        if (res.files[0]) setActivePath(res.files[0].path);
      })
      .catch(() => {
        setFiles([]);
      });
  }, []);

  const activeFile = files.find((f) => f.path === activePath) ?? files[0] ?? null;

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      await downloadAuthenticatedFile('/api/flask-project/download', 'MediCheck-Flask-Project.zip');
    } finally {
      setDownloading(false);
    }
  };

  const content = (
    <div className="space-y-6">
      {/* Honest Environment Disclosure Banner */}
      <div className="bg-[#142B3B] text-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#58D2D4]">
            <Info className="w-4 h-4" />
            Runtime Transparency & Downloadable Flask Source
          </div>
          <h2 className="text-xl font-bold">Complete Python Flask + SQLite Project Bundle</h2>
          <p className="text-sm text-[#C3D5DF] leading-relaxed">
            This live hosted environment runs Node.js v22, Express, and native SQLite (<span className="font-mono">node:sqlite</span>) because Python Flask, ReportLab, and qrcode are not pre-installed here. Download the complete runnable Flask project archive below to run locally with Python, or inspect the full engineering documentation.
          </p>
        </div>
        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownloadZip()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#142B3B] bg-white hover:bg-[#E6F3F3] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          {downloading ? 'Building ZIP...' : 'Download Flask ZIP'}
        </button>
      </div>

      {/* Tab Switch */}
      <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#DCE5E7] rounded-lg">
        <button
          type="button"
          onClick={() => setTab('bundle')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
            tab === 'bundle' ? 'bg-[#142B3B] text-white' : 'text-[#526675] hover:text-[#142B3B]'
          }`}
        >
          Flask Source Code Browser ({files.length} files)
        </button>
        <button
          type="button"
          onClick={() => setTab('docs')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
            tab === 'docs' ? 'bg-[#142B3B] text-white' : 'text-[#526675] hover:text-[#142B3B]'
          }`}
        >
          Architecture, ER / DFD / Use Case & Tests
        </button>
      </div>

      {tab === 'bundle' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white border border-[#DCE5E7] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#F5F8F8] border-b border-[#DCE5E7] text-xs font-semibold text-[#142B3B]">
              Project Files
            </div>
            <ul className="divide-y divide-[#EEF3F4] max-h-[540px] overflow-y-auto">
              {files.map((f) => (
                <li key={f.path}>
                  <button
                    type="button"
                    onClick={() => setActivePath(f.path)}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      activeFile?.path === f.path ? 'bg-[#E6F3F3] text-[#142B3B]' : 'hover:bg-[#F5F8F8]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#142B3B] truncate">
                      <FileCode2 className="w-3.5 h-3.5 text-[#087F82] shrink-0" />
                      <span className="truncate">{f.path}</span>
                    </div>
                    <p className="text-[11px] text-[#526675] mt-0.5 line-clamp-1">{f.summary}</p>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-8 bg-[#0E1E29] text-[#E4EDF1] rounded-xl border border-[#142B3B] overflow-hidden flex flex-col">
            <div className="px-5 py-3 bg-[#142B3B] border-b border-white/10 flex items-center justify-between text-xs font-mono">
              <span className="truncate">{activeFile?.path || 'Loading...'}</span>
              <span className="text-[#8FB0C2]">{activeFile?.language}</span>
            </div>
            <pre className="p-5 text-[12px] font-mono leading-relaxed overflow-auto max-h-[500px]">
              <code>{activeFile?.content || ''}</code>
            </pre>
          </div>
        </div>
      )}

      {tab === 'docs' && (
        <div className="space-y-6">
          {/* System Architecture */}
          <section className="bg-white border border-[#DCE5E7] rounded-xl p-6">
            <h3 className="text-lg font-bold text-[#142B3B] mb-2">1. System Architecture</h3>
            <p className="text-sm text-[#526675] leading-relaxed mb-4">
              MediCheck follows a clean layered architecture separating presentation, routing/security middleware, analytical decision-support services, document/QR generators, and relational SQLite persistence.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              {[
                { layer: 'Presentation Layer', desc: 'Responsive UI (React + Tailwind in preview; Bootstrap 5 + Jinja2 in Flask bundle), Chart.js visuals, accessible forms.' },
                { layer: 'Application & Auth Layer', desc: 'REST/Flask routes, salted password hashing, Bearer/Session auth, CSRF guards, Role-Based Access Control (3 roles).' },
                { layer: 'Services Layer', desc: 'Range comparison engine, Gemini AI analysis with transparent rule-based fallback, PDF generator, QR code encoder.' },
                { layer: 'SQLite Data Layer', desc: '9 normalized relational tables with primary keys, foreign keys, unique constraints, indexes, and automatic bootstrap.' },
              ].map((l) => (
                <div key={l.layer} className="p-4 rounded-lg bg-[#F5F8F8] border border-[#DCE5E7]">
                  <div className="font-bold text-[#142B3B] mb-1">{l.layer}</div>
                  <p className="text-[#526675] leading-relaxed">{l.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Database Schema */}
          <section className="bg-white border border-[#DCE5E7] rounded-xl p-6">
            <h3 className="text-lg font-bold text-[#142B3B] mb-3">2. Database Schema (9 Core SQLite Tables)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F8F8] border-b border-[#DCE5E7] font-semibold text-[#526675]">
                  <tr>
                    <th className="py-2.5 px-3">Table</th>
                    <th className="py-2.5 px-3">Primary Key & Constraints</th>
                    <th className="py-2.5 px-3">Relationships / Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F4]">
                  {[
                    ['users', 'id PK, email UNIQUE, role CHECK', 'Stores hashed credentials and role (Admin, Laboratory Staff, Public Viewer).'],
                    ['medicines', 'id PK, created_by FK→users', 'Master medicine registry: name, manufacturer, category, image path.'],
                    ['batches', 'id PK, batch_number UNIQUE, verification_id UNIQUE', 'FK→medicines; manufacturing/expiry dates, quantity, status.'],
                    ['testing_parameters', 'id PK, name UNIQUE', 'Reference catalog (pH, Dissolution, Assay, Moisture, Weight, Visual).'],
                    ['test_results', 'id PK, status CHECK(PASS/FAIL)', 'FK→batches, FK→testing_parameters, FK→users; values & explanations.'],
                    ['reports', 'id PK, report_uid UNIQUE, verification_id UNIQUE', 'FK→batches, FK→users; overall status, summary, AI JSON payload.'],
                    ['notifications', 'id PK, severity CHECK', 'FK→batches; expiry, recall, and out-of-range alert records.'],
                    ['recalls', 'id PK, severity CHECK(Class I–III)', 'FK→batches, FK→users; recall notices & resolution tracking.'],
                    ['audit_logs', 'id PK, indexed created_at', 'FK→users; chronological log of logins, CRUD, tests, reports, exports.'],
                  ].map(([t, c, d]) => (
                    <tr key={t}>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#087F82] whitespace-nowrap">{t}</td>
                      <td className="py-2.5 px-3 font-mono text-[#142B3B]">{c}</td>
                      <td className="py-2.5 px-3 text-[#526675]">{d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* ER Diagram (Clean crisp SVG) */}
          <section className="bg-white border border-[#DCE5E7] rounded-xl p-6">
            <h3 className="text-lg font-bold text-[#142B3B] mb-3">3. Entity-Relationship (ER) Diagram</h3>
            <div className="overflow-x-auto">
              <svg viewBox="0 0 860 320" className="w-full min-w-[680px] h-auto" role="img" aria-label="MediCheck ER Diagram">
                <defs>
                  <style>{`.box{fill:#F5F8F8;stroke:#087F82;stroke-width:1.5;rx:6}.hdr{fill:#142B3B}.lbl{fill:#FFFFFF;font-family:IBM Plex Mono,monospace;font-size:12px;font-weight:600}.fld{fill:#142B3B;font-family:IBM Plex Mono,monospace;font-size:10px}.rel{stroke:#526675;stroke-width:1.4;fill:none}.card{fill:#087F82;font-family:Manrope,sans-serif;font-size:10px;font-weight:700}`}</style>
                </defs>
                {/* Connector Lines */}
                <path className="rel" d="M180 65 L250 65" />
                <text className="card" x="195" y="58">1 : N</text>
                <path className="rel" d="M410 65 L490 65" />
                <text className="card" x="435" y="58">1 : N</text>
                <path className="rel" d="M570 115 L570 175" />
                <text className="card" x="578" y="150">1 : N</text>
                <path className="rel" d="M490 220 L410 220" />
                <text className="card" x="435" y="213">N : 1</text>
                <path className="rel" d="M650 65 L700 65 L700 175" />
                <text className="card" x="665" y="58">1 : N</text>
                <path className="rel" d="M100 115 L100 175" />
                <text className="card" x="108" y="150">1 : N</text>
                <path className="rel" d="M570 265 L570 290 L330 290 L330 265" />

                {/* users */}
                <rect className="box" x="20" y="20" width="160" height="95" />
                <rect className="hdr" x="20" y="20" width="160" height="24" rx="6" />
                <text className="lbl" x="30" y="36">users</text>
                <text className="fld" x="30" y="60">PK id</text>
                <text className="fld" x="30" y="75">UQ email</text>
                <text className="fld" x="30" y="90">password_hash</text>
                <text className="fld" x="30" y="105">role</text>

                {/* audit_logs */}
                <rect className="box" x="20" y="175" width="160" height="90" />
                <rect className="hdr" x="20" y="175" width="160" height="24" rx="6" />
                <text className="lbl" x="30" y="191">audit_logs</text>
                <text className="fld" x="30" y="215">PK id</text>
                <text className="fld" x="30" y="230">FK user_id</text>
                <text className="fld" x="30" y="245">action, entity_id</text>
                <text className="fld" x="30" y="258">created_at</text>

                {/* medicines */}
                <rect className="box" x="250" y="20" width="160" height="95" />
                <rect className="hdr" x="250" y="20" width="160" height="24" rx="6" />
                <text className="lbl" x="260" y="36">medicines</text>
                <text className="fld" x="260" y="60">PK id</text>
                <text className="fld" x="260" y="75">name, category</text>
                <text className="fld" x="260" y="90">manufacturer</text>
                <text className="fld" x="260" y="105">FK created_by</text>

                {/* batches */}
                <rect className="box" x="490" y="20" width="160" height="95" />
                <rect className="hdr" x="490" y="20" width="160" height="24" rx="6" />
                <text className="lbl" x="500" y="36">batches</text>
                <text className="fld" x="500" y="60">PK id</text>
                <text className="fld" x="500" y="75">FK medicine_id</text>
                <text className="fld" x="500" y="90">UQ batch_number</text>
                <text className="fld" x="500" y="105">UQ verification_id</text>

                {/* testing_parameters */}
                <rect className="box" x="250" y="175" width="160" height="90" />
                <rect className="hdr" x="250" y="175" width="160" height="24" rx="6" />
                <text className="lbl" x="260" y="191">testing_parameters</text>
                <text className="fld" x="260" y="215">PK id</text>
                <text className="fld" x="260" y="230">UQ name, unit</text>
                <text className="fld" x="260" y="245">default_min/max</text>
                <text className="fld" x="260" y="258">is_qualitative</text>

                {/* test_results */}
                <rect className="box" x="490" y="175" width="160" height="90" />
                <rect className="hdr" x="490" y="175" width="160" height="24" rx="6" />
                <text className="lbl" x="500" y="191">test_results</text>
                <text className="fld" x="500" y="215">PK id, FK batch_id</text>
                <text className="fld" x="500" y="230">measured_value</text>
                <text className="fld" x="500" y="245">min/max_limit</text>
                <text className="fld" x="500" y="258">status (PASS/FAIL)</text>

                {/* reports + recalls + notifications */}
                <rect className="box" x="680" y="175" width="160" height="90" />
                <rect className="hdr" x="680" y="175" width="160" height="24" rx="6" />
                <text className="lbl" x="690" y="191">reports / recalls</text>
                <text className="fld" x="690" y="215">PK id, FK batch_id</text>
                <text className="fld" x="690" y="230">UQ report_uid</text>
                <text className="fld" x="690" y="245">overall_status</text>
                <text className="fld" x="690" y="258">notifications (FK)</text>
              </svg>
            </div>
          </section>

          {/* DFD + Use Case */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-[#DCE5E7] rounded-xl p-6">
              <h3 className="text-lg font-bold text-[#142B3B] mb-2">4. Data Flow Diagram (Level 1)</h3>
              <ol className="space-y-2.5 text-xs text-[#526675] leading-relaxed">
                <li><strong className="text-[#142B3B]">P1. Authentication:</strong> User Credentials → Verify scrypt Hash → Issue Session Token → Log Audit.</li>
                <li><strong className="text-[#142B3B]">P2. Medicine & Batch Registry:</strong> Product Form + Optional Image → Validate Unique Batch → Store in SQLite → Queue Notification.</li>
                <li><strong className="text-[#142B3B]">P3. Screening & Range Check:</strong> Parameter Measurement → Compare vs Min/Max → Persist PASS/FAIL → Alert if Failed.</li>
                <li><strong className="text-[#142B3B]">P4. AI Analysis:</strong> Batch Results → Gemini AI (or Rule-Based Fallback) → Anomaly & Risk Summary.</li>
                <li><strong className="text-[#142B3B]">P5. Report & Public QR:</strong> Batch Evidence → Render PDF + QR PNG → Public <span className="font-mono">/verify/:id</span> lookup (safe subset only).</li>
              </ol>
            </section>

            <section className="bg-white border border-[#DCE5E7] rounded-xl p-6">
              <h3 className="text-lg font-bold text-[#142B3B] mb-2">5. Use Case & Role Matrix</h3>
              <div className="space-y-3 text-xs text-[#526675]">
                <div>
                  <strong className="text-[#142B3B] block">Admin</strong>
                  Full platform control: Claimed at first run, delete medicines/tests, resolve recalls, view immutable Audit Log, plus all Lab Staff features.
                </div>
                <div>
                  <strong className="text-[#142B3B] block">Laboratory Staff</strong>
                  Register/edit medicines and batches, record screening parameters, run AI quality analysis, generate PDF reports, log recalls.
                </div>
                <div>
                  <strong className="text-[#142B3B] block">Public Viewer</strong>
                  Read-only dashboard/analytics access and public QR verification lookup without exposing sensitive user information.
                </div>
              </div>
            </section>
          </div>

          {/* Setup & Test Cases */}
          <section className="bg-white border border-[#DCE5E7] rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#142B3B]">6. Local Flask Setup & Test Cases</h3>
            <pre className="p-4 rounded-lg bg-[#0E1E29] text-[#E4EDF1] text-xs font-mono overflow-x-auto">
{`unzip MediCheck-Flask-Project.zip && cd MediCheck
python -m venv venv
source venv/bin/activate   # Windows: venv\\Scripts\\activate
pip install -r requirements.txt
cp .env.example .env
python app.py              # Opens http://127.0.0.1:5000
pytest -v                  # Runs automated verification suite`}
            </pre>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {[
                'TC-01: Duplicate batch registration rejected with HTTP 409 validation message.',
                'TC-02: Protected API endpoints return HTTP 401 without valid session token.',
                'TC-03: Public Viewer receives HTTP 403 on write operations (POST/PUT/DELETE).',
                'TC-04: Screening value outside Min–Max logs FAIL and creates alert notification.',
                'TC-05: AI Analysis transparently falls back to deterministic rule engine if key unset.',
                'TC-06: PDF download generates valid A4 binary containing embedded verification QR.',
                'TC-07: Public /verify/:id exposes only medicine/batch summary (no emails/audit).',
                'TC-08: SQLite records persist cleanly on disk across server restarts.',
              ].map((tc) => (
                <div key={tc} className="flex items-start gap-2 p-2.5 rounded-lg bg-[#F5F8F8] border border-[#DCE5E7]">
                  <CheckCircle2 className="w-4 h-4 text-[#16845B] shrink-0 mt-0.5" />
                  <span className="text-[#142B3B]">{tc}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );

  if (user) {
    return (
      <AppShell
        currentPath="/flask-project"
        pageTitle="Flask Source & Documentation"
        pageSubtitle="Downloadable Python Flask project archive, ER/DFD diagrams, schema docs, and test cases"
        onNavigate={onNavigate}
      >
        {content}
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8F8] flex flex-col">
      <header className="bg-white border-b border-[#DCE5E7] h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        <button type="button" onClick={() => onNavigate('/home')}>
          <Logo size="sm" />
        </button>
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => onNavigate('/home')} className="inline-flex items-center gap-1 text-sm font-medium text-[#526675] hover:text-[#142B3B]">
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>
          <button type="button" onClick={() => onNavigate('/login')} className="px-4 py-1.5 text-sm font-semibold text-white bg-[#142B3B] rounded-lg">
            Sign In
          </button>
        </div>
      </header>
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">{content}</main>
    </div>
  );
}
