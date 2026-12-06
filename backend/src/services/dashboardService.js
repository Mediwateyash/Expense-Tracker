import { Transaction } from '../models/Transaction.js';
import { WorkLog } from '../models/WorkLog.js';
import { getOrCreateSettings } from '../models/Settings.js';
import { fromPaise, roundRupees } from '../utils/money.js';
import { formatDateDDMMYY, getISTWeekday, parseYMDInIST } from '../utils/dateRange.js';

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

/**
 * Day-wise and Weekday analytics combining Transactions + WorkLogs in Asia/Kolkata.
 */
export async function computeDayAnalytics(filter) {
  const workFilter = { deletedAt: null };
  if (filter.date) workFilter.date = filter.date;

  const [txAgg, workAgg] = await Promise.all([
    Transaction.aggregate([
      { $match: filter },
      {
        $group: {
          _id: {
            dayKey: {
              $dateToString: {
                format: '%Y-%m-%d',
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
    ]),
    WorkLog.aggregate([
      { $match: workFilter },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$date',
              timezone: 'Asia/Kolkata',
            },
          },
          totalMinutes: { $sum: '$minutes' },
          workLogCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const dayMap = new Map();

  function ensureDay(dayKey) {
    if (!dayMap.has(dayKey)) {
      const parsed = parseYMDInIST(dayKey, false);
      const weekday = parsed ? getISTWeekday(parsed) : { dayName: '', shortDay: '', dayIndex: -1 };
      dayMap.set(dayKey, {
        dateKey: dayKey,
        formattedDate: parsed ? formatDateDDMMYY(parsed) : dayKey,
        dayName: weekday.dayName,
        shortDay: weekday.shortDay,
        dayIndex: weekday.dayIndex,
        incomePaise: 0,
        expensePaise: 0,
        tripCount: 0,
        expenseCount: 0,
        minutes: 0,
        workLogCount: 0,
      });
    }
    return dayMap.get(dayKey);
  }

  for (const row of txAgg) {
    const entry = ensureDay(row._id.dayKey);
    if (row._id.type === 'Income') {
      entry.incomePaise += row.totalPaise || 0;
      entry.tripCount += row.count || 0;
    } else if (row._id.type === 'Expense') {
      entry.expensePaise += row.totalPaise || 0;
      entry.expenseCount += row.count || 0;
    }
  }

  for (const row of workAgg) {
    const entry = ensureDay(row._id);
    entry.minutes += row.totalMinutes || 0;
    entry.workLogCount += row.workLogCount || 0;
  }

  const dailyLogs = Array.from(dayMap.values())
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .map((d) => {
      const netPaise = d.incomePaise - d.expensePaise;
      const hours = Math.round((d.minutes / 60) * 100) / 100;
      return {
        dateKey: d.dateKey,
        formattedDate: d.formattedDate,
        dayName: d.dayName,
        shortDay: d.shortDay,
        dayIndex: d.dayIndex,
        income: fromPaise(d.incomePaise),
        expenses: fromPaise(d.expensePaise),
        netProfit: fromPaise(netPaise),
        tripCount: d.tripCount,
        expenseCount: d.expenseCount,
        avgPerTrip: d.tripCount > 0 ? fromPaise(Math.round(d.incomePaise / d.tripCount)) : 0,
        hours,
        minutes: d.minutes,
        rsPerMin: d.minutes > 0 ? fromPaise(Math.round(d.incomePaise / d.minutes)) : 0,
        rsPerHour: d.minutes > 0 ? fromPaise(Math.round((d.incomePaise * 60) / d.minutes)) : 0,
      };
    });

  // Weekday summary (Mon -> Sun)
  const weekdayOrder = [
    { dayIndex: 1, dayName: 'Monday', shortDay: 'Mon' },
    { dayIndex: 2, dayName: 'Tuesday', shortDay: 'Tue' },
    { dayIndex: 3, dayName: 'Wednesday', shortDay: 'Wed' },
    { dayIndex: 4, dayName: 'Thursday', shortDay: 'Thu' },
    { dayIndex: 5, dayName: 'Friday', shortDay: 'Fri' },
    { dayIndex: 6, dayName: 'Saturday', shortDay: 'Sat' },
    { dayIndex: 0, dayName: 'Sunday', shortDay: 'Sun' },
  ];

  const weekdayBuckets = new Map(
    weekdayOrder.map((w) => [
      w.dayIndex,
      {
        ...w,
        daysCount: 0,
        incomePaise: 0,
        expensePaise: 0,
        tripCount: 0,
        minutes: 0,
      },
    ])
  );

  let totalIncomePaise = 0;
  let totalExpensePaise = 0;
  let totalMinutes = 0;
  let workDays = 0;
  let bestDay = null;

  for (const d of dayMap.values()) {
    totalIncomePaise += d.incomePaise;
    totalExpensePaise += d.expensePaise;
    totalMinutes += d.minutes;
    if (d.minutes > 0) workDays += 1;

    const wb = weekdayBuckets.get(d.dayIndex);
    if (wb) {
      wb.daysCount += 1;
      wb.incomePaise += d.incomePaise;
      wb.expensePaise += d.expensePaise;
      wb.tripCount += d.tripCount;
      wb.minutes += d.minutes;
    }

    if (!bestDay || d.incomePaise > bestDay.incomePaise) {
      bestDay = {
        formattedDate: d.formattedDate,
        dayName: d.dayName,
        shortDay: d.shortDay,
        incomePaise: d.incomePaise,
        income: fromPaise(d.incomePaise),
        netProfit: fromPaise(d.incomePaise - d.expensePaise),
        tripCount: d.tripCount,
        hours: Math.round((d.minutes / 60) * 100) / 100,
      };
    }
  }

  const weekdaySummary = weekdayOrder.map((w) => {
    const b = weekdayBuckets.get(w.dayIndex);
    const netPaise = b.incomePaise - b.expensePaise;
    const hours = Math.round((b.minutes / 60) * 100) / 100;
    return {
      dayName: b.dayName,
      shortDay: b.shortDay,
      daysCount: b.daysCount,
      income: fromPaise(b.incomePaise),
      expenses: fromPaise(b.expensePaise),
      netProfit: fromPaise(netPaise),
      tripCount: b.tripCount,
      hours,
      minutes: b.minutes,
      avgIncomePerDay: b.daysCount > 0 ? fromPaise(Math.round(b.incomePaise / b.daysCount)) : 0,
      avgHoursPerDay: b.daysCount > 0 ? Math.round((b.minutes / b.daysCount / 60) * 100) / 100 : 0,
      avgPerTrip: b.tripCount > 0 ? fromPaise(Math.round(b.incomePaise / b.tripCount)) : 0,
      rsPerMin: b.minutes > 0 ? fromPaise(Math.round(b.incomePaise / b.minutes)) : 0,
    };
  });

  const activeDays = dayMap.size;
  const bestWeekdayObj = weekdaySummary
    .filter((w) => w.income > 0)
    .sort((a, b) => b.income - a.income)[0] || null;

  return {
    overview: {
      activeDays,
      workDays,
      avgIncomePerDay: activeDays > 0 ? fromPaise(Math.round(totalIncomePaise / activeDays)) : 0,
      avgExpensePerDay: activeDays > 0 ? fromPaise(Math.round(totalExpensePaise / activeDays)) : 0,
      avgProfitPerDay:
        activeDays > 0
          ? fromPaise(Math.round((totalIncomePaise - totalExpensePaise) / activeDays))
          : 0,
      avgHoursPerDay: workDays > 0 ? Math.round((totalMinutes / workDays / 60) * 100) / 100 : 0,
      avgMinutesPerDay: workDays > 0 ? Math.round(totalMinutes / workDays) : 0,
      bestDay: bestDay
        ? {
            formattedDate: bestDay.formattedDate,
            dayName: bestDay.dayName,
            shortDay: bestDay.shortDay,
            income: bestDay.income,
            netProfit: bestDay.netProfit,
            tripCount: bestDay.tripCount,
            hours: bestDay.hours,
          }
        : null,
      bestWeekday: bestWeekdayObj
        ? {
            dayName: bestWeekdayObj.dayName,
            shortDay: bestWeekdayObj.shortDay,
            totalIncome: bestWeekdayObj.income,
            avgIncomePerDay: bestWeekdayObj.avgIncomePerDay,
          }
        : null,
    },
    dailyLogs,
    weekdaySummary,
  };
}
