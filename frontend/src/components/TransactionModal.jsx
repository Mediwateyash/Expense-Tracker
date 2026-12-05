import { useEffect, useMemo, useState } from 'react';
import { X, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getCurrentISTDatetimeLocal, toISTDatetimeLocal } from '../utils/format';

export default function TransactionModal({
  open,
  transaction = null,
  onClose,
  onSaved,
}) {
  const { settings, bumpDataVersion } = useAuth();
  const toast = useToast();
  const isEdit = Boolean(transaction?._id);

  const activeApps = useMemo(
    () => (settings?.deliveryApps || []).filter((a) => a.isActive).map((a) => a.name),
    [settings]
  );
  const activeModes = useMemo(
    () => (settings?.paymentModes || []).filter((m) => m.isActive).map((m) => m.name),
    [settings]
  );
  const activeCategories = useMemo(
    () => (settings?.expenseCategories || []).filter((c) => c.isActive).map((c) => c.name),
    [settings]
  );
  const activeStatuses = useMemo(
    () => (settings?.moneyStatuses || []).filter((s) => s.isActive).map((s) => s.name),
    [settings]
  );

  const [date, setDate] = useState(getCurrentISTDatetimeLocal());
  const [type, setType] = useState('Income');
  const [appName, setAppName] = useState('Porter');
  const [categorySelection, setCategorySelection] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash Yash');
  const [moneyStatus, setMoneyStatus] = useState('Cash');
  const [statusTouched, setStatusTouched] = useState(false);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSubmitting(false);

    if (transaction) {
      setDate(toISTDatetimeLocal(transaction.date));
      setType(transaction.type || 'Income');
      setAppName(transaction.appName || '');
      const existingCat = transaction.category || '';
      if (!existingCat) {
        setCategorySelection('');
        setCustomCategory('');
      } else if (activeCategories.includes(existingCat)) {
        setCategorySelection(existingCat);
        setCustomCategory('');
      } else {
        setCategorySelection('__custom__');
        setCustomCategory(existingCat);
      }
      setPaymentMode(transaction.paymentMode || activeModes[0] || 'Cash Yash');
      setMoneyStatus(transaction.moneyStatus || '');
      setStatusTouched(true);
      setAmount(String(transaction.amount ?? ''));
      setNotes(transaction.notes || '');
    } else {
      const defaultMode = activeModes[0] || 'Cash Yash';
      setDate(getCurrentISTDatetimeLocal());
      setType('Income');
      setAppName(activeApps[0] || 'Porter');
      setCategorySelection('');
      setCustomCategory('');
      setPaymentMode(defaultMode);
      setMoneyStatus(inferDefaultMoneyStatus('Income', defaultMode));
      setStatusTouched(false);
      setAmount('');
      setNotes('');
    }
  }, [open, transaction, activeApps, activeModes, activeCategories]);

  function inferDefaultMoneyStatus(txType, mode) {
    if (txType === 'Expense') return 'Spend';
    const lower = String(mode || '').toLowerCase();
    if (lower.includes('porter') && lower.includes('wallet')) return 'Porter Ledger';
    if (lower.includes('shadowfax') || lower.includes('wallet')) return 'Pending';
    if (lower.includes('cash')) return 'Cash';
    if (lower.includes('upi')) return 'Bank';
    return '';
  }

  if (!open) return null;

  const appOptions = [...activeApps];
  if (appName && !appOptions.includes(appName)) {
    appOptions.push(appName);
  }

  const modeOptions = [...activeModes];
  if (paymentMode && !modeOptions.includes(paymentMode)) {
    modeOptions.push(paymentMode);
  }

  const statusOptions = [...activeStatuses];
  if (moneyStatus && !statusOptions.includes(moneyStatus)) {
    statusOptions.push(moneyStatus);
  }

  const handleTypeChange = (nextType) => {
    setType(nextType);
    if (nextType === 'Income' && !appName) {
      setAppName(activeApps[0] || 'Porter');
    }
    if (!isEdit && !statusTouched) {
      setMoneyStatus(inferDefaultMoneyStatus(nextType, paymentMode));
    }
  };

  const handlePaymentModeChange = (nextMode) => {
    setPaymentMode(nextMode);
    if (!isEdit && !statusTouched) {
      setMoneyStatus(inferDefaultMoneyStatus(type, nextMode));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (!date) {
      setError('Date & Time is required.');
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid amount greater than zero.');
      return;
    }
    if (!paymentMode) {
      setError('Mode of Payment is required.');
      return;
    }
    if (type === 'Income' && !appName) {
      setError('Please select a Delivery App for Income transactions.');
      return;
    }

    const finalCategory =
      categorySelection === '__custom__' ? customCategory.trim() : categorySelection.trim();

    if (categorySelection === '__custom__' && !finalCategory) {
      setError('Please enter the custom category name or choose None.');
      return;
    }

    const payload = {
      date,
      hasTime: true,
      type,
      appName: appName.trim(),
      category: finalCategory,
      paymentMode: paymentMode.trim(),
      moneyStatus: moneyStatus.trim(),
      amount: Math.round(numericAmount * 100) / 100,
      notes: notes.trim(),
    };

    try {
      setSubmitting(true);
      if (isEdit) {
        await api.put(`/transactions/${transaction._id}`, payload);
        toast.success('Transaction updated');
      } else {
        await api.post('/transactions', payload);
        toast.success('Transaction added');
      }
      bumpDataVersion();
      onSaved?.();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save transaction.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-white border border-slate-200 shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900">
            {isEdit ? 'Edit Transaction' : 'Add Transaction'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Type Toggle */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
              Transaction Type *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleTypeChange('Income')}
                className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors ${
                  type === 'Income'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ArrowDownLeft className="h-4 w-4" />
                Income
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('Expense')}
                className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors ${
                  type === 'Expense'
                    ? 'border-red-600 bg-red-50 text-red-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ArrowUpRight className="h-4 w-4" />
                Expense
              </button>
            </div>
          </div>

          {/* Amount + Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-base font-semibold text-slate-900 tabular-nums focus:border-navy-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Date & Time (IST) *
              </label>
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-navy-600 focus:outline-none"
              />
            </div>
          </div>

          {/* App Name + Payment Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                App Name {type === 'Income' ? '*' : '(Optional)'}
              </label>
              <select
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-600 focus:outline-none"
              >
                {type === 'Expense' && <option value="">None / General Expense</option>}
                {appOptions.map((app) => (
                  <option key={app} value={app}>
                    {app}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mode of Payment *
              </label>
              <select
                value={paymentMode}
                onChange={(e) => handlePaymentModeChange(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-600 focus:outline-none"
              >
                {modeOptions.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Category + Money Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Category (Optional)
              </label>
              <select
                value={categorySelection}
                onChange={(e) => setCategorySelection(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-600 focus:outline-none"
              >
                <option value="">None</option>
                {activeCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__custom__">+ Custom Category...</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Money Status
              </label>
              <select
                value={moneyStatus}
                onChange={(e) => {
                  setMoneyStatus(e.target.value);
                  setStatusTouched(true);
                }}
                className={`w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-navy-600 focus:outline-none ${
                  moneyStatus.toLowerCase() === 'spend'
                    ? 'text-red-700 font-semibold border-red-300 bg-red-50/40'
                    : 'text-slate-900'
                }`}
              >
                <option value="">None</option>
                {statusOptions.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(paymentMode.toLowerCase().includes('shadowfax') ||
            paymentMode.toLowerCase().includes('porter wallet')) &&
            type === 'Income' && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                App Wallet earnings can be tracked as <strong>Pending</strong> or{' '}
                <strong>Porter Ledger</strong> until payout, then edited to <strong>Received</strong> once settled.
              </div>
            )}

          {categorySelection === '__custom__' && (
            <input
              type="text"
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="Enter custom category (e.g. Toll, Parking)"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-navy-600 focus:outline-none"
            />
          )}

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Remark / Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add trip details, fuel receipt note, etc."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-navy-600 focus:outline-none resize-none"
            />
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-lg bg-navy-800 px-5 py-2 text-sm font-medium text-white hover:bg-navy-900 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : isEdit ? 'Update Transaction' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
