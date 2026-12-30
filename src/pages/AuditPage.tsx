import { useEffect, useState, useCallback } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiFetch, formatDateTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { AuditLogItem } from '../lib/types';

export function AuditPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    if (user?.role !== 'Admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (actionFilter) params.set('action', actionFilter);
      const res = await apiFetch<{ logs: AuditLogItem[]; actions: string[] }>(`/api/audit?${params.toString()}`);
      setLogs(res.logs);
      setActions(res.actions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit log.');
    } finally {
      setLoading(false);
    }
  }, [user, q, actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (user?.role !== 'Admin') {
    return (
      <AppShell currentPath="/audit" pageTitle="Audit Log" onNavigate={onNavigate}>
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-10 text-center">
          <ShieldCheck className="w-8 h-8 text-[#C94F4F] mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#142B3B]">Administrator Access Required</h2>
          <p className="text-sm text-[#526675] mt-1">
            Audit trail records are restricted to users with the Admin role.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      currentPath="/audit"
      pageTitle="Audit Log"
      pageSubtitle="Immutable chronological log of authentication, data updates, tests, reports, and downloads"
      onNavigate={onNavigate}
    >
      {error && (
        <div className="mb-4 bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-2.5 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#DCE5E7] rounded-xl p-4 mb-6 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#526675] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search user, action, entity ID, or details..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#C2D0D4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#087F82]"
          />
        </div>
        <select
          aria-label="Filter by action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-[#C2D0D4] rounded-lg bg-white"
        >
          <option value="">All Actions</option>
          {actions.map((a) => (
            <option key={a} value={a}>{a.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-[#DCE5E7] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F5F8F8] border-b border-[#DCE5E7] text-xs font-semibold text-[#526675]">
              <tr>
                <th className="py-3 px-5">Timestamp</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">User · Role</th>
                <th className="py-3 px-5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F4]">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-[#F5F8F8]/60">
                  <td className="py-3 px-5 font-mono text-xs text-[#526675] whitespace-nowrap">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#142B3B] whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    <span className="font-semibold text-[#142B3B]">{log.user_name}</span>
                    <span className="text-[#526675]"> · {log.user_role}</span>
                  </td>
                  <td className="py-3 px-5 text-xs text-[#526675]">
                    {log.details}
                    {log.entity_id && <span className="ml-2 font-mono text-[#087F82]">({log.entity_id})</span>}
                  </td>
                </tr>
              ))}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-sm text-[#526675]">
                    No audit records match your filters.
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
