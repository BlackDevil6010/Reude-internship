import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Layers,
  PackageCheck,
  Search,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  LoadingSpinner,
  PortalHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';
import { formatCurrency, formatDateTime, unwrapList } from './inventoryUtils';

const ORDER_STATUS_VARIANT = {
  CONFIRMED: 'info',
  FULFILLED: 'success',
  PENDING: 'warning',
  CANCELLED: 'error',
};

export default function SalesConnectPage() {
  const [queue, setQueue] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fulfillingId, setFulfillingId] = useState(null);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const [queueSearch, setQueueSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [catalogSearch, setCatalogSearch] = useState('');

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');

    const [queueRes, catalogRes] = await Promise.allSettled([
      api.get('/sales/fulfillment-queue/'),
      api.get('/inventory/catalog-options/'),
    ]);

    if (queueRes.status === 'fulfilled') {
      setQueue(unwrapList(queueRes.value.data));
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } else {
      setApiStatus('degraded');
      setError(queueRes.reason?.message || 'Unable to load sales fulfillment queue.');
    }

    if (catalogRes.status === 'fulfilled') {
      setCatalog(unwrapList(catalogRes.value.data));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleFulfill = async (order) => {
    setFulfillingId(order.id);
    try {
      const res = await api.post(`/sales/fulfillment-queue/${order.id}/fulfill/`);
      const alerts = res.data?.low_stock_alerts || [];
      if (alerts.length > 0) {
        showToast(
          `Fulfilled ${order.order_number}. Warning: ${alerts.length} SKU(s) hit low stock!`,
          'warning'
        );
      } else {
        showToast(`Fulfilled & dispatched ${order.order_number}.`);
      }
      await fetchData();
    } catch (err) {
      showToast(err?.message || `Failed to fulfill ${order.order_number}.`, 'error');
    } finally {
      setFulfillingId(null);
    }
  };

  const confirmedOrders = useMemo(
    () => queue.filter((o) => String(o.fulfillment_status).toUpperCase() === 'CONFIRMED'),
    [queue]
  );
  const fulfilledOrders = useMemo(
    () => queue.filter((o) => String(o.fulfillment_status).toUpperCase() === 'FULFILLED'),
    [queue]
  );
  const pendingUnits = useMemo(
    () =>
      confirmedOrders.reduce(
        (sum, o) => sum + (o.items || []).reduce((s, item) => s + Number(item.quantity || 0), 0),
        0
      ),
    [confirmedOrders]
  );
  const atpReadyCount = useMemo(
    () =>
      catalog.filter((p) => {
        const avail = Number(p.available_quantity ?? p.quantity_on_hand ?? 0);
        return avail > 0;
      }).length,
    [catalog]
  );

  const filteredQueue = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return queue.filter((o) => {
      const status = String(o.fulfillment_status || '').toUpperCase();
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (!q) return true;
      const orderMatch =
        String(o.order_number || '').toLowerCase().includes(q) ||
        String(o.delivery_reference || '').toLowerCase().includes(q);
      const itemMatch = (o.items || []).some(
        (it) =>
          String(it.product_sku || '').toLowerCase().includes(q) ||
          String(it.product_name || '').toLowerCase().includes(q)
      );
      return orderMatch || itemMatch;
    });
  }, [queue, queueSearch, statusFilter]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalog.filter(
      (p) =>
        !q ||
        String(p.sku || '').toLowerCase().includes(q) ||
        String(p.name || '').toLowerCase().includes(q)
    );
  }, [catalog, catalogSearch]);

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-reude-error text-white border-red-700'
              : toast.type === 'warning'
                ? 'bg-reude-warning text-white border-amber-700'
                : 'bg-reude-charcoal text-white border-gray-700'
          }`}
        >
          {toast.type === 'error' || toast.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-reude-orange" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <PortalHeader
        title="Sales Team Connect — Fulfillment Queue"
        subtitle="Dispatch confirmed Sales orders, track delivery references, and verify ATP catalog stock"
        badgeLabel="SALES CONNECT"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchData}
      />

      {/* Quick Nav Links */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-reude-charcoal hover:border-reude-orange hover:text-reude-orange transition-colors shadow-sm"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Inventory Overview
        </Link>
        <Link
          to="/inventory/planning"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-reude-charcoal hover:border-reude-orange hover:text-reude-orange transition-colors shadow-sm"
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Stock Planning &amp; MRP
          <ArrowRight className="h-3 w-3 opacity-60" />
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Ready to Fulfill"
          value={String(confirmedOrders.length)}
          subtitle="Confirmed sales orders"
          icon={ShoppingCart}
          accentColor="info"
        />
        <StatCard
          title="Units to Dispatch"
          value={String(pendingUnits)}
          subtitle="Across open queue"
          icon={Truck}
          accentColor="orange"
        />
        <StatCard
          title="Fulfilled Orders"
          value={String(fulfilledOrders.length)}
          subtitle="Completed dispatches"
          icon={PackageCheck}
          accentColor="success"
        />
        <StatCard
          title="ATP Ready SKUs"
          value={String(atpReadyCount)}
          subtitle={`Of ${catalog.length} catalog SKUs`}
          icon={Layers}
          accentColor="success"
        />
      </div>

      {/* Fulfillment Queue Table */}
      <div className="bg-white border border-gray-200/90 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-reude-charcoal">
              Sales Fulfillment Queue
            </h2>
            <p className="text-xs text-gray-500">
              Scoped cross-department feed — exposes SKU, quantity, status, and delivery reference
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder="Search order or SKU..."
                className="pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg w-48 focus:outline-none focus:border-reude-orange"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg text-reude-charcoal focus:outline-none focus:border-reude-orange"
            >
              <option value="ALL">All Statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="FULFILLED">Fulfilled</option>
            </select>
          </div>
        </div>

        {loading && queue.length === 0 ? (
          <div className="py-12">
            <LoadingSpinner size="md" label="Loading fulfillment queue..." />
          </div>
        ) : filteredQueue.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="No orders in fulfillment queue"
            description={
              queue.length === 0
                ? 'Confirmed Sales orders awaiting dispatch will appear here automatically.'
                : 'No orders match your search or status filter.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] tracking-wider border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3">Order / Delivery Ref</th>
                  <th className="px-4 py-3">Line Items (SKU &amp; Product)</th>
                  <th className="px-4 py-3 text-right">Total Qty</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredQueue.map((order) => {
                  const status = String(order.fulfillment_status || '').toUpperCase();
                  const items = order.items || [];
                  const totalQty = items.reduce((s, it) => s + Number(it.quantity || 0), 0);
                  const isConfirmed = status === 'CONFIRMED';
                  const isFulfilling = fulfillingId === order.id;

                  return (
                    <tr key={order.id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono font-bold text-reude-charcoal">
                          {order.order_number}
                        </div>
                        <div className="text-[11px] text-gray-500 font-mono">
                          Ref: {order.delivery_reference || `SO-${order.order_number}`}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        {items.length === 0 ? (
                          <span className="text-gray-400">No items</span>
                        ) : (
                          <div className="space-y-1">
                            {items.map((it, idx) => (
                              <div key={`${it.product_id || it.product_sku}-${idx}`} className="flex items-center gap-2">
                                <span className="font-mono font-semibold text-reude-charcoal">
                                  {it.product_sku}
                                </span>
                                <span className="text-gray-500 truncate max-w-[200px]">
                                  {it.product_name}
                                </span>
                                <span className="text-[11px] font-mono text-gray-600">
                                  ×{it.quantity}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-reude-charcoal align-top tabular-nums">
                        {totalQty}
                      </td>
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap align-top">
                        {formatDateTime(order.created_at)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <StatusBadge
                          label={status || 'UNKNOWN'}
                          variant={ORDER_STATUS_VARIANT[status] || 'neutral'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                        {isConfirmed ? (
                          <button
                            type="button"
                            onClick={() => handleFulfill(order)}
                            disabled={isFulfilling}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-60"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            {isFulfilling ? 'Fulfilling...' : 'Fulfill Order'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-gray-400 font-medium">Dispatched</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ATP Catalog Check */}
      {catalog.length > 0 && (
        <div className="bg-white border border-gray-200/90 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-reude-charcoal flex items-center gap-2">
                <Layers className="w-4 h-4 text-reude-orange" />
                Catalog Available-to-Promise (ATP)
              </h2>
              <p className="text-xs text-gray-500">
                Live stock availability from <code className="font-mono">/api/inventory/catalog-options/</code>
              </p>
            </div>
            <input
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Filter SKU or name..."
              className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 bg-gray-50 sm:w-52 focus:outline-none focus:border-reude-orange"
            />
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-h-64 overflow-y-auto">
            {filteredCatalog.map((p) => {
              const avail = Number(p.available_quantity ?? p.quantity_on_hand ?? 0);
              const reorder = Number(p.reorder_level ?? 5);
              const variant = avail > reorder ? 'success' : avail > 0 ? 'warning' : 'error';
              const label = avail > reorder ? 'ATP Ready' : avail > 0 ? 'Low ATP' : 'Backorder';
              return (
                <div
                  key={p.id || p.sku}
                  className="p-3 rounded-xl border border-gray-200 text-xs flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-reude-charcoal truncate">
                        {p.sku}
                      </span>
                      <StatusBadge label={label} variant={variant} showDot={false} />
                    </div>
                    <div className="text-[11px] text-gray-500 truncate mt-0.5">{p.name}</div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px] font-mono">
                    <span className="font-semibold text-reude-charcoal">
                      {p.selling_price !== undefined ? formatCurrency(p.selling_price) : '—'}
                    </span>
                    <span className="text-gray-500">{avail} avail</span>
                  </div>
                </div>
              );
            })}
            {filteredCatalog.length === 0 && (
              <p className="text-xs text-gray-400 col-span-full text-center py-4">
                No matching catalog SKUs.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
