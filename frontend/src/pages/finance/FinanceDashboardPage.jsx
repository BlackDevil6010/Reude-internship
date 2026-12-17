import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CreditCard,
  FileText,
  PiggyBank,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, getStatusVariant } from './financeUtils';

export default function FinanceDashboardPage() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');
    try {
      const res = await api.get('/finance/dashboard/');
      setDashboard(res.data);
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setApiStatus('degraded');
      setError(err?.message || 'Unable to load Finance dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const monthlyTrends = dashboard?.monthly_trends || [];
  const budgetVsActual = dashboard?.budget_vs_actual || [];
  const cashFlow = dashboard?.cash_flow || { inflows: 0, outflows: 0, net: 0 };
  const outstanding = dashboard?.outstanding_invoices || { count: 0, amount: 0 };
  const overdue = dashboard?.overdue_payments || { count: 0, amount: 0 };
  const pendingExpenses = dashboard?.pending_expenses || { count: 0, amount: 0 };

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Finance Portal"
        subtitle={`Treasury, invoicing, budgets, and expense control — ${user?.email || ''}`}
        badgeLabel="FINANCE"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchDashboard}
      />

      {loading && !dashboard ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12">
          <LoadingSpinner size="lg" label="Loading financial analytics..." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Income"
              value={formatCurrency(dashboard?.total_income)}
              subtitle="Recorded inflows"
              icon={ArrowUpRight}
              accentColor="success"
            />
            <StatCard
              title="Total Expenses"
              value={formatCurrency(dashboard?.total_expenses)}
              subtitle="Recorded outflows"
              icon={ArrowDownRight}
              accentColor="error"
            />
            <StatCard
              title="Net Cash Flow"
              value={formatCurrency(cashFlow.net)}
              subtitle={`In ${formatCurrency(cashFlow.inflows)} / Out ${formatCurrency(cashFlow.outflows)}`}
              icon={Wallet}
              accentColor={Number(cashFlow.net) >= 0 ? 'orange' : 'error'}
            />
            <StatCard
              title="Outstanding Invoices"
              value={formatCurrency(outstanding.amount)}
              subtitle={`${outstanding.count} open • ${overdue.count} overdue (${formatCurrency(overdue.amount)})`}
              icon={FileText}
              accentColor={overdue.count > 0 ? 'warning' : 'info'}
            />
          </div>

          {/* Secondary Operational Alerts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-amber-50 text-reude-warning">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Pending Expenses
                  </p>
                  <p className="text-lg font-bold text-reude-charcoal">
                    {pendingExpenses.count} requests ({formatCurrency(pendingExpenses.amount)})
                  </p>
                </div>
              </div>
              <StatusBadge
                label={pendingExpenses.count > 0 ? 'Action Needed' : 'Clear'}
                variant={pendingExpenses.count > 0 ? 'warning' : 'success'}
              />
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-red-50 text-reude-error">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Overdue Receivables
                  </p>
                  <p className="text-lg font-bold text-reude-charcoal">
                    {overdue.count} invoices ({formatCurrency(overdue.amount)})
                  </p>
                </div>
              </div>
              <StatusBadge
                label={overdue.count > 0 ? 'Overdue' : 'On Track'}
                variant={overdue.count > 0 ? 'error' : 'success'}
              />
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-reude-charcoal flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-reude-orange" />
                    Income vs Expense & Cash Flow
                  </h2>
                  <p className="text-xs text-gray-500">Monthly ledger inflows, outflows, and net</p>
                </div>
              </div>

              {monthlyTrends.length === 0 ? (
                <EmptyState
                  icon={TrendingUp}
                  title="No monthly trend data yet"
                  description="Record financial transactions or invoice payments to populate cash flow trends."
                />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={monthlyTrends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#16A34A" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#DC2626" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#DC2626" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="income"
                        name="Income"
                        stroke="#16A34A"
                        fill="url(#incomeGrad)"
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="expenses"
                        name="Expenses"
                        stroke="#DC2626"
                        fill="url(#expenseGrad)"
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="net"
                        name="Net Cash Flow"
                        stroke="#FF6F03"
                        fill="none"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-reude-charcoal flex items-center gap-2">
                    <PiggyBank className="h-4 w-4 text-reude-orange" />
                    Budget vs Actual Spend
                  </h2>
                  <p className="text-xs text-gray-500">Departmental budget allocations and utilization</p>
                </div>
              </div>

              {budgetVsActual.length === 0 ? (
                <EmptyState
                  icon={PiggyBank}
                  title="No budgets configured"
                  description="Create departmental budgets to monitor allocated vs spent amounts."
                />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={budgetVsActual} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                      <Legend />
                      <Bar dataKey="allocated_amount" name="Allocated" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="spent_amount" name="Spent" fill="#FF6F03" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Budget Utilization Table */}
          {budgetVsActual.length > 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-200">
                <h3 className="text-sm font-bold text-reude-charcoal">Department Budget Health</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                        Budget
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                        Fiscal Year
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-gray-500">
                        Allocated
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-gray-500">
                        Spent
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                        Utilization
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {budgetVsActual.map((b) => {
                      const pct = Math.min(100, Number(b.utilization_pct || 0));
                      const barColor =
                        pct >= 95 ? 'bg-reude-error' : pct >= 75 ? 'bg-reude-warning' : 'bg-reude-success';
                      return (
                        <tr key={b.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium text-reude-charcoal">
                            {b.name}
                            <span className="ml-2 text-xs text-gray-400">{b.department_code}</span>
                          </td>
                          <td className="px-4 py-3 text-gray-600">{b.fiscal_year}</td>
                          <td className="px-4 py-3 text-right font-medium text-reude-charcoal">
                            {formatCurrency(b.allocated_amount)}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700">
                            {formatCurrency(b.spent_amount)}
                          </td>
                          <td className="px-4 py-3 w-48">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                              </div>
                              <span className="text-xs font-semibold text-gray-600 w-12 text-right">
                                {b.utilization_pct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={b.status} variant={getStatusVariant(b.status)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
