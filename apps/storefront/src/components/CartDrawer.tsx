'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { FREE_SHIPPING_THRESHOLD_PAISA, formatPKR } from '@trak/shared';
import { useStore } from '@/components/StoreProvider';
import { Drawer } from '@/components/ui/Drawer';
import { Price } from '@/components/ui/Price';
import { QuantityStepper } from '@/components/ui/QuantityStepper';

export function CartDrawer() {
  const {
    cart,
    cartSubtotalPaisa,
    isCartOpen,
    setCartOpen,
    updateQuantity,
    removeFromCart,
  } = useStore();

  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD_PAISA - cartSubtotalPaisa);
  const progressPct = Math.min(
    100,
    Math.round((cartSubtotalPaisa / FREE_SHIPPING_THRESHOLD_PAISA) * 100)
  );

  return (
    <Drawer
      open={isCartOpen}
      onClose={() => setCartOpen(false)}
      side="right"
      title="Exhibition Bag"
      ariaLabel="Shopping Bag"
      headerIcon={<ShoppingBag className="w-4 h-4 text-[#0E0F12]" />}
    >
      {/* Free shipping progress */}
      <div className="px-6 py-3 bg-[#ECEAE4] border-b border-black/10">
        <p className="text-xs text-[#0E0F12] tabular-nums">
          {remaining === 0
            ? 'Complimentary nationwide courier unlocked.'
            : `Add ${formatPKR(remaining)} more for complimentary nationwide shipping.`}
        </p>
        <div className="mt-2 h-1 w-full bg-black/10 overflow-hidden">
          <div
            className="h-full bg-[#0E0F12] transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-black/10">
        {cart.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <p className="font-display text-lg font-semibold text-[#0E0F12]">Your bag is empty</p>
            <p className="text-sm text-[#575A63] mt-1 max-w-xs">
              Explore TRAK silhouettes to reserve a pair in your preferred EU size.
            </p>
            <Link
              href="/shop"
              onClick={() => setCartOpen(false)}
              className="mt-6 min-h-11 px-6 py-3 bg-[#0E0F12] text-white text-xs font-semibold tracking-wide inline-flex items-center"
            >
              Browse Exhibition
            </Link>
          </div>
        ) : (
          cart.map((item) => (
            <div key={item.variantSku} className="py-4 flex gap-4">
              <Link
                href={`/products/${item.slug}`}
                onClick={() => setCartOpen(false)}
                className="relative w-20 h-20 bg-[#ECEAE4] shrink-0 overflow-hidden"
              >
                <Image src={item.image} alt={item.title} fill className="object-cover" sizes="80px" />
              </Link>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/products/${item.slug}`}
                    onClick={() => setCartOpen(false)}
                    className="text-sm font-semibold text-[#0E0F12] truncate hover:underline"
                  >
                    {item.title}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void removeFromCart(item.variantSku)}
                    aria-label={`Remove ${item.title}`}
                    className="min-w-8 min-h-8 inline-flex items-center justify-center text-[#575A63] hover:text-[#D94E28]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-[#575A63] mt-0.5">
                  {item.colorName} · EU {item.sizeEu}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <QuantityStepper
                    compact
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
          ))
        )}
      </div>

      {cart.length > 0 && (
        <div className="p-6 bg-white border-t border-black/10 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#575A63]">Subtotal</span>
            <Price paisa={cartSubtotalPaisa} />
          </div>
          <p className="text-xs text-[#575A63]">
            Demo project, no real orders or payments. Coupons & shipping calculate at checkout.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Link
              href="/cart"
              onClick={() => setCartOpen(false)}
              className="min-h-11 inline-flex items-center justify-center border border-black/20 text-xs font-semibold text-[#0E0F12] hover:bg-black/5"
            >
              View Bag
            </Link>
            <Link
              href="/checkout"
              onClick={() => setCartOpen(false)}
              className="min-h-11 inline-flex items-center justify-center bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#14171F]"
            >
              Checkout
            </Link>
          </div>
        </div>
      )}
    </Drawer>
  );
}
