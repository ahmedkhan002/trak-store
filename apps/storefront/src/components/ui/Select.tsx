'use client';

import React, { useId } from 'react';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, helperText, id, className = '', children, ...rest },
  ref
) {
  const generatedId = useId();
  const selectId = id || generatedId;
  const msgId = `${selectId}-msg`;

  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={selectId} className="block text-xs font-medium text-[#575A63]">
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || helperText ? msgId : undefined}
        className={`w-full min-h-11 px-3 bg-white border text-sm text-[#0E0F12] outline-none transition-colors disabled:bg-[#ECEAE4] disabled:cursor-not-allowed ${
          error ? 'border-[#B53816]' : 'border-black/15 focus:border-[#0E0F12]'
        } ${className}`}
        {...rest}
      >
        {children}
      </select>
      {error ? (
        <p id={msgId} role="alert" className="text-xs text-[#B53816] font-medium">
          {error}
        </p>
      ) : helperText ? (
        <p id={msgId} className="text-xs text-[#575A63]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
