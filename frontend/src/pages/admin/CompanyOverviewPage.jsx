import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  DollarSign,
  FolderKanban,
  Package,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../api/axios';
import { ErrorAlert, LoadingSpinner, StatusBadge } from '../../components/common';

function formatCurrency(val) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
}

export default function CompanyOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    department: '',
    employee: '',
    date_from: '',
    date_to: '',
    status: '',
  });

  const fetchOverview = useCallback(async () => {
    setError('');
    try {
      const params = {};
      if (filters.department) params.department = filters.department;
      if (filters.employee) params.employee = filters.employee;
      if (filters.date_from) params.date_from = filters.date_from;
      if (filters.date_to) params.date_to = filters.date_to;
      if (filters.status) params.status = filters.status;

      const res = await api.get('/admin/overview/', { params });
      setData(res.data);
    } catch (err) {
      setError(err?.message || 'Failed to load company overview.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchOverview();
    const timer = setInterval(fetchOverview, 30000);
    return () => clearInterval(timer);
  }, [fetchOverview]);

  if (loading && !data) {
    return (
      <div className="py-20 flex justify-center">
        <LoadingSpinner size="lg" label="Loading Company Overview..." />
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const kpis = data?.kpis || {};
  const fin = kpis.finance || {};
  const sales = kpis.sales_marketing || {};
  const proj = kpis.projects || {};
  const inv = kpis.inventory || {};
  const trends = kpis.trends || {};
  const activities = data?.recent_activities || [];
  const lastUpdated = kpis.generated_at
    ? new Date(kpis.generated_at).toLocaleString()
    : 'Just now';

  const overviewStats = [
    { label: 'Total Employees', value: metrics.active_employees ?? 0, icon: Users, color: 'text-blue-600 bg-blue-50' },
    { label: 'Departments', value: metrics.departments ?? 4, icon: Building2, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Total Revenue', value: formatCurrency(fin.total_income), icon: DollarSign, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Total Expenses', value: formatCurrency(fin.total_expenses), icon: Wallet, color: 'text-rose-600 bg-rose-50' },
    { label: 'Net Profit', value: formatCurrency(fin.net_profit), icon: TrendingUp, color: 'text-teal-600 bg-teal-50' },
    { label: 'Active Projects', value: proj.active_projects ?? 0, icon: FolderKanban, color: 'text-amber-600 bg-amber-50' },
    { label: 'Completed Projects', value: proj.completed_projects ?? 0, icon: CheckCircle2, color: 'text-green-600 bg-green-50' },
    { label: 'Pending Tasks', value: proj.pending_tasks ?? 0, icon: Activity, color: 'text-purple-600 bg-purple-50' },
    { label: 'Total Products', value: inv.total_products ?? 0, icon: Package, color: 'text-cyan-600 bg-cyan-50' },
    { label: 'Low Stock Alerts', value: inv.low_stock_products ?? 0, icon: AlertTriangle, color: 'text-orange-600 bg-orange-50' },
  ];

  const deptComparisonData = [
    { name: 'Sales Rev', value: Number(sales.confirmed_revenue || 0) },
    { name: 'Fin Income', value: Number(fin.total_income || 0) },
    { name: 'Fin Expense', value: Number(fin.total_expenses || 0) },
    { name: 'Inv Value', value: Number(inv.inventory_value || 0) },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-reude-charcoal">
            Company Overview
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            REUDE TECHNOLOGIES — Unified Owner Command Center • Last updated: {lastUpdated}
          </p>
        </div>
        <button
          type="button"
          onClick={fetchOverview}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-reude-orange text-white text-sm font-medium hover:bg-reude-orange-dark shadow-sm transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh Live KPIs
        </button>
      </div>

      {error ? (
        <ErrorAlert title="Overview Error" message={error} onDismiss={() => setError('')} />
      ) : null}

      {/* Company Overview KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {overviewStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex items-center gap-3"
            >
              <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${stat.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-gray-500 truncate">{stat.label}</p>
                <p className="text-lg font-bold text-reude-charcoal truncate">{stat.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4 Department Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-reude-charcoal flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-reude-orange" />
                Sales & Marketing
              </h3>
              <Link to="/sales" className="text-xs text-reude-orange hover:underline inline-flex items-center gap-1">
                Portal <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Total Leads</dt><dd className="font-semibold">{sales.total_leads ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Converted Leads</dt><dd className="font-semibold">{sales.converted_leads ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Total Orders</dt><dd className="font-semibold">{sales.total_orders ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Sales Revenue</dt><dd className="font-semibold">{formatCurrency(sales.confirmed_revenue)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Conversion Rate</dt><dd className="font-semibold">{sales.conversion_rate_pct ?? 0}%</dd></div>
            </dl>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-reude-charcoal flex items-center gap-2">
                <Wallet className="h-4 w-4 text-emerald-600" />
                Finance
              </h3>
              <Link to="/finance" className="text-xs text-reude-orange hover:underline inline-flex items-center gap-1">
                Portal <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Total Income</dt><dd className="font-semibold">{formatCurrency(fin.total_income)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Total Expenses</dt><dd className="font-semibold">{formatCurrency(fin.total_expenses)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Net Profit</dt><dd className="font-semibold">{formatCurrency(fin.net_profit)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Outstanding Payments</dt><dd className="font-semibold">{formatCurrency(fin.outstanding_amount)}</dd></div>
            </dl>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-reude-charcoal flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-indigo-600" />
                Project Management
              </h3>
              <Link to="/projects" className="text-xs text-reude-orange hover:underline inline-flex items-center gap-1">
                Portal <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Total Projects</dt><dd className="font-semibold">{proj.total_projects ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Active Projects</dt><dd className="font-semibold">{proj.active_projects ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Completed Projects</dt><dd className="font-semibold">{proj.completed_projects ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Delayed Projects</dt><dd className="font-semibold text-rose-600">{proj.delayed_projects ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Task Completion</dt><dd className="font-semibold">{proj.task_completion_rate_pct ?? 0}%</dd></div>
            </dl>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-reude-charcoal flex items-center gap-2">
                <Package className="h-4 w-4 text-cyan-600" />
                Inventory
              </h3>
              <Link to="/inventory" className="text-xs text-reude-orange hover:underline inline-flex items-center gap-1">
                Portal <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Total Products</dt><dd className="font-semibold">{inv.total_products ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Available Stock</dt><dd className="font-semibold">{inv.available_stock ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Low Stock Items</dt><dd className="font-semibold text-amber-600">{inv.low_stock_products ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Out-of-Stock</dt><dd className="font-semibold text-rose-600">{inv.out_of_stock_products ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Inventory Value</dt><dd className="font-semibold">{formatCurrency(inv.inventory_value)}</dd></div>
            </dl>
          </div>
        </div>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <h3 className="font-semibold text-reude-charcoal mb-4">
            Monthly Revenue vs Expenses & Profit Trends
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends.monthly_finance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Net Profit" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <h3 className="font-semibold text-reude-charcoal mb-4">
            Department Financial Comparison & Sales Trends
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" name="Amount ($)" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <h3 className="font-semibold text-reude-charcoal mb-4">
            Sales Performance Trends
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trends.sales_trends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Line type="monotone" dataKey="revenue" name="Sales Revenue" stroke="#f97316" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
          <h3 className="font-semibold text-reude-charcoal mb-4">
            Inventory Stock Movement
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends.inventory_movement || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="stock_in" name="Stock In" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="stock_out" name="Stock Out" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Company Activities */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <h3 className="font-semibold text-reude-charcoal">
            Recent Company Activities
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.department}
              onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">All Departments</option>
              <option value="SALES_MARKETING">Sales & Marketing</option>
              <option value="FINANCE">Finance</option>
              <option value="PROJECTS">Projects</option>
              <option value="INVENTORY">Inventory</option>
            </select>
            <input
              type="text"
              placeholder="Employee email or ID..."
              value={filters.employee}
              onChange={(e) => setFilters((f) => ({ ...f, employee: e.target.value }))}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
            />
            <select
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">All Status</option>
              <option value="success">Success (&lt;400)</option>
              <option value="failed">Failed (&gt;=400)</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Action</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Actor</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Resource</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {activities.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                    No matching activities found.
                  </td>
                </tr>
              ) : (
                activities.map((act) => (
                  <tr key={act.id} className="hover:bg-gray-50/70">
                    <td className="px-4 py-3 font-medium text-reude-charcoal">{act.action}</td>
                    <td className="px-4 py-3 text-gray-600">{act.actor_email || 'System'}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{act.resource_type || act.path}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={act.status_code < 400 ? 'ACTIVE' : 'FAILED'} />
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">
                      {new Date(act.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
