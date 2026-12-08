'use client';

import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  successText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, helperText, error, successText, id, className = '', ...rest },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const msgId = `${inputId}-msg`;

  const stateBorder = error
    ? 'border-[#B53816] focus:border-[#B53816]'
    : successText
      ? 'border-[#15803D] focus:border-[#15803D]'
      : 'border-black/15 focus:border-[#0E0F12]';

  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-[#575A63]">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || helperText || successText ? msgId : undefined}
        className={`w-full min-h-11 px-3 bg-white border text-sm text-[#0E0F12] placeholder:text-[#575A63]/70 outline-none transition-colors disabled:bg-[#ECEAE4] disabled:text-[#575A63] disabled:cursor-not-allowed ${stateBorder} ${className}`}
        {...rest}
      />
      {error ? (
        <p id={msgId} role="alert" className="text-xs text-[#B53816] font-medium">
          {error}
        </p>
      ) : successText ? (
        <p id={msgId} className="text-xs text-[#15803D] font-medium">
          {successText}
        </p>
      ) : helperText ? (
        <p id={msgId} className="text-xs text-[#575A63]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
