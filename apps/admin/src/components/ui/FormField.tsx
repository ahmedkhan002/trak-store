'use client';

import React from 'react';

export interface FormFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  error,
  hint,
  required,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-[#0E0F12] tracking-tight"
      >
        {label}
        {required && (
          <span className="text-[#B53816] ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-[11px] text-[#575A63]">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[11px] font-medium text-[#B53816]">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputBaseClass =
  'w-full min-h-11 sm:min-h-10 px-3 py-2 text-sm sm:text-xs bg-white text-[#0E0F12] border border-[#E2DFD7] placeholder:text-[#575A63]/70 focus:outline-none focus:border-[#0E0F12] disabled:bg-[#ECEAE4] disabled:text-[#575A63] disabled:cursor-not-allowed';
