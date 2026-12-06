import { ActivityLog } from '../models/ActivityLog.js';
import { formatDateDDMMYY, formatDateTimeDDMMYY } from '../utils/dateRange.js';
import { formatINR } from '../utils/money.js';

export async function logActivity({
  user,
  action,
  entityType,
  entityId = null,
  summary,
  changes = [],
}) {
  if (!user?._id) return null;
  try {
    return await ActivityLog.create({
      actor: user._id,
      actorName: user.name || user.username || 'User',
      action,
      entityType,
      entityId,
      summary,
      changes,
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('[ActivityLog Error]', err.message);
    }
    return null;
  }
}

export function formatTransactionSummary(tx) {
  const parts = [tx.type, formatINR(tx.amount)];
  if (tx.appName) parts.push(tx.appName);
  else if (tx.category) parts.push(tx.category);
  if (tx.paymentMode) parts.push(tx.paymentMode);
  if (tx.moneyStatus) parts.push(`[${tx.moneyStatus}]`);
  parts.push(`on ${formatDateDDMMYY(tx.date)}`);
  return parts.join(' • ');
}

export function diffTransactionFields(before, after) {
  const diffs = [];

  const beforeDate = formatDateTimeDDMMYY(before.date);
  const afterDate = formatDateTimeDDMMYY(after.date);
  if (beforeDate !== afterDate) {
    diffs.push({ field: 'Date & Time', from: beforeDate, to: afterDate });
  }

  if (before.type !== after.type) {
    diffs.push({ field: 'Type', from: before.type || '—', to: after.type || '—' });
  }
  if ((before.appName || '') !== (after.appName || '')) {
    diffs.push({ field: 'App Name', from: before.appName || 'None', to: after.appName || 'None' });
  }
  if ((before.category || '') !== (after.category || '')) {
    diffs.push({ field: 'Category', from: before.category || 'None', to: after.category || 'None' });
  }
  if ((before.paymentMode || '') !== (after.paymentMode || '')) {
    diffs.push({
      field: 'Mode of Payment',
      from: before.paymentMode || 'None',
      to: after.paymentMode || 'None',
    });
  }
  if ((before.moneyStatus || '') !== (after.moneyStatus || '')) {
    diffs.push({
      field: 'Money Status',
      from: before.moneyStatus || 'None',
      to: after.moneyStatus || 'None',
    });
  }
  if (Number(before.amount) !== Number(after.amount)) {
    diffs.push({
      field: 'Amount',
      from: formatINR(before.amount),
      to: formatINR(after.amount),
    });
  }
  if ((before.notes || '') !== (after.notes || '')) {
    diffs.push({ field: 'Remarks', from: before.notes || '—', to: after.notes || '—' });
  }

  return diffs;
}
