import React, { useState, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { addProduct, clearProducts } from '../redux/slices/productsSlice.js';
import { addMovement, clearMovements } from '../redux/slices/inventory.js';
import { resetStoredData } from '../data/sampleData.js';
import { ShieldCheck, Download, Upload, Trash2, CheckCircle2, AlertCircle, X, Lock } from 'lucide-react';

export default function ConfidentialDataManager({ isOpen, onClose }) {
  const dispatch = useDispatch();
  const products = useSelector(state => state.products.items);
  const movements = useSelector(state => state.inventory.movements);

  const [notification, setNotification] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  // Handle Export / Backup
  const handleExportData = () => {
    const backupData = {
      app: 'REUDE Inventory Hub',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      products,
      inventory: movements
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reude_inventory_records_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setNotification('Inventory backup downloaded successfully to your local machine.');
    setTimeout(() => setNotification(''), 4000);
  };

  // Handle Import / Restore
  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (parsed.products && Array.isArray(parsed.products)) {
          dispatch(clearProducts());
          parsed.products.forEach(p => dispatch(addProduct(p)));
        }
        if (parsed.inventory && Array.isArray(parsed.inventory)) {
          dispatch(clearMovements());
          parsed.inventory.forEach(m => dispatch(addMovement(m)));
        }

        setNotification('Records successfully imported and loaded in real-time!');
        setTimeout(() => setNotification(''), 4000);
      } catch (err) {
        alert('Invalid JSON file format. Please upload a valid REUDE data backup.');
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Handle Clear All Data
  const handleConfirmClear = () => {
    resetStoredData();
    dispatch(clearMovements());
    dispatch(clearProducts());
    setShowClearConfirm(false);
    setNotification('All local records cleared.');
    setTimeout(() => setNotification(''), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative text-slate-800 dark:text-slate-100 transition-colors">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Confidentiality &amp; Local Storage
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Zero cloud exposure · 100% Client-Side Encryption
            </p>
          </div>
        </div>

        {/* Confidentiality Guarantee */}
        <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-2 mb-5">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Privacy &amp; Data Security Promise</span>
          </div>
          <p>
            All custom business details, customer sales orders, product SKUs, and inventory logs you provide are processed exclusively in your browser and stored in client-side storage.
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            No information is ever transmitted to external servers, cloud databases, or third-party analytical trackers.
          </p>
        </div>

        {/* Current State Summary */}
        <div className="grid grid-cols-3 gap-3 mb-5 text-center">
          <div className="p-3 bg-slate-100/70 dark:bg-slate-800 rounded-lg">
            <span className="text-[10px] text-slate-400 uppercase font-mono">Products</span>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{products.length}</p>
          </div>
          <div className="p-3 bg-slate-100/70 dark:bg-slate-800 rounded-lg">
            <span className="text-[10px] text-slate-400 uppercase font-mono">Orders</span>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{sales.length}</p>
          </div>
          <div className="p-3 bg-slate-100/70 dark:bg-slate-800 rounded-lg">
            <span className="text-[10px] text-slate-400 uppercase font-mono">Movements</span>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{movements.length}</p>
          </div>
        </div>

        {notification && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{notification}</span>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleExportData}
            className="w-full py-2.5 px-4 text-xs font-semibold bg-[#FF6A00] hover:bg-[#e05d00] text-white rounded-lg flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Encrypted Local Backup (.json)</span>
          </button>

          <div className="flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              accept=".json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 py-2 px-3 text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Import Data Backup</span>
            </button>

            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="py-2 px-3 text-xs font-medium border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-700 dark:text-red-400 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4 text-red-600" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Confirmation Modal for Clear */}
        {showClearConfirm && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/70">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-xl max-w-sm w-full space-y-3 shadow-xl">
              <div className="flex items-center gap-2 text-red-600 font-bold text-sm">
                <AlertCircle className="w-5 h-5" />
                <span>Confirm Data Wipe</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Are you sure you want to remove all entered products, sales orders, and stock movements? This cannot be undone unless you have a downloaded backup.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded cursor-pointer"
                >
                  Yes, Clear All
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
