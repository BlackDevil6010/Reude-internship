import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../../../api/axios.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (val) => typeof val === 'string' && UUID_REGEX.test(val.trim());

const calculateStockStatus = (quantity, reorderLevel = 5, reservedQuantity = 0) => {
  const qty = Number(quantity) || 0;
  const reserved = Math.max(0, Number(reservedQuantity) || 0);
  const available = Math.max(0, qty - reserved);
  const threshold = Number(reorderLevel) || 5;
  if (available <= 0) return 'Out of Stock';
  if (available <= threshold) return 'Low Stock';
  return 'In Stock';
};

export const normalizeProduct = (raw = {}) => {
  const qty = Number(raw.quantity_on_hand ?? raw.quantity ?? raw.stock ?? 0);
  const reserved = Math.max(0, Number(raw.reserved_quantity ?? raw.reservedQuantity ?? 0));
  const available = raw.available_quantity !== undefined
    ? Number(raw.available_quantity)
    : Math.max(0, qty - reserved);
  const reorder = Number(raw.reorder_level ?? raw.reorderLevel ?? 5);
  const sellingPrice = Number(raw.selling_price ?? raw.price ?? 0);
  const purchasePrice = Number(raw.purchase_price ?? raw.cost ?? 0);
  const categoryName =
    raw.category_name ||
    (typeof raw.category === 'string' && !isUuid(raw.category) ? raw.category : null) ||
    'General';
  const categoryId = isUuid(raw.category) ? raw.category : (raw.categoryId || null);

  return {
    ...raw,
    id: raw.id,
    sku: raw.sku || raw.code || String(raw.id || ''),
    code: raw.code || raw.sku || '',
    name: raw.name || '',
    description: raw.description || '',
    categoryId,
    category: categoryName,
    category_name: categoryName,
    unit: raw.uom || raw.unit || 'units',
    uom: raw.uom || raw.unit || 'units',
    price: sellingPrice,
    selling_price: sellingPrice,
    cost: purchasePrice,
    purchase_price: purchasePrice,
    quantity: qty,
    stock: qty,
    quantity_on_hand: qty,
    reservedQuantity: reserved,
    reserved_quantity: reserved,
    availableQuantity: available,
    available_quantity: available,
    reorderLevel: reorder,
    reorder_level: reorder,
    supplier: raw.supplier || '',
    location: raw.location || '',
    is_active: raw.is_active ?? true,
    status: calculateStockStatus(qty, reorder, reserved),
    createdAt: raw.created_at || raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updated_at || raw.updatedAt || new Date().toISOString(),
  };
};

export const normalizeCategory = (raw = {}) => ({
  ...raw,
  id: raw.id,
  name: raw.name || '',
  description: raw.description || '',
  is_active: raw.is_active ?? true,
});

async function fetchAllPages(initialUrl) {
  const results = [];
  let nextUrl = initialUrl;
  while (nextUrl) {
    const res = await api.get(nextUrl);
    const data = res.data;
    if (Array.isArray(data)) {
      results.push(...data);
      break;
    }
    if (Array.isArray(data?.results)) {
      results.push(...data.results);
    }
    if (data?.next) {
      try {
        const parsed = new URL(data.next);
        nextUrl = `${parsed.pathname.replace(/^\/api/, '')}${parsed.search}`;
      } catch {
        nextUrl = data.next;
      }
    } else {
      nextUrl = null;
    }
  }
  return results;
}

const findProductIndex = (items, idOrSku) =>
  items.findIndex(p => p.id === idOrSku || (p.sku && p.sku === idOrSku));

async function resolveCategoryId(categoryInput, state, dispatch) {
  if (!categoryInput) return null;
  if (isUuid(categoryInput)) return categoryInput;
  const trimmed = String(categoryInput).trim();
  if (!trimmed) return null;

  const existing = (state.products?.categories || []).find(
    c => c.name.trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (existing) return existing.id;

  // Create category on backend if it does not exist yet
  try {
    const created = await dispatch(addCategory({ name: trimmed, description: '' })).unwrap();
    return created?.id || null;
  } catch {
    return null;
  }
}

export const fetchProducts = createAsyncThunk(
  'products/fetchProducts',
  async (_, { rejectWithValue }) => {
    try {
      const rows = await fetchAllPages('/inventory/products/');
      return rows.map(normalizeProduct);
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to load products.');
    }
  }
);

export const fetchCategories = createAsyncThunk(
  'products/fetchCategories',
  async (_, { rejectWithValue }) => {
    try {
      const rows = await fetchAllPages('/inventory/categories/');
      return rows.map(normalizeCategory);
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to load categories.');
    }
  }
);

export const fetchDashboardSummary = createAsyncThunk(
  'products/fetchDashboardSummary',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/inventory/dashboard/');
      return res.data;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to load inventory dashboard summary.');
    }
  }
);

export const addProduct = createAsyncThunk(
  'products/addProduct',
  async (raw, { getState, dispatch, rejectWithValue }) => {
    try {
      const state = getState();
      const sku = String(raw.sku || raw.id || `SKU-${Date.now().toString().slice(-5)}`)
        .trim()
        .toUpperCase();
      const categoryId = await resolveCategoryId(raw.categoryId || raw.category, state, dispatch);
      const qty = Number(raw.quantity_on_hand ?? raw.quantity ?? raw.stock ?? 0);
      const sellingPrice = Number(raw.selling_price ?? raw.price ?? 0);
      const purchasePrice = Number(raw.purchase_price ?? raw.cost ?? 0);
      const reorderLevel = Number(raw.reorder_level ?? raw.reorderLevel ?? 5);

      const payload = {
        sku,
        code: String(raw.code || sku).trim().toUpperCase(),
        name: String(raw.name || '').trim(),
        description: raw.description ? String(raw.description).trim() : '',
        category: categoryId,
        uom: raw.uom || raw.unit || 'pcs',
        purchase_price: purchasePrice.toFixed(2),
        selling_price: sellingPrice.toFixed(2),
        quantity_on_hand: qty.toFixed(2),
        reorder_level: reorderLevel.toFixed(2),
        supplier: raw.supplier ? String(raw.supplier).trim() : '',
        location: raw.location ? String(raw.location).trim() : 'Main Warehouse',
        is_active: raw.is_active ?? true,
      };

      const res = await api.post('/inventory/products/', payload);
      return normalizeProduct(res.data);
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to create product.');
    }
  }
);

export const updateProduct = createAsyncThunk(
  'products/updateProduct',
  async (raw, { getState, dispatch, rejectWithValue }) => {
    try {
      const state = getState();
      const existing = state.products.items[findProductIndex(state.products.items, raw.id || raw.sku)];
      const targetId = existing?.id || raw.id;
      const updates = raw.updates ? raw.updates : raw;

      const payload = {};
      if (updates.name !== undefined) payload.name = String(updates.name).trim();
      if (updates.description !== undefined) payload.description = String(updates.description || '').trim();
      if (updates.sku !== undefined && isUuid(targetId)) payload.sku = String(updates.sku).trim().toUpperCase();
      if (updates.unit !== undefined || updates.uom !== undefined) {
        payload.uom = updates.uom || updates.unit;
      }
      if (updates.price !== undefined || updates.selling_price !== undefined) {
        payload.selling_price = Number(updates.selling_price ?? updates.price ?? 0).toFixed(2);
      }
      if (updates.cost !== undefined || updates.purchase_price !== undefined) {
        payload.purchase_price = Number(updates.purchase_price ?? updates.cost ?? 0).toFixed(2);
      }
      if (updates.quantity_on_hand !== undefined || updates.quantity !== undefined || updates.stock !== undefined) {
        payload.quantity_on_hand = Number(updates.quantity_on_hand ?? updates.quantity ?? updates.stock ?? 0).toFixed(2);
      }
      if (updates.reorderLevel !== undefined || updates.reorder_level !== undefined) {
        payload.reorder_level = Number(updates.reorder_level ?? updates.reorderLevel ?? 5).toFixed(2);
      }
      if (updates.supplier !== undefined) payload.supplier = String(updates.supplier || '').trim();
      if (updates.location !== undefined) payload.location = String(updates.location || '').trim();
      if (updates.categoryId !== undefined || updates.category !== undefined) {
        payload.category = await resolveCategoryId(updates.categoryId || updates.category, state, dispatch);
      }

      const res = await api.patch(`/inventory/products/${targetId}/`, payload);
      return normalizeProduct(res.data);
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to update product.');
    }
  }
);

export const deleteProduct = createAsyncThunk(
  'products/deleteProduct',
  async (idOrSku, { getState, rejectWithValue }) => {
    try {
      const items = getState().products.items || [];
      const existing = items[findProductIndex(items, idOrSku)];
      const targetId = existing?.id || idOrSku;
      await api.delete(`/inventory/products/${targetId}/`);
      return targetId;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to delete product.');
    }
  }
);

export const adjustStock = createAsyncThunk(
  'products/adjustStock',
  async (
    {
      productId,
      delta,
      exactQuantity,
      txType,
      referenceType = 'Manual',
      referenceId = '',
      notes = '',
    },
    { getState, rejectWithValue }
  ) => {
    try {
      const items = getState().products.items || [];
      const product = items[findProductIndex(items, productId)];
      if (!product) {
        return rejectWithValue('Selected product not found.');
      }

      const currentQty = Number(product.quantity_on_hand ?? product.quantity ?? 0);
      let resolvedType = txType;
      let resolvedQty = 0;

      if (exactQuantity !== undefined && !isNaN(Number(exactQuantity))) {
        const diff = Number(exactQuantity) - currentQty;
        if (diff === 0) {
          return { product, transaction: null };
        }
        resolvedType = 'ADJUSTMENT';
        resolvedQty = diff;
      } else if (delta !== undefined && !isNaN(Number(delta))) {
        const numDelta = Number(delta);
        if (numDelta === 0) {
          return { product, transaction: null };
        }
        if (resolvedType === 'IN' || (!resolvedType && numDelta > 0)) {
          resolvedType = 'IN';
          resolvedQty = Math.abs(numDelta);
        } else if (resolvedType === 'OUT' || (!resolvedType && numDelta < 0)) {
          resolvedType = 'OUT';
          resolvedQty = Math.abs(numDelta);
        } else {
          resolvedType = resolvedType || 'ADJUSTMENT';
          resolvedQty = numDelta;
        }
      } else {
        return rejectWithValue('Invalid stock adjustment quantity.');
      }

      const txRes = await api.post('/inventory/stock-transactions/', {
        product: product.id,
        tx_type: resolvedType,
        quantity: Number(resolvedQty).toFixed(2),
        reference_type: referenceType || 'Manual',
        reference_id: referenceId || '',
        notes: notes || '',
      });

      const prodRes = await api.get(`/inventory/products/${product.id}/`);
      return {
        product: normalizeProduct(prodRes.data),
        transaction: txRes.data,
      };
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to adjust stock.');
    }
  }
);

export const addCategory = createAsyncThunk(
  'products/addCategory',
  async (payload, { rejectWithValue }) => {
    try {
      const name = typeof payload === 'string' ? payload.trim() : String(payload.name || '').trim();
      const description = typeof payload === 'object' && payload.description ? payload.description.trim() : '';
      const res = await api.post('/inventory/categories/', {
        name,
        description,
        is_active: true,
      });
      return normalizeCategory(res.data);
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to create category.');
    }
  }
);

export const updateCategory = createAsyncThunk(
  'products/updateCategory',
  async ({ id, name, description }, { rejectWithValue }) => {
    try {
      const body = { name: String(name || '').trim() };
      if (description !== undefined) body.description = String(description || '').trim();
      const res = await api.patch(`/inventory/categories/${id}/`, body);
      return normalizeCategory(res.data);
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to update category.');
    }
  }
);

export const deleteCategory = createAsyncThunk(
  'products/deleteCategory',
  async (catId, { rejectWithValue }) => {
    try {
      await api.delete(`/inventory/categories/${catId}/`);
      return catId;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to delete category.');
    }
  }
);

const initialState = {
  items: [],
  categories: [],
  dashboard: null,
  loading: false,
  saving: false,
  error: null,
  searchQuery: '',
  selectedCategory: 'All',
  selectedStatus: 'All',
};

export const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    reserveStock: (state, action) => {
      const { productId, quantity } = action.payload;
      const idx = findProductIndex(state.items, productId);
      if (idx >= 0) {
        const product = state.items[idx];
        const qty = Math.max(0, Number(quantity) || 0);
        const onHand = Number(product.quantity ?? product.stock ?? 0);
        const reserved = Math.max(0, Number(product.reservedQuantity || 0));
        const available = Math.max(0, onHand - reserved);
        const reserveQty = Math.min(qty, available);
        product.reservedQuantity = reserved + reserveQty;
        product.reserved_quantity = product.reservedQuantity;
        product.availableQuantity = Math.max(0, onHand - product.reservedQuantity);
        product.available_quantity = product.availableQuantity;
        product.status = calculateStockStatus(onHand, product.reorderLevel, product.reservedQuantity);
        product.updatedAt = new Date().toISOString();
      }
    },

    releaseStock: (state, action) => {
      const { productId, quantity } = action.payload;
      const idx = findProductIndex(state.items, productId);
      if (idx >= 0) {
        const product = state.items[idx];
        const qty = Math.max(0, Number(quantity) || 0);
        const onHand = Number(product.quantity ?? product.stock ?? 0);
        const reserved = Math.max(0, Number(product.reservedQuantity || 0));
        product.reservedQuantity = Math.max(0, reserved - qty);
        product.reserved_quantity = product.reservedQuantity;
        product.availableQuantity = Math.max(0, onHand - product.reservedQuantity);
        product.available_quantity = product.availableQuantity;
        product.status = calculateStockStatus(onHand, product.reorderLevel, product.reservedQuantity);
        product.updatedAt = new Date().toISOString();
      }
    },

    fulfillReservedStock: (state, action) => {
      const { productId, quantity } = action.payload;
      const idx = findProductIndex(state.items, productId);
      if (idx >= 0) {
        const product = state.items[idx];
        const qty = Math.max(0, Number(quantity) || 0);
        const onHand = Number(product.quantity ?? product.stock ?? 0);
        const reserved = Math.max(0, Number(product.reservedQuantity || 0));
        const newOnHand = Math.max(0, onHand - qty);
        const newReserved = Math.max(0, reserved - Math.min(qty, reserved));
        product.quantity = newOnHand;
        product.stock = newOnHand;
        product.quantity_on_hand = newOnHand;
        product.reservedQuantity = Math.min(newOnHand, newReserved);
        product.reserved_quantity = product.reservedQuantity;
        product.availableQuantity = Math.max(0, newOnHand - product.reservedQuantity);
        product.available_quantity = product.availableQuantity;
        product.status = calculateStockStatus(newOnHand, product.reorderLevel, product.reservedQuantity);
        product.updatedAt = new Date().toISOString();
      }
    },

    deductStockForInvoice: (state, action) => {
      const items = action.payload;
      if (Array.isArray(items)) {
        items.forEach(({ productId, quantity }) => {
          const idx = findProductIndex(state.items, productId);
          if (idx >= 0) {
            const product = state.items[idx];
            const deduct = Number(quantity) || 0;
            const newQty = Math.max(0, product.quantity - deduct);
            product.quantity = newQty;
            product.stock = newQty;
            product.quantity_on_hand = newQty;
            product.availableQuantity = Math.max(0, newQty - (product.reservedQuantity || 0));
            product.available_quantity = product.availableQuantity;
            product.status = calculateStockStatus(newQty, product.reorderLevel, product.reservedQuantity);
            product.updatedAt = new Date().toISOString();
          }
        });
      }
    },

    deductStockForProject: (state, action) => {
      const items = action.payload;
      if (Array.isArray(items)) {
        items.forEach(({ productId, quantity }) => {
          const idx = findProductIndex(state.items, productId);
          if (idx >= 0) {
            const product = state.items[idx];
            const deduct = Number(quantity) || 0;
            const newQty = Math.max(0, product.quantity - deduct);
            product.quantity = newQty;
            product.stock = newQty;
            product.quantity_on_hand = newQty;
            product.availableQuantity = Math.max(0, newQty - (product.reservedQuantity || 0));
            product.available_quantity = product.availableQuantity;
            product.status = calculateStockStatus(newQty, product.reorderLevel, product.reservedQuantity);
            product.updatedAt = new Date().toISOString();
          }
        });
      }
    },

    restoreStockForInvoice: (state, action) => {
      const items = action.payload;
      if (Array.isArray(items)) {
        items.forEach(({ productId, quantity }) => {
          const idx = findProductIndex(state.items, productId);
          if (idx >= 0) {
            const product = state.items[idx];
            const add = Number(quantity) || 0;
            const newQty = product.quantity + add;
            product.quantity = newQty;
            product.stock = newQty;
            product.quantity_on_hand = newQty;
            product.availableQuantity = Math.max(0, newQty - (product.reservedQuantity || 0));
            product.available_quantity = product.availableQuantity;
            product.status = calculateStockStatus(newQty, product.reorderLevel, product.reservedQuantity);
            product.updatedAt = new Date().toISOString();
          }
        });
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
    },
    clearProducts: (state) => {
      state.items = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.categories = action.payload;
      })
      .addCase(fetchDashboardSummary.fulfilled, (state, action) => {
        state.dashboard = action.payload;
      })
      .addCase(addProduct.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(addProduct.fulfilled, (state, action) => {
        state.saving = false;
        const idx = findProductIndex(state.items, action.payload.id);
        if (idx >= 0) {
          state.items[idx] = action.payload;
        } else {
          state.items.unshift(action.payload);
        }
      })
      .addCase(addProduct.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload;
      })
      .addCase(updateProduct.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(updateProduct.fulfilled, (state, action) => {
        state.saving = false;
        const idx = findProductIndex(state.items, action.payload.id);
        if (idx >= 0) {
          state.items[idx] = action.payload;
        }
      })
      .addCase(updateProduct.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload;
      })
      .addCase(deleteProduct.fulfilled, (state, action) => {
        state.items = state.items.filter(p => p.id !== action.payload);
      })
      .addCase(adjustStock.pending, (state) => {
        state.saving = true;
        state.error = null;
      })
      .addCase(adjustStock.fulfilled, (state, action) => {
        state.saving = false;
        const updated = action.payload?.product;
        if (updated) {
          const idx = findProductIndex(state.items, updated.id);
          if (idx >= 0) {
            state.items[idx] = updated;
          }
        }
      })
      .addCase(adjustStock.rejected, (state, action) => {
        state.saving = false;
        state.error = action.payload;
      })
      .addCase(addCategory.fulfilled, (state, action) => {
        if (!state.categories.some(c => c.id === action.payload.id)) {
          state.categories.push(action.payload);
        }
      })
      .addCase(updateCategory.fulfilled, (state, action) => {
        const updated = action.payload;
        const idx = state.categories.findIndex(c => c.id === updated.id);
        if (idx >= 0) {
          const oldName = state.categories[idx].name;
          state.categories[idx] = updated;
          if (oldName !== updated.name) {
            state.items.forEach(p => {
              if (p.categoryId === updated.id || p.category === oldName) {
                p.category = updated.name;
                p.category_name = updated.name;
              }
            });
          }
        }
      })
      .addCase(deleteCategory.fulfilled, (state, action) => {
        const catId = action.payload;
        const deleted = state.categories.find(c => c.id === catId);
        state.categories = state.categories.filter(c => c.id !== catId);
        if (deleted) {
          state.items.forEach(p => {
            if (p.categoryId === catId || p.category === deleted.name) {
              p.categoryId = null;
              p.category = 'General';
              p.category_name = 'General';
            }
          });
        }
      });
  },
});

export const {
  deductStockForInvoice,
  restoreStockForInvoice,
  deductStockForProject,
  reserveStock,
  releaseStock,
  fulfillReservedStock,
  setSearchQuery,
  setSelectedCategory,
  setSelectedStatus,
  clearAllProducts,
  clearProducts,
} = productsSlice.actions;

export default productsSlice.reducer;
