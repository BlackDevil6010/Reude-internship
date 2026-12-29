import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  DollarSign,
  Receipt,
  RefreshCw,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatCard,
  StatusBadge,
} from '../../components/common';
import {
  displayMonth,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  getStatusVariant,
  unwrapList,
} from './salesUtils';

export default function SalesOverviewTab({ refreshKey, readOnly = false }) {
  const [dashboard, setDashboard] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [records, setRecords] = useState([]);
  const [targets, setTargets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    const [dashRes, custRes, recRes, targetRes] = await Promise.allSettled([
      api.get('/sales/dashboard/'),
      api.get('/sales/customers/'),
      api.get('/sales/records/'),
      api.get('/sales/targets/'),
    ]);

    if (dashRes.status === 'fulfilled') {
      setDashboard(dashRes.value.data || {});
    } else {
      setError(
        dashRes.reason?.response?.data?.detail ||
          dashRes.reason?.message ||
          'Unable to load sales dashboard metrics.'
      );
    }

    if (custRes.status === 'fulfilled') setCustomers(unwrapList(custRes.value.data));
    if (recRes.status === 'fulfilled') setRecords(unwrapList(recRes.value.data));
    if (targetRes.status === 'fulfilled') setTargets(unwrapList(targetRes.value.data));

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview, refreshKey]);

  const metrics = useMemo(() => {
    const completedList = records.filter((r) => String(r.status).toUpperCase() === 'COMPLETED');
    const pendingList = records.filter((r) => String(r.status).toUpperCase() === 'PENDING');
    const cancelledList = records.filter((r) => String(r.status).toUpperCase() === 'CANCELLED');

    const completedRevenueFromRecords = completedList.reduce(
      (sum, r) => sum + Number(r.amount || 0),
      0
    );

    const totalCustomers = dashboard?.total_customers ?? customers.length;
    const totalSales = dashboard?.total_sales_records ?? records.length;
    const completedSales = dashboard?.completed_sales_records ?? completedList.length;
    const completedRevenue =
      dashboard?.completed_sales_revenue !== undefined
        ? Number(dashboard.completed_sales_revenue)
        : completedRevenueFromRecords;
    const avgCompletedSale =
      completedSales > 0 ? completedRevenue / completedSales : 0;

    const totalTargetValue = targets.reduce(
      (sum, t) => sum + Number(t.target_amount || 0),
      0
    );

    const statusBreakdown = [
      {
        status: 'PENDING',
        label: 'Pending',
        count: pendingList.length,
        amount: pendingList.reduce((s, r) => s + Number(r.amount || 0), 0),
      },
      {
        status: 'COMPLETED',
        label: 'Completed',
        count: completedList.length,
        amount: completedRevenueFromRecords,
      },
      {
        status: 'CANCELLED',
        label: 'Cancelled',
        count: cancelledList.length,
        amount: cancelledList.reduce((s, r) => s + Number(r.amount || 0), 0),
      },
    ];

    return {
      totalCustomers,
      totalSales,
      completedSales,
      completedRevenue,
      avgCompletedSale,
      totalTargetValue,
      statusBreakdown,
    };
  }, [dashboard, customers, records, targets]);

  const monthlyRevenueData = useMemo(() => {
    const raw =
      Array.isArray(dashboard?.monthly_revenue) && dashboard.monthly_revenue.length > 0
        ? dashboard.monthly_revenue
        : Array.isArray(dashboard?.monthly_trends) && dashboard.monthly_trends.length > 0
          ? dashboard.monthly_trends
          : [];

    if (raw.length > 0) {
      return raw.map((item) => ({
        month: displayMonth(item.month),
        revenue: Number(item.revenue || 0),
      }));
    }

    const grouped = new Map();
    records
      .filter((r) => String(r.status).toUpperCase() === 'COMPLETED' && r.sale_date)
      .forEach((r) => {
        const key = String(r.sale_date).slice(0, 7);
        grouped.set(key, (grouped.get(key) || 0) + Number(r.amount || 0));
      });

    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, revenue]) => ({
        month: displayMonth(month),
        revenue,
      }));
  }, [dashboard, records]);

  const recentSales = useMemo(() => {
    if (Array.isArray(dashboard?.recent_records) && dashboard.recent_records.length > 0) {
      return dashboard.recent_records.slice(0, 5);
    }
    return records.slice(0, 5);
  }, [dashboard, records]);

  if (loading && !dashboard && records.length === 0) {
    return (
      <div className="py-16">
        <LoadingSpinner size="lg" label="Loading sales overview..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Sales Overview</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Customer activity, completed revenue, monthly trends, and target attainment.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchOverview}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-reude-orange hover:text-reude-orange transition-colors shadow-sm cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {!readOnly && (
            <Link
              to="/sales/records"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark transition-colors shadow-sm"
            >
              Manage Sales
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {error ? <ErrorAlert message={error} onDismiss={() => setError('')} /> : null}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          title="Total Customers"
          value={String(metrics.totalCustomers)}
          subtitle={`${customers.filter((c) => c.status === 'ACTIVE').length} active accounts`}
          icon={Users}
          accentColor="orange"
        />
        <StatCard
          title="Total Sales"
          value={String(metrics.totalSales)}
          subtitle="All recorded transactions"
          icon={Receipt}
          accentColor="info"
        />
        <StatCard
          title="Completed Sales"
          value={String(metrics.completedSales)}
          subtitle="Fulfilled & closed records"
          icon={CheckCircle2}
          accentColor="success"
        />
        <StatCard
          title="Completed Revenue"
          value={formatCompactCurrency(metrics.completedRevenue)}
          subtitle="From completed sales"
          icon={DollarSign}
          accentColor="success"
        />
        <StatCard
          title="Avg Completed Sale"
          value={formatCompactCurrency(metrics.avgCompletedSale)}
          subtitle="Average transaction value"
          icon={TrendingUp}
          accentColor="warning"
        />
        <StatCard
          title="Target Value"
          value={formatCompactCurrency(metrics.totalTargetValue)}
          subtitle={`${targets.length} configured target${targets.length === 1 ? '' : 's'}`}
          icon={Target}
          accentColor="orange"
        />
      </div>

      {/* Charts & Breakdown Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Revenue Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Monthly Revenue</h3>
              <p className="text-xs text-slate-500">Completed sales revenue trend</p>
            </div>
            {!readOnly && (
              <Link
                to="/sales/reports"
                className="text-xs font-semibold text-reude-orange hover:underline inline-flex items-center gap-1"
              >
                Full reports <ArrowRight className="w-3 h-3" />
              </Link>
            )}
          </div>
          {monthlyRevenueData.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No revenue trend data yet"
              description="Completed sales records will populate monthly revenue trends here."
            />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyRevenueData}>
                  <defs>
                    <linearGradient id="salesPortalRevGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF6F03" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#FF6F03" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => formatCurrency(val)} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#FF6F03"
                    strokeWidth={2.5}
                    fill="url(#salesPortalRevGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Sales Status Breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Sales Status Breakdown</h3>
            <p className="text-xs text-slate-500 mb-4">Records grouped by lifecycle status</p>
            <div className="space-y-3">
              {metrics.statusBreakdown.map((item) => {
                const pct =
                  metrics.totalSales > 0
                    ? Math.round((item.count / metrics.totalSales) * 100)
                    : 0;
                return (
                  <div
                    key={item.status}
                    className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <StatusBadge label={item.label} variant={getStatusVariant(item.status)} />
                      <span className="text-xs font-bold text-slate-800">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          item.status === 'COMPLETED'
                            ? 'bg-emerald-500'
                            : item.status === 'CANCELLED'
                              ? 'bg-red-500'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-xs text-slate-500 flex justify-between">
                      <span>Total Amount</span>
                      <span className="font-semibold text-slate-700">
                        {formatCurrency(item.amount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {!readOnly && (
            <Link
              to="/sales/leads"
              className="mt-4 w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:border-reude-orange hover:text-reude-orange transition-colors"
            >
              View Leads &amp; Pipeline
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Target Achievement Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-reude-orange" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Target Achievement Summary</h3>
              <p className="text-xs text-slate-500">Progress across active sales targets</p>
            </div>
          </div>
          {!readOnly && (
            <Link
              to="/sales/targets"
              className="text-xs font-semibold text-reude-orange hover:underline inline-flex items-center gap-1"
            >
              All targets <ArrowRight className="w-3 h-3" />
            </Link>
          )}
        </div>
        {targets.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No sales targets configured"
            description="Create a sales target to track revenue attainment."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {targets.slice(0, 6).map((t) => {
              const targetAmt = Number(t.target_amount || 0);
              const actualAmt = Number(t.actual_revenue ?? t.achieved_amount ?? 0);
              const pct =
                t.achievement_percentage !== undefined
                  ? Math.max(0, Number(t.achievement_percentage))
                  : targetAmt > 0
                    ? Math.round((actualAmt / targetAmt) * 100)
                    : 0;
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {t.title}
                    </span>
                    <StatusBadge
                      label={`${pct.toFixed(1)}%`}
                      variant={pct >= 100 ? 'success' : pct >= 60 ? 'brand' : 'warning'}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {formatDate(t.period_start)} – {formatDate(t.period_end)}
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 100 ? 'bg-emerald-500' : 'bg-reude-orange'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Actual: {formatCompactCurrency(actualAmt)}</span>
                    <span>Goal: {formatCompactCurrency(targetAmt)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Sales Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Recent Sales</h3>
            <p className="text-xs text-slate-500">Latest recorded sales transactions</p>
          </div>
          {!readOnly && (
            <Link
              to="/sales/records"
              className="text-xs font-semibold text-reude-orange hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          )}
        </div>
        {recentSales.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Receipt}
              title="No sales records yet"
              description="Record your first sale in the Sales section."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Sale Date</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {recentSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {sale.customer_name || 'Customer'}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{formatDate(sale.sale_date)}</td>
                    <td className="px-5 py-3 font-bold text-slate-900 tabular-nums">
                      {formatCurrency(sale.amount)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge
                        label={sale.status}
                        variant={getStatusVariant(sale.status)}
                      />
                    </td>
                    <td className="px-5 py-3 text-slate-500 max-w-xs truncate">
                      {sale.description || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
