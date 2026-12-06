import { Transaction } from '../models/Transaction.js';
import { ApiError } from '../utils/ApiError.js';
import { buildTransactionFilter, buildSortOption } from '../utils/transactionQuery.js';
import {
  computeSummary,
  computeAppPerformance,
  computeWalletBalances,
} from '../services/dashboardService.js';
import {
  previewExcelImport,
  commitExcelImport,
  generateExcelWorkbook,
} from '../services/excelService.js';
import { formatDateDDMMYY } from '../utils/dateRange.js';
import { fromPaise } from '../utils/money.js';
import { logActivity } from '../services/activityService.js';

export async function previewImport(req, res, next) {
  try {
    if (!req.file || !req.file.buffer) {
      return next(new ApiError(400, 'Please upload an .xlsx file.'));
    }

    let columnMapping = undefined;
    if (req.body.columnMapping) {
      try {
        columnMapping = typeof req.body.columnMapping === 'string'
          ? JSON.parse(req.body.columnMapping)
          : req.body.columnMapping;
      } catch {
        return next(new ApiError(400, 'Invalid columnMapping JSON.'));
      }
    }

    const preview = await previewExcelImport(req.file.buffer, {
      sheetName: req.body.sheetName,
      headerRowIndex: req.body.headerRowIndex,
      columnMapping,
    });

    res.status(200).json({
      success: true,
      data: preview,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Supports:
 * 1. JSON body `{ rows: [...], skipDuplicates: true }` (from Import Preview confirmation step)
 * 2. Multipart `.xlsx` upload directly on POST /api/excel/import (auto-imports unambiguous valid non-duplicate rows)
 */
export async function importExcel(req, res, next) {
  try {
    if (req.file && req.file.buffer) {
      const preview = await previewExcelImport(req.file.buffer, {
        sheetName: req.body.sheetName,
        headerRowIndex: req.body.headerRowIndex,
      });
      const validRows = preview.rows
        .filter((r) => r.status === 'valid')
        .map((r) => ({
          rowNumber: r.rowNumber,
          ...r.normalized,
          dateIso: r.normalized.dateIso,
        }));
      const result = await commitExcelImport(validRows, req.user._id, {
        skipDuplicates: req.body.skipDuplicates !== 'false',
      });
      if (result.importedCount > 0) {
        await logActivity({
          user: req.user,
          action: 'IMPORT_EXCEL',
          entityType: 'Excel',
          summary: `Imported ${result.importedCount} transaction(s) from Excel`,
        });
      }
      return res.status(200).json({
        success: true,
        message: `Imported ${result.importedCount} transaction(s).`,
        data: {
          ...result,
          ambiguousSkippedCount: preview.summary.ambiguousCount,
          invalidSkippedCount: preview.summary.invalidCount,
        },
      });
    }

    const { rows, skipDuplicates = true } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return next(new ApiError(400, 'No rows provided to import.'));
    }

    const result = await commitExcelImport(rows, req.user._id, { skipDuplicates });
    if (result.importedCount > 0) {
      await logActivity({
        user: req.user,
        action: 'IMPORT_EXCEL',
        entityType: 'Excel',
        summary: `Imported ${result.importedCount} transaction(s) from Excel`,
      });
    }
    res.status(200).json({
      success: true,
      message: `Imported ${result.importedCount} transaction(s).`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function exportExcel(req, res, next) {
  try {
    const scope = req.query.scope || 'filtered';
    const queryForFilter = scope === 'all' ? {} : req.query;
    const filter = await buildTransactionFilter(queryForFilter);
    const sort = buildSortOption(req.query.sortBy, req.query.sortOrder);

    const [transactions, summary, appPerformance, walletBalances, categoryAgg, dailyAgg] = await Promise.all([
      ['all', 'filtered', 'full-report'].includes(scope)
        ? Transaction.find(filter)
            .sort(sort)
            .populate('createdBy', 'name')
            .populate('updatedBy', 'name')
        : Promise.resolve([]),
      ['summary', 'full-report'].includes(scope) ? computeSummary(filter) : Promise.resolve(null),
      ['app-performance', 'full-report'].includes(scope) ? computeAppPerformance(filter) : Promise.resolve([]),
      ['wallet-balances', 'full-report'].includes(scope) ? computeWalletBalances(filter) : Promise.resolve([]),
      scope === 'full-report'
        ? Transaction.aggregate([
            { $match: { ...filter, type: 'Expense' } },
            {
              $group: {
                _id: {
                  $cond: [{ $or: [{ $eq: ['$category', ''] }, { $eq: ['$category', null] }] }, 'Uncategorized', '$category'],
                },
                totalPaise: { $sum: '$amountPaise' },
                count: { $sum: 1 },
              },
            },
            { $sort: { totalPaise: -1 } },
          ])
        : Promise.resolve([]),
      scope === 'full-report'
        ? Transaction.aggregate([
            { $match: filter },
            {
              $group: {
                _id: {
                  bucket: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'Asia/Kolkata' } },
                  type: '$type',
                },
                totalPaise: { $sum: '$amountPaise' },
                count: { $sum: 1 },
              },
            },
            { $sort: { '_id.bucket': 1 } },
          ])
        : Promise.resolve([]),
    ]);

    const totalCatPaise = categoryAgg.reduce((s, r) => s + (r.totalPaise || 0), 0);
    const categoryExpenses = categoryAgg.map((r) => ({
      category: r._id,
      totalAmount: fromPaise(r.totalPaise),
      count: r.count,
      sharePercent: totalCatPaise > 0 ? Math.round((r.totalPaise / totalCatPaise) * 1000) / 10 : 0,
    }));

    const dayMap = new Map();
    for (const row of dailyAgg) {
      const k = row._id.bucket;
      if (!dayMap.has(k)) dayMap.set(k, { incomePaise: 0, expensePaise: 0, tripCount: 0 });
      const e = dayMap.get(k);
      if (row._id.type === 'Income') {
        e.incomePaise += row.totalPaise || 0;
        e.tripCount += row.count || 0;
      } else {
        e.expensePaise += row.totalPaise || 0;
      }
    }
    const daily = Array.from(dayMap.entries()).map(([k, v]) => {
      const [y, m, d] = k.split('-');
      return {
        label: `${d}/${m}/${y.slice(-2)}`,
        income: fromPaise(v.incomePaise),
        expenses: fromPaise(v.expensePaise),
        netProfit: fromPaise(v.incomePaise - v.expensePaise),
        tripCount: v.tripCount,
      };
    });

    const buffer = await generateExcelWorkbook({
      scope,
      transactions,
      summary,
      appPerformance,
      walletBalances,
      categoryExpenses,
      daily,
    });

    const todayStamp = formatDateDDMMYY(new Date()).replace(/\//g, '-');
    const filename = `porter-tracker-${scope}-${todayStamp}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
}
