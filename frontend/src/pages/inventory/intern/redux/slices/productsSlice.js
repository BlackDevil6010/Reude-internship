import { createSlice } from '@reduxjs/toolkit';
import { purgeAllSampleData } from '../../data/sampleData.js';

const PRODUCTS_KEY = 'reude_erp_products';
const CATEGORIES_KEY = 'reude_erp_categories';

// Purge any residual mock/sample data
purgeAllSampleData();

const calculateStockStatus = (quantity, reorderLevel = 5, reservedQuantity = 0) => {
  const qty = Number(quantity) || 0;
  const reserved = Math.max(0, Number(reservedQuantity) || 0);
  const available = Math.max(0, qty - reserved);
  const threshold = Number(reorderLevel) || 5;
  if (available <= 0) return 'Out of Stock';
  if (available <= threshold) return 'Low Stock';
  return 'In Stock';
};

const loadStoredProducts = () => {
  try {
    const raw = localStorage.getItem(PRODUCTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    
    // Remove duplicates based on ID or exact Name match (keeping the first occurrence)
    const uniqueItems = [];
    const seenIds = new Set();
    const seenNames = new Set();
    
    parsed.forEach(p => {
      const pName = (p.name || '').trim().toLowerCase();
      if (!seenIds.has(p.id) && !seenNames.has(pName)) {
        seenIds.add(p.id);
        seenNames.add(pName);
        const qty = Number(p.quantity !== undefined ? p.quantity : (p.stock || 0));
        const reserved = Math.max(0, Math.min(qty, Number(p.reservedQuantity || 0)));
        uniqueItems.push({
          ...p,
          stock: qty,
          quantity: qty,
          reservedQuantity: reserved,
          availableQuantity: Math.max(0, qty - reserved),
          reorderLevel: Number(p.reorderLevel || 5),
          price: Number(p.price || 0),
          cost: Number(p.cost || 0),
          status: calculateStockStatus(qty, p.reorderLevel, reserved),
          createdAt: p.createdAt || new Date().toISOString(),
          updatedAt: p.updatedAt || new Date().toISOString()
        });
      }
    });
    
    return uniqueItems;
  } catch (e) {
    console.error('Error loading products:', e);
    return [];
  }
};

const loadStoredCategories = () => {
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Error loading categories:', e);
    return [];
  }
};

const persistProducts = (items) => {
  try {
    localStorage.setItem(PRODUCTS_KEY, JSON.stringify(items));
  } catch (e) {
    console.error(e);
  }
};

const persistCategories = (categories) => {
  try {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
  } catch (e) {
    console.error(e);
  }
};

const initialState = {
  items: loadStoredProducts(),
  categories: loadStoredCategories(),
  searchQuery: '',
  selectedCategory: 'All',
  selectedStatus: 'All'
};

export const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    addProduct: (state, action) => {
      const now = new Date().toISOString();
      const raw = action.payload;
      const qty = Number(raw.quantity !== undefined ? raw.quantity : (raw.stock || 0));
      const reorder = Number(raw.reorderLevel || 5);

      const reserved = Math.max(0, Math.min(qty, Number(raw.reservedQuantity || 0)));
      const product = {
        id: String(raw.id || `SKU-${Date.now().toString().slice(-5)}`).trim().toUpperCase(),
        name: String(raw.name || '').trim(),
        category: raw.category || 'General',
        description: raw.description ? String(raw.description).trim() : '',
        quantity: qty,
        stock: qty, // alias for backwards compatibility
        reservedQuantity: reserved,
        availableQuantity: Math.max(0, qty - reserved),
        unit: raw.unit || 'units',
        price: Number(raw.price || 0),
        cost: Number(raw.cost || 0),
        supplier: raw.supplier ? String(raw.supplier).trim() : '',
        location: raw.location ? String(raw.location).trim() : 'Main Warehouse',
        reorderLevel: reorder,
        status: calculateStockStatus(qty, reorder, reserved),
        createdAt: now,
        updatedAt: now
      };

      // Check if SKU already exists
      const existingIdx = state.items.findIndex(p => p.id === product.id);
      if (existingIdx >= 0) {
        state.items[existingIdx] = { ...state.items[existingIdx], ...product, updatedAt: now };
      } else {
        state.items.unshift(product);
      }
      persistProducts(state.items);
    },

    updateProduct: (state, action) => {
      const { id, ...updates } = action.payload;
      const index = state.items.findIndex(p => p.id === id);
      if (index >= 0) {
        const current = state.items[index];
        const newQty = Number(updates.quantity !== undefined ? updates.quantity : (updates.stock !== undefined ? updates.stock : current.quantity));
        const newReserved = Math.max(0, Math.min(newQty, Number(updates.reservedQuantity !== undefined ? updates.reservedQuantity : (current.reservedQuantity || 0))));
        const newReorder = Number(updates.reorderLevel !== undefined ? updates.reorderLevel : current.reorderLevel);

        state.items[index] = {
          ...current,
          ...updates,
          quantity: newQty,
          stock: newQty,
          reservedQuantity: newReserved,
          availableQuantity: Math.max(0, newQty - newReserved),
          reorderLevel: newReorder,
          status: calculateStockStatus(newQty, newReorder, newReserved),
          updatedAt: new Date().toISOString()
        };
        persistProducts(state.items);
      }
    },

    deleteProduct: (state, action) => {
      state.items = state.items.filter(p => p.id !== action.payload);
      persistProducts(state.items);
    },

    adjustStock: (state, action) => {
      // action.payload: { productId, delta, exactQuantity, reason, reference }
      const { productId, delta, exactQuantity } = action.payload;
      const product = state.items.find(p => p.id === productId);
      if (product) {
        let newQty = product.quantity;
        if (exactQuantity !== undefined && !isNaN(Number(exactQuantity))) {
          newQty = Math.max(0, Number(exactQuantity));
        } else if (delta !== undefined) {
          newQty = Math.max(0, product.quantity + Number(delta));
        }
        const currentReserved = Math.max(0, Number(product.reservedQuantity || 0));
        const clampedReserved = Math.min(newQty, currentReserved);
        product.quantity = newQty;
        product.stock = newQty;
        product.reservedQuantity = clampedReserved;
        product.availableQuantity = Math.max(0, newQty - clampedReserved);
        product.status = calculateStockStatus(newQty, product.reorderLevel, clampedReserved);
        product.updatedAt = new Date().toISOString();
        persistProducts(state.items);
      }
    },

    reserveStock: (state, action) => {
      // action.payload: { productId, quantity }
      const { productId, quantity } = action.payload;
      const product = state.items.find(p => p.id === productId);
      if (product) {
        const qty = Math.max(0, Number(quantity) || 0);
        const onHand = Number(product.quantity !== undefined ? product.quantity : (product.stock || 0));
        const reserved = Math.max(0, Number(product.reservedQuantity || 0));
        const available = Math.max(0, onHand - reserved);
        const reserveQty = Math.min(qty, available);
        product.reservedQuantity = reserved + reserveQty;
        product.availableQuantity = Math.max(0, onHand - product.reservedQuantity);
        product.status = calculateStockStatus(onHand, product.reorderLevel, product.reservedQuantity);
        product.updatedAt = new Date().toISOString();
        persistProducts(state.items);
      }
    },

    releaseStock: (state, action) => {
      // action.payload: { productId, quantity }
      const { productId, quantity } = action.payload;
      const product = state.items.find(p => p.id === productId);
      if (product) {
        const qty = Math.max(0, Number(quantity) || 0);
        const onHand = Number(product.quantity !== undefined ? product.quantity : (product.stock || 0));
        const reserved = Math.max(0, Number(product.reservedQuantity || 0));
        product.reservedQuantity = Math.max(0, reserved - qty);
        product.availableQuantity = Math.max(0, onHand - product.reservedQuantity);
        product.status = calculateStockStatus(onHand, product.reorderLevel, product.reservedQuantity);
        product.updatedAt = new Date().toISOString();
        persistProducts(state.items);
      }
    },

    fulfillReservedStock: (state, action) => {
      // action.payload: { productId, quantity }
      const { productId, quantity } = action.payload;
      const product = state.items.find(p => p.id === productId);
      if (product) {
        const qty = Math.max(0, Number(quantity) || 0);
        const onHand = Number(product.quantity !== undefined ? product.quantity : (product.stock || 0));
        const reserved = Math.max(0, Number(product.reservedQuantity || 0));
        const newOnHand = Math.max(0, onHand - qty);
        const newReserved = Math.max(0, reserved - Math.min(qty, reserved));
        product.quantity = newOnHand;
        product.stock = newOnHand;
        product.reservedQuantity = Math.min(newOnHand, newReserved);
        product.availableQuantity = Math.max(0, newOnHand - product.reservedQuantity);
        product.status = calculateStockStatus(newOnHand, product.reorderLevel, product.reservedQuantity);
        product.updatedAt = new Date().toISOString();
        persistProducts(state.items);
      }
    },

    deductStockForInvoice: (state, action) => {
      // action.payload is array of items: [{ productId, quantity }]
      const items = action.payload;
      if (Array.isArray(items)) {
        items.forEach(({ productId, quantity }) => {
          const product = state.items.find(p => p.id === productId);
          if (product) {
            const deduct = Number(quantity) || 0;
            const newQty = Math.max(0, product.quantity - deduct);
            product.quantity = newQty;
            product.stock = newQty;
            product.status = calculateStockStatus(newQty, product.reorderLevel);
            product.updatedAt = new Date().toISOString();
          }
        });
        persistProducts(state.items);
      }
    },

    deductStockForProject: (state, action) => {
      // action.payload is array of items: [{ productId, quantity }]
      const items = action.payload;
      if (Array.isArray(items)) {
        items.forEach(({ productId, quantity }) => {
          const product = state.items.find(p => p.id === productId);
          if (product) {
            const deduct = Number(quantity) || 0;
            const newQty = Math.max(0, product.quantity - deduct);
            product.quantity = newQty;
            product.stock = newQty;
            product.status = calculateStockStatus(newQty, product.reorderLevel);
            product.updatedAt = new Date().toISOString();
          }
        });
        persistProducts(state.items);
      }
    },

    restoreStockForInvoice: (state, action) => {
      // action.payload is array of items: [{ productId, quantity }]
      const items = action.payload;
      if (Array.isArray(items)) {
        items.forEach(({ productId, quantity }) => {
          const product = state.items.find(p => p.id === productId);
          if (product) {
            const add = Number(quantity) || 0;
            const newQty = product.quantity + add;
            product.quantity = newQty;
            product.stock = newQty;
            product.status = calculateStockStatus(newQty, product.reorderLevel);
            product.updatedAt = new Date().toISOString();
          }
        });
        persistProducts(state.items);
      }
    },

    // Categories Management
    addCategory: (state, action) => {
      const catName = typeof action.payload === 'string' ? action.payload.trim() : action.payload.name.trim();
      const desc = typeof action.payload === 'object' && action.payload.description ? action.payload.description.trim() : '';
      if (catName && !state.categories.some(c => c.name.toLowerCase() === catName.toLowerCase())) {
        state.categories.push({
          id: `cat-${Date.now()}`,
          name: catName,
          description: desc
        });
        persistCategories(state.categories);
      }
    },

    updateCategory: (state, action) => {
      const { id, name, description } = action.payload;
      const cat = state.categories.find(c => c.id === id);
      if (cat) {
        const oldName = cat.name;
        cat.name = name.trim();
        if (description !== undefined) cat.description = description.trim();

        // Update product category references if name changed
        if (oldName !== cat.name) {
          state.items.forEach(p => {
            if (p.category === oldName) p.category = cat.name;
          });
          persistProducts(state.items);
        }
        persistCategories(state.categories);
      }
    },

    deleteCategory: (state, action) => {
      const catId = action.payload;
      const cat = state.categories.find(c => c.id === catId);
      if (cat) {
        // Move products in this category to 'General'
        state.items.forEach(p => {
          if (p.category === cat.name) p.category = 'General';
        });
        persistProducts(state.items);

        state.categories = state.categories.filter(c => c.id !== catId);
        persistCategories(state.categories);
      }
    },

    setSearchQuery: (state, action) => {
      state.searchQuery = action.payload;
    },
    setSelectedCategory: (state, action) => {
      state.selectedCategory = action.payload;
    },
    setSelectedStatus: (state, action) => {
      state.selectedStatus = action.payload;
    },

    clearAllProducts: (state) => {
      state.items = [];
      persistProducts([]);
    },
    clearProducts: (state) => {
      state.items = [];
      persistProducts([]);
    }
  }
});

export const {
  addProduct,
  updateProduct,
  deleteProduct,
  adjustStock,
  deductStockForInvoice,
  restoreStockForInvoice,
  deductStockForProject,
  reserveStock,
  releaseStock,
  fulfillReservedStock,
  addCategory,
  updateCategory,
  deleteCategory,
  setSearchQuery,
  setSelectedCategory,
  setSelectedStatus,
  clearAllProducts,
  clearProducts
} = productsSlice.actions;

export default productsSlice.reducer;
