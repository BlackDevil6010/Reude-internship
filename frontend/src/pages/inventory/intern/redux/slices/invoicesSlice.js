import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../../../api/axios.js';

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

const normalizeStatus = (status) => {
  const upper = String(status || 'PAID').toUpperCase();
  if (upper === 'PAID') return 'Paid';
  if (upper === 'PENDING') return 'Pending';
  if (upper === 'DRAFT') return 'Draft';
  if (upper === 'CANCELLED') return 'Cancelled';
  return 'Pending';
};

export const normalizeInvoice = (inv) => {
  const rawItems = Array.isArray(inv?.items) ? inv.items : [];
  const items = rawItems.map((item) => {
    const qty = Number(item.quantity) || 0;
    const uPrice = Number(item.unit_price !== undefined ? item.unit_price : item.unitPrice) || 0;
    const lineTotal =
      item.line_total !== undefined
        ? Number(item.line_total)
        : item.total !== undefined
        ? Number(item.total)
        : qty * uPrice;

    return {
      id: item.id,
      productId: item.product || item.productId || '',
      productSku: item.product_sku || item.productSku || '',
      name: item.product_name || item.name || item.product_sku || '',
      unit: item.unit || 'units',
      quantity: qty,
      unitPrice: uPrice,
      total: Number.isFinite(lineTotal) ? lineTotal : 0
    };
  });

  const subtotal =
    inv?.subtotal !== undefined
      ? Number(inv.subtotal)
      : items.reduce((sum, it) => sum + (Number(it.total) || 0), 0);
  const taxRate = Number(inv?.tax_rate !== undefined ? inv.tax_rate : inv?.taxRate) || 0;
  const taxAmount =
    inv?.tax_amount !== undefined
      ? Number(inv.tax_amount)
      : inv?.taxAmount !== undefined
      ? Number(inv.taxAmount)
      : (subtotal * taxRate) / 100;
  const discountAmount =
    Number(inv?.discount_amount !== undefined ? inv.discount_amount : inv?.discountAmount) || 0;
  const rawTotal =
    inv?.total_amount !== undefined
      ? Number(inv.total_amount)
      : inv?.total !== undefined
      ? Number(inv.total)
      : Math.max(0, subtotal + taxAmount - discountAmount);
  const finalTotal = Number.isFinite(rawTotal) ? rawTotal : 0;

  const createdAt = inv?.created_at || inv?.createdAt || new Date().toISOString();
  let timeStr = inv?.time || '';
  if (!timeStr && createdAt) {
    const parsedDate = new Date(createdAt);
    if (!Number.isNaN(parsedDate.getTime())) {
      timeStr = parsedDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
  }

  return {
    id: inv?.id,
    invoiceNumber: inv?.invoice_number || inv?.invoiceNumber || '',
    date: inv?.invoice_date || inv?.date || String(createdAt).slice(0, 10),
    time: timeStr,
    createdAt,
    updatedAt: inv?.updated_at || inv?.updatedAt || createdAt,
    customer: {
      name: inv?.customer_name || inv?.customer?.name || '',
      email: inv?.customer_email || inv?.customer?.email || '',
      phone: inv?.customer_phone || inv?.customer?.phone || '',
      address: inv?.customer_address || inv?.customer?.address || ''
    },
    items,
    subtotal,
    taxRate,
    taxAmount,
    discountAmount,
    total: finalTotal,
    totalAmount: finalTotal,
    currency: inv?.currency || 'INR',
    status: normalizeStatus(inv?.status),
    paymentMethod: inv?.payment_method || inv?.paymentMethod || 'Bank Transfer / NEFT',
    notes: inv?.notes || '',
    stockDeducted: Boolean(inv?.stock_deducted),
    createdByEmail: inv?.created_by_email || ''
  };
};

export const fetchInvoices = createAsyncThunk(
  'invoices/fetchInvoices',
  async (params = {}, { rejectWithValue }) => {
    try {
      const res = await api.get('/inventory/invoices/', { params });
      return extractList(res.data).map(normalizeInvoice);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to load invoices.');
    }
  }
);

export const createInvoice = createAsyncThunk(
  'invoices/createInvoice',
  async (payload, { rejectWithValue }) => {
    try {
      const body = {
        ...(payload.invoiceNumber ? { invoice_number: payload.invoiceNumber } : {}),
        ...(payload.date ? { invoice_date: payload.date } : {}),
        customer_name: payload.customer?.name || payload.customer_name || '',
        customer_email: payload.customer?.email || payload.customer_email || '',
        customer_phone: payload.customer?.phone || payload.customer_phone || '',
        customer_address: payload.customer?.address || payload.customer_address || '',
        tax_rate: Number(payload.taxRate ?? payload.tax_rate ?? 0),
        discount_amount: Number(payload.discountAmount ?? payload.discount_amount ?? 0),
        currency: payload.currency || 'INR',
        status: String(payload.status || 'PAID').toUpperCase(),
        payment_method: payload.paymentMethod || payload.payment_method || 'Bank Transfer / NEFT',
        notes: payload.notes || '',
        items: (payload.items || []).map((item) => ({
          product: item.productId || item.product,
          unit: item.unit || 'units',
          quantity: Number(item.quantity) || 1,
          unit_price: Number(item.unitPrice ?? item.unit_price ?? 0)
        }))
      };
      const res = await api.post('/inventory/invoices/', body);
      return normalizeInvoice(res.data);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to create invoice.');
    }
  }
);

export const updateInvoiceStatus = createAsyncThunk(
  'invoices/updateInvoiceStatus',
  async ({ id, status }, { rejectWithValue }) => {
    try {
      const res = await api.patch(`/inventory/invoices/${id}/`, {
        status: String(status || 'PENDING').toUpperCase()
      });
      return normalizeInvoice(res.data);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to update invoice status.');
    }
  }
);

export const deleteInvoice = createAsyncThunk(
  'invoices/deleteInvoice',
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/inventory/invoices/${id}/`);
      return id;
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to delete invoice.');
    }
  }
);

const initialState = {
  items: [],
  loading: false,
  saving: false,
  error: null
};

export const invoicesSlice = createSlice({
  name: 'invoices',
  initialState,
  reducers: {
    clearAllInvoices: (state) => {
      state.items = [];
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchInvoices.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchInvoices.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchInvoices.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to load invoices.';
      })
      .addCase(createInvoice.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(createInvoice.fulfilled, (state, action) => {
        state.saving = false;
        state.items.unshift(action.payload);
      })
      .addCase(createInvoice.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload || 'Failed to create invoice.';
      })
      .addCase(updateInvoiceStatus.fulfilled, (state, action) => {
        const idx = state.items.findIndex((inv) => String(inv.id) === String(action.payload.id));
        if (idx >= 0) {
          state.items[idx] = action.payload;
        }
      })
      .addCase(deleteInvoice.fulfilled, (state, action) => {
        state.items = state.items.filter((inv) => String(inv.id) !== String(action.payload));
      });
  }
});

export const { clearAllInvoices } = invoicesSlice.actions;

export default invoicesSlice.reducer;
