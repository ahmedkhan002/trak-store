'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { FREE_SHIPPING_THRESHOLD_PAISA, formatPKR } from '@trak/shared';
import { CouponInput, type ValidatedCoupon } from '@/components/CouponInput';
import { useStore } from '@/components/StoreProvider';
import { Price } from '@/components/ui/Price';
import { QuantityStepper } from '@/components/ui/QuantityStepper';

export default function CartPage() {
  const { cart, cartSubtotalPaisa, updateQuantity, removeFromCart, notify } = useStore();
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedCoupon | null>(null);
  const [discountPaisa, setDiscountPaisa] = useState(0);

  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD_PAISA - cartSubtotalPaisa);

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-12">
      <div className="border-b border-black/10 pb-6">
        <h1 className="font-display text-3xl font-bold text-[#0E0F12]">Your Exhibition Bag</h1>
        <p className="text-sm text-[#575A63] mt-1 tabular-nums">
          {remaining === 0
            ? 'Qualifies for complimentary nationwide courier delivery.'
            : `Add ${formatPKR(remaining)} more for complimentary nationwide shipping.`}
        </p>
      </div>

      {cart.length === 0 ? (
        <div className="py-20 text-center bg-white border border-black/10 mt-8">
          <p className="font-display text-xl font-semibold">Your bag is currently empty</p>
          <p className="text-sm text-[#575A63] mt-2">
            Explore our silhouettes to add a pair before checkout.
          </p>
          <Link
            href="/shop"
            className="mt-6 min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center"
          >
            Browse Footwear
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8 items-start">
          <div className="lg:col-span-8 bg-white border border-black/10 divide-y divide-black/10">
            {cart.map((item) => (
              <div key={item.variantSku} className="p-5 flex gap-5">
                <Link
                  href={`/products/${item.slug}`}
                  className="relative w-24 h-24 bg-[#ECEAE4] shrink-0 overflow-hidden"
                >
                  <Image src={item.image} alt={item.title} fill className="object-cover" sizes="96px" />
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Link
                        href={`/products/${item.slug}`}
                        className="font-display text-base font-semibold text-[#0E0F12] hover:underline"
                      >
                        {item.title}
                      </Link>
                      <p className="text-xs text-[#575A63] mt-0.5">
                        {item.colorName} · EU {item.sizeEu} · SKU {item.variantSku}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeFromCart(item.variantSku)}
                      aria-label={`Remove ${item.title}`}
                      className="min-w-10 min-h-10 inline-flex items-center justify-center text-[#575A63] hover:text-[#D94E28]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <QuantityStepper
                      value={item.quantity}
                      min={1}
                      max={Math.min(10, item.availableStock)}
                      itemLabel={item.title}
                      onChange={(next) => void updateQuantity(item.variantSku, next)}
                    />
                    <Price paisa={item.unitPricePaisa * item.quantity} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4 bg-white border border-black/10 p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold">Bag Summary</h2>

            <CouponInput
              subtotalPaisa={cartSubtotalPaisa}
              city="Karachi"
              appliedCoupon={appliedCoupon}
              onApply={(coupon, previewDiscount) => {
                setAppliedCoupon(coupon);
                setDiscountPaisa(previewDiscount);
                notify(`Coupon ${coupon.code} valid!`, 'success');
              }}
              onClear={() => {
                setAppliedCoupon(null);
                setDiscountPaisa(0);
              }}
            />

            <div className="space-y-2 text-sm border-t border-black/10 pt-4 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#575A63]">Subtotal</span>
                <span className="font-mono">{formatPKR(cartSubtotalPaisa)}</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-[#0E0F12]">
                  <span>Discount ({appliedCoupon.code})</span>
                  <span className="font-mono">- {formatPKR(discountPaisa)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-[#575A63]">
                <span>Estimated Shipping</span>
                <span>Calculated by city at checkout</span>
              </div>
            </div>

            <Link
              href={appliedCoupon ? `/checkout?coupon=${encodeURIComponent(appliedCoupon.code)}` : '/checkout'}
              className="w-full min-h-12 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center justify-center hover:bg-[#14171F]"
            >
              Proceed to Checkout
            </Link>
            <p className="text-xs text-[#575A63]">
              Demo project, no real orders or payments. Guest checkout enabled.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
