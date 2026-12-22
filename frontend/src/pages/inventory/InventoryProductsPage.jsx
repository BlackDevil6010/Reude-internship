import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  CheckCircle2,
  Download,
  Edit2,
  FolderPlus,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  LoadingSpinner,
  PortalHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';
import { formatCurrency, unwrapList } from './inventoryUtils';

const INITIAL_PRODUCT_FORM = {
  sku: '',
  code: '',
  name: '',
  description: '',
  category: '',
  uom: 'PCS',
  purchase_price: '0.00',
  selling_price: '0.00',
  quantity_on_hand: '0',
  reorder_level: '0',
  is_active: true,
};

function getStockStatus(product) {
  const avail = Number(
    product.available_quantity ??
      Number(product.quantity_on_hand || 0) - Number(product.reserved_quantity || 0)
  );
  const reorder = Number(product.reorder_level || 0);
  if (product.is_out_of_stock || avail <= 0) {
    return { label: 'Out of Stock', variant: 'error', key: 'out_of_stock' };
  }
  if (product.is_low_stock || avail <= reorder) {
    return { label: 'Low Stock', variant: 'warning', key: 'low_stock' };
  }
  return { label: 'In Stock', variant: 'success', key: 'in_stock' };
}

export default function InventoryProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [stockFilter, setStockFilter] = useState('ALL');

  // Product Modal (Create / Edit)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState(INITIAL_PRODUCT_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formError, setFormError] = useState('');

  // Category Modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [categoryDesc, setCategoryDesc] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  // CSV Import Modal
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvResult, setCsvResult] = useState(null);
  const fileInputRef = useRef(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');

    const [prodRes, catRes] = await Promise.allSettled([
      api.get('/inventory/products/'),
      api.get('/inventory/categories/'),
    ]);

    if (prodRes.status === 'fulfilled') {
      setProducts(unwrapList(prodRes.value.data));
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } else {
      setApiStatus('degraded');
      setError(prodRes.reason?.message || 'Unable to load products.');
    }

    if (catRes.status === 'fulfilled') {
      setCategories(unwrapList(catRes.value.data));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'ALL' && String(p.category || '') !== selectedCategory) {
        return false;
      }
      const status = getStockStatus(p);
      if (stockFilter !== 'ALL' && status.key !== stockFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.sku || '').toLowerCase().includes(q) ||
        String(p.code || '').toLowerCase().includes(q) ||
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.category_name || '').toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, selectedCategory, stockFilter]);

  const stats = useMemo(() => {
    const total = products.length;
    const lowStock = products.filter((p) => getStockStatus(p).key === 'low_stock').length;
    const outOfStock = products.filter((p) => getStockStatus(p).key === 'out_of_stock').length;
    return { total, lowStock, outOfStock, categoriesCount: categories.length };
  }, [products, categories]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setProductForm(INITIAL_PRODUCT_FORM);
    setFormError('');
    setProductModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setProductForm({
      sku: product.sku || '',
      code: product.code || '',
      name: product.name || '',
      description: product.description || '',
      category: product.category || '',
      uom: product.uom || 'PCS',
      purchase_price: String(product.purchase_price ?? '0.00'),
      selling_price: String(product.selling_price ?? '0.00'),
      quantity_on_hand: String(product.quantity_on_hand ?? '0'),
      reorder_level: String(product.reorder_level ?? '0'),
      is_active: product.is_active !== false,
    });
    setFormError('');
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!productForm.sku.trim() || !productForm.name.trim()) {
      setFormError('SKU and Product Name are required.');
      return;
    }

    setSavingProduct(true);
    setFormError('');
    const payload = {
      sku: productForm.sku.trim(),
      code: productForm.code.trim() || productForm.sku.trim(),
      name: productForm.name.trim(),
      description: productForm.description.trim(),
      category: productForm.category || null,
      uom: productForm.uom.trim() || 'PCS',
      purchase_price: Number(productForm.purchase_price || 0).toFixed(2),
      selling_price: Number(productForm.selling_price || 0).toFixed(2),
      quantity_on_hand: Number(productForm.quantity_on_hand || 0).toFixed(2),
      reorder_level: Number(productForm.reorder_level || 0).toFixed(2),
      is_active: Boolean(productForm.is_active),
    };

    try {
      if (editingProduct) {
        await api.patch(`/inventory/products/${editingProduct.id}/`, payload);
        showToast(`Updated ${payload.name} (${payload.sku}).`);
      } else {
        await api.post('/inventory/products/', payload);
        showToast(`Created ${payload.name} (${payload.sku}).`);
      }
      setProductModalOpen(false);
      await fetchData();
    } catch (err) {
      setFormError(err?.message || 'Failed to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product) => {
    if (!window.confirm(`Delete product "${product.name}" (${product.sku})?`)) return;
    try {
      await api.delete(`/inventory/products/${product.id}/`);
      showToast(`Deleted ${product.name}.`);
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Cannot delete product (it may be referenced by orders).', 'error');
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!categoryName.trim()) return;
    setSavingCategory(true);
    try {
      await api.post('/inventory/categories/', {
        name: categoryName.trim(),
        description: categoryDesc.trim(),
        is_active: true,
      });
      showToast(`Category "${categoryName.trim()}" created.`);
      setCategoryName('');
      setCategoryDesc('');
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Failed to create category.', 'error');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await api.delete(`/inventory/categories/${cat.id}/`);
      showToast(`Category "${cat.name}" deleted.`);
      if (selectedCategory === String(cat.id)) setSelectedCategory('ALL');
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Failed to delete category.', 'error');
    }
  };

  const handleImportCsv = async (e) => {
    e.preventDefault();
    if (!csvFile) return;
    setImportingCsv(true);
    setCsvResult(null);
    const formData = new FormData();
    formData.append('file', csvFile);

    try {
      const res = await api.post('/inventory/products/import-csv/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setCsvResult(res.data || { message: 'CSV imported successfully.' });
      showToast('CSV import completed.');
      await fetchData();
    } catch (err) {
      setCsvResult({ error: err?.message || 'CSV import failed.' });
      showToast(err?.message || 'CSV import failed.', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleDownloadTemplate = () => {
    const csv = [
      'sku,code,name,uom,purchase_price,selling_price,quantity_on_hand,reorder_level',
      'SKU-1001,SKU-1001,Industrial Sensor Module,PCS,45.00,79.99,120,25',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'reude_products_template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportProducts = () => {
    const headers = ['SKU', 'Code', 'Name', 'Category', 'UOM', 'Purchase Price', 'Selling Price', 'On Hand', 'Reserved', 'Available', 'Reorder Level'];
    const rows = filteredProducts.map((p) => [
      p.sku,
      p.code || '',
      p.name,
      p.category_name || '',
      p.uom || 'PCS',
      p.purchase_price,
      p.selling_price,
      p.quantity_on_hand,
      p.reserved_quantity,
      p.available_quantity ?? Number(p.quantity_on_hand || 0) - Number(p.reserved_quantity || 0),
      p.reorder_level,
    ]);
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reude_products_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Products & Categories"
        subtitle="Manage SKU catalog, category hierarchy, stock thresholds, and bulk CSV imports"
        badgeLabel="INVENTORY"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchData}
        loading={loading}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-reude-border bg-white text-reude-text hover:bg-reude-surface transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Inventory Hub
          </Link>
          <button
            type="button"
            onClick={() => setCategoryModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-reude-border bg-white text-reude-text hover:bg-reude-surface transition"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setCsvFile(null);
              setCsvResult(null);
              setCsvModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-reude-border bg-white text-reude-text hover:bg-reude-surface transition"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Product
          </button>
        </div>
      </PortalHeader>

      {toast && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total SKUs"
          value={stats.total}
          hint="Active & inactive catalog items"
          icon={Package}
        />
        <StatCard
          label="Categories"
          value={stats.categoriesCount}
          hint="Product classification groups"
          icon={Boxes}
        />
        <StatCard
          label="Low Stock Alerts"
          value={stats.lowStock}
          hint="Available <= reorder level"
          icon={AlertTriangle}
          trend={stats.lowStock > 0 ? 'Needs reorder' : 'Healthy'}
          trendUp={stats.lowStock === 0}
        />
        <StatCard
          label="Out of Stock"
          value={stats.outOfStock}
          hint="Zero available units"
          icon={AlertTriangle}
        />
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-reude-border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-reude-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search SKU, code, name, or category..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-reude-border rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-brand/20 focus:border-reude-brand"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-sm border border-reude-border rounded-xl bg-white text-reude-text focus:outline-none focus:ring-2 focus:ring-reude-brand/20"
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={String(cat.id)}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-reude-border rounded-xl bg-white text-reude-text focus:outline-none focus:ring-2 focus:ring-reude-brand/20"
          >
            <option value="ALL">All Stock Status</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleExportProducts}
          disabled={filteredProducts.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-reude-border text-reude-text hover:bg-reude-surface disabled:opacity-50 transition"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV ({filteredProducts.length})
        </button>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-reude-border overflow-hidden">
        {loading ? (
          <div className="p-10">
            <LoadingSpinner label="Loading products catalog..." />
          </div>
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No products match your filters"
            description="Add a new product, import a CSV catalog, or clear your search filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-reude-surface/60 border-b border-reude-border text-xs uppercase text-reude-muted">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">SKU / Name</th>
                  <th className="text-left px-4 py-3 font-semibold">Category</th>
                  <th className="text-right px-4 py-3 font-semibold">Cost</th>
                  <th className="text-right px-4 py-3 font-semibold">Selling</th>
                  <th className="text-right px-4 py-3 font-semibold">On Hand</th>
                  <th className="text-right px-4 py-3 font-semibold">Available</th>
                  <th className="text-right px-4 py-3 font-semibold">Reorder</th>
                  <th className="text-left px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-reude-border">
                {filteredProducts.map((p) => {
                  const status = getStockStatus(p);
                  const available =
                    p.available_quantity ??
                    Number(p.quantity_on_hand || 0) - Number(p.reserved_quantity || 0);
                  return (
                    <tr key={p.id} className="hover:bg-reude-surface/40 transition">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-reude-text">{p.name}</div>
                        <div className="text-xs text-reude-muted font-mono">
                          {p.sku} · {p.uom || 'PCS'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-reude-muted">
                        {p.category_name || 'Uncategorized'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-reude-muted">
                        {formatCurrency(p.purchase_price)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-reude-text font-medium">
                        {formatCurrency(p.selling_price)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-reude-text">
                        {Number(p.quantity_on_hand || 0)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-reude-text">
                        {Number(available)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-reude-muted">
                        {Number(p.reorder_level || 0)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge variant={status.variant}>{status.label}</StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="p-1.5 rounded-lg text-reude-muted hover:text-reude-brand hover:bg-reude-surface transition"
                            title="Edit product"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p)}
                            className="p-1.5 rounded-lg text-reude-muted hover:text-red-600 hover:bg-red-50 transition"
                            title="Delete product"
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

      {/* Create / Edit Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl border border-reude-border w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-reude-text">
                {editingProduct ? `Edit Product (${editingProduct.sku})` : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-1.5 rounded-lg text-reude-muted hover:bg-reude-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">SKU *</label>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                    placeholder="e.g. SKU-1001"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">Code</label>
                  <input
                    type="text"
                    value={productForm.code}
                    onChange={(e) => setProductForm({ ...productForm, code: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                    placeholder="Optional internal code"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Category
                  </label>
                  <select
                    value={productForm.category}
                    onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl bg-white"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">UOM</label>
                  <input
                    type="text"
                    value={productForm.uom}
                    onChange={(e) => setProductForm({ ...productForm, uom: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                    placeholder="PCS, KG, BOX..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Cost Price
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={productForm.purchase_price}
                    onChange={(e) =>
                      setProductForm({ ...productForm, purchase_price: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Selling Price
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={productForm.selling_price}
                    onChange={(e) =>
                      setProductForm({ ...productForm, selling_price: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    On Hand
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={productForm.quantity_on_hand}
                    onChange={(e) =>
                      setProductForm({ ...productForm, quantity_on_hand: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Reorder Level
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={productForm.reorder_level}
                    onChange={(e) =>
                      setProductForm({ ...productForm, reorder_level: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm({ ...productForm, description: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold border border-reude-border text-reude-text hover:bg-reude-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover disabled:opacity-50"
                >
                  {savingProduct ? 'Saving...' : editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Categories Modal */}
      {categoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl border border-reude-border w-full max-w-lg max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-reude-text">Manage Categories</h2>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                className="p-1.5 rounded-lg text-reude-muted hover:bg-reude-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="space-y-3 bg-reude-surface/50 p-4 rounded-xl border border-reude-border">
              <div className="text-xs font-semibold text-reude-text">New Category</div>
              <input
                type="text"
                required
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                placeholder="Category name (e.g. Raw Materials)"
                className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl bg-white"
              />
              <input
                type="text"
                value={categoryDesc}
                onChange={(e) => setCategoryDesc(e.target.value)}
                placeholder="Optional description"
                className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl bg-white"
              />
              <button
                type="submit"
                disabled={savingCategory}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover disabled:opacity-50"
              >
                {savingCategory ? 'Creating...' : 'Create Category'}
              </button>
            </form>

            <div className="divide-y divide-reude-border border border-reude-border rounded-xl">
              {categories.length === 0 ? (
                <div className="p-4 text-sm text-reude-muted text-center">No categories yet.</div>
              ) : (
                categories.map((cat) => (
                  <div key={cat.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div className="text-sm font-semibold text-reude-text">{cat.name}</div>
                      {cat.description && (
                        <div className="text-xs text-reude-muted">{cat.description}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat)}
                      className="p-1.5 rounded-lg text-reude-muted hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl border border-reude-border w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-reude-text">Bulk Import Products (CSV)</h2>
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="p-1.5 rounded-lg text-reude-muted hover:bg-reude-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-reude-muted bg-reude-surface/60 p-3 rounded-xl border border-reude-border space-y-1">
              <div>
                <strong>Required columns:</strong> <span className="font-mono">sku, name, selling_price</span>
              </div>
              <div>
                <strong>Optional columns:</strong>{' '}
                <span className="font-mono">code, uom, purchase_price, quantity_on_hand, reorder_level</span>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="text-reude-brand font-semibold hover:underline inline-flex items-center gap-1 pt-1"
              >
                <Download className="w-3.5 h-3.5" />
                Download CSV Template
              </button>
            </div>

            <form onSubmit={handleImportCsv} className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-reude-text file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-reude-surface file:text-reude-text hover:file:bg-reude-border/50"
              />

              {csvResult && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    csvResult.error
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  {csvResult.error ? (
                    csvResult.error
                  ) : (
                    <div className="space-y-1">
                      <div className="font-semibold">Import Complete</div>
                      <div>
                        Created: {csvResult.created_count ?? csvResult.imported ?? 0} · Skipped:{' '}
                        {csvResult.skipped_count ?? csvResult.skipped ?? 0}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCsvModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold border border-reude-border text-reude-text hover:bg-reude-surface"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={!csvFile || importingCsv}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover disabled:opacity-50"
                >
                  {importingCsv ? 'Importing...' : 'Upload & Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
