'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface ComboboxOption {
  value: string;
  label: string;
  meta?: string;
}

export interface ComboboxProps {
  value: string;
  onChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder = 'Select option...',
  ariaLabel = 'Choose option',
  disabled = false,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.meta || '').toLowerCase().includes(q)
    );
  }, [options, query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className="w-full min-h-11 sm:min-h-10 px-3 py-2 text-left text-xs bg-white border border-[#E2DFD7] flex items-center justify-between gap-2 focus:outline-none focus:border-[#0E0F12] disabled:bg-[#ECEAE4] disabled:cursor-not-allowed"
      >
        <span className={selected ? 'text-[#0E0F12] font-medium truncate' : 'text-[#575A63] truncate'}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-[#575A63] shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute z-40 mt-1 w-full bg-white border border-[#0E0F12] shadow-sm">
          <div className="p-2 border-b border-[#E2DFD7]">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter options..."
              aria-label="Filter options"
              autoFocus
              className="w-full min-h-9 px-2.5 text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
            />
          </div>
          <ul id={listId} role="listbox" className="max-h-56 overflow-y-auto divide-y divide-[#F7F6F2]">
            {filtered.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-[#575A63]">No matching items</li>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-[#F7F6F2] ${
                        isSelected ? 'bg-[#ECEAE4] font-semibold' : ''
                      }`}
                    >
                      <span className="truncate">
                        {opt.label}
                        {opt.meta && (
                          <span className="ml-2 font-mono text-[10px] text-[#575A63]">
                            {opt.meta}
                          </span>
                        )}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#0E0F12] shrink-0" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
