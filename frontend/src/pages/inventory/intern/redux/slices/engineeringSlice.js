import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/+$/, '');

// Async thunk to fetch all live engineering data from backend SQLite
export const fetchLiveEngineeringData = createAsyncThunk(
  'engineering/fetchLiveEngineeringData',
  async (_, { rejectWithValue }) => {
    try {
      const [invRes, bdgRes, vndRes, movRes, anaRes] = await Promise.all([
        fetch(`${API_BASE_URL}/inventory`),
        fetch(`${API_BASE_URL}/budget`),
        fetch(`${API_BASE_URL}/vendors`),
        fetch(`${API_BASE_URL}/inventory/movements`),
        fetch(`${API_BASE_URL}/analytics`)
      ]);

      const [invData, bdgData, vndData, movData, anaData] = await Promise.all([
        invRes.json(),
        bdgRes.json(),
        vndRes.json(),
        movRes.json(),
        anaRes.json()
      ]);

      return {
        inventory: invData.data || [],
        budgets: bdgData.data || [],
        vendors: vndData.data || [],
        movements: movData.data || [],
        analytics: anaData.data || null,
        timestamp: new Date().toISOString()
      };
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to fetch live data from server');
    }
  }
);

export const addInventoryItem = createAsyncThunk(
  'engineering/addInventoryItem',
  async (itemData, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/inventory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(itemData)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const updateInventoryItem = createAsyncThunk(
  'engineering/updateInventoryItem',
  async ({ id, updates }, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/inventory/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const adjustStock = createAsyncThunk(
  'engineering/adjustStock',
  async (payload, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/inventory/adjust`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const deleteInventoryItem = createAsyncThunk(
  'engineering/deleteInventoryItem',
  async (id, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/inventory/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return id;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const addBudgetItem = createAsyncThunk(
  'engineering/addBudgetItem',
  async (budgetData, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/budget`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(budgetData)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const updateBudgetItem = createAsyncThunk(
  'engineering/updateBudgetItem',
  async ({ id, updates }, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/budget/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const deleteBudgetItem = createAsyncThunk(
  'engineering/deleteBudgetItem',
  async (id, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/budget/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return id;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const addVendorItem = createAsyncThunk(
  'engineering/addVendorItem',
  async (vendorData, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/vendors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vendorData)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const updateVendorItem = createAsyncThunk(
  'engineering/updateVendorItem',
  async ({ id, updates }, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/vendors/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const deleteVendorItem = createAsyncThunk(
  'engineering/deleteVendorItem',
  async (id, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/vendors/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return id;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const uploadExcelSheet = createAsyncThunk(
  'engineering/uploadExcelSheet',
  async (payload, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/upload-excel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const resetDatabase = createAsyncThunk(
  'engineering/resetDatabase',
  async (_, { dispatch, rejectWithValue }) => {
    try {
      const res = await fetch(`${API_BASE_URL}/reset-data`, { method: 'POST' });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      dispatch(fetchLiveEngineeringData());
      return data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

const initialState = {
  inventory: [],
  budgets: [],
  vendors: [],
  movements: [],
  analytics: null,
  loading: false,
  error: null,
  lastSynced: null,
  searchQuery: '',
  selectedCategory: 'ALL',
  selectedLocation: 'ALL',
  selectedStatus: 'ALL'
};

const engineeringSlice = createSlice({
  name: 'engineering',
  initialState,
  reducers: {
    setSearchQuery: (state, action) => {
      state.searchQuery = action.payload;
    },
    setSelectedCategory: (state, action) => {
      state.selectedCategory = action.payload;
    },
    setSelectedLocation: (state, action) => {
      state.selectedLocation = action.payload;
    },
    setSelectedStatus: (state, action) => {
      state.selectedStatus = action.payload;
    },
    clearFilters: (state) => {
      state.searchQuery = '';
      state.selectedCategory = 'ALL';
      state.selectedLocation = 'ALL';
      state.selectedStatus = 'ALL';
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchLiveEngineeringData.pending, (state) => {
        if (!state.lastSynced) state.loading = true;
      })
      .addCase(fetchLiveEngineeringData.fulfilled, (state, action) => {
        state.loading = false;
        state.inventory = action.payload.inventory;
        state.budgets = action.payload.budgets;
        state.vendors = action.payload.vendors;
        state.movements = action.payload.movements;
        state.analytics = action.payload.analytics;
        state.lastSynced = action.payload.timestamp;
        state.error = null;
      })
      .addCase(fetchLiveEngineeringData.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  }
});

export const {
  setSearchQuery,
  setSelectedCategory,
  setSelectedLocation,
  setSelectedStatus,
  clearFilters
} = engineeringSlice.actions;

export default engineeringSlice.reducer;
