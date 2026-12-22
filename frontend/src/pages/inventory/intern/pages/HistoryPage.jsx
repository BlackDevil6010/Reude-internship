import React, { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { clearHistory } from '../redux/slices/historySlice.js';
import {
  History,
  Search,
  Filter,
  Download,
  Trash2,
  Calendar,
  Clock,
  User,
  Tag,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  Settings,
  Layers,
  FileSpreadsheet,
  AlertTriangle
} from 'lucide-react';

export default function HistoryPage() {
  const dispatch = useDispatch();
  const logs = useSelector(state => state.history.logs || []);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);

  // Filter logs
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const matchSearch =
        (log.description && log.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (log.action && log.action.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (log.entityId && String(log.entityId).toLowerCase().includes(searchTerm.toLowerCase())) ||
        (log.user && log.user.toLowerCase().includes(searchTerm.toLowerCase()));

      let matchType = true;
      if (filterType === 'PRODUCT') {
        matchType = log.type?.startsWith('PRODUCT_');
      } else if (filterType === 'STOCK') {
        matchType = log.type === 'STOCK_IN' || log.type === 'STOCK_OUT' || log.type === 'STOCK_ADJUSTMENT';
      } else if (filterType === 'INVOICE') {
        matchType = log.type?.startsWith('INVOICE_');
      } else if (filterType === 'SETTINGS') {
        matchType = log.type?.startsWith('SETTINGS_') || log.type?.startsWith('CATEGORY_');
      }

      return matchSearch && matchType;
    });
  }, [logs, searchTerm, filterType]);

  const handleExportCSV = () => {
    if (filteredLogs.length === 0) return;

    const headers = ['ID', 'Date', 'Time', 'User', 'Action', 'Entity Type', 'Entity ID', 'Description'];
    const rows = filteredLogs.map(log => [
      `"${log.id || ''}"`,
      `"${log.date || ''}"`,
      `"${log.time || ''}"`,
      `"${log.user || 'System'}"`,
      `"${log.action || ''}"`,
      `"${log.entityType || ''}"`,
      `"${log.entityId || ''}"`,
      `"${(log.description || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `reude_audit_log_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getActionBadgeColor = (badgeColor) => {
    switch (badgeColor) {
      case 'green':
        return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
      case 'red':
        return 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800';
      case 'blue':
        return 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800';
      case 'amber':
        return 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  const getTypeIcon = (type) => {
    if (type?.startsWith('PRODUCT_')) return <Package className="w-3.5 h-3.5 text-blue-500" />;
    if (type === 'STOCK_IN') return <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />;
    if (type === 'STOCK_OUT') return <ArrowUpRight className="w-3.5 h-3.5 text-amber-500" />;
    if (type === 'STOCK_ADJUSTMENT') return <Package className="w-3.5 h-3.5 text-purple-500" />;
    if (type?.startsWith('INVOICE_')) return <Receipt className="w-3.5 h-3.5 text-[#FF6A00]" />;
    if (type?.startsWith('CATEGORY_')) return <Layers className="w-3.5 h-3.5 text-indigo-500" />;
    return <Settings className="w-3.5 h-3.5 text-slate-500" />;
  };

  return (
    <div className="space-y-6">

      {/* Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <History className="w-6 h-6 text-[#FF6A00]" />
            Audit Trail &amp; Activity Log
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Tamper-evident chronological audit history tracking all product adjustments, invoice issuances, and catalog events with precise timestamps.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg shadow-xs transition-all disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setIsClearModalOpen(true)}
            disabled={logs.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 text-xs font-semibold rounded-lg shadow-xs transition-all disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear Log</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search activity description, user, SKU, invoice..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
          {[
            { id: 'ALL', label: 'All Activities' },
            { id: 'PRODUCT', label: 'Product Events' },
            { id: 'STOCK', label: 'Stock Movements' },
            { id: 'INVOICE', label: 'Invoicing' },
            { id: 'SETTINGS', label: 'Settings & Taxonomies' }
          ].map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                filterType === f.id
                  ? 'bg-[#FF6A00] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* History Log Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="p-12 text-center">
            <div className="inline-flex p-3 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-400 mb-3">
              <History className="w-8 h-8" />
            </div>
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">No activity logged yet</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
              Every action you perform—adding products, adjusting stock, or generating invoices—will be logged here with real-time timestamps.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredLogs.map(log => {
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Date & Time */}
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-white">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{log.date}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>{log.time}</span>
                        </div>
                      </td>

                      {/* Action Badge */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full border ${getActionBadgeColor(
                            log.badgeColor
                          )}`}
                        >
                          {getTypeIcon(log.type)}
                          <span>{log.action}</span>
                        </span>
                      </td>

                      {/* Related Entity */}
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {log.entityId ? (
                          <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                            {log.entityType ? `${log.entityType}: ` : ''}
                            <strong className="text-slate-900 dark:text-white">{log.entityId}</strong>
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Activity Description */}
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-md">
                        {log.description}
                      </td>

                      {/* User / Operator */}
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-400">
                        <div className="flex items-center gap-1.5">
                          <div className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-700 dark:text-slate-300">
                            {log.user ? log.user.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <span className="text-xs">{log.user || 'Admin'}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Clear History Confirmation Modal */}
      {isClearModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-xl p-6">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400 mb-3">
              <div className="p-2.5 bg-red-50 dark:bg-red-950/50 rounded-full">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Clear Audit Trail?</h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Are you sure you want to clear all logged audit activities? This action cannot be undone. Consider downloading a CSV backup before proceeding.
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsClearModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  dispatch(clearHistory());
                  setIsClearModalOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-sm cursor-pointer"
              >
                Clear All Logs
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
