import { getOrCreateSettings } from '../models/Settings.js';
import { ApiError } from '../utils/ApiError.js';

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

    res.status(200).json({
      success: true,
      message: 'Settings updated. Historical transaction records remain unchanged.',
      data: settings,
    });
  } catch (err) {
    next(err);
  }
}
