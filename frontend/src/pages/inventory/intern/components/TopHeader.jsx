import React from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import CurrencySelector from './CurrencySelector.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../../../../context/AuthContext.jsx';
import {
  Menu,
  Sun,
  Moon,
  Bell,
  Plus,
  Receipt,
  ChevronRight,
  Shield,
  User,
  LogOut,
  KeyRound
} from 'lucide-react';

const SECTION_TITLES = {
  dashboard: 'Dashboard',
  inventory: 'Inventory',
  planning: 'Stock Reports',
  'sales-connect': 'Sales Team',
  'project-connect': 'Project Team',
  'team-hub': '3-Team Hub',
  categories: 'Categories',
  invoices: 'Invoices',
  history: 'Audit Log',
  settings: 'Settings'
};

export default function TopHeader({
  activeSection,
  onNavigate,
  onOpenMobile,
  onQuickAddProduct,
  onQuickCreateInvoice,
  onChangePassword
}) {
  const { isDark, toggleTheme } = useTheme();
  const { user, isAuthenticated, isSuperAdmin, userDepartments, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };
  const products = useSelector(state => state.products.items || []);
  const settings = useSelector(state => state.settings || {});
  const lowStockCount = products.filter(p => Number(p.stock || p.quantity) <= Number(p.reorderLevel)).length;

  const currentTitle = SECTION_TITLES[activeSection] || activeSection;

  return (
    <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-4">
        
        {/* Left: Mobile Menu Button & Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobile}
            className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Breadcrumb Path */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 overflow-hidden">
            <span
              onClick={() => onNavigate('dashboard')}
              className="hover:text-[#FF6A00] transition-colors cursor-pointer font-medium hidden sm:inline"
            >
              REUDE
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:inline" />
            <h1 className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate">
              {currentTitle}
            </h1>
          </div>
        </div>

        {/* Right Actions: Quick Actions, Role Badge, Currency, Theme, Notifications, User */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          
          {/* Active Role Indicator Badge */}
          <div
            onClick={() => onNavigate('settings')}
            className="hidden md:flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
            title="System Administrator Profile"
          >
            <Shield className="w-3.5 h-3.5 text-[#FF6A00]" />
            <span>Role: <strong className="text-slate-900 dark:text-white">{isSuperAdmin ? 'Super Admin' : (userDepartments[0] || 'Admin')}</strong></span>
          </div>

          {/* Quick Action Button */}
          {activeSection === 'invoices' ? (
            <button
              type="button"
              onClick={onQuickCreateInvoice}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FF6A00] hover:bg-[#ea580c] text-white rounded-lg shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>+ Create Invoice</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onQuickAddProduct}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FF6A00] hover:bg-[#ea580c] text-white rounded-lg shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Add Product</span>
            </button>
          )}

          {/* Global Currency Selector */}
          <CurrencySelector />

          {/* Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label="Toggle theme"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-600" />
            )}
          </button>

          {/* Low Stock Notification Bell */}
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="relative p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title={lowStockCount > 0 ? `${lowStockCount} items need restock` : "No system alerts"}
          >
            <Bell className="w-4 h-4" />
            {lowStockCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-amber-500 rounded-full animate-ping" />
            )}
          </button>

          {/* User Profile Pill */}
          <div
            onClick={() => onNavigate('settings')}
            className="hidden lg:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800 cursor-pointer group"
            title="Account Settings"
          >
            <div className="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-950/60 text-[#FF6A00] flex items-center justify-center font-bold text-xs">
              <User className="w-4 h-4" />
            </div>
            <div className="flex flex-col text-left leading-tight">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-[#FF6A00] transition-colors">
                {user?.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : (user?.email || settings?.profile?.userName || 'Admin User')}
              </span>
              <span className="text-[10px] text-slate-400">
                {user?.email || settings?.profile?.userRole || 'Lead Engineer'}
              </span>
            </div>
          </div>

          {isAuthenticated && (
            <div className="flex items-center gap-1 pl-1 border-l border-slate-200 dark:border-slate-800">
              {onChangePassword && (
                <button
                  type="button"
                  onClick={onChangePassword}
                  className="p-2 rounded-lg text-slate-500 hover:text-[#FF6A00] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Change Password"
                  aria-label="Change Password"
                >
                  <KeyRound className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

        </div>

      </div>
    </header>
  );
}
