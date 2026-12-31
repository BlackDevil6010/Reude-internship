import React, { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { adjustStock } from '../redux/slices/productsSlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import {
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  ArrowDownLeft,
  Package,
  RefreshCw,
  Boxes,
  Plus
} from 'lucide-react';

export default function StockAlertsPage({ onNavigate }) {
  const dispatch = useDispatch();
  const products = useSelector(state => state.products.items || []);
  const { format } = useCurrency();

  const [restockModalItem, setRestockModalItem] = useState(null);
  const [restockQty, setRestockQty] = useState(20);
  const [successMsg, setSuccessMsg] = useState('');
  const [restockError, setRestockError] = useState('');
  const [restocking, setRestocking] = useState(false);

  // Categorize products by alert levels
  const { criticalItems, warningItems, healthyItems } = useMemo(() => {
    const critical = [];
    const warning = [];
    const healthy = [];

    products.forEach(p => {
      const stock = Number(p.stock) || 0;
      const threshold = Number(p.reorderLevel) || 5;

      if (stock <= 0 || stock <= Math.floor(threshold / 2)) {
        critical.push(p);
      } else if (stock <= threshold) {
        warning.push(p);
      } else {
        healthy.push(p);
      }
    });

    return { criticalItems: critical, warningItems: warning, healthyItems: healthy };
  }, [products]);

  const alertItems = [...criticalItems, ...warningItems];

  const handleQuickRestock = async (e) => {
    e.preventDefault();
    if (!restockModalItem || restockQty <= 0) return;

    const qty = Number(restockQty);
    setRestocking(true);
    setRestockError('');
    try {
      await dispatch(adjustStock({
        productId: restockModalItem.id,
        delta: qty,
        txType: 'IN',
        referenceType: 'RestockAlert',
        referenceId: 'RESTOCK-ALERT-FAST',
        notes: `Urgent threshold replenishment for ${restockModalItem.name}`
      })).unwrap();

      setSuccessMsg(`Restocked +${qty} units of ${restockModalItem.name}. Health status updated!`);
      setTimeout(() => setSuccessMsg(''), 4500);

      setRestockModalItem(null);
      setRestockQty(20);
    } catch (err) {
      setRestockError(typeof err === 'string' ? err : err?.message || 'Failed to restock item.');
    } finally {
      setRestocking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Stock Reorder &amp; Safety Threshold Alerts
            </h1>
            <span className={`text-xs px-2.5 py-0.5 rounded-full font-mono font-semibold ${
              alertItems.length > 0
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
            }`}>
              {alertItems.length} Warnings
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time automated safety monitoring highlighting items below or approaching minimum stock thresholds
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate?.('stock-in')}
          className="self-start sm:self-auto px-4 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#ea580c] text-white rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95"
        >
          <ArrowDownLeft className="w-4 h-4" />
          <span>Go to Stock Inward &rarr;</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* KPI Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Critical Card */}
        <div className="p-4 rounded-xl bg-red-50/60 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-red-800 dark:text-red-300 uppercase tracking-wider">
              Critical Low / Zero Stock
            </p>
            <p className="text-2xl font-bold text-red-900 dark:text-red-100 mt-1 tabular-nums">
              {criticalItems.length} <span className="text-xs font-normal text-slate-500">Items</span>
            </p>
            <p className="text-[11px] text-red-700 dark:text-red-400 mt-0.5">
              Stock &le; 50% of threshold or depleted
            </p>
          </div>
          <ShieldAlert className="w-8 h-8 text-red-500 opacity-80" />
        </div>

        {/* Warning Card */}
        <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
              Reorder Threshold Warnings
            </p>
            <p className="text-2xl font-bold text-amber-900 dark:text-amber-100 mt-1 tabular-nums">
              {warningItems.length} <span className="text-xs font-normal text-slate-500">Items</span>
            </p>
            <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
              At or approaching reorder level
            </p>
          </div>
          <AlertTriangle className="w-8 h-8 text-amber-500 opacity-80" />
        </div>

        {/* Healthy Card */}
        <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
              Healthy Stock Levels
            </p>
            <p className="text-2xl font-bold text-emerald-900 dark:text-emerald-100 mt-1 tabular-nums">
              {healthyItems.length} <span className="text-xs font-normal text-slate-500">Items</span>
            </p>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
              Adequate buffer inventory in stock
            </p>
          </div>
          <CheckCircle2 className="w-8 h-8 text-emerald-500 opacity-80" />
        </div>
      </div>

      {/* Alert Items Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Items Requiring Restock Attention
            </h2>
            <p className="text-[11px] text-slate-400">
              Immediate action recommended to prevent production stockouts
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold">
                <th className="py-3 px-4">Urgency</th>
                <th className="py-3 px-4">SKU / Code</th>
                <th className="py-3 px-4">Item Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Current Stock</th>
                <th className="py-3 px-4 text-right">Safety Threshold</th>
                <th className="py-3 px-4 text-right">Suggested Order Qty</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {alertItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400 dark:text-slate-500">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3 opacity-90" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      All inventory stock levels are healthy!
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-sm mx-auto">
                      There are currently zero items below their minimum safety thresholds.
                    </p>
                  </td>
                </tr>
              ) : (
                alertItems.map(item => {
                  const isDepleted = item.stock <= 0;
                  const isCritical = item.stock <= Math.floor(item.reorderLevel / 2);
                  const suggestedOrder = Math.max(item.reorderLevel * 2 - item.stock, item.reorderLevel);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 px-4">
                        {isDepleted ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/60 px-2 py-0.5 rounded">
                            <ShieldAlert className="w-3 h-3" />
                            Depleted
                          </span>
                        ) : isCritical ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/60 px-2 py-0.5 rounded">
                            <ShieldAlert className="w-3 h-3" />
                            Critical Low
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded">
                            <AlertTriangle className="w-3 h-3" />
                            Warning
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {item.sku || item.id}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                        {item.name}
                      </td>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                        {item.category || 'General'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-red-600 dark:text-red-400">
                        {item.stock} {item.unit || 'units'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.reorderLevel} {item.unit || 'units'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                        +{suggestedOrder} {item.unit || 'units'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setRestockModalItem(item);
                            setRestockQty(suggestedOrder);
                            setRestockError('');
                          }}
                          className="px-2.5 py-1 text-xs font-semibold bg-[#FF6A00] hover:bg-[#ea580c] text-white rounded-md transition-colors cursor-pointer"
                        >
                          + Quick Restock
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Restock Modal Dialog */}
      {restockModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative text-slate-800 dark:text-slate-100 transition-colors">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
              Quick Restock: {restockModalItem.name}
            </h3>
            <p className="text-xs text-slate-400 font-mono mb-4">
              SKU: {restockModalItem.sku || restockModalItem.id} · Current: {restockModalItem.stock} {restockModalItem.unit}
            </p>

            {restockError && (
              <div className="mb-3 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-400">
                {restockError}
              </div>
            )}

            <form onSubmit={handleQuickRestock} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Quantity to Add
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={restockQty}
                  onChange={e => setRestockQty(Number(e.target.value))}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  autoFocus
                />
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs flex justify-between">
                <span className="text-slate-500">Projected New Stock</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {restockModalItem.stock + Number(restockQty)} {restockModalItem.unit}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRestockModalItem(null)}
                  className="px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={restocking}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {restocking ? 'Restocking...' : 'Confirm Restock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
