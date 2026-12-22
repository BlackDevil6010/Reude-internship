import React, { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { createInvoice } from '../redux/slices/invoicesSlice.js';
import { deductStockForInvoice } from '../redux/slices/productsSlice.js';
import { incrementNextInvoiceNumber } from '../redux/slices/settingsSlice.js';
import { addLog } from '../redux/slices/historySlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import {
  Receipt,
  X,
  Plus,
  Trash2,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Package,
  Building,
  DollarSign
} from 'lucide-react';

export default function CreateInvoiceModal({ isOpen, onClose }) {
  const dispatch = useDispatch();
  const products = useSelector(state => state.products.items || []);
  const settings = useSelector(state => state.settings || {});
  const { currentCode, currencyInfo, format } = useCurrency();

  const nextNumber = settings.invoice?.nextNumber || 1001;
  const prefix = settings.invoice?.prefix || 'INV-';
  const defaultTaxRate = settings.invoice?.defaultTaxRate !== undefined ? settings.invoice.defaultTaxRate : 18;

  const [invoiceNumber, setInvoiceNumber] = useState(`${prefix}${nextNumber}`);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [customer, setCustomer] = useState({
    name: '',
    email: '',
    phone: '',
    address: ''
  });

  const [items, setItems] = useState([
    { productId: '', quantity: 1, unitPrice: 0 }
  ]);

  const [taxRate, setTaxRate] = useState(defaultTaxRate);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [status, setStatus] = useState('Paid'); // 'Paid' | 'Pending' | 'Draft'
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer / NEFT');
  const [notes, setNotes] = useState(settings.invoice?.defaultNotes || 'Goods delivered in good condition.');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  // Handle line item changes
  const handleItemChange = (index, field, value) => {
    const updated = [...items];
    updated[index][field] = value;

    if (field === 'productId') {
      const selectedProd = products.find(p => p.id === value);
      if (selectedProd) {
        updated[index].unitPrice = Number(selectedProd.price) || 0;
      }
    }
    setItems(updated);
    setError('');
  };

  const handleAddItem = () => {
    setItems(prev => [...prev, { productId: '', quantity: 1, unitPrice: 0 }]);
  };

  const handleRemoveItem = (index) => {
    if (items.length <= 1) return;
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  // Calculations
  const subtotal = useMemo(() => {
    return items.reduce((acc, item) => {
      const q = Number(item.quantity) || 0;
      const p = Number(item.unitPrice) || 0;
      return acc + (q * p);
    }, 0);
  }, [items]);

  const taxAmount = (subtotal * (Number(taxRate) || 0)) / 100;
  const discount = Math.min(subtotal, Math.max(0, Number(discountAmount) || 0));
  const finalTotal = Math.max(0, subtotal + taxAmount - discount);

  const validate = () => {
    if (!customer.name.trim()) {
      setError('Customer / Client name is required');
      return false;
    }
    if (items.length === 0) {
      setError('Invoice must have at least one line item');
      return false;
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.productId) {
        setError(`Please select a product for line item #${i + 1}`);
        return false;
      }
      const q = Number(item.quantity);
      if (!item.quantity || isNaN(q) || q <= 0) {
        setError(`Quantity for line item #${i + 1} must be a positive number`);
        return false;
      }

      // Check stock availability
      const prod = products.find(p => p.id === item.productId);
      if (prod && q > (prod.quantity || prod.stock || 0)) {
        setError(`Insufficient inventory! Item "${prod.name}" has only ${prod.quantity || prod.stock} units available, but ${q} were requested.`);
        return false;
      }
    }

    return true;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const now = new Date();
    const invoicePayload = {
      id: invoiceNumber.trim(),
      invoiceNumber: invoiceNumber.trim(),
      date,
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      customer: {
        name: customer.name.trim(),
        email: customer.email.trim(),
        phone: customer.phone.trim(),
        address: customer.address.trim()
      },
      items: items.map(item => {
        const prod = products.find(p => p.id === item.productId);
        return {
          productId: item.productId,
          name: prod ? prod.name : item.productId,
          unit: prod?.unit || 'units',
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          total: Number(item.quantity) * Number(item.unitPrice)
        };
      }),
      subtotal,
      taxRate: Number(taxRate) || 0,
      taxAmount,
      discountAmount: discount,
      total: finalTotal,
      totalAmount: finalTotal,
      currency: currencyInfo.code,
      status,
      paymentMethod,
      notes: notes.trim()
    };

    // 1. Create Invoice
    dispatch(createInvoice(invoicePayload));

    // 2. Increment next invoice number in settings
    dispatch(incrementNextInvoiceNumber());

    // 3. Deduct Inventory Stock in Real-Time! (Requirement #6 & #12)
    dispatch(deductStockForInvoice(
      items.map(item => ({ productId: item.productId, quantity: Number(item.quantity) }))
    ));

    // 4. Record Audit History Log
    dispatch(addLog({
      actionType: 'CREATE_INVOICE',
      entityId: invoiceNumber.trim(),
      entityType: 'Invoice',
      title: 'Invoice Created & Inventory Deducted',
      description: `Issued Invoice ${invoiceNumber.trim()} to ${customer.name.trim()} for total ${format(finalTotal)}. Deducted ${items.reduce((s, it) => s + Number(it.quantity), 0)} items from stock.`,
      actor: 'Administrator'
    }));

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full p-6 shadow-2xl relative text-slate-800 dark:text-slate-100 transition-colors max-h-[92vh] overflow-y-auto">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Create New Sales Invoice
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select inventory products, calculate taxes, and automatically update warehouse stock
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          
          {/* Top Section: Invoice Number & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Invoice Number
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={e => setInvoiceNumber(e.target.value)}
                className="w-full font-mono font-bold text-slate-900 dark:text-slate-100 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Invoice Date
              </label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full text-slate-900 dark:text-slate-100 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Payment Status
              </label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value)}
                className="w-full font-semibold rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="Paid">Paid (Completed)</option>
                <option value="Pending">Pending (Unpaid)</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
          </div>

          {/* Customer Information */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
              Customer / Client Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Customer / Company Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Tata Advanced Systems Ltd."
                  value={customer.name}
                  onChange={e => {
                    setCustomer(prev => ({ ...prev, name: e.target.value }));
                    setError('');
                  }}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="e.g. billing@tata.com"
                  value={customer.email}
                  onChange={e => setCustomer(prev => ({ ...prev, email: e.target.value }))}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. +91 98765 43210"
                  value={customer.phone}
                  onChange={e => setCustomer(prev => ({ ...prev, phone: e.target.value }))}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Billing / Delivery Address
              </label>
              <input
                type="text"
                placeholder="e.g. Plot 12, Aerospace SEZ, Bengaluru, Karnataka"
                value={customer.address}
                onChange={e => setCustomer(prev => ({ ...prev, address: e.target.value }))}
                className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
              />
            </div>
          </div>

          {/* Line Items Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
                Invoice Line Items
              </h3>
              <button
                type="button"
                onClick={handleAddItem}
                className="text-xs text-[#FF6A00] hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-3">Product / SKU</th>
                    <th className="py-2.5 px-3 w-28">Available</th>
                    <th className="py-2.5 px-3 w-28">Quantity</th>
                    <th className="py-2.5 px-3 w-32">Rate ({currencyInfo.symbol})</th>
                    <th className="py-2.5 px-3 w-32 text-right">Line Total</th>
                    <th className="py-2.5 px-3 w-10 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((item, idx) => {
                    const selectedProd = products.find(p => p.id === item.productId);
                    const availStock = selectedProd ? (selectedProd.quantity || selectedProd.stock || 0) : 0;
                    const lineTotal = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);

                    return (
                      <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3">
                          <select
                            value={item.productId}
                            onChange={e => handleItemChange(idx, 'productId', e.target.value)}
                            className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                          >
                            <option value="">-- Choose Product from Inventory --</option>
                            {products.map(p => (
                              <option key={p.id} value={p.id} disabled={(p.quantity || p.stock || 0) <= 0}>
                                {p.name} ({p.id}) — Stock: {p.quantity || p.stock || 0} {p.unit}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-2 px-3 font-mono text-slate-500">
                          {selectedProd ? (
                            <span className={availStock <= (selectedProd.reorderLevel || 5) ? 'text-amber-500 font-bold' : ''}>
                              {availStock} {selectedProd.unit}
                            </span>
                          ) : '—'}
                        </td>

                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min="1"
                            max={availStock || 999999}
                            value={item.quantity}
                            onChange={e => handleItemChange(idx, 'quantity', e.target.value)}
                            className="w-full text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                        </td>

                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={item.unitPrice}
                            onChange={e => handleItemChange(idx, 'unitPrice', e.target.value)}
                            className="w-full text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                        </td>

                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {format(lineTotal)}
                        </td>

                        <td className="py-2 px-3 text-center">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="text-slate-400 hover:text-red-500 p-1 rounded"
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bottom Grid: Tax, Discount, Notes & Totals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={e => setPaymentMethod(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="Bank Transfer / NEFT">Bank Transfer / NEFT / RTGS</option>
                  <option value="UPI / Online Transfer">UPI / Online Gateway</option>
                  <option value="Corporate Credit Card">Corporate Credit Card</option>
                  <option value="Cash on Delivery">Cash / Cheque</option>
                  <option value="Net 30 Terms">Net 30 Credit Terms</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Invoice Notes &amp; Payment Terms
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Calculations Card */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal:</span>
                <span className="font-mono font-semibold">{format(subtotal)}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1">
                  <span>Tax ({settings.invoice?.defaultTaxLabel || 'GST'} %):</span>
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={taxRate}
                    onChange={e => setTaxRate(e.target.value)}
                    className="w-16 text-xs text-right font-mono rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  <span className="font-mono w-24 text-right">{format(taxAmount)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Discount ({currencyInfo.symbol}):</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    value={discountAmount}
                    onChange={e => setDiscountAmount(e.target.value)}
                    className="w-20 text-xs text-right font-mono rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  <span className="font-mono w-24 text-right text-emerald-600">-{format(discount)}</span>
                </div>
              </div>

              <div className="flex justify-between text-base font-bold text-slate-900 dark:text-slate-100 pt-2 border-t border-slate-200 dark:border-slate-700">
                <span>Total Amount:</span>
                <span className="font-mono text-[#FF6A00]">{format(finalTotal)}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#ea580c] text-white rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Generate &amp; Deduct Stock</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
