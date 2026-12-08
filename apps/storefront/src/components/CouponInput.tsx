'use client';

import React, { useState } from 'react';
import { Check, Tag, X } from 'lucide-react';
import { formatPKR } from '@trak/shared';
import { apiFetch } from '@/lib/api';

export interface ValidatedCoupon {
  code: string;
  description?: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING';
  value: number;
  minOrderPaisa: number;
  maxDiscountPaisa?: number | null;
}

export function CouponInput({
  subtotalPaisa,
  city = 'Karachi',
  appliedCoupon,
  initialCode = '',
  onApply,
  onClear,
}: {
  subtotalPaisa: number;
  city?: string;
  appliedCoupon: ValidatedCoupon | null;
  initialCode?: string;
  onApply: (coupon: ValidatedCoupon, previewDiscountPaisa: number) => void;
  onClear: () => void;
}) {
  const [code, setCode] = useState(initialCode || appliedCoupon?.code || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [previewDiscount, setPreviewDiscount] = useState<number | null>(null);

  const handleValidate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = code.trim().toUpperCase();
    setError('');
    if (!clean) {
      setError('Enter a coupon code');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{
        coupon: ValidatedCoupon;
        preview: { discountPaisa: number };
      }>('/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: clean,
          subtotalPaisa,
          city,
        }),
      });
      setPreviewDiscount(res.preview.discountPaisa);
      onApply(res.coupon, res.preview.discountPaisa);
    } catch (err) {
      setPreviewDiscount(null);
      setError(err instanceof Error ? err.message : 'Coupon is invalid');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = () => {
    setCode('');
    setError('');
    setPreviewDiscount(null);
    onClear();
  };

  if (appliedCoupon) {
    return (
      <div className="p-3 bg-[#ECEAE4] border border-black/15 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
          <div className="min-w-0">
            <p className="font-mono font-bold text-[#0E0F12] truncate">
              {appliedCoupon.code} applied
            </p>
            {previewDiscount != null && previewDiscount > 0 && (
              <p className="text-[#575A63] tabular-nums">
                Saving {formatPKR(previewDiscount)}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleRemove}
          aria-label="Remove coupon"
          className="min-h-9 px-2.5 border border-black/15 bg-white text-[#0E0F12] hover:text-[#B53816] inline-flex items-center gap-1 font-medium shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          <span>Remove</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <label htmlFor="coupon-input-field" className="sr-only">
          Coupon code
        </label>
        <div className="relative flex-1">
          <Tag className="w-3.5 h-3.5 text-[#575A63] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="coupon-input-field"
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleValidate();
              }
            }}
            placeholder="Coupon (TRAK10 / KARACHI500)"
            aria-invalid={error ? true : undefined}
            className={`w-full min-h-11 pl-8 pr-3 bg-white border text-xs font-mono uppercase outline-none transition-colors ${
              error ? 'border-[#B53816]' : 'border-black/15 focus:border-[#0E0F12]'
            }`}
          />
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleValidate()}
          className="min-h-11 px-4 border border-[#0E0F12] bg-white text-xs font-semibold text-[#0E0F12] hover:bg-black/5 disabled:opacity-45 shrink-0"
        >
          {loading ? 'Checking...' : 'Apply'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-[#B53816] font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
