/**
 * Multi-Currency Configuration & Formatting Utilities
 * Supporting Indian Rupee (INR) and Global Currencies with authentic formatting
 */

export const CURRENCIES = {
  INR: {
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    flag: '🇮🇳',
    country: 'India',
    rate: 86.50, // 1 USD = 86.50 INR
    locale: 'en-IN',
    isIndian: true
  },
  USD: {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    flag: '🇺🇸',
    country: 'United States',
    rate: 1.00,
    locale: 'en-US',
    isIndian: false
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    flag: '🇪🇺',
    country: 'European Union',
    rate: 0.92,
    locale: 'de-DE',
    isIndian: false
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    flag: '🇬🇧',
    country: 'United Kingdom',
    rate: 0.78,
    locale: 'en-GB',
    isIndian: false
  },
  AED: {
    code: 'AED',
    name: 'UAE Dirham',
    symbol: 'د.إ',
    flag: '🇦🇪',
    country: 'United Arab Emirates',
    rate: 3.67,
    locale: 'en-AE',
    isIndian: false
  },
  SGD: {
    code: 'SGD',
    name: 'Singapore Dollar',
    symbol: 'S$',
    flag: '🇸🇬',
    country: 'Singapore',
    rate: 1.34,
    locale: 'en-SG',
    isIndian: false
  },
  JPY: {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    flag: '🇯🇵',
    country: 'Japan',
    rate: 153.00,
    locale: 'ja-JP',
    isIndian: false
  },
  AUD: {
    code: 'AUD',
    name: 'Australian Dollar',
    symbol: 'A$',
    flag: '🇦🇺',
    country: 'Australia',
    rate: 1.54,
    locale: 'en-AU',
    isIndian: false
  },
  CAD: {
    code: 'CAD',
    name: 'Canadian Dollar',
    symbol: 'C$',
    flag: '🇨🇦',
    country: 'Canada',
    rate: 1.39,
    locale: 'en-CA',
    isIndian: false
  }
};

export const DEFAULT_CURRENCY = 'INR'; // Default to Indian Rupee as requested

/**
 * Convert base amount (USD) to target currency
 */
export function convertFromBase(baseAmount, targetCurrency = DEFAULT_CURRENCY) {
  const num = Number(baseAmount) || 0;
  const curr = CURRENCIES[targetCurrency] || CURRENCIES.INR;
  return num * curr.rate;
}

/**
 * Convert target currency amount back to base USD amount
 */
export function convertToBase(amountInCurrency, sourceCurrency = DEFAULT_CURRENCY) {
  const num = Number(amountInCurrency) || 0;
  const curr = CURRENCIES[sourceCurrency] || CURRENCIES.INR;
  return num / curr.rate;
}

/**
 * Format currency with proper symbol and locale rules (e.g. Indian Lakhs/Crores numbering for INR)
 */
export function formatCurrency(amount, currencyCode = DEFAULT_CURRENCY, options = {}) {
  const num = Number(amount) || 0;
  const curr = CURRENCIES[currencyCode] || CURRENCIES.INR;
  
  const {
    showDecimals = true,
    compact = false,
    showCode = false
  } = options;

  try {
    if (compact && Math.abs(num) >= 100000 && curr.isIndian) {
      // Indian compact format: Lakhs (L) and Crores (Cr)
      if (Math.abs(num) >= 10000000) {
        return `${curr.symbol} ${(num / 10000000).toFixed(2)} Cr`;
      }
      return `${curr.symbol} ${(num / 100000).toFixed(2)} L`;
    }

    const formatter = new Intl.NumberFormat(curr.locale, {
      style: 'currency',
      currency: curr.code,
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: showDecimals ? 2 : 0
    });

    let formatted = formatter.format(num);
    
    // Ensure standard Indian rupee symbol formatting if Intl lacks symbol
    if (curr.code === 'INR' && !formatted.includes('₹')) {
      formatted = `₹ ${num.toLocaleString('en-IN', {
        minimumFractionDigits: showDecimals ? 2 : 0,
        maximumFractionDigits: showDecimals ? 2 : 0
      })}`;
    }

    if (showCode) {
      return `${formatted} ${curr.code}`;
    }
    return formatted;
  } catch {
    return `${curr.symbol} ${num.toLocaleString(undefined, {
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: showDecimals ? 2 : 0
    })}`;
  }
}

/**
 * Get currency metadata
 */
export function getCurrencyInfo(currencyCode = DEFAULT_CURRENCY) {
  return CURRENCIES[currencyCode] || CURRENCIES.INR;
}
