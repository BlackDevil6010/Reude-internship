import React from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useCurrency } from '../hooks/useCurrency.js';
import {
  X,
  Package,
  Layers,
  MapPin,
  Truck,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Edit2,
  Sliders,
  Trash2,
  Boxes,
  Copy
} from 'lucide-react';

export default function ProductDetailDrawer({
  product,
  onClose,
  onEdit,
  onAdjustStock,
  onDelete
}) {
  const products = useSelector(state => state.products.items || []);
  const { format } = useCurrency();

  if (!product) return null;

  // Find similar/duplicate products by matching name (case-insensitive) with different SKU
  const similarProducts = products.filter(
    p => p.id !== product.id && p.name.trim().toLowerCase() === product.name.trim().toLowerCase()
  );

  const isOutOfStock = Number(product.quantity || product.stock) <= 0;
  const isLowStock = Number(product.quantity || product.stock) <= Number(product.reorderLevel) && !isOutOfStock;

  const formatDate = (isoString) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs transition-opacity">
      {/* Click outside to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Drawer Panel */}
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full shadow-2xl flex flex-col z-10 overflow-hidden animate-in slide-in-from-right duration-200">
        
        {/* Header */}
        <div className="h-16 px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Product Specifications
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                SKU: {product.sku || product.id}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Main Title & Status */}
          <div>
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {product.name}
              </h3>
              <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                isOutOfStock
                  ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900'
                  : isLowStock
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900'
              }`}>
                {isOutOfStock ? <ShieldAlert className="w-3.5 h-3.5" /> : isLowStock ? <AlertTriangle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{product.status || (isOutOfStock ? 'Out of Stock' : isLowStock ? 'Low Stock' : 'In Stock')}</span>
              </span>
            </div>
            
            {product.description && (
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                {product.description}
              </p>
            )}
          </div>

          {/* Key Metric Blocks */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Stock Quantity
              </span>
              <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 font-mono">
                {product.quantity || product.stock || 0}{' '}
                <span className="text-xs font-normal text-slate-500">{product.unit || 'units'}</span>
              </p>
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Safety Threshold: {product.reorderLevel || 5} {product.unit || 'units'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Unit Valuation
              </span>
              <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 font-mono">
                {format(product.price)}
              </p>
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Total Value: {format((product.quantity || product.stock || 0) * (product.price || 0))}
              </span>
            </div>
          </div>

          {/* Details Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            <div className="p-3 flex justify-between">
              <span className="text-slate-500 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                <span>Category</span>
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {product.category || 'General'}
              </span>
            </div>

            <div className="p-3 flex justify-between">
              <span className="text-slate-500 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-slate-400" />
                <span>Supplier / Vendor</span>
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {product.supplier || '—'}
              </span>
            </div>

            <div className="p-3 flex justify-between">
              <span className="text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span>Storage Location</span>
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {product.location || '—'}
              </span>
            </div>

            <div className="p-3 flex justify-between">
              <span className="text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Created Date</span>
              </span>
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {formatDate(product.createdAt)}
              </span>
            </div>

            <div className="p-3 flex justify-between">
              <span className="text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Last Updated</span>
              </span>
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {formatDate(product.updatedAt)}
              </span>
            </div>
          </div>

          {/* Duplicate / Similar Products Section (Requirement #2) */}
          {similarProducts.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-2">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs">
                <Copy className="w-4 h-4 text-amber-600" />
                <span>Matching Name Variants ({similarProducts.length} other SKUs)</span>
              </div>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                The following products share the exact same name &quot;{product.name}&quot; with distinct unique SKUs:
              </p>
              <div className="space-y-1.5 mt-2">
                {similarProducts.map(sim => (
                  <div
                    key={sim.id}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/50 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{sim.sku || sim.id}</span>
                      <span className="text-slate-400 ml-2 text-[11px]">Category: {sim.category}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {sim.quantity || sim.stock} {sim.unit}
                      </span>
                      <span className="text-slate-400 ml-2 font-mono">({format(sim.price)})</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onDelete?.(product);
            }}
            className="px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAdjustStock?.(product);
              }}
              className="px-3.5 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sliders className="w-4 h-4 text-blue-500" />
              <span>Adjust Stock</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit?.(product);
              }}
              className="px-4 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#ea580c] text-white rounded-lg flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Edit2 className="w-4 h-4" />
              <span>Edit Product</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
