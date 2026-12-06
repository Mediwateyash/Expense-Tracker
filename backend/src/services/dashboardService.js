import { Transaction } from '../models/Transaction.js';
import { WorkLog } from '../models/WorkLog.js';
import { getOrCreateSettings } from '../models/Settings.js';
import { fromPaise, roundRupees } from '../utils/money.js';

export async function computeSummary(filter) {
  const workFilter = { deletedAt: null };
  if (filter.date) workFilter.date = filter.date;

  const [agg, payoutAgg, workAgg] = await Promise.all([
    Transaction.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$type',
          totalPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
    ]),
    Transaction.aggregate([
      {
        $match: {
          ...filter,
          type: 'Income',
          paymentMode: 'Shadowfax App Wallet',
        },
      },
      {
        $group: {
          _id: {
            isPending: {
              $eq: [{ $toLower: { $ifNull: ['$moneyStatus', ''] } }, 'pending'],
            },
          },
          totalPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
    ]),
    WorkLog.aggregate([
      { $match: workFilter },
      {
        $group: {
          _id: null,
          totalMinutes: { $sum: '$minutes' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  let incomePaise = 0;
  let expensePaise = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const row of agg) {
    if (row._id === 'Income') {
      incomePaise = row.totalPaise || 0;
      incomeCount = row.count || 0;
    } else if (row._id === 'Expense') {
      expensePaise = row.totalPaise || 0;
      expenseCount = row.count || 0;
    }
  }

  let sfxPendingPaise = 0;
  let sfxReceivedPaise = 0;
  let sfxPendingCount = 0;
  let sfxReceivedCount = 0;

  for (const row of payoutAgg) {
    if (row._id.isPending) {
      sfxPendingPaise += row.totalPaise || 0;
      sfxPendingCount += row.count || 0;
    } else {
      sfxReceivedPaise += row.totalPaise || 0;
      sfxReceivedCount += row.count || 0;
    }
  }

  const netPaise = incomePaise - expensePaise;
  const totalIncome = fromPaise(incomePaise);
  const totalExpenses = fromPaise(expensePaise);
  const netProfit = fromPaise(netPaise);
  const totalMinutes = workAgg[0]?.totalMinutes || 0;
  const totalHours = Math.round((totalMinutes / 60) * 100) / 100;

  return {
    totalIncome,
    totalExpenses,
    netProfit,
    incomeCount,
    expenseCount,
    transactionCount: incomeCount + expenseCount,
    workSummary: {
      totalHours,
      totalMinutes,
      workLogCount: workAgg[0]?.count || 0,
      rsPerMin: totalMinutes > 0 ? fromPaise(Math.round(incomePaise / totalMinutes)) : 0,
      netRsPerMin: totalMinutes > 0 ? fromPaise(Math.round(netPaise / totalMinutes)) : 0,
      rsPerHour: totalMinutes > 0 ? fromPaise(Math.round((incomePaise * 60) / totalMinutes)) : 0,
    },
    shadowfaxWallet: {
      pending: fromPaise(sfxPendingPaise),
      received: fromPaise(sfxReceivedPaise),
      total: fromPaise(sfxPendingPaise + sfxReceivedPaise),
      pendingCount: sfxPendingCount,
      receivedCount: sfxReceivedCount,
    },
  };
}

/**
 * App Performance strictly counts Income transactions only.
 */
export async function computeAppPerformance(filter) {
  const [settings, agg] = await Promise.all([
    getOrCreateSettings(),
    Transaction.aggregate([
      {
        $match: {
          ...filter,
          type: 'Income',
          appName: { $nin: ['', null] },
        },
      },
      {
        $group: {
          _id: '$appName',
          totalPaise: { $sum: '$amountPaise' },
          tripCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const byApp = new Map();
  for (const row of agg) {
    byApp.set(row._id, {
      totalPaise: row.totalPaise || 0,
      tripCount: row.tripCount || 0,
    });
  }

  const orderedNames = [];
  const seen = new Set();

  // Include active configured apps first in configured order
  for (const app of settings.deliveryApps) {
    if (app.isActive && !seen.has(app.name)) {
      orderedNames.push(app.name);
      seen.add(app.name);
    }
  }

  // Also include any historical/inactive app that has Income records in this range
  for (const appName of byApp.keys()) {
    if (!seen.has(appName)) {
      orderedNames.push(appName);
      seen.add(appName);
    }
  }

  const totalAllIncomePaise = Array.from(byApp.values()).reduce((sum, x) => sum + x.totalPaise, 0);

  return orderedNames.map((appName) => {
    const stats = byApp.get(appName) || { totalPaise: 0, tripCount: 0 };
    const totalIncome = fromPaise(stats.totalPaise);
    const tripCount = stats.tripCount;
    const avgPerTrip = tripCount > 0 ? roundRupees(totalIncome / tripCount) : 0;
    const sharePercent = totalAllIncomePaise > 0 ? Math.round((stats.totalPaise / totalAllIncomePaise) * 1000) / 10 : 0;
    return {
      appName,
      totalIncome,
      tripCount,
      avgPerTrip,
      sharePercent,
    };
  });
}

/**
 * Wallet & Partner Balances include both Income and Expense transactions.
 */
export async function computeWalletBalances(filter) {
  const [settings, agg] = await Promise.all([
    getOrCreateSettings(),
    Transaction.aggregate([
      { $match: filter },
      {
        $group: {
          _id: {
            paymentMode: '$paymentMode',
            type: '$type',
            isPending: {
              $eq: [{ $toLower: { $ifNull: ['$moneyStatus', ''] } }, 'pending'],
            },
          },
          totalPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const map = new Map();
  for (const row of agg) {
    const mode = row._id.paymentMode;
    if (!map.has(mode)) {
      map.set(mode, {
        incomePaise: 0,
        expensePaise: 0,
        pendingPaise: 0,
        receivedPaise: 0,
        incomeCount: 0,
        expenseCount: 0,
        pendingCount: 0,
        receivedCount: 0,
      });
    }
    const entry = map.get(mode);
    if (row._id.type === 'Income') {
      entry.incomePaise += row.totalPaise || 0;
      entry.incomeCount += row.count || 0;
      if (row._id.isPending) {
        entry.pendingPaise += row.totalPaise || 0;
        entry.pendingCount += row.count || 0;
      } else {
        entry.receivedPaise += row.totalPaise || 0;
        entry.receivedCount += row.count || 0;
      }
    } else if (row._id.type === 'Expense') {
      entry.expensePaise += row.totalPaise || 0;
      entry.expenseCount += row.count || 0;
    }
  }

  const modeMeta = new Map();
  const orderedModes = [];
  const seen = new Set();

  for (const pm of settings.paymentModes) {
    modeMeta.set(pm.name, { partner: pm.partner || 'Other', channel: pm.channel || 'Other' });
    if (pm.isActive && !seen.has(pm.name)) {
      orderedModes.push(pm.name);
      seen.add(pm.name);
    }
  }

  for (const modeName of map.keys()) {
    if (!seen.has(modeName)) {
      orderedModes.push(modeName);
      seen.add(modeName);
    }
  }

  return orderedModes.map((paymentMode) => {
    const stats = map.get(paymentMode) || {
      incomePaise: 0,
      expensePaise: 0,
      pendingPaise: 0,
      receivedPaise: 0,
      incomeCount: 0,
      expenseCount: 0,
      pendingCount: 0,
      receivedCount: 0,
    };
    const meta = modeMeta.get(paymentMode) || inferPartnerChannel(paymentMode);
    return {
      paymentMode,
      partner: meta.partner,
      channel: meta.channel,
      income: fromPaise(stats.incomePaise),
      expenses: fromPaise(stats.expensePaise),
      netBalance: fromPaise(stats.incomePaise - stats.expensePaise),
      pendingAmount: fromPaise(stats.pendingPaise),
      receivedAmount: fromPaise(stats.receivedPaise),
      pendingCount: stats.pendingCount,
      receivedCount: stats.receivedCount,
      transactionCount: stats.incomeCount + stats.expenseCount,
    };
  });
}

function inferPartnerChannel(modeName) {
  const lower = String(modeName || '').toLowerCase();
  let partner = 'Other';
  if (lower.includes('yash')) partner = 'Yash';
  else if (lower.includes('vaibhav')) partner = 'Vaibhav';
  else if (lower.includes('shadowfax')) partner = 'Shadowfax';
  else if (lower.includes('porter')) partner = 'Porter';
  else if (lower.includes('delivery')) partner = 'Delivery App';

  let channel = 'Other';
  if (lower.includes('cash')) channel = 'Cash';
  else if (lower.includes('upi')) channel = 'UPI';
  else if (lower.includes('wallet')) channel = 'App Wallet';

  return { partner, channel };
}
