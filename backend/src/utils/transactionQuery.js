import mongoose from 'mongoose';
import { resolveDateRange } from './dateRange.js';
import { getOrCreateSettings } from '../models/Settings.js';
import { User } from '../models/User.js';
import { toPaise } from './money.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a MongoDB match filter for Transactions from query parameters.
 * Guarantees consistent filtering across list, dashboard, reports, and exports.
 */
export async function buildTransactionFilter(query = {}) {
  const filter = { deletedAt: null };

  // Date range
  const { range, startDate, endDate } = query;
  if (range || startDate || endDate) {
    const { start, end } = resolveDateRange(range || 'all_time', startDate, endDate);
    if (start || end) {
      filter.date = {};
      if (start) filter.date.$gte = start;
      if (end) filter.date.$lte = end;
    }
  }

  // Type: Income | Expense
  if (query.type && ['Income', 'Expense'].includes(query.type)) {
    filter.type = query.type;
  }

  // App Name: exact match or 'NONE' for general expenses with blank appName
  if (query.appName && query.appName !== 'all') {
    if (query.appName === 'NONE' || query.appName === 'General') {
      filter.appName = '';
    } else {
      filter.appName = query.appName;
    }
  }

  // Category
  if (query.category && query.category !== 'all') {
    if (query.category === 'NONE') {
      filter.category = '';
    } else {
      filter.category = new RegExp(`^${escapeRegex(query.category)}$`, 'i');
    }
  }

  // Payment Mode
  if (query.paymentMode && query.paymentMode !== 'all') {
    filter.paymentMode = query.paymentMode;
  }

  // Money Status
  if (query.moneyStatus && query.moneyStatus !== 'all') {
    if (query.moneyStatus === 'NONE') {
      filter.moneyStatus = { $in: ['', null] };
    } else {
      filter.moneyStatus = new RegExp(`^${escapeRegex(query.moneyStatus)}$`, 'i');
    }
  }

  // Partner filter (Yash | Vaibhav | Delivery App | etc.)
  // Matches paymentModes belonging to that partner in Settings, or fallback substring match
  if (query.partner && query.partner !== 'all') {
    const settings = await getOrCreateSettings();
    const partnerModes = settings.paymentModes
      .filter((pm) => pm.partner.toLowerCase() === String(query.partner).toLowerCase())
      .map((pm) => pm.name);
    if (partnerModes.length > 0) {
      filter.paymentMode = filter.paymentMode
        ? { $in: partnerModes.includes(filter.paymentMode) ? [filter.paymentMode] : [] }
        : { $in: partnerModes };
    } else {
      filter.paymentMode = new RegExp(escapeRegex(query.partner), 'i');
    }
  }

  // Added By (user id or user name)
  if (query.addedBy && query.addedBy !== 'all') {
    if (mongoose.Types.ObjectId.isValid(query.addedBy)) {
      filter.createdBy = new mongoose.Types.ObjectId(query.addedBy);
    } else {
      const user = await User.findOne({
        $or: [
          { username: String(query.addedBy).toLowerCase() },
          { name: new RegExp(`^${escapeRegex(query.addedBy)}$`, 'i') },
        ],
      }).select('_id');
      if (user) {
        filter.createdBy = user._id;
      } else {
        filter.createdBy = new mongoose.Types.ObjectId(); // no match
      }
    }
  }

  // Amount range (minAmount / maxAmount)
  const minPaise =
    query.minAmount !== undefined && query.minAmount !== '' ? toPaise(query.minAmount) : NaN;
  const maxPaise =
    query.maxAmount !== undefined && query.maxAmount !== '' ? toPaise(query.maxAmount) : NaN;
  if (Number.isFinite(minPaise) || Number.isFinite(maxPaise)) {
    filter.amountPaise = {};
    if (Number.isFinite(minPaise)) filter.amountPaise.$gte = minPaise;
    if (Number.isFinite(maxPaise)) filter.amountPaise.$lte = maxPaise;
  }

  // Remarks / Notes column filter
  if (query.notes && String(query.notes).trim()) {
    filter.notes = new RegExp(escapeRegex(String(query.notes).trim()), 'i');
  }

  // Search across notes, category, appName, paymentMode, amount
  if (query.search && String(query.search).trim()) {
    const term = String(query.search).trim();
    const rx = new RegExp(escapeRegex(term), 'i');
    const orClauses = [
      { notes: rx },
      { category: rx },
      { appName: rx },
      { paymentMode: rx },
      { moneyStatus: rx },
      { type: rx },
    ];
    const numeric = Number(term.replace(/[₹,]/g, ''));
    if (Number.isFinite(numeric) && numeric > 0) {
      orClauses.push({ amount: numeric });
    }
    filter.$or = orClauses;
  }

  return filter;
}

export function buildSortOption(sortBy = 'date', sortOrder = 'desc') {
  const dir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;
  switch (sortBy) {
    case 'amount':
      return { amountPaise: dir, date: -1, _id: -1 };
    case 'appName':
      return { appName: dir, date: -1, _id: -1 };
    case 'date':
    default:
      return { date: dir, createdAt: dir, _id: dir };
  }
}
