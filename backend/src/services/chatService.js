import { Transaction } from '../models/Transaction.js';
import { WorkLog } from '../models/WorkLog.js';
import { getOrCreateSettings } from '../models/Settings.js';
import { buildTransactionFilter } from '../utils/transactionQuery.js';
import {
  computeSummary,
  computeAppPerformance,
  computeWalletBalances,
  computeDayAnalytics,
} from './dashboardService.js';
import { formatDateDDMMYY, formatDateTimeDDMMYY, getISTWeekday } from '../utils/dateRange.js';
import { fromPaise } from '../utils/money.js';

export async function buildFinancialContextSnapshot() {
  const [
    allFilter,
    todayFilter,
    weekFilter,
    monthFilter,
    lastMonthFilter,
    settings,
  ] = await Promise.all([
    buildTransactionFilter({ range: 'all_time' }),
    buildTransactionFilter({ range: 'today' }),
    buildTransactionFilter({ range: 'this_week' }),
    buildTransactionFilter({ range: 'this_month' }),
    buildTransactionFilter({ range: 'last_month' }),
    getOrCreateSettings(),
  ]);

  const [
    allSummary,
    todaySummary,
    weekSummary,
    monthSummary,
    lastMonthSummary,
    appPerformanceAll,
    appPerformanceMonth,
    walletBalancesAll,
    categoryExpensesAgg,
    moneyStatusAgg,
    recentTxs,
    recentWorkLogs,
    dayAnalyticsAll,
  ] = await Promise.all([
    computeSummary(allFilter),
    computeSummary(todayFilter),
    computeSummary(weekFilter),
    computeSummary(monthFilter),
    computeSummary(lastMonthFilter),
    computeAppPerformance(allFilter),
    computeAppPerformance(monthFilter),
    computeWalletBalances(allFilter),
    Transaction.aggregate([
      { $match: { deletedAt: null, type: 'Expense' } },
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
    ]),
    Transaction.aggregate([
      { $match: { deletedAt: null } },
      {
        $group: {
          _id: {
            moneyStatus: {
              $cond: [{ $or: [{ $eq: ['$moneyStatus', ''] }, { $eq: ['$moneyStatus', null] }] }, 'Unassigned', '$moneyStatus'],
            },
            type: '$type',
          },
          totalPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
    ]),
    Transaction.find({ deletedAt: null })
      .sort({ date: -1, createdAt: -1 })
      .limit(120)
      .populate('createdBy', 'name username')
      .populate('updatedBy', 'name username'),
    WorkLog.find({ deletedAt: null })
      .sort({ date: -1, createdAt: -1 })
      .limit(60)
      .populate('createdBy', 'name username'),
    computeDayAnalytics(allFilter),
  ]);

  const moneyStatusBreakdown = {};
  for (const row of moneyStatusAgg) {
    const status = row._id.moneyStatus;
    if (!moneyStatusBreakdown[status]) {
      moneyStatusBreakdown[status] = { income: 0, expenses: 0, count: 0 };
    }
    if (row._id.type === 'Income') {
      moneyStatusBreakdown[status].income = fromPaise(row.totalPaise);
    } else {
      moneyStatusBreakdown[status].expenses = fromPaise(row.totalPaise);
    }
    moneyStatusBreakdown[status].count += row.count;
  }

  return {
    currentDateIST: formatDateTimeDDMMYY(new Date()),
    timezone: 'Asia/Kolkata',
    currency: 'INR (₹)',
    summaries: {
      allTime: allSummary,
      today: todaySummary,
      thisWeek: weekSummary,
      thisMonth: monthSummary,
      lastMonth: lastMonthSummary,
    },
    appPerformance: {
      allTime: appPerformanceAll,
      thisMonth: appPerformanceMonth,
    },
    walletAndPartnerBalancesAllTime: walletBalancesAll,
    categoryExpensesAllTime: categoryExpensesAgg.map((c) => ({
      category: c._id,
      totalAmount: fromPaise(c.totalPaise),
      count: c.count,
    })),
    moneyStatusBreakdownAllTime: moneyStatusBreakdown,
    configuredSettings: {
      deliveryApps: settings.deliveryApps.filter((a) => a.isActive).map((a) => a.name),
      paymentModes: settings.paymentModes.filter((m) => m.isActive).map((m) => m.name),
      moneyStatuses: (settings.moneyStatuses || []).filter((s) => s.isActive).map((s) => s.name),
      expenseCategories: settings.expenseCategories.filter((c) => c.isActive).map((c) => c.name),
    },
    recentTransactions: recentTxs.map((tx) => ({
      date: formatDateDDMMYY(tx.date),
      time: tx.hasTime === false ? '' : formatDateTimeDDMMYY(tx.date).slice(9),
      type: tx.type,
      appName: tx.appName || '',
      category: tx.category || '',
      paymentMode: tx.paymentMode,
      moneyStatus: tx.moneyStatus || '',
      amount: tx.amount,
      notes: tx.notes || '',
      addedBy: tx.createdBy?.name || '',
    })),
    recentWorkLogs: recentWorkLogs.map((w) => ({
      date: formatDateDDMMYY(w.date),
      dayName: getISTWeekday(w.date).dayName,
      hours: w.hours,
      minutes: w.minutes,
      appName: w.appName || 'Overall',
      notes: w.notes || '',
      addedBy: w.createdBy?.name || '',
    })),
    dayAnalyticsAllTime: dayAnalyticsAll,
  };
}

export async function askGeminiWithContext({
  message,
  history = [],
  userName = 'User',
  fetchImpl = globalThis.fetch,
}) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured yet. Please paste your Gemini API key into backend/.env (or Render Environment Variables) and restart the server.'
    );
    err.statusCode = 503;
    throw err;
  }

  const model =
    String(process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim() ||
    'gemini-3.5-flash-lite';
  const snapshot = await buildFinancialContextSnapshot();

  const systemInstruction = [
    'You are the built-in AI financial assistant for "Porter & Delivery Earning Tracker" used by partners Yash and Vaibhav.',
    `The user currently asking is ${userName}.`,
    'Answer clearly, concisely, and accurately using ONLY the live database snapshot provided below.',
    'Rules:',
    '- Format all currency amounts in Indian Rupees (e.g. ₹2,174.50).',
    '- Format all dates as DD/MM/YY (e.g. 06/12/26) in Asia/Kolkata timezone.',
    '- App Performance (trip counts & avg/trip) counts Income transactions only.',
    '- Shadowfax App Wallet and Porter Wallet payouts track Pending vs Received vs Total using Money Status.',
    '- Money Status "Spend" represents expenses.',
    '- Never invent or guess transactions, amounts, or dates that are not present in the snapshot.',
    '- Keep formatting clean and easy to read: use short lines or simple "- " bullet points, and avoid excessive markdown symbols.',
    '- If the user asks about something outside the snapshot (e.g. older than the 120 most recent individual transactions, though allTime totals cover everything), state clearly what the totals cover.',
    '',
    'LIVE DATABASE SNAPSHOT (JSON):',
    JSON.stringify(snapshot),
  ].join('\n');

  const safeHistory = Array.isArray(history)
    ? history
        .slice(-10)
        .filter((h) => h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string' && h.text.trim())
        .map((h) => ({
          role: h.role,
          parts: [{ text: h.text.trim().slice(0, 2000) }],
        }))
    : [];

  const contents = [
    ...safeHistory,
    {
      role: 'user',
      parts: [{ text: String(message).trim() }],
    },
  ];

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1024,
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const apiErrMsg = payload?.error?.message || `Gemini API returned status ${response.status}`;
    const err = new Error(`AI Assistant error: ${apiErrMsg}`);
    err.statusCode = response.status === 400 || response.status === 401 || response.status === 403 ? 400 : 502;
    throw err;
  }

  const replyText =
    payload?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim() || 'I could not generate a response for that question. Please try rephrasing.';

  return {
    reply: replyText,
    model,
    snapshotTimestamp: snapshot.currentDateIST,
  };
}
