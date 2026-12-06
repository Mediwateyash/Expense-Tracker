import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  RotateCcw,
  Pencil,
  Trash2,
  Upload,
  Download,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  ReceiptText,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  DATE_RANGE_OPTIONS,
  downloadBlob,
  formatDateDDMMYY,
  formatINR,
  formatTimeIST,
  getMoneyStatusColorClass,
  getPaymentModeColorClass,
  getWeekdayName,
} from '../utils/format';
import TransactionModal from '../components/TransactionModal';
import ConfirmDialog from '../components/ConfirmDialog';
import ExcelImportModal from '../components/ExcelImportModal';
import { CourierInlineLoader } from '../components/WakeupLoader';

const INITIAL_FILTERS = {
  search: '',
  range: 'all_time',
  startDate: '',
  endDate: '',
  type: '',
  appName: 'all',
  category: 'all',
  paymentMode: 'all',
  moneyStatus: 'all',
  partner: 'all',
  addedBy: 'all',
  minAmount: '',
  maxAmount: '',
  notes: '',
  sortBy: 'date',
  sortOrder: 'desc',
};

export default function TransactionsPage() {
  const { settings, users, dataVersion, bumpDataVersion } = useAuth();
  const toast = useToast();

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [minAmtInput, setMinAmtInput] = useState('');
  const [maxAmtInput, setMaxAmtInput] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
    filteredIncome: 0,
    filteredExpenses: 0,
    filteredNet: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Debounce text & numeric column inputs
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((prev) => {
        if (
          prev.search === searchInput &&
          prev.notes === notesInput &&
          prev.minAmount === minAmtInput &&
          prev.maxAmount === maxAmtInput
        ) {
          return prev;
        }
        return {
          ...prev,
          search: searchInput,
          notes: notesInput,
          minAmount: minAmtInput,
          maxAmount: maxAmtInput,
        };
      });
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, notesInput, minAmtInput, maxAmtInput]);

  const partners = useMemo(() => {
    const set = new Set();
    (settings?.paymentModes || []).forEach((pm) => {
      if (pm.partner) set.add(pm.partner);
    });
    return Array.from(set);
  }, [settings]);

  const buildQueryParams = useCallback(
    (includePagination = true) => {
      const params = {
        range: filters.range,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
      };
      if (includePagination) {
        params.page = page;
        params.limit = limit;
      }
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.notes.trim()) params.notes = filters.notes.trim();
      if (filters.minAmount !== '') params.minAmount = filters.minAmount;
      if (filters.maxAmount !== '') params.maxAmount = filters.maxAmount;
      if (filters.range === 'custom') {
        if (filters.startDate) params.startDate = filters.startDate;
        if (filters.endDate) params.endDate = filters.endDate;
      }
      if (filters.type) params.type = filters.type;
      if (filters.appName && filters.appName !== 'all') params.appName = filters.appName;
      if (filters.category && filters.category !== 'all') params.category = filters.category;
      if (filters.paymentMode && filters.paymentMode !== 'all') {
        params.paymentMode = filters.paymentMode;
      }
      if (filters.moneyStatus && filters.moneyStatus !== 'all') {
        params.moneyStatus = filters.moneyStatus;
      }
      if (filters.partner && filters.partner !== 'all') params.partner = filters.partner;
      if (filters.addedBy && filters.addedBy !== 'all') params.addedBy = filters.addedBy;
      return params;
    },
    [filters, page, limit]
  );

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/transactions', { params: buildQueryParams(true) });
      setRows(res.data.data || []);
      setMeta(res.data.meta || {});
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load transactions.'));
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions, dataVersion]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const resetFilters = () => {
    setSearchInput('');
    setNotesInput('');
    setMinAmtInput('');
    setMaxAmtInput('');
    setFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const handleSortChange = (combined) => {
    const [sortBy, sortOrder] = combined.split(':');
    setFilters((prev) => ({ ...prev, sortBy, sortOrder }));
    setPage(1);
  };

  const toggleColumnSort = (col) => {
    setFilters((prev) => {
      const nextOrder =
        prev.sortBy === col ? (prev.sortOrder === 'desc' ? 'asc' : 'desc') : 'desc';
      return { ...prev, sortBy: col, sortOrder: nextOrder };
    });
    setPage(1);
  };

  const renderSortIcon = (col) => {
    if (filters.sortBy !== col) return <ArrowUpDown className="w-3 h-3 text-slate-400" />;
    return filters.sortOrder === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-navy-800" />
    ) : (
      <ArrowDown className="w-3 h-3 text-navy-800" />
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/transactions/${deleteTarget._id}`);
      toast.success('Transaction deleted');
      setDeleteTarget(null);
      bumpDataVersion();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete transaction.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (scope) => {
    setExporting(true);
    try {
      const params =
        scope === 'all' ? { scope: 'all' } : { ...buildQueryParams(false), scope: 'filtered' };
      const res = await api.get('/excel/export', { params, responseType: 'blob' });
      downloadBlob(res.data, `transactions-${scope}.xlsx`);
      toast.success(`Exported ${scope === 'all' ? 'all' : 'filtered'} transactions`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Export failed.'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Transactions</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Single Transaction Log powering all balances and reports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('filtered')}
            disabled={exporting}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Filtered
          </button>
          <button
            type="button"
            onClick={() => handleExport('all')}
            disabled={exporting}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export All
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setTxModalOpen(true);
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-navy-900"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Transaction
          </button>
        </div>
      </div>

      {/* Top Search, Partner Filter, Sort & Reset Bar */}
      <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search all columns (remarks, category, app, mode, status, amount)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-slate-300 pl-9 pr-3 text-sm text-slate-900 focus:border-navy-600 focus:outline-none"
            />
          </div>

          <select
            value={filters.partner}
            onChange={(e) => updateFilter('partner', e.target.value)}
            aria-label="Filter by partner"
            className="hidden sm:block min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">Partner: All</option>
            {partners.map((p) => (
              <option key={p} value={p}>
                Partner: {p}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className="md:hidden min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters
          </button>

          <select
            value={`${filters.sortBy}:${filters.sortOrder}`}
            onChange={(e) => handleSortChange(e.target.value)}
            aria-label="Sort transactions"
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-800 focus:border-navy-600 focus:outline-none"
          >
            <option value="date:desc">Sort: Date (Newest)</option>
            <option value="date:asc">Sort: Date (Oldest)</option>
            <option value="amount:desc">Sort: Amount (High → Low)</option>
            <option value="amount:asc">Sort: Amount (Low → High)</option>
            <option value="appName:asc">Sort: App Name (A → Z)</option>
            <option value="appName:desc">Sort: App Name (Z → A)</option>
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All
          </button>
        </div>

        {/* Mobile Filter Drawer */}
        <div
          className={`${
            showMobileFilters ? 'grid' : 'hidden'
          } md:hidden grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100`}
        >
          <select
            value={filters.range}
            onChange={(e) => updateFilter('range', e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            {DATE_RANGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                Date: {o.label}
              </option>
            ))}
          </select>

          <select
            value={filters.type}
            onChange={(e) => updateFilter('type', e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="">Type: All</option>
            <option value="Income">Income</option>
            <option value="Expense">Expense</option>
          </select>

          <select
            value={filters.appName}
            onChange={(e) => updateFilter('appName', e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">App: All</option>
            {(settings?.deliveryApps || []).map((a) => (
              <option key={a.name} value={a.name}>
                {a.name}
              </option>
            ))}
            <option value="NONE">General / No App</option>
          </select>

          <select
            value={filters.category}
            onChange={(e) => updateFilter('category', e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">Category: All</option>
            {(settings?.expenseCategories || []).map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
            <option value="NONE">Uncategorized</option>
          </select>

          <select
            value={filters.paymentMode}
            onChange={(e) => updateFilter('paymentMode', e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">Mode: All</option>
            {(settings?.paymentModes || []).map((m) => (
              <option key={m.name} value={m.name}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            value={filters.moneyStatus}
            onChange={(e) => updateFilter('moneyStatus', e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">Money Status: All</option>
            {(settings?.moneyStatuses || []).map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
            <option value="NONE">Unassigned</option>
          </select>

          <select
            value={filters.partner}
            onChange={(e) => updateFilter('partner', e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">Partner: All</option>
            {partners.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={filters.addedBy}
            onChange={(e) => updateFilter('addedBy', e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">Added By: All</option>
            {users.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <input
              type="number"
              placeholder="Min ₹"
              value={minAmtInput}
              onChange={(e) => setMinAmtInput(e.target.value)}
              className="w-1/2 min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs"
            />
            <input
              type="number"
              placeholder="Max ₹"
              value={maxAmtInput}
              onChange={(e) => setMaxAmtInput(e.target.value)}
              className="w-1/2 min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs"
            />
          </div>

          <input
            type="text"
            placeholder="Filter remarks..."
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs"
          />
        </div>

        {filters.range === 'custom' && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              From:
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => updateFilter('startDate', e.target.value)}
                className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              To:
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => updateFilter('endDate', e.target.value)}
                className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </label>
          </div>
        )}
      </div>

      {/* Filtered Totals Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg bg-white border border-slate-200 px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 uppercase">Filtered Records</div>
          <div className="text-base font-bold text-slate-900 tabular-nums">{meta.total ?? 0}</div>
        </div>
        <div className="rounded-lg bg-white border border-slate-200 px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 uppercase">Filtered Income</div>
          <div className="text-base font-bold text-emerald-700 tabular-nums">
            {formatINR(meta.filteredIncome)}
          </div>
        </div>
        <div className="rounded-lg bg-white border border-slate-200 px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 uppercase">Filtered Expenses</div>
          <div className="text-base font-bold text-red-700 tabular-nums">
            {formatINR(meta.filteredExpenses)}
          </div>
        </div>
        <div className="rounded-lg bg-white border border-slate-200 px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500 uppercase">Filtered Net</div>
          <div
            className={`text-base font-bold tabular-nums ${
              (meta.filteredNet || 0) < 0 ? 'text-red-700' : 'text-navy-800'
            }`}
          >
            {formatINR(meta.filteredNet)}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Desktop Data Table with Per-Column Filters */}
      <div className="hidden md:block rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              {/* Column Titles */}
              <tr className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <th className="px-3 py-2.5 text-left whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleColumnSort('date')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Date & Time
                    {renderSortIcon('date')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Type</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleColumnSort('appName')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    App Name
                    {renderSortIcon('appName')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Category</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Mode of Payment</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Money Status</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleColumnSort('amount')}
                    className="inline-flex items-center justify-end gap-1 hover:text-slate-900 ml-auto"
                  >
                    Amount
                    {renderSortIcon('amount')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Remarks</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">Added By</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Actions</th>
              </tr>

              {/* Per-Column Filter Row */}
              <tr className="bg-slate-100/70 border-t border-slate-200">
                <th className="px-2 py-2 font-normal">
                  <select
                    value={filters.range}
                    onChange={(e) => updateFilter('range', e.target.value)}
                    aria-label="Filter Date column"
                    className="w-full min-w-[98px] h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-navy-600 focus:outline-none"
                  >
                    {DATE_RANGE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </th>
                <th className="px-2 py-2 font-normal">
                  <select
                    value={filters.type}
                    onChange={(e) => updateFilter('type', e.target.value)}
                    aria-label="Filter Type column"
                    className="w-full min-w-[80px] h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-navy-600 focus:outline-none"
                  >
                    <option value="">All</option>
                    <option value="Income">Income</option>
                    <option value="Expense">Expense</option>
                  </select>
                </th>
                <th className="px-2 py-2 font-normal">
                  <select
                    value={filters.appName}
                    onChange={(e) => updateFilter('appName', e.target.value)}
                    aria-label="Filter App Name column"
                    className="w-full min-w-[92px] h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-navy-600 focus:outline-none"
                  >
                    <option value="all">All</option>
                    {(settings?.deliveryApps || []).map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                    <option value="NONE">No App</option>
                  </select>
                </th>
                <th className="px-2 py-2 font-normal">
                  <select
                    value={filters.category}
                    onChange={(e) => updateFilter('category', e.target.value)}
                    aria-label="Filter Category column"
                    className="w-full min-w-[92px] h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-navy-600 focus:outline-none"
                  >
                    <option value="all">All</option>
                    {(settings?.expenseCategories || []).map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                    <option value="NONE">None</option>
                  </select>
                </th>
                <th className="px-2 py-2 font-normal">
                  <select
                    value={filters.paymentMode}
                    onChange={(e) => updateFilter('paymentMode', e.target.value)}
                    aria-label="Filter Mode of Payment column"
                    className="w-full min-w-[115px] h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-navy-600 focus:outline-none"
                  >
                    <option value="all">All</option>
                    {(settings?.paymentModes || []).map((m) => (
                      <option key={m.name} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </th>
                <th className="px-2 py-2 font-normal">
                  <select
                    value={filters.moneyStatus}
                    onChange={(e) => updateFilter('moneyStatus', e.target.value)}
                    aria-label="Filter Money Status column"
                    className="w-full min-w-[90px] h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-navy-600 focus:outline-none"
                  >
                    <option value="all">All</option>
                    {(settings?.moneyStatuses || []).map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                    <option value="NONE">None</option>
                  </select>
                </th>
                <th className="px-2 py-2 font-normal">
                  <div className="flex items-center gap-1 min-w-[110px]">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Min"
                      value={minAmtInput}
                      onChange={(e) => setMinAmtInput(e.target.value)}
                      aria-label="Minimum amount"
                      className="w-1/2 h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 tabular-nums focus:border-navy-600 focus:outline-none"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Max"
                      value={maxAmtInput}
                      onChange={(e) => setMaxAmtInput(e.target.value)}
                      aria-label="Maximum amount"
                      className="w-1/2 h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 tabular-nums focus:border-navy-600 focus:outline-none"
                    />
                  </div>
                </th>
                <th className="px-2 py-2 font-normal">
                  <input
                    type="text"
                    placeholder="Filter remarks..."
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    aria-label="Filter Remarks column"
                    className="w-full min-w-[100px] h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-navy-600 focus:outline-none"
                  />
                </th>
                <th className="px-2 py-2 font-normal">
                  <select
                    value={filters.addedBy}
                    onChange={(e) => updateFilter('addedBy', e.target.value)}
                    aria-label="Filter Added By column"
                    className="w-full min-w-[82px] h-8 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-navy-600 focus:outline-none"
                  >
                    <option value="all">All</option>
                    {users.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </th>
                <th className="px-2 py-2 text-right font-normal">
                  <button
                    type="button"
                    onClick={resetFilters}
                    title="Reset all column filters"
                    className="h-8 inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-4">
                    <CourierInlineLoader label="Delivering your transactions..." />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-slate-500">
                      <ReceiptText className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-medium text-slate-700">
                        No transactions match your filters
                      </p>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Reset All Filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((tx) => {
                  const isIncome = tx.type === 'Income';
                  const editedByOther =
                    tx.updatedBy?.name &&
                    tx.createdBy?.name &&
                    tx.updatedBy.name !== tx.createdBy.name;
                  return (
                    <tr
                      key={tx._id}
                      className={
                        isIncome
                          ? 'hover:bg-slate-50/80'
                          : 'bg-red-50/70 hover:bg-red-100/70'
                      }
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-medium text-slate-900 tabular-nums">
                          {formatDateDDMMYY(tx.date)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {getWeekdayName(tx.date, true)}
                          {tx.hasTime !== false ? ` • ${formatTimeIST(tx.date)}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            isIncome
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {tx.type}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-800 whitespace-nowrap">
                        {tx.appName || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {tx.category || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs ${getPaymentModeColorClass(
                            tx.paymentMode
                          )}`}
                        >
                          {tx.paymentMode}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {tx.moneyStatus ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs ${getMoneyStatusColorClass(
                              tx.moneyStatus,
                              settings?.moneyStatuses || []
                            )}`}
                          >
                            {tx.moneyStatus}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums ${
                          isIncome ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {formatINR(tx.amount)}
                      </td>
                      <td
                        className="px-3 py-2.5 text-slate-600 max-w-[180px] truncate"
                        title={tx.notes}
                      >
                        {tx.notes || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-600">
                        <div>{tx.createdBy?.name || '—'}</div>
                        {editedByOther && (
                          <div className="text-[10px] text-slate-400">
                            Edited: {tx.updatedBy.name}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setTxModalOpen(true);
                            }}
                            title="Edit transaction"
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-navy-800"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tx)}
                            title="Delete transaction"
                            className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards Layout */}
      <div className="md:hidden space-y-2.5">
        {loading ? (
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <CourierInlineLoader label="Delivering your transactions..." />
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl bg-white border border-slate-200 p-8 text-center space-y-2">
            <ReceiptText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">No transactions match your filters</p>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          rows.map((tx) => {
            const isIncome = tx.type === 'Income';
            return (
              <div
                key={tx._id}
                className={`rounded-xl border p-3.5 shadow-xs space-y-2 ${
                  isIncome
                    ? 'bg-white border-slate-200'
                    : 'bg-red-50/70 border-red-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          isIncome
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {tx.type}
                      </span>
                      {tx.moneyStatus && (
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] ${getMoneyStatusColorClass(
                            tx.moneyStatus,
                            settings?.moneyStatuses || []
                          )}`}
                        >
                          {tx.moneyStatus}
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-900">
                        {tx.appName || tx.category || 'General'}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>
                        {formatDateDDMMYY(tx.date)} ({getWeekdayName(tx.date, true)})
                        {tx.hasTime !== false ? ` • ${formatTimeIST(tx.date)}` : ''}
                      </span>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[11px] ${getPaymentModeColorClass(
                          tx.paymentMode
                        )}`}
                      >
                        {tx.paymentMode}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`text-base font-bold tabular-nums ${
                      isIncome ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatINR(tx.amount)}
                  </div>
                </div>

                {(tx.category || tx.notes) && (
                  <div className="text-xs text-slate-600 bg-slate-50 rounded-md px-2.5 py-1.5">
                    {tx.category && <span className="font-medium">{tx.category}</span>}
                    {tx.category && tx.notes && ' — '}
                    {tx.notes}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs text-slate-500">
                  <span>Added by {tx.createdBy?.name || '—'}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTx(tx);
                        setTxModalOpen(true);
                      }}
                      className="min-h-[34px] px-2.5 rounded-md border border-slate-200 text-slate-700 inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(tx)}
                      className="min-h-[34px] px-2.5 rounded-md border border-red-200 text-red-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 px-4 py-3 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <span>
            Page <strong>{meta.page || 1}</strong> of <strong>{meta.totalPages || 1}</strong>
          </span>
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            <option value={10}>10 / page</option>
            <option value={20}>20 / page</option>
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            Prev
          </button>
          <button
            type="button"
            disabled={page >= (meta.totalPages || 1)}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <TransactionModal
        open={txModalOpen}
        transaction={editingTx}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Transaction"
        message={
          deleteTarget
            ? `Are you sure you want to delete this ${deleteTarget.type} of ${formatINR(
                deleteTarget.amount
              )} on ${formatDateDDMMYY(deleteTarget.date)}? Dashboard totals and wallet balances will update immediately.`
            : ''
        }
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ExcelImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}
