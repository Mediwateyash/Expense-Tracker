import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Wallet } from 'lucide-react';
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
import { downloadBlob, formatINR, getPaymentModeColorClass } from '../utils/format';
import DateRangeBar from '../components/DateRangeBar';
import { CourierInlineLoader } from '../components/WakeupLoader';

export default function WalletsPage() {
  const { dataVersion } = useAuth();
  const toast = useToast();

  const [dateFilter, setDateFilter] = useState({ range: 'all_time', startDate: '', endDate: '' });
  const [wallets, setWallets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchWallets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }
      const res = await api.get('/dashboard/wallet-balances', { params });
      setWallets(res.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load wallet balances.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    fetchWallets();
  }, [fetchWallets, dataVersion]);

  const partnerTotals = useMemo(() => {
    const map = new Map();
    for (const w of wallets) {
      const p = w.partner || 'Other';
      if (!map.has(p)) {
        map.set(p, {
          partner: p,
          incomePaise: 0,
          expensePaise: 0,
          cashNetPaise: 0,
          upiNetPaise: 0,
          hasCash: false,
          hasUpi: false,
        });
      }
      const entry = map.get(p);
      entry.incomePaise += Math.round(w.income * 100);
      entry.expensePaise += Math.round(w.expenses * 100);
      const netPaise = Math.round(w.netBalance * 100);
      const lowerMode = String(w.paymentMode || '').toLowerCase();
      if (w.channel === 'Cash' || lowerMode.includes('cash')) {
        entry.cashNetPaise += netPaise;
        entry.hasCash = true;
      } else if (w.channel === 'UPI' || lowerMode.includes('upi')) {
        entry.upiNetPaise += netPaise;
        entry.hasUpi = true;
      }
    }
    return Array.from(map.values()).map((p) => ({
      partner: p.partner,
      income: p.incomePaise / 100,
      expenses: p.expensePaise / 100,
      netBalance: (p.incomePaise - p.expensePaise) / 100,
      cashInHand: p.cashNetPaise / 100,
      upiBalance: p.upiNetPaise / 100,
      hasCash: p.hasCash,
      hasUpi: p.hasUpi,
    }));
  }, [wallets]);

  const appWallets = useMemo(
    () =>
      wallets.filter(
        (w) =>
          w.channel === 'App Wallet' ||
          w.paymentMode === 'Shadowfax App Wallet' ||
          w.paymentMode === 'Porter Wallet'
      ),
    [wallets]
  );

  const handleExport = async () => {
    try {
      const params = { scope: 'wallet-balances', range: dateFilter.range };
      if (dateFilter.range === 'custom') {
        if (dateFilter.startDate) params.startDate = dateFilter.startDate;
        if (dateFilter.endDate) params.endDate = dateFilter.endDate;
      }
      const res = await api.get('/excel/export', { params, responseType: 'blob' });
      downloadBlob(res.data, `wallet-balances-${dateFilter.range}.xlsx`);
      toast.success('Wallet balances exported');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Export failed.'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Wallet & Partner Balances</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Cash and UPI balances held by Yash, Vaibhav, and Delivery App accounts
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

      {/* Partner Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {partnerTotals.map((p) => (
          <div key={p.partner} className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Partner: {p.partner}
              </span>
              <Wallet className="w-4 h-4 text-navy-600" />
            </div>
            <div
              className={`mt-2 text-2xl font-bold tabular-nums ${
                p.netBalance < 0 ? 'text-red-700' : 'text-navy-800'
              }`}
            >
              {formatINR(p.netBalance)}
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 space-y-1 text-xs text-slate-600">
              <div className="flex items-center justify-between gap-2">
                <span>
                  In: <strong className="text-emerald-700 tabular-nums">{formatINR(p.income)}</strong>
                </span>
                <span>
                  Out: <strong className="text-red-700 tabular-nums">{formatINR(p.expenses)}</strong>
                </span>
              </div>
              {(p.hasCash || p.hasUpi) && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100/80">
                  {p.hasCash && (
                    <span>
                      Cash in Hand:{' '}
                      <strong
                        className={`tabular-nums ${
                          p.cashInHand < 0 ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {formatINR(p.cashInHand)}
                      </strong>
                    </span>
                  )}
                  {p.hasUpi && (
                    <span>
                      UPI:{' '}
                      <strong
                        className={`tabular-nums ${
                          p.upiBalance < 0 ? 'text-red-700' : 'text-navy-800'
                        }`}
                      >
                        {formatINR(p.upiBalance)}
                      </strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* App Wallet Weekly Payout Breakdown */}
      {appWallets.map((wallet) => (
        <div key={wallet.paymentMode} className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {wallet.paymentMode} — Payout Tracker
              </h2>
              <p className="text-xs text-slate-500">
                Edit individual trips in Transactions from Pending to Received once the payout arrives.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold uppercase text-amber-800">
                Pending Payout
              </div>
              <div className="text-lg font-bold text-amber-900 tabular-nums">
                {formatINR(wallet.pendingAmount || 0)}
              </div>
              <div className="text-[11px] text-amber-700">
                {wallet.pendingCount || 0} pending trip(s)
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold uppercase text-emerald-800">
                Money Received
              </div>
              <div className="text-lg font-bold text-emerald-800 tabular-nums">
                {formatINR(wallet.receivedAmount || 0)}
              </div>
              <div className="text-[11px] text-emerald-700">
                {wallet.receivedCount || 0} settled trip(s)
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">
                Total App Wallet Income
              </div>
              <div className="text-lg font-bold text-navy-800 tabular-nums">
                {formatINR(wallet.income || 0)}
              </div>
              <div className="text-[11px] text-slate-500">Pending + Received</div>
            </div>
          </div>
        </div>
      ))}

      {/* Detailed Table + Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Payment Mode Balances</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5 text-left">Mode of Payment</th>
                  <th className="px-4 py-2.5 text-left">Partner</th>
                  <th className="px-4 py-2.5 text-right">Income</th>
                  <th className="px-4 py-2.5 text-right">Pending</th>
                  <th className="px-4 py-2.5 text-right">Received</th>
                  <th className="px-4 py-2.5 text-right">Expenses</th>
                  <th className="px-4 py-2.5 text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-4">
                      <CourierInlineLoader label="Counting Cash & UPI balances..." compact />
                    </td>
                  </tr>
                ) : (
                  wallets.map((w) => (
                    <tr key={w.paymentMode}>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs ${getPaymentModeColorClass(
                            w.paymentMode
                          )}`}
                        >
                          {w.paymentMode}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{w.partner}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 tabular-nums">
                        {formatINR(w.income)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-amber-700 tabular-nums">
                        {formatINR(w.pendingAmount || 0)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 tabular-nums">
                        {formatINR(w.receivedAmount || 0)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-red-700 tabular-nums">
                        {formatINR(w.expenses)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                          w.netBalance < 0
                            ? 'text-red-700 bg-red-50/60'
                            : w.netBalance > 0
                              ? 'text-navy-800'
                              : 'text-slate-600'
                        }`}
                      >
                        {formatINR(w.netBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Wallet & Partner Comparison
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={wallets}
                margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `₹${v}`} />
                <YAxis type="category" dataKey="paymentMode" width={112} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip formatter={(val, name) => [formatINR(val), name]} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="income" name="Income" fill="#16A34A" radius={[0, 3, 3, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[0, 3, 3, 0]} />
                <Bar dataKey="netBalance" name="Net Balance" fill="#37608F" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
