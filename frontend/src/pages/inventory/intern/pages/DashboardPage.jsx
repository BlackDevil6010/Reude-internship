import React, { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useCurrency } from '../hooks/useCurrency.js';
import {
  computeDailyStockSeries,
  computeWeeklyStockSeries,
  computeDemandReport
} from '../utils/stockPlanning.js';
import {
  LayoutDashboard,
  Package,
  TrendingUp,
  ShoppingCart,
  FolderKanban,
  Users,
  Layers,
  AlertTriangle,
  Receipt,
  History,
  Settings,
  DollarSign,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  Plus,
  ArrowUpRight,
  Printer
} from 'lucide-react';

export default function DashboardPage({ onNavigate }) {
  const products = useSelector(state => state.products.items || []);
  const categories = useSelector(state => state.products.categories || []);
  const invoices = useSelector(state => state.invoices.items || []);
  const historyLogs = useSelector(state => state.history.logs || []);
  const movements = useSelector(state => state.inventory?.movements || []);
  const {
    dailySnapshots = [],
    salesOrders = [],
    projectRequests = [],
    purchaseRequests = []
  } = useSelector(state => state.planning || {});
  const { format, currencyInfo } = useCurrency();

  const dailySeries = useMemo(
    () => computeDailyStockSeries(products, movements, dailySnapshots, 7),
    [products, movements, dailySnapshots]
  );
  const weeklySeries = useMemo(
    () => computeWeeklyStockSeries(dailySeries, products),
    [dailySeries, products]
  );
  const demandSummary = useMemo(
    () => computeDemandReport(products, salesOrders, projectRequests, purchaseRequests, movements).summary,
    [products, salesOrders, projectRequests, purchaseRequests, movements]
  );
  const todayFlow = dailySeries[dailySeries.length - 1] || { stockIn: 0, stockOut: 0, netChange: 0 };
  const thisWeek = weeklySeries[weeklySeries.length - 1] || { totalIn: 0, totalOut: 0, turnoverPct: 0 };

  // Dynamic Metrics Calculation (Mathematically 100% exact)
  const totalProducts = products.length;
  const totalCategories = categories.length;
  const totalStockUnits = products.reduce((acc, p) => acc + Number(p.stock !== undefined ? p.stock : (p.quantity || 0)), 0);
  const totalValuation = products.reduce((acc, p) => {
    const qty = Number(p.stock !== undefined ? p.stock : (p.quantity || 0));
    return acc + (qty * Number(p.price || 0));
  }, 0);

  const lowStockItems = products.filter(p => {
    const qty = Number(p.stock !== undefined ? p.stock : (p.quantity || 0));
    const reorder = Number(p.reorderLevel || 5);
    return qty <= reorder && qty > 0;
  });

  const outOfStockItems = products.filter(p => {
    const qty = Number(p.stock !== undefined ? p.stock : (p.quantity || 0));
    return qty <= 0;
  });

  const totalInvoiced = invoices.reduce((acc, inv) => {
    const val = Number(inv.total !== undefined && inv.total !== null ? inv.total : inv.totalAmount);
    return acc + (isNaN(val) ? 0 : val);
  }, 0);

  const recentActivities = [...historyLogs].slice(0, 6);

  return (
    <div className="space-y-6 animate-in fade-in duration-150">

      {/* Hero Welcome Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Inventory &amp; Operations Dashboard
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
            Real-time management system tracking warehouse stock, categories, commercial billing, and audit logs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Receipt className="w-4 h-4 text-[#FF6A00]" />
            <span>Invoices ({invoices.length})</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
            title="Print or Save as PDF"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Print Report</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="px-4 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#e55f00] text-white rounded-xl flex items-center gap-1.5 shadow-sm hover:shadow transition-all active:scale-95 cursor-pointer"
          >
            <Package className="w-4 h-4" />
            <span>Manage Catalog ({totalProducts})</span>
          </button>
        </div>
      </div>

      {/* Dynamic KPI Cards (100% Mathematically Exact) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* KPI 1: Inventory Valuation */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Inventory Value</span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2 font-mono tabular-nums truncate" title={format(totalValuation)}>
            {format(totalValuation)}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-2">
            <span className="font-semibold text-slate-800 dark:text-slate-200">{totalStockUnits.toLocaleString()}</span> units in stock
          </div>
        </div>

        {/* KPI 2: Total SKUs & Categories */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Catalog &amp; Categories</span>
            <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2 font-mono tabular-nums">
            {totalProducts} <span className="text-sm font-normal text-slate-500">Products</span>
          </p>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-2">
            <span className="font-semibold text-slate-800 dark:text-slate-200">{totalCategories}</span> active categories
          </div>
        </div>

        {/* KPI 3: Commercial Invoices & Billing */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Invoices &amp; Billing</span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2 font-mono tabular-nums truncate" title={format(totalInvoiced)}>
            {format(totalInvoiced)}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-2">
            <span>Recorded <strong className="text-slate-800 dark:text-slate-200 font-semibold">{invoices.length}</strong> commercial invoices</span>
          </div>
        </div>

        {/* KPI 4: Stock Health Alerts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Restock Alerts</span>
            <div className={`p-2 rounded-xl ${outOfStockItems.length > 0 ? 'bg-red-50 dark:bg-red-950/60 text-red-600' : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600'}`}>
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono">
              {lowStockItems.length + outOfStockItems.length}
            </span>
            <span className="text-xs text-slate-400">Threshold Deficits</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-2">
            <span className="text-red-500 font-semibold">{outOfStockItems.length} out of stock</span>
            <span>·</span>
            <span className="text-amber-500 font-semibold">{lowStockItems.length} low stock</span>
          </div>
        </div>

      </div>

      {/* Connected Team Planning Snapshot */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#FF6A00]" />
              Daily, Weekly &amp; Demand Stock (Sales + Projects)
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Live cross-team demand and replenishment pulse linked to Sales fulfillment and Project material requests
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('planning')}
            className="text-xs font-semibold text-[#FF6A00] hover:underline flex items-center gap-1 cursor-pointer self-start sm:self-auto"
          >
            <span>Open Planning Hub</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Daily Net Flow</div>
            <div className={`text-lg font-bold font-mono mt-1 ${todayFlow.netChange >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
              {todayFlow.netChange >= 0 ? `+${todayFlow.netChange}` : todayFlow.netChange}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">+{todayFlow.stockIn} in / -{todayFlow.stockOut} out</div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Weekly Outflow</div>
            <div className="text-lg font-bold font-mono mt-1 text-slate-900 dark:text-white">{thisWeek.totalOut}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">{thisWeek.turnoverPct}% turnover rate</div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Team Demand</div>
            <div className="text-lg font-bold font-mono mt-1 text-blue-600">{demandSummary.totalActiveDemand}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Sales: {demandSummary.totalSalesDemand} · Proj: {demandSummary.totalProjectDemand}</div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Shortfall SKUs</div>
            <div className={`text-lg font-bold font-mono mt-1 ${demandSummary.shortfallSkuCount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
              {demandSummary.shortfallSkuCount}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">{demandSummary.totalShortfallUnits} units gap</div>
          </div>
        </div>
      </div>

      {/* Navigation Quick Cards to All Modules */}
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono mb-3">
          Management Sections
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div
            onClick={() => onNavigate('inventory')}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#FF6A00] transition-all cursor-pointer shadow-xs group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-[#FF6A00]"><Package className="w-5 h-5" /></div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#FF6A00] group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Inventory</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Manage SKUs, stock levels, reservations, and adjustments.</p>
          </div>

          <div
            onClick={() => onNavigate('planning')}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 transition-all cursor-pointer shadow-xs group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600"><TrendingUp className="w-5 h-5" /></div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-500 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Stock Reports</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Daily snapshots, weekly velocity, and MRP demand shortfalls.</p>
          </div>

          <div
            onClick={() => onNavigate('sales-connect')}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-all cursor-pointer shadow-xs group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600"><ShoppingCart className="w-5 h-5" /></div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-500 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Sales Team</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Customer orders, demand forecasts, ATP check, and Sales chat.</p>
          </div>

          <div
            onClick={() => onNavigate('project-connect')}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-500 transition-all cursor-pointer shadow-xs group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600"><FolderKanban className="w-5 h-5" /></div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-purple-500 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Project Team</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Project material &amp; buy lists, readiness bars, and Project chat.</p>
          </div>

          <div
            onClick={() => onNavigate('team-hub')}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 transition-all cursor-pointer shadow-xs group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600"><Users className="w-5 h-5" /></div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">3-Team Hub</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Combined MRP buy list, GRN receiving, and unified 3-team feed.</p>
          </div>

          <div
            onClick={() => onNavigate('invoices')}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-500 transition-all cursor-pointer shadow-xs group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"><Receipt className="w-5 h-5" /></div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Invoices</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Commercial billing, payment status, print &amp; export.</p>
          </div>
        </div>
      </div>

      {/* Two Column Section: Recent Activities & Critical Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Column 1: Recent Activity Audit Stream */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#FF6A00]" />
                Recent Inventory Activities
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Real-time chronological events recorded in database
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs text-[#FF6A00] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>View Audit Log</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2">
            {recentActivities.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                No recent activity logged yet. Real-time actions will appear here.
              </div>
            ) : (
              recentActivities.map(log => {
                const timeStr = log.time || (log.created_at ? new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
                const dateStr = log.date || (log.created_at ? String(log.created_at).split('T')[0] : '');
                return (
                <div key={log.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {log.title || log.action}
                      </span>
                      {(log.entityId || log.entity_id) && (
                        <span className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500">
                          {log.entityId || log.entity_id}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 line-clamp-1">
                      {log.description}
                    </p>
                  </div>
                  <div className="text-right whitespace-nowrap text-[11px] text-slate-400 shrink-0">
                    <div className="font-medium text-slate-600 dark:text-slate-300">{timeStr}</div>
                    <div>{dateStr}</div>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>

        {/* Column 2: Critical Stock Watchlist */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Critical &amp; Low Stock Watchlist
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Items requiring purchase orders or stock replenishment
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs text-[#FF6A00] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>View Inventory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2">
            {lowStockItems.length === 0 && outOfStockItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <span>All catalog products satisfy their minimum safety threshold.</span>
              </div>
            ) : (
              [...outOfStockItems, ...lowStockItems].slice(0, 5).map(prod => {
                const qty = Number(prod.stock !== undefined ? prod.stock : (prod.quantity || 0));
                const reorder = Number(prod.reorderLevel || 5);
                const isOut = qty <= 0;

                return (
                  <div key={prod.id} className="py-3 flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{prod.sku || prod.id}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{prod.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Category: {prod.category || 'General'} · Threshold: {reorder} {prod.unit || 'units'}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className={`font-mono font-bold ${isOut ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
                        {qty} {prod.unit || 'units'}
                      </div>
                      <span className={`text-[10px] font-semibold uppercase ${isOut ? 'text-red-500' : 'text-amber-500'}`}>
                        {isOut ? 'Out of Stock' : 'Low Stock'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
