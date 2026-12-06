import mongoose from 'mongoose';

const changeItemSchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    from: { type: String, default: '' },
    to: { type: String, default: '' },
  },
  { _id: false }
);

const activityLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      enum: [
        'CREATE_TRANSACTION',
        'UPDATE_TRANSACTION',
        'DELETE_TRANSACTION',
        'IMPORT_EXCEL',
        'UPDATE_SETTINGS',
        'UPDATE_ACCOUNT',
        'CREATE_WORKLOG',
        'UPDATE_WORKLOG',
        'DELETE_WORKLOG',
      ],
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: ['Transaction', 'Settings', 'Account', 'Excel', 'WorkLog'],
      required: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    changes: {
      type: [changeItemSchema],
      default: [],
    },
  },
  { timestamps: true }
);

activityLogSchema.index({ createdAt: -1 });
activityLogSchema.index({ actor: 1, createdAt: -1 });

activityLogSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
