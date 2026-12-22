import React, { useRef, useMemo } from 'react';
import { Package, X, Check, Edit3 } from 'lucide-react';

/**
 * ProductEntryInput - Direct Text Entering Component (NOT a rigid select/dropdown)
 * Satisfies the requirement: "make product as not selecting like entering"
 * Allows the user to type/enter any product name directly without forced dropdown selection.
 */
export default function ProductEntryInput({
  products = [],
  value = '', // productId or identifier
  productName = '',
  onChange,   // ({ productId, productName, unitPrice, stock, isCustom }) => {}
  error = null,
  disabled = false,
  placeholder = "Enter product name (e.g. Industrial Server, Drone Battery, Patch Panel)...",
  autoFocus = false
}) {
  const inputRef = useRef(null);

  // Check if what's typed matches any existing catalogue product
  const matchedProduct = useMemo(() => {
    const trimmed = (productName || '').trim().toLowerCase();
    if (!trimmed) return null;
    return products.find(p =>
      p.name.toLowerCase() === trimmed ||
      p.id.toLowerCase() === trimmed
    );
  }, [products, productName]);

  // Handle typing directly
  const handleTextChange = (e) => {
    const entered = e.target.value;
    const trimmed = entered.trim().toLowerCase();
    const match = products.find(p =>
      p.name.toLowerCase() === trimmed ||
      p.id.toLowerCase() === trimmed
    );

    if (match) {
      if (onChange) {
        onChange({
          productId: match.id,
          productName: entered,
          unitPrice: match.price,
          stock: match.stock,
          unit: match.unit || 'units',
          category: match.category || 'General',
          isCustom: false
        });
      }
    } else {
      const generatedId = entered.trim()
        ? `PRD-${entered.trim().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'ITEM'}-${Math.floor(100 + Math.random() * 900)}`
        : '';
      if (onChange) {
        onChange({
          productId: generatedId,
          productName: entered,
          unitPrice: '',
          stock: 9999,
          unit: 'units',
          category: 'Direct Entry',
          isCustom: true
        });
      }
    }
  };

  // Clear entered text
  const handleClear = () => {
    if (onChange) {
      onChange({
        productId: '',
        productName: '',
        unitPrice: '',
        stock: 0,
        unit: 'units',
        isCustom: false
      });
    }
    inputRef.current?.focus();
  };

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          list="catalogue-products-list"
          value={productName || ''}
          onChange={handleTextChange}
          disabled={disabled}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={`w-full text-xs rounded-lg border pl-8 pr-8 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 transition-colors focus:outline-none focus:ring-1 focus:ring-[#FF6A00] ${
            error ? 'border-red-500 bg-red-50/20' : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 focus:border-[#FF6A00]'
          }`}
        />
        <Edit3 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />

        {productName && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer transition-colors"
            title="Remove entered product text"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Native HTML datalist for optional browser hints without forced dropdown popup */}
      <datalist id="catalogue-products-list">
        {products.map(p => (
          <option key={p.id} value={p.name}>
            {p.id} ({p.category})
          </option>
        ))}
      </datalist>

      {/* Clean status sub-label */}
      <div className="flex items-center justify-between mt-1 text-[11px]">
        {matchedProduct ? (
          <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            <span>Catalogue Match: <span className="font-mono font-bold">{matchedProduct.id}</span> ({matchedProduct.stock} {matchedProduct.unit || 'units'} in stock)</span>
          </div>
        ) : productName.trim() ? (
          <div className="flex items-center gap-1.5 text-blue-700 dark:text-blue-400">
            <Package className="w-3 h-3 text-blue-600 dark:text-blue-400" />
            <span>Direct Entered Product: <span className="font-semibold text-slate-800 dark:text-slate-200">"{productName.trim()}"</span></span>
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">Direct text entry — simply type product name</span>
        )}
      </div>
    </div>
  );
}
