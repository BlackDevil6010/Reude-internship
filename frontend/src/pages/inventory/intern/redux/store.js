import { configureStore } from '@reduxjs/toolkit';
import productsReducer from './slices/productsSlice.js';
import invoicesReducer from './slices/invoicesSlice.js';
import historyReducer from './slices/historySlice.js';
import settingsReducer from './slices/settingsSlice.js';
import inventoryReducer from './slices/inventory.js';
import currencyReducer from './slices/currencySlice.js';
import planningReducer from './slices/planningSlice.js';

export const store = configureStore({
  reducer: {
    products: productsReducer,
    invoices: invoicesReducer,
    history: historyReducer,
    settings: settingsReducer,
    inventory: inventoryReducer,
    currency: currencyReducer,
    planning: planningReducer
  }
});

export default store;
