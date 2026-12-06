import mongoose from 'mongoose';
import { Transaction } from '../models/Transaction.js';
import { ApiError } from '../utils/ApiError.js';
import { parseTransactionDate, formatDateDDMMYY, formatDateTimeDDMMYY } from '../utils/dateRange.js';
import { toPaise, fromPaise } from '../utils/money.js';
import { buildTransactionFilter, buildSortOption } from '../utils/transactionQuery.js';
import {
  logActivity,
  formatTransactionSummary,
  diffTransactionFields,
} from '../services/activityService.js';

function serializeTransaction(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  return {
    ...obj,
    formattedDate: formatDateDDMMYY(obj.date),
    formattedDateTime: obj.hasTime === false ? formatDateDDMMYY(obj.date) : formatDateTimeDDMMYY(obj.date),
  };
}

function validateTransactionPayload(body, isUpdate = false) {
  const payload = {};

  if (!isUpdate || body.date !== undefined) {
    const parsedDate = parseTransactionDate(body.date);
    if (!parsedDate) {
      throw new ApiError(400, 'Valid Date & Time is required.');
    }
    payload.date = parsedDate;
  }

  if (body.hasTime !== undefined) {
    payload.hasTime = Boolean(body.hasTime);
  }

  if (!isUpdate || body.type !== undefined) {
    if (!['Income', 'Expense'].includes(body.type)) {
      throw new ApiError(400, 'Transaction Type must be Income or Expense.');
    }
    payload.type = body.type;
  }

  if (!isUpdate || body.appName !== undefined) {
    payload.appName = body.appName ? String(body.appName).trim() : '';
  }

  if (!isUpdate || body.category !== undefined) {
    payload.category = body.category ? String(body.category).trim() : '';
  }

  if (!isUpdate || body.paymentMode !== undefined) {
    const pm = body.paymentMode ? String(body.paymentMode).trim() : '';
    if (!pm) {
      throw new ApiError(400, 'Mode of Payment is required.');
    }
    payload.paymentMode = pm;
  }

  if (!isUpdate || body.moneyStatus !== undefined) {
    payload.moneyStatus = body.moneyStatus ? String(body.moneyStatus).trim() : '';
  }

  if (!isUpdate || body.amount !== undefined) {
    const paise = toPaise(body.amount);
    if (!Number.isFinite(paise) || paise <= 0) {
      throw new ApiError(400, 'Amount must be a valid number greater than zero.');
    }
    payload.amount = fromPaise(paise);
    payload.amountPaise = paise;
  }

  if (!isUpdate || body.notes !== undefined) {
    payload.notes = body.notes ? String(body.notes).trim() : '';
  }

  return payload;
}

export async function listTransactions(req, res, next) {
  try {
    const filter = await buildTransactionFilter(req.query);
    const sort = buildSortOption(req.query.sortBy, req.query.sortOrder);

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [rows, totalsAgg] = await Promise.all([
      Transaction.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate('createdBy', 'name username')
        .populate('updatedBy', 'name username'),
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
    ]);

    let incomePaise = 0;
    let expensePaise = 0;
    let incomeCount = 0;
    let expenseCount = 0;

    for (const bucket of totalsAgg) {
      if (bucket._id === 'Income') {
        incomePaise = bucket.totalPaise || 0;
        incomeCount = bucket.count || 0;
      } else if (bucket._id === 'Expense') {
        expensePaise = bucket.totalPaise || 0;
        expenseCount = bucket.count || 0;
      }
    }

    const total = incomeCount + expenseCount;

    res.status(200).json({
      success: true,
      data: rows.map(serializeTransaction),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        filteredIncome: fromPaise(incomePaise),
        filteredExpenses: fromPaise(expensePaise),
        filteredNet: fromPaise(incomePaise - expensePaise),
        incomeCount,
        expenseCount,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createTransaction(req, res, next) {
  try {
    const payload = validateTransactionPayload(req.body, false);
    const created = await Transaction.create({
      ...payload,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    await created.populate('createdBy', 'name username');
    await created.populate('updatedBy', 'name username');

    await logActivity({
      user: req.user,
      action: 'CREATE_TRANSACTION',
      entityType: 'Transaction',
      entityId: created._id,
      summary: `Added ${formatTransactionSummary(created)}`,
    });

    res.status(201).json({
      success: true,
      message: 'Transaction added successfully',
      data: serializeTransaction(created),
    });
  } catch (err) {
    next(err);
  }
}

export async function getTransaction(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new ApiError(400, 'Invalid transaction ID.'));
    }

    const tx = await Transaction.findOne({ _id: id, deletedAt: null })
      .populate('createdBy', 'name username')
      .populate('updatedBy', 'name username');

    if (!tx) {
      return next(new ApiError(404, 'Transaction not found.'));
    }

    res.status(200).json({
      success: true,
      data: serializeTransaction(tx),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateTransaction(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new ApiError(400, 'Invalid transaction ID.'));
    }

    const tx = await Transaction.findOne({ _id: id, deletedAt: null });
    if (!tx) {
      return next(new ApiError(404, 'Transaction not found.'));
    }

    const beforeSnapshot = {
      date: tx.date,
      type: tx.type,
      appName: tx.appName,
      category: tx.category,
      paymentMode: tx.paymentMode,
      moneyStatus: tx.moneyStatus,
      amount: tx.amount,
      notes: tx.notes,
    };

    const payload = validateTransactionPayload(req.body, true);
    Object.assign(tx, payload, { updatedBy: req.user._id });
    await tx.save();

    await tx.populate('createdBy', 'name username');
    await tx.populate('updatedBy', 'name username');

    const changes = diffTransactionFields(beforeSnapshot, tx);
    await logActivity({
      user: req.user,
      action: 'UPDATE_TRANSACTION',
      entityType: 'Transaction',
      entityId: tx._id,
      summary: `Edited ${formatTransactionSummary(tx)}`,
      changes,
    });

    res.status(200).json({
      success: true,
      message: 'Transaction updated successfully',
      data: serializeTransaction(tx),
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteTransaction(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new ApiError(400, 'Invalid transaction ID.'));
    }

    const tx = await Transaction.findOne({ _id: id, deletedAt: null });
    if (!tx) {
      return next(new ApiError(404, 'Transaction not found.'));
    }

    tx.deletedAt = new Date();
    tx.deletedBy = req.user._id;
    tx.updatedBy = req.user._id;
    await tx.save();

    await logActivity({
      user: req.user,
      action: 'DELETE_TRANSACTION',
      entityType: 'Transaction',
      entityId: tx._id,
      summary: `Deleted ${formatTransactionSummary(tx)}`,
    });

    res.status(200).json({
      success: true,
      message: 'Transaction deleted successfully',
      data: { id: tx._id, deletedAt: tx.deletedAt },
    });
  } catch (err) {
    next(err);
  }
}
