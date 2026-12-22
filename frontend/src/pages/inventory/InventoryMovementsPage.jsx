import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  History,
  Search,
  Sliders,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  LoadingSpinner,
  PortalHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';
import { formatDateTime, getStatusVariant, unwrapList } from './inventoryUtils';

const TX_TYPE_OPTIONS = [
  { value: 'IN', label: 'Stock In (Receiving)', icon: ArrowDownLeft },
  { value: 'OUT', label: 'Stock Out (Dispatch)', icon: ArrowUpRight },
  { value: 'ADJUSTMENT', label: 'Stock Adjustment (+/-)', icon: Sliders },
];

export default function InventoryMovementsPage() {
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  // Form State
  const [txType, setTxType] = useState('IN');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [referenceType, setReferenceType] = useState('Manual');
  const [referenceId, setReferenceId] = useState('');
  const [notes, setNotes] = useState('');

  // Ledger Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');

    const [movRes, prodRes] = await Promise.allSettled([
      api.get('/inventory/stock-transactions/'),
      api.get('/inventory/products/'),
    ]);

    if (movRes.status === 'fulfilled') {
      setMovements(unwrapList(movRes.value.data));
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } else {
      setApiStatus('degraded');
      setError(movRes.reason?.message || 'Unable to load stock movements.');
    }

    if (prodRes.status === 'fulfilled') {
      setProducts(unwrapList(prodRes.value.data));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id) === String(productId)),
    [products, productId]
  );

  const stats = useMemo(() => {
    const total = movements.length;
    const inCount = movements.filter((m) => m.tx_type === 'IN').length;
    const outCount = movements.filter((m) => m.tx_type === 'OUT').length;
    const adjCount = movements.filter((m) => m.tx_type === 'ADJUSTMENT').length;
    return { total, inCount, outCount, adjCount };
  }, [movements]);

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== 'ALL' && m.tx_type !== typeFilter) return false;
      if (!q) return true;
      return (
        String(m.product_sku || '').toLowerCase().includes(q) ||
        String(m.product_name || '').toLowerCase().includes(q) ||
        String(m.reference_type || '').toLowerCase().includes(q) ||
        String(m.reference_id || '').toLowerCase().includes(q) ||
        String(m.notes || '').toLowerCase().includes(q) ||
        String(m.performed_by_email || '').toLowerCase().includes(q)
      );
    });
  }, [movements, typeFilter, searchQuery]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!productId) {
      showToast('Please select a product.', 'error');
      return;
    }

    const qtyNum = Number(quantity);
    if (Number.isNaN(qtyNum) || qtyNum === 0) {
      showToast('Quantity must be a non-zero number.', 'error');
      return;
    }
    if ((txType === 'IN' || txType === 'OUT') && qtyNum < 0) {
      showToast(`Quantity must be positive for Stock ${txType}.`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/inventory/stock-transactions/', {
        product: productId,
        tx_type: txType,
        quantity: qtyNum.toFixed(2),
        reference_type: referenceType.trim() || 'Manual',
        reference_id: referenceId.trim(),
        notes: notes.trim(),
      });
      showToast(`Recorded ${txType} movement of ${qtyNum} for ${selectedProduct?.sku || 'SKU'}.`);
      setQuantity('1');
      setReferenceId('');
      setNotes('');
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Failed to record stock movement.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Date', 'Type', 'SKU', 'Product', 'Quantity', 'Reference Type', 'Reference ID', 'Performed By', 'Notes'];
    const rows = filteredMovements.map((m) => [
      m.created_at,
      m.tx_type,
      m.product_sku,
      m.product_name,
      m.quantity,
      m.reference_type,
      m.reference_id,
      m.performed_by_email || '',
      m.notes || '',
    ]);
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reude_stock_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Stock Movements & Audit Ledger"
        subtitle="Record Stock In, Stock Out, and inventory adjustments with real-time ledger tracking"
        badgeLabel="INVENTORY"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchData}
        loading={loading}
      >
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-reude-border bg-white text-reude-text hover:bg-reude-surface transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Inventory Hub
        </Link>
      </PortalHeader>

      {toast && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Ledger Entries" value={stats.total} icon={History} />
        <StatCard label="Stock In Receipts" value={stats.inCount} icon={ArrowDownLeft} />
        <StatCard label="Stock Out Dispatches" value={stats.outCount} icon={ArrowUpRight} />
        <StatCard label="Adjustments" value={stats.adjCount} icon={Sliders} />
      </div>

      {/* Main Split: Movement Form + Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Record Movement Form */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-reude-border p-5 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-reude-brand" />
            <h2 className="text-base font-bold text-reude-text">Record Stock Movement</h2>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {TX_TYPE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = txType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTxType(opt.value)}
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-xs font-semibold transition ${
                    active
                      ? 'border-reude-brand bg-reude-brand/10 text-reude-brand'
                      : 'border-reude-border bg-white text-reude-muted hover:bg-reude-surface'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{opt.value}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-reude-muted mb-1">Product *</label>
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl bg-white"
              >
                <option value="">Select a SKU...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} (Avail: {p.available_quantity ?? p.quantity_on_hand})
                  </option>
                ))}
              </select>
            </div>

            {selectedProduct && (
              <div className="p-3 rounded-xl bg-reude-surface/60 border border-reude-border text-xs flex justify-between">
                <span className="text-reude-muted">On Hand: <strong>{selectedProduct.quantity_on_hand}</strong></span>
                <span className="text-reude-muted">Reserved: <strong>{selectedProduct.reserved_quantity}</strong></span>
                <span className="text-reude-text">Avail: <strong>{selectedProduct.available_quantity}</strong></span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-reude-muted mb-1">
                Quantity * {txType === 'ADJUSTMENT' && '(use negative to deduct)'}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">
                  Reference Type
                </label>
                <input
                  type="text"
                  value={referenceType}
                  onChange={(e) => setReferenceType(e.target.value)}
                  placeholder="Manual, PO, SO..."
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">
                  Reference ID
                </label>
                <input
                  type="text"
                  value={referenceId}
                  onChange={(e) => setReferenceId(e.target.value)}
                  placeholder="e.g. PO-104"
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-reude-muted mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason or warehouse notes..."
                className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover disabled:opacity-50 transition"
            >
              {submitting ? 'Submitting...' : `Submit ${txType} Movement`}
            </button>
          </form>
        </div>

        {/* Movements Ledger */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-reude-border overflow-hidden">
          <div className="p-4 border-b border-reude-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-reude-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search SKU, product, reference, notes..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-reude-border rounded-xl bg-white"
              >
                <option value="ALL">All Types</option>
                <option value="IN">IN</option>
                <option value="OUT">OUT</option>
                <option value="ADJUSTMENT">ADJUSTMENT</option>
                <option value="TRANSFER">TRANSFER</option>
                <option value="RESERVE">RESERVE</option>
                <option value="RELEASE">RELEASE</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredMovements.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-reude-border text-reude-text hover:bg-reude-surface disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>

          {loading ? (
            <div className="p-10">
              <LoadingSpinner label="Loading movements ledger..." />
            </div>
          ) : filteredMovements.length === 0 ? (
            <EmptyState
              icon={History}
              title="No stock movements found"
              description="Record a Stock In, Stock Out, or Adjustment to see entries in the ledger."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-reude-surface/60 border-b border-reude-border text-xs uppercase text-reude-muted">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Timestamp</th>
                    <th className="text-left px-4 py-3 font-semibold">Type</th>
                    <th className="text-left px-4 py-3 font-semibold">Product</th>
                    <th className="text-right px-4 py-3 font-semibold">Qty</th>
                    <th className="text-left px-4 py-3 font-semibold">Reference</th>
                    <th className="text-left px-4 py-3 font-semibold">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-reude-border">
                  {filteredMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-reude-surface/40 transition">
                      <td className="px-4 py-3 text-xs text-reude-muted whitespace-nowrap">
                        {formatDateTime(m.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge variant={getStatusVariant(m.tx_type)}>
                          {m.tx_type}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-reude-text">{m.product_name}</div>
                        <div className="text-xs text-reude-muted font-mono">{m.product_sku}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-reude-text">
                        {Number(m.quantity)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-reude-text">
                          {m.reference_type || 'Manual'}
                          {m.reference_id ? ` · ${m.reference_id}` : ''}
                        </div>
                        {m.notes && <div className="text-reude-muted truncate max-w-[200px]">{m.notes}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs text-reude-muted">
                        {m.performed_by_email || 'System'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
