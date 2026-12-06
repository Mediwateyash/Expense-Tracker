import { buildTransactionFilter } from '../utils/transactionQuery.js';
import {
  computeSummary,
  computeAppPerformance,
  computeWalletBalances,
  computeDayAnalytics,
} from '../services/dashboardService.js';

export async function getSummary(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const summary = await computeSummary(filter);
    res.status(200).json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
}

export async function getAppPerformance(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const appPerformance = await computeAppPerformance(filter);
    res.status(200).json({ success: true, data: appPerformance });
  } catch (err) {
    next(err);
  }
}

export async function getWalletBalances(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const walletBalances = await computeWalletBalances(filter);
    res.status(200).json({ success: true, data: walletBalances });
  } catch (err) {
    next(err);
  }
}

export async function getCharts(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const [appPerformance, walletBalances] = await Promise.all([
      computeAppPerformance(filter),
      computeWalletBalances(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        earningsByApp: appPerformance.map((item) => ({
          appName: item.appName,
          totalIncome: item.totalIncome,
          tripCount: item.tripCount,
        })),
        walletBalances: walletBalances.map((item) => ({
          paymentMode: item.paymentMode,
          income: item.income,
          expenses: item.expenses,
          netBalance: item.netBalance,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getDayAnalytics(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const data = await computeDayAnalytics(filter);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
