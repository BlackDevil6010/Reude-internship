import { createSlice } from '@reduxjs/toolkit';
import { DEFAULT_CURRENCY, CURRENCIES } from '../../utils/currency.js';

const getInitialCurrency = () => {
  try {
    const saved = localStorage.getItem('reude_erp_currency');
    if (saved && CURRENCIES[saved]) {
      return saved;
    }
  } catch {
    // ignore
  }
  return DEFAULT_CURRENCY; // 'INR'
};

const initialState = {
  current: getInitialCurrency(),
  conversionMode: 'fx' // 'fx' (convert using fx rate) or 'direct' (treat nominal value directly)
};

export const currencySlice = createSlice({
  name: 'currency',
  initialState,
  reducers: {
    setCurrency: (state, action) => {
      const code = action.payload;
      if (CURRENCIES[code]) {
        state.current = code;
        try {
          localStorage.setItem('reude_erp_currency', code);
        } catch {
          // ignore
        }
      }
    },
    setConversionMode: (state, action) => {
      state.conversionMode = action.payload;
    }
  }
});

export const { setCurrency, setConversionMode } = currencySlice.actions;
export default currencySlice.reducer;
