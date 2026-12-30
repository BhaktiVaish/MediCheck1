import { useEffect, useState, useMemo, type FormEvent } from 'react';
import {
  Search,
  Plus,
  FlaskConical,
  FileText,
  Check,
  AlertTriangle,
  Info,
  ArrowRight,
  Sparkles,
  QrCode,
  Pill,
  Layers,
  ClipboardCheck,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import type { ChartConfiguration } from 'chart.js';
import { AppShell } from '../components/AppShell';
import { ChartCanvas } from '../components/Charts';
import { apiFetch, formatDate, formatDateTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { NotificationItem } from '../lib/types';

interface DashboardData {
  kpis: {
    totalMedicines: number;
    totalBatches: number;
    testedMedicines: number;
    pendingTests: number;
    failedTests: number;
    passedTests: number;
    totalReports: number;
  };
  monthlyTesting: Array<{ month: string; pass_count: number; fail_count: number; total: number }>;
  recentTests: Array<{
    id: number;
    batch_id: number;
    batch_number: string;
    medicine_name: string;
    parameter_name: string;
    measured_value: number | null;
    measured_text: string;
    unit: string;
    status: 'PASS' | 'FAIL';
    test_date: string;
  }>;
  recentReports: Array<{
    id: number;
    report_uid: string;
    verification_id: string;
    batch_number: string;
    medicine_name: string;
    overall_status: string;
    ai_engine: string;
    created_at: string;
  }>;
  activity: Array<{
    id: number;
    user_name: string;
    user_role: string;
    action: string;
    entity_type: string;
    details: string;
    created_at: string;
  }>;
  notifications: NotificationItem[];
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PASS' | 'FAIL'>('ALL');

  const canWrite = user?.role === 'Admin' || user?.role === 'Laboratory Staff';
  const firstName = user?.full_name.trim().split(/\s+/)[0] || 'there';

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const markRead = async (id: number) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      void loadDashboard();
    } catch {
      // ignore transient error
    }
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    onNavigate(q ? `/medicines?q=${encodeURIComponent(q)}` : '/medicines');
  };

  const totalTests = (data?.kpis.passedTests ?? 0) + (data?.kpis.failedTests ?? 0);
  const passRateNum = totalTests > 0 ? Math.round(((data?.kpis.passedTests ?? 0) / totalTests) * 100) : 0;
  const ringCircumference = 2 * Math.PI * 34;
  const ringOffset = ringCircumference - (passRateNum / 100) * ringCircumference;

  const monthlyConfig = useMemo<ChartConfiguration>(() => {
    const rows = data?.monthlyTesting ?? [];
    return {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.month),
        datasets: [
          {
            label: 'Pass',
            data: rows.map((r) => r.pass_count),
            backgroundColor: '#16845B',
            hoverBackgroundColor: '#126F4C',
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 32,
          },
          {
            label: 'Fail',
            data: rows.map((r) => r.fail_count),
            backgroundColor: '#C94F4F',
            hoverBackgroundColor: '#B34040',
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 32,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 10, usePointStyle: true, padding: 14 } },
          tooltip: {
            backgroundColor: '#142B3B',
            padding: 10,
            cornerRadius: 8,
            titleFont: { weight: 'bold' },
          },
        },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#EDF2F3' } },
        },
      },
    };
  }, [data]);

  const passFailConfig = useMemo<ChartConfiguration>(() => {
    const pass = data?.kpis.passedTests ?? 0;
    const fail = data?.kpis.failedTests ?? 0;
    return {
      type: 'doughnut',
      data: {
        labels: ['Pass', 'Fail'],
        datasets: [
          {
            data: pass + fail > 0 ? [pass, fail] : [1, 0],
            backgroundColor: pass + fail > 0 ? ['#16845B', '#C94F4F'] : ['#DCE6E8', '#DCE6E8'],
            hoverOffset: 4,
            borderWidth: 3,
            borderColor: '#FFFFFF',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '70%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true, padding: 14 } },
          tooltip: { backgroundColor: '#142B3B', padding: 10, cornerRadius: 8 },
        },
      },
    };
  }, [data]);

  const filteredTests = (data?.recentTests ?? []).filter(
    (t) => statusFilter === 'ALL' || t.status === statusFilter
  );

  const unreadCount = (data?.notifications ?? []).filter((n) => !n.is_read).length;

  return (
    <AppShell
      currentPath="/dashboard"
      pageTitle="Quality Dashboard"
      pageSubtitle="Live intelligence across registered batches, tests, and verification reports"
      onNavigate={onNavigate}
      headerAction={
        canWrite ? (
          <button
            type="button"
            onClick={() => onNavigate('/testing')}
            className="mc-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] rounded-xl shadow-[0_8px_18px_-8px_rgba(8,127,130,0.65)] whitespace-nowrap shrink-0"
          >
            <FlaskConical className="w-4 h-4" />
            Record Test
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('/verify')}
            className="mc-btn-tactile inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#142B3B] bg-white border border-[#BFD0D4] hover:border-[#087F82] rounded-xl whitespace-nowrap shrink-0"
          >
            <QrCode className="w-4 h-4 text-[#087F82]" />
            Verify Batch
          </button>
        )
      }
    >
      {error && (
        <div className="mb-6 bg-[#FBECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-3 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* Welcoming Hero Band with Live Pass-Rate Gauge & Integrated Search */}
      <section className="mb-6 rounded-2xl bg-[#102432] bg-clinical-grid text-white p-6 sm:p-7 relative overflow-hidden border border-[#0B1924]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(8,127,130,0.38) 0%, rgba(16,36,50,0) 70%)' }}
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 max-w-2xl">
            <div>
              <p className="text-xs font-medium text-[#7AD2D4]">
                {user?.role} workspace · SQLite live data
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1">
                {getGreeting()}, {firstName}.
              </h2>
              <p className="text-sm text-[#BDD0DA] mt-1.5 leading-relaxed">
                {loading
                  ? 'Loading your latest batch quality snapshot...'
                  : `${data?.kpis.totalBatches ?? 0} batches tracked, ${data?.kpis.pendingTests ?? 0} awaiting first check, and ${unreadCount} active alert${unreadCount === 1 ? '' : 's'} needing review.`}
              </p>
            </div>

            <form onSubmit={handleSearch} className="flex items-center gap-2 max-w-lg">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#8FA8B6] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Jump to medicine name or batch number..."
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white/10 text-white placeholder:text-[#9BB4C2] border border-white/15 rounded-xl focus:outline-none focus:bg-white/15 focus:border-[#58D2D4] transition-colors"
                />
              </div>
              <button
                type="submit"
                className="mc-btn-tactile px-4 py-2.5 text-sm font-semibold text-[#142B3B] bg-white hover:bg-[#E6F3F3] rounded-xl whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </form>
          </div>

          {/* Live Pass-Rate Ring */}
          <div className="flex items-center gap-5 bg-white/[0.06] border border-white/10 rounded-2xl px-6 py-4 shrink-0 self-start lg:self-center">
            <div className="relative w-20 h-20 flex items-center justify-center">
              <svg width="80" height="80" viewBox="0 0 80 80" className="-rotate-90">
                <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="7" />
                <circle
                  cx="40"
                  cy="40"
                  r="34"
                  fill="none"
                  stroke="#58D2D4"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={loading ? ringCircumference : ringOffset}
                  style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                />
              </svg>
              <span className="absolute text-lg font-bold font-mono tabular-nums text-white">
                {loading ? '—' : `${passRateNum}%`}
              </span>
            </div>
            <div>
              <div className="text-xs font-medium text-[#9BB4C2]">Overall Pass Rate</div>
              <div className="text-sm font-semibold text-white mt-0.5 font-mono tabular-nums">
                {data?.kpis.passedTests ?? 0} pass · {data?.kpis.failedTests ?? 0} fail
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/analytics')}
                className="text-xs font-semibold text-[#58D2D4] hover:underline mt-1 inline-flex items-center gap-1"
              >
                Explore trends
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Friendly Quick Action Deck */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 mc-enter-delay-1">
        {[
          {
            title: 'Register Medicine',
            desc: 'Add a product and unique batch',
            icon: Plus,
            tint: 'bg-[#E6F3F3] text-[#087F82]',
            path: canWrite ? '/medicines?new=1' : '/medicines',
          },
          {
            title: 'Quality Screening',
            desc: 'Compare values vs. limits',
            icon: FlaskConical,
            tint: 'bg-[#E6F4EE] text-[#16845B]',
            path: '/testing',
          },
          {
            title: 'AI Quality Review',
            desc: 'Spot anomalies and margins',
            icon: Sparkles,
            tint: 'bg-[#FEF4E4] text-[#B45309]',
            path: '/analysis',
          },
          {
            title: 'Verify Batch QR',
            desc: 'Open public lookup dossier',
            icon: QrCode,
            tint: 'bg-[#EAEFF3] text-[#142B3B]',
            path: '/verify',
          },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.title}
              type="button"
              onClick={() => onNavigate(action.path)}
              className="mc-card mc-card-interactive p-4 text-left flex items-center gap-3.5 group"
            >
              <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${action.tint}`}>
                <Icon className="w-5 h-5" strokeWidth={1.9} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#142B3B] group-hover:text-[#087F82] transition-colors truncate">
                  {action.title}
                </div>
                <div className="text-xs text-[#506676] truncate">{action.desc}</div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#9FB2B9] group-hover:text-[#087F82] group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          );
        })}
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-6 mc-enter-delay-2">
        {[
          { label: 'Total Medicines', value: data?.kpis.totalMedicines ?? 0, icon: Pill, tone: 'text-[#142B3B]', well: 'bg-[#F0F4F6] text-[#142B3B]' },
          { label: 'Batches', value: data?.kpis.totalBatches ?? 0, icon: Layers, tone: 'text-[#142B3B]', well: 'bg-[#E6F3F3] text-[#087F82]' },
          { label: 'Tested Products', value: data?.kpis.testedMedicines ?? 0, icon: ClipboardCheck, tone: 'text-[#16845B]', well: 'bg-[#E6F4EE] text-[#16845B]' },
          { label: 'Pending Tests', value: data?.kpis.pendingTests ?? 0, icon: Clock, tone: (data?.kpis.pendingTests ?? 0) > 0 ? 'text-[#B45309]' : 'text-[#142B3B]', well: 'bg-[#FEF4E4] text-[#B45309]' },
          { label: 'Failed Checks', value: data?.kpis.failedTests ?? 0, icon: ShieldAlert, tone: (data?.kpis.failedTests ?? 0) > 0 ? 'text-[#C94F4F]' : 'text-[#142B3B]', well: 'bg-[#FBECEC] text-[#C94F4F]' },
          { label: 'Issued Reports', value: data?.kpis.totalReports ?? 0, icon: FileText, tone: 'text-[#087F82]', well: 'bg-[#E6F3F3] text-[#087F82]' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="mc-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-medium text-[#506676] leading-tight">{kpi.label}</span>
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${kpi.well}`}>
                  <Icon className="w-3.5 h-3.5" strokeWidth={2} />
                </span>
              </div>
              <div className={`text-[28px] leading-none font-bold font-mono tabular-nums ${kpi.tone}`}>
                {loading ? '—' : kpi.value}
              </div>
            </div>
          );
        })}
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6 mc-enter-delay-3">
        <div className="lg:col-span-8 mc-card p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#142B3B]">Monthly Testing Activity</h2>
              <p className="text-xs text-[#506676]">Recorded Pass vs. Fail parameter checks grouped by month</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/analytics')}
              className="text-xs font-semibold text-[#087F82] hover:underline whitespace-nowrap"
            >
              Full Analytics →
            </button>
          </div>
          {loading ? (
            <div className="h-[260px] bg-[#F3F7F7] rounded-xl animate-pulse" />
          ) : data && data.monthlyTesting.length > 0 ? (
            <ChartCanvas config={monthlyConfig} height={260} />
          ) : (
            <div className="h-[260px] flex items-center justify-center text-sm text-[#506676]">
              No screening tests recorded yet.
            </div>
          )}
        </div>

        <div className="lg:col-span-4 mc-card p-6">
          <h2 className="text-base font-bold text-[#142B3B]">Pass vs. Fail Share</h2>
          <p className="text-xs text-[#506676] mb-4">Cumulative software range-check outcomes</p>
          {loading ? (
            <div className="h-[260px] bg-[#F3F7F7] rounded-xl animate-pulse" />
          ) : (
            <ChartCanvas config={passFailConfig} height={260} />
          )}
        </div>
      </section>

      {/* Recent Testing History & Notifications */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 mb-6">
        <div className="xl:col-span-8 mc-card p-6 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#142B3B]">Recent Testing History</h2>
              <p className="text-xs text-[#506676]">Click any row to open that batch in Quality Testing</p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-[#F3F7F7] rounded-xl border border-[#DCE6E8]">
              {(['ALL', 'PASS', 'FAIL'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStatusFilter(f)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                    statusFilter === f
                      ? 'bg-white text-[#142B3B] shadow-sm'
                      : 'text-[#506676] hover:text-[#142B3B]'
                  }`}
                >
                  {f === 'ALL' ? 'All' : f}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#DCE6E8] text-xs font-semibold text-[#506676]">
                  <th className="py-2.5 pr-4">Medicine · Batch</th>
                  <th className="py-2.5 pr-4">Parameter</th>
                  <th className="py-2.5 pr-4 text-right">Measured</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F4]">
                {filteredTests.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onNavigate(`/testing?batchId=${t.batch_id}`)}
                    className="hover:bg-[#F3F7F7] transition-colors cursor-pointer"
                  >
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-[#142B3B]">{t.medicine_name}</div>
                      <div className="text-xs font-mono text-[#506676]">{t.batch_number}</div>
                    </td>
                    <td className="py-3 pr-4 text-[#142B3B]">{t.parameter_name}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#142B3B]">
                      {t.unit === 'Grade'
                        ? t.measured_text || (t.measured_value === 1 ? 'Conforms' : 'Non-conforming')
                        : `${t.measured_value?.toFixed(2)} ${t.unit}`}
                    </td>
                    <td className="py-3 pr-4 text-xs font-mono text-[#506676] whitespace-nowrap">
                      {formatDate(t.test_date)}
                    </td>
                    <td className={`py-3 text-right font-bold text-xs whitespace-nowrap ${
                      t.status === 'PASS' ? 'text-[#16845B]' : 'text-[#C94F4F]'
                    }`}>
                      {t.status}
                    </td>
                  </tr>
                ))}
                {!loading && filteredTests.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-[#506676]">
                      No test results match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Alerts & Notifications */}
        <div className="xl:col-span-4 mc-card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#142B3B]">Alerts & Notices</h2>
            <button
              type="button"
              onClick={() => onNavigate('/expiry')}
              className="text-xs font-semibold text-[#087F82] hover:underline"
            >
              Expiry Monitor
            </button>
          </div>
          <div className="space-y-3 flex-1">
            {(data?.notifications ?? []).map((n) => (
              <div
                key={n.id}
                className={`p-3.5 rounded-xl border text-sm transition-all ${
                  n.is_read
                    ? 'bg-[#F3F7F7]/65 border-[#E6ECEE] opacity-70'
                    : 'bg-white border-[#DCE6E8] shadow-sm'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    n.severity === 'danger'
                      ? 'bg-[#FBECEC] text-[#C94F4F]'
                      : n.severity === 'warning'
                        ? 'bg-[#FEF4E4] text-[#B45309]'
                        : 'bg-[#E6F3F3] text-[#087F82]'
                  }`}>
                    {n.severity === 'info' ? <Info className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[#142B3B] text-xs">{n.title}</div>
                    <p className="text-xs text-[#506676] mt-0.5 leading-relaxed">{n.message}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6B7F8D]">
                      <span>{formatDateTime(n.created_at)}</span>
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => void markRead(n.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[#087F82] hover:underline"
                        >
                          <Check className="w-3 h-3" />
                          Dismiss
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {!loading && (data?.notifications ?? []).length === 0 && (
              <p className="text-sm text-[#506676] py-6 text-center">You are all caught up.</p>
            )}
          </div>
        </div>
      </section>

      {/* Recent Reports & Activity Timeline */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="mc-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#142B3B]">Recent Verification Reports</h2>
            <button
              type="button"
              onClick={() => onNavigate('/reports')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F82] hover:underline"
            >
              View All
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <ul className="divide-y divide-[#EEF3F4]">
            {(data?.recentReports ?? []).map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(`/reports/${r.id}`)}
                  className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-[#F3F7F7] -mx-2.5 px-2.5 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#142B3B] truncate">{r.medicine_name}</div>
                    <div className="text-xs text-[#506676] font-mono">
                      {r.report_uid} · {r.batch_number}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-xs font-bold ${
                      r.overall_status === 'PASS' ? 'text-[#16845B]' : r.overall_status === 'FAIL' ? 'text-[#C94F4F]' : 'text-[#506676]'
                    }`}>
                      {r.overall_status}
                    </div>
                    <div className="text-[11px] text-[#6B7F8D]">{formatDate(r.created_at)}</div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="mc-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#142B3B]">Recent Activity</h2>
            {user?.role === 'Admin' && (
              <button
                type="button"
                onClick={() => onNavigate('/audit')}
                className="text-xs font-semibold text-[#087F82] hover:underline"
              >
                Audit Log →
              </button>
            )}
          </div>
          <ol className="space-y-3.5">
            {(data?.activity ?? []).map((a) => (
              <li key={a.id} className="pb-3.5 border-b border-[#EEF3F4] last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#142B3B]">{a.action.replace(/_/g, ' ')}</span>
                  <span className="text-[#6B7F8D] font-mono whitespace-nowrap">{formatDateTime(a.created_at)}</span>
                </div>
                <p className="text-xs text-[#506676] mt-0.5 leading-relaxed">{a.details}</p>
                <div className="text-[11px] text-[#6B7F8D] mt-0.5">
                  {a.user_name} · {a.user_role}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </AppShell>
  );
}
