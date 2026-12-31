import React, { useMemo, useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { fetchHistory } from '../redux/slices/historySlice.js';
import {
  captureDailySnapshot,
  addPurchaseRequest,
  addTeamMessage,
  postTeamHubMessage,
  syncPlanningFromServer
} from '../redux/slices/planningSlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import {
  computeDailyStockSeries,
  computeWeeklyStockSeries,
  computeDemandReport,
  getProductOnHand,
  getProductReserved,
  exportToCsv,
  toDateKey
} from '../utils/stockPlanning.js';
import {
  CalendarDays,
  CalendarRange,
  TrendingUp,
  ShoppingCart,
  FolderKanban,
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Camera,
  Search,
  Send,
  X,
  ArrowRight,
  Users
} from 'lucide-react';

const URGENCY_BADGES = {
  CRITICAL: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
  HIGH: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  MEDIUM: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  HEALTHY: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
};

function MiniBarChart({ data, labelKey, inKey, outKey, height = 180 }) {
  const maxVal = Math.max(
    1,
    ...data.map(d => Math.max(Number(d[inKey] || 0), Number(d[outKey] || 0)))
  );

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="flex items-end justify-between gap-2 min-w-[420px]" style={{ height }}>
        {data.map((item, idx) => {
          const inVal = Number(item[inKey] || 0);
          const outVal = Number(item[outKey] || 0);
          const inPct = Math.round((inVal / maxVal) * 100);
          const outPct = Math.round((outVal / maxVal) * 100);

          return (
            <div key={`${item[labelKey]}-${idx}`} className="flex-1 flex flex-col items-center justify-end h-full group min-w-[26px]">
              <div className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-mono bg-slate-900 text-white px-1.5 py-0.5 rounded mb-1 whitespace-nowrap pointer-events-none">
                +{inVal} / -{outVal}
              </div>
              <div className="w-full flex items-end justify-center gap-0.5 flex-1">
                <div
                  className="w-2.5 sm:w-3 bg-emerald-500/85 hover:bg-emerald-500 rounded-t transition-all duration-300"
                  style={{ height: `${Math.max(inVal > 0 ? 6 : 2, inPct)}%` }}
                  title={`Stock In: ${inVal}`}
                />
                <div
                  className="w-2.5 sm:w-3 bg-[#FF6A00]/85 hover:bg-[#FF6A00] rounded-t transition-all duration-300"
                  style={{ height: `${Math.max(outVal > 0 ? 6 : 2, outPct)}%` }}
                  title={`Stock Out: ${outVal}`}
                />
              </div>
              <span className="text-[10px] text-slate-400 font-mono mt-1.5 truncate max-w-full">
                {item[labelKey]}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-end gap-4 mt-3 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
          Stock In
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#FF6A00]" />
          Stock Out
        </span>
      </div>
    </div>
  );
}

export default function StockPlanningPage({ onNavigate }) {
  const dispatch = useDispatch();
  const { format } = useCurrency();

  const products = useSelector(state => state.products.items || []);
  const movements = useSelector(state => state.inventory.movements || []);
  const settings = useSelector(state => state.settings || {});
  const {
    dailySnapshots = [],
    salesOrders = [],
    projectRequests = [],
    purchaseRequests = [],
    syncStatus = 'idle'
  } = useSelector(state => state.planning || {});

  // Focused 3-tab report view (Sales & Project queues live exclusively in their dedicated Team Connect tabs)
  const [activeTab, setActiveTab] = useState('daily'); // 'daily' | 'weekly' | 'demand'
  const [searchQuery, setSearchQuery] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('ALL');
  const [dailyRange, setDailyRange] = useState(14);
  const [toast, setToast] = useState(null);
  const [prModalItem, setPrModalItem] = useState(null);
  const [prForm, setPrForm] = useState({ quantity: 1, estimatedCost: 0, justification: '' });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const dailySeries = useMemo(
    () => computeDailyStockSeries(products, movements, dailySnapshots, dailyRange),
    [products, movements, dailySnapshots, dailyRange]
  );

  const weeklySeries = useMemo(
    () => computeWeeklyStockSeries(
      computeDailyStockSeries(products, movements, dailySnapshots, 42),
      products
    ),
    [products, movements, dailySnapshots]
  );

  const demandReport = useMemo(
    () => computeDemandReport(products, salesOrders, projectRequests, purchaseRequests, movements),
    [products, salesOrders, projectRequests, purchaseRequests, movements]
  );

  const todayEntry = dailySeries[dailySeries.length - 1] || {
    stockIn: 0, stockOut: 0, netChange: 0
  };
  const currentWeek = weeklySeries[weeklySeries.length - 1] || {
    totalIn: 0, totalOut: 0, avgDailyOut: 0, turnoverPct: 0, shortLabel: 'W--'
  };
  const prevWeek = weeklySeries[weeklySeries.length - 2] || { totalOut: 0 };

  const totalOnHand = useMemo(() => products.reduce((s, p) => s + getProductOnHand(p), 0), [products]);
  const totalReserved = useMemo(() => products.reduce((s, p) => s + getProductReserved(p), 0), [products]);
  const totalAvailable = Math.max(0, totalOnHand - totalReserved);

  const filteredDemandRows = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return demandReport.rows.filter(r => {
      const matchText = !q || r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
      const matchUrgency = urgencyFilter === 'ALL' || r.urgency === urgencyFilter;
      return matchText && matchUrgency;
    });
  }, [demandReport.rows, searchQuery, urgencyFilter]);

  useEffect(() => {
    dispatch(syncPlanningFromServer());
  }, [dispatch]);

  const handleCaptureSnapshot = async () => {
    const todayKey = toDateKey();
    try {
      await dispatch(captureDailySnapshot({
        date: todayKey,
        totalOnHand,
        totalReserved,
        totalAvailable,
        stockIn: todayEntry.stockIn,
        stockOut: todayEntry.stockOut,
        notes: `Daily snapshot: ${products.length} SKUs tracked`,
        capturedBy: settings?.profile?.userName || 'Inventory Lead'
      })).unwrap();
      dispatch(fetchHistory());
      showToast(`Captured daily snapshot for ${todayKey}.`);
    } catch (err) {
      showToast(typeof err === 'string' ? err : err?.message || 'Failed to capture snapshot.', 'error');
    }
  };

  const handleSyncBackend = async () => {
    const result = await dispatch(syncPlanningFromServer());
    if (syncPlanningFromServer.fulfilled.match(result)) {
      showToast('Synced planning data from server.');
    } else {
      showToast('Server API offline — failed to sync planning data.', 'warning');
    }
  };

  const openRaisePRModal = (row) => {
    const qty = Math.max(1, row.recommendedReorder || row.shortfall || row.reorderLevel || 10);
    setPrModalItem(row);
    setPrForm({
      quantity: qty,
      estimatedCost: Number((qty * (row.unitCost || row.unitPrice || 0)).toFixed(2)),
      justification: `MRP demand alert for ${row.sku}: Sales (${row.salesDemand}) + Projects (${row.projectDemand}) vs Available (${row.available}).`
    });
  };

  const handleSubmitPR = async (e) => {
    e.preventDefault();
    if (!prModalItem) return;
    const qty = Math.max(1, Number(prForm.quantity) || 1);
    try {
      await dispatch(addPurchaseRequest({
        productId: prModalItem.productId,
        sku: prModalItem.sku,
        productName: prModalItem.name,
        quantity: qty,
        estimatedCost: Math.max(0, Number(prForm.estimatedCost) || 0),
        source: 'DEMAND_REPORT',
        justification: prForm.justification,
        requestedBy: settings?.profile?.userName || 'Inventory Team'
      })).unwrap();

      dispatch(postTeamHubMessage({
        channel: 'PROCUREMENT',
        senderDept: 'INVENTORY',
        senderName: settings?.profile?.userName || 'Inventory Lead',
        sku: prModalItem.sku,
        priority: prModalItem.urgency === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
        subject: `Buy Request Raised: ${qty} x ${prModalItem.sku}`,
        body: prForm.justification
      })).catch(() => {
        dispatch(addTeamMessage({
          channel: 'PROCUREMENT',
          senderDept: 'INVENTORY',
          senderName: settings?.profile?.userName || 'Inventory Lead',
          sku: prModalItem.sku,
          priority: prModalItem.urgency === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          subject: `Buy Request Raised: ${qty} x ${prModalItem.sku}`,
          body: prForm.justification
        }));
      });

      dispatch(fetchHistory());
      setPrModalItem(null);
      showToast(`PR created for ${prModalItem.sku} — track & receive GRN in 3-Team Hub.`);
    } catch (err) {
      showToast(typeof err === 'string' ? err : err?.message || 'Failed to create purchase request.', 'error');
    }
  };

  const handleExportCurrentTab = () => {
    if (activeTab === 'daily') {
      exportToCsv(
        'reude-daily-stock.csv',
        ['Date', 'Opening', 'Stock In', 'Stock Out', 'Sales Out', 'Project Out', 'Net', 'Reserved', 'Available', 'Closing', 'Snapshot'],
        dailySeries.map(d => [d.date, d.openingStock, d.stockIn, d.stockOut, d.salesOut, d.projectOut, d.netChange, d.reserved, d.available, d.closingStock, d.snapshotCaptured ? 'Yes' : 'Auto'])
      );
    } else if (activeTab === 'weekly') {
      exportToCsv(
        'reude-weekly-stock.csv',
        ['Week', 'Start', 'End', 'Opening', 'Total In', 'Total Out', 'Sales Out', 'Project Out', 'Net', 'Closing', 'Avg Daily Out', 'Turnover %'],
        weeklySeries.map(w => [w.weekKey, w.startDate, w.endDate, w.openingStock, w.totalIn, w.totalOut, w.salesOut, w.projectOut, w.netChange, w.closingStock, w.avgDailyOut, w.turnoverPct])
      );
    } else {
      exportToCsv(
        'reude-demand-mrp.csv',
        ['SKU', 'Name', 'On Hand', 'Reserved', 'Available', 'Sales Demand', 'Project Demand', 'Total Demand', 'Incoming PR', 'Shortfall', 'Recommended Buy', 'Urgency'],
        demandReport.rows.map(r => [r.sku, r.name, r.onHand, r.reserved, r.available, r.salesDemand, r.projectDemand, r.totalDemand, r.incomingPR, r.shortfall, r.recommendedReorder, r.urgency])
      );
    }
    showToast(`Exported ${activeTab} report to CSV.`);
  };

  const tabs = [
    { id: 'daily', label: 'Daily Stock', icon: CalendarDays, badge: null },
    { id: 'weekly', label: 'Weekly Stock', icon: CalendarRange, badge: weeklySeries.length },
    { id: 'demand', label: 'Demand & MRP', icon: TrendingUp, badge: demandReport.summary.shortfallSkuCount > 0 ? `${demandReport.summary.shortfallSkuCount} short` : null, alert: demandReport.summary.shortfallSkuCount > 0 }
  ];

  const weeklyDelta = currentWeek.totalOut - prevWeek.totalOut;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-red-600 text-white border-red-700' : toast.type === 'warning' ? 'bg-amber-500 text-white border-amber-600' : 'bg-slate-900 text-white border-slate-700 dark:bg-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Stock Reports &amp; Demand Analysis
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Daily snapshots, weekly velocity trends, and combined Sales + Project MRP shortfalls. Manage team orders and chats in <strong>Team Connect</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleSyncBackend}
            className="px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin text-[#FF6A00]' : ''}`} />
            <span>{syncStatus === 'connected' ? 'Synced' : 'Sync API'}</span>
          </button>
          <button
            type="button"
            onClick={handleCaptureSnapshot}
            className="px-3.5 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#e55f00] text-white rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Save Daily Snapshot</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Today's Flow</span>
            <CalendarDays className="w-4 h-4 text-emerald-500" />
          </div>
          <p className={`text-2xl font-bold mt-2 font-mono tabular-nums ${todayEntry.netChange >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
            {todayEntry.netChange >= 0 ? `+${todayEntry.netChange}` : todayEntry.netChange} <span className="text-xs font-normal text-slate-400">net</span>
          </p>
          <div className="text-xs text-slate-500 mt-1.5">+{todayEntry.stockIn} in · -{todayEntry.stockOut} out · {totalAvailable} avail</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Weekly Velocity</span>
            <CalendarRange className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            {currentWeek.totalOut} <span className="text-xs font-normal text-slate-400">out ({currentWeek.shortLabel})</span>
          </p>
          <div className="text-xs text-slate-500 mt-1.5">
            {currentWeek.turnoverPct}% turnover · <span className={weeklyDelta > 0 ? 'text-amber-600 font-semibold' : 'text-emerald-600 font-semibold'}>{weeklyDelta >= 0 ? `+${weeklyDelta}` : weeklyDelta} vs prev wk</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Combined Demand</span>
            <TrendingUp className="w-4 h-4 text-[#FF6A00]" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            {demandReport.summary.totalActiveDemand} <span className="text-xs font-normal text-slate-400">units</span>
          </p>
          <div className="text-xs text-slate-500 mt-1.5">Sales: {demandReport.summary.totalSalesDemand} · Projects: {demandReport.summary.totalProjectDemand}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">MRP Shortfalls</span>
            <AlertTriangle className={`w-4 h-4 ${demandReport.summary.shortfallSkuCount > 0 ? 'text-red-500' : 'text-emerald-500'}`} />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono tabular-nums">
            {demandReport.summary.shortfallSkuCount} <span className="text-xs font-normal text-slate-400">SKUs short</span>
          </p>
          <div className="text-xs text-slate-500 mt-1.5">{demandReport.summary.totalShortfallUnits} units gap · {demandReport.summary.totalIncomingPR} incoming PR</div>
        </div>
      </div>

      {/* Focused 3-Tab Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#FF6A00] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== null && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                    isActive
                      ? 'bg-white/25 text-white'
                      : tab.alert
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'daily' && (
            <select value={dailyRange} onChange={e => setDailyRange(Number(e.target.value))} className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
              <option value={7}>Last 7 Days</option>
              <option value={14}>Last 14 Days</option>
              <option value={30}>Last 30 Days</option>
            </select>
          )}

          {activeTab === 'demand' && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search SKU..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl w-44"
                />
              </div>
              <select value={urgencyFilter} onChange={e => setUrgencyFilter(e.target.value)} className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                <option value="ALL">All Urgencies</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="HEALTHY">Healthy</option>
              </select>
            </>
          )}

          <button
            type="button"
            onClick={handleExportCurrentTab}
            className="px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* DAILY STOCK */}
      {activeTab === 'daily' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Daily Stock Movement ({dailyRange} Days)</h2>
                <p className="text-[11px] text-slate-400">On Hand: {totalOnHand} · Reserved: {totalReserved} · Available: {totalAvailable}</p>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">{dailySnapshots.length} saved snapshots</span>
            </div>
            <MiniBarChart data={dailySeries} labelKey="label" inKey="stockIn" outKey="stockOut" />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Opening</th>
                    <th className="px-4 py-3 text-right">In</th>
                    <th className="px-4 py-3 text-right">Out</th>
                    <th className="px-4 py-3 text-right">Sales</th>
                    <th className="px-4 py-3 text-right">Projects</th>
                    <th className="px-4 py-3 text-right">Net</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Closing</th>
                    <th className="px-4 py-3">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {[...dailySeries].reverse().map(day => (
                    <tr key={day.date} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-sans font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {day.date} <span className="text-[10px] font-normal text-slate-400">({day.weekday})</span>
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-300">{day.openingStock}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-600 font-semibold">{day.stockIn > 0 ? `+${day.stockIn}` : '0'}</td>
                      <td className="px-4 py-2.5 text-right text-[#FF6A00] font-semibold">{day.stockOut > 0 ? `-${day.stockOut}` : '0'}</td>
                      <td className="px-4 py-2.5 text-right text-blue-600">{day.salesOut}</td>
                      <td className="px-4 py-2.5 text-right text-purple-600">{day.projectOut}</td>
                      <td className={`px-4 py-2.5 text-right font-bold ${day.netChange > 0 ? 'text-emerald-600' : day.netChange < 0 ? 'text-red-500' : 'text-slate-400'}`}>
                        {day.netChange > 0 ? `+${day.netChange}` : day.netChange}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-600 font-semibold">{day.available}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 dark:text-white">{day.closingStock}</td>
                      <td className="px-4 py-2.5 font-sans">
                        {day.snapshotCaptured ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">Snapshot</span>
                        ) : (
                          <span className="text-[10px] text-slate-400">Auto</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* WEEKLY STOCK */}
      {activeTab === 'weekly' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Weekly Stock Rollup (6 Weeks)</h2>
                <p className="text-[11px] text-slate-400">Replenishment vs Sales &amp; Project consumption</p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold">Burn: {currentWeek.avgDailyOut}/day</span>
                <span className="px-2.5 py-1 rounded-lg bg-orange-50 text-[#FF6A00] dark:bg-orange-950/60 font-semibold">Turnover: {currentWeek.turnoverPct}%</span>
              </div>
            </div>
            <MiniBarChart data={weeklySeries} labelKey="shortLabel" inKey="totalIn" outKey="totalOut" height={190} />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Week</th>
                    <th className="px-4 py-3 text-right">Opening</th>
                    <th className="px-4 py-3 text-right">In</th>
                    <th className="px-4 py-3 text-right">Out</th>
                    <th className="px-4 py-3 text-right">Sales</th>
                    <th className="px-4 py-3 text-right">Projects</th>
                    <th className="px-4 py-3 text-right">Net</th>
                    <th className="px-4 py-3 text-right">Closing</th>
                    <th className="px-4 py-3 text-right">Turnover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {[...weeklySeries].reverse().map(w => (
                    <tr key={w.weekKey} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-sans font-semibold text-slate-900 dark:text-white whitespace-nowrap">{w.label}</td>
                      <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">{w.openingStock}</td>
                      <td className="px-4 py-3 text-right text-emerald-600 font-semibold">+{w.totalIn}</td>
                      <td className="px-4 py-3 text-right text-[#FF6A00] font-semibold">-{w.totalOut}</td>
                      <td className="px-4 py-3 text-right text-blue-600">{w.salesOut}</td>
                      <td className="px-4 py-3 text-right text-purple-600">{w.projectOut}</td>
                      <td className={`px-4 py-3 text-right font-bold ${w.netChange >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                        {w.netChange >= 0 ? `+${w.netChange}` : w.netChange}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-white">{w.closingStock}</td>
                      <td className="px-4 py-3 text-right font-semibold text-blue-600">{w.turnoverPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DEMAND & MRP */}
      {activeTab === 'demand' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              Need to submit Sales orders, Project material requests, or approve/receive Purchase Orders?
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => onNavigate('sales-connect')} className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer">
                <ShoppingCart className="w-3.5 h-3.5" /> Sales Team
              </button>
              <span className="text-slate-300">·</span>
              <button type="button" onClick={() => onNavigate('project-connect')} className="font-semibold text-purple-600 hover:underline inline-flex items-center gap-1 cursor-pointer">
                <FolderKanban className="w-3.5 h-3.5" /> Project Team
              </button>
              <span className="text-slate-300">·</span>
              <button type="button" onClick={() => onNavigate('team-hub')} className="font-semibold text-[#FF6A00] hover:underline inline-flex items-center gap-1 cursor-pointer">
                <Users className="w-3.5 h-3.5" /> Buy &amp; Receive GRN <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">SKU / Product</th>
                    <th className="px-4 py-3 text-right">On Hand</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Sales</th>
                    <th className="px-4 py-3 text-right">Projects</th>
                    <th className="px-4 py-3 text-right">Shortfall</th>
                    <th className="px-4 py-3 text-right">Rec. Buy</th>
                    <th className="px-4 py-3 text-right">Cover</th>
                    <th className="px-4 py-3">Urgency</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDemandRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                        {products.length === 0 ? 'Add products in Inventory to start tracking demand.' : 'No SKUs match your filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredDemandRows.map(row => (
                      <tr key={row.sku} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-slate-900 dark:text-white">{row.sku}</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[180px]">{row.name}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono">{row.onHand}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-600">{row.available}</td>
                        <td className="px-4 py-3 text-right font-mono text-blue-600 font-semibold">{row.salesDemand}</td>
                        <td className="px-4 py-3 text-right font-mono text-purple-600 font-semibold">{row.projectDemand}</td>
                        <td className={`px-4 py-3 text-right font-mono font-bold ${row.shortfall > 0 ? 'text-red-600' : 'text-slate-400'}`}>{row.shortfall}</td>
                        <td className="px-4 py-3 text-right font-mono">
                          <span className="font-bold text-[#FF6A00]">{row.recommendedReorder}</span>
                          {row.incomingPR > 0 && <div className="text-[10px] text-emerald-600">+{row.incomingPR} PR</div>}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-500">{row.daysOfCover !== null ? `${row.daysOfCover}d` : '—'}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${URGENCY_BADGES[row.urgency]}`}>{row.urgency}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openRaisePRModal(row)}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-[#FF6A00] hover:bg-[#e55f00] text-white rounded-lg cursor-pointer inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" />
                            <span>Raise PR</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Raise PR */}
      {prModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2"><Send className="w-4 h-4 text-[#FF6A00]" /> Raise Purchase Request</h3>
              <button type="button" onClick={() => setPrModalItem(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmitPR} className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="font-mono font-bold">{prModalItem.sku} — {prModalItem.name}</div>
                <div className="text-[11px] text-slate-500 mt-1">Avail: {prModalItem.available} · Sales: {prModalItem.salesDemand} · Projects: {prModalItem.projectDemand} · Short: <strong className="text-red-500">{prModalItem.shortfall}</strong></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Order Quantity *</label>
                  <input type="number" min="1" required value={prForm.quantity} onChange={e => setPrForm({ ...prForm, quantity: e.target.value, estimatedCost: Number((Number(e.target.value) * (prModalItem.unitCost || prModalItem.unitPrice || 0)).toFixed(2)) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Est. Cost</label>
                  <input type="number" min="0" step="0.01" value={prForm.estimatedCost} onChange={e => setPrForm({ ...prForm, estimatedCost: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Justification</label>
                <textarea rows={3} value={prForm.justification} onChange={e => setPrForm({ ...prForm, justification: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPrModalItem(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-white font-semibold cursor-pointer">Send to Buy Pipeline</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
