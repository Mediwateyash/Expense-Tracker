import { getOrCreateSettings } from '../models/Settings.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Transaction } from '../models/Transaction.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { logActivity, formatTransactionSummary } from '../services/activityService.js';
import { formatDateTimeDDMMYY } from '../utils/dateRange.js';

export async function getSettings(_req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (err) {
    next(err);
  }
}

function normalizeItems(items, mapper, label) {
  if (!Array.isArray(items)) {
    throw new ApiError(400, `${label} must be an array.`);
  }
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const name = String(item?.name || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) {
      throw new ApiError(400, `Duplicate ${label} name: "${name}"`);
    }
    seen.add(key);
    result.push(mapper(item, name));
  }
  return result;
}

/**
 * Updates configurable apps, payment modes, and categories.
 * Never mutates historical Transaction documents.
 */
export async function updateSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    const { deliveryApps, paymentModes, expenseCategories, moneyStatuses } = req.body;

    if (deliveryApps !== undefined) {
      const normalizedApps = normalizeItems(
        deliveryApps,
        (item, name) => ({
          name,
          isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
        }),
        'Delivery App'
      );
      if (normalizedApps.length === 0) {
        return next(new ApiError(400, 'At least one delivery app is required.'));
      }
      settings.deliveryApps = normalizedApps;
    }

    if (paymentModes !== undefined) {
      const normalizedModes = normalizeItems(
        paymentModes,
        (item, name) => ({
          name,
          partner: String(item.partner || 'Other').trim() || 'Other',
          channel: ['Cash', 'UPI', 'App Wallet', 'Other'].includes(item.channel)
            ? item.channel
            : 'Other',
          isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
        }),
        'Payment Mode'
      );
      if (normalizedModes.length === 0) {
        return next(new ApiError(400, 'At least one payment mode is required.'));
      }
      settings.paymentModes = normalizedModes;
    }

    if (expenseCategories !== undefined) {
      settings.expenseCategories = normalizeItems(
        expenseCategories,
        (item, name) => ({
          name,
          isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
        }),
        'Expense Category'
      );
    }

    if (moneyStatuses !== undefined) {
      settings.moneyStatuses = normalizeItems(
        moneyStatuses,
        (item, name) => ({
          name,
          color: ['navy', 'blue', 'green', 'red', 'amber', 'slate'].includes(item.color)
            ? item.color
            : 'slate',
          isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
        }),
        'Money Status'
      );
    }

    settings.updatedBy = req.user._id;
    await settings.save();

    const updatedSections = [];
    if (deliveryApps !== undefined) updatedSections.push('Delivery Apps');
    if (paymentModes !== undefined) updatedSections.push('Payment Modes');
    if (expenseCategories !== undefined) updatedSections.push('Expense Categories');
    if (moneyStatuses !== undefined) updatedSections.push('Money Statuses');

    await logActivity({
      user: req.user,
      action: 'UPDATE_SETTINGS',
      entityType: 'Settings',
      entityId: settings._id,
      summary: `Updated Settings (${updatedSections.join(', ') || 'Configuration'})`,
    });

    res.status(200).json({
      success: true,
      message: 'Settings updated. Historical transaction records remain unchanged.',
      data: settings,
    });
  } catch (err) {
    next(err);
  }
}

export async function getActivity(req, res, next) {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 40));
    const actorFilter = String(req.query.actor || '').trim();

    const query = {};
    if (actorFilter && actorFilter !== 'all') {
      query.actorName = new RegExp(`^${actorFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }

    const [logs, users] = await Promise.all([
      ActivityLog.find(query).sort({ createdAt: -1 }).limit(limit),
      User.find({ isActive: true }).select('_id name username').sort({ name: 1 }),
    ]);

    const serializedLogs = logs.map((item) => ({
      ...item.toJSON(),
      formattedDateTime: formatDateTimeDDMMYY(item.createdAt),
    }));

    // Build latest update summary card for each partner (Yash, Vaibhav, etc.)
    const lastUpdatesByUser = await Promise.all(
      users.map(async (u) => {
        const latestLog = await ActivityLog.findOne({ actor: u._id }).sort({ createdAt: -1 });
        if (latestLog) {
          return {
            userId: u._id,
            name: u.name,
            username: u.username,
            action: latestLog.action,
            summary: latestLog.summary,
            changes: latestLog.changes || [],
            timestamp: latestLog.createdAt,
            formattedDateTime: formatDateTimeDDMMYY(latestLog.createdAt),
          };
        }

        // Fallback to latest transaction modified/added by this user if no ActivityLog yet
        const latestTx = await Transaction.findOne({
          $or: [{ updatedBy: u._id }, { createdBy: u._id }],
        }).sort({ updatedAt: -1 });

        if (latestTx) {
          const actionLabel = latestTx.deletedAt
            ? 'DELETE_TRANSACTION'
            : latestTx.updatedAt > latestTx.createdAt
              ? 'UPDATE_TRANSACTION'
              : 'CREATE_TRANSACTION';
          return {
            userId: u._id,
            name: u.name,
            username: u.username,
            action: actionLabel,
            summary: `${
              latestTx.deletedAt ? 'Deleted' : latestTx.updatedAt > latestTx.createdAt ? 'Edited' : 'Added'
            } ${formatTransactionSummary(latestTx)}`,
            changes: [],
            timestamp: latestTx.updatedAt,
            formattedDateTime: formatDateTimeDDMMYY(latestTx.updatedAt),
          };
        }

        return {
          userId: u._id,
          name: u.name,
          username: u.username,
          action: null,
          summary: 'No recorded activity yet',
          changes: [],
          timestamp: null,
          formattedDateTime: '',
        };
      })
    );

    res.status(200).json({
      success: true,
      data: {
        lastUpdatesByUser,
        activities: serializedLogs,
      },
    });
  } catch (err) {
    next(err);
  }
}
