'use client';

import React from 'react';

export interface ColorOption {
  name: string;
  hex: string;
}

export function ColorSwatch({
  colors,
  selectedColor,
  onSelect,
}: {
  colors: ColorOption[];
  selectedColor: string;
  onSelect: (colorName: string) => void;
}) {
  return (
    <div role="group" aria-label="Colorway" className="flex flex-wrap gap-2.5">
      {colors.map((c) => {
        const selected = selectedColor === c.name;
        return (
          <button
            key={c.name}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(c.name)}
            className={`min-h-11 px-3.5 border text-xs font-medium inline-flex items-center gap-2 transition-colors ${
              selected
                ? 'border-[#0E0F12] bg-[#F7F6F2] text-[#0E0F12] font-semibold'
                : 'border-black/15 bg-white text-[#575A63] hover:border-black/40'
            }`}
          >
            <span
              aria-hidden="true"
              className="w-3.5 h-3.5 rounded-full border border-black/25 shrink-0"
              style={{ backgroundColor: c.hex }}
            />
            <span>{c.name}</span>
          </button>
        );
      })}
    </div>
  );
}
