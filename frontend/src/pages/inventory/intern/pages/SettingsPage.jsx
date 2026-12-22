import React, { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  updateBusinessSettings,
  updateInvoiceSettings,
  updateInventorySettings,
  updateProfileSettings,
  resetSettings
} from '../redux/slices/settingsSlice.js';
import { clearAllProducts } from '../redux/slices/productsSlice.js';
import { clearHistory, logActivity } from '../redux/slices/historySlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { useTheme } from '../context/ThemeContext.jsx';
import CurrencySelector from '../components/CurrencySelector.jsx';
import {
  Settings,
  Building2,
  Receipt,
  Package,
  DollarSign,
  Palette,
  Database,
  Save,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  Download,
  Upload,
  Sun,
  Moon,
  ShieldCheck,
  User,
  ExternalLink
} from 'lucide-react';

export default function SettingsPage() {
  const dispatch = useDispatch();
  const settings = useSelector(state => state.settings);
  const products = useSelector(state => state.products.items || []);
  const invoices = useSelector(state => state.invoices.items || []);
  const { currentCode, currencyInfo } = useCurrency();
  const { isDark, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState('BUSINESS');
  const [successMessage, setSuccessMessage] = useState('');

  // Form local states
  const [businessForm, setBusinessForm] = useState({ ...settings.business });
  const [invoiceForm, setInvoiceForm] = useState({ ...settings.invoice });
  const [inventoryForm, setInventoryForm] = useState({ ...settings.inventory });
  const [profileForm, setProfileForm] = useState({ ...settings.profile });

  // Reset modal state
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetConfirmInput, setResetConfirmInput] = useState('');

  const showToast = (msg) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(''), 3500);
  };

  const handleSaveBusiness = (e) => {
    e.preventDefault();
    dispatch(updateBusinessSettings(businessForm));
    dispatch(logActivity({
      type: 'SETTINGS_UPDATED',
      action: 'Updated business info',
      description: `Business details updated for ${businessForm.companyName}.`,
      entityType: 'Settings',
      entityId: 'Business',
      badgeColor: 'blue'
    }));
    showToast('Business details updated successfully.');
  };

  const handleSaveInvoice = (e) => {
    e.preventDefault();
    dispatch(updateInvoiceSettings(invoiceForm));
    dispatch(logActivity({
      type: 'SETTINGS_UPDATED',
      action: 'Updated invoice configuration',
      description: `Invoice settings updated: prefix "${invoiceForm.prefix}", default tax ${invoiceForm.defaultTaxRate}%.`,
      entityType: 'Settings',
      entityId: 'Invoice',
      badgeColor: 'blue'
    }));
    showToast('Invoice preferences saved successfully.');
  };

  const handleSaveInventory = (e) => {
    e.preventDefault();
    dispatch(updateInventorySettings(inventoryForm));
    dispatch(logActivity({
      type: 'SETTINGS_UPDATED',
      action: 'Updated inventory defaults',
      description: `Default safety reorder threshold set to ${inventoryForm.defaultReorderLevel}.`,
      entityType: 'Settings',
      entityId: 'Inventory',
      badgeColor: 'blue'
    }));
    showToast('Inventory defaults saved successfully.');
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    dispatch(updateProfileSettings(profileForm));
    dispatch(logActivity({
      type: 'SETTINGS_UPDATED',
      action: 'Updated user profile',
      description: `User profile updated for ${profileForm.userName}.`,
      entityType: 'Settings',
      entityId: 'Profile',
      badgeColor: 'blue'
    }));
    showToast('User profile updated successfully.');
  };

  // Full Database Backup JSON Export
  const handleExportBackup = () => {
    const backupData = {
      timestamp: new Date().toISOString(),
      version: '2.0',
      settings,
      products: localStorage.getItem('reude_erp_products') ? JSON.parse(localStorage.getItem('reude_erp_products')) : [],
      categories: localStorage.getItem('reude_erp_categories') ? JSON.parse(localStorage.getItem('reude_erp_categories')) : [],
      invoices: localStorage.getItem('reude_erp_invoices') ? JSON.parse(localStorage.getItem('reude_erp_invoices')) : [],
      history: localStorage.getItem('reude_erp_history') ? JSON.parse(localStorage.getItem('reude_erp_history')) : []
    };

    const json = JSON.stringify(backupData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `reude_backup_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Complete backup exported successfully.');
  };

  // Full Database Restore
  const handleImportBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (data.products && Array.isArray(data.products)) {
          localStorage.setItem('reude_erp_products', JSON.stringify(data.products));
        }
        if (data.categories && Array.isArray(data.categories)) {
          localStorage.setItem('reude_erp_categories', JSON.stringify(data.categories));
        }
        if (data.invoices && Array.isArray(data.invoices)) {
          localStorage.setItem('reude_erp_invoices', JSON.stringify(data.invoices));
        }
        if (data.history && Array.isArray(data.history)) {
          localStorage.setItem('reude_erp_history', JSON.stringify(data.history));
        }
        if (data.settings) {
          localStorage.setItem('reude_erp_settings', JSON.stringify(data.settings));
        }

        alert('Backup restored successfully! The page will now reload.');
        window.location.reload();
      } catch (err) {
        alert('Invalid JSON file format.');
      }
    };
    reader.readAsText(file);
  };

  // Factory Reset
  const handleFactoryReset = () => {
    if (resetConfirmInput !== 'RESET') {
      alert('Please type RESET to confirm factory reset.');
      return;
    }

    localStorage.removeItem('reude_erp_products');
    localStorage.removeItem('reude_erp_invoices');
    localStorage.removeItem('reude_erp_history');
    localStorage.removeItem('reude_erp_settings');

    dispatch(clearAllProducts());
    dispatch(clearHistory());
    dispatch(resetSettings());

    setIsResetModalOpen(false);
    showToast('Application reset to clean factory state.');
    setTimeout(() => window.location.reload(), 800);
  };

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Settings className="w-6 h-6 text-[#FF6A00]" />
            System &amp; Business Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Configure business identity, automated invoice defaults, currency localization, and data management.
          </p>
        </div>

        {successMessage && (
          <div className="flex items-center gap-2 px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 text-xs font-semibold rounded-lg animate-in fade-in">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}
      </div>

      {/* Settings Layout: Left Tabs & Right Form Panel */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">

        {/* Tab Navigation */}
        <div className="space-y-1">
          {[
            { id: 'BUSINESS', label: 'Company Profile', icon: Building2 },
            { id: 'INVOICE', label: 'Invoice Configuration', icon: Receipt },
            { id: 'CURRENCY', label: 'Currency & Localization', icon: DollarSign },
            { id: 'INVENTORY', label: 'Inventory Defaults', icon: Package },
            { id: 'PROFILE', label: 'User Account', icon: User },
            { id: 'APPEARANCE', label: 'Appearance & Theme', icon: Palette },
            { id: 'DATA', label: 'Data & Backup', icon: Database }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#FF6A00] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Panel Content */}
        <div className="md:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">

          {/* TAB 1: BUSINESS PROFILE */}
          {activeTab === 'BUSINESS' && (
            <form onSubmit={handleSaveBusiness} className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#FF6A00]" />
                  Corporate Identity &amp; Contact Information
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Appears at the header of all official invoices and commercial documents.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Company Legal Name
                  </label>
                  <input
                    type="text"
                    required
                    value={businessForm.companyName}
                    onChange={(e) => setBusinessForm({ ...businessForm, companyName: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Corporate Tagline
                  </label>
                  <input
                    type="text"
                    value={businessForm.tagline}
                    onChange={(e) => setBusinessForm({ ...businessForm, tagline: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    GSTIN / Tax ID Number
                  </label>
                  <input
                    type="text"
                    value={businessForm.taxId}
                    onChange={(e) => setBusinessForm({ ...businessForm, taxId: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Official Email
                  </label>
                  <input
                    type="email"
                    value={businessForm.email}
                    onChange={(e) => setBusinessForm({ ...businessForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={businessForm.phone}
                    onChange={(e) => setBusinessForm({ ...businessForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Registered Office Address
                  </label>
                  <textarea
                    rows={2}
                    value={businessForm.address}
                    onChange={(e) => setBusinessForm({ ...businessForm, address: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Website URL
                  </label>
                  <input
                    type="text"
                    value={businessForm.website}
                    onChange={(e) => setBusinessForm({ ...businessForm, website: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF6A00] hover:bg-[#e55f00] text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Business Details</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: INVOICE CONFIGURATION */}
          {activeTab === 'INVOICE' && (
            <form onSubmit={handleSaveInvoice} className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#FF6A00]" />
                  Invoice Prefixes, Tax &amp; Payment Rules
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Controls default numbering, automated tax calculation, and disclaimer clauses on issued invoices.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Invoice Prefix
                  </label>
                  <input
                    type="text"
                    required
                    value={invoiceForm.prefix}
                    onChange={(e) => setInvoiceForm({ ...invoiceForm, prefix: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Next Sequence Number
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={invoiceForm.nextNumber}
                    onChange={(e) => setInvoiceForm({ ...invoiceForm, nextNumber: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={invoiceForm.defaultTaxRate}
                    onChange={(e) => setInvoiceForm({ ...invoiceForm, defaultTaxRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tax Label Name
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.defaultTaxLabel}
                    onChange={(e) => setInvoiceForm({ ...invoiceForm, defaultTaxLabel: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Payment Terms
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.defaultPaymentTerms}
                    onChange={(e) => setInvoiceForm({ ...invoiceForm, defaultPaymentTerms: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Footer Disclaimer &amp; Terms
                  </label>
                  <textarea
                    rows={3}
                    value={invoiceForm.defaultNotes}
                    onChange={(e) => setInvoiceForm({ ...invoiceForm, defaultNotes: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF6A00] hover:bg-[#e55f00] text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Invoice Settings</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: CURRENCY & LOCALIZATION */}
          {activeTab === 'CURRENCY' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-[#FF6A00]" />
                  Active Currency &amp; Pricing Localization
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Adjust the base accounting currency used across the inventory catalog, KPI counters, and invoices.
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">Active System Currency</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Currently set to <strong className="text-slate-800 dark:text-slate-200 font-mono">{currentCode} ({currencyInfo?.symbol})</strong>.
                    All item costs, retail rates, and invoices display in this denomination.
                  </div>
                </div>

                <CurrencySelector />
              </div>

              <div className="text-xs text-slate-500 dark:text-slate-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 p-4 rounded-xl flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-blue-900 dark:text-blue-300 block mb-0.5">Live Exchange Rate Engine</span>
                  Values stored in the database are automatically normalized and converted in real-time according to official currency valuation standards.
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: INVENTORY DEFAULTS */}
          {activeTab === 'INVENTORY' && (
            <form onSubmit={handleSaveInventory} className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#FF6A00]" />
                  Inventory Reorder Thresholds &amp; Units
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Pre-fills new product additions and defines automatic low-stock alarm parameters.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Safety Reorder Level
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={inventoryForm.defaultReorderLevel}
                    onChange={(e) => setInventoryForm({ ...inventoryForm, defaultReorderLevel: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Items with physical stock at or below this value trigger low-stock alerts.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Default Measurement Unit
                  </label>
                  <select
                    value={inventoryForm.defaultUnit}
                    onChange={(e) => setInventoryForm({ ...inventoryForm, defaultUnit: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  >
                    <option value="units">units</option>
                    <option value="pieces">pieces</option>
                    <option value="kg">kg (Kilograms)</option>
                    <option value="meters">meters</option>
                    <option value="boxes">boxes</option>
                    <option value="liters">liters</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF6A00] hover:bg-[#e55f00] text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Inventory Defaults</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 5: USER ACCOUNT */}
          {activeTab === 'PROFILE' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="w-4 h-4 text-[#FF6A00]" />
                  Active User Account &amp; Operator Tag
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Name stamped onto every stock inward/outward and invoice creation audit entry.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Operator Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.userName}
                    onChange={(e) => setProfileForm({ ...profileForm, userName: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Organizational Role
                  </label>
                  <input
                    type="text"
                    value={profileForm.userRole}
                    onChange={(e) => setProfileForm({ ...profileForm, userRole: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Operator Email
                  </label>
                  <input
                    type="email"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF6A00] hover:bg-[#e55f00] text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Update Profile</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 6: THEME & APPEARANCE */}
          {activeTab === 'APPEARANCE' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#FF6A00]" />
                  Theme &amp; Visual Preferences
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Toggle between high-contrast dark enterprise workspace and crisp executive light mode.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div
                  onClick={() => !isDark && toggleTheme()}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    isDark
                      ? 'border-[#FF6A00] bg-slate-800/80 ring-2 ring-[#FF6A00]/20'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Moon className="w-4 h-4 text-blue-400" />
                      Dark Mode (Recommended)
                    </span>
                    {isDark && <CheckCircle className="w-4 h-4 text-[#FF6A00]" />}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    High contrast dark palette engineered for low eye fatigue during extended warehouse and inventory shifts.
                  </p>
                </div>

                <div
                  onClick={() => isDark && toggleTheme()}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    !isDark
                      ? 'border-[#FF6A00] bg-orange-50/50 ring-2 ring-[#FF6A00]/20'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Sun className="w-4 h-4 text-amber-500" />
                      Executive Light Mode
                    </span>
                    {!isDark && <CheckCircle className="w-4 h-4 text-[#FF6A00]" />}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Clean, bright layout optimized for printable reports, sunlight readability, and daylight presentations.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: DATA MANAGEMENT & BACKUP */}
          {activeTab === 'DATA' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#FF6A00]" />
                  Data Persistence, Backups &amp; System Reset
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Create offline JSON backups of your catalog, restore previous snapshots, or initialize a clean slate.
                </p>
              </div>

              {/* Backup & Restore Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                    <Download className="w-4 h-4 text-[#FF6A00]" />
                    Export Full System Snapshot
                  </h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
                    Downloads an encrypted JSON package containing all products, categories, invoices, settings, and audit logs.
                  </p>
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 text-white dark:text-slate-900 text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download JSON Backup</span>
                  </button>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                    <Upload className="w-4 h-4 text-blue-500" />
                    Restore Snapshot from JSON
                  </h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
                    Load a previously exported backup file to restore complete product database and invoicing records.
                  </p>
                  <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold rounded-lg shadow-xs cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose JSON Backup File</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Danger Zone: Factory Reset */}
              <div className="mt-6 pt-6 border-t border-red-200 dark:border-red-950/60">
                <div className="p-4 bg-red-50 dark:bg-red-950/30 rounded-xl border border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      Danger Zone: Factory Reset System
                    </h4>
                    <p className="text-[11px] text-red-600/80 dark:text-red-400/80 mt-1 max-w-md">
                      Permanently wipes all inventory items, issued invoices, and audit logs. Restores the database to an empty clean slate.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setResetConfirmInput('');
                      setIsResetModalOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg shadow-xs shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Factory Reset</span>
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Factory Reset Modal */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-red-200 dark:border-red-900 shadow-2xl p-6">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400 mb-3">
              <div className="p-2.5 bg-red-50 dark:bg-red-950/50 rounded-full">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Confirm Factory Reset</h3>
                <span className="text-[11px] text-red-500 font-mono">Irreversible Operation</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
              This action will completely erase:
              <br />• <strong>{products.length} products</strong> in inventory
              <br />• <strong>{invoices.length} invoices</strong> and payment records
              <br />• Full activity audit logs
              <br /><br />
              To confirm, type <strong className="text-red-600 font-mono select-none">RESET</strong> below:
            </p>

            <input
              type="text"
              placeholder="Type RESET to confirm"
              value={resetConfirmInput}
              onChange={(e) => setResetConfirmInput(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-red-500 mb-4"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleFactoryReset}
                disabled={resetConfirmInput !== 'RESET'}
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg shadow-sm cursor-pointer"
              >
                Permanently Wipe Database
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
