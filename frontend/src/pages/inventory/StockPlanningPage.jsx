import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarRange,
  Camera,
  CheckCircle2,
  Download,
  Search,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../api/axios';
import {
  EmptyState,
  LoadingSpinner,
  PortalHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';
import { formatDate, unwrapList } from './inventoryUtils';

const URGENCY_VARIANT = {
  CRITICAL: 'error',
  HIGH: 'warning',
  MEDIUM: 'info',
  HEALTHY: 'success',
};

function exportCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCell).join(','))
    .join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function normalizeDailyRow(item) {
  const stockIn = Number(item.stock_in ?? item.stockIn ?? item.in_qty ?? 0);
  const stockOut = Number(item.stock_out ?? item.stockOut ?? item.out_qty ?? 0);
  const netChange = Number(item.net_change ?? item.netChange ?? stockIn - stockOut);
  const dateStr = item.date || item.snapshot_date || '';
  return {
    date: dateStr,
    label: item.label || (dateStr ? formatDate(dateStr) : '—'),
    weekday: item.weekday || '',
    openingStock: Number(item.opening_stock ?? item.openingStock ?? 0),
    stockIn,
    stockOut,
    salesOut: Number(item.sales_out ?? item.salesOut ?? 0),
    projectOut: Number(item.project_out ?? item.projectOut ?? 0),
    netChange,
    available: Number(item.available ?? item.total_available ?? 0),
    closingStock: Number(item.closing_stock ?? item.closingStock ?? item.total_on_hand ?? 0),
    snapshotCaptured: Boolean(item.snapshot_captured ?? item.snapshotCaptured ?? item.is_snapshot ?? item.id),
  };
}

function normalizeWeeklyRow(item) {
  const totalIn = Number(item.total_in ?? item.totalIn ?? item.stock_in ?? 0);
  const totalOut = Number(item.total_out ?? item.totalOut ?? item.stock_out ?? 0);
  const netChange = Number(item.net_change ?? item.netChange ?? totalIn - totalOut);
  return {
    weekKey: item.week_key ?? item.weekKey ?? item.week ?? item.label ?? '—',
    shortLabel: item.short_label ?? item.shortLabel ?? item.week_key ?? item.week ?? '—',
    label: item.label ?? item.week_label ?? item.week ?? item.week_key ?? '—',
    openingStock: Number(item.opening_stock ?? item.openingStock ?? 0),
    totalIn,
    totalOut,
    salesOut: Number(item.sales_out ?? item.salesOut ?? 0),
    projectOut: Number(item.project_out ?? item.projectOut ?? 0),
    netChange,
    closingStock: Number(item.closing_stock ?? item.closingStock ?? 0),
    avgDailyOut: Number(item.avg_daily_out ?? item.avgDailyOut ?? 0),
    turnoverPct: Number(item.turnover_pct ?? item.turnoverPct ?? 0),
  };
}

function normalizeDemandRow(item) {
  const available = Number(item.available ?? item.available_quantity ?? 0);
  const salesDemand = Number(item.sales_demand ?? item.salesDemand ?? 0);
  const projectDemand = Number(item.project_demand ?? item.projectDemand ?? 0);
  const totalDemand = Number(item.total_demand ?? item.totalDemand ?? salesDemand + projectDemand);
  const shortfall = Number(
    item.shortfall ?? Math.max(0, totalDemand - available)
  );
  return {
    productId: item.product_id ?? item.productId ?? item.id,
    sku: item.sku ?? item.product_sku ?? '—',
    name: item.name ?? item.product_name ?? 'Unnamed SKU',
    category: item.category ?? item.category_name ?? '',
    onHand: Number(item.on_hand ?? item.quantity_on_hand ?? item.onHand ?? 0),
    reserved: Number(item.reserved ?? item.reserved_quantity ?? 0),
    available,
    salesDemand,
    projectDemand,
    totalDemand,
    incomingPR: Number(item.incoming_pr ?? item.incomingPR ?? item.incoming_po ?? 0),
    shortfall,
    recommendedReorder: Number(item.recommended_reorder ?? item.recommendedReorder ?? shortfall),
    daysOfCover: item.days_of_cover ?? item.daysOfCover ?? null,
    urgency: String(item.urgency || (shortfall > 0 ? 'HIGH' : 'HEALTHY')).toUpperCase(),
  };
}

export default function StockPlanningPage() {
  const [activeTab, setActiveTab] = useState('daily');
  const [dailyRange, setDailyRange] = useState(14);
  const [searchQuery, setSearchQuery] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('ALL');

  const [dailySeries, setDailySeries] = useState([]);
  const [weeklySeries, setWeeklySeries] = useState([]);
  const [demandRows, setDemandRows] = useState([]);
  const [demandSummary, setDemandSummary] = useState(null);

  const [loading, setLoading] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchPlanningData = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');

    const [dailyRes, weeklyRes, demandRes] = await Promise.allSettled([
      api.get('/inventory/planning/daily-stock/', { params: { days: dailyRange } }),
      api.get('/inventory/planning/weekly-stock/'),
      api.get('/inventory/planning/demand/'),
    ]);

    let anySuccess = false;
    const errors = [];

    if (dailyRes.status === 'fulfilled') {
      anySuccess = true;
      const raw = dailyRes.value.data;
      const list = Array.isArray(raw)
        ? raw
        : raw?.series || raw?.daily_stock || raw?.snapshots || unwrapList(raw);
      setDailySeries(list.map(normalizeDailyRow));
    } else {
      errors.push(dailyRes.reason?.message || 'Daily stock endpoint unavailable.');
    }

    if (weeklyRes.status === 'fulfilled') {
      anySuccess = true;
      const raw = weeklyRes.value.data;
      const list = Array.isArray(raw)
        ? raw
        : raw?.series || raw?.weekly_stock || raw?.weeks || unwrapList(raw);
      setWeeklySeries(list.map(normalizeWeeklyRow));
    } else {
      errors.push(weeklyRes.reason?.message || 'Weekly stock endpoint unavailable.');
    }

    if (demandRes.status === 'fulfilled') {
      anySuccess = true;
      const raw = demandRes.value.data;
      const list = Array.isArray(raw)
        ? raw
        : raw?.rows || raw?.items || raw?.demand || unwrapList(raw);
      setDemandRows(list.map(normalizeDemandRow));
      setDemandSummary(raw?.summary || null);
    } else {
      errors.push(demandRes.reason?.message || 'Demand MRP endpoint unavailable.');
    }

    if (anySuccess) {
      setApiStatus(errors.length > 0 ? 'degraded' : 'online');
      setLastSyncedAt(new Date().toLocaleTimeString());
      if (errors.length > 0) setError(errors[0]);
    } else {
      setApiStatus('degraded');
      setError(errors[0] || 'Unable to load stock planning data.');
    }

    setLoading(false);
  }, [dailyRange]);

  useEffect(() => {
    fetchPlanningData();
  }, [fetchPlanningData]);

  const handleCaptureSnapshot = async () => {
    setCapturing(true);
    try {
      await api.post('/inventory/planning/daily-stock/snapshot/');
      showToast('Daily stock snapshot captured.');
      await fetchPlanningData();
    } catch (err) {
      showToast(err?.message || 'Failed to capture daily snapshot.', 'error');
    } finally {
      setCapturing(false);
    }
  };

  const todayEntry = dailySeries[dailySeries.length - 1] || {
    stockIn: 0,
    stockOut: 0,
    netChange: 0,
    available: 0,
  };
  const currentWeek = weeklySeries[weeklySeries.length - 1] || {
    totalIn: 0,
    totalOut: 0,
    avgDailyOut: 0,
    turnoverPct: 0,
    shortLabel: '—',
  };
  const prevWeek = weeklySeries[weeklySeries.length - 2] || { totalOut: 0 };
  const weeklyDelta = currentWeek.totalOut - prevWeek.totalOut;

  const computedSummary = useMemo(() => {
    if (demandSummary) {
      return {
        totalActiveDemand: Number(demandSummary.total_active_demand ?? demandSummary.totalActiveDemand ?? 0),
        totalSalesDemand: Number(demandSummary.total_sales_demand ?? demandSummary.totalSalesDemand ?? 0),
        totalProjectDemand: Number(demandSummary.total_project_demand ?? demandSummary.totalProjectDemand ?? 0),
        shortfallSkuCount: Number(demandSummary.shortfall_sku_count ?? demandSummary.shortfallSkuCount ?? 0),
        totalShortfallUnits: Number(demandSummary.total_shortfall_units ?? demandSummary.totalShortfallUnits ?? 0),
        totalIncomingPR: Number(demandSummary.total_incoming_pr ?? demandSummary.totalIncomingPR ?? 0),
      };
    }
    return {
      totalActiveDemand: demandRows.reduce((s, r) => s + r.totalDemand, 0),
      totalSalesDemand: demandRows.reduce((s, r) => s + r.salesDemand, 0),
      totalProjectDemand: demandRows.reduce((s, r) => s + r.projectDemand, 0),
      shortfallSkuCount: demandRows.filter((r) => r.shortfall > 0).length,
      totalShortfallUnits: demandRows.reduce((s, r) => s + r.shortfall, 0),
      totalIncomingPR: demandRows.reduce((s, r) => s + r.incomingPR, 0),
    };
  }, [demandSummary, demandRows]);

  const filteredDemandRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return demandRows.filter((r) => {
      const matchText =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      const matchUrgency = urgencyFilter === 'ALL' || r.urgency === urgencyFilter;
      return matchText && matchUrgency;
    });
  }, [demandRows, searchQuery, urgencyFilter]);

  const handleExportCsv = () => {
    if (activeTab === 'daily') {
      exportCsv(
        'reude-daily-stock.csv',
        ['Date', 'Opening', 'Stock In', 'Stock Out', 'Sales Out', 'Project Out', 'Net', 'Available', 'Closing', 'Type'],
        dailySeries.map((d) => [
          d.date,
          d.openingStock,
          d.stockIn,
          d.stockOut,
          d.salesOut,
          d.projectOut,
          d.netChange,
          d.available,
          d.closingStock,
          d.snapshotCaptured ? 'Snapshot' : 'Auto',
        ])
      );
    } else if (activeTab === 'weekly') {
      exportCsv(
        'reude-weekly-stock.csv',
        ['Week', 'Opening', 'Total In', 'Total Out', 'Sales Out', 'Project Out', 'Net', 'Closing', 'Avg Daily Out', 'Turnover %'],
        weeklySeries.map((w) => [
          w.label,
          w.openingStock,
          w.totalIn,
          w.totalOut,
          w.salesOut,
          w.projectOut,
          w.netChange,
          w.closingStock,
          w.avgDailyOut,
          w.turnoverPct,
        ])
      );
    } else {
      exportCsv(
        'reude-demand-mrp.csv',
        ['SKU', 'Name', 'On Hand', 'Reserved', 'Available', 'Sales Demand', 'Project Demand', 'Total Demand', 'Incoming PR', 'Shortfall', 'Recommended Buy', 'Urgency'],
        filteredDemandRows.map((r) => [
          r.sku,
          r.name,
          r.onHand,
          r.reserved,
          r.available,
          r.salesDemand,
          r.projectDemand,
          r.totalDemand,
          r.incomingPR,
          r.shortfall,
          r.recommendedReorder,
          r.urgency,
        ])
      );
    }
    showToast(`Exported ${activeTab} report to CSV.`);
  };

  const tabs = [
    { id: 'daily', label: 'Daily Stock', icon: CalendarDays, badge: null },
    { id: 'weekly', label: 'Weekly Stock', icon: CalendarRange, badge: weeklySeries.length || null },
    {
      id: 'demand',
      label: 'Demand & MRP',
      icon: TrendingUp,
      badge: computedSummary.shortfallSkuCount > 0 ? `${computedSummary.shortfallSkuCount} short` : null,
      alert: computedSummary.shortfallSkuCount > 0,
    },
  ];

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-reude-error text-white border-red-700'
              : 'bg-reude-charcoal text-white border-gray-700'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-reude-orange" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <PortalHeader
        title="Stock Reports & Demand Analysis"
        subtitle="Daily stock snapshots, weekly velocity trends, and combined Sales + Project MRP shortfalls"
        badgeLabel="PLANNING"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchPlanningData}
      />

      {/* Quick Nav & Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-reude-charcoal hover:border-reude-orange hover:text-reude-orange transition-colors shadow-sm"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Inventory Overview
          </Link>
          <Link
            to="/inventory/sales-connect"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-reude-charcoal hover:border-reude-orange hover:text-reude-orange transition-colors shadow-sm"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Sales Team Connect
            <ArrowRight className="h-3 w-3 opacity-60" />
          </Link>
        </div>

        <button
          type="button"
          onClick={handleCaptureSnapshot}
          disabled={capturing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-60"
        >
          <Camera className="h-3.5 w-3.5" />
          {capturing ? 'Capturing...' : 'Save Daily Snapshot'}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Today's Flow"
          value={todayEntry.netChange >= 0 ? `+${todayEntry.netChange}` : String(todayEntry.netChange)}
          subtitle={`+${todayEntry.stockIn} in · -${todayEntry.stockOut} out · ${todayEntry.available} avail`}
          icon={CalendarDays}
          accentColor={todayEntry.netChange >= 0 ? 'success' : 'error'}
        />
        <StatCard
          title="Weekly Velocity"
          value={`${currentWeek.totalOut} out`}
          subtitle={`${currentWeek.turnoverPct}% turnover · ${weeklyDelta >= 0 ? `+${weeklyDelta}` : weeklyDelta} vs prev wk`}
          icon={CalendarRange}
          accentColor="info"
        />
        <StatCard
          title="Combined Demand"
          value={`${computedSummary.totalActiveDemand} units`}
          subtitle={`Sales: ${computedSummary.totalSalesDemand} · Projects: ${computedSummary.totalProjectDemand}`}
          icon={TrendingUp}
          accentColor="orange"
        />
        <StatCard
          title="MRP Shortfalls"
          value={`${computedSummary.shortfallSkuCount} SKUs`}
          subtitle={`${computedSummary.totalShortfallUnits} units gap · ${computedSummary.totalIncomingPR} incoming PR`}
          icon={AlertTriangle}
          accentColor={computedSummary.shortfallSkuCount > 0 ? 'error' : 'success'}
        />
      </div>

      {/* 3-Tab Toolbar */}
      <div className="bg-white border border-gray-200/90 rounded-2xl p-3 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-reude-orange text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== null && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-white/25 text-white'
                        : tab.alert
                          ? 'bg-red-100 text-reude-error'
                          : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'daily' && (
            <select
              value={dailyRange}
              onChange={(e) => setDailyRange(Number(e.target.value))}
              className="px-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg text-reude-charcoal focus:outline-none focus:border-reude-orange"
            >
              <option value={7}>Last 7 Days</option>
              <option value={14}>Last 14 Days</option>
              <option value={30}>Last 30 Days</option>
            </select>
          )}

          {activeTab === 'demand' && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search SKU or name..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg w-48 focus:outline-none focus:border-reude-orange"
                />
              </div>
              <select
                value={urgencyFilter}
                onChange={(e) => setUrgencyFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg text-reude-charcoal focus:outline-none focus:border-reude-orange"
              >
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
            onClick={handleExportCsv}
            className="px-3 py-1.5 text-xs font-semibold border border-gray-200 bg-gray-50 hover:bg-gray-100 text-reude-charcoal rounded-lg inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {loading && dailySeries.length === 0 && weeklySeries.length === 0 && demandRows.length === 0 ? (
        <div className="py-16">
          <LoadingSpinner size="lg" label="Loading stock planning & MRP analytics..." />
        </div>
      ) : (
        <>
          {/* DAILY STOCK TAB */}
          {activeTab === 'daily' && (
            <div className="space-y-5">
              <div className="bg-white border border-gray-200/90 rounded-2xl p-5 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-sm font-bold text-reude-charcoal">
                      Daily Stock Movement ({dailyRange} Days)
                    </h2>
                    <p className="text-xs text-gray-500">
                      Stock In vs Stock Out across tracked warehouse transactions
                    </p>
                  </div>
                  <span className="text-xs text-gray-500 font-mono">
                    {dailySeries.filter((d) => d.snapshotCaptured).length} saved snapshots
                  </span>
                </div>

                {dailySeries.length === 0 ? (
                  <EmptyState
                    icon={CalendarDays}
                    title="No daily stock data yet"
                    description="Capture a daily snapshot or record stock movements to populate the daily chart."
                  />
                ) : (
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dailySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B7280' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                        <Tooltip />
                        <Bar dataKey="stockIn" name="Stock In" fill="#16A34A" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="stockOut" name="Stock Out" fill="#FF6F03" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="bg-white border border-gray-200/90 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] tracking-wider border-b border-gray-200">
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
                    <tbody className="divide-y divide-gray-100 tabular-nums">
                      {dailySeries.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="px-4 py-10 text-center text-gray-400">
                            No daily stock records available.
                          </td>
                        </tr>
                      ) : (
                        [...dailySeries].reverse().map((day) => (
                          <tr key={day.date} className="hover:bg-gray-50/70">
                            <td className="px-4 py-2.5 font-semibold text-reude-charcoal whitespace-nowrap">
                              {day.date}{' '}
                              {day.weekday ? (
                                <span className="text-[10px] font-normal text-gray-400">
                                  ({day.weekday})
                                </span>
                              ) : null}
                            </td>
                            <td className="px-4 py-2.5 text-right text-gray-600">{day.openingStock}</td>
                            <td className="px-4 py-2.5 text-right text-reude-success font-semibold">
                              {day.stockIn > 0 ? `+${day.stockIn}` : '0'}
                            </td>
                            <td className="px-4 py-2.5 text-right text-reude-orange font-semibold">
                              {day.stockOut > 0 ? `-${day.stockOut}` : '0'}
                            </td>
                            <td className="px-4 py-2.5 text-right text-reude-info">{day.salesOut}</td>
                            <td className="px-4 py-2.5 text-right text-purple-600">{day.projectOut}</td>
                            <td
                              className={`px-4 py-2.5 text-right font-bold ${
                                day.netChange > 0
                                  ? 'text-reude-success'
                                  : day.netChange < 0
                                    ? 'text-reude-error'
                                    : 'text-gray-400'
                              }`}
                            >
                              {day.netChange > 0 ? `+${day.netChange}` : day.netChange}
                            </td>
                            <td className="px-4 py-2.5 text-right text-reude-success font-semibold">
                              {day.available}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold text-reude-charcoal">
                              {day.closingStock}
                            </td>
                            <td className="px-4 py-2.5">
                              {day.snapshotCaptured ? (
                                <StatusBadge label="Snapshot" variant="success" />
                              ) : (
                                <span className="text-[11px] text-gray-400">Auto</span>
                              )}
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

          {/* WEEKLY STOCK TAB */}
          {activeTab === 'weekly' && (
            <div className="space-y-5">
              <div className="bg-white border border-gray-200/90 rounded-2xl p-5 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-sm font-bold text-reude-charcoal">Weekly Stock Rollup</h2>
                    <p className="text-xs text-gray-500">
                      Replenishment vs Sales &amp; Project consumption
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <StatusBadge label={`Burn: ${currentWeek.avgDailyOut}/day`} variant="info" showDot={false} />
                    <StatusBadge label={`Turnover: ${currentWeek.turnoverPct}%`} variant="brand" showDot={false} />
                  </div>
                </div>

                {weeklySeries.length === 0 ? (
                  <EmptyState
                    icon={CalendarRange}
                    title="No weekly rollup data"
                    description="Weekly stock velocity will appear once stock movements are recorded."
                  />
                ) : (
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={weeklySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#6B7280' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                        <Tooltip />
                        <Bar dataKey="totalIn" name="Total In" fill="#16A34A" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="totalOut" name="Total Out" fill="#FF6F03" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="bg-white border border-gray-200/90 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] tracking-wider border-b border-gray-200">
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
                    <tbody className="divide-y divide-gray-100 tabular-nums">
                      {weeklySeries.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-4 py-10 text-center text-gray-400">
                            No weekly rollup records available.
                          </td>
                        </tr>
                      ) : (
                        [...weeklySeries].reverse().map((w) => (
                          <tr key={w.weekKey} className="hover:bg-gray-50/70">
                            <td className="px-4 py-3 font-semibold text-reude-charcoal whitespace-nowrap">
                              {w.label}
                            </td>
                            <td className="px-4 py-3 text-right text-gray-600">{w.openingStock}</td>
                            <td className="px-4 py-3 text-right text-reude-success font-semibold">
                              +{w.totalIn}
                            </td>
                            <td className="px-4 py-3 text-right text-reude-orange font-semibold">
                              -{w.totalOut}
                            </td>
                            <td className="px-4 py-3 text-right text-reude-info">{w.salesOut}</td>
                            <td className="px-4 py-3 text-right text-purple-600">{w.projectOut}</td>
                            <td
                              className={`px-4 py-3 text-right font-bold ${
                                w.netChange >= 0 ? 'text-reude-success' : 'text-reude-error'
                              }`}
                            >
                              {w.netChange >= 0 ? `+${w.netChange}` : w.netChange}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-reude-charcoal">
                              {w.closingStock}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-reude-info">
                              {w.turnoverPct}%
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

          {/* DEMAND & MRP TAB */}
          {activeTab === 'demand' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-reude-orange-light/50 border border-orange-200/80 text-xs">
                <span className="text-reude-charcoal">
                  Review combined Sales + Project demand against available stock and fulfill open Sales orders.
                </span>
                <Link
                  to="/inventory/sales-connect"
                  className="font-semibold text-reude-orange hover:text-reude-orange-dark inline-flex items-center gap-1"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  Open Sales Connect
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              <div className="bg-white border border-gray-200/90 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] tracking-wider border-b border-gray-200">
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
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredDemandRows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-4 py-10 text-center text-gray-400">
                            {demandRows.length === 0
                              ? 'No demand & MRP rows returned yet.'
                              : 'No SKUs match your current filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredDemandRows.map((row) => (
                          <tr key={row.sku} className="hover:bg-gray-50/70">
                            <td className="px-4 py-3">
                              <div className="font-mono font-bold text-reude-charcoal">{row.sku}</div>
                              <div className="text-[11px] text-gray-500 truncate max-w-[200px]">
                                {row.name}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">{row.onHand}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-reude-success">
                              {row.available}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-reude-info font-semibold">
                              {row.salesDemand}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-purple-600 font-semibold">
                              {row.projectDemand}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono tabular-nums font-bold ${
                                row.shortfall > 0 ? 'text-reude-error' : 'text-gray-400'
                              }`}
                            >
                              {row.shortfall}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              <span className="font-bold text-reude-orange">{row.recommendedReorder}</span>
                              {row.incomingPR > 0 && (
                                <div className="text-[10px] text-reude-success">+{row.incomingPR} PR</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-gray-500">
                              {row.daysOfCover !== null ? `${row.daysOfCover}d` : '—'}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                label={row.urgency}
                                variant={URGENCY_VARIANT[row.urgency] || 'neutral'}
                              />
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
        </>
      )}
    </div>
  );
}
