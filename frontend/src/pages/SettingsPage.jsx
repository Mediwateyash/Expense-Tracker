import { useEffect, useState } from 'react';
import { Plus, Save, ShieldCheck, Info } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getMoneyStatusColorClass } from '../utils/format';

export default function SettingsPage() {
  const { user, setUser, settings, refreshSettings, bumpDataVersion } = useAuth();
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
  const [email, setEmail] = useState(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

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
      const payload = { name: name.trim(), email: email.trim() };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await api.put('/auth/account', payload);
      setUser(res.data.data.user);
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Account settings updated');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update account.'));
    } finally {
      setSavingAccount(false);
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
        <section className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Your Account Settings</h2>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              @{user?.username}
            </span>
          </div>
          <form onSubmit={handleSaveAccount} className="space-y-3">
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Password (if changing)
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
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
                  placeholder="Min 6 characters"
                  className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingAccount}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-xs font-medium text-white hover:bg-navy-900 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingAccount ? 'Updating...' : 'Save Account Changes'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
