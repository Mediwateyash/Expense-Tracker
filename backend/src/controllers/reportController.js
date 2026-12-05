import { Transaction } from '../models/Transaction.js';
import { buildTransactionFilter } from '../utils/transactionQuery.js';
import { fromPaise } from '../utils/money.js';
import { formatDateDDMMYY, parseYMDInIST } from '../utils/dateRange.js';
import {
  computeSummary,
  computeAppPerformance,
  computeWalletBalances,
} from '../services/dashboardService.js';

async function aggregateTimeBuckets(filter, periodType) {
  let formatStr = '%Y-%m-%d';
  if (periodType === 'weekly') formatStr = '%G-W%V';
  if (periodType === 'monthly') formatStr = '%Y-%m';

  const rows = await Transaction.aggregate([
    { $match: filter },
    {
      $group: {
        _id: {
          bucket: {
            $dateToString: {
              format: formatStr,
              date: '$date',
              timezone: 'Asia/Kolkata',
            },
          },
          type: '$type',
        },
        totalPaise: { $sum: '$amountPaise' },
        count: { $sum: 1 },
      },
    },
    { $sort: { '_id.bucket': 1 } },
  ]);

  const bucketMap = new Map();
  for (const row of rows) {
    const key = row._id.bucket;
    if (!bucketMap.has(key)) {
      bucketMap.set(key, {
        key,
        incomePaise: 0,
        expensePaise: 0,
        tripCount: 0,
        expenseCount: 0,
      });
    }
    const entry = bucketMap.get(key);
    if (row._id.type === 'Income') {
      entry.incomePaise += row.totalPaise || 0;
      entry.tripCount += row.count || 0;
    } else if (row._id.type === 'Expense') {
      entry.expensePaise += row.totalPaise || 0;
      entry.expenseCount += row.count || 0;
    }
  }

  return Array.from(bucketMap.values()).map((b) => {
    let label = b.key;
    if (periodType === 'daily') {
      const parsed = parseYMDInIST(b.key, false);
      label = parsed ? formatDateDDMMYY(parsed) : b.key;
    } else if (periodType === 'monthly') {
      const [y, m] = b.key.split('-');
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      label = `${monthNames[Number(m) - 1] || m} ${y}`;
    }
    return {
      period: b.key,
      label,
      income: fromPaise(b.incomePaise),
      expenses: fromPaise(b.expensePaise),
      netProfit: fromPaise(b.incomePaise - b.expensePaise),
      tripCount: b.tripCount,
      expenseCount: b.expenseCount,
    };
  });
}

async function computeCategoryExpenses(filter) {
  const rows = await Transaction.aggregate([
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
  ]);

  const totalExpensePaise = rows.reduce((sum, r) => sum + (r.totalPaise || 0), 0);

  return rows.map((r) => ({
    category: r._id,
    totalAmount: fromPaise(r.totalPaise),
    count: r.count,
    sharePercent: totalExpensePaise > 0 ? Math.round((r.totalPaise / totalExpensePaise) * 1000) / 10 : 0,
  }));
}

function groupByPartner(walletBalances) {
  const partnerMap = new Map();
  for (const w of walletBalances) {
    const partner = w.partner || 'Other';
    if (!partnerMap.has(partner)) {
      partnerMap.set(partner, { partner, incomePaise: 0, expensePaise: 0, modes: [] });
    }
    const p = partnerMap.get(partner);
    p.incomePaise += Math.round(w.income * 100);
    p.expensePaise += Math.round(w.expenses * 100);
    p.modes.push(w);
  }
  return Array.from(partnerMap.values()).map((p) => ({
    partner: p.partner,
    income: fromPaise(p.incomePaise),
    expenses: fromPaise(p.expensePaise),
    netBalance: fromPaise(p.incomePaise - p.expensePaise),
    modes: p.modes,
  }));
}

export async function getDailyReport(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const data = await aggregateTimeBuckets(filter, 'daily');
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getWeeklyReport(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const data = await aggregateTimeBuckets(filter, 'weekly');
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getMonthlyReport(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const data = await aggregateTimeBuckets(filter, 'monthly');
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getOverviewReport(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const [summary, appPerformance, walletBalances, categoryExpenses, daily, weekly, monthly] = await Promise.all([
      computeSummary(filter),
      computeAppPerformance(filter),
      computeWalletBalances(filter),
      computeCategoryExpenses(filter),
      aggregateTimeBuckets(filter, 'daily'),
      aggregateTimeBuckets(filter, 'weekly'),
      aggregateTimeBuckets(filter, 'monthly'),
    ]);

    res.status(200).json({
      success: true,
      data: {
        summary,
        appPerformance,
        walletBalances,
        partnerBalances: groupByPartner(walletBalances),
        categoryExpenses,
        daily,
        weekly,
        monthly,
      },
    });
  } catch (err) {
    next(err);
  }
}
