import { useEffect, useState, useCallback, type FormEvent } from 'react';
import { CheckCircle2, XCircle, Trash2, Sparkles, FileText, Info } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiFetch, formatDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Batch, TestingParameter, TestResult } from '../lib/types';

export function TestingPage({
  initialBatchId,
  onNavigate,
}: {
  initialBatchId?: number | null;
  onNavigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const canWrite = user?.role === 'Admin' || user?.role === 'Laboratory Staff';
  const isAdmin = user?.role === 'Admin';

  const [batches, setBatches] = useState<Batch[]>([]);
  const [parameters, setParameters] = useState<TestingParameter[]>([]);
  const [tests, setTests] = useState<TestResult[]>([]);

  const [selectedBatchId, setSelectedBatchId] = useState<number>(initialBatchId || 0);
  const [selectedParamId, setSelectedParamId] = useState<number>(0);

  const [measuredValue, setMeasuredValue] = useState('');
  const [visualOutcome, setVisualOutcome] = useState<'Conforms' | 'Non-conforming'>('Conforms');
  const [measuredText, setMeasuredText] = useState('');
  const [minLimit, setMinLimit] = useState('');
  const [maxLimit, setMaxLimit] = useState('');
  const [unit, setUnit] = useState('');
  const [testDate, setTestDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [lastOutcome, setLastOutcome] = useState<{ status: 'PASS' | 'FAIL'; explanation: string } | null>(null);

  const loadBase = useCallback(async () => {
    try {
      const [bRes, pRes] = await Promise.all([
        apiFetch<{ batches: Batch[] }>('/api/batches'),
        apiFetch<{ parameters: TestingParameter[] }>('/api/parameters'),
      ]);
      setBatches(bRes.batches);
      setParameters(pRes.parameters);
      setSelectedBatchId((prev) => prev || initialBatchId || bRes.batches[0]?.id || 0);
      if (pRes.parameters.length > 0) {
        const first = pRes.parameters[0];
        setSelectedParamId((prev) => prev || first.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load batches or parameters.');
    }
  }, [initialBatchId]);

  const loadTests = useCallback(async (batchId: number) => {
    if (!batchId) {
      setTests([]);
      return;
    }
    try {
      const res = await apiFetch<{ tests: TestResult[] }>(`/api/tests?batchId=${batchId}`);
      setTests(res.tests);
    } catch {
      setTests([]);
    }
  }, []);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useEffect(() => {
    if (selectedBatchId) void loadTests(selectedBatchId);
  }, [selectedBatchId, loadTests]);

  const activeParam = parameters.find((p) => p.id === selectedParamId) ?? null;
  const activeBatch = batches.find((b) => b.id === selectedBatchId) ?? null;

  useEffect(() => {
    if (!activeParam) return;
    setUnit(activeParam.unit);
    setMinLimit(activeParam.default_min !== null ? String(activeParam.default_min) : '');
    setMaxLimit(activeParam.default_max !== null ? String(activeParam.default_max) : '');
    setMeasuredValue('');
    setMeasuredText('');
  }, [activeParam]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeBatch || !activeParam) return;
    setError('');
    setLastOutcome(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ id: number; status: 'PASS' | 'FAIL'; explanation: string }>('/api/tests', {
        method: 'POST',
        body: JSON.stringify({
          batchId: activeBatch.id,
          parameterId: activeParam.id,
          parameterName: activeParam.name,
          unit,
          measuredValue: activeParam.is_qualitative ? undefined : Number(measuredValue),
          minLimit: activeParam.is_qualitative ? undefined : Number(minLimit),
          maxLimit: activeParam.is_qualitative ? undefined : Number(maxLimit),
          visualOutcome,
          measuredText,
          testDate,
          notes,
        }),
      });
      setLastOutcome({ status: res.status, explanation: res.explanation });
      setMeasuredValue('');
      setMeasuredText('');
      setNotes('');
      await loadTests(activeBatch.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save test record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTest = async (id: number) => {
    try {
      await apiFetch(`/api/tests/${id}`, { method: 'DELETE' });
      if (selectedBatchId) await loadTests(selectedBatchId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete test entry.');
    }
  };

  const handleGenerateReport = async () => {
    if (!activeBatch) return;
    setError('');
    try {
      const res = await apiFetch<{ id: number }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ batchId: activeBatch.id }),
      });
      onNavigate(`/reports/${res.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate report.');
    }
  };

  return (
    <AppShell
      currentPath="/testing"
      pageTitle="Quality Testing"
      pageSubtitle="Compare entered screening measurements against configured reference limits"
      onNavigate={onNavigate}
      headerAction={
        activeBatch ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate(`/analysis?batchId=${activeBatch.id}`)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#142B3B] bg-white border border-[#C2D0D4] hover:border-[#087F82] rounded-lg whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#087F82]" />
              Run AI Review
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={() => void handleGenerateReport()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#142B3B] hover:bg-[#1E3D52] rounded-lg whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Generate Report
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {/* Honest Scope Notice */}
      <div className="mb-6 bg-[#E6F3F3] border border-[#B5DCDC] rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#142B3B]">
        <Info className="w-4 h-4 text-[#087F82] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Software-Based Range Comparison:</strong> This interface compares user-entered measurements against configured reference limits and records PASS/FAIL flags in SQLite. It does not physically test medicines or issue regulatory safety certification.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Form Column */}
        <div className="xl:col-span-5 bg-white border border-[#DCE5E7] rounded-xl p-6">
          <h2 className="text-base font-bold text-[#142B3B] mb-1">Record Screening Parameter</h2>
          <p className="text-xs text-[#526675] mb-5">
            {canWrite
              ? 'Multiple parameters can be logged for the same batch.'
              : 'Read-only view for Public Viewer role. Sign in as Laboratory Staff or Admin to log entries.'}
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="t-batch" className="block text-xs font-semibold text-[#142B3B] mb-1">
                Select Medicine & Batch
              </label>
              <select
                id="t-batch"
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#087F82]"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.medicine_name} — {b.batch_number}
                  </option>
                ))}
              </select>
            </div>

            {activeBatch && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-[#F5F8F8] border border-[#DCE5E7] text-xs">
                <div>
                  <span className="text-[#526675] block">Manufacturing Date</span>
                  <span className="font-mono font-semibold text-[#142B3B]">{formatDate(activeBatch.manufacturing_date)}</span>
                </div>
                <div>
                  <span className="text-[#526675] block">Expiry Date</span>
                  <span className="font-mono font-semibold text-[#142B3B]">{formatDate(activeBatch.expiry_date)}</span>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="t-param" className="block text-xs font-semibold text-[#142B3B] mb-1">
                Testing Parameter
              </label>
              <select
                id="t-param"
                value={selectedParamId}
                onChange={(e) => setSelectedParamId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#087F82]"
              >
                {parameters.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.category})
                  </option>
                ))}
              </select>
              {activeParam && (
                <p className="text-[11px] text-[#526675] mt-1">{activeParam.description}</p>
              )}
            </div>

            {activeParam?.is_qualitative ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#142B3B] mb-1">Visual Observation Result</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Conforms', 'Non-conforming'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setVisualOutcome(opt)}
                        className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                          visualOutcome === opt
                            ? opt === 'Conforms'
                              ? 'bg-[#E8F4EF] border-[#16845B] text-[#16845B]'
                              : 'bg-[#FAECEC] border-[#C94F4F] text-[#C94F4F]'
                            : 'bg-white border-[#C2D0D4] text-[#526675]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#142B3B] mb-1">Appearance Description</label>
                  <input
                    value={measuredText}
                    onChange={(e) => setMeasuredText(e.target.value)}
                    placeholder={visualOutcome === 'Conforms' ? 'Uniform color, no cracks or debris' : 'Describe observed defect'}
                    className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg"
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="t-val" className="block text-xs font-semibold text-[#142B3B] mb-1">
                      Measured Result
                    </label>
                    <input
                      id="t-val"
                      type="number"
                      step="any"
                      required
                      value={measuredValue}
                      onChange={(e) => setMeasuredValue(e.target.value)}
                      placeholder="e.g. 98.5"
                      className="w-full px-3 py-2 text-sm font-mono border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82]"
                    />
                  </div>
                  <div>
                    <label htmlFor="t-unit" className="block text-xs font-semibold text-[#142B3B] mb-1">
                      Unit
                    </label>
                    <input
                      id="t-unit"
                      required
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-[#C2D0D4] rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="t-min" className="block text-xs font-semibold text-[#142B3B] mb-1">
                      Min Reference Limit
                    </label>
                    <input
                      id="t-min"
                      type="number"
                      step="any"
                      required
                      value={minLimit}
                      onChange={(e) => setMinLimit(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-[#C2D0D4] rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="t-max" className="block text-xs font-semibold text-[#142B3B] mb-1">
                      Max Reference Limit
                    </label>
                    <input
                      id="t-max"
                      type="number"
                      step="any"
                      required
                      value={maxLimit}
                      onChange={(e) => setMaxLimit(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-[#C2D0D4] rounded-lg"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="t-date" className="block text-xs font-semibold text-[#142B3B] mb-1">Test Date</label>
              <input
                id="t-date"
                type="date"
                required
                value={testDate}
                onChange={(e) => setTestDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="t-notes" className="block text-xs font-semibold text-[#142B3B] mb-1">
                Observations & Notes
              </label>
              <textarea
                id="t-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Instrument ID, sampling notes, or environmental context..."
                className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg resize-y"
              />
            </div>

            {error && (
              <div className="text-xs text-[#C94F4F] bg-[#FAECEC] border border-[#ECC1C1] p-3 rounded-lg">
                {error}
              </div>
            )}

            {lastOutcome && (
              <div className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                lastOutcome.status === 'PASS'
                  ? 'bg-[#E8F4EF] border-[#B6DFCD] text-[#16845B]'
                  : 'bg-[#FAECEC] border-[#ECC1C1] text-[#C94F4F]'
              }`}>
                {lastOutcome.status === 'PASS' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <strong className="block">Recorded Result: {lastOutcome.status}</strong>
                  <span>{lastOutcome.explanation}</span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!canWrite || submitting || !activeBatch}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
            >
              {submitting ? 'Evaluating & Saving...' : 'Evaluate & Save Test Result'}
            </button>
          </form>
        </div>

        {/* Recorded Parameters Table */}
        <div className="xl:col-span-7 bg-white border border-[#DCE5E7] rounded-xl p-6 overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#142B3B]">
                Batch Test Records {activeBatch ? `· ${activeBatch.batch_number}` : ''}
              </h2>
              <p className="text-xs text-[#526675]">
                {tests.length} parameter record(s) logged in SQLite for this batch
              </p>
            </div>
          </div>

          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#DCE5E7] text-xs font-semibold text-[#526675]">
                  <th className="py-2.5 pr-4">Parameter</th>
                  <th className="py-2.5 pr-4 text-right">Measured</th>
                  <th className="py-2.5 pr-4">Limits</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-3 text-right">Status</th>
                  {isAdmin && <th className="py-2.5 text-right" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F4]">
                {tests.map((t) => (
                  <tr key={t.id} className="align-top">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-[#142B3B]">{t.parameter_name}</div>
                      <div className="text-[11px] text-[#526675] max-w-xs leading-snug mt-0.5">{t.explanation}</div>
                      {t.notes && <div className="text-[11px] text-[#6B7F8D] mt-0.5 italic">Note: {t.notes}</div>}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-xs text-[#142B3B] whitespace-nowrap">
                      {t.unit === 'Grade'
                        ? t.measured_text || (t.measured_value === 1 ? 'Conforms' : 'Non-conforming')
                        : `${t.measured_value?.toFixed(2)} ${t.unit}`}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-[#526675] whitespace-nowrap">
                      {t.unit === 'Grade'
                        ? 'Grade 1'
                        : `${t.min_limit?.toFixed(2)} – ${t.max_limit?.toFixed(2)}`}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-[#526675] whitespace-nowrap">
                      {formatDate(t.test_date)}
                    </td>
                    <td className={`py-3 pr-3 text-right text-xs font-bold whitespace-nowrap ${
                      t.status === 'PASS' ? 'text-[#16845B]' : 'text-[#C94F4F]'
                    }`}>
                      {t.status}
                    </td>
                    {isAdmin && (
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          aria-label={`Delete test ${t.parameter_name}`}
                          onClick={() => void handleDeleteTest(t.id)}
                          className="p-1 text-[#526675] hover:text-[#C94F4F] rounded hover:bg-[#FAECEC]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {tests.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-sm text-[#526675]">
                      No parameter records logged yet for this batch. Use the form to record the first screening check.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
