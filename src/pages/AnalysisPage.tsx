import { useEffect, useState, useCallback } from 'react';
import { Sparkles, AlertTriangle, CheckCircle2, Info, FileText } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiFetch, formatDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Batch, AnalysisResult } from '../lib/types';

export function AnalysisPage({
  initialBatchId,
  onNavigate,
}: {
  initialBatchId?: number | null;
  onNavigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const canWrite = user?.role === 'Admin' || user?.role === 'Laboratory Staff';

  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<number>(initialBatchId || 0);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analyzedBatch, setAnalyzedBatch] = useState<Batch | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const loadBatches = useCallback(async () => {
    try {
      const res = await apiFetch<{ batches: Batch[] }>('/api/batches');
      setBatches(res.batches);
      setSelectedBatchId((prev) => prev || initialBatchId || res.batches.find((b) => (b.fail_count ?? 0) > 0)?.id || res.batches[0]?.id || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load batches.');
    }
  }, [initialBatchId]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  const runAnalysis = useCallback(async (batchId: number) => {
    if (!batchId) return;
    setRunning(true);
    setError('');
    try {
      const res = await apiFetch<{ analysis: AnalysisResult }>(`/api/analysis/${batchId}`, {
        method: 'POST',
      });
      setAnalysis(res.analysis);
      setAnalyzedBatch(batches.find((b) => b.id === batchId) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis request failed.');
    } finally {
      setRunning(false);
    }
  }, [batches]);

  const handleGenerateReport = async () => {
    if (!selectedBatchId) return;
    try {
      const res = await apiFetch<{ id: number }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ batchId: selectedBatchId }),
      });
      onNavigate(`/reports/${res.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create report.');
    }
  };

  const activeBatch = batches.find((b) => b.id === selectedBatchId) ?? analyzedBatch;

  const riskColor = (level: AnalysisResult['riskLevel']) => {
    if (level === 'Critical' || level === 'High') return 'text-[#C94F4F]';
    if (level === 'Moderate') return 'text-[#B45309]';
    return 'text-[#16845B]';
  };

  return (
    <AppShell
      currentPath="/analysis"
      pageTitle="AI-Assisted Quality Analysis"
      pageSubtitle="Anomaly detection, limit-margin review, and batch quality synthesis"
      onNavigate={onNavigate}
    >
      {/* Prominent Decision-Support Disclaimer */}
      <div className="mb-6 bg-[#FEF5E7] border border-[#F1D5A7] rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#7C4706]">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
        <p className="leading-relaxed">
          <strong>Decision-Support Information Only:</strong> Automated outputs summarize recorded screening entries against configured limits. They do not represent physical laboratory certification, medical judgment, or regulatory approval.
        </p>
      </div>

      {/* Selector Bar */}
      <div className="bg-white border border-[#DCE5E7] rounded-xl p-5 mb-6 flex flex-col md:flex-row md:items-end gap-4">
        <div className="flex-1 min-w-0">
          <label htmlFor="an-batch" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
            Select Batch to Analyze
          </label>
          <select
            id="an-batch"
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 text-sm border border-[#C2D0D4] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#087F82]"
          >
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.medicine_name} — {b.batch_number} ({b.test_count ?? 0} tests, {b.fail_count ?? 0} fail)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={running || !selectedBatchId}
            onClick={() => void runAnalysis(selectedBatchId)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            {running ? 'Analyzing...' : 'Run Quality Analysis'}
          </button>
          {canWrite && analysis && (
            <button
              type="button"
              onClick={() => void handleGenerateReport()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#142B3B] bg-white border border-[#C2D0D4] hover:border-[#142B3B] rounded-lg whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              Save as Report
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6 bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {!analysis && !running && (
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-12 text-center">
          <Sparkles className="w-8 h-8 text-[#087F82] mx-auto mb-3" strokeWidth={1.5} />
          <h2 className="text-lg font-bold text-[#142B3B] mb-1">Ready to Review Batch Evidence</h2>
          <p className="text-sm text-[#526675] max-w-md mx-auto mb-5">
            Select any medicine batch and run analysis to inspect out-of-range parameters, near-boundary warnings, cross-parameter anomalies, and recommended follow-up actions.
          </p>
          <button
            type="button"
            onClick={() => void runAnalysis(selectedBatchId)}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#142B3B] hover:bg-[#1E3D52] rounded-lg"
          >
            Analyze Selected Batch
          </button>
        </div>
      )}

      {running && (
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-12 text-center">
          <div className="text-sm font-semibold text-[#142B3B]">Evaluating recorded parameters and checking reference margins...</div>
          <p className="text-xs text-[#526675] mt-1">Running server-side analysis with transparent rule-based fallback if external AI credentials are unavailable.</p>
        </div>
      )}

      {analysis && !running && (
        <div className="space-y-6">
          {/* Executive Summary Card */}
          <div className="bg-white border border-[#DCE5E7] rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#DCE5E7]">
              <div>
                <div className="text-xs font-medium text-[#526675]">
                  {analysis.engine}
                  {analysis.usedFallback ? ' · Transparent rule-based mode' : ''}
                </div>
                <h2 className="text-xl font-bold text-[#142B3B] mt-1">
                  {activeBatch?.medicine_name} · <span className="font-mono">{activeBatch?.batch_number}</span>
                </h2>
                {activeBatch && (
                  <p className="text-xs text-[#526675] mt-0.5 font-mono">
                    MFG {formatDate(activeBatch.manufacturing_date)} · EXP {formatDate(activeBatch.expiry_date)} · Status: {activeBatch.status}
                  </p>
                )}
              </div>
              <div className="sm:text-right shrink-0">
                <div className="text-xs text-[#526675]">Risk Indicator</div>
                <div className={`text-2xl font-bold ${riskColor(analysis.riskLevel)}`}>
                  {analysis.riskLevel}
                </div>
              </div>
            </div>

            {analysis.fallbackReason && (
              <p className="mt-4 text-xs text-[#526675] bg-[#F5F8F8] border border-[#DCE5E7] rounded-lg px-3.5 py-2">
                Engine note: {analysis.fallbackReason}
              </p>
            )}

            <p className="mt-4 text-sm text-[#142B3B] leading-relaxed">
              {analysis.summary}
            </p>
          </div>

          {/* Visual Range Position Indicators */}
          <div className="bg-white border border-[#DCE5E7] rounded-xl p-6">
            <h3 className="text-base font-bold text-[#142B3B] mb-1">Parameter Position Relative to Reference Limits</h3>
            <p className="text-xs text-[#526675] mb-5">
              Each marker plots the recorded value against the configured Min (0%) to Max (100%) range window.
            </p>

            <div className="space-y-4">
              {analysis.parameterMetrics.map((m, idx) => {
                const pct = m.positionPct !== null ? Math.max(0, Math.min(100, m.positionPct)) : 50;
                const isFail = m.status === 'FAIL';
                const isWatch = m.proximityFlag === 'Near boundary';
                return (
                  <div key={`${m.parameter}-${idx}`} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#142B3B]">{m.parameter}</span>
                      <span className="font-mono tabular-nums text-[#526675]">
                        {m.valueDisplay} · Limits: {m.limitsDisplay} ·{' '}
                        <strong className={isFail ? 'text-[#C94F4F]' : isWatch ? 'text-[#B45309]' : 'text-[#16845B]'}>
                          {isFail ? 'OUT OF RANGE' : isWatch ? 'NEAR BOUNDARY' : 'PASS'}
                        </strong>
                      </span>
                    </div>
                    <div className="relative h-2.5 bg-[#EDF2F3] rounded-full overflow-visible">
                      <div className="absolute inset-y-0 left-0 right-0 rounded-full bg-[#D9EBE9]" />
                      <div
                        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow ${
                          isFail ? 'bg-[#C94F4F]' : isWatch ? 'bg-[#B45309]' : 'bg-[#16845B]'
                        }`}
                        style={{ left: `${isFail && (m.positionPct ?? 50) < 0 ? 0 : isFail && (m.positionPct ?? 50) > 100 ? 100 : pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {analysis.parameterMetrics.length === 0 && (
                <p className="text-sm text-[#526675]">No recorded parameters for this batch yet.</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Flagged Findings & Anomalies */}
            <div className="bg-white border border-[#DCE5E7] rounded-xl p-6">
              <h3 className="text-base font-bold text-[#142B3B] mb-4">Flagged Parameters & Anomalies</h3>

              {analysis.anomalies.length > 0 && (
                <ul className="space-y-2 mb-5">
                  {analysis.anomalies.map((a, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#7C4706] bg-[#FEF5E7] border border-[#F1D5A7] rounded-lg p-3">
                      <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              )}

              {analysis.flaggedResults.length > 0 ? (
                <ul className="divide-y divide-[#EEF3F4]">
                  {analysis.flaggedResults.map((f, i) => (
                    <li key={i} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[#142B3B]">{f.parameter}</span>
                        <span className={f.status.includes('FAIL') ? 'text-[#C94F4F]' : 'text-[#B45309]'}>
                          {f.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#526675] mt-1">{f.reason}</p>
                      <p className="text-[11px] font-mono text-[#6B7F8D] mt-0.5">{f.marginNote}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex items-center gap-2 text-sm text-[#16845B]">
                  <CheckCircle2 className="w-4 h-4" />
                  No out-of-range or near-boundary parameters flagged.
                </div>
              )}
            </div>

            {/* Recommendations */}
            <div className="bg-white border border-[#DCE5E7] rounded-xl p-6">
              <h3 className="text-base font-bold text-[#142B3B] mb-4">Recommended Quality Actions</h3>
              <ol className="space-y-3 list-decimal list-inside text-sm text-[#142B3B]">
                {analysis.recommendations.map((rec, i) => (
                  <li key={i} className="leading-relaxed">{rec}</li>
                ))}
              </ol>
              <p className="mt-6 pt-4 border-t border-[#DCE5E7] text-xs text-[#526675]">
                {analysis.disclaimer}
              </p>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
