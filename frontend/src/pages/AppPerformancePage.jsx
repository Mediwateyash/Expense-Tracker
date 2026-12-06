import { useCallback, useEffect, useState } from 'react';
import { Download, Truck, Clock, Gauge, Plus, Trash2, Pencil } from 'lucide-react';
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
import {
  downloadBlob,
  formatDateDDMMYY,
  formatINR,
  getCurrentISTDate,
  toISTDatetimeLocal,
  getWeekdayName,
} from '../utils/format';
import DateRangeBar from '../components/DateRangeBar';
import ConfirmDialog from '../components/ConfirmDialog';
import { CourierInlineLoader } from '../components/WakeupLoader';

export default function AppPerformancePage() {
  const { settings, dataVersion, bumpDataVersion } = useAuth();
  const toast = useToast();

  const [dateFilter, setDateFilter] = useState({ range: 'all_time', startDate: '', endDate: '' });
  const [apps, setApps] = useState([]);
  const [summary, setSummary] = useState({
    totalIncome: 0,
    workSummary: { totalHours: 0, totalMinutes: 0, rsPerMin: 0, netRsPerMin: 0, rsPerHour: 0 },
  });
  const [workLogs, setWorkLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quick Work Hours Form
  const [workDate, setWorkDate] = useState(getCurrentISTDate());
  const [workHours, setWorkHours] = useState('');
  const [workApp, setWorkApp] = useState('');
  const [workNotes, setWorkNotes] = useState('');
  const [editingWorkId, setEditingWorkId] = useState(null);
  const [savingWork, setSavingWork] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }
      const [appRes, sumRes, workRes] = await Promise.all([
        api.get('/dashboard/app-performance', { params }),
        api.get('/dashboard/summary', { params }),
        api.get('/work-logs', { params }),
      ]);
      setApps(appRes.data.data || []);
      setSummary(sumRes.data.data || {});
      setWorkLogs(workRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load app performance.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData, dataVersion]);

  const handleSaveWorkLog = async (e) => {
    e.preventDefault();
    if (savingWork) return;
    const hrs = Number(workHours);
    if (!workDate) {
      toast.error('Please select a date.');
      return;
    }
    if (!Number.isFinite(hrs) || hrs <= 0 || hrs > 24) {
      toast.error('Please enter valid hours worked (between 0.1 and 24).');
      return;
    }

    setSavingWork(true);
    try {
      const payload = {
        date: workDate,
        hours: hrs,
        appName: workApp,
        notes: workNotes.trim(),
      };
      if (editingWorkId) {
        await api.put(`/work-logs/${editingWorkId}`, payload);
        toast.success('Work hours updated');
      } else {
        await api.post('/work-logs', payload);
        toast.success('Work hours logged');
      }
      setEditingWorkId(null);
      setWorkDate(getCurrentISTDate());
      setWorkHours('');
      setWorkApp('');
      setWorkNotes('');
      bumpDataVersion();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save work hours.'));
    } finally {
      setSavingWork(false);
    }
  };

  const handleEditWorkLog = (log) => {
    setEditingWorkId(log._id);
    setWorkDate(toISTDatetimeLocal(log.date).slice(0, 10));
    setWorkHours(String(log.hours));
    setWorkApp(log.appName || '');
    setWorkNotes(log.notes || '');
  };

  const handleDeleteWorkLog = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/work-logs/${deleteTarget._id}`);
      toast.success('Work hours entry deleted');
      setDeleteTarget(null);
      bumpDataVersion();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete work hours.'));
    } finally {
      setDeleting(false);
    }
  };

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

  const ws = summary.workSummary || {
    totalHours: 0,
    totalMinutes: 0,
    rsPerMin: 0,
    netRsPerMin: 0,
    rsPerHour: 0,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">App Performance & Work Hours</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Trip earnings across delivery platforms, daily hours worked, and ₹ per minute rate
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

      {/* Quick Work Hours Entry + Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={handleSaveWorkLog}
          className="lg:col-span-2 rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-navy-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                {editingWorkId ? 'Edit Work Hours' : 'Quick Add Hours Worked'}
              </h2>
            </div>
            {editingWorkId && (
              <button
                type="button"
                onClick={() => {
                  setEditingWorkId(null);
                  setWorkDate(getCurrentISTDate());
                  setWorkHours('');
                  setWorkApp('');
                  setWorkNotes('');
                }}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-slate-600">Date *</label>
                {workDate && (
                  <span className="text-[11px] font-semibold text-navy-700">
                    {getWeekdayName(`${workDate}T12:00:00+05:30`)}
                  </span>
                )}
              </div>
              <input
                type="date"
                value={workDate}
                onChange={(e) => setWorkDate(e.target.value)}
                required
                className="w-full min-h-[40px] rounded-lg border border-slate-300 px-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Hours Worked *
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="24"
                inputMode="decimal"
                placeholder="e.g. 5.5"
                value={workHours}
                onChange={(e) => setWorkHours(e.target.value)}
                required
                className="w-full min-h-[40px] rounded-lg border border-slate-300 px-2.5 text-sm font-semibold text-slate-900 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                App (Optional)
              </label>
              <select
                value={workApp}
                onChange={(e) => setWorkApp(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800"
              >
                <option value="">All Apps / Overall</option>
                {(settings?.deliveryApps || []).map((a) => (
                  <option key={a.name} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={savingWork}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-navy-800 px-3.5 text-xs font-medium text-white hover:bg-navy-900 disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingWork ? 'Saving...' : editingWorkId ? 'Update Hours' : 'Save Hours'}
              </button>
            </div>
          </div>

          <input
            type="text"
            placeholder="Optional note (e.g. evening shift, Yash + Vaibhav)"
            value={workNotes}
            onChange={(e) => setWorkNotes(e.target.value)}
            className="w-full min-h-[36px] rounded-lg border border-slate-200 px-3 text-xs text-slate-700"
          />
        </form>

        {/* Rate & Hours KPI Card */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Work & Rs / Min
              </span>
              <Gauge className="w-4 h-4 text-navy-700" />
            </div>
            <div className="mt-2 text-2xl font-bold text-navy-800 tabular-nums">
              {formatINR(ws.rsPerMin)} / min
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              Net Profit: {formatINR(ws.netRsPerMin)} / min • {formatINR(ws.rsPerHour)} / hr
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Total Worked: <strong className="text-slate-900 tabular-nums">{ws.totalHours} hrs</strong>
            </span>
            <span className="tabular-nums">({ws.totalMinutes} mins)</span>
          </div>
        </div>
      </section>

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
                Avg / Trip:{' '}
                <strong className="text-slate-900 tabular-nums">{formatINR(app.avgPerTrip)}</strong>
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
                    <td colSpan={5} className="px-4 py-4">
                      <CourierInlineLoader label="Loading app trip stats..." compact />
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

      {/* Work Hours Log Table */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Work Hours Log</h2>
            <p className="text-xs text-slate-500">
              Daily hours entered in this date range ({ws.totalHours} hrs total)
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-2.5 text-left">Date</th>
                <th className="px-4 py-2.5 text-left">Day</th>
                <th className="px-4 py-2.5 text-right">Hours</th>
                <th className="px-4 py-2.5 text-right">Minutes</th>
                <th className="px-4 py-2.5 text-left">App</th>
                <th className="px-4 py-2.5 text-left">Notes</th>
                <th className="px-4 py-2.5 text-left">Added By</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-xs text-slate-500">
                    No work hours logged in this period yet. Add date and hours above to see ₹/min.
                  </td>
                </tr>
              ) : (
                workLogs.map((w) => (
                  <tr key={w._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-900 tabular-nums">
                      {formatDateDDMMYY(w.date)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 font-medium">
                      {w.dayName || getWeekdayName(w.date)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-navy-800 tabular-nums">
                      {w.hours} hrs
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums">
                      {w.minutes} mins
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{w.appName || 'Overall'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{w.notes || '—'}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{w.createdBy?.name || '—'}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditWorkLog(w)}
                          title="Edit hours"
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-navy-800"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(w)}
                          title="Delete hours"
                          className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Work Hours Entry"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.hours} hr(s) on ${formatDateDDMMYY(deleteTarget.date)}?`
            : ''
        }
        loading={deleting}
        onConfirm={handleDeleteWorkLog}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
