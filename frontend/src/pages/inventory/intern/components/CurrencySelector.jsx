import React, { useState, useRef, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { setCurrency } from '../redux/slices/currencySlice.js';
import { CURRENCIES, getCurrencyInfo } from '../utils/currency.js';
import { ChevronDown, Globe, Check } from 'lucide-react';

export default function CurrencySelector({ compact = false, className = '' }) {
  const dispatch = useDispatch();
  const currentCode = useSelector(state => state.currency.current);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const currentCurrency = getCurrencyInfo(currentCode);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (code) => {
    dispatch(setCurrency(code));
    setIsOpen(false);
  };

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer select-none ${
          currentCode === 'INR'
            ? 'bg-orange-50/80 dark:bg-orange-950/60 border-orange-200 dark:border-orange-800 text-orange-900 dark:text-orange-200 hover:bg-orange-100/70 shadow-xs'
            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/70 hover:border-slate-300'
        } ${compact ? 'text-[11px] py-1 px-2' : 'text-xs'}`}
        title={`Change currency (Current: ${currentCurrency.name})`}
      >
        <span className="text-sm leading-none">{currentCurrency.flag}</span>
        <span className="font-bold text-slate-900 dark:text-slate-100">{currentCurrency.symbol}</span>
        <span className="font-semibold">{currentCurrency.code}</span>
        <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 py-1.5 z-50 animate-in fade-in duration-100 text-slate-800 dark:text-slate-100">
          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#FF6A00]" />
              <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Select Currency</span>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">India &amp; Global</span>
          </div>

          <div className="max-h-72 overflow-y-auto py-1 divide-y divide-slate-50 dark:divide-slate-800">
            {/* Primary Indian Rupee Option */}
            <div className="p-1">
              <button
                type="button"
                onClick={() => handleSelect('INR')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                  currentCode === 'INR' ? 'bg-orange-50 dark:bg-orange-950/60 text-orange-950 dark:text-orange-200 font-semibold' : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-lg">🇮🇳</span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">Indian Rupee</span>
                      <span className="text-[10px] font-mono px-1 py-0.2 bg-orange-100 dark:bg-orange-950 text-orange-800 dark:text-orange-300 rounded font-semibold">₹ INR</span>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Official Currency of India</span>
                  </div>
                </div>
                {currentCode === 'INR' && <Check className="w-4 h-4 text-[#FF6A00]" />}
              </button>
            </div>

            {/* Other Countries */}
            <div className="p-1 space-y-0.5">
              <div className="px-3 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Other International Currencies
              </div>
              {Object.values(CURRENCIES).filter(c => c.code !== 'INR').map((curr) => {
                const isSelected = currentCode === curr.code;
                return (
                  <button
                    key={curr.code}
                    type="button"
                    onClick={() => handleSelect(curr.code)}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-orange-50 dark:bg-orange-950/60 text-orange-950 dark:text-orange-200 font-semibold' : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-base">{curr.flag}</span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200">{curr.name}</span>
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">({curr.symbol} {curr.code})</span>
                        </div>
                        <span className="text-[10px] text-slate-400">{curr.country}</span>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#FF6A00]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Live FX formatting</span>
            <span className="font-mono text-[9px] text-slate-400">1 USD ≈ ₹86.50</span>
          </div>
        </div>
      )}
    </div>
  );
}
