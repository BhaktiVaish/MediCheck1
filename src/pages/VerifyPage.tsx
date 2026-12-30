import { useEffect, useState, type FormEvent } from 'react';
import { QrCode, Search, CheckCircle2, XCircle, AlertTriangle, Copy, Check, ArrowLeft } from 'lucide-react';
import { Logo } from '../components/Logo';
import { AppShell } from '../components/AppShell';
import { apiFetch, formatDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface PublicVerificationData {
  verificationId: string;
  medicineName: string;
  manufacturer: string;
  category: string;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  daysToExpiry: number;
  batchStatus: string;
  testSummary: {
    totalRecorded: number;
    passed: number;
    failed: number;
    parameters: Array<{ name: string; status: string; testDate: string }>;
  };
  report: {
    reportUid: string;
    overallStatus: string;
    summary: string;
    issuedAt: string;
  } | null;
  activeRecall: {
    severity: string;
    status: string;
    issued_date: string;
    reason: string;
  } | null;
  disclaimer: string;
}

const SAMPLE_IDS = ['VRF-PAR-2601A', 'VRF-AZM-2512E', 'VRF-IBU-2604G', 'MC-AMX-2509'];

export function VerifyPage({
  code,
  onNavigate,
}: {
  code?: string;
  onNavigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const [inputCode, setInputCode] = useState(code || '');
  const [result, setResult] = useState<PublicVerificationData | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [verifyUrl, setVerifyUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const performLookup = async (target: string) => {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    setResult(null);
    setQrDataUrl('');
    try {
      const data = await apiFetch<PublicVerificationData>(`/api/verify/${encodeURIComponent(clean)}`);
      setResult(data);
      const qr = await apiFetch<{ dataUrl: string; verifyUrl: string }>(
        `/api/qr/${encodeURIComponent(data.verificationId)}`
      );
      setQrDataUrl(qr.dataUrl);
      setVerifyUrl(qr.verifyUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification record not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (code) {
      setInputCode(code);
      void performLookup(code);
    }
  }, [code]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = inputCode.trim();
    if (!clean) return;
    onNavigate(`/verify/${encodeURIComponent(clean)}`);
  };

  const handleCopy = async () => {
    if (!verifyUrl) return;
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const innerContent = (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-[#DCE5E7] rounded-xl p-6">
        <h2 className="text-lg font-bold text-[#142B3B] mb-1">Public Batch Verification</h2>
        <p className="text-xs text-[#526675] mb-4">
          Enter a Verification ID or Batch Number (or scan a MediCheck report QR code) to inspect public-safe screening records. Private user accounts and internal audit logs are never exposed.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#526675] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="e.g. VRF-PAR-2601A or MC-AZM-2512"
              className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
          >
            {loading ? 'Checking...' : 'Verify Record'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#526675]">
          <span>Sample IDs:</span>
          {SAMPLE_IDS.map((sid) => (
            <button
              key={sid}
              type="button"
              onClick={() => onNavigate(`/verify/${encodeURIComponent(sid)}`)}
              className="font-mono text-[#087F82] hover:underline"
            >
              {sid}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] rounded-xl p-5 text-sm flex items-start gap-2.5">
          <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <strong className="block">Verification Lookup Failed</strong>
            <span>{error}</span>
          </div>
        </div>
      )}

      {result && (
        <div className="bg-white border border-[#DCE5E7] rounded-xl overflow-hidden">
          {result.activeRecall && (
            <div className="bg-[#FAECEC] border-b border-[#ECC1C1] px-6 py-4 flex items-start gap-3 text-sm text-[#992F2F]">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[#C94F4F]" />
              <div>
                <div className="font-bold">Active {result.activeRecall.severity} Recall Notice ({formatDate(result.activeRecall.issued_date)})</div>
                <p className="text-xs mt-0.5">{result.activeRecall.reason}</p>
              </div>
            </div>
          )}

          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-8 space-y-5">
              <div>
                <div className="text-xs font-mono font-semibold text-[#087F82]">{result.verificationId}</div>
                <h3 className="text-2xl font-bold text-[#142B3B] mt-0.5">{result.medicineName}</h3>
                <p className="text-sm text-[#526675]">{result.manufacturer} · {result.category}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#DCE5E7] text-sm">
                <div>
                  <div className="text-xs text-[#526675]">Batch Number</div>
                  <div className="font-mono font-semibold text-[#142B3B] mt-0.5">{result.batchNumber}</div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Batch Status</div>
                  <div className={`font-semibold mt-0.5 ${
                    result.batchStatus === 'Recalled' || result.batchStatus === 'Expired'
                      ? 'text-[#C94F4F]'
                      : result.batchStatus === 'Quarantined'
                        ? 'text-[#B45309]'
                        : 'text-[#16845B]'
                  }`}>
                    {result.batchStatus}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Manufacturing Date</div>
                  <div className="font-mono text-[#142B3B] mt-0.5">{formatDate(result.manufacturingDate)}</div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Expiry Date</div>
                  <div className={`font-mono mt-0.5 ${result.daysToExpiry < 0 ? 'text-[#C94F4F] font-semibold' : 'text-[#142B3B]'}`}>
                    {formatDate(result.expiryDate)}
                  </div>
                </div>
              </div>

              {/* Recorded Screening Summary */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-bold text-[#142B3B]">Recorded Test Summary</h4>
                  <span className="text-xs font-mono text-[#526675]">
                    {result.testSummary.passed} Pass · {result.testSummary.failed} Fail ({result.testSummary.totalRecorded} total)
                  </span>
                </div>
                {result.testSummary.parameters.length > 0 ? (
                  <ul className="divide-y divide-[#EEF3F4] border border-[#DCE5E7] rounded-lg px-4">
                    {result.testSummary.parameters.map((p, idx) => (
                      <li key={idx} className="py-2.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-[#142B3B]">{p.name}</span>
                        <span className="inline-flex items-center gap-2 font-mono">
                          <span className="text-[#6B7F8D]">{formatDate(p.testDate)}</span>
                          <span className={`font-bold ${p.status === 'PASS' ? 'text-[#16845B]' : 'text-[#C94F4F]'}`}>
                            {p.status}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#526675]">No screening test records have been logged for this batch yet.</p>
                )}
              </div>

              {result.report && (
                <div className="p-4 rounded-lg bg-[#F5F8F8] border border-[#DCE5E7] text-xs space-y-1">
                  <div className="flex items-center justify-between font-semibold text-[#142B3B]">
                    <span>Latest Report: <span className="font-mono">{result.report.reportUid}</span></span>
                    <span className={
                      result.report.overallStatus === 'PASS'
                        ? 'inline-flex items-center gap-1 text-[#16845B]'
                        : 'inline-flex items-center gap-1 text-[#C94F4F]'
                    }>
                      {result.report.overallStatus === 'PASS' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                      {result.report.overallStatus}
                    </span>
                  </div>
                  <p className="text-[#526675] leading-relaxed">{result.report.summary}</p>
                </div>
              )}
            </div>

            <div className="md:col-span-4 flex flex-col items-center justify-start">
              <div className="w-full p-4 rounded-xl border border-[#DCE5E7] bg-[#F5F8F8] text-center">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt={`QR code for ${result.verificationId}`} className="w-40 h-40 mx-auto rounded bg-white p-2 border border-[#DCE5E7]" />
                ) : (
                  <div className="w-40 h-40 mx-auto flex items-center justify-center bg-white rounded border border-[#DCE5E7]">
                    <QrCode className="w-12 h-12 text-[#526675]" />
                  </div>
                )}
                <div className="text-xs font-mono font-semibold text-[#142B3B] mt-3">{result.verificationId}</div>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#142B3B] bg-white border border-[#C2D0D4] hover:border-[#142B3B] rounded-lg"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#16845B]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Link Copied' : 'Copy Verification Link'}
                </button>
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-[#F5F8F8] border-t border-[#DCE5E7] text-xs text-[#526675]">
            {result.disclaimer}
          </div>
        </div>
      )}
    </div>
  );

  // Logged-in users get full AppShell; public visitors get clean standalone header!
  if (user) {
    return (
      <AppShell
        currentPath={code ? `/verify/${code}` : '/verify'}
        pageTitle="QR Verification"
        pageSubtitle="Inspect privacy-safe public batch verification records and generate QR codes"
        onNavigate={onNavigate}
      >
        {innerContent}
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
          <button
            type="button"
            onClick={() => onNavigate('/home')}
            className="inline-flex items-center gap-1 text-sm font-medium text-[#526675] hover:text-[#142B3B]"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="px-4 py-1.5 text-sm font-semibold text-white bg-[#142B3B] hover:bg-[#1E3D52] rounded-lg"
          >
            Sign In
          </button>
        </div>
      </header>
      <main className="flex-1 px-4 sm:px-6 py-10">{innerContent}</main>
    </div>
  );
}
