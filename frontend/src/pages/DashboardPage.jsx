import { useCallback, useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  IndianRupee,
  Clock,
  Gauge,
  CalendarDays,
  Award,
  Plus,
  Download,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatINR, downloadBlob, getPaymentModeColorClass } from '../utils/format';
import DateRangeBar from '../components/DateRangeBar';
import TransactionModal from '../components/TransactionModal';
import WakeupLoader from '../components/WakeupLoader';

export default function DashboardPage() {
  const { dataVersion } = useAuth();
  const toast = useToast();

  const [dateFilter, setDateFilter] = useState({
    range: 'all_time',
    startDate: '',
    endDate: '',
  });
  const [summary, setSummary] = useState({
    totalIncome: 0,
    totalExpenses: 0,
    netProfit: 0,
    incomeCount: 0,
    expenseCount: 0,
    transactionCount: 0,
    workSummary: {
      totalHours: 0,
      totalMinutes: 0,
      workLogCount: 0,
      rsPerMin: 0,
      netRsPerMin: 0,
      rsPerHour: 0,
    },
  });
  const [appPerformance, setAppPerformance] = useState([]);
  const [walletBalances, setWalletBalances] = useState([]);
  const [charts, setCharts] = useState({ earningsByApp: [], walletBalances: [] });
  const [dayAnalytics, setDayAnalytics] = useState({
    overview: {
      activeDays: 0,
      workDays: 0,
      avgIncomePerDay: 0,
      avgProfitPerDay: 0,
      avgHoursPerDay: 0,
      avgMinutesPerDay: 0,
      bestDay: null,
      bestWeekday: null,
    },
    dailyLogs: [],
    weekdaySummary: [],
  });
  const [dayTab, setDayTab] = useState('daily'); // 'daily' | 'weekday'
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }

      const [sumRes, appRes, walletRes, chartRes, dayRes] = await Promise.all([
        api.get('/dashboard/summary', { params }),
        api.get('/dashboard/app-performance', { params }),
        api.get('/dashboard/wallet-balances', { params }),
        api.get('/dashboard/charts', { params }),
        api.get('/dashboard/day-analytics', { params }),
      ]);

      setSummary(sumRes.data.data);
      setAppPerformance(appRes.data.data);
      setWalletBalances(walletRes.data.data);
      setCharts(chartRes.data.data);
      setDayAnalytics(dayRes.data.data);
      setHasLoadedOnce(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard, dataVersion]);

  const handleExportSummary = async () => {
    setExporting(true);
    try {
      const params = { scope: 'full-report', range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }
      const res = await api.get('/excel/export', { params, responseType: 'blob' });
      downloadBlob(res.data, `porter-dashboard-${dateFilter.range}.xlsx`);
      toast.success('Dashboard report exported');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to export report.'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {loading && !hasLoadedOnce && (
        <WakeupLoader
          title="Hold up, Dashboard is loading..."
          subtitle="Fetching live earnings, trips & partner balances"
          delayMs={350}
        />
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Porter & Delivery Earning Tracker</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Live financial summary, app trips, and partner wallet balances
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchDashboard}
            disabled={loading}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportSummary}
            disabled={exporting}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Exporting...' : 'Export Excel'}
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-navy-900"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Transaction
          </button>
        </div>
      </div>

      {/* Date Filter */}
      <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-xs">
        <DateRangeBar
          range={dateFilter.range}
          startDate={dateFilter.startDate}
          endDate={dateFilter.endDate}
          onChange={setDateFilter}
        />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* A. Financial Summary KPIs */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Income
            </span>
            <span className="h-7 w-7 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {loading ? '—' : formatINR(summary.totalIncome)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.incomeCount} income trip{summary.incomeCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Expenses
            </span>
            <span className="h-7 w-7 rounded-md bg-red-50 text-red-700 flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            {loading ? '—' : formatINR(summary.totalExpenses)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.expenseCount} expense entr{summary.expenseCount === 1 ? 'y' : 'ies'}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Net Profit
            </span>
            <span className="h-7 w-7 rounded-md bg-navy-50 text-navy-800 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              summary.netProfit < 0 ? 'text-red-700' : 'text-navy-800'
            }`}
          >
            {loading ? '—' : formatINR(summary.netProfit)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Total Income minus Total Expenses
          </div>
        </div>
      </section>

      {/* Work Hours & Earning Rate (₹ / min) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Hours Worked
            </span>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {loading ? '—' : `${summary.workSummary?.totalHours ?? 0} hrs`}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {summary.workSummary?.totalMinutes ?? 0} mins across{' '}
              {summary.workSummary?.workLogCount ?? 0} log
              {(summary.workSummary?.workLogCount ?? 0) === 1 ? '' : 's'}
            </div>
          </div>
          <span className="h-10 w-10 rounded-lg bg-slate-100 text-navy-800 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </span>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Earning Rate (Rs / Min)
            </span>
            <div className="mt-1.5 text-2xl font-bold text-navy-800 tabular-nums">
              {loading
                ? '—'
                : `${formatINR(summary.workSummary?.rsPerMin ?? 0)} / min`}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Net: {formatINR(summary.workSummary?.netRsPerMin ?? 0)} / min •{' '}
              {formatINR(summary.workSummary?.rsPerHour ?? 0)} / hr
            </div>
          </div>
          <span className="h-10 w-10 rounded-lg bg-navy-50 text-navy-800 flex items-center justify-center shrink-0">
            <Gauge className="w-5 h-5" />
          </span>
        </div>
      </section>

      {/* B & C. Tables Side by Side on Desktop */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* B. App Performance Table */}
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">App Performance</h2>
              <p className="text-xs text-slate-500">Income transactions only</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-2.5 text-left">App Name</th>
                  <th className="px-4 py-2.5 text-right">Total Income</th>
                  <th className="px-4 py-2.5 text-right">Trip Count</th>
                  <th className="px-4 py-2.5 text-right">Avg / Trip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appPerformance.map((row) => (
                  <tr key={row.appName} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{row.appName}</td>
                    <td className="px-4 py-2.5 text-right font-medium text-emerald-700 tabular-nums">
                      {formatINR(row.totalIncome)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-700 tabular-nums">
                      {row.tripCount}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-700 tabular-nums">
                      {formatINR(row.avgPerTrip)}
                    </td>
                  </tr>
                ))}
                {!loading && appPerformance.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-500">
                      No app earnings in this date range.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* C. Wallet & Partner Balances Table */}
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Wallet & Partner Balances</h2>
              <p className="text-xs text-slate-500">Income minus expenses per payment mode</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-2.5 text-left">Mode of Payment</th>
                  <th className="px-4 py-2.5 text-right">Income</th>
                  <th className="px-4 py-2.5 text-right">Expenses</th>
                  <th className="px-4 py-2.5 text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {walletBalances.map((row) => (
                  <tr key={row.paymentMode} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs ${getPaymentModeColorClass(
                          row.paymentMode
                        )}`}
                      >
                        {row.paymentMode}
                      </span>
                      {(row.pendingAmount > 0 ||
                        row.channel === 'App Wallet' ||
                        row.paymentMode === 'Shadowfax App Wallet' ||
                        row.paymentMode === 'Porter Wallet') && (
                        <div className="mt-0.5 flex flex-wrap gap-2 text-[11px] font-normal">
                          <span className="text-amber-700 font-medium">
                            Pending: {formatINR(row.pendingAmount || 0)}
                          </span>
                          <span className="text-emerald-700">
                            Received: {formatINR(row.receivedAmount || 0)}
                          </span>
                          <span className="text-slate-500">
                            Total: {formatINR(row.income || 0)}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right text-emerald-700 tabular-nums">
                      {formatINR(row.income)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-red-700 tabular-nums">
                      {formatINR(row.expenses)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                        row.netBalance < 0
                          ? 'text-red-700'
                          : row.netBalance > 0
                            ? 'text-navy-800'
                            : 'text-slate-600'
                      }`}
                    >
                      {formatINR(row.netBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {summary.shadowfaxWallet && (
            <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">Shadowfax App Wallet Payouts:</span>
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span className="text-amber-800 font-medium">
                  Pending: {formatINR(summary.shadowfaxWallet.pending)} ({summary.shadowfaxWallet.pendingCount})
                </span>
                <span className="text-emerald-700 font-medium">
                  Received: {formatINR(summary.shadowfaxWallet.received)} ({summary.shadowfaxWallet.receivedCount})
                </span>
                <span className="text-navy-800 font-semibold">
                  Total: {formatINR(summary.shadowfaxWallet.total)}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* D. Dashboard Charts */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Chart 1: Earnings by Delivery App */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">Earnings by Delivery App</h2>
          <p className="text-xs text-slate-500 mb-3">Total income comparison across apps</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={charts.earningsByApp}
                margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="appName" tick={{ fontSize: 12, fill: '#334155' }} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  tickFormatter={(v) => `₹${v}`}
                  width={60}
                />
                <Tooltip
                  formatter={(value) => [formatINR(value), 'Total Income']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="totalIncome"
                  name="Total Income"
                  fill="#37608F"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={56}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Wallet & Partner Balances */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">Wallet & Partner Balances</h2>
          <p className="text-xs text-slate-500 mb-3">Income, expenses, and net balance by payment mode</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={charts.walletBalances}
                margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => `₹${v}`}
                />
                <YAxis
                  type="category"
                  dataKey="paymentMode"
                  width={112}
                  tick={{ fontSize: 11, fill: '#334155' }}
                />
                <Tooltip
                  formatter={(value, name) => [formatINR(value), name]}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="income" name="Income" fill="#16A34A" radius={[0, 3, 3, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[0, 3, 3, 0]} />
                <Bar dataKey="netBalance" name="Net Balance" fill="#37608F" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* E. Day-Wise Dashboard & Averages */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Day-Wise Performance & Averages
            </h2>
            <p className="text-xs text-slate-500">
              Daily and weekday earnings, hours worked, average per trip, and ₹/min breakdown
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 self-start">
            <button
              type="button"
              onClick={() => setDayTab('daily')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                dayTab === 'daily'
                  ? 'bg-navy-800 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Date ({dayAnalytics.dailyLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setDayTab('weekday')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                dayTab === 'weekday'
                  ? 'bg-navy-800 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Day (Mon–Sun)
            </button>
          </div>
        </div>

        {/* 4 Daily Average KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Active Days</span>
              <CalendarDays className="w-4 h-4 text-navy-600" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {dayAnalytics.overview.activeDays} day
              {dayAnalytics.overview.activeDays === 1 ? '' : 's'}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              {dayAnalytics.overview.workDays} day(s) with work hours
            </div>
          </div>

          <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Avg Earn / Day</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-emerald-700 tabular-nums">
              {formatINR(dayAnalytics.overview.avgIncomePerDay)}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Avg Net: {formatINR(dayAnalytics.overview.avgProfitPerDay)} / day
            </div>
          </div>

          <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Avg Time / Day</span>
              <Clock className="w-4 h-4 text-navy-600" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {dayAnalytics.overview.avgHoursPerDay} hrs
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              ~{dayAnalytics.overview.avgMinutesPerDay} mins per logged day
            </div>
          </div>

          <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Best Earning Day</span>
              <Award className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-navy-800 tabular-nums">
              {dayAnalytics.overview.bestDay
                ? formatINR(dayAnalytics.overview.bestDay.income)
                : '₹0.00'}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              {dayAnalytics.overview.bestDay
                ? `${dayAnalytics.overview.bestDay.shortDay}, ${dayAnalytics.overview.bestDay.formattedDate} (${dayAnalytics.overview.bestDay.tripCount} trips)`
                : 'No trips in range'}
            </div>
          </div>
        </div>

        {/* Day-Wise Chart + Table */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {dayTab === 'daily'
                  ? 'Daily Earnings, Time & Averages'
                  : 'Weekday Performance (Mon – Sun)'}
              </h3>
              {dayAnalytics.overview.bestWeekday && dayTab === 'weekday' && (
                <span className="text-xs font-medium text-emerald-700">
                  Top Weekday: {dayAnalytics.overview.bestWeekday.dayName} (
                  {formatINR(dayAnalytics.overview.bestWeekday.totalIncome)})
                </span>
              )}
            </div>

            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              {dayTab === 'daily' ? (
                <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5 text-left">Date</th>
                      <th className="px-3 py-2.5 text-left">Day</th>
                      <th className="px-3 py-2.5 text-right">Trips</th>
                      <th className="px-3 py-2.5 text-right">Income</th>
                      <th className="px-3 py-2.5 text-right">Expenses</th>
                      <th className="px-3 py-2.5 text-right">Net Profit</th>
                      <th className="px-3 py-2.5 text-right">Time</th>
                      <th className="px-3 py-2.5 text-right">Avg/Trip</th>
                      <th className="px-3 py-2.5 text-right">₹/Min</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dayAnalytics.dailyLogs.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-6 text-center text-xs text-slate-500">
                          No daily records in this date range.
                        </td>
                      </tr>
                    ) : (
                      dayAnalytics.dailyLogs.map((d) => (
                        <tr key={d.dateKey} className="hover:bg-slate-50/80">
                          <td className="px-3 py-2 font-medium text-slate-900 tabular-nums whitespace-nowrap">
                            {d.formattedDate}
                          </td>
                          <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{d.shortDay}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{d.tripCount}</td>
                          <td className="px-3 py-2 text-right font-medium text-emerald-700 tabular-nums">
                            {formatINR(d.income)}
                          </td>
                          <td className="px-3 py-2 text-right text-red-700 tabular-nums">
                            {formatINR(d.expenses)}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-semibold tabular-nums ${
                              d.netProfit < 0 ? 'text-red-700' : 'text-navy-800'
                            }`}
                          >
                            {formatINR(d.netProfit)}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-700 tabular-nums whitespace-nowrap">
                            {d.hours > 0 ? `${d.hours}h` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-700 tabular-nums">
                            {d.tripCount > 0 ? formatINR(d.avgPerTrip) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-navy-800 tabular-nums">
                            {d.minutes > 0 ? formatINR(d.rsPerMin) : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="min-w-full divide-y divide-slate-200 text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5 text-left">Day</th>
                      <th className="px-3 py-2.5 text-right">Days</th>
                      <th className="px-3 py-2.5 text-right">Trips</th>
                      <th className="px-3 py-2.5 text-right">Income</th>
                      <th className="px-3 py-2.5 text-right">Avg/Day</th>
                      <th className="px-3 py-2.5 text-right">Hours</th>
                      <th className="px-3 py-2.5 text-right">Avg/Trip</th>
                      <th className="px-3 py-2.5 text-right">₹/Min</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dayAnalytics.weekdaySummary.map((w) => (
                      <tr key={w.dayName} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2 font-medium text-slate-900">{w.dayName}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {w.daysCount}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{w.tripCount}</td>
                        <td className="px-3 py-2 text-right font-medium text-emerald-700 tabular-nums">
                          {formatINR(w.income)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-navy-800 tabular-nums">
                          {formatINR(w.avgIncomePerDay)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                          {w.hours > 0 ? `${w.hours}h` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                          {w.tripCount > 0 ? formatINR(w.avgPerTrip) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-navy-800 tabular-nums">
                          {w.minutes > 0 ? formatINR(w.rsPerMin) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Day Chart */}
          <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              {dayTab === 'daily' ? 'Daily Income vs Net Profit' : 'Earnings by Weekday (Mon–Sun)'}
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              {dayTab === 'daily'
                ? 'Recent active dates (chronological)'
                : 'Which day of the week earns most'}
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    dayTab === 'daily'
                      ? [...dayAnalytics.dailyLogs].reverse().slice(-14).map((d) => ({
                          label: `${d.shortDay} ${d.formattedDate.slice(0, 5)}`,
                          income: d.income,
                          netProfit: d.netProfit,
                        }))
                      : dayAnalytics.weekdaySummary.map((w) => ({
                          label: w.shortDay,
                          income: w.income,
                          netProfit: w.netProfit,
                        }))
                  }
                  margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#334155' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickFormatter={(v) => `₹${v}`}
                    width={52}
                  />
                  <Tooltip formatter={(v, name) => [formatINR(v), name]} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="income" name="Income" fill="#16A34A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="netProfit" name="Net Profit" fill="#37608F" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      <TransactionModal open={addModalOpen} onClose={() => setAddModalOpen(false)} />
    </div>
  );
}
