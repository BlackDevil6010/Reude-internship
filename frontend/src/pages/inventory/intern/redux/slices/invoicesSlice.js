import { createSlice } from '@reduxjs/toolkit';

const STORAGE_KEY = 'reude_erp_invoices';
const PRODUCTS_KEY = 'reude_erp_products';

const loadStoredInvoices = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    let storedProducts = [];
    try {
      const pRaw = localStorage.getItem(PRODUCTS_KEY);
      if (pRaw) {
        const pParsed = JSON.parse(pRaw);
        if (Array.isArray(pParsed)) storedProducts = pParsed;
      }
    } catch {}

    const normalized = parsed.map(inv => {
      // 1. Recover line items if price was 0 or missing
      const items = (inv.items || []).map(item => {
        let uPrice = Number(item.unitPrice);
        if (isNaN(uPrice) || uPrice <= 0) {
          const matchedProd = storedProducts.find(
            p => p.id === (item.productId || item.id) || p.sku === (item.productId || item.id) || p.name === item.name
          );
          if (matchedProd && Number(matchedProd.price) > 0) {
            uPrice = Number(matchedProd.price);
          } else {
            uPrice = 0;
          }
        }
        const qty = Number(item.quantity) || 1;
        const lineTot = Number(item.total) > 0 ? Number(item.total) : (qty * uPrice);
        return {
          ...item,
          quantity: qty,
          unitPrice: uPrice,
          total: lineTot
        };
      });

      // 2. Compute accurate financial subtotal & grand total
      const subtotal = items.reduce((s, it) => s + (Number(it.total) || 0), 0);
      const taxRate = Number(inv.taxRate) || 0;
      const taxAmount = inv.taxAmount !== undefined && Number(inv.taxAmount) > 0
        ? Number(inv.taxAmount)
        : (subtotal * taxRate) / 100;
      const discountAmount = Number(inv.discountAmount) || 0;

      let finalTotal = Number(inv.totalAmount !== undefined && inv.totalAmount !== null ? inv.totalAmount : inv.total);
      if (isNaN(finalTotal) || finalTotal <= 0) {
        finalTotal = Math.max(0, subtotal + taxAmount - discountAmount);
      }

      return {
        ...inv,
        items,
        subtotal: inv.subtotal !== undefined && Number(inv.subtotal) > 0 ? Number(inv.subtotal) : subtotal,
        taxAmount,
        discountAmount,
        total: finalTotal,
        totalAmount: finalTotal
      };
    });

    // Save repaired invoices so client storage is permanently cured
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {}

    return normalized;
  } catch (e) {
    console.error('Error loading invoices:', e);
    return [];
  }
};

const persistInvoices = (invoices) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(invoices));
  } catch (e) {
    console.error('Error saving invoices:', e);
  }
};

const initialState = {
  items: loadStoredInvoices()
};

export const invoicesSlice = createSlice({
  name: 'invoices',
  initialState,
  reducers: {
    createInvoice: (state, action) => {
      const inv = action.payload;
      const finalTotal = Number(inv.total !== undefined ? inv.total : inv.totalAmount) || 0;
      const normalizedInv = {
        ...inv,
        total: finalTotal,
        totalAmount: finalTotal
      };
      state.items.unshift(normalizedInv);
      persistInvoices(state.items);
    },
    updateInvoiceStatus: (state, action) => {
      const { id, status } = action.payload;
      const invoice = state.items.find(inv => inv.id === id);
      if (invoice) {
        invoice.status = status;
        invoice.updatedAt = new Date().toISOString();
        persistInvoices(state.items);
      }
    },
    deleteInvoice: (state, action) => {
      state.items = state.items.filter(inv => inv.id !== action.payload);
      persistInvoices(state.items);
    },
    clearAllInvoices: (state) => {
      state.items = [];
      persistInvoices([]);
    }
  }
});

export const {
  createInvoice,
  updateInvoiceStatus,
  deleteInvoice,
  clearAllInvoices
} = invoicesSlice.actions;

export default invoicesSlice.reducer;
