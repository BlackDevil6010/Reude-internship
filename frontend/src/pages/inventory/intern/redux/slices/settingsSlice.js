import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../../../api/axios.js';

export const defaultSettings = {
  business: {
    companyName: 'REUDE Technologies Private Limited',
    tagline: 'Engineering & Advanced Hardware Systems',
    email: 'contact@reude.in',
    phone: '+91 44 2847 1920',
    address: 'REUDE Tech Park, Guindy Industrial Estate, Chennai, Tamil Nadu 600032',
    website: 'https://reude.in/',
    taxId: 'GSTIN33AABCR1234F1Z8'
  },
  invoice: {
    prefix: 'INV-',
    nextNumber: 1001,
    defaultTaxRate: 18,
    defaultTaxLabel: 'GST',
    defaultPaymentTerms: 'Due on Receipt',
    defaultNotes: 'Goods once sold cannot be returned without prior written authorization. Payment accepted via RTGS/NEFT or corporate card.'
  },
  inventory: {
    defaultReorderLevel: 5,
    defaultUnit: 'units'
  },
  profile: {
    userName: 'Admin User',
    userRole: 'Inventory Manager',
    email: 'admin@reude.in'
  }
};

const normalizeSettingsResponse = (data = {}) => ({
  business: {
    companyName: data.company_name ?? defaultSettings.business.companyName,
    tagline: data.tagline ?? defaultSettings.business.tagline,
    email: data.email ?? defaultSettings.business.email,
    phone: data.phone ?? defaultSettings.business.phone,
    address: data.address ?? defaultSettings.business.address,
    website: data.website ?? defaultSettings.business.website,
    taxId: data.tax_id ?? defaultSettings.business.taxId
  },
  invoice: {
    prefix: data.invoice_prefix ?? defaultSettings.invoice.prefix,
    nextNumber: Number(data.next_invoice_number ?? defaultSettings.invoice.nextNumber) || 1001,
    defaultTaxRate: Number(data.default_tax_rate ?? defaultSettings.invoice.defaultTaxRate) || 0,
    defaultTaxLabel: data.default_tax_label ?? defaultSettings.invoice.defaultTaxLabel,
    defaultPaymentTerms: data.default_payment_terms ?? defaultSettings.invoice.defaultPaymentTerms,
    defaultNotes: data.default_notes ?? defaultSettings.invoice.defaultNotes
  },
  inventory: {
    defaultReorderLevel: Number(data.default_reorder_level ?? defaultSettings.inventory.defaultReorderLevel) || 5,
    defaultUnit: data.default_unit ?? defaultSettings.inventory.defaultUnit
  }
});

export const fetchSettings = createAsyncThunk(
  'settings/fetchSettings',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/inventory/settings/');
      return normalizeSettingsResponse(res.data);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to load inventory settings.');
    }
  }
);

export const updateSettingsOnServer = createAsyncThunk(
  'settings/updateSettingsOnServer',
  async (payload, { rejectWithValue }) => {
    try {
      const body = {};
      if (payload.business) {
        if (payload.business.companyName !== undefined) body.company_name = payload.business.companyName;
        if (payload.business.tagline !== undefined) body.tagline = payload.business.tagline;
        if (payload.business.email !== undefined) body.email = payload.business.email;
        if (payload.business.phone !== undefined) body.phone = payload.business.phone;
        if (payload.business.address !== undefined) body.address = payload.business.address;
        if (payload.business.website !== undefined) body.website = payload.business.website;
        if (payload.business.taxId !== undefined) body.tax_id = payload.business.taxId;
      }
      if (payload.invoice) {
        if (payload.invoice.prefix !== undefined) body.invoice_prefix = payload.invoice.prefix;
        if (payload.invoice.nextNumber !== undefined) body.next_invoice_number = Number(payload.invoice.nextNumber) || 1001;
        if (payload.invoice.defaultTaxRate !== undefined) body.default_tax_rate = Number(payload.invoice.defaultTaxRate) || 0;
        if (payload.invoice.defaultTaxLabel !== undefined) body.default_tax_label = payload.invoice.defaultTaxLabel;
        if (payload.invoice.defaultPaymentTerms !== undefined) body.default_payment_terms = payload.invoice.defaultPaymentTerms;
        if (payload.invoice.defaultNotes !== undefined) body.default_notes = payload.invoice.defaultNotes;
      }
      if (payload.inventory) {
        if (payload.inventory.defaultReorderLevel !== undefined) body.default_reorder_level = Number(payload.inventory.defaultReorderLevel) || 5;
        if (payload.inventory.defaultUnit !== undefined) body.default_unit = payload.inventory.defaultUnit;
      }
      const res = await api.patch('/inventory/settings/', body);
      return normalizeSettingsResponse(res.data);
    } catch (err) {
      return rejectWithValue(err?.message || 'Failed to save inventory settings.');
    }
  }
);

const initialState = {
  ...defaultSettings,
  loading: false,
  saving: false,
  error: null
};

export const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    updateBusinessSettings: (state, action) => {
      state.business = { ...state.business, ...action.payload };
    },
    updateInvoiceSettings: (state, action) => {
      state.invoice = { ...state.invoice, ...action.payload };
    },
    incrementNextInvoiceNumber: (state) => {
      state.invoice.nextNumber = (Number(state.invoice.nextNumber) || 1000) + 1;
    },
    updateInventorySettings: (state, action) => {
      state.inventory = { ...state.inventory, ...action.payload };
    },
    updateProfileSettings: (state, action) => {
      state.profile = { ...state.profile, ...action.payload };
    },
    resetSettings: (state) => {
      state.business = { ...defaultSettings.business };
      state.invoice = { ...defaultSettings.invoice };
      state.inventory = { ...defaultSettings.inventory };
      state.profile = { ...defaultSettings.profile };
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSettings.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSettings.fulfilled, (state, action) => {
        state.loading = false;
        state.business = action.payload.business;
        state.invoice = action.payload.invoice;
        state.inventory = action.payload.inventory;
      })
      .addCase(fetchSettings.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to load settings.';
      })
      .addCase(updateSettingsOnServer.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(updateSettingsOnServer.fulfilled, (state, action) => {
        state.saving = false;
        state.business = action.payload.business;
        state.invoice = action.payload.invoice;
        state.inventory = action.payload.inventory;
      })
      .addCase(updateSettingsOnServer.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload || 'Failed to save settings.';
      });
  }
});

export const {
  updateBusinessSettings,
  updateInvoiceSettings,
  incrementNextInvoiceNumber,
  updateInventorySettings,
  updateProfileSettings,
  resetSettings
} = settingsSlice.actions;

export default settingsSlice.reducer;
