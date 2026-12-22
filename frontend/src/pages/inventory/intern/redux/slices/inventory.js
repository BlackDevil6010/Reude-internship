import { createSlice } from '@reduxjs/toolkit';
import { loadStoredData } from '../../data/sampleData.js';

const initialState = {
  movements: loadStoredData().inventory || [],
  filterType: 'All', // 'All' | 'IN' | 'OUT' | 'ADJUSTMENT'
  searchQuery: ''
};

const persist = (movements) => {
  try {
    localStorage.setItem('reude_erp_inventory', JSON.stringify(movements));
  } catch (e) {
    console.error(e);
  }
};

export const inventorySlice = createSlice({
  name: 'inventory',
  initialState,
  reducers: {
    addMovement: (state, action) => {
      state.movements.unshift(action.payload);
      persist(state.movements);
    },
    deleteMovement: (state, action) => {
      state.movements = state.movements.filter(m => m.id !== action.payload);
      persist(state.movements);
    },
    setInventoryFilter: (state, action) => {
      state.filterType = action.payload;
    },
    setInventorySearch: (state, action) => {
      state.searchQuery = action.payload;
    },
    resetInventory: (state) => {
      state.movements = [];
      persist([]);
    },
    clearMovements: (state) => {
      state.movements = [];
      persist([]);
    }
  }
});

export const {
  addMovement,
  deleteMovement,
  setInventoryFilter,
  setInventorySearch,
  resetInventory,
  clearMovements
} = inventorySlice.actions;

export default inventorySlice.reducer;
