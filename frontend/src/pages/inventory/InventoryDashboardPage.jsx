import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Boxes,
  CalendarDays,
  DollarSign,
  Package,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateTime,
  getStatusVariant,
  unwrapList,
} from './inventoryUtils';

const PIE_COLORS = ['#FF6F03', '#2563EB', '#16A34A', '#D97706', '#6B7280'];

export default function InventoryDashboardPage({ readOnly = false }) {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');

    const [dashRes, prodRes, movRes] = await Promise.allSettled([
      api.get('/inventory/dashboard/'),
      api.get('/inventory/products/'),
      api.get('/inventory/stock-transactions/'),
    ]);

    if (dashRes.status === 'fulfilled') {
      setDashboard(dashRes.value.data || {});
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } else {
      setApiStatus('degraded');
      setError(dashRes.reason?.message || 'Unable to load inventory dashboard.');
    }

    if (prodRes.status === 'fulfilled') {
      setProducts(unwrapList(prodRes.value.data));
    }
    if (movRes.status === 'fulfilled') {
      setMovements(unwrapList(movRes.value.data));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const totalProducts = dashboard?.total_products ?? products.length ?? 0;
  const availableStock =
    dashboard?.available_stock ??
    dashboard?.total_available_stock ??
    products.reduce(
      (sum, p) => sum + Math.max(0, Number(p.quantity_on_hand || 0) - Number(p.reserved_quantity || 0)),
      0
    );
  const lowStockCount =
    dashboard?.low_stock_count ??
    (Array.isArray(dashboard?.low_stock_alerts) ? dashboard.low_stock_alerts.length : 0);
  const outOfStockCount = dashboard?.out_of_stock_count ?? 0;
  const totalValuation =
    dashboard?.total_valuation ?? dashboard?.inventory_valuation ?? dashboard?.stock_value ?? 0;

  const lowStockAlerts = Array.isArray(dashboard?.low_stock_alerts)
    ? dashboard.low_stock_alerts
    : products.filter((p) => {
        const avail = Number(p.quantity_on_hand || 0) - Number(p.reserved_quantity || 0);
        return avail <= Number(p.reorder_level || 0);
      });

  const recentMovements = Array.isArray(dashboard?.recent_movements)
    ? dashboard.recent_movements
    : movements.slice(0, 8);

  const valuationChartData =
    Array.isArray(dashboard?.category_valuation) && dashboard.category_valuation.length > 0
      ? dashboard.category_valuation
      : products.slice(0, 8).map((p) => ({
          name: p.name,
          value: Number(p.quantity_on_hand || 0) * Number(p.purchase_price || p.selling_price || 0),
          on_hand: Number(p.quantity_on_hand || 0),
        }));

  const stockHealthData = [
    {
      name: 'Healthy',
      value: Math.max(0, totalProducts - lowStockCount - outOfStockCount),
    },
    { name: 'Low Stock', value: lowStockCount },
    { name: 'Out of Stock', value: outOfStockCount },
  ].filter((d) => d.value > 0);

  const quickLinks = [
    { to: '/inventory/planning', label: 'Stock Planning & MRP', icon: CalendarDays },
    { to: '/inventory/sales-connect', label: 'Sales Connect', icon: ShoppingCart },
    { to: '/inventory/products', label: 'Products & Categories', icon: Boxes },
    { to: '/inventory/movements', label: 'Stock Movements', icon: ArrowLeftRight },
    { to: '/inventory/suppliers', label: 'Suppliers', icon: Truck },
    { to: '/inventory/procurement', label: 'Procurement & POs', icon: Package },
  ];

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Inventory & Procurement Portal"
        subtitle={`Stock levels, valuation, reorder alerts, and procurement — ${user?.email || ''}`}
        badgeLabel="INVENTORY"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchDashboard}
      />

      {!readOnly && (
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
      )}

      {loading && !dashboard ? (
        <div className="py-16">
          <LoadingSpinner size="lg" label="Loading inventory analytics..." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Tracked SKUs"
              value={String(totalProducts)}
              subtitle={`${availableStock} units available`}
              icon={Boxes}
              accentColor="orange"
            />
            <StatCard
              title="Inventory Valuation"
              value={formatCompactCurrency(totalValuation)}
              subtitle="Cost value on hand"
              icon={DollarSign}
              accentColor="success"
            />
            <StatCard
              title="Low Stock Alerts"
              value={String(lowStockCount)}
              subtitle="At or below reorder level"
              icon={AlertTriangle}
              accentColor="warning"
            />
            <StatCard
              title="Out of Stock"
              value={String(outOfStockCount)}
              subtitle="Requires immediate restock"
              icon={Package}
              accentColor="error"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h2 className="text-base font-semibold text-reude-charcoal mb-1">
                Stock Valuation Breakdown
              </h2>
              <p className="text-xs text-gray-500 mb-4">
                Inventory value across categories or top SKUs
              </p>
              {valuationChartData.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title="No valuation data"
                  description="Add products and stock quantities to view valuation charts."
                />
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={valuationChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                      <Bar dataKey="value" name="Valuation" fill="#FF6F03" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h2 className="text-base font-semibold text-reude-charcoal mb-1">
                Stock Health
              </h2>
              <p className="text-xs text-gray-500 mb-4">SKU availability distribution</p>
              {stockHealthData.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="No SKU data"
                  description="Stock health will display once products exist."
                />
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stockHealthData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={85}
                        label
                      >
                        {stockHealthData.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Low Stock Alerts */}
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-reude-warning" />
                  <h2 className="text-base font-semibold text-reude-charcoal">
                    Low-Stock Alerts
                  </h2>
                </div>
                {!readOnly && (
                  <Link
                    to="/inventory/procurement"
                    className="text-xs font-semibold text-reude-orange hover:underline"
                  >
                    Create Purchase Request
                  </Link>
                )}
              </div>
              {lowStockAlerts.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title="All stock levels healthy"
                  description="No products are currently at or below their reorder level."
                />
              ) : (
                <div className="divide-y divide-gray-100">
                  {lowStockAlerts.slice(0, 6).map((item) => {
                    const avail =
                      item.available_quantity ??
                      Number(item.quantity_on_hand || 0) - Number(item.reserved_quantity || 0);
                    return (
                      <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-reude-charcoal truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-gray-500">
                            SKU: {item.sku} • Reorder at {item.reorder_level}
                          </p>
                        </div>
                        <StatusBadge
                          label={`${avail} avail`}
                          variant={avail <= 0 ? 'error' : 'warning'}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Movements */}
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="h-5 w-5 text-reude-orange" />
                  <h2 className="text-base font-semibold text-reude-charcoal">
                    Recent Stock Movements
                  </h2>
                </div>
                {!readOnly && (
                  <Link
                    to="/inventory/movements"
                    className="text-xs font-semibold text-reude-orange hover:underline"
                  >
                    Full Ledger
                  </Link>
                )}
              </div>
              {recentMovements.length === 0 ? (
                <EmptyState
                  icon={ArrowLeftRight}
                  title="No recent movements"
                  description="Stock receipts, sales deductions, and adjustments appear here."
                />
              ) : (
                <div className="divide-y divide-gray-100">
                  {recentMovements.slice(0, 6).map((mov) => {
                    const txType = String(mov.transaction_type || mov.tx_type || 'ADJUSTMENT').toUpperCase();
                    return (
                      <div key={mov.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-reude-charcoal truncate">
                            {mov.product_name || mov.product?.name || mov.product}
                          </p>
                          <p className="text-xs text-gray-500">
                            {formatDateTime(mov.created_at)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-reude-charcoal">
                            {mov.quantity ?? mov.quantity_delta}
                          </span>
                          <StatusBadge label={txType} variant={getStatusVariant(txType)} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
