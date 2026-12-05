import { useState } from 'react';
import {
  X,
  Upload,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/format';

export default function ExcelImportModal({ open, onClose, onImported }) {
  const { bumpDataVersion } = useAuth();
  const toast = useToast();

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [rows, setRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [selectedSheet, setSelectedSheet] = useState('');
  const [headerRowIndex, setHeaderRowIndex] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState('');

  if (!open) return null;

  const resetState = () => {
    setFile(null);
    setPreview(null);
    setRows([]);
    setMapping({});
    setSelectedSheet('');
    setHeaderRowIndex('');
    setImportResult(null);
    setError('');
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const runPreview = async (targetFile, overrideOpts = {}) => {
    if (!targetFile) return;
    setError('');
    setImportResult(null);
    setLoadingPreview(true);
    try {
      const formData = new FormData();
      formData.append('file', targetFile);
      if (overrideOpts.sheetName) formData.append('sheetName', overrideOpts.sheetName);
      if (overrideOpts.headerRowIndex !== undefined && overrideOpts.headerRowIndex !== '') {
        formData.append('headerRowIndex', String(overrideOpts.headerRowIndex));
      }
      if (overrideOpts.columnMapping) {
        formData.append('columnMapping', JSON.stringify(overrideOpts.columnMapping));
      }

      const res = await api.post('/excel/preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const data = res.data.data;
      setPreview(data);
      setMapping(data.mapping);
      setSelectedSheet(data.selectedSheet);
      setHeaderRowIndex(String(data.headerRowIndex ?? 0));

      setRows(
        data.rows.map((r) => ({
          ...r,
          include: r.status === 'valid',
          resolvedDateIso: r.normalized.dateIso || '',
          resolvedHasTime: r.normalized.hasTime || false,
          manualDateInput: '',
          resolvedCategory: r.normalized.category || '',
          resolvedNotes: r.normalized.notes || '',
          resolvedType: r.normalized.type || 'Expense',
          resolvedAppName: r.normalized.appName || '',
          resolvedPaymentMode: r.normalized.paymentMode || '',
          resolvedMoneyStatus: r.normalized.moneyStatus || '',
          resolvedAmount: r.normalized.amount || '',
          ambiguityChoice: '', // 'dmy' | 'mdy'
          allowDuplicate: false,
        }))
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to parse Excel file.'));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    runPreview(selected);
  };

  const resolveAmbiguousRow = (rowIdx, formatChoice) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== rowIdx || r.dateInfo.status !== 'ambiguous') return r;
        const chosen = formatChoice === 'dmy' ? r.dateInfo.dmyOption : r.dateInfo.mdyOption;
        return {
          ...r,
          ambiguityChoice: formatChoice,
          resolvedDateIso: chosen.iso,
          resolvedHasTime: Boolean(r.dateInfo.hasTime),
          include: true,
        };
      })
    );
  };

  const applyAllAmbiguous = (formatChoice) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.dateInfo.status !== 'ambiguous') return r;
        const chosen = formatChoice === 'dmy' ? r.dateInfo.dmyOption : r.dateInfo.mdyOption;
        return {
          ...r,
          ambiguityChoice: formatChoice,
          resolvedDateIso: chosen.iso,
          resolvedHasTime: Boolean(r.dateInfo.hasTime),
          include: true,
        };
      })
    );
  };

  const updateRowField = (rowIdx, patch) => {
    setRows((prev) => prev.map((r, i) => (i === rowIdx ? { ...r, ...patch } : r)));
  };

  const isRowReady = (r) => {
    const hasDate = Boolean(r.resolvedDateIso || r.manualDateInput);
    const hasAmt = Number(r.resolvedAmount) > 0;
    const hasType = ['Income', 'Expense'].includes(r.resolvedType);
    const hasMode = Boolean(String(r.resolvedPaymentMode || '').trim());
    return hasDate && hasAmt && hasType && hasMode;
  };

  const selectedCount = rows.filter((r) => r.include && isRowReady(r)).length;
  const unresolvedAmbiguous = rows.filter(
    (r) => r.dateInfo.status === 'ambiguous' && !r.ambiguityChoice
  ).length;

  const handleConfirmImport = async () => {
    const rowsToSubmit = rows
      .filter((r) => r.include && isRowReady(r))
      .map((r) => ({
        rowNumber: r.rowNumber,
        dateIso: r.resolvedDateIso || undefined,
        date: r.manualDateInput || undefined,
        hasTime: r.resolvedHasTime,
        type: r.resolvedType,
        appName: r.resolvedAppName,
        category: r.resolvedCategory,
        paymentMode: r.resolvedPaymentMode,
        moneyStatus: r.resolvedMoneyStatus,
        amount: r.resolvedAmount,
        notes: r.resolvedNotes,
        allowDuplicate: r.allowDuplicate,
      }));

    if (rowsToSubmit.length === 0) {
      setError('Select at least one valid row to import.');
      return;
    }

    setError('');
    setImporting(true);
    try {
      const res = await api.post('/excel/import', {
        rows: rowsToSubmit,
        skipDuplicates,
      });
      const result = res.data.data;
      setImportResult(result);
      toast.success(`Imported ${result.importedCount} record(s)`);
      bumpDataVersion();
      onImported?.();
    } catch (err) {
      setError(getErrorMessage(err, 'Import failed.'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4">
      <div className="flex flex-col w-full max-w-5xl max-h-[92vh] rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-white">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-navy-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Import Excel (.xlsx)</h2>
              <p className="text-xs text-slate-500">
                Preview, confirm ambiguous dates, fix invalid rows, and skip duplicates before saving.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {importResult && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-1">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Import Completed
              </div>
              <p>
                Imported: <strong>{importResult.importedCount}</strong> | Skipped Duplicates:{' '}
                <strong>{importResult.skippedDuplicatesCount}</strong> | Failed:{' '}
                <strong>{importResult.failedCount}</strong>
              </p>
            </div>
          )}

          {/* File Upload Box */}
          <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-4 text-center">
            <label className="cursor-pointer inline-flex flex-col items-center gap-2">
              <Upload className="h-6 w-6 text-navy-600" />
              <span className="text-sm font-medium text-slate-800">
                {file ? `Selected: ${file.name}` : 'Choose an .xlsx workbook to preview'}
              </span>
              <span className="text-xs text-slate-500">
                Supports existing Earning Tracker sheets and exported transaction logs
              </span>
              <input
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleFileChange}
                className="hidden"
              />
              <span className="mt-1 inline-flex items-center rounded-lg bg-white border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                {file ? 'Change File' : 'Browse .xlsx File'}
              </span>
            </label>
          </div>

          {loadingPreview && (
            <div className="text-center py-8 text-sm text-slate-500">
              Analyzing spreadsheet rows, dates, and duplicates...
            </div>
          )}

          {preview && !loadingPreview && (
            <>
              {/* Sheet & Column Mapping */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="flex items-center gap-1.5 text-slate-700 font-medium">
                      Sheet:
                      <select
                        value={selectedSheet}
                        onChange={(e) => {
                          setSelectedSheet(e.target.value);
                          runPreview(file, { sheetName: e.target.value });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        {preview.sheetNames.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="text-slate-500">
                      Detected Header Row: <strong>Row {preview.headerRowNumber}</strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs font-medium">
                    <span className="px-2 py-1 rounded bg-slate-200 text-slate-800">
                      Total: {preview.summary.totalRows}
                    </span>
                    <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800">
                      Valid: {preview.summary.validCount}
                    </span>
                    <span className="px-2 py-1 rounded bg-amber-100 text-amber-800">
                      Ambiguous Dates: {preview.summary.ambiguousCount}
                    </span>
                    <span className="px-2 py-1 rounded bg-blue-100 text-blue-800">
                      Duplicates: {preview.summary.duplicateCount}
                    </span>
                    <span className="px-2 py-1 rounded bg-red-100 text-red-800">
                      Invalid / Needs Fix: {preview.summary.invalidCount}
                    </span>
                  </div>
                </div>

                {/* Column Mapper */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-2 border-t border-slate-200">
                  {[
                    ['date', 'Date'],
                    ['type', 'Type'],
                    ['appName', 'App Name'],
                    ['category', 'Category'],
                    ['paymentMode', 'Payment Mode'],
                    ['moneyStatus', 'Money Status'],
                    ['amount', 'Amount'],
                    ['notes', 'Notes'],
                  ].map(([field, label]) => (
                    <label key={field} className="text-[11px] text-slate-600">
                      {label}
                      <select
                        value={mapping[field] ?? ''}
                        onChange={(e) => {
                          const nextVal = e.target.value === '' ? null : Number(e.target.value);
                          const nextMap = { ...mapping, [field]: nextVal };
                          setMapping(nextMap);
                          runPreview(file, {
                            sheetName: selectedSheet,
                            headerRowIndex,
                            columnMapping: nextMap,
                          });
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-800"
                      >
                        <option value="">-- Unmapped --</option>
                        {preview.headers.map((h, idx) => (
                          <option key={idx} value={idx}>
                            {h || `Col ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              {/* Ambiguous Dates Helper Banner */}
              {preview.summary.ambiguousCount > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2 text-xs text-amber-900">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>{unresolvedAmbiguous} ambiguous date(s)</strong> (like <code>05/12/26</code>) need confirmation.
                      Choose DD/MM/YY or MM/DD/YY per row or apply to all:
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applyAllAmbiguous('dmy')}
                      className="rounded-md bg-amber-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
                    >
                      Confirm All as DD/MM/YY
                    </button>
                    <button
                      type="button"
                      onClick={() => applyAllAmbiguous('mdy')}
                      className="rounded-md border border-amber-400 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
                    >
                      Confirm All as MM/DD/YY
                    </button>
                  </div>
                </div>
              )}

              {/* Duplicate Handling Toggle */}
              <div className="flex items-center justify-between text-xs text-slate-600">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Automatically skip flagged duplicate rows (unless individually allowed)
                </label>
                <span>
                  Selected to import: <strong>{selectedCount}</strong> row(s)
                </span>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-100 text-slate-600 font-semibold">
                    <tr>
                      <th className="px-2.5 py-2 text-left">Use</th>
                      <th className="px-2.5 py-2 text-left">Row</th>
                      <th className="px-2.5 py-2 text-left">Status</th>
                      <th className="px-2.5 py-2 text-left min-w-[200px]">Date (DD/MM/YY)</th>
                      <th className="px-2.5 py-2 text-left">Type</th>
                      <th className="px-2.5 py-2 text-left">App</th>
                      <th className="px-2.5 py-2 text-left">Category</th>
                      <th className="px-2.5 py-2 text-left">Payment Mode</th>
                      <th className="px-2.5 py-2 text-left">Money Status</th>
                      <th className="px-2.5 py-2 text-right">Amount</th>
                      <th className="px-2.5 py-2 text-left">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {rows.map((r, idx) => {
                      const ready = isRowReady(r);
                      return (
                        <tr
                          key={r.rowNumber}
                          className={
                            r.status === 'invalid' && !ready
                              ? 'bg-red-50/40'
                              : r.status === 'ambiguous' && !r.ambiguityChoice
                                ? 'bg-amber-50/40'
                                : ''
                          }
                        >
                          <td className="px-2.5 py-2">
                            <input
                              type="checkbox"
                              checked={r.include}
                              disabled={!ready}
                              onChange={(e) =>
                                updateRowField(idx, {
                                  include: e.target.checked,
                                  allowDuplicate: r.isDuplicate ? e.target.checked : false,
                                })
                              }
                            />
                          </td>
                          <td className="px-2.5 py-2 text-slate-500">#{r.rowNumber}</td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            {r.status === 'valid' && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">
                                Ready
                              </span>
                            )}
                            {r.status === 'ambiguous' && (
                              <span
                                className={`px-1.5 py-0.5 rounded font-medium ${
                                  r.ambiguityChoice
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {r.ambiguityChoice ? 'Confirmed' : 'Ambiguous Date'}
                              </span>
                            )}
                            {r.status === 'duplicate' && (
                              <span
                                title={r.duplicateReason}
                                className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-medium"
                              >
                                Duplicate
                              </span>
                            )}
                            {r.status === 'invalid' && (
                              <span
                                title={r.errors.join('; ')}
                                className={`px-1.5 py-0.5 rounded font-medium ${
                                  ready ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {ready ? 'Fixed' : 'Invalid'}
                              </span>
                            )}
                          </td>

                          <td className="px-2.5 py-2">
                            {r.dateInfo.status === 'valid' && (
                              <span className="font-medium text-slate-800">{r.normalized.formattedDate}</span>
                            )}
                            {r.dateInfo.status === 'ambiguous' && (
                              <div className="space-y-1">
                                <div className="text-[11px] text-amber-800 font-medium">
                                  Raw: {r.dateInfo.raw}
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  <button
                                    type="button"
                                    onClick={() => resolveAmbiguousRow(idx, 'dmy')}
                                    className={`px-1.5 py-0.5 rounded border text-[11px] ${
                                      r.ambiguityChoice === 'dmy'
                                        ? 'bg-navy-800 text-white border-navy-800'
                                        : 'bg-white text-slate-700 border-slate-300'
                                    }`}
                                  >
                                    {r.dateInfo.dmyOption.human} (DD/MM)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => resolveAmbiguousRow(idx, 'mdy')}
                                    className={`px-1.5 py-0.5 rounded border text-[11px] ${
                                      r.ambiguityChoice === 'mdy'
                                        ? 'bg-navy-800 text-white border-navy-800'
                                        : 'bg-white text-slate-700 border-slate-300'
                                    }`}
                                  >
                                    {r.dateInfo.mdyOption.human} (MM/DD)
                                  </button>
                                </div>
                              </div>
                            )}
                            {r.dateInfo.status === 'invalid' && (
                              <div className="space-y-1">
                                <div className="text-[11px] text-red-600">{r.dateInfo.reason}</div>
                                <input
                                  type="date"
                                  value={r.manualDateInput}
                                  onChange={(e) =>
                                    updateRowField(idx, {
                                      manualDateInput: e.target.value,
                                      include: Boolean(e.target.value),
                                    })
                                  }
                                  className="rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                                />
                              </div>
                            )}
                          </td>

                          <td className="px-2.5 py-2">{r.resolvedType}</td>
                          <td className="px-2.5 py-2">{r.resolvedAppName || '—'}</td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={r.resolvedCategory}
                              onChange={(e) => updateRowField(idx, { resolvedCategory: e.target.value })}
                              placeholder="Category"
                              className="w-24 rounded border border-slate-200 px-1.5 py-0.5 text-xs"
                            />
                          </td>
                          <td className="px-2.5 py-2">{r.resolvedPaymentMode}</td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={r.resolvedMoneyStatus}
                              onChange={(e) =>
                                updateRowField(idx, { resolvedMoneyStatus: e.target.value })
                              }
                              placeholder="Status"
                              className="w-20 rounded border border-slate-200 px-1.5 py-0.5 text-xs"
                            />
                          </td>
                          <td className="px-2.5 py-2 text-right font-medium tabular-nums">
                            {r.resolvedAmount ? formatINR(r.resolvedAmount) : r.raw.amount}
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={r.resolvedNotes}
                              onChange={(e) => updateRowField(idx, { resolvedNotes: e.target.value })}
                              placeholder="Notes"
                              className="w-28 rounded border border-slate-200 px-1.5 py-0.5 text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          {preview && (
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={importing || selectedCount === 0}
              className="min-h-[40px] rounded-lg bg-navy-800 px-5 py-2 text-sm font-medium text-white hover:bg-navy-900 disabled:opacity-50"
            >
              {importing ? 'Importing...' : `Confirm Import (${selectedCount})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
