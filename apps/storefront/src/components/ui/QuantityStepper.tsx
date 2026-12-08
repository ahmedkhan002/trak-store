'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';

export function QuantityStepper({
  value,
  min = 1,
  max = 10,
  disabled = false,
  onChange,
  itemLabel = 'item',
  compact = false,
}: {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (next: number) => void;
  itemLabel?: string;
  compact?: boolean;
}) {
  const btnDim = compact ? 'w-9 h-9' : 'w-11 h-11';
  return (
    <div className="inline-flex items-center border border-black/15 bg-white">
      <button
        type="button"
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        aria-label={`Decrease ${itemLabel} quantity`}
        className={`${btnDim} inline-flex items-center justify-center hover:bg-black/5 disabled:opacity-40 disabled:cursor-not-allowed`}
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <span
        data-testid="quantity-value"
        aria-live="polite"
        className="w-9 text-center text-xs font-mono font-medium tabular-nums text-[#0E0F12]"
      >
        {value}
      </span>
      <button
        type="button"
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label={`Increase ${itemLabel} quantity`}
        className={`${btnDim} inline-flex items-center justify-center hover:bg-black/5 disabled:opacity-40 disabled:cursor-not-allowed`}
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
