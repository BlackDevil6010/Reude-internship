import React, { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { adjustStock } from '../redux/slices/productsSlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import ProductEntryInput from '../components/ProductEntryInput.jsx';
import {
  ArrowDownLeft,
  CheckCircle2,
  Package,
  Calendar,
  FileText,
  Truck,
  Plus,
  ArrowRight,
  Boxes,
  AlertTriangle
} from 'lucide-react';

export default function StockInPage({ onNavigate }) {
  const dispatch = useDispatch();
  const products = useSelector(state => state.products.items || []);
  const movements = useSelector(state => state.inventory.movements || []);
  const { format } = useCurrency();

  const [formData, setFormData] = useState({
    productId: '',
    productName: '',
    quantity: 10,
    vendor: '',
    reference: '',
    date: new Date().toISOString().split('T')[0],
    notes: ''
  });

  const [errors, setErrors] = useState({});
  const [successMsg, setSuccessMsg] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Selected product
  const selectedProduct = useMemo(() => {
    return products.find(p => p.id === formData.productId);
  }, [products, formData.productId]);

  // Recent inward movements
  const recentInwards = useMemo(() => {
    return movements.filter(m => m.type === 'IN').slice(0, 8);
  }, [movements]);

  const validate = () => {
    const errs = {};
    if (!formData.productId && !formData.productName.trim()) {
      errs.product = 'Please select or enter an item name';
    }
    const qtyNum = Number(formData.quantity);
    if (!formData.quantity || isNaN(qtyNum) || qtyNum <= 0 || !Number.isInteger(qtyNum)) {
      errs.quantity = 'Quantity must be a positive whole number';
    }
    if (!formData.reference.trim()) {
      errs.reference = 'PO or Invoice Reference is required (e.g. PO-901, REC-44)';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    const qty = Number(formData.quantity);
    const finalProductId = selectedProduct?.id || formData.productId;
    const notesText = `${formData.vendor ? `Supplier: ${formData.vendor.trim()} | ` : ''}${formData.notes.trim() || 'Inward stock receipt'}`;

    setSubmitting(true);
    setSubmitError('');
    try {
      await dispatch(adjustStock({
        productId: finalProductId,
        delta: qty,
        txType: 'IN',
        referenceType: 'GoodsReceipt',
        referenceId: formData.reference.trim(),
        notes: notesText,
      })).unwrap();

      setSuccessMsg(`Successfully received ${qty} units of ${selectedProduct?.name || formData.productName}. Stock balance updated!`);
      setTimeout(() => setSuccessMsg(''), 4500);

      setFormData({
        productId: '',
        productName: '',
        quantity: 10,
        vendor: '',
        reference: '',
        date: new Date().toISOString().split('T')[0],
        notes: ''
      });
      setErrors({});
    } catch (err) {
      setSubmitError(typeof err === 'string' ? err : err?.message || 'Failed to record inward receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Stock Inward (Receiving)
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Receive incoming shipments, purchase orders, and record real-time inventory additions
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate?.('items')}
          className="self-start sm:self-auto text-xs text-[#FF6A00] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
        >
          <span>View Catalogue ({products.length} Items)</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {submitError && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-center gap-2 font-medium">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Main Grid: Form on Left, Ledger on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Inward Form (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              New Inward Receipt Entry
            </h2>
            <p className="text-[11px] text-slate-400">
              Enter incoming batch numbers, quantities, and supplier details
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            
            {/* Item Selection */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Select or Type Inventory Item *
              </label>
              <ProductEntryInput
                products={products}
                value={formData.productId}
                productName={formData.productName}
                placeholder="Type item name or SKU (e.g. Copper Bushing, Servo Motor)..."
                onChange={({ productId, productName }) => {
                  setFormData(prev => ({ ...prev, productId, productName }));
                  if (errors.product) setErrors(prev => ({ ...prev, product: null }));
                }}
                error={errors.product}
              />
              {errors.product && <p className="text-[11px] text-red-500 mt-1">{errors.product}</p>}
            </div>

            {/* Quantity and Receiving Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Received Quantity *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={formData.quantity}
                  onChange={e => {
                    setFormData(prev => ({ ...prev, quantity: e.target.value }));
                    if (errors.quantity) setErrors(prev => ({ ...prev, quantity: null }));
                  }}
                  className={`w-full text-xs rounded-lg border px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-1 focus:ring-[#FF6A00] ${
                    errors.quantity ? 'border-red-500' : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {errors.quantity && <p className="text-[11px] text-red-500 mt-1">{errors.quantity}</p>}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Receipt Date
                </label>
                <input
                  type="date"
                  value={formData.date}
                  onChange={e => setFormData(prev => ({ ...prev, date: e.target.value }))}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                />
              </div>
            </div>

            {/* PO / Invoice Reference and Vendor */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  PO / Invoice / Challan Ref *
                </label>
                <input
                  type="text"
                  placeholder="e.g. PO-2026-081 or INV-4491"
                  value={formData.reference}
                  onChange={e => {
                    setFormData(prev => ({ ...prev, reference: e.target.value }));
                    if (errors.reference) setErrors(prev => ({ ...prev, reference: null }));
                  }}
                  className={`w-full text-xs rounded-lg border px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-[#FF6A00] ${
                    errors.reference ? 'border-red-500' : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {errors.reference && <p className="text-[11px] text-red-500 mt-1">{errors.reference}</p>}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Supplier / Vendor Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Apex Industrial Supplies Ltd."
                  value={formData.vendor}
                  onChange={e => setFormData(prev => ({ ...prev, vendor: e.target.value }))}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Receiving Notes / Quality Inspection
              </label>
              <textarea
                rows={2}
                placeholder="Optional notes regarding condition, box count, or batch inspection..."
                value={formData.notes}
                onChange={e => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              />
            </div>

            {/* Live Projected Stock Preview Card */}
            {selectedProduct && (
              <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Current Available Stock</span>
                  <span className="font-mono font-semibold">{selectedProduct.stock} {selectedProduct.unit}</span>
                </div>
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                  <span>Incoming Addition</span>
                  <span className="font-mono">+{Number(formData.quantity) || 0} {selectedProduct.unit}</span>
                </div>
                <div className="flex justify-between text-slate-900 dark:text-slate-100 font-bold border-t border-emerald-200 dark:border-emerald-800 pt-2 text-sm">
                  <span>New Stock Balance</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                    {selectedProduct.stock + (Number(formData.quantity) || 0)} {selectedProduct.unit}
                  </span>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] disabled:opacity-50"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>{submitting ? 'Recording Receipt...' : 'Confirm Inward Stock Receipt'}</span>
              </button>
            </div>

          </form>
        </div>

        {/* Recent Inward Activity (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Recent Inward Receipts
              </h2>
              <p className="text-[11px] text-slate-400">
                Latest stock deliveries added to ledger
              </p>
            </div>
            <button
              onClick={() => onNavigate?.('ledger')}
              className="text-xs text-[#FF6A00] hover:underline font-semibold"
            >
              Full Ledger &rarr;
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1 overflow-y-auto max-h-[460px]">
            {recentInwards.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 dark:text-slate-500">
                <Boxes className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                <p>No inward deliveries logged yet.</p>
                <p className="text-[11px] text-slate-400 mt-1">Use the form to receive your first stock batch.</p>
              </div>
            ) : (
              recentInwards.map(mov => {
                const prod = products.find(p => p.id === mov.productId);
                return (
                  <div key={mov.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                        <span>{prod?.name || mov.productId}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                        Ref: {mov.reference} · {mov.date}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center px-2 py-0.5 rounded font-mono font-bold text-xs bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                        +{mov.quantity}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
