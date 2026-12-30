import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Menu,
  X,
  CheckCircle2,
  FlaskConical,
  QrCode,
  FileText,
  Sparkles,
  CalendarClock,
  ShieldCheck,
  Database,
  Film,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

const HERO_IMG = '/src/assets/images/hero_medicheck_lab_1798648664673.jpg';
const WORKFLOW_IMG = '/src/assets/images/medicheck_workflow_qc_1798648666287.jpg';
const SAMPLE_IMG = '/src/assets/images/medicheck_batch_sample_1798648665535.jpg';

export function HomePage({ onNavigate }: HomePageProps) {
  const { user } = useAuth();
  const [mobileMenu, setMobileMenu] = useState(false);

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactOrg, setContactOrg] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [verifyInput, setVerifyInput] = useState('');

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setContactFeedback(null);
    setContactSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          organization: contactOrg,
          message: contactMessage,
        }),
      });
      setContactFeedback({ type: 'success', text: res.message });
      setContactName('');
      setContactEmail('');
      setContactOrg('');
      setContactMessage('');
    } catch (err) {
      setContactFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to send message right now.',
      });
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleQuickVerify = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = verifyInput.trim();
    if (!cleaned) return;
    onNavigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen bg-[#F5F8F8] text-[#142B3B] flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#DCE5E7]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F82] rounded"
          >
            <Logo />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#526675]">
            <a href="#home" className="hover:text-[#142B3B] transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#how-it-works" className="hover:text-[#142B3B] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/verify')}
              className="hover:text-[#142B3B] transition-colors whitespace-nowrap shrink-0"
            >
              Verify Batch
            </button>
            <a href="#contact" className="hover:text-[#142B3B] transition-colors whitespace-nowrap shrink-0">
              Contact Us
            </a>
            {!user && (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="hover:text-[#142B3B] transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </button>
            )}
          </nav>

          <div className="hidden md:flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F82] focus-visible:ring-offset-2"
              >
                Open Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#142B3B] hover:bg-[#1E3D52] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F82] focus-visible:ring-offset-2"
              >
                Register
              </button>
            )}
          </div>

          <button
            type="button"
            aria-label={mobileMenu ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileMenu((v) => !v)}
            className="md:hidden p-2 rounded-lg text-[#142B3B] hover:bg-[#F5F8F8]"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="md:hidden border-t border-[#DCE5E7] bg-white px-4 py-4 space-y-2">
            <a
              href="#home"
              onClick={() => setMobileMenu(false)}
              className="block py-2 text-sm font-medium text-[#142B3B]"
            >
              Home
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenu(false)}
              className="block py-2 text-sm font-medium text-[#142B3B]"
            >
              How It Works
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenu(false);
                onNavigate('/verify');
              }}
              className="block w-full text-left py-2 text-sm font-medium text-[#142B3B]"
            >
              Verify Batch
            </button>
            <a
              href="#contact"
              onClick={() => setMobileMenu(false)}
              className="block py-2 text-sm font-medium text-[#142B3B]"
            >
              Contact Us
            </a>
            <div className="pt-2 border-t border-[#DCE5E7] flex gap-2">
              {user ? (
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard')}
                  className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#087F82] rounded-lg"
                >
                  Open Dashboard
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="flex-1 py-2.5 text-sm font-semibold text-[#142B3B] border border-[#C2D0D4] rounded-lg"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#142B3B] rounded-lg"
                  >
                    Register
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section id="home" className="bg-white border-b border-[#DCE5E7]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-sm font-semibold text-[#087F82] mb-4">
                  Smarter Medicine Quality. Transparent Verification.
                </p>
                <h1 className="text-[clamp(2.25rem,4.2vw,3.5rem)] leading-[1.08] font-bold tracking-tight text-[#142B3B] mb-5">
                  Trust Every Batch. Verify the Evidence.
                </h1>
                <p className="text-[16px] leading-relaxed text-[#526675] max-w-xl mb-8">
                  MediCheck helps pharmaceutical quality teams register batches, compare recorded screening measurements against configured reference limits, run decision-support anomaly reviews, and publish QR-verifiable reports backed by a relational SQLite audit trail.
                </p>

                <div className="flex flex-wrap items-center gap-4 mb-8">
                  <button
                    type="button"
                    onClick={() => onNavigate(user ? '/dashboard' : '/register')}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F82] focus-visible:ring-offset-2"
                  >
                    Get Started
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#how-it-works"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#142B3B] border border-[#C2D0D4] hover:border-[#142B3B] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Explore Workflow
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('/demo-video')}
                    className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#087F82] hover:text-[#06696C] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Film className="w-4 h-4" />
                    Watch Demo Video
                  </button>
                </div>

                {/* Inline public verification lookup */}
                <form onSubmit={handleQuickVerify} className="pt-6 border-t border-[#DCE5E7] max-w-md">
                  <label htmlFor="hero-verify" className="block text-xs font-semibold text-[#526675] mb-2">
                    Public Batch Lookup · Try <span className="font-mono text-[#142B3B]">VRF-PAR-2601A</span> or <span className="font-mono text-[#142B3B]">MC-AZM-2512</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="hero-verify"
                      type="text"
                      value={verifyInput}
                      onChange={(e) => setVerifyInput(e.target.value)}
                      placeholder="Enter Verification ID or Batch Number"
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-[#F5F8F8] border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82] focus:bg-white font-mono"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 text-sm font-semibold text-[#142B3B] bg-white border border-[#142B3B] hover:bg-[#142B3B] hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Verify
                    </button>
                  </div>
                </form>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="w-full rounded-xl overflow-hidden border border-[#DCE5E7] bg-[#E6ECEE] relative min-h-[320px] lg:min-h-[420px]">
                  <img
                    src={HERO_IMG}
                    alt="Modern pharmaceutical quality control laboratory with analytical instrumentation and sealed medicine vials"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#142B3B]/85 via-[#142B3B]/45 to-transparent p-6">
                    <p className="text-xs font-medium text-[#CBE3E6]">
                      Software-based Quality Intelligence · Decision-Support Platform
                    </p>
                    <p className="text-sm font-semibold text-white mt-0.5">
                      Every test comparison, expiry alert, and verification report stored with complete batch traceability.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Proof Strip (Real architectural scope facts) */}
        <section className="bg-[#102432] bg-clinical-grid text-white border-b border-[#0B1924]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white">9 Tables</div>
              <div className="text-xs text-[#A5BCC8] mt-1">Normalized SQLite relational schema with foreign keys</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white">6 Core Checks</div>
              <div className="text-xs text-[#A5BCC8] mt-1">pH, Dissolution, Assay, Moisture, Weight & Visual</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white">PDF + QR</div>
              <div className="text-xs text-[#A5BCC8] mt-1">Downloadable reports linked to public verification pages</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white">3 Roles</div>
              <div className="text-xs text-[#A5BCC8] mt-1">Admin, Laboratory Staff, and Public Viewer permissions</div>
            </div>
          </div>
        </section>

        {/* Three-Step Workflow: Register, Test, Report */}
        <section id="how-it-works" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-2xl mb-12">
            <h2 className="text-3xl font-bold tracking-tight text-[#142B3B] mb-3">
              How MediCheck Works
            </h2>
            <p className="text-[16px] text-[#526675] leading-relaxed">
              A transparent, auditable three-step workflow designed for pharmaceutical quality assurance documentation and batch-level verification.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <article className="bg-white border border-[#DCE5E7] rounded-xl p-6 flex flex-col">
              <div className="text-sm font-mono font-semibold text-[#087F82] mb-3">01. Register</div>
              <h3 className="text-xl font-bold text-[#142B3B] mb-2">Log Medicine & Batch Records</h3>
              <p className="text-sm text-[#526675] leading-relaxed mb-5">
                Capture manufacturer details, category, unique batch number, manufacturing and expiry dates, and optional product photography with automatic duplicate-batch validation.
              </p>
              <div className="mt-auto rounded-lg overflow-hidden border border-[#DCE5E7] aspect-[4/3] bg-[#EBF1F2]">
                <img
                  src={SAMPLE_IMG}
                  alt="Pharmaceutical carton, amber glass bottle, and blister strip prepared for batch registration"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
              </div>
            </article>

            <article className="bg-white border border-[#DCE5E7] rounded-xl p-6 flex flex-col">
              <div className="text-sm font-mono font-semibold text-[#087F82] mb-3">02. Test</div>
              <h3 className="text-xl font-bold text-[#142B3B] mb-2">Screen Against Reference Limits</h3>
              <p className="text-sm text-[#526675] leading-relaxed mb-5">
                Record multi-parameter observations such as pH, Assay, Dissolution, Moisture Content, Weight Variation, and Visual Inspection. Software flags pass/fail variance immediately and supports AI anomaly review.
              </p>
              <div className="mt-auto rounded-lg overflow-hidden border border-[#DCE5E7] aspect-[4/3] bg-[#EBF1F2]">
                <img
                  src={WORKFLOW_IMG}
                  alt="Analytical laboratory balance, volumetric flasks, and calibrated pipette"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
              </div>
            </article>

            <article className="bg-white border border-[#DCE5E7] rounded-xl p-6 flex flex-col">
              <div className="text-sm font-mono font-semibold text-[#087F82] mb-3">03. Report</div>
              <h3 className="text-xl font-bold text-[#142B3B] mb-2">Publish PDF & QR Verification</h3>
              <p className="text-sm text-[#526675] leading-relaxed mb-5">
                Generate uniquely numbered reports with full parameter tables, decision-support summaries, downloadable PDFs, and scannable QR codes pointing to a privacy-safe public verification page.
              </p>
              <div className="mt-auto rounded-lg border border-[#DCE5E7] bg-[#F5F8F8] aspect-[4/3] p-5 flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-[#526675] font-mono">MC-RPT-2026-0001</div>
                    <div className="text-sm font-bold text-[#142B3B] mt-0.5">Paracetamol 500mg</div>
                    <div className="text-xs text-[#526675]">Batch MC-PAR-2601</div>
                  </div>
                  <QrCode className="w-10 h-10 text-[#142B3B] shrink-0" strokeWidth={1.5} />
                </div>
                <div className="space-y-1.5 border-t border-[#DCE5E7] pt-3 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-[#526675]">Assay</span>
                    <span className="text-[#16845B] font-semibold">99.40 % · PASS</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#526675]">Dissolution</span>
                    <span className="text-[#16845B] font-semibold">92.80 % · PASS</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#526675]">Moisture</span>
                    <span className="text-[#16845B] font-semibold">2.10 % · PASS</span>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Feature Highlights — Asymmetric Bento Grid */}
        <section className="bg-white border-y border-[#DCE5E7] py-16 lg:py-24">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <h2 className="text-3xl font-bold tracking-tight text-[#142B3B] mb-3">
                Built for Real Quality Operations
              </h2>
              <p className="text-[16px] text-[#526675]">
                Every module reads and writes directly to the SQLite relational database with strict input validation and role-based permissions.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-[#F5F8F8] border border-[#DCE5E7] rounded-xl p-6">
                <Sparkles className="w-5 h-5 text-[#087F82] mb-3" strokeWidth={1.75} />
                <h3 className="text-lg font-bold text-[#142B3B] mb-2">
                  AI-Assisted Anomaly & Trend Review
                </h3>
                <p className="text-sm text-[#526675] leading-relaxed max-w-2xl">
                  Automatically evaluates recorded screening results to identify out-of-range parameters, near-boundary warnings (within 15% of reference thresholds), and cross-parameter correlations such as elevated moisture paired with reduced dissolution. Uses server-side Gemini analysis when configured and transparently falls back to deterministic statistical rules otherwise.
                </p>
              </div>

              <div className="bg-[#F5F8F8] border border-[#DCE5E7] rounded-xl p-6">
                <FlaskConical className="w-5 h-5 text-[#087F82] mb-3" strokeWidth={1.75} />
                <h3 className="text-lg font-bold text-[#142B3B] mb-2">Reference Range Engine</h3>
                <p className="text-sm text-[#526675] leading-relaxed">
                  Compares entered measurements against editable lower and upper bounds with clear human-readable pass/fail explanations.
                </p>
              </div>

              <div className="bg-[#F5F8F8] border border-[#DCE5E7] rounded-xl p-6">
                <FileText className="w-5 h-5 text-[#087F82] mb-3" strokeWidth={1.75} />
                <h3 className="text-lg font-bold text-[#142B3B] mb-2">Branded PDF & Print</h3>
                <p className="text-sm text-[#526675] leading-relaxed">
                  Generates downloadable A4 PDF dossiers containing batch metadata, results tables, AI notes, and embedded QR verification codes.
                </p>
              </div>

              <div className="bg-[#F5F8F8] border border-[#DCE5E7] rounded-xl p-6">
                <CalendarClock className="w-5 h-5 text-[#087F82] mb-3" strokeWidth={1.75} />
                <h3 className="text-lg font-bold text-[#142B3B] mb-2">Expiry & Recall Watch</h3>
                <p className="text-sm text-[#526675] leading-relaxed">
                  Tracks expired, 30-day, and 60-day approaching batches using live date math alongside Class I–III recall workflows.
                </p>
              </div>

              <div className="bg-[#F5F8F8] border border-[#DCE5E7] rounded-xl p-6">
                <ShieldCheck className="w-5 h-5 text-[#087F82] mb-3" strokeWidth={1.75} />
                <h3 className="text-lg font-bold text-[#142B3B] mb-2">RBAC & Audit Logs</h3>
                <p className="text-sm text-[#526675] leading-relaxed">
                  Salted password hashing, protected endpoints, and an Admin-only chronological audit trail of logins, edits, tests, and downloads.
                </p>
              </div>
            </div>

            {/* Flask Download Note */}
            <div className="mt-8 bg-[#142B3B] text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-[#58D2D4] mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-base font-bold">Full Python Flask Source Package Included</h3>
                  <p className="text-sm text-[#B8CCD6] mt-0.5">
                    This live preview runs on Node.js + SQLite because Flask is not installed in this container. Browse and download the complete runnable Flask + SQLite + ReportLab + qrcode project bundle inside the app.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/flask-project')}
                className="px-4 py-2.5 text-sm font-semibold text-[#142B3B] bg-white hover:bg-[#E6F3F3] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Inspect Flask Package
              </button>
            </div>
          </div>
        </section>

        {/* Benefits + Scope Honesty */}
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5">
              <h2 className="text-3xl font-bold tracking-tight text-[#142B3B] mb-3">
                Clear Evidence, Honest Scope
              </h2>
              <p className="text-sm text-[#526675] leading-relaxed">
                MediCheck is built to support transparent documentation and software-based verification workflows. It clearly distinguishes digital range comparison from physical laboratory certification.
              </p>
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              {[
                {
                  title: 'Traceable Batch History',
                  body: 'Every batch links back to its manufacturer, dates, individual parameter entries, generated reports, and recall notices.',
                },
                {
                  title: 'Role-Appropriate Access',
                  body: 'Laboratory Staff record measurements and generate reports, Admins control deletions and audit logs, and Public Viewers verify safely.',
                },
                {
                  title: 'Privacy-Safe Public QR',
                  body: 'Scanning a verification code displays only medicine name, batch dates, status, and summary counts—never internal user accounts.',
                },
                {
                  title: 'Decision-Support Discipline',
                  body: 'AI-assisted outputs are clearly labeled as decision-support summaries, never medical diagnoses or regulatory approvals.',
                },
              ].map((b) => (
                <div key={b.title} className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#16845B] mt-0.5 shrink-0" strokeWidth={1.75} />
                  <div>
                    <h3 className="text-sm font-bold text-[#142B3B]">{b.title}</h3>
                    <p className="text-sm text-[#526675] mt-1 leading-relaxed">{b.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Contact Section */}
        <section id="contact" className="bg-white border-t border-[#DCE5E7] py-16 lg:py-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5">
              <h2 className="text-3xl font-bold tracking-tight text-[#142B3B] mb-3">
                Contact the MediCheck Team
              </h2>
              <p className="text-sm text-[#526675] leading-relaxed mb-6">
                Questions about deployment, database schema documentation, or integrating laboratory workflows? Send a message and it will be logged directly in the platform database.
              </p>
              <div className="space-y-3 text-sm text-[#142B3B] border-t border-[#DCE5E7] pt-6">
                <div>
                  <span className="text-[#526675]">Project Title:</span>{' '}
                  <span className="font-medium">AI-Assisted Medicine Quality Intelligence and Verification System</span>
                </div>
                <div>
                  <span className="text-[#526675]">Email:</span>{' '}
                  <span className="font-mono text-[13px]">quality@medicheck.example</span>
                </div>
                <div>
                  <span className="text-[#526675]">Documentation:</span>{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/flask-project')}
                    className="text-[#087F82] font-semibold hover:underline"
                  >
                    Architecture, ER Diagram & Flask Bundle
                  </button>
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => void handleContactSubmit(e)}
              className="lg:col-span-7 bg-[#F5F8F8] border border-[#DCE5E7] rounded-xl p-6 sm:p-8 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="c-name" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="c-name"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Dr. Aisha Kulkarni"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82]"
                  />
                </div>
                <div>
                  <label htmlFor="c-email" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="c-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="name@organization.org"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="c-org" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                  Organization / Department (Optional)
                </label>
                <input
                  id="c-org"
                  value={contactOrg}
                  onChange={(e) => setContactOrg(e.target.value)}
                  placeholder="Quality Assurance Laboratory"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82]"
                />
              </div>

              <div>
                <label htmlFor="c-msg" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                  Message
                </label>
                <textarea
                  id="c-msg"
                  rows={4}
                  required
                  minLength={10}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Describe your inquiry or verification workflow question..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82] resize-y"
                />
              </div>

              {contactFeedback && (
                <div
                  className={`text-sm px-4 py-2.5 rounded-lg border ${
                    contactFeedback.type === 'success'
                      ? 'bg-[#E8F4EF] text-[#16845B] border-[#B6DFCD]'
                      : 'bg-[#FAECEC] text-[#C94F4F] border-[#ECC1C1]'
                  }`}
                >
                  {contactFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={contactSubmitting}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-[#142B3B] hover:bg-[#1E3D52] disabled:opacity-60 rounded-lg transition-colors"
              >
                {contactSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-[#142B3B] text-[#B8CCD6] border-t border-[#0F2230]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <Logo light size="sm" />
            <p className="text-xs text-[#8FA8B6] mt-2 max-w-md">
              Software-based medicine quality intelligence and transparent batch verification. Not a substitute for accredited physical laboratory testing or regulatory certification.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium">
            <a href="#home" className="hover:text-white transition-colors">Home</a>
            <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
            <button type="button" onClick={() => onNavigate('/verify')} className="hover:text-white transition-colors">Verify Batch</button>
            <button type="button" onClick={() => onNavigate('/demo-video')} className="hover:text-white transition-colors">Demo Video</button>
            <button type="button" onClick={() => onNavigate('/flask-project')} className="hover:text-white transition-colors">Flask Package</button>
            <button type="button" onClick={() => onNavigate('/login')} className="hover:text-white transition-colors">Login</button>
            <button type="button" onClick={() => onNavigate('/register')} className="hover:text-white transition-colors">Register</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
