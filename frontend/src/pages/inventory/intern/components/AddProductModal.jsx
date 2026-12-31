import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { addProduct, updateProduct } from '../redux/slices/productsSlice.js';
import { addLog } from '../redux/slices/historySlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { Package, X, Plus, Sparkles, Check, Edit2, AlertCircle, AlertTriangle } from 'lucide-react';

export default function AddProductModal({ isOpen, onClose, editProduct = null }) {
  const dispatch = useDispatch();
  const products = useSelector(state => state.products.items || []);
  const categories = useSelector(state => state.products.categories || []);
  const { currentCode, currencyInfo } = useCurrency();

  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    id: '',
    category: categories[0]?.name || 'General',
    customCategory: '',
    description: '',
    price: '',
    cost: '',
    stock: 0,
    reorderLevel: 5,
    unit: 'pcs',
    supplier: '',
    location: 'Main Warehouse'
  });

  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (editProduct) {
      setFormData({
        name: editProduct.name || '',
        id: editProduct.sku || editProduct.id || '',
        category: editProduct.category || 'General',
        customCategory: '',
        description: editProduct.description || '',
        price: editProduct.price !== undefined ? Number(editProduct.price).toString() : '',
        cost: editProduct.cost !== undefined ? Number(editProduct.cost).toString() : '',
        stock: editProduct.stock !== undefined ? editProduct.stock : (editProduct.quantity || 0),
        reorderLevel: editProduct.reorderLevel !== undefined ? editProduct.reorderLevel : 5,
        unit: editProduct.unit || 'pcs',
        supplier: editProduct.supplier || '',
        location: editProduct.location || 'Main Warehouse'
      });
    } else {
      setFormData({
        name: '',
        id: '',
        category: categories[0]?.name || 'General',
        customCategory: '',
        description: '',
        price: '',
        cost: '',
        stock: 0,
        reorderLevel: 5,
        unit: 'pcs',
        supplier: '',
        location: 'Main Warehouse'
      });
    }
    setErrors({});
    setSubmitError('');
  }, [editProduct, isOpen, categories]);

  if (!isOpen) return null;

  const handleGenerateSku = () => {
    const prefix = formData.name
      ? formData.name.trim().slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'ITM'
      : 'SKU';
    const rand = Math.floor(1000 + Math.random() * 9000);
    const generated = `${prefix}-${rand}`;
    setFormData(prev => ({ ...prev, id: generated }));
    if (errors.id) setErrors(prev => ({ ...prev, id: null }));
  };

  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) {
      errs.name = 'Product name is required';
    }

    const trimmedSku = formData.id.trim().toUpperCase();
    if (!trimmedSku && !editProduct) {
      errs.id = 'Product SKU / ID is required (use Auto-SKU or enter code)';
    } else if (!editProduct) {
      const duplicate = products.find(
        p => (p.sku || String(p.id)).toUpperCase() === trimmedSku
      );
      if (duplicate) {
        errs.id = `SKU "${trimmedSku}" is already in use by "${duplicate.name}". Each SKU must be unique.`;
      }
    }

    if (!formData.price || isNaN(Number(formData.price)) || Number(formData.price) < 0) {
      errs.price = `Valid unit price required in ${currencyInfo.code}`;
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    if (!editProduct && !duplicateWarning) {
      const trimmedName = formData.name.trim().toLowerCase();
      const existing = products.find(p => (p.name || '').trim().toLowerCase() === trimmedName);
      if (existing) {
        setDuplicateWarning(existing);
        return;
      }
    }

    const finalSku = formData.id.trim().toUpperCase() || `SKU-${Date.now().toString().slice(-5)}`;
    const finalCategory = formData.category === 'Custom' && formData.customCategory.trim()
      ? formData.customCategory.trim()
      : formData.category;

    const enteredPrice = Number(formData.price) || 0;
    const enteredCost = formData.cost ? Number(formData.cost) || 0 : 0;
    const initialQty = Number(formData.stock) || 0;

    const productPayload = {
      sku: finalSku,
      name: formData.name.trim(),
      category: finalCategory,
      description: formData.description.trim(),
      price: enteredPrice,
      cost: enteredCost,
      quantity: initialQty,
      stock: initialQty,
      reorderLevel: Number(formData.reorderLevel) || 5,
      unit: formData.unit || 'pcs',
      supplier: formData.supplier.trim(),
      location: formData.location.trim() || 'Main Warehouse'
    };

    setSubmitting(true);
    setSubmitError('');

    try {
      if (editProduct) {
        await dispatch(updateProduct({ id: editProduct.id, ...productPayload })).unwrap();
        dispatch(addLog({
          actionType: 'UPDATE_PRODUCT',
          entityId: finalSku,
          entityType: 'Product',
          title: 'Product Updated',
          description: `Updated details for ${productPayload.name} (SKU: ${finalSku})`,
          actor: 'Administrator'
        }));
      } else {
        await dispatch(addProduct(productPayload)).unwrap();
        dispatch(addLog({
          actionType: 'CREATE_PRODUCT',
          entityId: finalSku,
          entityType: 'Product',
          title: 'Product Created',
          description: `Created new product ${productPayload.name} (SKU: ${finalSku}) with initial quantity ${initialQty} ${productPayload.unit}`,
          actor: 'Administrator'
        }));
      }
      onClose();
    } catch (err) {
      setSubmitError(typeof err === 'string' ? err : err?.message || 'Failed to save product.');
    } finally {
      setSubmitting(false);
    }
  };

  const isEditing = !!editProduct;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl relative text-slate-800 dark:text-slate-100 transition-colors max-h-[90vh] overflow-y-auto">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
            {isEditing ? <Edit2 className="w-6 h-6" /> : <Package className="w-6 h-6" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isEditing ? 'Edit Inventory Product' : 'Add New Inventory Product'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEditing ? `Modify details for SKU: ${editProduct.sku || editProduct.id}` : 'Create a fresh hardware item for real-time stock tracking'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {submitError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {duplicateWarning && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg shadow-sm">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-amber-900 dark:text-amber-100 mb-1">
                    Potential Duplicate Product Detected
                  </h4>
                  <p className="text-xs text-amber-800 dark:text-amber-300 mb-3 leading-relaxed">
                    A product named <strong>"{duplicateWarning.name}"</strong> already exists with SKU <strong className="font-mono">{duplicateWarning.sku || duplicateWarning.id}</strong>. 
                    If this is the same product, please use the existing one to maintain accurate inventory records.
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onClose()}
                      className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 rounded hover:bg-amber-100 dark:hover:bg-amber-900 transition-colors"
                    >
                      Use Existing Product
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded transition-colors"
                    >
                      Create Variant Anyway
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Row 1: Product Name & SKU */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Product / Item Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Copper Bushing 12mm, Hex Screw M6..."
                value={formData.name}
                onChange={e => {
                  setFormData(prev => ({ ...prev, name: e.target.value }));
                  if (errors.name) setErrors(prev => ({ ...prev, name: null }));
                  if (duplicateWarning) setDuplicateWarning(null);
                }}
                className={`w-full text-xs rounded-lg border px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00] ${
                  errors.name ? 'border-red-500' : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {errors.name && <p className="text-[11px] text-red-500 mt-1">{errors.name}</p>}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1 flex items-center justify-between">
                <span>Unique Product ID / SKU *</span>
                {!isEditing && (
                  <button
                    type="button"
                    onClick={handleGenerateSku}
                    className="text-[10px] text-[#FF6A00] hover:underline font-bold flex items-center gap-0.5"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-SKU</span>
                  </button>
                )}
              </label>
              <input
                type="text"
                disabled={isEditing}
                placeholder="e.g. SKU-1049"
                value={formData.id}
                onChange={e => {
                  setFormData(prev => ({ ...prev, id: e.target.value.toUpperCase() }));
                  if (errors.id) setErrors(prev => ({ ...prev, id: null }));
                }}
                className={`w-full text-xs font-mono uppercase rounded-lg border px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-[#FF6A00] ${
                  errors.id ? 'border-red-500' : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {errors.id && <p className="text-[11px] text-red-500 mt-1 leading-tight">{errors.id}</p>}
            </div>
          </div>

          {/* Row 2: Category & Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Category *
              </label>
              <select
                value={formData.category}
                onChange={e => setFormData(prev => ({ ...prev, category: e.target.value }))}
                className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00] cursor-pointer"
              >
                {categories.map(c => (
                  <option key={c.id || c.name} value={c.name}>{c.name}</option>
                ))}
                <option value="Custom">+ Custom Category...</option>
              </select>
            </div>

            {formData.category === 'Custom' ? (
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Custom Category Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Optics &amp; Laser"
                  value={formData.customCategory}
                  onChange={e => setFormData(prev => ({ ...prev, customCategory: e.target.value }))}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                />
              </div>
            ) : (
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Unit of Measure
                </label>
                <select
                  value={formData.unit}
                  onChange={e => setFormData(prev => ({ ...prev, unit: e.target.value }))}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00] cursor-pointer"
                >
                  <option value="pcs">pcs (pieces)</option>
                  <option value="units">units</option>
                  <option value="sets">sets</option>
                  <option value="pairs">pairs</option>
                  <option value="kg">kg (kilograms)</option>
                  <option value="m">m (meters)</option>
                  <option value="boxes">boxes</option>
                  <option value="packs">packs</option>
                </select>
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Description &amp; Specifications
            </label>
            <textarea
              rows={2}
              placeholder="Technical specs, material grade, dimensions, tolerances, or notes..."
              value={formData.description}
              onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
              className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
            />
          </div>

          {/* Row 3: Pricing (Unit Price & Cost) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Selling Price ({currencyInfo.symbol} {currencyInfo.code}) *
              </label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="e.g. 450.00"
                value={formData.price}
                onChange={e => {
                  setFormData(prev => ({ ...prev, price: e.target.value }));
                  if (errors.price) setErrors(prev => ({ ...prev, price: null }));
                }}
                className={`w-full text-xs rounded-lg border px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-1 focus:ring-[#FF6A00] ${
                  errors.price ? 'border-red-500' : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {errors.price && <p className="text-[11px] text-red-500 mt-1">{errors.price}</p>}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Purchase Cost ({currencyInfo.symbol} {currencyInfo.code})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="e.g. 320.00"
                value={formData.cost}
                onChange={e => setFormData(prev => ({ ...prev, cost: e.target.value }))}
                className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              />
            </div>
          </div>

          {/* Row 4: Stock Quantity & Reorder Threshold */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {isEditing ? 'Current Stock Quantity' : 'Initial Stock Quantity'} *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={formData.stock}
                onChange={e => setFormData(prev => ({ ...prev, stock: e.target.value }))}
                className="w-full text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Minimum Reorder Alert Threshold
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={formData.reorderLevel}
                onChange={e => setFormData(prev => ({ ...prev, reorderLevel: e.target.value }))}
                className="w-full text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              />
            </div>
          </div>

          {/* Row 5: Supplier & Storage Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Supplier / Manufacturer
              </label>
              <input
                type="text"
                placeholder="e.g. Apex Fasteners Ltd."
                value={formData.supplier}
                onChange={e => setFormData(prev => ({ ...prev, supplier: e.target.value }))}
                className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Storage Location / Bin
              </label>
              <input
                type="text"
                placeholder="e.g. Rack C-04, Bin 12"
                value={formData.location}
                onChange={e => setFormData(prev => ({ ...prev, location: e.target.value }))}
                className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-slate-800">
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
              {isEditing ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{submitting ? 'Saving...' : isEditing ? 'Save Product Changes' : 'Create Product SKU'}</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
