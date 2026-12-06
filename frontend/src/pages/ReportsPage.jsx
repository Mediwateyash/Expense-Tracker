import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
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
import { downloadBlob, formatINR } from '../utils/format';
import DateRangeBar from '../components/DateRangeBar';
import { CourierInlineLoader } from '../components/WakeupLoader';

const TABS = [
  { id: 'overview', label: 'Overview & Categories' },
  { id: 'daily', label: 'Daily Report' },
  { id: 'weekly', label: 'Weekly Summary' },
  { id: 'monthly', label: 'Monthly Summary' },
];

export default function ReportsPage() {
  const { dataVersion } = useAuth();
  const toast = useToast();

  const [dateFilter, setDateFilter] = useState({ range: 'all_time', startDate: '', endDate: '' });
  const [activeTab, setActiveTab] = useState('overview');
  const [report, setReport] = useState({
    summary: { totalIncome: 0, totalExpenses: 0, netProfit: 0 },
    appPerformance: [],
    partnerBalances: [],
    categoryExpenses: [],
    daily: [],
    weekly: [],
    monthly: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }
      const res = await api.get('/reports/overview', { params });
      setReport(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load reports.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport, dataVersion]);

  const handleExport = async (scope) => {
    setExporting(true);
    try {
      const params = { scope, range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }
      const res = await api.get('/excel/export', { params, responseType: 'blob' });
      downloadBlob(res.data, `porter-${scope}-${dateFilter.range}.xlsx`);
      toast.success('Excel report downloaded');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Export failed.'));
    } finally {
      setExporting(false);
    }
  };

  const periodRows =
    activeTab === 'daily'
      ? report.daily
      : activeTab === 'weekly'
        ? report.weekly
        : report.monthly;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Financial Reports</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Daily, weekly, monthly, app-wise, partner-wise, and category-wise profit reports
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('full-report')}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-navy-900 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full Report (.xlsx)
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('filtered')}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Transactions
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-xs">
        <DateRangeBar
          range={dateFilter.range}
          startDate={dateFilter.startDate}
          endDate={dateFilter.endDate}
          onChange={setDateFilter}
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-navy-800 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <CourierInlineLoader label="Dispatching your financial reports..." />
        </div>
      ) : activeTab === 'overview' ? (
        <div className="space-y-5">
          {/* Net Profit Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <div className="text-xs font-medium text-slate-500 uppercase">Total Income</div>
              <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                {formatINR(report.summary.totalIncome)}
              </div>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <div className="text-xs font-medium text-slate-500 uppercase">Total Expenses</div>
              <div className="mt-1 text-xl font-bold text-red-700 tabular-nums">
                {formatINR(report.summary.totalExpenses)}
              </div>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <div className="text-xs font-medium text-slate-500 uppercase">Net Profit</div>
              <div
                className={`mt-1 text-xl font-bold tabular-nums ${
                  report.summary.netProfit < 0 ? 'text-red-700' : 'text-navy-800'
                }`}
              >
                {formatINR(report.summary.netProfit)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Category-wise Expenses */}
            <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">Category-Wise Expenses</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Category</th>
                      <th className="px-4 py-2.5 text-right">Transactions</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                      <th className="px-4 py-2.5 text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.categoryExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-500">
                          No expenses in selected range.
                        </td>
                      </tr>
                    ) : (
                      report.categoryExpenses.map((c) => (
                        <tr key={c.category}>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{c.category}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{c.count}</td>
                          <td className="px-4 py-2.5 text-right font-medium text-red-700 tabular-nums">
                            {formatINR(c.totalAmount)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums">
                            {c.sharePercent}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Partner-wise Balances */}
            <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">Partner-Wise Balances</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Partner</th>
                      <th className="px-4 py-2.5 text-right">Income</th>
                      <th className="px-4 py-2.5 text-right">Expenses</th>
                      <th className="px-4 py-2.5 text-right">Net Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.partnerBalances.map((p) => (
                      <tr key={p.partner}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{p.partner}</td>
                        <td className="px-4 py-2.5 text-right text-emerald-700 tabular-nums">
                          {formatINR(p.income)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-red-700 tabular-nums">
                          {formatINR(p.expenses)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                            p.netBalance < 0 ? 'text-red-700' : 'text-navy-800'
                          }`}
                        >
                          {formatINR(p.netBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Period Chart */}
          <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
            <h2 className="text-sm font-semibold text-slate-900 mb-3 capitalize">
              {activeTab} Income, Expenses & Net Profit
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={periodRows} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `₹${v}`} width={60} />
                  <Tooltip formatter={(val, name) => [formatINR(val), name]} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="income" name="Income" fill="#16A34A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="netProfit" name="Net Profit" fill="#37608F" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Period Table */}
          <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Period</th>
                    <th className="px-4 py-2.5 text-right">Trips</th>
                    <th className="px-4 py-2.5 text-right">Income</th>
                    <th className="px-4 py-2.5 text-right">Expenses</th>
                    <th className="px-4 py-2.5 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periodRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                        No records in this period.
                      </td>
                    </tr>
                  ) : (
                    periodRows.map((r) => (
                      <tr key={r.period}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{r.label}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{r.tripCount}</td>
                        <td className="px-4 py-2.5 text-right text-emerald-700 tabular-nums">
                          {formatINR(r.income)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-red-700 tabular-nums">
                          {formatINR(r.expenses)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                            r.netProfit < 0 ? 'text-red-700' : 'text-navy-800'
                          }`}
                        >
                          {formatINR(r.netProfit)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
