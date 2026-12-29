import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import api from '../../api/axios';
import { formatCurrency, unwrapList } from './salesUtils';

const ORDER_STATUS_BADGE = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  CONFIRMED: 'bg-blue-50 text-blue-700 border-blue-200',
  FULFILLED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function SalesOrdersTab({ onDataChanged }) {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    customer: '',
    tax_amount: '0.00',
    notes: '',
    items: [{ product: '', quantity: '1', unit_price: '0.00' }],
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ordRes, custRes, catRes] = await Promise.all([
        api.get('/sales/orders/', {
          params: {
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(search.trim() ? { search: search.trim() } : {}),
          },
        }),
        api.get('/sales/customers/'),
        api.get('/inventory/catalog-options/'),
      ]);
      setOrders(unwrapList(ordRes.data));
      setCustomers(unwrapList(custRes.data));
      setCatalog(Array.isArray(catRes.data) ? catRes.data : unwrapList(catRes.data));
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Unable to load sales orders.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleProductChange = (idx, productId) => {
    const prod = catalog.find((p) => String(p.id) === String(productId));
    setForm((prev) => {
      const items = [...prev.items];
      items[idx] = {
        ...items[idx],
        product: productId,
        unit_price: prod ? String(prod.unit_price) : items[idx].unit_price,
      };
      return { ...prev, items };
    });
  };

  const addItemRow = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, { product: '', quantity: '1', unit_price: '0.00' }],
    }));
  };

  const removeItemRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        customer: form.customer,
        tax_amount: Number(form.tax_amount || 0).toFixed(2),
        notes: form.notes,
        items: form.items
          .filter((i) => i.product && Number(i.quantity) > 0)
          .map((i) => ({
            product: i.product,
            quantity: Number(i.quantity).toFixed(2),
            unit_price: Number(i.unit_price || 0).toFixed(2),
          })),
      };
      await api.post('/sales/orders/', payload);
      setShowModal(false);
      setForm({
        customer: '',
        tax_amount: '0.00',
        notes: '',
        items: [{ product: '', quantity: '1', unit_price: '0.00' }],
      });
      showToast('Sales order created (Draft). Confirm it to reserve inventory stock.');
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          JSON.stringify(err?.response?.data || {}) ||
          'Failed to create sales order.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (orderId, actionName) => {
    setError('');
    try {
      await api.post(`/sales/orders/${orderId}/${actionName}/`);
      showToast(
        actionName === 'confirm'
          ? 'Order confirmed & stock reserved in Inventory queue!'
          : actionName === 'fulfill'
            ? 'Order fulfilled & inventory stock deducted.'
            : 'Order cancelled & reserved stock released.'
      );
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setError(err?.response?.data?.detail || `Unable to ${actionName} order.`);
    }
  };

  const handleDelete = async (orderId) => {
    setError('');
    try {
      await api.delete(`/sales/orders/${orderId}/`);
      showToast('Draft order deleted.');
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setError(err?.response?.data?.detail || 'Only draft orders can be deleted.');
    }
  };

  const draftCount = orders.filter((o) => o.status === 'DRAFT').length;
  const confirmedCount = orders.filter((o) => o.status === 'CONFIRMED').length;
  const fulfilledCount = orders.filter((o) => o.status === 'FULFILLED').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Sales Orders & Inventory Connect</h2>
          <p className="text-sm text-slate-500">
            Create product orders from Inventory catalog and confirm them to reserve stock in the
            Inventory Fulfillment Queue.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-reude-orange px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-reude-orange/90"
        >
          <Plus className="h-4 w-4" />
          New Inventory Order
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Draft Orders</span>
            <ShoppingCart className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{draftCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Reserved / In Inventory Queue</span>
            <Package className="h-4 w-4 text-blue-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-700">{confirmedCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Fulfilled</span>
            <Truck className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{fulfilledCount}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order # or customer..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-reude-orange focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-reude-orange focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="CONFIRMED">Confirmed (Reserved)</option>
          <option value="FULFILLED">Fulfilled</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading sales orders...</div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No inventory-linked sales orders found. Create one to reserve stock in Inventory.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Inventory Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      {order.order_number}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {order.customer_name || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {(order.items || []).map((it) => (
                        <div key={it.id || it.product}>
                          {it.product_sku || it.product_name} × {it.quantity}
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatCurrency(order.total_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          ORDER_STATUS_BADGE[order.status] || ORDER_STATUS_BADGE.DRAFT
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {order.status === 'DRAFT' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAction(order.id, 'confirm')}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                              title="Confirm & reserve stock in Inventory"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(order.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete draft"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        {order.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            onClick={() => handleAction(order.id, 'cancel')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            title="Cancel & release reserved stock"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">New Inventory-Linked Sales Order</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Customer *</label>
                <select
                  required
                  value={form.customer}
                  onChange={(e) => setForm({ ...form, customer: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name} ({c.contact_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Inventory Products *
                  </label>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="text-xs font-semibold text-reude-orange hover:underline"
                  >
                    + Add Product
                  </button>
                </div>
                {form.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <select
                      required
                      value={item.product}
                      onChange={(e) => handleProductChange(idx, e.target.value)}
                      className="col-span-6 rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                    >
                      <option value="">Select SKU...</option>
                      {catalog.map((p) => (
                        <option key={p.id} value={p.id} disabled={!p.is_available}>
                          {p.sku} — {p.name} ({p.is_available ? 'In Stock' : 'Out of Stock'})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={item.quantity}
                      onChange={(e) => {
                        const items = [...form.items];
                        items[idx] = { ...items[idx], quantity: e.target.value };
                        setForm({ ...form, items });
                      }}
                      placeholder="Qty"
                      className="col-span-2 rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={item.unit_price}
                      onChange={(e) => {
                        const items = [...form.items];
                        items[idx] = { ...items[idx], unit_price: e.target.value };
                        setForm({ ...form, items });
                      }}
                      placeholder="Price"
                      className="col-span-3 rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                    />
                    {form.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="col-span-1 flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Tax Amount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.tax_amount}
                    onChange={(e) => setForm({ ...form, tax_amount: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Notes</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Delivery / PO note..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-reude-orange px-4 py-2 text-sm font-semibold text-white hover:bg-reude-orange/90 disabled:opacity-60"
                >
                  {submitting ? 'Creating...' : 'Create Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
