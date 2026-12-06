import mongoose from 'mongoose';
import { WorkLog } from '../models/WorkLog.js';
import { ApiError } from '../utils/ApiError.js';
import { formatDateDDMMYY, getISTWeekday, parseTransactionDate, resolveDateRange } from '../utils/dateRange.js';
import { logActivity } from '../services/activityService.js';

function serializeWorkLog(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const { dayName, shortDay } = getISTWeekday(obj.date);
  return {
    ...obj,
    formattedDate: formatDateDDMMYY(obj.date),
    dayName,
    shortDay,
  };
}

export async function listWorkLogs(req, res, next) {
  try {
    const filter = { deletedAt: null };
    const { range, startDate, endDate, appName } = req.query;
    if (range || startDate || endDate) {
      const { start, end } = resolveDateRange(range || 'all_time', startDate, endDate);
      if (start || end) {
        filter.date = {};
        if (start) filter.date.$gte = start;
        if (end) filter.date.$lte = end;
      }
    }
    if (appName && appName !== 'all') {
      filter.appName = appName === 'NONE' ? '' : appName;
    }

    const [rows, agg] = await Promise.all([
      WorkLog.find(filter)
        .sort({ date: -1, createdAt: -1 })
        .populate('createdBy', 'name username')
        .populate('updatedBy', 'name username'),
      WorkLog.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalMinutes: { $sum: '$minutes' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const totalMinutes = agg[0]?.totalMinutes || 0;
    const totalHours = Math.round((totalMinutes / 60) * 100) / 100;

    res.status(200).json({
      success: true,
      data: rows.map(serializeWorkLog),
      meta: {
        totalHours,
        totalMinutes,
        count: agg[0]?.count || 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createWorkLog(req, res, next) {
  try {
    const parsedDate = parseTransactionDate(req.body.date);
    if (!parsedDate) {
      return next(new ApiError(400, 'Valid date is required.'));
    }
    const hours = Number(req.body.hours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
      return next(new ApiError(400, 'Hours worked must be greater than 0 and at most 24.'));
    }

    const appName = req.body.appName ? String(req.body.appName).trim() : '';
    const notes = req.body.notes ? String(req.body.notes).trim() : '';

    const created = await WorkLog.create({
      date: parsedDate,
      hours,
      appName,
      notes,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    await created.populate('createdBy', 'name username');
    await created.populate('updatedBy', 'name username');

    await logActivity({
      user: req.user,
      action: 'CREATE_WORKLOG',
      entityType: 'WorkLog',
      entityId: created._id,
      summary: `Logged ${created.hours} hr(s) (${created.minutes} mins)${
        created.appName ? ` • ${created.appName}` : ''
      } on ${formatDateDDMMYY(created.date)}`,
    });

    res.status(201).json({
      success: true,
      message: 'Work hours logged successfully',
      data: serializeWorkLog(created),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateWorkLog(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new ApiError(400, 'Invalid work log ID.'));
    }

    const doc = await WorkLog.findOne({ _id: id, deletedAt: null });
    if (!doc) {
      return next(new ApiError(404, 'Work hours entry not found.'));
    }

    const prevHours = doc.hours;
    if (req.body.date !== undefined) {
      const parsedDate = parseTransactionDate(req.body.date);
      if (!parsedDate) return next(new ApiError(400, 'Valid date is required.'));
      doc.date = parsedDate;
    }
    if (req.body.hours !== undefined) {
      const hours = Number(req.body.hours);
      if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
        return next(new ApiError(400, 'Hours worked must be greater than 0 and at most 24.'));
      }
      doc.hours = hours;
    }
    if (req.body.appName !== undefined) {
      doc.appName = req.body.appName ? String(req.body.appName).trim() : '';
    }
    if (req.body.notes !== undefined) {
      doc.notes = req.body.notes ? String(req.body.notes).trim() : '';
    }

    doc.updatedBy = req.user._id;
    await doc.save();
    await doc.populate('createdBy', 'name username');
    await doc.populate('updatedBy', 'name username');

    const changes =
      prevHours !== doc.hours
        ? [{ field: 'Hours', from: `${prevHours} hrs`, to: `${doc.hours} hrs` }]
        : [];

    await logActivity({
      user: req.user,
      action: 'UPDATE_WORKLOG',
      entityType: 'WorkLog',
      entityId: doc._id,
      summary: `Edited work hours: ${doc.hours} hr(s) on ${formatDateDDMMYY(doc.date)}`,
      changes,
    });

    res.status(200).json({
      success: true,
      message: 'Work hours updated',
      data: serializeWorkLog(doc),
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteWorkLog(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new ApiError(400, 'Invalid work log ID.'));
    }

    const doc = await WorkLog.findOne({ _id: id, deletedAt: null });
    if (!doc) {
      return next(new ApiError(404, 'Work hours entry not found.'));
    }

    doc.deletedAt = new Date();
    doc.deletedBy = req.user._id;
    doc.updatedBy = req.user._id;
    await doc.save();

    await logActivity({
      user: req.user,
      action: 'DELETE_WORKLOG',
      entityType: 'WorkLog',
      entityId: doc._id,
      summary: `Deleted work hours: ${doc.hours} hr(s) on ${formatDateDDMMYY(doc.date)}`,
    });

    res.status(200).json({
      success: true,
      message: 'Work hours deleted',
    });
  } catch (err) {
    next(err);
  }
}
