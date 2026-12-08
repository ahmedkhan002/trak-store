'use client';

import React from 'react';

export interface SizeOption {
  sku: string;
  sizeEu: number;
  stock: number;
  lowStockThreshold?: number;
}

export function SizeSelector({
  options,
  selectedSize,
  onSelect,
  allowSelectOutOfStock = false,
}: {
  options: SizeOption[];
  selectedSize: number | null;
  onSelect: (sizeEu: number) => void;
  allowSelectOutOfStock?: boolean;
}) {
  if (options.length === 0) {
    return (
      <p className="text-xs text-[#575A63] py-2">No sizes available for this colorway.</p>
    );
  }

  return (
    <div role="group" aria-label="EU shoe size" className="grid grid-cols-4 gap-2">
      {options.map((v) => {
        const isOos = v.stock <= 0;
        const disabled = isOos && !allowSelectOutOfStock;
        const selected = v.sizeEu === selectedSize;
        return (
          <button
            key={v.sku}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            aria-label={`EU ${v.sizeEu}${isOos ? ' (out of stock)' : ''}`}
            onClick={() => onSelect(v.sizeEu)}
            className={`min-h-11 font-mono text-xs font-medium border transition-colors tabular-nums ${
              isOos
                ? selected
                  ? 'border-[#B53816] bg-[#ECEAE4] text-[#B53816] line-through'
                  : 'border-dashed border-black/25 bg-[#ECEAE4] text-[#575A63] line-through hover:border-[#0E0F12]'
                : selected
                  ? 'bg-[#0E0F12] text-white border-[#0E0F12]'
                  : 'bg-white text-[#0E0F12] border-black/15 hover:border-[#0E0F12]'
            } ${disabled ? 'cursor-not-allowed' : ''}`}
          >
            EU {v.sizeEu}
          </button>
        );
      })}
    </div>
  );
}
