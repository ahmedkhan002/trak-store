'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { Eye, Heart } from 'lucide-react';
import type { ProductDTO } from '@/lib/types';
import { useStore } from '@/components/StoreProvider';
import { Price } from '@/components/ui/Price';

const QuickViewDialog = dynamic(
  () => import('@/components/QuickViewDialog').then((mod) => mod.QuickViewDialog),
  { ssr: false }
);

export const ProductCard = React.memo(function ProductCard({
  product,
  priority = false,
}: {
  product: ProductDTO;
  priority?: boolean;
}) {
  const { wishlistIds, toggleWishlist } = useStore();
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  const primaryImage = product.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg';
  const isOutOfStock = product.totalStock === 0;
  const signalText = isOutOfStock
    ? 'Sold Out'
    : product.hasLowStock
      ? 'Low Stock'
      : product.isNewArrival
        ? 'New Arrival'
        : null;
  const isWishlisted = wishlistIds.includes(product.id);

  return (
    <article className="group relative bg-white border border-black/10 hover:border-black/30 transition-all duration-200 hover:-translate-y-0.5 flex flex-col">
      <div className="relative aspect-[4/3] bg-[#ECEAE4] overflow-hidden">
        <Link href={`/products/${product.slug}`} className="block w-full h-full">
          <Image
            src={primaryImage}
            alt={product.title}
            fill
            priority={priority}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          />
        </Link>

        {/* Minimal utility actions on image corner without badge spam */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setQuickViewOpen(true)}
            aria-label={`Quick view ${product.title}`}
            className="min-w-10 min-h-10 bg-white/90 border border-black/15 text-[#0E0F12] inline-flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 transition-opacity hover:bg-white"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void toggleWishlist(product.id)}
            aria-label={
              isWishlisted
                ? `Remove ${product.title} from wishlist`
                : `Save ${product.title} to wishlist`
            }
            aria-pressed={isWishlisted}
            className={`min-w-10 min-h-10 border inline-flex items-center justify-center transition-colors ${
              isWishlisted
                ? 'bg-[#0E0F12] border-[#0E0F12] text-[#C8F000]'
                : 'bg-white/90 border-black/15 text-[#0E0F12] hover:bg-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      <Link href={`/products/${product.slug}`} className="p-5 space-y-2 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-[#575A63]">
            <span className="truncate">
              {(product.collectionSlug || product.category || 'trak').replace(/-/g, ' ')}
            </span>
            {signalText && (
              <span
                className={`shrink-0 font-medium ${
                  signalText === 'Low Stock' || signalText === 'Sold Out'
                    ? 'text-[#B53816]'
                    : 'text-[#0E0F12]'
                }`}
              >
                {signalText}
              </span>
            )}
          </div>
          <h3 className="font-display text-base font-semibold text-[#0E0F12] truncate">
            {product.title}
          </h3>
          <p className="text-xs text-[#575A63] line-clamp-1">{product.subtitle}</p>
        </div>
        <div className="pt-2">
          <Price paisa={product.pricePaisa} compareAtPaisa={product.compareAtPricePaisa} />
        </div>
      </Link>

      {quickViewOpen && (
        <QuickViewDialog
          product={product}
          open={quickViewOpen}
          onClose={() => setQuickViewOpen(false)}
        />
      )}
    </article>
  );
});
