import mongoose from 'mongoose';

const workLogSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, 'Date is required'],
      index: true,
    },
    hours: {
      type: Number,
      required: [true, 'Hours worked is required'],
      validate: {
        validator: (val) => Number.isFinite(val) && val > 0 && val <= 24,
        message: 'Hours worked must be greater than 0 and at most 24',
      },
    },
    minutes: {
      type: Number,
      required: true,
      min: [1, 'Work duration must be at least 1 minute'],
    },
    appName: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Notes cannot exceed 300 characters'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

workLogSchema.pre('validate', function syncMinutes(next) {
  if (this.hours !== undefined && this.hours !== null) {
    const hrs = Number(this.hours);
    if (Number.isFinite(hrs) && hrs > 0) {
      const mins = Math.round(hrs * 60);
      this.minutes = mins;
      this.hours = Math.round((mins / 60) * 100) / 100;
    } else {
      this.minutes = 0;
    }
  }
  next();
});

workLogSchema.index({ deletedAt: 1, date: -1 });

workLogSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const WorkLog = mongoose.model('WorkLog', workLogSchema);
