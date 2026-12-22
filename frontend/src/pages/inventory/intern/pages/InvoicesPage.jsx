import React, { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { updateInvoiceStatus, deleteInvoice } from '../redux/slices/invoicesSlice.js';
import { deductStockForInvoice, restoreStockForInvoice } from '../redux/slices/productsSlice.js';
import { logActivity } from '../redux/slices/historySlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import CreateInvoiceModal from '../components/CreateInvoiceModal.jsx';
import InvoiceDetailModal from '../components/InvoiceDetailModal.jsx';
import {
  Receipt,
  Plus,
  Search,
  Filter,
  Eye,
  Trash2,
  CheckCircle2,
  Clock,
  XCircle,
  Truck,
  RotateCcw,
  Activity,
  ArrowUpDown,
  Download,
  AlertCircle,
  ArrowUpRight,
  Package,
  Layers
} from 'lucide-react';

export default function InvoicesPage() {
  const dispatch = useDispatch();
  const { format } = useCurrency();

  const invoices = useSelector(state => state.invoices.items || []);
  const products = useSelector(state => state.products.items || []);

  // Active Tab: 'ALL' | 'DISPATCHED' | 'PENDING' | 'CANCELLED' | 'LEDGER'
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('DATE_DESC');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [deletingInvoice, setDeletingInvoice] = useState(null);

  // Robust invoice total calculation (heals total, totalAmount, or computes from line items)
  const getInvoiceTotal = (inv) => {
    if (!inv) return 0;
    let val = Number(inv.total !== undefined && inv.total !== null ? inv.total : inv.totalAmount);
    if (!isNaN(val) && val > 0) return val;

    if (Array.isArray(inv.items) && inv.items.length > 0) {
      const itemsSum = inv.items.reduce((acc, it) => {
        const q = Number(it.quantity) || 1;
        let p = Number(it.unitPrice) || 0;
        if (p <= 0) {
          const match = products.find(prod => prod.id === (it.productId || it.id) || prod.name === it.name || prod.sku === (it.productId || it.id));
          if (match && Number(match.price) > 0) {
            p = Number(match.price);
          }
        }
        const lineTot = Number(it.total) > 0 ? Number(it.total) : (q * p);
        return acc + lineTot;
      }, 0);
      const taxRate = Number(inv.taxRate) || 0;
      const tax = (itemsSum * taxRate) / 100;
      const discount = Number(inv.discountAmount) || 0;
      val = Math.max(0, itemsSum + tax - discount);
      if (val > 0) return val;
    }

    return 0;
  };

  // Financial statistics
  const stats = useMemo(() => {
    let totalAmount = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    let cancelledAmount = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let cancelledCount = 0;

    invoices.forEach(inv => {
      const tot = getInvoiceTotal(inv);
      totalAmount += tot;
      if (inv.status === 'Paid') {
        paidAmount += tot;
        paidCount++;
      } else if (inv.status === 'Pending') {
        pendingAmount += tot;
        pendingCount++;
      } else if (inv.status === 'Cancelled') {
        cancelledAmount += tot;
        cancelledCount++;
      }
    });

    return {
      totalCount: invoices.length,
      totalAmount,
      paidAmount,
      pendingAmount,
      cancelledAmount,
      paidCount,
      pendingCount,
      cancelledCount
    };
  }, [invoices, products]);

  // Live Itemized Stock Movement Ledger computed from Invoices
  const stockMovements = useMemo(() => {
    const list = [];
    invoices.forEach(inv => {
      if (Array.isArray(inv.items)) {
        inv.items.forEach((item, idx) => {
          const prod = products.find(
            p => p.id === (item.productId || item.id) || p.sku === (item.productId || item.id) || p.name === item.name
          );
          const isRestored = inv.status === 'Cancelled';
          const qty = Number(item.quantity || 0);
          let uPrice = Number(item.unitPrice) || 0;
          if (uPrice <= 0 && prod && Number(prod.price) > 0) {
            uPrice = Number(prod.price);
          }
          const lineTot = Number(item.total) > 0 ? Number(item.total) : (qty * uPrice);

          list.push({
            movementId: `${inv.id}-${idx}`,
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            date: inv.date,
            customerName: inv.customer?.name || 'Walk-in Client',
            productId: item.productId || item.id,
            productName: item.name,
            category: prod?.category || 'General',
            quantity: qty,
            unit: item.unit || prod?.unit || 'units',
            unitPrice: uPrice,
            lineTotal: lineTot,
            movementType: isRestored ? 'RESTORED' : 'DISPATCHED',
            invoiceStatus: inv.status,
            currentOnHand: prod ? (prod.stock !== undefined ? prod.stock : prod.quantity) : 'N/A',
            reorderLevel: prod?.reorderLevel || 5
          });
        });
      }
    });

    // Search filter on ledger
    let filtered = list;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      filtered = filtered.filter(
        m =>
          m.invoiceNumber?.toLowerCase().includes(q) ||
          m.productName?.toLowerCase().includes(q) ||
          m.productId?.toLowerCase().includes(q) ||
          m.customerName?.toLowerCase().includes(q) ||
          m.category?.toLowerCase().includes(q)
      );
    }

    return filtered.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  }, [invoices, products, searchTerm]);

  // Filtered & sorted invoices list
  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      const matchSearch =
        (inv.invoiceNumber && inv.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (inv.customer?.name && inv.customer.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (inv.customer?.email && inv.customer.email.toLowerCase().includes(searchTerm.toLowerCase()));

      let matchStatus = true;
      if (activeTab === 'DISPATCHED') matchStatus = inv.status === 'Paid';
      else if (activeTab === 'PENDING') matchStatus = inv.status === 'Pending';
      else if (activeTab === 'CANCELLED') matchStatus = inv.status === 'Cancelled';

      return matchSearch && matchStatus;
    }).sort((a, b) => {
      if (sortBy === 'DATE_DESC') {
        return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
      }
      if (sortBy === 'DATE_ASC') {
        return new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime();
      }
      if (sortBy === 'AMOUNT_DESC') {
        return getInvoiceTotal(b) - getInvoiceTotal(a);
      }
      if (sortBy === 'AMOUNT_ASC') {
        return getInvoiceTotal(a) - getInvoiceTotal(b);
      }
      return 0;
    });
  }, [invoices, searchTerm, activeTab, sortBy, products]);

  // Handle status transitions with automated physical stock synchronization
  const handleStatusChange = (invoiceId, newStatus) => {
    const targetInvoice = invoices.find(inv => inv.id === invoiceId);
    if (!targetInvoice) return;

    const oldStatus = targetInvoice.status;
    if (oldStatus === newStatus) return;

    // 1. Transition to Cancelled -> Restore physical stock back to warehouse inventory
    if (newStatus === 'Cancelled' && oldStatus !== 'Cancelled') {
      if (Array.isArray(targetInvoice.items) && targetInvoice.items.length > 0) {
        dispatch(restoreStockForInvoice(targetInvoice.items.map(item => ({
          productId: item.productId || item.id,
          quantity: item.quantity
        }))));

        dispatch(logActivity({
          type: 'STOCK_RESTORED',
          action: 'Stock Restored to Inventory',
          description: `Restored ${targetInvoice.items.length} line item(s) back into warehouse stock due to Cancelled invoice ${targetInvoice.invoiceNumber}.`,
          entityType: 'Invoice',
          entityId: invoiceId,
          badgeColor: 'blue'
        }));
      }
    }
    // 2. Transition from Cancelled back to Paid/Pending -> Re-deduct physical stock from inventory
    else if (oldStatus === 'Cancelled' && (newStatus === 'Paid' || newStatus === 'Pending')) {
      if (Array.isArray(targetInvoice.items) && targetInvoice.items.length > 0) {
        dispatch(deductStockForInvoice(targetInvoice.items.map(item => ({
          productId: item.productId || item.id,
          quantity: item.quantity
        }))));

        dispatch(logActivity({
          type: 'STOCK_DEDUCTED',
          action: 'Stock Outward Dispatched',
          description: `Deducted warehouse stock for ${targetInvoice.items.length} item(s) due to reactivated invoice ${targetInvoice.invoiceNumber}.`,
          entityType: 'Invoice',
          entityId: invoiceId,
          badgeColor: 'amber'
        }));
      }
    }

    dispatch(updateInvoiceStatus({ id: invoiceId, status: newStatus }));
    dispatch(logActivity({
      type: 'INVOICE_UPDATED',
      action: 'Updated invoice status',
      description: `Invoice #${targetInvoice.invoiceNumber || invoiceId} marked as ${newStatus}.`,
      entityType: 'Invoice',
      entityId: invoiceId,
      badgeColor: newStatus === 'Paid' ? 'green' : newStatus === 'Pending' ? 'amber' : 'red'
    }));

    if (selectedInvoice && selectedInvoice.id === invoiceId) {
      setSelectedInvoice(prev => ({ ...prev, status: newStatus }));
    }
  };

  // Delete invoice with stock safety
  const handleConfirmDelete = () => {
    if (!deletingInvoice) return;
    const invId = deletingInvoice.id;
    const invNum = deletingInvoice.invoiceNumber;

    // If deleting an invoice that was not cancelled, return reserved items to stock
    if (deletingInvoice.status !== 'Cancelled' && Array.isArray(deletingInvoice.items) && deletingInvoice.items.length > 0) {
      dispatch(restoreStockForInvoice(deletingInvoice.items.map(item => ({
        productId: item.productId || item.id,
        quantity: item.quantity
      }))));
    }

    dispatch(deleteInvoice(invId));
    dispatch(logActivity({
      type: 'INVOICE_DELETED',
      action: 'Deleted invoice',
      description: `Invoice ${invNum} removed from ledger. Associated stock restored to inventory.`,
      entityType: 'Invoice',
      entityId: invId,
      badgeColor: 'red'
    }));

    setDeletingInvoice(null);
    if (selectedInvoice && selectedInvoice.id === invId) {
      setSelectedInvoice(null);
    }
  };

  const formatDateTime = (isoString) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      }) + ' ' + d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  // Stock Movement Tabs Definition
  const MOVEMENT_TABS = [
    {
      id: 'ALL',
      label: 'All Invoices',
      sublabel: 'Outward Records',
      icon: Receipt,
      count: stats.totalCount
    },
    {
      id: 'DISPATCHED',
      label: 'Dispatched & Paid',
      sublabel: 'Stock Out Confirmed',
      icon: Truck,
      count: stats.paidCount,
      color: 'text-emerald-600 dark:text-emerald-400'
    },
    {
      id: 'PENDING',
      label: 'Pending Clearance',
      sublabel: 'Stock Reserved / In Transit',
      icon: Clock,
      count: stats.pendingCount,
      color: 'text-amber-600 dark:text-amber-400'
    },
    {
      id: 'CANCELLED',
      label: 'Stock Restored',
      sublabel: 'Warehouse Restocked',
      icon: RotateCcw,
      count: stats.cancelledCount,
      color: 'text-rose-600 dark:text-rose-400'
    },
    {
      id: 'LEDGER',
      label: 'Stock Movement Ledger',
      sublabel: 'Line-Item Live Stream',
      icon: Activity,
      count: stockMovements.length,
      badge: 'LIVE'
    }
  ];

  return (
    <div className="space-y-6">

      {/* Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Receipt className="w-6 h-6 text-[#FF6A00]" />
            Invoice Billing &amp; Stock Outward
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time stock dispatch tracking, automated inventory deduction, client billing, and multi-format exports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#FF6A00] hover:bg-[#e55f00] text-white text-xs font-semibold rounded-lg shadow-sm hover:shadow transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Invoice</span>
        </button>
      </div>

      {/* Pending Clearance Card */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="p-2.5 bg-amber-50 dark:bg-amber-950/50 rounded-lg text-amber-600 dark:text-amber-400">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pending Clearance ({stats.pendingCount})
            </div>
            <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5 truncate" title={format(stats.pendingAmount)}>
              {format(stats.pendingAmount)}
            </div>
          </div>
        </div>
        <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
          Invoices awaiting payment or dispatch clearance. Stock is actively reserved in warehouse.
        </div>
      </div>

      {/* Stock Movement Active Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-1.5 shadow-xs overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {MOVEMENT_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#FF6A00] text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : tab.color || 'text-slate-400'}`} />
                <div className="text-left">
                  <span className="block leading-tight">{tab.label}</span>
                  <span className={`text-[10px] block opacity-80 ${isActive ? 'text-white/90' : 'text-slate-400'}`}>
                    {tab.sublabel}
                  </span>
                </div>
                {tab.badge ? (
                  <span
                    className={`ml-1 px-1.5 py-0.5 text-[9px] font-bold uppercase rounded-md tracking-wider ${
                      isActive
                        ? 'bg-white text-[#FF6A00]'
                        : 'bg-orange-100 dark:bg-orange-950/60 text-[#FF6A00]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : (
                  <span
                    className={`ml-1 px-2 py-0.5 text-[11px] font-bold rounded-full ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={
              activeTab === 'LEDGER'
                ? 'Search SKU, product name, invoice #, customer...'
                : 'Search invoice #, customer name, email...'
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
          />
        </div>

        {/* Sort and Actions */}
        {activeTab !== 'LEDGER' && (
          <div className="flex items-center gap-2.5 w-full md:w-auto justify-end">
            <div className="flex items-center gap-1.5 text-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              >
                <option value="DATE_DESC">Newest Date</option>
                <option value="DATE_ASC">Oldest Date</option>
                <option value="AMOUNT_DESC">Highest Amount</option>
                <option value="AMOUNT_ASC">Lowest Amount</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Main Content: Either Live Movement Ledger OR Invoices Table */}
      {activeTab === 'LEDGER' ? (
        /* LIVE STOCK MOVEMENT LEDGER VIEW */
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#FF6A00]" />
                Live Stock Movement &amp; Dispatch Ledger
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Item-level outward dispatch and return stream with live on-hand warehouse inventory.
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-orange-100 dark:bg-orange-950/60 text-[#FF6A00]">
              {stockMovements.length} Total Movements
            </span>
          </div>

          {stockMovements.length === 0 ? (
            <div className="p-12 text-center">
              <div className="inline-flex p-3 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-400 mb-3">
                <Truck className="w-8 h-8" />
              </div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">No stock movements recorded</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                When commercial invoices are generated, stock movements are automatically logged here item by item.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4">SKU / Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-center">Movement Type</th>
                    <th className="py-3 px-4 text-right">Movement Qty</th>
                    <th className="py-3 px-4">Invoice Ref</th>
                    <th className="py-3 px-4">Destination / Client</th>
                    <th className="py-3 px-4 text-right">Remaining On-Hand</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {stockMovements.map((m) => {
                    const isRestored = m.movementType === 'RESTORED';
                    const onHandNum = Number(m.currentOnHand);
                    const isLowStock = !isNaN(onHandNum) && onHandNum <= m.reorderLevel;

                    return (
                      <tr key={m.movementId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        {/* Date & Time */}
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateTime(m.date)}
                        </td>

                        {/* SKU & Product */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {m.productName}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {m.productId}
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">
                            {m.category}
                          </span>
                        </td>

                        {/* Movement Type */}
                        <td className="py-3.5 px-4 text-center">
                          {isRestored ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                              <RotateCcw className="w-3 h-3" />
                              Restored to Stock
                            </span>
                          ) : m.invoiceStatus === 'Paid' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <Truck className="w-3 h-3" />
                              Stock Dispatched
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Clock className="w-3 h-3" />
                              Stock Reserved
                            </span>
                          )}
                        </td>

                        {/* Movement Qty */}
                        <td className="py-3.5 px-4 text-right font-bold whitespace-nowrap">
                          <span className={isRestored ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'}>
                            {isRestored ? `+${m.quantity}` : `-${m.quantity}`} {m.unit}
                          </span>
                        </td>

                        {/* Invoice Ref */}
                        <td className="py-3.5 px-4 font-mono font-semibold">
                          <button
                            type="button"
                            onClick={() => {
                              const found = invoices.find(inv => inv.id === m.invoiceId);
                              if (found) setSelectedInvoice(found);
                            }}
                            className="text-[#FF6A00] hover:underline cursor-pointer"
                          >
                            {m.invoiceNumber}
                          </button>
                        </td>

                        {/* Customer */}
                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                          {m.customerName}
                        </td>

                        {/* Current On-Hand */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <span
                            className={`font-mono font-bold ${
                              m.currentOnHand === 0 || m.currentOnHand === '0'
                                ? 'text-rose-600'
                                : isLowStock
                                ? 'text-amber-600'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {m.currentOnHand} {m.unit}
                          </span>
                          {isLowStock && (
                            <span className="block text-[10px] text-amber-500 font-medium">
                              Low Stock
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* INVOICES TABLE VIEW */
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {filteredInvoices.length === 0 ? (
            <div className="p-12 text-center">
              <div className="inline-flex p-3 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-400 mb-3">
                <Receipt className="w-8 h-8" />
              </div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">No invoices recorded</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                {searchTerm || activeTab !== 'ALL'
                  ? 'No invoices match your current search or tab criteria.'
                  : 'Create your first commercial invoice to bill clients and automatically update stock inventory.'}
              </p>
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="mt-4 inline-flex items-center gap-2 px-3.5 py-2 bg-[#FF6A00] text-white text-xs font-semibold rounded-lg hover:bg-[#e55f00] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Invoice</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Items</th>
                    <th className="py-3 px-4 text-center">Stock Movement</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-center">Billing Status</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredInvoices.map((inv) => {
                    const itemCount = inv.items?.length || 0;
                    const totalQty = (inv.items || []).reduce((acc, it) => acc + Number(it.quantity || 0), 0);
                    const firstItem = inv.items?.[0];

                    return (
                      <tr
                        key={inv.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* Invoice Number */}
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(inv)}
                            className="hover:text-[#FF6A00] hover:underline cursor-pointer text-left"
                          >
                            {inv.invoiceNumber}
                          </button>
                        </td>

                        {/* Date & Time */}
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateTime(inv.date)}
                        </td>

                        {/* Customer Info */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {inv.customer?.name || 'Walk-in Client'}
                          </div>
                          {inv.customer?.email && (
                            <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                              {inv.customer.email}
                            </div>
                          )}
                        </td>

                        {/* Items */}
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          <span className="font-medium">{itemCount} {itemCount === 1 ? 'line item' : 'line items'}</span>
                          {firstItem && (
                            <span className="block text-[11px] text-slate-400 truncate max-w-[160px]">
                              {firstItem.name} (x{firstItem.quantity})
                            </span>
                          )}
                        </td>

                        {/* Stock Movement Column */}
                        <td className="py-3.5 px-4 text-center">
                          {inv.status === 'Paid' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                              <Truck className="w-3 h-3" />
                              Dispatched (-{totalQty})
                            </span>
                          ) : inv.status === 'Pending' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                              <Clock className="w-3 h-3" />
                              Reserved (-{totalQty})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                              <RotateCcw className="w-3 h-3" />
                              Restored (+{totalQty})
                            </span>
                          )}
                        </td>

                        {/* Total Amount */}
                        <td className="py-3.5 px-4 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {format(getInvoiceTotal(inv))}
                        </td>

                        {/* Billing Status */}
                        <td className="py-3.5 px-4 text-center">
                          <select
                            value={inv.status}
                            onChange={(e) => handleStatusChange(inv.id, e.target.value)}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border cursor-pointer ${
                              inv.status === 'Paid'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                                : inv.status === 'Pending'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800'
                            }`}
                          >
                            <option value="Paid">Paid (Dispatched)</option>
                            <option value="Pending">Pending (In Transit)</option>
                            <option value="Cancelled">Cancelled (Restock)</option>
                          </select>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedInvoice(inv)}
                              className="p-1.5 text-slate-500 hover:text-[#FF6A00] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              title="View, Print & Export Invoice"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingInvoice(inv)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              title="Delete invoice (will restock inventory)"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
      )}

      {/* Create Invoice Modal */}
      {isCreateOpen && (
        <CreateInvoiceModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
        />
      )}

      {/* Invoice Detail / Export Modal */}
      {selectedInvoice && (
        <InvoiceDetailModal
          invoice={selectedInvoice}
          isOpen={!!selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          onStatusChange={handleStatusChange}
        />
      )}

      {/* Delete Invoice Confirmation Modal */}
      {deletingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-xl p-6">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400 mb-3">
              <div className="p-2.5 bg-red-50 dark:bg-red-950/50 rounded-full">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Delete Invoice Record?</h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Are you sure you want to delete invoice <strong className="text-slate-900 dark:text-white font-mono">{deletingInvoice.invoiceNumber}</strong>?
              {deletingInvoice.status !== 'Cancelled' && (
                <span className="block mt-2 text-emerald-600 dark:text-emerald-400 font-medium">
                  Notice: All reserved line items from this invoice will be safely restored back to available inventory.
                </span>
              )}
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingInvoice(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-sm cursor-pointer"
              >
                Delete Invoice
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
