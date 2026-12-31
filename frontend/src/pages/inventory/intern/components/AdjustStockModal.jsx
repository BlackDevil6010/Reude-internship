import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { adjustStock } from '../redux/slices/productsSlice.js';
import { addLog } from '../redux/slices/historySlice.js';
import {
  Sliders,
  X,
  Plus,
  Minus,
  CheckCircle2,
  AlertTriangle,
  Package
} from 'lucide-react';

export default function AdjustStockModal({ isOpen, onClose, product }) {
  const dispatch = useDispatch();

  const [mode, setMode] = useState('add'); // 'add' | 'deduct' | 'set'
  const [quantity, setQuantity] = useState(10);
  const [reason, setReason] = useState('Stock Receipt / Delivery');
  const [customReason, setCustomReason] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !product) return null;

  const currentStock = Number(product.quantity || product.stock || 0);
  const numQty = Number(quantity) || 0;
  const displaySku = product.sku || product.id;

  // Calculate projected new stock
  let projectedStock = currentStock;
  if (mode === 'add') {
    projectedStock = currentStock + numQty;
  } else if (mode === 'deduct') {
    projectedStock = Math.max(0, currentStock - numQty);
  } else if (mode === 'set') {
    projectedStock = Math.max(0, numQty);
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isNaN(numQty) || numQty < 0) {
      setError('Please enter a valid positive quantity.');
      return;
    }

    if (mode === 'deduct' && numQty > currentStock) {
      setError(`Cannot deduct ${numQty} units. Only ${currentStock} ${product.unit || 'units'} available in stock.`);
      return;
    }

    const finalReason = reason === 'Other' && customReason.trim() ? customReason.trim() : reason;
    const finalRef = reference.trim() || `ADJ-${Date.now().toString().slice(-4)}`;

    let delta = 0;
    let actionType = 'STOCK_ADJUST';
    let activityDesc = '';

    if (mode === 'add') {
      delta = numQty;
      actionType = 'STOCK_IN';
      activityDesc = `Received +${numQty} ${product.unit} of ${product.name} (SKU: ${displaySku}). Reason: ${finalReason}. Ref: ${finalRef}`;
    } else if (mode === 'deduct') {
      delta = -numQty;
      actionType = 'STOCK_OUT';
      activityDesc = `Issued -${numQty} ${product.unit} of ${product.name} (SKU: ${displaySku}). Reason: ${finalReason}. Ref: ${finalRef}`;
    } else {
      actionType = 'STOCK_ADJUST';
      activityDesc = `Set stock of ${product.name} (SKU: ${displaySku}) directly from ${currentStock} to ${numQty} ${product.unit}. Reason: ${finalReason}. Ref: ${finalRef}`;
    }

    setSubmitting(true);
    setError('');
    try {
      if (mode === 'set') {
        await dispatch(adjustStock({
          productId: product.id,
          exactQuantity: numQty,
          txType: 'ADJUSTMENT',
          referenceType: 'Manual',
          referenceId: finalRef,
          notes: notes ? `${finalReason} | ${notes}` : finalReason,
        })).unwrap();
      } else {
        await dispatch(adjustStock({
          productId: product.id,
          delta,
          txType: mode === 'add' ? 'IN' : 'OUT',
          referenceType: 'Manual',
          referenceId: finalRef,
          notes: notes ? `${finalReason} | ${notes}` : finalReason,
        })).unwrap();
      }

      dispatch(addLog({
        actionType,
        entityId: displaySku,
        entityType: 'Product',
        title: mode === 'add' ? 'Stock Added' : mode === 'deduct' ? 'Stock Deducted' : 'Stock Level Reset',
        description: activityDesc,
        actor: 'Administrator'
      }));

      onClose();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to adjust stock.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative text-slate-800 dark:text-slate-100 transition-colors">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600">
            <Sliders className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Adjust Stock Quantity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate max-w-xs">
              {product.name} ({displaySku})
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          
          {/* Mode Tabs */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
              Adjustment Type
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('add');
                  setError('');
                }}
                className={`py-2 px-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  mode === 'add'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add (+)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('deduct');
                  setError('');
                }}
                className={`py-2 px-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  mode === 'deduct'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                <Minus className="w-3.5 h-3.5" />
                <span>Deduct (-)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('set');
                  setError('');
                }}
                className={`py-2 px-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  mode === 'set'
                    ? 'bg-[#FF6A00] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                <span>Set Exact</span>
              </button>
            </div>
          </div>

          {/* Quantity Input */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              {mode === 'set' ? 'New Exact Quantity' : 'Quantity Units'} *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={quantity}
              onChange={e => {
                setQuantity(e.target.value);
                setError('');
              }}
              className="w-full text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              autoFocus
            />
          </div>

          {/* Reason Selection */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Reason / Justification
            </label>
            <select
              value={reason}
              onChange={e => setReason(e.target.value)}
              className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00] cursor-pointer"
            >
              <option value="Stock Receipt / Delivery">Stock Receipt / Delivery</option>
              <option value="Dispatch / Project Issue">Dispatch / Project Issue</option>
              <option value="Physical Audit / Recount">Physical Audit / Recount</option>
              <option value="Damaged / Scrap Write-off">Damaged / Scrap Write-off</option>
              <option value="Customer Return">Customer Return</option>
              <option value="Supplier Return / RMA">Supplier Return / RMA</option>
              <option value="Other">Other (Custom reason)...</option>
            </select>
          </div>

          {reason === 'Other' && (
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Custom Reason
              </label>
              <input
                type="text"
                placeholder="Specify reason..."
                value={customReason}
                onChange={e => setCustomReason(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              />
            </div>
          )}

          {/* Reference identifier */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Document / PO / RMA Reference
            </label>
            <input
              type="text"
              placeholder="e.g. PO-8841, RMA-209, ADJ-01"
              value={reference}
              onChange={e => setReference(e.target.value)}
              className="w-full text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
            />
          </div>

          {/* Live Preview Box */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs space-y-1">
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Current Stock Balance:</span>
              <span className="font-mono font-semibold">{currentStock} {product.unit || 'units'}</span>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Adjustment Impact:</span>
              <span className="font-mono font-semibold">
                {mode === 'add' ? `+${numQty}` : mode === 'deduct' ? `-${numQty}` : `Set to ${numQty}`}
              </span>
            </div>
            <div className="flex justify-between text-slate-900 dark:text-slate-100 font-bold border-t border-slate-200 dark:border-slate-700 pt-1.5">
              <span>Projected New Balance:</span>
              <span className={`font-mono ${projectedStock <= (product.reorderLevel || 5) ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {projectedStock} {product.unit || 'units'}
              </span>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#ea580c] text-white rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Applying...' : 'Apply Adjustment'}</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
