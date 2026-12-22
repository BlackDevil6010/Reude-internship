import { createSlice } from '@reduxjs/toolkit';

const STORAGE_KEY = 'reude_erp_settings';

const defaultSettings = {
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

const loadStoredSettings = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw);
    return {
      business: { ...defaultSettings.business, ...(parsed.business || {}) },
      invoice: { ...defaultSettings.invoice, ...(parsed.invoice || {}) },
      inventory: { ...defaultSettings.inventory, ...(parsed.inventory || {}) },
      profile: { ...defaultSettings.profile, ...(parsed.profile || {}) }
    };
  } catch (e) {
    console.error('Error loading settings:', e);
    return defaultSettings;
  }
};

const persistSettings = (settings) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error('Error saving settings:', e);
  }
};

const initialState = loadStoredSettings();

export const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    updateBusinessSettings: (state, action) => {
      state.business = { ...state.business, ...action.payload };
      persistSettings(state);
    },
    updateInvoiceSettings: (state, action) => {
      state.invoice = { ...state.invoice, ...action.payload };
      persistSettings(state);
    },
    incrementNextInvoiceNumber: (state) => {
      state.invoice.nextNumber = (Number(state.invoice.nextNumber) || 1000) + 1;
      persistSettings(state);
    },
    updateInventorySettings: (state, action) => {
      state.inventory = { ...state.inventory, ...action.payload };
      persistSettings(state);
    },
    updateProfileSettings: (state, action) => {
      state.profile = { ...state.profile, ...action.payload };
      persistSettings(state);
    },
    resetSettings: (state) => {
      state.business = { ...defaultSettings.business };
      state.invoice = { ...defaultSettings.invoice };
      state.inventory = { ...defaultSettings.inventory };
      state.profile = { ...defaultSettings.profile };
      persistSettings(state);
    }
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
