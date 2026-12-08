'use client';

import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options: SelectOption[];
  placeholder?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ options, placeholder, className = '', ...props }, ref) => {
    return (
      <div className="relative">
        <select
          ref={ref}
          className={`w-full appearance-none min-h-11 sm:min-h-10 pl-3 pr-8 py-2 text-sm sm:text-xs bg-white text-[#0E0F12] border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12] disabled:bg-[#ECEAE4] disabled:text-[#575A63] disabled:cursor-not-allowed ${className}`}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="w-4 h-4 text-[#575A63] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
      </div>
    );
  }
);
Select.displayName = 'Select';
