import React, { useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { deleteProduct, setSelectedCategory } from '../redux/slices/productsSlice.js';
import { logActivity } from '../redux/slices/historySlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import AddProductModal from '../components/AddProductModal.jsx';
import ProductDetailDrawer from '../components/ProductDetailDrawer.jsx';
import AdjustStockModal from '../components/AdjustStockModal.jsx';
import {
  Package,
  Search,
  Filter,
  Plus,
  Trash2,
  Edit2,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Download,
  Boxes,
  Sliders,
  Eye,
  ArrowUpDown,
  Layers,
  ChevronDown
} from 'lucide-react';

export default function InventoryItemsPage({ onNavigate }) {
  const dispatch = useDispatch();
  const products = useSelector(state => state.products.items || []);
  const categoriesList = useSelector(state => state.products.categories || []);
  const reduxSelectedCategory = useSelector(state => state.products.selectedCategory || 'All');
  const { format, currencyInfo } = useCurrency();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setLocalCategory] = useState(reduxSelectedCategory);
  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'in_stock' | 'low_stock' | 'out_of_stock'
  const [sortBy, setSortBy] = useState('NAME_ASC');

  // Modals & Drawers
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [viewingProduct, setViewingProduct] = useState(null);
  const [adjustingProduct, setAdjustingProduct] = useState(null);
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Variant Map: count how many SKUs share each product name
  const nameCountMap = useMemo(() => {
    const map = {};
    products.forEach(p => {
      const normalized = (p.name || '').trim().toLowerCase();
      map[normalized] = (map[normalized] || 0) + 1;
    });
    return map;
  }, [products]);

  // Distinct category names
  const availableCategories = useMemo(() => {
    const set = new Set();
    categoriesList.forEach(c => set.add(c.name));
    products.forEach(p => {
      if (p.category) set.add(p.category);
    });
    return ['All', ...Array.from(set)];
  }, [categoriesList, products]);

  // Filtered & Sorted products list
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const query = searchQuery.toLowerCase();
      const matchSearch =
        (p.name && p.name.toLowerCase().includes(query)) ||
        (p.sku && p.sku.toLowerCase().includes(query)) ||
        (p.id && String(p.id).toLowerCase().includes(query)) ||
        (p.category && p.category.toLowerCase().includes(query)) ||
        (p.location && p.location.toLowerCase().includes(query)) ||
        (p.supplier && p.supplier.toLowerCase().includes(query));

      const matchCategory = selectedCategory === 'All' || p.category === selectedCategory;

      const qty = Number(p.stock !== undefined ? p.stock : (p.quantity || 0));
      const reorder = Number(p.reorderLevel || 5);

      let matchStatus = true;
      if (statusFilter === 'in_stock') {
        matchStatus = qty > reorder;
      } else if (statusFilter === 'low_stock') {
        matchStatus = qty <= reorder && qty > 0;
      } else if (statusFilter === 'out_of_stock') {
        matchStatus = qty <= 0;
      }

      return matchSearch && matchCategory && matchStatus;
    }).sort((a, b) => {
      const qtyA = Number(a.stock !== undefined ? a.stock : (a.quantity || 0));
      const qtyB = Number(b.stock !== undefined ? b.stock : (b.quantity || 0));
      const priceA = Number(a.price || 0);
      const priceB = Number(b.price || 0);

      switch (sortBy) {
        case 'NAME_ASC':
          return (a.name || '').localeCompare(b.name || '');
        case 'NAME_DESC':
          return (b.name || '').localeCompare(a.name || '');
        case 'STOCK_ASC':
          return qtyA - qtyB;
        case 'STOCK_DESC':
          return qtyB - qtyA;
        case 'PRICE_ASC':
          return priceA - priceB;
        case 'PRICE_DESC':
          return priceB - priceA;
        case 'DATE_DESC':
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        default:
          return 0;
      }
    });
  }, [products, searchQuery, selectedCategory, statusFilter, sortBy]);

  const handleCategoryChange = (cat) => {
    setLocalCategory(cat);
    dispatch(setSelectedCategory(cat));
  };

  const handleConfirmDelete = async () => {
    if (!deletingProduct) return;
    const prod = deletingProduct;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await dispatch(deleteProduct(prod.id)).unwrap();
      dispatch(logActivity({
        type: 'PRODUCT_DELETED',
        action: 'Deleted product',
        description: `Removed "${prod.name}" (SKU: ${prod.sku || prod.id}) from inventory.`,
        entityType: 'Product',
        entityId: prod.sku || prod.id,
        badgeColor: 'red'
      }));

      if (viewingProduct?.id === prod.id) {
        setViewingProduct(null);
      }
      setDeletingProduct(null);
    } catch (err) {
      setDeleteError(typeof err === 'string' ? err : err?.message || 'Failed to delete product.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportCSV = () => {
    if (filteredProducts.length === 0) return;
    const headers = ['SKU', 'Item Name', 'Category', 'Stock Qty', 'Unit', 'Price', 'Cost', 'Reorder Level', 'Location', 'Supplier', 'Status'];
    const rows = filteredProducts.map(p => {
      const qty = Number(p.stock !== undefined ? p.stock : (p.quantity || 0));
      return [
        `"${p.sku || p.id}"`,
        `"${(p.name || '').replace(/"/g, '""')}"`,
        `"${p.category || 'General'}"`,
        qty,
        `"${p.unit || 'units'}"`,
        Number(p.price || 0).toFixed(2),
        Number(p.cost || 0).toFixed(2),
        p.reorderLevel || 5,
        `"${p.location || ''}"`,
        `"${p.supplier || ''}"`,
        `"${p.status || 'In Stock'}"`
      ];
    });

    const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `reude_inventory_items_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
              <Package className="w-6 h-6 text-[#FF6A00]" />
              Inventory Items &amp; Catalog
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-mono bg-orange-100 dark:bg-orange-950/60 text-[#FF6A00] font-semibold">
              {products.length} SKUs
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Complete real-time catalog of products, categories, SKU variants, and warehouse on-hand quantities.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredProducts.length === 0}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setIsAddModalOpen(true);
            }}
            className="px-4 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#e55f00] text-white rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add New Product</span>
          </button>
        </div>
      </div>

      {/* Search, Filter & Sorting Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-center gap-3">
          
          {/* Search Input */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by SKU, item name, category, supplier, or location..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full text-xs pl-9 pr-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#FF6A00]"
            />
          </div>

          {/* Category Dropdown */}
          <div className="w-full md:w-52">
            <select
              value={selectedCategory}
              onChange={e => handleCategoryChange(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00] cursor-pointer"
            >
              {availableCategories.map(cat => (
                <option key={cat} value={cat}>Category: {cat}</option>
              ))}
            </select>
          </div>

          {/* Sort By Dropdown */}
          <div className="w-full md:w-44 flex items-center gap-1">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#FF6A00] cursor-pointer"
            >
              <option value="NAME_ASC">Name (A → Z)</option>
              <option value="NAME_DESC">Name (Z → A)</option>
              <option value="STOCK_DESC">Stock (High → Low)</option>
              <option value="STOCK_ASC">Stock (Low → High)</option>
              <option value="PRICE_DESC">Price (High → Low)</option>
              <option value="PRICE_ASC">Price (Low → High)</option>
              <option value="DATE_DESC">Recently Created</option>
            </select>
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs w-full md:w-auto overflow-x-auto">
            {[
              { id: 'All', label: 'All Items' },
              { id: 'in_stock', label: 'In Stock' },
              { id: 'low_stock', label: 'Low Stock' },
              { id: 'out_of_stock', label: 'Out of Stock' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

        </div>
      </div>

      {/* Items Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">SKU / ID</th>
                <th className="py-3 px-4">Product Name &amp; Variants</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Price ({currencyInfo?.symbol})</th>
                <th className="py-3 px-4 text-right">On-Hand Stock</th>
                <th className="py-3 px-4 text-center">Stock Status</th>
                <th className="py-3 px-4">Bin Location</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400 dark:text-slate-500">
                    <Boxes className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      {products.length === 0 ? 'No items in inventory catalogue yet' : 'No products match your filter criteria'}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-sm mx-auto">
                      {products.length === 0
                        ? 'Your inventory database starts clean with zero sample data. Create your first real product now.'
                        : 'Try searching with a different SKU or clearing the active category filter.'}
                    </p>
                    {products.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(null);
                          setIsAddModalOpen(true);
                        }}
                        className="mt-4 px-4 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#e55f00] text-white rounded-lg shadow-xs transition-colors cursor-pointer"
                      >
                        + Add Your First Product
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredProducts.map(prod => {
                  const qty = Number(prod.stock !== undefined ? prod.stock : (prod.quantity || 0));
                  const reorder = Number(prod.reorderLevel || 5);
                  const isOutOfStock = qty <= 0;
                  const isLow = qty <= reorder && qty > 0;
                  const variantCount = nameCountMap[(prod.name || '').trim().toLowerCase()] || 1;

                  return (
                    <tr
                      key={prod.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors group cursor-pointer"
                      onClick={() => setViewingProduct(prod)}
                    >
                      {/* SKU / Product ID */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">
                        <span className="text-[#FF6A00] group-hover:underline">
                          {prod.sku || prod.id}
                        </span>
                      </td>

                      {/* Name & Variant Badge */}
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                        <div className="flex items-center gap-2">
                          <span>{prod.name}</span>
                          {variantCount > 1 && (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800"
                              title={`There are ${variantCount} distinct SKUs for this product name.`}
                            >
                              {variantCount} Variant SKUs
                            </span>
                          )}
                        </div>
                        {prod.description && (
                          <div className="text-[11px] text-slate-400 font-normal truncate max-w-xs mt-0.5">
                            {prod.description}
                          </div>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">
                          {prod.category || 'General'}
                        </span>
                      </td>

                      {/* Price */}
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 font-semibold">
                        {format(prod.price || 0)}
                      </td>

                      {/* Stock */}
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        <span className={isOutOfStock ? 'text-red-500' : isLow ? 'text-amber-500' : 'text-slate-900 dark:text-slate-100'}>
                          {qty} {prod.unit || 'units'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 text-center">
                        {isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/60 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-900">
                            <ShieldAlert className="w-3 h-3" />
                            Out of Stock
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-900">
                            <AlertTriangle className="w-3 h-3" />
                            Low Stock ({qty}/{reorder})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900">
                            <CheckCircle2 className="w-3 h-3" />
                            In Stock
                          </span>
                        )}
                      </td>

                      {/* Location */}
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                        {prod.location || '—'}
                      </td>

                      {/* Row Actions */}
                      <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingProduct(prod)}
                            className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="View Product Specifications"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdjustingProduct(prod)}
                            className="p-1.5 text-slate-400 hover:text-[#FF6A00] hover:bg-orange-50 dark:hover:bg-orange-950/50 rounded-lg transition-colors cursor-pointer"
                            title="Adjust Physical Stock Level"
                          >
                            <Sliders className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(prod);
                              setIsAddModalOpen(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition-colors cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProduct(prod)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                            title="Delete Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {isAddModalOpen && (
        <AddProductModal
          isOpen={isAddModalOpen}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingProduct(null);
          }}
          editProduct={editingProduct}
        />
      )}

      {/* Product Detail Drawer */}
      {viewingProduct && (
        <ProductDetailDrawer
          product={viewingProduct}
          onClose={() => setViewingProduct(null)}
          onEdit={() => {
            setEditingProduct(viewingProduct);
            setIsAddModalOpen(true);
          }}
          onAdjustStock={() => setAdjustingProduct(viewingProduct)}
          onDelete={() => setDeletingProduct(viewingProduct)}
        />
      )}

      {/* Adjust Stock Modal */}
      {adjustingProduct && (
        <AdjustStockModal
          product={adjustingProduct}
          isOpen={!!adjustingProduct}
          onClose={() => setAdjustingProduct(null)}
        />
      )}

      {/* Delete Product Confirmation Modal */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-xl p-6">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400 mb-3">
              <div className="p-2.5 bg-red-50 dark:bg-red-950/50 rounded-full">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Delete Product SKU?</h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Are you sure you want to remove <strong className="text-slate-900 dark:text-white">"{deletingProduct.name}"</strong> (SKU: <span className="font-mono text-[#FF6A00]">{deletingProduct.sku || deletingProduct.id}</span>) from the inventory catalogue?
              This action cannot be undone.
            </p>

            {deleteError && (
              <div className="mt-3 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-400">
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => { setDeletingProduct(null); setDeleteError(''); }}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Product'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
