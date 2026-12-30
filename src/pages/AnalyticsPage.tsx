import { useEffect, useState, useMemo } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { AppShell } from '../components/AppShell';
import { ChartCanvas } from '../components/Charts';
import { apiFetch } from '../lib/api';

interface AnalyticsPayload {
  summary: {
    totalBatches: number;
    totalTests: number;
    passCount: number;
    failCount: number;
    totalReports: number;
  };
  monthly: Array<{ month: string; pass_count: number; fail_count: number; total: number }>;
  byParameter: Array<{ parameter_name: string; pass_count: number; fail_count: number }>;
  expiryBuckets: { expired: number; within30: number; within60: number; beyond60: number };
  byCategory: Array<{ category: string; batch_count: number }>;
}

export function AnalyticsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<AnalyticsPayload>('/api/analytics')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load analytics.'))
      .finally(() => setLoading(false));
  }, []);

  const monthlyConfig = useMemo<ChartConfiguration>(() => {
    const rows = data?.monthly ?? [];
    return {
      type: 'line',
      data: {
        labels: rows.map((r) => r.month),
        datasets: [
          {
            label: 'Total Tests',
            data: rows.map((r) => r.total),
            borderColor: '#142B3B',
            backgroundColor: 'rgba(20,43,59,0.08)',
            fill: true,
            tension: 0.25,
          },
          {
            label: 'Pass',
            data: rows.map((r) => r.pass_count),
            borderColor: '#16845B',
            backgroundColor: 'transparent',
            tension: 0.25,
          },
          {
            label: 'Fail',
            data: rows.map((r) => r.fail_count),
            borderColor: '#C94F4F',
            backgroundColor: 'transparent',
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 8 } } },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#EDF2F3' } },
        },
      },
    };
  }, [data]);

  const passFailConfig = useMemo<ChartConfiguration>(() => {
    const p = data?.summary.passCount ?? 0;
    const f = data?.summary.failCount ?? 0;
    return {
      type: 'doughnut',
      data: {
        labels: ['PASS', 'FAIL'],
        datasets: [
          {
            data: p + f > 0 ? [p, f] : [1, 0],
            backgroundColor: p + f > 0 ? ['#16845B', '#C94F4F'] : ['#DCE5E7', '#DCE5E7'],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 10 } } },
      },
    };
  }, [data]);

  const parameterConfig = useMemo<ChartConfiguration>(() => {
    const rows = data?.byParameter ?? [];
    return {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.parameter_name),
        datasets: [
          { label: 'Pass', data: rows.map((r) => r.pass_count), backgroundColor: '#16845B', borderRadius: 4 },
          { label: 'Fail', data: rows.map((r) => r.fail_count), backgroundColor: '#C94F4F', borderRadius: 4 },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 10 } } },
        scales: {
          x: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#EDF2F3' } },
          y: { stacked: true, grid: { display: false } },
        },
      },
    };
  }, [data]);

  const expiryConfig = useMemo<ChartConfiguration>(() => {
    const b = data?.expiryBuckets ?? { expired: 0, within30: 0, within60: 0, beyond60: 0 };
    return {
      type: 'bar',
      data: {
        labels: ['Expired', '≤ 30 Days', '31–60 Days', '> 60 Days'],
        datasets: [
          {
            label: 'Batches',
            data: [b.expired, b.within30, b.within60, b.beyond60],
            backgroundColor: ['#C94F4F', '#B45309', '#087F82', '#16845B'],
            borderRadius: 5,
            maxBarThickness: 42,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#EDF2F3' } },
        },
      },
    };
  }, [data]);

  const passRate =
    data && data.summary.totalTests > 0
      ? ((data.summary.passCount / data.summary.totalTests) * 100).toFixed(1)
      : '0.0';

  return (
    <AppShell
      currentPath="/analytics"
      pageTitle="Analytics & Trends"
      pageSubtitle="Database-driven Chart.js visualizations across batches, parameters, and expiry windows"
      onNavigate={onNavigate}
    >
      {error && (
        <div className="mb-6 bg-[#FAECEC] border border-[#ECC1C1] text-[#C94F4F] px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-5">
          <div className="text-xs font-medium text-[#526675]">Total Batches Registered</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#142B3B] mt-1">
            {loading ? '—' : data?.summary.totalBatches ?? 0}
          </div>
        </div>
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-5">
          <div className="text-xs font-medium text-[#526675]">Tests Conducted</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#142B3B] mt-1">
            {loading ? '—' : data?.summary.totalTests ?? 0}
          </div>
        </div>
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-5">
          <div className="text-xs font-medium text-[#526675]">Recorded Pass Rate</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#16845B] mt-1">
            {loading ? '—' : `${passRate}%`}
          </div>
        </div>
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-5">
          <div className="text-xs font-medium text-[#526675]">Issued Reports</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#087F82] mt-1">
            {loading ? '—' : data?.summary.totalReports ?? 0}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-8 bg-white border border-[#DCE5E7] rounded-xl p-6">
          <h2 className="text-base font-bold text-[#142B3B] mb-1">Monthly Testing Trends</h2>
          <p className="text-xs text-[#526675] mb-4">Volume of screening checks alongside pass and fail counts</p>
          {loading ? <div className="h-[280px] bg-[#F5F8F8] rounded-lg animate-pulse" /> : <ChartCanvas config={monthlyConfig} height={280} />}
        </div>

        <div className="lg:col-span-4 bg-white border border-[#DCE5E7] rounded-xl p-6">
          <h2 className="text-base font-bold text-[#142B3B] mb-1">Pass / Fail Distribution</h2>
          <p className="text-xs text-[#526675] mb-4">Aggregate proportion across all recorded tests</p>
          {loading ? <div className="h-[280px] bg-[#F5F8F8] rounded-lg animate-pulse" /> : <ChartCanvas config={passFailConfig} height={280} />}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#DCE5E7] rounded-xl p-6">
          <h2 className="text-base font-bold text-[#142B3B] mb-1">Parameter-Wise Results</h2>
          <p className="text-xs text-[#526675] mb-4">Breakdown by individual quality screening check</p>
          {loading ? <div className="h-[280px] bg-[#F5F8F8] rounded-lg animate-pulse" /> : <ChartCanvas config={parameterConfig} height={280} />}
        </div>

        <div className="bg-white border border-[#DCE5E7] rounded-xl p-6">
          <h2 className="text-base font-bold text-[#142B3B] mb-1">Batch Expiry Summary</h2>
          <p className="text-xs text-[#526675] mb-4">Active and expiring batch counts computed from current date</p>
          {loading ? <div className="h-[280px] bg-[#F5F8F8] rounded-lg animate-pulse" /> : <ChartCanvas config={expiryConfig} height={280} />}
        </div>
      </div>
    </AppShell>
  );
}
