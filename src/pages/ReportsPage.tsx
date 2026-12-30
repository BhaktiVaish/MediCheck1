import { useEffect, useState, useCallback } from 'react';
import {
  FileText,
  Download,
  Printer,
  ArrowLeft,
  Search,
  QrCode,
  Plus,
  ExternalLink,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { Logo } from '../components/Logo';
import { apiFetch, downloadAuthenticatedFile, formatDate, formatDateTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { ReportSummary, TestResult, Batch } from '../lib/types';

export function ReportsPage({
  selectedId,
  onNavigate,
}: {
  selectedId: number | null;
  onNavigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const canWrite = user?.role === 'Admin' || user?.role === 'Laboratory Staff';

  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Generate report modal inline selector
  const [genBatchId, setGenBatchId] = useState<number>(0);
  const [generating, setGenerating] = useState(false);

  // Detail state
  const [detail, setDetail] = useState<{ report: ReportSummary; tests: TestResult[] } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      const [rRes, bRes] = await Promise.all([
        apiFetch<{ reports: ReportSummary[] }>(`/api/reports?${params.toString()}`),
        apiFetch<{ batches: Batch[] }>('/api/batches'),
      ]);
      setReports(rRes.reports);
      setBatches(bRes.batches);
      setGenBatchId((prev) => prev || bRes.batches[0]?.id || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter]);

  const loadDetail = useCallback(async (id: number) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ report: ReportSummary; tests: TestResult[] }>(`/api/reports/${id}`);
      setDetail(res);
      const qrRes = await apiFetch<{ dataUrl: string }>(`/api/qr/${encodeURIComponent(res.report.verification_id)}`);
      setQrDataUrl(qrRes.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else void loadList();
  }, [selectedId, loadList, loadDetail]);

  const handleGenerate = async () => {
    if (!genBatchId) return;
    setGenerating(true);
    setError('');
    try {
      const res = await apiFetch<{ id: number }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ batchId: genBatchId }),
      });
      onNavigate(`/reports/${res.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate report.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPdf = async (reportId: number, reportUid: string) => {
    setDownloadingPdf(true);
    setError('');
    try {
      await downloadAuthenticatedFile(`/api/reports/${reportId}/pdf`, `${reportUid}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download PDF report.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  // ==================== REPORT DETAIL VIEW ====================
  if (selectedId) {
    const r = detail?.report;
    return (
      <AppShell
        currentPath={`/reports/${selectedId}`}
        pageTitle={r ? r.report_uid : 'Report Details'}
        pageSubtitle={r ? `${r.medicine_name} · Batch ${r.batch_number}` : 'Loading report...'}
        onNavigate={onNavigate}
        headerAction={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/reports')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#142B3B] bg-white border border-[#C2D0D4] rounded-lg whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Reports
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#142B3B] bg-white border border-[#C2D0D4] rounded-lg whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            {r && (
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() => void handleDownloadPdf(r.id, r.report_uid)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingPdf ? 'Generating...' : 'Download PDF'}
              </button>
            )}
          </div>
        }
      >
        {error && (
          <div className="mb-4 bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-2.5 rounded-lg text-sm no-print">
            {error}
          </div>
        )}

        {loading || !r ? (
          <div className="bg-white border border-[#DCE5E7] rounded-xl p-12 text-center text-sm text-[#526675]">
            Loading report...
          </div>
        ) : (
          <article className="print-surface bg-white border border-[#DCE5E7] rounded-xl overflow-hidden max-w-4xl mx-auto">
            {/* Report Header */}
            <div className="bg-[#142B3B] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <Logo light size="md" />
                <p className="text-xs text-[#A5BCC8] mt-1">Smarter Medicine Quality. Transparent Verification.</p>
              </div>
              <div className="sm:text-right text-xs font-mono space-y-0.5">
                <div className="text-sm font-bold text-white">{r.report_uid}</div>
                <div className="text-[#C3D5DF]">Verification ID: {r.verification_id}</div>
                <div className="text-[#A5BCC8]">{formatDateTime(r.created_at)}</div>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-8">
              {/* Status Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F5F8F8] border border-[#DCE5E7]">
                <div>
                  <div className="text-xs text-[#526675]">Overall Screening Status</div>
                  <div className={`text-2xl font-bold mt-0.5 ${
                    r.overall_status === 'PASS' ? 'text-[#16845B]' : r.overall_status === 'FAIL' ? 'text-[#C94F4F]' : 'text-[#087F82]'
                  }`}>
                    {r.overall_status}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Analysis Engine</div>
                  <div className="text-sm font-semibold text-[#142B3B] mt-1.5">{r.ai_engine}</div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Responsible User</div>
                  <div className="text-sm font-semibold text-[#142B3B] mt-1.5">
                    {r.generated_by_name}
                    <span className="block text-xs font-normal text-[#526675]">{r.generated_by_role}</span>
                  </div>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-6 text-sm border-b border-[#DCE5E7] pb-6">
                <div>
                  <div className="text-xs text-[#526675]">Medicine Name</div>
                  <div className="font-semibold text-[#142B3B] mt-0.5">{r.medicine_name}</div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Manufacturer</div>
                  <div className="font-semibold text-[#142B3B] mt-0.5">{r.manufacturer}</div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Category</div>
                  <div className="font-semibold text-[#142B3B] mt-0.5">{r.category}</div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Batch Number</div>
                  <div className="font-mono font-semibold text-[#142B3B] mt-0.5">{r.batch_number}</div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Manufacturing Date</div>
                  <div className="font-mono text-[#142B3B] mt-0.5">{formatDate(r.manufacturing_date)}</div>
                </div>
                <div>
                  <div className="text-xs text-[#526675]">Expiry Date</div>
                  <div className="font-mono text-[#142B3B] mt-0.5">{formatDate(r.expiry_date)}</div>
                </div>
              </div>

              {/* Recorded Parameter Results Table */}
              <div>
                <h3 className="text-base font-bold text-[#142B3B] mb-3">Testing Parameters & Results</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b-2 border-[#142B3B] text-xs font-semibold text-[#142B3B]">
                        <th className="py-2 pr-4">Parameter</th>
                        <th className="py-2 pr-4 text-right">Measured</th>
                        <th className="py-2 pr-4">Reference Limits</th>
                        <th className="py-2 pr-4">Test Date</th>
                        <th className="py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF3F4]">
                      {(detail?.tests ?? []).map((t) => (
                        <tr key={t.id}>
                          <td className="py-3 pr-4">
                            <div className="font-semibold text-[#142B3B]">{t.parameter_name}</div>
                            {t.notes && <div className="text-xs text-[#526675]">{t.notes}</div>}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums text-xs">
                            {t.unit === 'Grade'
                              ? t.measured_text || (t.measured_value === 1 ? 'Conforms' : 'Non-conforming')
                              : `${t.measured_value?.toFixed(2)} ${t.unit}`}
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-[#526675]">
                            {t.unit === 'Grade'
                              ? 'Grade 1'
                              : `${t.min_limit?.toFixed(2)} – ${t.max_limit?.toFixed(2)} ${t.unit}`}
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-[#526675] whitespace-nowrap">
                            {formatDate(t.test_date)}
                          </td>
                          <td className={`py-3 text-right text-xs font-bold ${
                            t.status === 'PASS' ? 'text-[#16845B]' : 'text-[#C94F4F]'
                          }`}>
                            {t.status}
                          </td>
                        </tr>
                      ))}
                      {(detail?.tests ?? []).length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-xs text-[#526675]">
                            No screening parameters recorded for this batch.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Summary & QR Verification Footer */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-4 border-t border-[#DCE5E7]">
                <div className="md:col-span-8 space-y-3">
                  <h3 className="text-base font-bold text-[#142B3B]">Decision-Support Summary</h3>
                  <p className="text-sm text-[#142B3B] leading-relaxed">{r.summary}</p>
                  {r.ai_analysis?.recommendations && r.ai_analysis.recommendations.length > 0 && (
                    <ul className="list-disc list-inside text-xs text-[#526675] space-y-1 pt-1">
                      {r.ai_analysis.recommendations.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="md:col-span-4 flex flex-col items-center md:items-end justify-center">
                  <div className="p-3 rounded-xl border border-[#DCE5E7] bg-white text-center">
                    {qrDataUrl ? (
                      <img src={qrDataUrl} alt={`QR code for ${r.verification_id}`} className="w-32 h-32 mx-auto" />
                    ) : (
                      <div className="w-32 h-32 flex items-center justify-center bg-[#F5F8F8]">
                        <QrCode className="w-10 h-10 text-[#526675]" />
                      </div>
                    )}
                    <div className="text-[11px] font-mono font-semibold text-[#087F82] mt-2">
                      {r.verification_id}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/verify/${encodeURIComponent(r.verification_id)}`)}
                      className="no-print mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#142B3B] hover:underline"
                    >
                      Open public verification
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-[#526675] pt-4 border-t border-[#DCE5E7] leading-relaxed">
                This report reflects software-based comparison of recorded screening measurements against configured reference limits and automated decision-support notes. It does not certify physical medicine safety or substitute for accredited laboratory testing and regulatory approval.
              </div>
            </div>
          </article>
        )}
      </AppShell>
    );
  }

  // ==================== REPORT LIST VIEW ====================
  return (
    <AppShell
      currentPath="/reports"
      pageTitle="Testing Reports"
      pageSubtitle="Generate, browse, print, and download PDF reports linked to public QR codes"
      onNavigate={onNavigate}
    >
      {error && (
        <div className="mb-4 bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-2.5 rounded-lg text-sm">
          {error}
        </div>
      )}

      {canWrite && (
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-5 mb-6 flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="flex-1 min-w-0">
            <label htmlFor="gen-batch" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
              Generate New Verification Report for Batch
            </label>
            <select
              id="gen-batch"
              value={genBatchId}
              onChange={(e) => setGenBatchId(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm border border-[#C2D0D4] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#087F82]"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.medicine_name} — {b.batch_number} ({b.test_count ?? 0} recorded checks)
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={generating || !genBatchId}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {generating ? 'Generating...' : 'Generate Report'}
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-[#DCE5E7] rounded-xl p-4 mb-6 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#526675] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by report ID, batch number, verification ID, or medicine..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82]"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          <option value="PASS">PASS</option>
          <option value="FAIL">FAIL</option>
          <option value="PENDING">PENDING</option>
        </select>
      </div>

      {/* Reports Table */}
      <div className="bg-white border border-[#DCE5E7] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F5F8F8] border-b border-[#DCE5E7] text-xs font-semibold text-[#526675]">
              <tr>
                <th className="py-3 px-5">Report ID</th>
                <th className="py-3 px-4">Medicine · Batch</th>
                <th className="py-3 px-4">Issued</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F4]">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-[#F5F8F8]/60">
                  <td className="py-3.5 px-5">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/reports/${r.id}`)}
                      className="font-mono font-semibold text-[#087F82] hover:underline"
                    >
                      {r.report_uid}
                    </button>
                    <div className="text-[11px] font-mono text-[#6B7F8D]">{r.verification_id}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-[#142B3B]">{r.medicine_name}</div>
                    <div className="text-xs font-mono text-[#526675]">{r.batch_number}</div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#526675] whitespace-nowrap">
                    {formatDate(r.created_at)}
                  </td>
                  <td className={`py-3.5 px-4 text-xs font-bold ${
                    r.overall_status === 'PASS' ? 'text-[#16845B]' : r.overall_status === 'FAIL' ? 'text-[#C94F4F]' : 'text-[#526675]'
                  }`}>
                    {r.overall_status}
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/reports/${r.id}`)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#142B3B] hover:text-[#087F82]"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadPdf(r.id, r.report_uid)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F82] hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && reports.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-[#526675]">
                    No reports match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
