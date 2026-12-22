import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  DollarSign,
  FolderKanban,
  Megaphone,
  ShoppingCart,
  Target,
  TrendingUp,
  Users,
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
import { formatCompactCurrency, formatCurrency, unwrapList } from './salesUtils';

export default function SalesDashboardPage() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [targets, setTargets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');

    const [dashRes, campRes, targetRes] = await Promise.allSettled([
      api.get('/sales/dashboard/'),
      api.get('/marketing/campaigns/'),
      api.get('/sales/targets/'),
    ]);

    if (dashRes.status === 'fulfilled') {
      setDashboard(dashRes.value.data || {});
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } else {
      setApiStatus('degraded');
      setError(dashRes.reason?.message || 'Unable to load sales dashboard metrics.');
    }

    if (campRes.status === 'fulfilled') {
      setCampaigns(unwrapList(campRes.value.data));
    }
    if (targetRes.status === 'fulfilled') {
      setTargets(unwrapList(targetRes.value.data));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const totalRevenue =
    dashboard?.total_revenue ?? dashboard?.revenue ?? dashboard?.orders_revenue ?? 0;
  const openLeads =
    dashboard?.open_leads ?? dashboard?.leads_count ?? dashboard?.total_leads ?? 0;
  const pipelineValue =
    dashboard?.pipeline_value ?? dashboard?.opportunities_value ?? 0;
  const activeCampaigns =
    dashboard?.active_campaigns ??
    campaigns.filter((c) => String(c.status).toUpperCase() === 'ACTIVE').length;
  const conversionRate =
    dashboard?.conversion_rate ?? dashboard?.lead_conversion_rate ?? 0;

  const monthlyTrends = Array.isArray(dashboard?.monthly_trends)
    ? dashboard.monthly_trends
    : Array.isArray(dashboard?.sales_trends)
      ? dashboard.sales_trends
      : [];

  const campaignChartData =
    Array.isArray(dashboard?.campaign_performance) && dashboard.campaign_performance.length > 0
      ? dashboard.campaign_performance
      : campaigns.slice(0, 6).map((c) => ({
          name: c.name,
          budget: Number(c.budget || 0),
          spent: Number(c.spent || 0),
          leads: Number(c.leads_generated || 0),
          conversions: Number(c.conversions || 0),
        }));

  const targetList =
    Array.isArray(dashboard?.sales_targets) && dashboard.sales_targets.length > 0
      ? dashboard.sales_targets
      : targets;

  const quickLinks = [
    { to: '/sales/project-connect', label: 'Project Connect', icon: FolderKanban },
    { to: '/sales/leads', label: 'Leads Pipeline', icon: Users },
    { to: '/sales/customers', label: 'Customers', icon: Users },
    { to: '/sales/opportunities', label: 'Opportunities', icon: TrendingUp },
    { to: '/sales/orders', label: 'Sales Orders', icon: ShoppingCart },
    { to: '/sales/campaigns', label: 'Campaigns', icon: Megaphone },
  ];

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Sales & Marketing Portal"
        subtitle={`Lead pipeline, opportunities, orders, and campaigns — ${user?.email || ''}`}
        badgeLabel="SALES_MARKETING"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchDashboard}
      />

      {/* Quick Module Navigation */}
      <div className="flex flex-wrap gap-2">
        {quickLinks.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-reude-charcoal hover:border-reude-orange hover:text-reude-orange transition-colors shadow-sm"
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
              <ArrowRight className="h-3 w-3 opacity-60" />
            </Link>
          );
        })}
      </div>

      {loading && !dashboard ? (
        <div className="py-16">
          <LoadingSpinner size="lg" label="Loading sales analytics..." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Sales Revenue"
              value={formatCompactCurrency(totalRevenue)}
              subtitle={`${dashboard?.orders_count ?? dashboard?.total_orders ?? 0} total orders`}
              icon={DollarSign}
              accentColor="success"
            />
            <StatCard
              title="Open Leads"
              value={String(openLeads)}
              subtitle={`${Number(conversionRate || 0).toFixed(1)}% conversion rate`}
              icon={Users}
              accentColor="orange"
            />
            <StatCard
              title="Pipeline Value"
              value={formatCompactCurrency(pipelineValue)}
              subtitle={`${dashboard?.open_opportunities ?? 0} active opportunities`}
              icon={TrendingUp}
              accentColor="info"
            />
            <StatCard
              title="Active Campaigns"
              value={String(activeCampaigns)}
              subtitle={`${campaigns.length} total campaigns`}
              icon={Megaphone}
              accentColor="warning"
            />
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-reude-charcoal">
                    Monthly Sales Trends
                  </h2>
                  <p className="text-xs text-gray-500">Revenue and order volume over time</p>
                </div>
              </div>
              {monthlyTrends.length === 0 ? (
                <EmptyState
                  icon={TrendingUp}
                  title="No trend data yet"
                  description="Monthly revenue trends will appear once sales orders are recorded."
                />
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={monthlyTrends}>
                      <defs>
                        <linearGradient id="salesRevGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#FF6F03" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#FF6F03" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        name="Revenue"
                        stroke="#FF6F03"
                        strokeWidth={2}
                        fill="url(#salesRevGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-reude-charcoal">
                    Campaign Performance
                  </h2>
                  <p className="text-xs text-gray-500">Budget vs Spent across campaigns</p>
                </div>
              </div>
              {campaignChartData.length === 0 ? (
                <EmptyState
                  icon={Megaphone}
                  title="No campaign analytics"
                  description="Create marketing campaigns to track budget utilization and leads."
                />
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={campaignChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                      <Legend />
                      <Bar dataKey="budget" name="Budget" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="spent" name="Spent" fill="#FF6F03" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Sales Targets Progress */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-reude-orange" />
                <div>
                  <h2 className="text-base font-semibold text-reude-charcoal">
                    Sales Targets Progress
                  </h2>
                  <p className="text-xs text-gray-500">Quota attainment by period or rep</p>
                </div>
              </div>
            </div>

            {targetList.length === 0 ? (
              <EmptyState
                icon={Target}
                title="No sales targets configured"
                description="Sales targets from the backend will display quota progress here."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {targetList.map((t, idx) => {
                  const targetAmt = Number(t.target_amount ?? t.target ?? 0);
                  const achievedAmt = Number(t.achieved_amount ?? t.achieved ?? 0);
                  const pct =
                    targetAmt > 0 ? Math.min(100, Math.round((achievedAmt / targetAmt) * 100)) : 0;

                  return (
                    <div
                      key={t.id || idx}
                      className="rounded-lg border border-gray-200 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-reude-charcoal truncate">
                          {t.period || t.name || t.title || `Target #${idx + 1}`}
                        </span>
                        <StatusBadge
                          label={`${pct}%`}
                          variant={pct >= 100 ? 'success' : pct >= 60 ? 'brand' : 'warning'}
                        />
                      </div>
                      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-reude-orange rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-gray-500">
                        <span>Achieved: {formatCompactCurrency(achievedAmt)}</span>
                        <span>Goal: {formatCompactCurrency(targetAmt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
