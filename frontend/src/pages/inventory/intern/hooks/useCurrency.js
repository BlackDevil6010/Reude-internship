import { useSelector, useDispatch } from 'react-redux';
import { setCurrency } from '../redux/slices/currencySlice.js';
import { CURRENCIES, getCurrencyInfo, formatCurrency } from '../utils/currency.js';

export function useCurrency() {
  const dispatch = useDispatch();
  const currentCode = useSelector(state => state.currency?.current || 'INR');
  const currencyInfo = getCurrencyInfo(currentCode);

  /**
   * Real-time direct formatting:
   * Displays the exact numerical amount entered by the user in the active currency.
   * Eliminates artificial exchange rate multipliers so mathematics is 100% accurate.
   */
  const format = (amount, options = {}) => {
    return formatCurrency(amount, currentCode, options);
  };

  /**
   * Direct format alias
   */
  const formatDirect = (amount, options = {}) => {
    return formatCurrency(amount, currentCode, options);
  };

  const changeCurrency = (code) => {
    dispatch(setCurrency(code));
  };

  return {
    currentCode,
    currencyInfo,
    currencies: CURRENCIES,
    format,
    formatDirect,
    changeCurrency
  };
}

export default useCurrency;
