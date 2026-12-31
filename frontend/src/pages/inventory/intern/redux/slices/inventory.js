import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../../../api/axios.js';
import { adjustStock } from './productsSlice.js';

export const normalizeMovement = (raw = {}) => {
  const createdAt = raw.created_at || raw.createdAt || new Date().toISOString();
  const dateStr = raw.date || (typeof createdAt === 'string' ? createdAt.split('T')[0] : new Date().toISOString().split('T')[0]);
  return {
    ...raw,
    id: raw.id,
    productId: raw.product || raw.productId,
    product_sku: raw.product_sku || '',
    product_name: raw.product_name || '',
    type: raw.tx_type || raw.type || 'IN',
    tx_type: raw.tx_type || raw.type || 'IN',
    quantity: Number(raw.quantity ?? 0),
    date: dateStr,
    reference: raw.reference_id || raw.reference || raw.reference_type || '',
    reference_type: raw.reference_type || 'Manual',
    reference_id: raw.reference_id || '',
    notes: raw.notes || '',
    performed_by_email: raw.performed_by_email || null,
    createdAt,
  };
};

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

export const fetchMovements = createAsyncThunk(
  'inventory/fetchMovements',
  async (_, { rejectWithValue }) => {
    try {
      const rows = await fetchAllPages('/inventory/stock-transactions/');
      return rows.map(normalizeMovement);
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to load stock movements.');
    }
  }
);

export const deleteMovement = createAsyncThunk(
  'inventory/deleteMovement',
  async (_, { rejectWithValue }) =>
    rejectWithValue('Stock transaction ledger is immutable and cannot be deleted.')
);

const initialState = {
  movements: [],
  loading: false,
  error: null,
  filterType: 'All', // 'All' | 'IN' | 'OUT' | 'ADJUSTMENT'
  searchQuery: '',
};

export const inventorySlice = createSlice({
  name: 'inventory',
  initialState,
  reducers: {
    addMovement: (state, action) => {
      state.movements.unshift(normalizeMovement(action.payload));
    },
    setInventoryFilter: (state, action) => {
      state.filterType = action.payload;
    },
    setInventorySearch: (state, action) => {
      state.searchQuery = action.payload;
    },
    resetInventory: (state) => {
      state.movements = [];
    },
    clearMovements: (state) => {
      state.movements = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMovements.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMovements.fulfilled, (state, action) => {
        state.loading = false;
        state.movements = action.payload;
      })
      .addCase(fetchMovements.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(adjustStock.fulfilled, (state, action) => {
        if (action.payload?.transaction) {
          const normalized = normalizeMovement(action.payload.transaction);
          if (!state.movements.some(m => m.id === normalized.id)) {
            state.movements.unshift(normalized);
          }
        }
      });
  },
});

export const {
  addMovement,
  setInventoryFilter,
  setInventorySearch,
  resetInventory,
  clearMovements,
} = inventorySlice.actions;

export default inventorySlice.reducer;
