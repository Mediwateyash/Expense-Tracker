import mongoose from 'mongoose';

const deliveryAppSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const paymentModeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    partner: { type: String, trim: true, default: 'Other' },
    channel: { type: String, enum: ['Cash', 'UPI', 'App Wallet', 'Other'], default: 'Other' },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const moneyStatusSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    color: { type: String, enum: ['navy', 'blue', 'green', 'red', 'amber', 'slate'], default: 'slate' },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

export const DEFAULT_PAYMENT_MODES = [
  { name: 'Cash Yash', partner: 'Yash', channel: 'Cash', isActive: true },
  { name: 'Cash Vaibhav', partner: 'Vaibhav', channel: 'Cash', isActive: true },
  { name: 'UPI Vaibhav', partner: 'Vaibhav', channel: 'UPI', isActive: true },
  { name: 'UPI Yash', partner: 'Yash', channel: 'UPI', isActive: true },
  { name: 'Shadowfax App Wallet', partner: 'Shadowfax', channel: 'App Wallet', isActive: true },
  { name: 'Porter Wallet', partner: 'Porter', channel: 'App Wallet', isActive: true },
  { name: 'Unknown', partner: 'Other', channel: 'Other', isActive: true },
];

export const DEFAULT_MONEY_STATUSES = [
  { name: 'Bank', color: 'navy', isActive: true },
  { name: 'Fam', color: 'blue', isActive: true },
  { name: 'Cash', color: 'green', isActive: true },
  { name: 'Spend', color: 'red', isActive: true },
  { name: 'Pending', color: 'amber', isActive: true },
  { name: 'Received', color: 'green', isActive: true },
  { name: 'Porter Ledger', color: 'navy', isActive: true },
];

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
    },
    deliveryApps: {
      type: [deliveryAppSchema],
      default: () => [
        { name: 'Porter', isActive: true },
        { name: 'Rapido', isActive: true },
        { name: 'Shadowfax', isActive: true },
      ],
    },
    paymentModes: {
      type: [paymentModeSchema],
      default: () => DEFAULT_PAYMENT_MODES,
    },
    expenseCategories: {
      type: [categorySchema],
      default: () => [
        { name: 'Petrol', isActive: true },
        { name: 'Maintenance', isActive: true },
        { name: 'Joining Fees', isActive: true },
        { name: 'Other', isActive: true },
      ],
    },
    moneyStatuses: {
      type: [moneyStatusSchema],
      default: () => DEFAULT_MONEY_STATUSES,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

export async function getOrCreateSettings() {
  let settings = await Settings.findOne({ key: 'default' });
  if (!settings) {
    settings = await Settings.create({ key: 'default' });
    return settings;
  }

  let dirty = false;

  // Ensure new moneyStatuses field is populated on existing documents
  if (!settings.moneyStatuses || settings.moneyStatuses.length === 0) {
    settings.moneyStatuses = DEFAULT_MONEY_STATUSES;
    dirty = true;
  } else if (
    !settings.moneyStatuses.some((s) => s.name.toLowerCase() === 'porter ledger')
  ) {
    settings.moneyStatuses.push({ name: 'Porter Ledger', color: 'navy', isActive: true });
    dirty = true;
  }

  // Upgrade legacy 'UPI Delivery App' placeholder to 'Shadowfax App Wallet' if not present yet
  const hasShadowfaxWallet = settings.paymentModes.some(
    (m) => m.name.toLowerCase() === 'shadowfax app wallet'
  );
  const legacyIdx = settings.paymentModes.findIndex(
    (m) => m.name.toLowerCase() === 'upi delivery app'
  );
  if (!hasShadowfaxWallet && legacyIdx !== -1) {
    settings.paymentModes[legacyIdx] = {
      name: 'Shadowfax App Wallet',
      partner: 'Shadowfax',
      channel: 'App Wallet',
      isActive: true,
    };
    dirty = true;
  }

  // Ensure Porter Wallet is present on existing settings
  if (!settings.paymentModes.some((m) => m.name.toLowerCase() === 'porter wallet')) {
    settings.paymentModes.push({
      name: 'Porter Wallet',
      partner: 'Porter',
      channel: 'App Wallet',
      isActive: true,
    });
    dirty = true;
  }

  // Ensure Unknown is present on existing settings
  if (!settings.paymentModes.some((m) => m.name.toLowerCase() === 'unknown')) {
    settings.paymentModes.push({
      name: 'Unknown',
      partner: 'Other',
      channel: 'Other',
      isActive: true,
    });
    dirty = true;
  }

  if (dirty) {
    await settings.save();
  }

  return settings;
}

export const Settings = mongoose.model('Settings', settingsSchema);
