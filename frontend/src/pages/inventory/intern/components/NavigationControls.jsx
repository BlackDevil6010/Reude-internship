import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCw, Home, ChevronRight, Lock, Database } from 'lucide-react';

export default function NavigationControls({
  activeModule,
  onNavigate,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  moduleLabels = {
    overview: 'Dashboard Overview',
    items: 'Items Catalog',
    'stock-in': 'Stock Inward (Receiving)',
    'stock-out': 'Stock Outward (Dispatch)',
    ledger: 'Audit Ledger',
    alerts: 'Stock Alerts'
  }
}) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSynced, setLastSynced] = useState(new Date().toLocaleTimeString());

  const handleRefresh = () => {
    setIsRefreshing(true);
    setLastSynced(new Date().toLocaleTimeString());
    setTimeout(() => setIsRefreshing(false), 300);
  };

  const currentLabel = moduleLabels[activeModule] || activeModule;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5 px-3 sm:px-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs mb-5 transition-colors">
      {/* Real Website Browser Navigation Bar (Back, Forward, Refresh, Home) */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onBack}
          disabled={!canGoBack}
          aria-label="Navigate back"
          title={canGoBack ? "Go back to previous screen" : "No previous screen in history"}
          className={`p-1.5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
            canGoBack
              ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95'
              : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onForward}
          disabled={!canGoForward}
          aria-label="Navigate forward"
          title={canGoForward ? "Go forward" : "No forward history"}
          className={`p-1.5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
            canGoForward
              ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95'
              : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
          }`}
        >
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleRefresh}
          aria-label="Refresh view and sync data"
          title="Reload state & sync real-time store"
          className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-colors cursor-pointer"
        >
          <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#FF6A00]' : ''}`} />
        </button>

        <div className="h-4 w-[1px] bg-slate-200 dark:bg-slate-800 mx-1" />

        <button
          type="button"
          onClick={() => onNavigate('overview')}
          title="Go to Dashboard"
          className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
        >
          <Home className="w-3.5 h-3.5 text-[#FF6A00]" />
          <span className="hidden md:inline">Dashboard</span>
        </button>
      </div>

      {/* Breadcrumb Trail */}
      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 overflow-x-auto">
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="hover:text-[#FF6A00] dark:hover:text-[#FF6A00] transition-colors cursor-pointer font-medium"
        >
          REUDE Inventory
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
          {currentLabel}
        </span>

        <span className="text-slate-300 dark:text-slate-700 mx-1">|</span>
        <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">
          Sync: {lastSynced}
        </span>
      </div>

      {/* Real-time Persistence & Confidential badge */}
      <div className="flex items-center gap-2 text-xs">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/50">
          <Database className="w-3 h-3 text-emerald-500" />
          <span className="text-[11px] font-semibold">Real-Time Store</span>
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
          <Lock className="w-3 h-3 text-[#FF6A00]" />
          <span className="text-[11px] font-medium hidden sm:inline">Confidential</span>
        </div>
      </div>
    </div>
  );
}
