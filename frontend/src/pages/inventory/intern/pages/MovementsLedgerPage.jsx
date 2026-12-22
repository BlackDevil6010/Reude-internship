import React, { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { deleteMovement, clearMovements } from '../redux/slices/inventory.js';
import { adjustStock } from '../redux/slices/productsSlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import {
  History,
  Search,
  Filter,
  Download,
  Trash2,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  FileSpreadsheet
} from 'lucide-react';

export default function MovementsLedgerPage({ onNavigate }) {
  const dispatch = useDispatch();
  const products = useSelector(state => state.products.items || []);
  const movements = useSelector(state => state.inventory.movements || []);
  const { format } = useCurrency();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('All'); // 'All' | 'IN' | 'OUT' | 'ADJUSTMENT'

  // Filtered movements
  const filteredMovements = useMemo(() => {
    return movements.filter(mov => {
      const matchType = filterType === 'All' || mov.type === filterType;
      const prod = products.find(p => p.id === mov.productId);
      const prodName = prod ? prod.name : '';
      const q = searchQuery.toLowerCase();

      const matchSearch =
        (mov.id && mov.id.toLowerCase().includes(q)) ||
        (mov.productId && mov.productId.toLowerCase().includes(q)) ||
        (mov.reference && mov.reference.toLowerCase().includes(q)) ||
        (mov.notes && mov.notes.toLowerCase().includes(q)) ||
        prodName.toLowerCase().includes(q);

      return matchType && matchSearch;
    });
  }, [movements, filterType, searchQuery, products]);

  // Revert / Rollback movement
  const handleRevertMovement = (mov) => {
    if (window.confirm(`Revert movement ${mov.id} (${mov.type} ${Math.abs(mov.quantity)} units)? This will adjust product stock balance accordingly.`)) {
      let rollbackDelta = 0;
      if (mov.type === 'IN') {
        rollbackDelta = -Math.abs(mov.quantity);
      } else if (mov.type === 'OUT') {
        rollbackDelta = Math.abs(mov.quantity);
      } else if (mov.type === 'ADJUSTMENT') {
        rollbackDelta = -mov.quantity;
      }

      // Revert product stock
      dispatch(adjustStock({
        productId: mov.productId,
        delta: rollbackDelta
      }));

      // Delete log
      dispatch(deleteMovement(mov.id));
    }
  };

  const handleClearAll = () => {
    if (window.confirm('Are you sure you want to clear all movement records from the audit ledger? This cannot be undone.')) {
      dispatch(clearMovements());
    }
  };

  const handleExportCSV = () => {
    if (filteredMovements.length === 0) {
      alert('No movement records to export.');
      return;
    }
    const headers = ['Movement ID', 'Date', 'Type', 'SKU', 'Product Name', 'Quantity', 'Reference', 'Notes'];
    const rows = filteredMovements.map(m => {
      const prod = products.find(p => p.id === m.productId);
      return [
        `"${m.id}"`,
        `"${m.date}"`,
        `"${m.type}"`,
        `"${m.productId}"`,
        `"${(prod?.name || '').replace(/"/g, '""')}"`,
        m.quantity,
        `"${(m.reference || '').replace(/"/g, '""')}"`,
        `"${(m.notes || '').replace(/"/g, '""')}"`
      ];
    });
    const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `reude_stock_ledger_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
              <History className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Stock Movement &amp; Audit Ledger
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
              {movements.length} Entries
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Tamper-proof real-time transaction history of all stock receipts, warehouse dispatches, and adjustments
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {movements.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Ledger</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Movement ID, PO Reference, SKU, or Product Name..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full text-xs pl-9 pr-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
            />
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs w-full sm:w-auto">
            {['All', 'IN', 'OUT', 'ADJUSTMENT'].map(type => (
              <button
                key={type}
                type="button"
                onClick={() => setFilterType(type)}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  filterType === type
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {type === 'All' ? 'All Logs' : type === 'IN' ? 'Inward (+)' : type === 'OUT' ? 'Outward (-)' : 'Adjustments'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Movements Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold">
                <th className="py-3 px-4">Log ID</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Item Name / SKU</th>
                <th className="py-3 px-4 text-right">Quantity Delta</th>
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Notes &amp; Particulars</th>
                <th className="py-3 px-4 text-right">Rollback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMovements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400 dark:text-slate-500">
                    <Boxes className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      No stock movement records found
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-sm mx-auto">
                      Transactions will automatically appear here as stock is received or dispatched.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredMovements.map(mov => {
                  const prod = products.find(p => p.id === mov.productId);
                  return (
                    <tr key={mov.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {mov.id}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {mov.date}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded ${
                            mov.type === 'IN'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                              : mov.type === 'OUT'
                              ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400'
                              : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400'
                          }`}
                        >
                          {mov.type === 'IN' ? '+' : mov.type === 'OUT' ? '-' : '±'} {mov.type}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                          {prod ? prod.name : mov.productId}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {mov.productId}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                        <span className={mov.type === 'IN' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                          {mov.type === 'IN' ? `+${mov.quantity}` : `-${Math.abs(mov.quantity)}`}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        {mov.reference || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400 max-w-xs truncate" title={mov.notes}>
                        {mov.notes || '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleRevertMovement(mov)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded transition-colors cursor-pointer"
                          title="Revert transaction & restore stock balance"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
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
    </div>
  );
}
