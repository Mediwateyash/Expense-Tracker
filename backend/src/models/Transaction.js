import mongoose from 'mongoose';
import { toPaise, fromPaise } from '../utils/money.js';

const transactionSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, 'Date & Time is required'],
      index: true,
    },
    hasTime: {
      type: Boolean,
      default: true,
    },
    type: {
      type: String,
      enum: {
        values: ['Income', 'Expense'],
        message: 'Type must be Income or Expense',
      },
      required: [true, 'Transaction type is required'],
      index: true,
    },
    appName: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    category: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    paymentMode: {
      type: String,
      required: [true, 'Mode of Payment is required'],
      trim: true,
      index: true,
    },
    moneyStatus: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      validate: {
        validator: (val) => Number.isFinite(val) && val > 0,
        message: 'Amount must be greater than zero',
      },
    },
    amountPaise: {
      type: Number,
      required: true,
      min: [1, 'Amount must be at least ₹0.01'],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Notes cannot exceed 500 characters'],
    },
    importSourceHash: {
      type: String,
      default: undefined,
      sparse: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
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

// Keep amount and amountPaise synchronized and free of floating-point drift
transactionSchema.pre('validate', function syncAmountPaise(next) {
  if (this.amount !== undefined && this.amount !== null) {
    const paise = toPaise(this.amount);
    if (Number.isFinite(paise) && paise > 0) {
      this.amountPaise = paise;
      this.amount = fromPaise(paise);
    } else {
      this.amountPaise = 0;
    }
  }
  next();
});

transactionSchema.index({ deletedAt: 1, date: -1 });
transactionSchema.index({ deletedAt: 1, type: 1, date: -1 });
transactionSchema.index({ deletedAt: 1, appName: 1, type: 1, date: -1 });
transactionSchema.index({ deletedAt: 1, paymentMode: 1, type: 1, date: -1 });
transactionSchema.index({ deletedAt: 1, category: 1, date: -1 });
transactionSchema.index({ deletedAt: 1, moneyStatus: 1, date: -1 });

transactionSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const Transaction = mongoose.model('Transaction', transactionSchema);
