import React, { useState, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { addInventoryItem, updateInventoryItem } from '../redux/slices/engineeringSlice.js';
import { X, Check, AlertCircle, Cpu, MapPin, DollarSign, Layers } from 'lucide-react';

const CATEGORIES = [
  'PROPULSION',
  'POWER ENERGY',
  'FLIGHT CONTROLS',
  'REMOTE CONTROL',
  'GRABBER SYSTEM',
  'SILENT PROPELLER'
];

const LOCATIONS = [
  'Chennai',
  'Singapore',
  'Gurugram'
];

export default function AddEditInventoryModal({ isOpen, onClose, editItem = null }) {
  const dispatch = useDispatch();

  const [sku, setSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('PROPULSION');
  const [systemType, setSystemType] = useState('');
  const [location, setLocation] = useState('Chennai');
  const [quantity, setQuantity] = useState(10);
  const [minReorder, setMinReorder] = useState(5);
  const [unitCost, setUnitCost] = useState(5000);
  const [unitPrice, setUnitPrice] = useState(6500);
  const [vendor, setVendor] = useState('REUDE Aerospace');
  const [leadTime, setLeadTime] = useState(14);
  const [condition, setCondition] = useState('Operational');
  const [status, setStatus] = useState('In Stock');

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (editItem) {
      setSku(editItem.sku || '');
      setItemName(editItem.item_name || '');
      setCategory(editItem.category || 'PROPULSION');
      setSystemType(editItem.system_type || editItem.category || '');
      setLocation(editItem.location || 'Chennai');
      setQuantity(editItem.quantity_in_stock ?? 10);
      setMinReorder(editItem.minimum_reorder_level ?? 5);
      setUnitCost(editItem.unit_cost_inr ?? 5000);
      setUnitPrice(editItem.unit_price_inr ?? 6500);
      setVendor(editItem.vendor || 'REUDE Aerospace');
      setLeadTime(editItem.lead_time_days ?? 14);
      setCondition(editItem.condition || 'Operational');
      setStatus(editItem.status || 'In Stock');
    } else {
      // Auto-generate realistic SKU for new item
      const catCode = category.slice(0, 3);
      setSku(`RDE-${catCode}-${Math.floor(100 + Math.random() * 900)}`);
      setItemName('');
      setCategory('PROPULSION');
      setSystemType('Propulsion Drive');
      setLocation('Chennai');
      setQuantity(20);
      setMinReorder(5);
      setUnitCost(8000);
      setUnitPrice(11000);
      setVendor('T-Motor Precision');
      setLeadTime(14);
      setCondition('Operational');
      setStatus('In Stock');
    }
    setError('');
  }, [editItem, isOpen]);

  // Update SKU when category changes for new items
  const handleCategoryChange = (newCat) => {
    setCategory(newCat);
    if (!editItem) {
      const code = newCat.replace(/[^A-Z]/g, '').slice(0, 3) || 'ENG';
      setSku(`RDE-${code}-${Math.floor(100 + Math.random() * 900)}`);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!sku.trim() || !itemName.trim()) {
      setError('Please provide both SKU code and Item Name.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    const payload = {
      sku: sku.trim().toUpperCase(),
      item_name: itemName.trim(),
      category,
      system_type: systemType.trim() || category,
      location,
      quantity_in_stock: Number(quantity),
      minimum_reorder_level: Number(minReorder),
      unit_cost_inr: Number(unitCost),
      unit_price_inr: Number(unitPrice),
      vendor: vendor.trim(),
      lead_time_days: Number(leadTime),
      condition,
      status
    };

    try {
      if (editItem) {
        await dispatch(updateInventoryItem({ id: editItem.id, updates: payload })).unwrap();
      } else {
        await dispatch(addInventoryItem(payload)).unwrap();
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Operation failed. Please verify fields.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl transition-colors">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-[#FF6A00] border border-orange-200/50 dark:border-orange-800/40">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {editItem ? 'Edit Inventory Item' : 'Add New Engineering Component'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hardware cataloging with real-time SQLite persistence
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* SKU */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                SKU / Part Code *
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                required
                disabled={!!editItem}
                className="w-full text-xs font-mono uppercase px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                placeholder="e.g. RDE-PROP-001"
              />
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Item Name */}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Component / Item Description *
              </label>
              <input
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                required
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                placeholder="e.g. Brushless DC Motor 1200KV Heavy-Lift"
              />
            </div>

            {/* System Type */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                System Type / Sub-Assembly
              </label>
              <input
                type="text"
                value={systemType}
                onChange={(e) => setSystemType(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                placeholder="e.g. Propulsion Drive"
              />
            </div>

            {/* Facility Location */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Engineering Facility Location *
              </label>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              >
                {LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc} Facility
                  </option>
                ))}
              </select>
            </div>

            {/* Quantity In Stock */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Quantity In Stock (Units)
              </label>
              <input
                type="number"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              />
            </div>

            {/* Minimum Reorder Level */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Minimum Reorder Threshold
              </label>
              <input
                type="number"
                min="1"
                value={minReorder}
                onChange={(e) => setMinReorder(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              />
            </div>

            {/* Unit Cost */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Unit Cost (INR ₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              />
            </div>

            {/* Unit Price */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Unit Inventory Value / Price (INR ₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              />
            </div>

            {/* Vendor */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Supplier / Manufacturer
              </label>
              <input
                type="text"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                placeholder="e.g. T-Motor Precision"
              />
            </div>

            {/* Lead Time */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Procurement Lead Time (Days)
              </label>
              <input
                type="number"
                min="1"
                value={leadTime}
                onChange={(e) => setLeadTime(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#FF6A00] hover:bg-[#e05d00] rounded-lg shadow-sm transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
            >
              {isSubmitting ? (
                <span>Persisting to Database...</span>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{editItem ? 'Save Updates' : 'Add Item'}</span>
                </>
              )}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
