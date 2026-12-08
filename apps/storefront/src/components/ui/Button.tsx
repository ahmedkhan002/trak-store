'use client';

import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-[#0E0F12] text-white border border-[#0E0F12] hover:bg-[#14171F] active:translate-y-px',
  secondary:
    'bg-white text-[#0E0F12] border border-black/20 hover:border-[#0E0F12] hover:bg-black/5 active:translate-y-px',
  accent:
    'bg-[#C8F000] text-[#0E0F12] border border-[#C8F000] hover:brightness-95 active:translate-y-px',
  ghost:
    'bg-transparent text-[#0E0F12] border border-transparent hover:bg-black/5 active:translate-y-px',
  danger:
    'bg-[#D94E28] text-white border border-[#B93C1A] hover:brightness-95 active:translate-y-px',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'min-h-10 px-3.5 text-xs',
  md: 'min-h-11 px-5 text-xs',
  lg: 'min-h-12 px-6 text-sm',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    fullWidth = false,
    disabled,
    className = '',
    type = 'button',
    children,
    ...rest
  },
  ref
) {
  const isDisabled = Boolean(disabled || loading);
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 font-semibold tracking-wide transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
        VARIANT_CLASSES[variant]
      } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"
        />
      )}
      {children}
    </button>
  );
});
