import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ReceiptText,
  Truck,
  Wallet,
  BarChart3,
  Settings,
  LogOut,
  Plus,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import TransactionModal from './TransactionModal';
import ChatBotWidget from './ChatBotWidget';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Transactions', icon: ReceiptText },
  { to: '/app-performance', label: 'App Performance', mobileLabel: 'Apps', icon: Truck },
  { to: '/wallets', label: 'Wallet & Balances', mobileLabel: 'Wallets', icon: Wallet },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-navy-800 text-white flex items-center justify-center font-bold text-sm shrink-0">
              PE
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 leading-tight truncate">
                Porter & Delivery
              </div>
              <div className="text-xs text-slate-500 truncate">Earning Tracker</div>
            </div>
          </div>
        </div>

        <div className="p-3.5">
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-lg bg-navy-800 text-white text-sm font-medium hover:bg-navy-900 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Transaction
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-navy-50 text-navy-800 border border-slate-200/80'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3.5 border-t border-slate-200 bg-slate-50/70">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-full bg-navy-100 text-navy-800 flex items-center justify-center text-xs font-bold shrink-0">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1">
                  {user?.name}
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                </div>
                <div className="text-[11px] text-slate-500 truncate">Admin • Shared Ledger</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Top Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-navy-800 text-white flex items-center justify-center font-bold text-xs shrink-0">
            PE
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">
              Porter & Delivery Tracker
            </div>
            <div className="text-[11px] text-slate-500 truncate">Signed in as {user?.name}</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-navy-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-navy-900"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border ${
                isActive
                  ? 'border-navy-600 bg-navy-50 text-navy-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`
            }
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600"
            aria-label="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-8 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5">
        {NAV_ITEMS.slice(0, 5).map(({ to, label, mobileLabel, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-2 px-1 text-[11px] font-medium ${
                isActive ? 'text-navy-800 bg-slate-50' : 'text-slate-500'
              }`
            }
          >
            <Icon className="w-4 h-4 mb-0.5" />
            <span className="truncate max-w-full">{mobileLabel || label}</span>
          </NavLink>
        ))}
      </nav>

      <TransactionModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
      <ChatBotWidget />
    </div>
  );
}
