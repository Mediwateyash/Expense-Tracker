import { useCallback, useEffect, useState } from 'react';
import { Plus, Save, ShieldCheck, Info, KeyRound, History, RefreshCw } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getMoneyStatusColorClass } from '../utils/format';
import { CourierInlineLoader } from '../components/WakeupLoader';

const ACTION_BADGES = {
  CREATE_TRANSACTION: { label: 'Added', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  UPDATE_TRANSACTION: { label: 'Edited', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  DELETE_TRANSACTION: { label: 'Deleted', cls: 'bg-red-50 text-red-700 border-red-200' },
  IMPORT_EXCEL: { label: 'Imported', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  UPDATE_SETTINGS: { label: 'Settings', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  UPDATE_ACCOUNT: { label: 'Account', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  CREATE_WORKLOG: { label: 'Work Hrs +', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  UPDATE_WORKLOG: { label: 'Work Hrs Edit', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  DELETE_WORKLOG: { label: 'Work Hrs -', cls: 'bg-red-50 text-red-700 border-red-200' },
};

export default function SettingsPage() {
  const { user, setUser, settings, users, refreshSettings, dataVersion, bumpDataVersion } = useAuth();
  const toast = useToast();

  const [deliveryApps, setDeliveryApps] = useState([]);
  const [paymentModes, setPaymentModes] = useState([]);
  const [expenseCategories, setExpenseCategories] = useState([]);
  const [moneyStatuses, setMoneyStatuses] = useState([]);

  const [newAppName, setNewAppName] = useState('');
  const [newModeName, setNewModeName] = useState('');
  const [newModePartner, setNewModePartner] = useState('Yash');
  const [newModeChannel, setNewModeChannel] = useState('Cash');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newStatusName, setNewStatusName] = useState('');
  const [newStatusColor, setNewStatusColor] = useState('blue');

  const [savingConfig, setSavingConfig] = useState(false);

  // Account settings
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState(user?.email || '');
  const [savingAccount, setSavingAccount] = useState(false);

  // Separate Change Password section
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Activity / Last Updates Log
  const [activityData, setActivityData] = useState({ lastUpdatesByUser: [], activities: [] });
  const [activityActor, setActivityActor] = useState('all');
  const [loadingActivity, setLoadingActivity] = useState(true);

  const fetchActivity = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const params = { limit: 40 };
      if (activityActor !== 'all') params.actor = activityActor;
      const res = await api.get('/settings/activity', { params });
      setActivityData(res.data.data || { lastUpdatesByUser: [], activities: [] });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load recent activity.'));
    } finally {
      setLoadingActivity(false);
    }
  }, [activityActor, toast]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity, dataVersion]);

  useEffect(() => {
    if (settings) {
      setDeliveryApps(settings.deliveryApps || []);
      setPaymentModes(settings.paymentModes || []);
      setExpenseCategories(settings.expenseCategories || []);
      setMoneyStatuses(settings.moneyStatuses || []);
    }
  }, [settings]);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setUsername(user.username || '');
      setEmail(user.email || '');
    }
  }, [user]);

  const handleSaveConfig = async (nextApps, nextModes, nextCategories, nextStatuses) => {
    setSavingConfig(true);
    try {
      await api.put('/settings', {
        deliveryApps: nextApps ?? deliveryApps,
        paymentModes: nextModes ?? paymentModes,
        expenseCategories: nextCategories ?? expenseCategories,
        moneyStatuses: nextStatuses ?? moneyStatuses,
      });
      await refreshSettings();
      bumpDataVersion();
      toast.success('Configuration saved');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save settings.'));
    } finally {
      setSavingConfig(false);
    }
  };

  const addApp = (e) => {
    e.preventDefault();
    const trimmed = newAppName.trim();
    if (!trimmed) return;
    if (deliveryApps.some((a) => a.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('Delivery app already exists.');
      return;
    }
    const updated = [...deliveryApps, { name: trimmed, isActive: true }];
    setDeliveryApps(updated);
    setNewAppName('');
    handleSaveConfig(updated, paymentModes, expenseCategories);
  };

  const toggleApp = (idx) => {
    const updated = deliveryApps.map((a, i) => (i === idx ? { ...a, isActive: !a.isActive } : a));
    setDeliveryApps(updated);
    handleSaveConfig(updated, paymentModes, expenseCategories);
  };

  const addPaymentMode = (e) => {
    e.preventDefault();
    const trimmed = newModeName.trim();
    if (!trimmed) return;
    if (paymentModes.some((m) => m.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('Payment mode already exists.');
      return;
    }
    const updated = [
      ...paymentModes,
      {
        name: trimmed,
        partner: newModePartner.trim() || 'Other',
        channel: newModeChannel,
        isActive: true,
      },
    ];
    setPaymentModes(updated);
    setNewModeName('');
    handleSaveConfig(deliveryApps, updated, expenseCategories);
  };

  const toggleMode = (idx) => {
    const updated = paymentModes.map((m, i) => (i === idx ? { ...m, isActive: !m.isActive } : m));
    setPaymentModes(updated);
    handleSaveConfig(deliveryApps, updated, expenseCategories);
  };

  const addCategory = (e) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (expenseCategories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('Category already exists.');
      return;
    }
    const updated = [...expenseCategories, { name: trimmed, isActive: true }];
    setExpenseCategories(updated);
    setNewCategoryName('');
    handleSaveConfig(deliveryApps, paymentModes, updated);
  };

  const toggleCategory = (idx) => {
    const updated = expenseCategories.map((c, i) =>
      i === idx ? { ...c, isActive: !c.isActive } : c
    );
    setExpenseCategories(updated);
    handleSaveConfig(deliveryApps, paymentModes, updated, moneyStatuses);
  };

  const addMoneyStatus = (e) => {
    e.preventDefault();
    const trimmed = newStatusName.trim();
    if (!trimmed) return;
    if (moneyStatuses.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('Money status already exists.');
      return;
    }
    const updated = [...moneyStatuses, { name: trimmed, color: newStatusColor, isActive: true }];
    setMoneyStatuses(updated);
    setNewStatusName('');
    handleSaveConfig(deliveryApps, paymentModes, expenseCategories, updated);
  };

  const toggleMoneyStatus = (idx) => {
    const updated = moneyStatuses.map((s, i) =>
      i === idx ? { ...s, isActive: !s.isActive } : s
    );
    setMoneyStatuses(updated);
    handleSaveConfig(deliveryApps, paymentModes, expenseCategories, updated);
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const payload = {
        name: name.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim(),
      };
      const res = await api.put('/auth/account', payload);
      setUser(res.data.data.user);
      bumpDataVersion();
      toast.success('Account details updated');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update account.'));
    } finally {
      setSavingAccount(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error('Please enter your current and new password.');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      await api.put('/auth/account', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowChangePassword(false);
      bumpDataVersion();
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to change password.'));
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Settings</h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Configure delivery apps, payment modes, expense categories, and your account
        </p>
      </div>

      <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs sm:text-sm text-navy-900 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-navy-700 shrink-0 mt-0.5" />
        <span>
          Disabling or adding apps, payment modes, or categories only updates future dropdown options
          and never alters or deletes historical transaction records.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Delivery Apps */}
        <section className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Delivery Apps</h2>
          <form onSubmit={addApp} className="flex gap-2">
            <input
              type="text"
              placeholder="Add app (e.g. Zepto, Blinkit)"
              value={newAppName}
              onChange={(e) => setNewAppName(e.target.value)}
              className="flex-1 min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
            />
            <button
              type="submit"
              disabled={savingConfig}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-navy-800 px-3 text-xs font-medium text-white hover:bg-navy-900"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
          <ul className="divide-y divide-slate-100">
            {deliveryApps.map((app, idx) => (
              <li key={app.name} className="py-2 flex items-center justify-between text-sm">
                <span className={app.isActive ? 'text-slate-900 font-medium' : 'text-slate-400 line-through'}>
                  {app.name}
                </span>
                <button
                  type="button"
                  onClick={() => toggleApp(idx)}
                  className={`px-2.5 py-1 rounded text-xs font-medium border ${
                    app.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {app.isActive ? 'Active' : 'Inactive'}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Expense Categories */}
        <section className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Expense Categories</h2>
          <form onSubmit={addCategory} className="flex gap-2">
            <input
              type="text"
              placeholder="Add category (e.g. Toll, Parking)"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              className="flex-1 min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
            />
            <button
              type="submit"
              disabled={savingConfig}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-navy-800 px-3 text-xs font-medium text-white hover:bg-navy-900"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
          <ul className="divide-y divide-slate-100">
            {expenseCategories.map((cat, idx) => (
              <li key={cat.name} className="py-2 flex items-center justify-between text-sm">
                <span className={cat.isActive ? 'text-slate-900 font-medium' : 'text-slate-400 line-through'}>
                  {cat.name}
                </span>
                <button
                  type="button"
                  onClick={() => toggleCategory(idx)}
                  className={`px-2.5 py-1 rounded text-xs font-medium border ${
                    cat.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {cat.isActive ? 'Active' : 'Inactive'}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Payment Modes */}
        <section className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Payment Modes & Wallets</h2>
          <form onSubmit={addPaymentMode} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              placeholder="Mode name"
              value={newModeName}
              onChange={(e) => setNewModeName(e.target.value)}
              className="sm:col-span-2 min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
            />
            <select
              value={newModePartner}
              onChange={(e) => setNewModePartner(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
            >
              <option value="Yash">Yash</option>
              <option value="Vaibhav">Vaibhav</option>
              <option value="Shadowfax">Shadowfax</option>
              <option value="Porter">Porter</option>
              <option value="Other">Other</option>
            </select>
            <div className="flex gap-1.5">
              <select
                value={newModeChannel}
                onChange={(e) => setNewModeChannel(e.target.value)}
                className="flex-1 min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="App Wallet">App Wallet</option>
                <option value="Other">Other</option>
              </select>
              <button
                type="submit"
                disabled={savingConfig}
                className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-navy-800 px-3 text-xs font-medium text-white hover:bg-navy-900"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
          <ul className="divide-y divide-slate-100">
            {paymentModes.map((m, idx) => (
              <li key={m.name} className="py-2 flex items-center justify-between text-sm">
                <div>
                  <span className={m.isActive ? 'text-slate-900 font-medium' : 'text-slate-400 line-through'}>
                    {m.name}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">
                    ({m.partner} • {m.channel})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleMode(idx)}
                  className={`px-2.5 py-1 rounded text-xs font-medium border ${
                    m.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {m.isActive ? 'Active' : 'Inactive'}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Money Status Options */}
        <section className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Money Status Options</h2>
          <form onSubmit={addMoneyStatus} className="flex gap-2">
            <input
              type="text"
              placeholder="Add status (e.g. Paytm, Wallet)"
              value={newStatusName}
              onChange={(e) => setNewStatusName(e.target.value)}
              className="flex-1 min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
            />
            <select
              value={newStatusColor}
              onChange={(e) => setNewStatusColor(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
            >
              <option value="navy">Navy</option>
              <option value="blue">Blue</option>
              <option value="green">Green</option>
              <option value="red">Red</option>
              <option value="amber">Amber</option>
            </select>
            <button
              type="submit"
              disabled={savingConfig}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-navy-800 px-3 text-xs font-medium text-white hover:bg-navy-900"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
          <ul className="divide-y divide-slate-100">
            {moneyStatuses.map((s, idx) => (
              <li key={s.name} className="py-2 flex items-center justify-between text-sm">
                <span
                  className={`px-2 py-0.5 rounded border text-xs ${getMoneyStatusColorClass(
                    s.name,
                    moneyStatuses
                  )} ${s.isActive ? '' : 'opacity-50 line-through'}`}
                >
                  {s.name}
                </span>
                <button
                  type="button"
                  onClick={() => toggleMoneyStatus(idx)}
                  className={`px-2.5 py-1 rounded text-xs font-medium border ${
                    s.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {s.isActive ? 'Active' : 'Inactive'}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* User Account Settings */}
        <section className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Your Account Settings</h2>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              @{user?.username}
            </span>
          </div>

          <form onSubmit={handleSaveAccount} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Display Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Username (for Login)
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="e.g. yash"
                  className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={savingAccount}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-xs font-medium text-white hover:bg-navy-900 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingAccount ? 'Updating...' : 'Save Account Details'}
              </button>

              <button
                type="button"
                onClick={() => setShowChangePassword((prev) => !prev)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Change Password
              </button>
            </div>
          </form>

          {showChangePassword && (
            <form
              onSubmit={handleChangePassword}
              className="pt-3 border-t border-slate-200 space-y-3 bg-slate-50/70 rounded-lg p-3"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Change Password
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Current Password
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    placeholder="Min 6 characters"
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    placeholder="Re-enter password"
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-1.5 text-xs font-medium text-white hover:bg-navy-900 disabled:opacity-60"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {changingPassword ? 'Changing...' : 'Update Password'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowChangePassword(false);
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                  }}
                  className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {/* Recent Activity & Last Updates by Partner */}
      <section className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-navy-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recent Activity & Last Updates
              </h2>
              <p className="text-xs text-slate-500">
                Tracks what Yash and Vaibhav recently added, edited, deleted, or updated with exact timestamps (IST)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={activityActor}
              onChange={(e) => setActivityActor(e.target.value)}
              aria-label="Filter activity by partner"
              className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
            >
              <option value="all">All Partners</option>
              {users.map((u) => (
                <option key={u._id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={fetchActivity}
              disabled={loadingActivity}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingActivity ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Last Update Summary Cards per Partner */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activityData.lastUpdatesByUser.map((partner) => {
            const isYash = partner.name?.toLowerCase().includes('yash');
            const badgeStyle = ACTION_BADGES[partner.action] || {
              label: 'Activity',
              cls: 'bg-slate-100 text-slate-700 border-slate-200',
            };
            return (
              <div
                key={partner.userId}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md border text-xs font-semibold ${
                        isYash
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : 'bg-purple-50 text-purple-800 border-purple-200'
                      }`}
                    >
                      Last Update: {partner.name}
                    </span>
                    {partner.action && (
                      <span className={`px-1.5 py-0.5 rounded border text-[11px] font-medium ${badgeStyle.cls}`}>
                        {badgeStyle.label}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                    {partner.formattedDateTime || '—'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-800 font-medium">{partner.summary}</p>
                {partner.changes?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {partner.changes.map((c, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded bg-white border border-slate-200 px-2 py-0.5 text-[11px] text-slate-700"
                      >
                        <strong>{c.field}:</strong> {c.from} → {c.to}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Chronological Activity Log */}
        <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
          {loadingActivity ? (
            <CourierInlineLoader label="Checking recent Yash & Vaibhav updates..." compact />
          ) : activityData.activities.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No activity entries yet for this filter. Any new edits, additions, deletions, or settings updates will appear here.
            </div>
          ) : (
            activityData.activities.map((item) => {
              const isYash = item.actorName?.toLowerCase().includes('yash');
              const badgeStyle = ACTION_BADGES[item.action] || {
                label: item.action,
                cls: 'bg-slate-100 text-slate-700 border-slate-200',
              };
              return (
                <div
                  key={item._id}
                  className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 hover:bg-slate-50/70"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                          isYash
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : 'bg-purple-50 text-purple-800 border-purple-200'
                        }`}
                      >
                        {item.actorName}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[11px] font-medium ${badgeStyle.cls}`}>
                        {badgeStyle.label}
                      </span>
                      <span className="text-xs sm:text-sm text-slate-800 font-medium">
                        {item.summary}
                      </span>
                    </div>

                    {item.changes?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pl-0.5">
                        {item.changes.map((c, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                          >
                            <strong>{c.field}:</strong> {c.from} → {c.to}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-500 whitespace-nowrap tabular-nums shrink-0">
                    {item.formattedDateTime}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
