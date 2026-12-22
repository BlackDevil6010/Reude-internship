import React, { useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { updateInvoiceStatus } from '../redux/slices/invoicesSlice.js';
import { addLog } from '../redux/slices/historySlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import ReudeLogo from './ReudeLogo.jsx';
import {
  Printer,
  Download,
  FileText,
  FileSpreadsheet,
  X,
  CheckCircle2,
  Clock,
  Building,
  Mail,
  Phone,
  MapPin,
  ExternalLink
} from 'lucide-react';

export default function InvoiceDetailModal({ isOpen, onClose, invoice, onStatusChange }) {
  const dispatch = useDispatch();
  const settings = useSelector(state => state.settings || {});
  const { format } = useCurrency();
  const printRef = useRef(null);

  if (!isOpen || !invoice) return null;

  const biz = settings.business || {
    companyName: 'REUDE Technologies Private Limited',
    tagline: 'Engineering & Advanced Hardware Systems',
    email: 'contact@reude.in',
    phone: '+91 44 2847 1920',
    address: 'Guindy Industrial Estate, Chennai 600032',
    website: 'https://reude.in/',
    taxId: 'GSTIN33AABCR1234F1Z8'
  };

  // 1. Print / PDF Trigger
  const handlePrint = () => {
    window.print();
  };

  // 2. Export Word-compatible Document (.doc)
  const handleExportWord = () => {
    const htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <title>Invoice ${invoice.invoiceNumber}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11pt; color: #1e293b; margin: 20mm; }
          .header-table { width: 100%; border-bottom: 2px solid #FF6A00; padding-bottom: 15px; margin-bottom: 20px; }
          .company-name { font-size: 18pt; font-weight: bold; color: #0f172a; }
          .tagline { font-size: 9pt; color: #64748b; }
          .inv-badge { font-size: 16pt; font-weight: bold; color: #FF6A00; text-align: right; }
          .meta-table { width: 100%; margin-bottom: 20px; }
          .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; }
          .items-table { width: 100%; border-collapse: collapse; margin-top: 15px; margin-bottom: 20px; }
          .items-table th { background: #0f172a; color: white; padding: 8px 10px; font-size: 9pt; text-align: left; }
          .items-table td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; font-size: 10pt; }
          .totals-table { width: 50%; margin-left: auto; border-collapse: collapse; }
          .totals-table td { padding: 6px 10px; font-size: 10pt; }
          .grand-total { font-weight: bold; font-size: 12pt; color: #FF6A00; border-top: 2px solid #0f172a; }
          .footer-notes { font-size: 8.5pt; color: #64748b; border-top: 1px solid #e2e8f0; margin-top: 30px; padding-top: 10px; }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td>
              <div class="company-name">${biz.companyName}</div>
              <div class="tagline">${biz.tagline}</div>
              <div style="font-size: 8.5pt; color: #64748b; margin-top: 4px;">
                ${biz.address} | ${biz.email} | ${biz.phone}
                <br/>Tax ID / GSTIN: ${biz.taxId}
              </div>
            </td>
            <td class="inv-badge" style="vertical-align: top;">
              TAX INVOICE<br/>
              <span style="font-size: 11pt; color: #334155;"># ${invoice.invoiceNumber}</span>
            </td>
          </tr>
        </table>

        <table class="meta-table">
          <tr>
            <td style="width: 50%; vertical-align: top; padding-right: 10px;">
              <div class="meta-box">
                <strong style="color: #64748b; font-size: 8.5pt; text-transform: uppercase;">Billed To / Customer:</strong><br/>
                <strong style="font-size: 11pt;">${invoice.customer?.name}</strong><br/>
                ${invoice.customer?.address || ''}<br/>
                ${invoice.customer?.email ? 'Email: ' + invoice.customer.email + '<br/>' : ''}
                ${invoice.customer?.phone ? 'Phone: ' + invoice.customer.phone : ''}
              </div>
            </td>
            <td style="width: 50%; vertical-align: top; padding-left: 10px;">
              <div class="meta-box">
                <strong style="color: #64748b; font-size: 8.5pt; text-transform: uppercase;">Invoice Meta:</strong><br/>
                <strong>Issue Date:</strong> ${invoice.date} (${invoice.time || ''})<br/>
                <strong>Status:</strong> ${invoice.status}<br/>
                <strong>Payment Method:</strong> ${invoice.paymentMethod || 'Bank Transfer'}<br/>
                <strong>Currency:</strong> ${invoice.currency || 'INR'}
              </div>
            </td>
          </tr>
        </table>

        <table class="items-table">
          <thead>
            <tr>
              <th>SKU / Item</th>
              <th>Description / Name</th>
              <th style="text-align: right;">Qty</th>
              <th style="text-align: right;">Unit Price</th>
              <th style="text-align: right;">Total Amount</th>
            </tr>
          </thead>
          <tbody>
            ${invoice.items.map(item => `
              <tr>
                <td style="font-family: monospace;">${item.productId}</td>
                <td><strong>${item.name}</strong></td>
                <td style="text-align: right;">${item.quantity} ${item.unit || ''}</td>
                <td style="text-align: right;">${format(item.unitPrice)}</td>
                <td style="text-align: right; font-weight: bold;">${format(item.total)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <table class="totals-table">
          <tr>
            <td>Subtotal:</td>
            <td style="text-align: right; font-weight: 600;">${format(invoice.subtotal)}</td>
          </tr>
          <tr>
            <td>Tax (${invoice.taxRate}%):</td>
            <td style="text-align: right;">${format(invoice.taxAmount)}</td>
          </tr>
          ${invoice.discountAmount > 0 ? `
            <tr>
              <td>Discount:</td>
              <td style="text-align: right; color: #16a34a;">-${format(invoice.discountAmount)}</td>
            </tr>
          ` : ''}
          <tr class="grand-total">
            <td>Grand Total:</td>
            <td style="text-align: right;">${format(invoice.totalAmount !== undefined && invoice.totalAmount !== null ? invoice.totalAmount : (invoice.total || 0))}</td>
          </tr>
        </table>

        <div class="footer-notes">
          <strong>Notes & Terms:</strong><br/>
          ${invoice.notes || 'Goods delivered in good condition.'}<br/>
          Official Portal: https://reude.in/ | Generated by REUDE Enterprise Inventory SaaS
        </div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', htmlContent], {
      type: 'application/msword'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Invoice_${invoice.invoiceNumber}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // 3. Export Excel Spreadsheet (.csv)
  const handleExportExcel = () => {
    const csvRows = [];
    csvRows.push(['REUDE TECHNOLOGIES - TAX INVOICE']);
    csvRows.push(['Company', biz.companyName]);
    csvRows.push(['Address', biz.address]);
    csvRows.push(['Tax ID / GSTIN', biz.taxId]);
    csvRows.push([]);
    csvRows.push(['Invoice Number', invoice.invoiceNumber]);
    csvRows.push(['Invoice Date', invoice.date]);
    csvRows.push(['Status', invoice.status]);
    csvRows.push(['Customer Name', invoice.customer?.name]);
    csvRows.push(['Customer Email', invoice.customer?.email]);
    csvRows.push(['Customer Phone', invoice.customer?.phone]);
    csvRows.push(['Customer Address', invoice.customer?.address]);
    csvRows.push([]);
    csvRows.push(['Line #', 'Product SKU', 'Product Name', 'Quantity', 'Unit', 'Unit Price', 'Line Total']);

    invoice.items.forEach((item, idx) => {
      csvRows.push([
        idx + 1,
        `"${item.productId}"`,
        `"${item.name.replace(/"/g, '""')}"`,
        item.quantity,
        `"${item.unit || 'units'}"`,
        item.unitPrice,
        item.total
      ]);
    });

    csvRows.push([]);
    csvRows.push(['', '', '', '', '', 'Subtotal', invoice.subtotal]);
    csvRows.push(['', '', '', '', '', `Tax (${invoice.taxRate}%)`, invoice.taxAmount]);
    csvRows.push(['', '', '', '', '', 'Discount', invoice.discountAmount]);
    csvRows.push(['', '', '', '', '', 'Total Amount', invoice.totalAmount !== undefined && invoice.totalAmount !== null ? invoice.totalAmount : (invoice.total || 0)]);

    const csvContent = csvRows.map(e => e.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Invoice_${invoice.invoiceNumber}.csv`;
    link.click();
  };

  const handleToggleStatus = (newStatus) => {
    if (onStatusChange) {
      onStatusChange(invoice.id, newStatus);
    } else {
      dispatch(updateInvoiceStatus({ id: invoice.id, status: newStatus }));
      dispatch(addLog({
        actionType: 'UPDATE_INVOICE',
        entityId: invoice.id,
        entityType: 'Invoice',
        title: 'Invoice Status Changed',
        description: `Updated status of Invoice ${invoice.invoiceNumber} to "${newStatus}"`,
        actor: 'Administrator'
      }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl relative text-slate-800 dark:text-slate-100 transition-colors max-h-[92vh] overflow-y-auto">
        
        {/* Modal Header & Export Action Bar (Hidden in Print) */}
        <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-base text-slate-900 dark:text-slate-100">
                {invoice.invoiceNumber}
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                invoice.status === 'Paid'
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                  : invoice.status === 'Pending'
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}>
                {invoice.status}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Issued on {invoice.date} at {invoice.time || ''}
            </p>
          </div>

          {/* Action Buttons: Print, Word, Excel, Close */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Print Invoice / Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportWord}
              className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Export as Word document (.doc)"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Word Doc</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Export as Excel spreadsheet (.csv)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel CSV</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Switcher (Hidden in Print) */}
        <div className="print:hidden mb-4 p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-medium">Quick Status Action:</span>
          <div className="flex items-center gap-1.5">
            {['Paid', 'Pending', 'Draft', 'Cancelled'].map(st => (
              <button
                key={st}
                type="button"
                onClick={() => handleToggleStatus(st)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer text-[11px] ${
                  invoice.status === st
                    ? 'bg-[#FF6A00] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                Mark {st}
              </button>
            ))}
          </div>
        </div>

        {/* Printable Invoice Container (Pure Corporate Style) */}
        <div ref={printRef} className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-6 text-xs text-slate-800 dark:text-slate-100 font-sans print:border-none print:p-0">
          
          {/* Letterhead */}
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4 pb-5 border-b-2 border-[#FF6A00]">
            <div>
              <ReudeLogo size="default" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-2">
                {biz.companyName}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mt-0.5">
                {biz.address}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                Tax ID / GSTIN: {biz.taxId} | {biz.email} | {biz.phone}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-xl font-bold tracking-wider text-[#FF6A00] uppercase block">
                TAX INVOICE
              </span>
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 block mt-1">
                # {invoice.invoiceNumber}
              </span>
              <p className="text-slate-500 text-[11px] mt-1">
                Date: <strong className="text-slate-800 dark:text-slate-200">{invoice.date}</strong>
              </p>
              <p className="text-slate-500 text-[11px]">
                Status: <strong className={invoice.status === 'Paid' ? 'text-emerald-600' : 'text-amber-600'}>{invoice.status}</strong>
              </p>
            </div>
          </div>

          {/* Customer & Payment Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Billed To (Client / Customer):
              </span>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {invoice.customer?.name}
              </p>
              {invoice.customer?.address && (
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                  {invoice.customer.address}
                </p>
              )}
              {invoice.customer?.email && (
                <p className="text-slate-500 mt-0.5">
                  Email: {invoice.customer.email}
                </p>
              )}
              {invoice.customer?.phone && (
                <p className="text-slate-500">
                  Phone: {invoice.customer.phone}
                </p>
              )}
            </div>

            <div className="sm:text-right space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Payment Particulars:
              </span>
              <p className="text-slate-600 dark:text-slate-300">
                Method: <strong>{invoice.paymentMethod || 'Bank Transfer'}</strong>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Currency: <strong>{invoice.currency || 'INR'}</strong>
              </p>
              <p className="text-slate-500 text-[11px]">
                Payment Terms: {settings.invoice?.defaultPaymentTerms || 'Due on Receipt'}
              </p>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-900 text-white dark:bg-slate-800 text-[11px] font-semibold uppercase tracking-wider">
                  <th className="py-2.5 px-3">SKU</th>
                  <th className="py-2.5 px-3">Item Description</th>
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3 text-right">Unit Price</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoice.items.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-500">
                      {item.productId}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                      {item.name}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {item.quantity} {item.unit || ''}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {format(item.unitPrice)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {format(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary Totals Table */}
          <div className="flex justify-end">
            <div className="w-full sm:w-72 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-400 py-1">
                <span>Subtotal:</span>
                <span className="font-mono font-semibold">{format(invoice.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400 py-1">
                <span>Tax ({invoice.taxRate}%):</span>
                <span className="font-mono font-semibold">{format(invoice.taxAmount)}</span>
              </div>
              {invoice.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 py-1">
                  <span>Discount:</span>
                  <span className="font-mono font-semibold">-{format(invoice.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 dark:text-slate-100 pt-2 border-t-2 border-slate-900 dark:border-slate-100">
                <span>Grand Total:</span>
                <span className="font-mono text-[#FF6A00]">{format(invoice.totalAmount !== undefined && invoice.totalAmount !== null ? invoice.totalAmount : (invoice.total || 0))}</span>
              </div>
            </div>
          </div>

          {/* Notes & Authorized Signature */}
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-end gap-6 text-[11px] text-slate-500">
            <div className="max-w-md">
              <span className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Declaration &amp; Notes:
              </span>
              <p className="leading-relaxed">
                {invoice.notes || 'This is a computer-generated tax invoice issued by REUDE Technologies Private Limited.'}
              </p>
              <p className="mt-1 font-mono text-[10px]">
                Corporate Portal: https://reude.in/
              </p>
            </div>

            <div className="text-center w-48 shrink-0">
              <div className="h-12 border-b border-slate-300 dark:border-slate-700 mb-1" />
              <span className="font-bold text-slate-800 dark:text-slate-200 block">
                Authorized Signatory
              </span>
              <span className="text-[10px] text-slate-400">
                {biz.companyName}
              </span>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
