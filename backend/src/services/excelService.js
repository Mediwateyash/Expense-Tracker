import crypto from 'node:crypto';
import XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { Transaction } from '../models/Transaction.js';
import { getOrCreateSettings } from '../models/Settings.js';
import {
  formatDateDDMMYY,
  formatDateTimeDDMMYY,
  getISTParts,
  makeISTDate,
  parseTransactionDate,
} from '../utils/dateRange.js';
import { toPaise, fromPaise } from '../utils/money.js';

const HEADER_ALIASES = {
  date: ['date', 'date & time', 'date and time', 'datetime', 'tx date', 'transaction date'],
  type: ['type', 'transaction type', 'tx type'],
  appName: ['app name', 'app', 'platform', 'delivery app'],
  category: ['category', 'expense category'],
  paymentMode: ['mode of payment', 'payment mode', 'payment', 'wallet', 'mode'],
  moneyStatus: ['money status', 'payout status', 'status'],
  amount: ['amount', 'amt', 'value', 'total'],
  notes: ['remark', 'remarks', 'notes', 'remark / notes', 'yash remark notes', 'description', 'remark notes'],
};

function normalizeHeader(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function detectHeaderRow(rows) {
  let bestIndex = 0;
  let bestScore = -1;

  for (let i = 0; i < Math.min(rows.length, 40); i += 1) {
    const row = rows[i] || [];
    const normalizedCells = row.map(normalizeHeader).filter(Boolean);
    if (normalizedCells.length < 2) continue;

    let score = 0;
    for (const aliases of Object.values(HEADER_ALIASES)) {
      if (normalizedCells.some((cell) => aliases.includes(cell))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestScore >= 2 ? bestIndex : 0;
}

function autoMapColumns(headers) {
  const mapping = {
    date: null,
    type: null,
    appName: null,
    category: null,
    paymentMode: null,
    moneyStatus: null,
    amount: null,
    notes: null,
  };

  headers.forEach((header, idx) => {
    const norm = normalizeHeader(header);
    if (!norm) return;
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (mapping[field] === null && aliases.includes(norm)) {
        mapping[field] = idx;
      }
    }
  });

  // Fallback partial matching for columns not yet mapped
  headers.forEach((header, idx) => {
    const norm = normalizeHeader(header);
    if (!norm) return;
    if (mapping.notes === null && (norm.includes('remark') || norm.includes('note'))) {
      mapping.notes = idx;
    } else if (mapping.paymentMode === null && (norm.includes('payment') || norm.includes('mode'))) {
      mapping.paymentMode = idx;
    } else if (mapping.appName === null && norm.includes('app')) {
      mapping.appName = idx;
    } else if (mapping.date === null && norm.includes('date')) {
      mapping.date = idx;
    } else if (mapping.amount === null && norm.includes('amount')) {
      mapping.amount = idx;
    }
  });

  return mapping;
}

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = makeISTDate(year, month, day);
  const parts = getISTParts(d);
  return parts.year === year && parts.month === month && parts.day === day;
}

function parseTimePart(hoursStr, minsStr, secsStr, meridiem) {
  let h = hoursStr !== undefined ? Number(hoursStr) : 0;
  const m = minsStr !== undefined ? Number(minsStr) : 0;
  const s = secsStr !== undefined ? Number(secsStr) : 0;
  const mer = meridiem ? meridiem.toUpperCase() : null;
  if (mer === 'PM' && h < 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  return { h, m, s, hasTime: hoursStr !== undefined };
}

/**
 * Inspect a raw Excel date cell value.
 * Never guesses ambiguous numeric dates (e.g., 05/12/26 where both DD/MM and MM/DD <= 12).
 */
export function inspectExcelDate(rawValue) {
  if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') {
    return { status: 'invalid', reason: 'Date is empty', raw: '' };
  }

  // Excel serial number
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    const parsed = XLSX.SSF.parse_date_code(rawValue);
    if (!parsed || !parsed.y || !parsed.m || !parsed.d) {
      return { status: 'invalid', reason: `Invalid Excel date serial (${rawValue})`, raw: String(rawValue) };
    }
    const hasTime = (rawValue % 1) !== 0;
    const d = makeISTDate(parsed.y, parsed.m, parsed.d, parsed.H || 0, parsed.M || 0, parsed.S || 0);
    return {
      status: 'valid',
      date: d,
      hasTime,
      formatted: hasTime ? formatDateTimeDDMMYY(d) : formatDateDDMMYY(d),
      raw: String(rawValue),
    };
  }

  // JS Date object (when cellDates: true)
  if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) {
    const parts = getISTParts(rawValue);
    const hasTime = parts.hours !== 0 || parts.minutes !== 0 || parts.seconds !== 0;
    return {
      status: 'valid',
      date: rawValue,
      hasTime,
      formatted: hasTime ? formatDateTimeDDMMYY(rawValue) : formatDateDDMMYY(rawValue),
      raw: formatDateDDMMYY(rawValue),
    };
  }

  const raw = String(rawValue).trim();

  // ISO YYYY-MM-DD with optional time
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?$/i.exec(raw);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { status: 'invalid', reason: `Invalid date "${raw}"`, raw };
    }
    const t = parseTimePart(isoMatch[4], isoMatch[5], isoMatch[6], isoMatch[7]);
    const d = makeISTDate(year, month, day, t.h, t.m, t.s);
    return {
      status: 'valid',
      date: d,
      hasTime: t.hasTime,
      formatted: t.hasTime ? formatDateTimeDDMMYY(d) : formatDateDDMMYY(d),
      raw,
    };
  }

  // Slash or hyphen date: A/B/YY(YY) with optional time
  const slashMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i.exec(raw);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += 2000;
    const t = parseTimePart(slashMatch[4], slashMatch[5], slashMatch[6], slashMatch[7]);

    const dmyValid = isValidCalendarDate(year, second, first);
    const mdyValid = isValidCalendarDate(year, first, second);

    if (dmyValid && mdyValid && first !== second) {
      const dmyDate = makeISTDate(year, second, first, t.h, t.m, t.s);
      const mdyDate = makeISTDate(year, first, second, t.h, t.m, t.s);
      return {
        status: 'ambiguous',
        raw,
        hasTime: t.hasTime,
        reason: `Ambiguous date "${raw}": could be DD/MM/YY (${formatHumanDate(dmyDate)}) or MM/DD/YY (${formatHumanDate(mdyDate)})`,
        dmyOption: {
          iso: dmyDate.toISOString(),
          formatted: formatDateDDMMYY(dmyDate),
          human: formatHumanDate(dmyDate),
        },
        mdyOption: {
          iso: mdyDate.toISOString(),
          formatted: formatDateDDMMYY(mdyDate),
          human: formatHumanDate(mdyDate),
        },
      };
    }

    if (dmyValid) {
      const d = makeISTDate(year, second, first, t.h, t.m, t.s);
      return {
        status: 'valid',
        date: d,
        hasTime: t.hasTime,
        formatted: t.hasTime ? formatDateTimeDDMMYY(d) : formatDateDDMMYY(d),
        raw,
      };
    }

    if (mdyValid) {
      const d = makeISTDate(year, first, second, t.h, t.m, t.s);
      return {
        status: 'valid',
        date: d,
        hasTime: t.hasTime,
        formatted: t.hasTime ? formatDateTimeDDMMYY(d) : formatDateDDMMYY(d),
        raw,
      };
    }

    return { status: 'invalid', reason: `Invalid calendar date "${raw}"`, raw };
  }

  // Natural text date (e.g., "05 Dec 2026")
  const parsedNatural = new Date(raw);
  if (!Number.isNaN(parsedNatural.getTime()) && /\d{4}/.test(raw)) {
    return {
      status: 'valid',
      date: parsedNatural,
      hasTime: false,
      formatted: formatDateDDMMYY(parsedNatural),
      raw,
    };
  }

  return {
    status: 'invalid',
    reason: `Unrecognized date "${raw}" (looks like text rather than a date)`,
    raw,
  };
}

function formatHumanDate(date) {
  const parts = getISTParts(date);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parts.day} ${months[parts.month - 1]} ${parts.year}`;
}

function buildDupKey({ date, type, appName, paymentMode, amountPaise }) {
  const dmy = formatDateDDMMYY(date);
  return [
    dmy,
    String(type || '').toLowerCase(),
    String(appName || '').trim().toLowerCase(),
    String(paymentMode || '').trim().toLowerCase(),
    String(amountPaise),
  ].join('|');
}

function buildImportHash(row) {
  return crypto
    .createHash('sha256')
    .update(
      [
        row.date.toISOString(),
        row.type,
        row.appName,
        row.category,
        row.paymentMode,
        row.amountPaise,
        row.notes,
      ].join('|')
    )
    .digest('hex')
    .slice(0, 24);
}

export async function previewExcelImport(fileBuffer, options = {}) {
  const workbook = XLSX.read(fileBuffer, { type: 'buffer', cellDates: false });
  const sheetNames = workbook.SheetNames;
  const selectedSheet = options.sheetName && sheetNames.includes(options.sheetName)
    ? options.sheetName
    : sheetNames[0];

  const sheet = workbook.Sheets[selectedSheet];
  const sheetRange = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']) : { s: { r: 0 } };
  const rowOffset = sheetRange.s.r || 0;
  const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  const headerRowIndex = options.headerRowIndex !== undefined && options.headerRowIndex !== ''
    ? Number(options.headerRowIndex)
    : detectHeaderRow(rawRows);

  const headers = (rawRows[headerRowIndex] || []).map((h) => String(h || '').trim());
  const detectedMapping = autoMapColumns(headers);
  const mapping = {
    ...detectedMapping,
    ...(options.columnMapping || {}),
  };

  const [settings, existingDocs] = await Promise.all([
    getOrCreateSettings(),
    Transaction.find({ deletedAt: null }).select('date type appName paymentMode amountPaise notes'),
  ]);

  const knownApps = new Set(settings.deliveryApps.map((a) => a.name.toLowerCase()));
  const knownModes = new Set(settings.paymentModes.map((m) => m.name.toLowerCase()));

  const existingDupCounts = new Map();
  for (const doc of existingDocs) {
    const key = buildDupKey(doc);
    existingDupCounts.set(key, (existingDupCounts.get(key) || 0) + 1);
  }

  const fileSeenKeys = new Set();
  const previewRows = [];

  for (let i = headerRowIndex + 1; i < rawRows.length; i += 1) {
    const row = rawRows[i] || [];
    const isEmpty = row.every((cell) => cell === null || cell === undefined || String(cell).trim() === '');
    if (isEmpty) continue;

    const getCell = (colIdx) => (colIdx !== null && colIdx !== undefined && colIdx >= 0 ? row[colIdx] : '');

    const rawDate = getCell(mapping.date);
    const rawType = String(getCell(mapping.type) || '').trim();
    const rawApp = String(getCell(mapping.appName) || '').trim();
    const rawCategory = String(getCell(mapping.category) || '').trim();
    const rawMode = String(getCell(mapping.paymentMode) || '').trim();
    const rawMoneyStatus = String(getCell(mapping.moneyStatus) || '').trim();
    const rawAmount = getCell(mapping.amount);
    const rawNotes = String(getCell(mapping.notes) || '').trim();

    const errors = [];
    const warnings = [];

    // Type validation
    let normalizedType = '';
    if (/^income$/i.test(rawType)) normalizedType = 'Income';
    else if (/^expense$/i.test(rawType)) normalizedType = 'Expense';
    else errors.push(`Invalid type "${rawType}" (must be Income or Expense)`);

    // Amount validation
    const paise = toPaise(rawAmount);
    if (!Number.isFinite(paise) || paise <= 0) {
      errors.push(`Invalid amount "${rawAmount}"`);
    }

    // Payment mode validation
    if (!rawMode) {
      errors.push('Mode of Payment is required');
    } else if (!knownModes.has(rawMode.toLowerCase())) {
      warnings.push(`Payment mode "${rawMode}" is not in current Settings`);
    }

    // App validation warning
    if (rawApp && !knownApps.has(rawApp.toLowerCase())) {
      warnings.push(`App "${rawApp}" is not in current Settings`);
    }

    // Date inspection
    const dateInfo = inspectExcelDate(rawDate);
    if (dateInfo.status === 'invalid') {
      errors.push(dateInfo.reason);
    }

    // Smart hint if date column contained category/remark text (e.g., "petrol", "rapido joining fees")
    let suggestedCategory = rawCategory;
    let suggestedNotes = rawNotes;
    if (dateInfo.status === 'invalid' && dateInfo.raw) {
      const lowerRaw = dateInfo.raw.toLowerCase();
      if (!suggestedCategory) {
        if (lowerRaw.includes('petrol') || lowerRaw.includes('fuel')) suggestedCategory = 'Petrol';
        else if (lowerRaw.includes('joining')) suggestedCategory = 'Joining Fees';
        else if (lowerRaw.includes('maint') || lowerRaw.includes('repair')) suggestedCategory = 'Maintenance';
      }
      if (!suggestedNotes) {
        suggestedNotes = dateInfo.raw;
      }
    }

    // Duplicate detection (only if we have a resolved valid date)
    let isDuplicate = false;
    let duplicateReason = '';
    if (dateInfo.status === 'valid' && normalizedType && Number.isFinite(paise) && paise > 0 && rawMode) {
      const key = buildDupKey({
        date: dateInfo.date,
        type: normalizedType,
        appName: rawApp,
        paymentMode: rawMode,
        amountPaise: paise,
      });
      if (existingDupCounts.has(key)) {
        isDuplicate = true;
        duplicateReason = 'Matches an existing transaction in the database';
      } else if (fileSeenKeys.has(key)) {
        isDuplicate = true;
        duplicateReason = 'Matches an earlier row in this Excel file';
      }
      fileSeenKeys.add(key);
    }

    let status = 'valid';
    if (errors.length > 0) status = 'invalid';
    else if (dateInfo.status === 'ambiguous') status = 'ambiguous';
    else if (isDuplicate) status = 'duplicate';

    previewRows.push({
      rowNumber: rowOffset + i + 1,
      status,
      errors,
      warnings,
      isDuplicate,
      duplicateReason,
      dateInfo,
      raw: {
        date: dateInfo.raw || String(rawDate || ''),
        type: rawType,
        appName: rawApp,
        category: rawCategory,
        paymentMode: rawMode,
        moneyStatus: rawMoneyStatus,
        amount: rawAmount,
        notes: rawNotes,
      },
      normalized: {
        dateIso: dateInfo.status === 'valid' ? dateInfo.date.toISOString() : null,
        hasTime: Boolean(dateInfo.hasTime),
        formattedDate: dateInfo.status === 'valid' ? dateInfo.formatted : '',
        type: normalizedType || rawType,
        appName: rawApp,
        category: suggestedCategory,
        paymentMode: rawMode,
        moneyStatus: rawMoneyStatus,
        amount: Number.isFinite(paise) && paise > 0 ? fromPaise(paise) : null,
        notes: suggestedNotes,
      },
    });
  }

  const summary = {
    totalRows: previewRows.length,
    validCount: previewRows.filter((r) => r.status === 'valid').length,
    ambiguousCount: previewRows.filter((r) => r.status === 'ambiguous').length,
    duplicateCount: previewRows.filter((r) => r.status === 'duplicate').length,
    invalidCount: previewRows.filter((r) => r.status === 'invalid').length,
  };

  return {
    sheetNames,
    selectedSheet,
    headerRowIndex,
    headerRowNumber: rowOffset + headerRowIndex + 1,
    headers,
    mapping,
    summary,
    rows: previewRows,
  };
}

/**
 * Commit confirmed rows from the preview UI (or direct validated import payload).
 */
export async function commitExcelImport(rows, userId, options = {}) {
  const skipDuplicates = options.skipDuplicates !== false;
  const existingDocs = await Transaction.find({ deletedAt: null }).select(
    'date type appName paymentMode amountPaise notes'
  );

  const existingKeys = new Set(existingDocs.map((d) => buildDupKey(d)));
  const batchKeys = new Set();

  const results = {
    importedCount: 0,
    skippedDuplicatesCount: 0,
    failedCount: 0,
    errors: [],
    importedIds: [],
  };

  const toInsert = [];

  for (const row of rows) {
    if (row.include === false) continue;

    const rowNum = row.rowNumber || '?';
    let resolvedDate = null;

    if (row.dateIso) {
      resolvedDate = parseTransactionDate(row.dateIso);
    } else if (row.date) {
      resolvedDate = parseTransactionDate(row.date);
    }

    if (!resolvedDate) {
      results.failedCount += 1;
      results.errors.push({ rowNumber: rowNum, message: 'Valid date is required before importing.' });
      continue;
    }

    const type = /^income$/i.test(String(row.type || ''))
      ? 'Income'
      : /^expense$/i.test(String(row.type || ''))
        ? 'Expense'
        : null;
    if (!type) {
      results.failedCount += 1;
      results.errors.push({ rowNumber: rowNum, message: `Invalid type "${row.type}"` });
      continue;
    }

    const paymentMode = String(row.paymentMode || '').trim();
    if (!paymentMode) {
      results.failedCount += 1;
      results.errors.push({ rowNumber: rowNum, message: 'Mode of Payment is required.' });
      continue;
    }

    const paise = toPaise(row.amount);
    if (!Number.isFinite(paise) || paise <= 0) {
      results.failedCount += 1;
      results.errors.push({ rowNumber: rowNum, message: `Invalid amount "${row.amount}"` });
      continue;
    }

    const appName = String(row.appName || '').trim();
    const category = String(row.category || '').trim();
    const moneyStatus = String(row.moneyStatus || '').trim();
    const notes = String(row.notes || '').trim();
    const hasTime = row.hasTime !== undefined ? Boolean(row.hasTime) : false;

    const dupKey = buildDupKey({ date: resolvedDate, type, appName, paymentMode, amountPaise: paise });
    const isDuplicate = existingKeys.has(dupKey) || batchKeys.has(dupKey);

    if (isDuplicate && skipDuplicates && !row.allowDuplicate) {
      results.skippedDuplicatesCount += 1;
      continue;
    }

    batchKeys.add(dupKey);
    const txObj = {
      date: resolvedDate,
      hasTime,
      type,
      appName,
      category,
      paymentMode,
      moneyStatus,
      amount: fromPaise(paise),
      amountPaise: paise,
      notes,
      importSourceHash: buildImportHash({
        date: resolvedDate,
        type,
        appName,
        category,
        paymentMode,
        amountPaise: paise,
        notes,
      }),
      createdBy: userId,
      updatedBy: userId,
    };

    toInsert.push(txObj);
  }

  if (toInsert.length > 0) {
    const inserted = await Transaction.insertMany(toInsert, { ordered: true });
    results.importedCount = inserted.length;
    results.importedIds = inserted.map((d) => d._id);
  }

  return results;
}

function styleHeaderRow(row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A5F' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
  row.height = 24;
}

function autoFitColumns(worksheet) {
  worksheet.columns.forEach((col) => {
    let maxLen = 12;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const val = cell.value === null || cell.value === undefined ? '' : String(cell.value);
      maxLen = Math.max(maxLen, val.length + 4);
    });
    col.width = Math.min(maxLen, 40);
  });
}

const INR_FORMAT = '₹#,##0.00;[Red]-₹#,##0.00';

export async function generateExcelWorkbook({
  scope = 'filtered',
  transactions = [],
  summary = null,
  appPerformance = [],
  walletBalances = [],
  categoryExpenses = [],
  daily = [],
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Porter & Delivery Earning Tracker';
  workbook.created = new Date();

  const includeSummary = ['summary', 'full-report'].includes(scope);
  const includeApps = ['app-performance', 'full-report'].includes(scope);
  const includeWallets = ['wallet-balances', 'full-report'].includes(scope);
  const includeTransactions = ['all', 'filtered', 'full-report'].includes(scope);
  const includeReports = scope === 'full-report';

  if (includeSummary && summary) {
    const ws = workbook.addWorksheet('Dashboard Summary');
    ws.addRow(['Porter & Delivery Earning Tracker - Financial Summary']).font = { bold: true, size: 14 };
    ws.addRow([]);
    const hdr = ws.addRow(['Metric', 'Amount (INR)', 'Count']);
    styleHeaderRow(hdr);
    const r1 = ws.addRow(['Total Income', summary.totalIncome, summary.incomeCount]);
    const r2 = ws.addRow(['Total Expenses', summary.totalExpenses, summary.expenseCount]);
    const r3 = ws.addRow(['Net Profit', summary.netProfit, summary.transactionCount]);
    [r1, r2, r3].forEach((r) => {
      r.getCell(2).numFmt = INR_FORMAT;
    });
    autoFitColumns(ws);
  }

  if (includeApps) {
    const ws = workbook.addWorksheet('App Performance');
    const hdr = ws.addRow(['App Name', 'Total Income', 'Trip Count', 'Avg / Trip', 'Share %']);
    styleHeaderRow(hdr);
    for (const app of appPerformance) {
      const r = ws.addRow([app.appName, app.totalIncome, app.tripCount, app.avgPerTrip, app.sharePercent]);
      r.getCell(2).numFmt = INR_FORMAT;
      r.getCell(4).numFmt = INR_FORMAT;
      r.getCell(5).numFmt = '0.0"%"';
    }
    autoFitColumns(ws);
  }

  if (includeWallets) {
    const ws = workbook.addWorksheet('Wallet & Partner Balances');
    const hdr = ws.addRow([
      'Mode of Payment',
      'Partner',
      'Channel',
      'Income',
      'Pending',
      'Received',
      'Expenses',
      'Net Balance',
    ]);
    styleHeaderRow(hdr);
    for (const w of walletBalances) {
      const r = ws.addRow([
        w.paymentMode,
        w.partner,
        w.channel,
        w.income,
        w.pendingAmount || 0,
        w.receivedAmount || 0,
        w.expenses,
        w.netBalance,
      ]);
      r.getCell(4).numFmt = INR_FORMAT;
      r.getCell(5).numFmt = INR_FORMAT;
      r.getCell(6).numFmt = INR_FORMAT;
      r.getCell(7).numFmt = INR_FORMAT;
      r.getCell(8).numFmt = INR_FORMAT;
    }
    autoFitColumns(ws);
  }

  if (includeReports && categoryExpenses.length > 0) {
    const ws = workbook.addWorksheet('Category Expenses');
    const hdr = ws.addRow(['Category', 'Total Expense', 'Transactions', 'Share %']);
    styleHeaderRow(hdr);
    for (const c of categoryExpenses) {
      const r = ws.addRow([c.category, c.totalAmount, c.count, c.sharePercent]);
      r.getCell(2).numFmt = INR_FORMAT;
      r.getCell(4).numFmt = '0.0"%"';
    }
    autoFitColumns(ws);
  }

  if (includeReports && daily.length > 0) {
    const ws = workbook.addWorksheet('Daily Summary');
    const hdr = ws.addRow(['Date (DD/MM/YY)', 'Income', 'Expenses', 'Net Profit', 'Trips']);
    styleHeaderRow(hdr);
    for (const d of daily) {
      const r = ws.addRow([d.label, d.income, d.expenses, d.netProfit, d.tripCount]);
      r.getCell(2).numFmt = INR_FORMAT;
      r.getCell(3).numFmt = INR_FORMAT;
      r.getCell(4).numFmt = INR_FORMAT;
    }
    autoFitColumns(ws);
  }

  if (includeTransactions) {
    const ws = workbook.addWorksheet('Transactions');
    const hdr = ws.addRow([
      'Date (DD/MM/YY)',
      'Time (IST)',
      'Type',
      'App Name',
      'Category',
      'Mode of Payment',
      'Money Status',
      'Amount',
      'Remarks / Notes',
      'Added By',
      'Last Updated By',
    ]);
    styleHeaderRow(hdr);

    for (const tx of transactions) {
      const dateStr = formatDateDDMMYY(tx.date);
      const timeStr = tx.hasTime === false ? '' : formatDateTimeDDMMYY(tx.date).slice(9);
      const r = ws.addRow([
        dateStr,
        timeStr,
        tx.type,
        tx.appName || '',
        tx.category || '',
        tx.paymentMode,
        tx.moneyStatus || '',
        tx.amount,
        tx.notes || '',
        tx.createdBy?.name || '',
        tx.updatedBy?.name || '',
      ]);
      r.getCell(8).numFmt = INR_FORMAT;
    }
    autoFitColumns(ws);
  }

  return workbook.xlsx.writeBuffer();
}
