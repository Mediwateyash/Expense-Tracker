import { useCallback, useEffect, useState } from 'react';
import { Download, Truck } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { downloadBlob, formatINR } from '../utils/format';
import DateRangeBar from '../components/DateRangeBar';

export default function AppPerformancePage() {
  const { dataVersion } = useAuth();
  const toast = useToast();

  const [dateFilter, setDateFilter] = useState({ range: 'all_time', startDate: '', endDate: '' });
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchApps = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }
      const res = await api.get('/dashboard/app-performance', { params });
      setApps(res.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load app performance.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    fetchApps();
  }, [fetchApps, dataVersion]);

  const handleExport = async () => {
    try {
      const params = { scope: 'app-performance', range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }
      const res = await api.get('/excel/export', { params, responseType: 'blob' });
      downloadBlob(res.data, `app-performance-${dateFilter.range}.xlsx`);
      toast.success('App performance exported');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Export failed.'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">App Performance</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Trip counts, total earnings, and average per trip across delivery platforms (Income only)
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="min-h-[38px] self-start inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="w-3.5 h-3.5" />
          Export Excel
        </button>
      </div>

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

      {/* App Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {apps.map((app) => (
          <div key={app.appName} className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-8 w-8 rounded-lg bg-navy-50 text-navy-800 flex items-center justify-center">
                  <Truck className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-slate-900">{app.appName}</span>
              </div>
              <span className="text-xs font-medium text-slate-500">{app.sharePercent}% share</span>
            </div>
            <div className="mt-3 text-2xl font-bold text-emerald-700 tabular-nums">
              {formatINR(app.totalIncome)}
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                Trips: <strong className="text-slate-900">{app.tripCount}</strong>
              </span>
              <span>
                Avg / Trip: <strong className="text-slate-900 tabular-nums">{formatINR(app.avgPerTrip)}</strong>
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Table + Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Platform Breakdown</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5 text-left">App Name</th>
                  <th className="px-4 py-2.5 text-right">Total Income</th>
                  <th className="px-4 py-2.5 text-right">Trip Count</th>
                  <th className="px-4 py-2.5 text-right">Avg / Trip</th>
                  <th className="px-4 py-2.5 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Loading...
                    </td>
                  </tr>
                ) : (
                  apps.map((row) => (
                    <tr key={row.appName}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{row.appName}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-emerald-700 tabular-nums">
                        {formatINR(row.totalIncome)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{row.tripCount}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(row.avgPerTrip)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                        {row.sharePercent}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Total Income by App</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={apps} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="appName" tick={{ fontSize: 12, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} tickFormatter={(v) => `₹${v}`} width={60} />
                <Tooltip formatter={(val) => [formatINR(val), 'Total Income']} />
                <Bar dataKey="totalIncome" fill="#37608F" radius={[4, 4, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
