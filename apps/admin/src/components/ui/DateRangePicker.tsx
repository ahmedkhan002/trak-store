'use client';

import React from 'react';

export interface DateRangeValue {
  from: string;
  to: string;
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);
}

export function DateRangePicker({
  value,
  onChange,
  showPresets = true,
}: {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  showPresets?: boolean;
}) {
  const today = isoDaysAgo(0);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showPresets && (
        <div className="inline-flex border border-[#E2DFD7] bg-white">
          {[
            { label: '7D', days: 6 },
            { label: '30D', days: 29 },
            { label: '90D', days: 89 },
          ].map((preset) => {
            const targetFrom = isoDaysAgo(preset.days);
            const active = value.from === targetFrom && value.to === today;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChange({ from: targetFrom, to: today })}
                className={`min-h-9 px-2.5 text-[11px] font-mono font-semibold transition-colors ${
                  active
                    ? 'bg-[#0E0F12] text-white'
                    : 'text-[#575A63] hover:text-[#0E0F12] hover:bg-[#F7F6F2]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <label htmlFor="date-from" className="sr-only">
          From date
        </label>
        <input
          id="date-from"
          type="date"
          value={value.from}
          onChange={(e) => onChange({ ...value, from: e.target.value })}
          className="min-h-9 px-2 text-xs font-mono bg-white border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
        />
        <span className="text-xs text-[#575A63]">to</span>
        <label htmlFor="date-to" className="sr-only">
          To date
        </label>
        <input
          id="date-to"
          type="date"
          value={value.to}
          onChange={(e) => onChange({ ...value, to: e.target.value })}
          className="min-h-9 px-2 text-xs font-mono bg-white border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
        />
      </div>
    </div>
  );
}
