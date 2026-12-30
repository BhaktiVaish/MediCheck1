import { useEffect, useState, useCallback, type FormEvent } from 'react';
import { AlertTriangle, CheckCheck, Plus, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiFetch, formatDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Batch, RecallRecord } from '../lib/types';

interface ExpiryResponse {
  expired: Batch[];
  expiring30: Batch[];
  expiring60: Batch[];
  active: Batch[];
  recalls: RecallRecord[];
}

export function ExpiryPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const canWrite = user?.role === 'Admin' || user?.role === 'Laboratory Staff';
  const isAdmin = user?.role === 'Admin';

  const [data, setData] = useState<ExpiryResponse | null>(null);
  const [tab, setTab] = useState<'expired' | 'expiring30' | 'expiring60' | 'active' | 'recalls'>('expired');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Recall modal state
  const [showRecallModal, setShowRecallModal] = useState(false);
  const [recallBatchId, setRecallBatchId] = useState(0);
  const [recallSeverity, setRecallSeverity] = useState<'Class I' | 'Class II' | 'Class III'>('Class II');
  const [recallReason, setRecallReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ExpiryResponse>('/api/expiry');
      setData(res);
      const allBatches = [...res.expired, ...res.expiring30, ...res.expiring60, ...res.active];
      setRecallBatchId((prev) => prev || allBatches[0]?.id || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load expiry monitoring data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setFeedback('All alerts marked as read.');
    } catch {
      // ignore
    }
  };

  const handleCreateRecall = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('/api/recalls', {
        method: 'POST',
        body: JSON.stringify({
          batchId: recallBatchId,
          severity: recallSeverity,
          reason: recallReason,
        }),
      });
      setShowRecallModal(false);
      setRecallReason('');
      setFeedback('Recall notice recorded and batch marked as Recalled.');
      setTab('recalls');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record recall.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveRecall = async (id: number) => {
    try {
      await apiFetch(`/api/recalls/${id}/resolve`, { method: 'PATCH' });
      setFeedback('Recall marked as resolved.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve recall.');
    }
  };

  const allBatches = data
    ? [...data.expired, ...data.expiring30, ...data.expiring60, ...data.active]
    : [];

  const activeList =
    tab === 'expired'
      ? data?.expired ?? []
      : tab === 'expiring30'
        ? data?.expiring30 ?? []
        : tab === 'expiring60'
          ? data?.expiring60 ?? []
          : data?.active ?? [];

  return (
    <AppShell
      currentPath="/expiry"
      pageTitle="Expiry & Alerts"
      pageSubtitle="Live shelf-life monitoring using SQLite expiry dates and recall tracking"
      onNavigate={onNavigate}
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#142B3B] bg-white border border-[#C2D0D4] rounded-lg whitespace-nowrap"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark Alerts Read
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowRecallModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#C94F4F] hover:bg-[#B24141] rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Recall
            </button>
          )}
        </div>
      }
    >
      {feedback && (
        <div className="mb-4 bg-[#E8F4EF] border border-[#B6DFCD] text-[#16845B] px-4 py-2.5 rounded-lg text-sm flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')}><X className="w-4 h-4" /></button>
        </div>
      )}
      {error && (
        <div className="mb-4 bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-2.5 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Bucket Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        {[
          { key: 'expired' as const, label: 'Expired Batches', count: data?.expired.length ?? 0, tone: 'text-[#C94F4F]' },
          { key: 'expiring30' as const, label: 'Expiring ≤ 30 Days', count: data?.expiring30.length ?? 0, tone: 'text-[#B45309]' },
          { key: 'expiring60' as const, label: 'Expiring ≤ 60 Days', count: data?.expiring60.length ?? 0, tone: 'text-[#087F82]' },
          { key: 'active' as const, label: 'Active (> 60 Days)', count: data?.active.length ?? 0, tone: 'text-[#16845B]' },
          { key: 'recalls' as const, label: 'Recall Notices', count: data?.recalls.length ?? 0, tone: 'text-[#C94F4F]' },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setTab(card.key)}
            className={`text-left bg-white rounded-xl p-4 border transition-colors ${
              tab === card.key ? 'border-[#087F82] ring-1 ring-[#087F82]' : 'border-[#DCE5E7] hover:border-[#C2D0D4]'
            }`}
          >
            <div className="text-xs font-medium text-[#526675]">{card.label}</div>
            <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${card.tone}`}>
              {loading ? '—' : card.count}
            </div>
          </button>
        ))}
      </div>

      {/* Table Content */}
      <div className="bg-white border border-[#DCE5E7] rounded-xl overflow-hidden">
        {tab === 'recalls' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F5F8F8] border-b border-[#DCE5E7] text-xs font-semibold text-[#526675]">
                <tr>
                  <th className="py-3 px-5">Medicine · Batch</th>
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Issued</th>
                  <th className="py-3 px-4">Status</th>
                  {isAdmin && <th className="py-3 px-5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F4]">
                {(data?.recalls ?? []).map((rc) => (
                  <tr key={rc.id}>
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-[#142B3B]">{rc.medicine_name}</div>
                      <div className="text-xs font-mono text-[#526675]">{rc.batch_number}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-[#C94F4F] whitespace-nowrap">{rc.severity}</td>
                    <td className="py-3.5 px-4 text-xs text-[#526675] max-w-md">{rc.reason}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#526675] whitespace-nowrap">{formatDate(rc.issued_date)}</td>
                    <td className={`py-3.5 px-4 text-xs font-bold whitespace-nowrap ${
                      rc.status === 'Active' ? 'text-[#C94F4F]' : 'text-[#16845B]'
                    }`}>
                      {rc.status}
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {rc.status === 'Active' ? (
                          <button
                            type="button"
                            onClick={() => void handleResolveRecall(rc.id)}
                            className="text-xs font-semibold text-[#087F82] hover:underline"
                          >
                            Mark Resolved
                          </button>
                        ) : (
                          <span className="text-xs text-[#6B7F8D]">Closed {formatDate(rc.resolved_date)}</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {!loading && (data?.recalls ?? []).length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} className="py-10 text-center text-sm text-[#526675]">
                      No recall records logged.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F5F8F8] border-b border-[#DCE5E7] text-xs font-semibold text-[#526675]">
                <tr>
                  <th className="py-3 px-5">Medicine · Batch</th>
                  <th className="py-3 px-4">Manufacturer</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4 text-right">Days Remaining</th>
                  <th className="py-3 px-5 text-right">Batch Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F4]">
                {activeList.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F5F8F8]/60">
                    <td className="py-3.5 px-5">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/medicines/${b.medicine_id}`)}
                        className="font-semibold text-[#142B3B] hover:text-[#087F82] text-left"
                      >
                        {b.medicine_name}
                      </button>
                      <div className="text-xs font-mono text-[#526675]">{b.batch_number}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#526675]">{b.manufacturer}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#142B3B] whitespace-nowrap">{formatDate(b.expiry_date)}</td>
                    <td className={`py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
                      (b.days_to_expiry ?? 0) < 0
                        ? 'text-[#C94F4F]'
                        : (b.days_to_expiry ?? 0) <= 30
                          ? 'text-[#B45309]'
                          : 'text-[#16845B]'
                    }`}>
                      {(b.days_to_expiry ?? 0) < 0
                        ? `${Math.abs(b.days_to_expiry ?? 0)} days overdue`
                        : `${b.days_to_expiry} days`}
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs font-semibold text-[#142B3B]">
                      {b.status}
                    </td>
                  </tr>
                ))}
                {!loading && activeList.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-[#526675]">
                      No batches currently fall into this expiry window.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Log Recall Modal */}
      {showRecallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#142B3B]/50 backdrop-blur-[2px]">
          <div className="bg-white border border-[#DCE5E7] rounded-xl shadow-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#DCE5E7]">
              <h2 className="text-lg font-bold text-[#142B3B] inline-flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#C94F4F]" />
                Log Batch Recall Notice
              </h2>
              <button type="button" onClick={() => setShowRecallModal(false)}>
                <X className="w-5 h-5 text-[#526675]" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateRecall(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Batch</label>
                <select
                  value={recallBatchId}
                  onChange={(e) => setRecallBatchId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg bg-white"
                >
                  {allBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.medicine_name} — {b.batch_number}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Recall Classification</label>
                <select
                  value={recallSeverity}
                  onChange={(e) => setRecallSeverity(e.target.value as 'Class I' | 'Class II' | 'Class III')}
                  className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg bg-white"
                >
                  <option value="Class I">Class I (Highest severity)</option>
                  <option value="Class II">Class II (Moderate severity)</option>
                  <option value="Class III">Class III (Low / labeling)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Reason & Details</label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={recallReason}
                  onChange={(e) => setRecallReason(e.target.value)}
                  placeholder="Describe the screening variance or supplier notice triggering recall..."
                  className="w-full px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRecallModal(false)} className="px-4 py-2 text-sm border border-[#C2D0D4] rounded-lg">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-semibold text-white bg-[#C94F4F] hover:bg-[#B24141] disabled:opacity-60 rounded-lg">
                  {submitting ? 'Logging...' : 'Issue Recall Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
