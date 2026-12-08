'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Check, ChevronLeft, ChevronRight, Heart, Ruler, ShoppingBag, ZoomIn } from 'lucide-react';
import { formatPKR } from '@trak/shared';
import { trackViewItem } from '@/lib/analytics';
import { apiFetch } from '@/lib/api';
import type { ProductDTO, ReviewDTO } from '@/lib/types';
import { useStore } from '@/components/StoreProvider';
import { DropCountdown } from '@/components/DropCountdown';
import { RevealBlock } from '@/components/MotionPrimitives';
import { ProductCard } from '@/components/ProductCard';
import { Button } from '@/components/ui/Button';
import { ColorSwatch } from '@/components/ui/ColorSwatch';
import { Price } from '@/components/ui/Price';
import { Rating } from '@/components/ui/Rating';
import { SizeSelector } from '@/components/ui/SizeSelector';

const ProductImageZoom = dynamic(
  () => import('@/components/ProductImageZoom').then((mod) => mod.ProductImageZoom),
  { ssr: false }
);

const SizeGuideDialog = dynamic(
  () => import('@/components/SizeGuideDialog').then((mod) => mod.SizeGuideDialog),
  { ssr: false }
);

export function ProductDetailClient({
  product,
  initialReviews,
  related,
}: {
  product: ProductDTO;
  initialReviews: ReviewDTO[];
  related: ProductDTO[];
}) {
  const router = useRouter();
  const {
    addToCart,
    setCartOpen,
    wishlistIds,
    toggleWishlist,
    recordRecentlyViewed,
    recentlyViewedSlugs,
    accessToken,
    user,
    notify,
  } = useStore();

  const [liveProduct, setLiveProduct] = useState(product);
  const [liveSynced, setLiveSynced] = useState(false);
  const variants = useMemo(() => liveProduct.variants || [], [liveProduct.variants]);
  const userChangedSizeRef = useRef(false);

  const colors = useMemo(() => {
    const map = new Map<string, { name: string; hex: string }>();
    for (const v of variants) {
      if (!map.has(v.colorName)) map.set(v.colorName, { name: v.colorName, hex: v.colorHex });
    }
    return Array.from(map.values());
  }, [variants]);

  const [selectedColor, setSelectedColor] = useState(colors[0]?.name || '');
  const colorVariants = useMemo(
    () => variants.filter((v) => v.colorName === selectedColor),
    [variants, selectedColor]
  );

  const [selectedSize, setSelectedSize] = useState<number | null>(() => {
    const inStock = colorVariants.find((v) => v.stock > 0);
    return inStock?.sizeEu ?? colorVariants[0]?.sizeEu ?? null;
  });

  useEffect(() => {
    setLiveProduct(product);
    setLiveSynced(false);
    userChangedSizeRef.current = false;
    let active = true;
    apiFetch<{ product: ProductDTO }>(`/products/${encodeURIComponent(product.slug)}`, {
      cache: 'no-store',
    })
      .then((res) => {
        if (!active || !res.product) return;
        const fresh = res.product;
        const sameVariants =
          JSON.stringify(fresh.variants || []) === JSON.stringify(product.variants || []);
        const changed =
          fresh.title !== product.title ||
          fresh.pricePaisa !== product.pricePaisa ||
          fresh.subtitle !== product.subtitle ||
          !sameVariants;
        if (changed) {
          setLiveProduct(fresh);
        }
        setLiveSynced(true);
        const freshVariants = fresh.variants || [];
        if (!userChangedSizeRef.current) {
          const sameColor = freshVariants.filter((v) => v.colorName === selectedColor);
          const currentMatch = sameColor.find((v) => v.sizeEu === selectedSize);
          if (!currentMatch || currentMatch.stock <= 0) {
            const liveInStock = sameColor.find((v) => v.stock > 0);
            if (liveInStock) setSelectedSize(liveInStock.sizeEu);
          }
        }
      })
      .catch(() => {
        if (active) setLiveSynced(true);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.slug]);

  useEffect(() => {
    const match = colorVariants.find((v) => v.sizeEu === selectedSize);
    if (!match) {
      const fallback = colorVariants.find((v) => v.stock > 0) || colorVariants[0];
      setSelectedSize(fallback?.sizeEu ?? null);
    }
  }, [selectedColor, colorVariants, selectedSize]);

  const activeVariant = useMemo(
    () => colorVariants.find((v) => v.sizeEu === selectedSize) || null,
    [colorVariants, selectedSize]
  );

  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [zoomModalOpen, setZoomModalOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Restock notification form when viewing OOS variant
  const [restockEmail, setRestockEmail] = useState(user?.email || '');
  const [restockBusy, setRestockBusy] = useState(false);

  // Reviews state
  const [reviews, setReviews] = useState<ReviewDTO[]>(initialReviews);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [recentProducts, setRecentProducts] = useState<ProductDTO[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      recordRecentlyViewed(liveProduct.slug);
      trackViewItem({
        id: liveProduct.id,
        title: liveProduct.title,
        category: liveProduct.category,
        pricePaisa: liveProduct.pricePaisa,
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [
    liveProduct.id,
    liveProduct.slug,
    liveProduct.title,
    liveProduct.category,
    liveProduct.pricePaisa,
    recordRecentlyViewed,
  ]);

  useEffect(() => {
    const others = recentlyViewedSlugs.filter((s) => s !== liveProduct.slug).slice(0, 3);
    if (others.length === 0) return;
    apiFetch<{ items: ProductDTO[] }>('/products?limit=24')
      .then((res) => {
        setRecentProducts(res.items.filter((p) => others.includes(p.slug)));
      })
      .catch(() => {});
  }, [recentlyViewedSlugs, liveProduct.slug]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current == null || liveProduct.images.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = touchStartX.current - endX;
    if (Math.abs(delta) > 40) {
      if (delta > 0) {
        setActiveImgIdx((i) => (i + 1) % liveProduct.images.length);
      } else {
        setActiveImgIdx((i) => (i - 1 + liveProduct.images.length) % liveProduct.images.length);
      }
    }
    touchStartX.current = null;
  };

  const handleAdd = async (goCheckout = false) => {
    if (!activeVariant || activeVariant.stock <= 0 || adding) return;
    setAdding(true);
    try {
      await addToCart(
        {
          productId: liveProduct.id,
          slug: liveProduct.slug,
          title: liveProduct.title,
          image: liveProduct.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg',
          variantSku: activeVariant.sku,
          colorName: activeVariant.colorName,
          sizeEu: activeVariant.sizeEu,
          unitPricePaisa: liveProduct.pricePaisa,
          quantity: 1,
          availableStock: activeVariant.stock,
        },
        { openDrawer: !goCheckout }
      );
      if (goCheckout) {
        setCartOpen(false);
        router.push('/checkout');
      }
    } finally {
      setTimeout(() => setAdding(false), 300);
    }
  };

  const handleRestockNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockEmail.trim()) return;
    setRestockBusy(true);
    try {
      await apiFetch('/drops/notify', {
        method: 'POST',
        body: JSON.stringify({
          email: restockEmail.trim(),
          productSlug: product.slug,
        }),
      });
      notify(`Registered restock alert for EU ${selectedSize ?? ''}`, 'success');
      setRestockEmail('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save alert', 'error');
    } finally {
      setRestockBusy(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) {
      notify('Please sign in under Account to post a review', 'info');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await apiFetch<{ review: ReviewDTO }>(
        `/products/${product.slug}/reviews`,
        {
          method: 'POST',
          token: accessToken,
          body: JSON.stringify({ rating: revRating, title: revTitle, comment: revComment }),
        }
      );
      setReviews((prev) => [res.review, ...prev]);
      setRevTitle('');
      setRevComment('');
      notify('Review published', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to post review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const isWishlisted = wishlistIds.includes(liveProduct.id);
  const currentImg = liveProduct.images[activeImgIdx] || liveProduct.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg';

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-10 pb-28 md:pb-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#575A63] mb-6 flex items-center gap-2">
        <Link href="/" className="hover:text-[#0E0F12]">Home</Link>
        <span aria-hidden="true">/</span>
        <Link href="/shop" className="hover:text-[#0E0F12]">Exhibition</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#0E0F12] truncate">{product.title}</span>
      </nav>

      {/* Main Split: Sticky Gallery Left + Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 lg:sticky lg:top-28 space-y-4">
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative aspect-[4/3] bg-[#ECEAE4] border border-black/10 overflow-hidden group touch-pan-y"
          >
            <Image
              src={currentImg}
              alt={`${product.title} view ${activeImgIdx + 1}`}
              fill
              priority
              onClick={() => setZoomModalOpen(true)}
              className="object-cover cursor-zoom-in transition-transform duration-300 group-hover:scale-[1.02]"
              sizes="(max-width: 1024px) 100vw, 58vw"
            />
            {product.images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() =>
                    setActiveImgIdx((i) => (i - 1 + product.images.length) % product.images.length)
                  }
                  className="md:hidden absolute left-2 top-1/2 -translate-y-1/2 min-w-10 min-h-10 bg-white/90 border border-black/15 inline-flex items-center justify-center"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => setActiveImgIdx((i) => (i + 1) % product.images.length)}
                  className="md:hidden absolute right-2 top-1/2 -translate-y-1/2 min-w-10 min-h-10 bg-white/90 border border-black/15 inline-flex items-center justify-center"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setZoomModalOpen(true)}
              aria-label="Inspect high-resolution zoom"
              className="absolute bottom-4 right-4 min-h-10 px-3 bg-white/95 border border-black/15 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              <span>Zoom</span>
            </button>
          </div>

          <div className="grid grid-cols-4 gap-3">
            {product.images.map((img, i) => (
              <button
                key={img}
                type="button"
                onClick={() => setActiveImgIdx(i)}
                aria-label={`Select angle ${i + 1}`}
                aria-pressed={activeImgIdx === i}
                className={`relative aspect-[4/3] bg-[#ECEAE4] border overflow-hidden ${
                  activeImgIdx === i ? 'border-[#0E0F12] ring-1 ring-[#0E0F12]' : 'border-black/10'
                }`}
              >
                <Image src={img} alt={`${product.title} angle ${i + 1}`} fill className="object-cover" sizes="160px" />
              </button>
            ))}
          </div>
        </div>

        {/* Contiguous Purchase Module */}
        <div
          data-live-synced={liveSynced ? 'true' : 'false'}
          className="lg:col-span-5 bg-white border border-black/10 p-6 md:p-8 space-y-6"
        >
          <div className="space-y-2 border-b border-black/10 pb-5">
            <p className="text-xs font-medium text-[#575A63]">{product.story.kicker}</p>
            <h1 className="font-display text-2xl md:text-3xl font-bold text-[#0E0F12]">
              {product.title}
            </h1>
            <p className="text-sm text-[#575A63]">{product.subtitle}</p>
            <div className="pt-2 flex items-center justify-between">
              <Price
                paisa={product.pricePaisa}
                compareAtPaisa={product.compareAtPricePaisa}
                size="lg"
              />
              <Rating value={product.ratingAverage} count={reviews.length} />
            </div>
          </div>

          {product.dropEndsAt && (
            <div className="p-4 bg-[#0E0F12] text-[#F7F6F2] space-y-2">
              <p className="text-xs font-medium text-[#C8F000]">Limited Drop Window</p>
              <DropCountdown dropEndsAt={product.dropEndsAt} productSlug={product.slug} />
            </div>
          )}

          {/* Color Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0E0F12]">Colorway</span>
              <span className="text-[#575A63]">{selectedColor}</span>
            </div>
            <ColorSwatch
              colors={colors}
              selectedColor={selectedColor}
              onSelect={setSelectedColor}
            />
          </div>

          {/* Size Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0E0F12]">Select Size (EU)</span>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="min-h-8 inline-flex items-center gap-1 font-medium text-[#0E0F12] hover:underline"
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>EU / UK / US Size Guide</span>
              </button>
            </div>

            <SizeSelector
              options={colorVariants}
              selectedSize={selectedSize}
              onSelect={(size) => {
                userChangedSizeRef.current = true;
                setSelectedSize(size);
              }}
              allowSelectOutOfStock={true}
            />

            {activeVariant && (
              <p className="text-xs tabular-nums">
                {activeVariant.stock === 0 ? (
                  <span className="text-[#B53816] font-medium">
                    Out of stock in EU {activeVariant.sizeEu}
                  </span>
                ) : activeVariant.stock <= activeVariant.lowStockThreshold ? (
                  <span className="text-[#B53816] font-medium">
                    Low stock · Only {activeVariant.stock}{' '}
                    {activeVariant.stock === 1 ? 'pair' : 'pairs'} left in EU {activeVariant.sizeEu}
                  </span>
                ) : (
                  <span className="text-[#575A63]">
                    In stock ({activeVariant.stock} ready) · SKU {activeVariant.sku}
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Out-of-stock Notify Me Form */}
          {activeVariant && activeVariant.stock === 0 && (
            <form
              onSubmit={handleRestockNotify}
              className="p-4 bg-[#ECEAE4] border border-black/15 space-y-2.5"
            >
              <p className="text-xs font-semibold text-[#0E0F12] inline-flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5" />
                <span>Notify me when EU {activeVariant.sizeEu} restocks</span>
              </p>
              <div className="flex gap-2">
                <label htmlFor="restock-email" className="sr-only">
                  Email for restock alert
                </label>
                <input
                  id="restock-email"
                  type="email"
                  required
                  value={restockEmail}
                  onChange={(e) => setRestockEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="flex-1 min-h-10 px-3 bg-white border border-black/15 text-xs outline-none focus:border-[#0E0F12]"
                />
                <Button type="submit" size="sm" variant="primary" loading={restockBusy}>
                  Notify
                </Button>
              </div>
            </form>
          )}

          {/* Primary Actions */}
          <div className="space-y-2.5 pt-2">
            <div className="flex gap-2.5">
              <Button
                variant="primary"
                size="lg"
                disabled={!activeVariant || activeVariant.stock <= 0}
                loading={adding}
                onClick={() => void handleAdd(false)}
                className="flex-1"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {!activeVariant || activeVariant.stock <= 0
                    ? 'Out of Stock'
                    : 'Add to Bag'}
                </span>
              </Button>
              <button
                type="button"
                onClick={() => void toggleWishlist(liveProduct.id)}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                aria-pressed={isWishlisted}
                className={`min-w-12 min-h-12 border inline-flex items-center justify-center transition ${
                  isWishlisted
                    ? 'border-[#0E0F12] bg-[#0E0F12] text-[#C8F000]'
                    : 'border-black/20 text-[#0E0F12] hover:border-[#0E0F12]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
              </button>
            </div>
            <Button
              variant="secondary"
              size="md"
              fullWidth
              disabled={!activeVariant || activeVariant.stock <= 0 || adding}
              onClick={() => void handleAdd(true)}
            >
              Express Guest Checkout (3 Steps)
            </Button>
          </div>
        </div>
      </div>

      {/* Exhibition Storytelling Section */}
      <RevealBlock className="mt-20 pt-16 border-t border-black/10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-medium text-[#575A63]">01. Exhibition Story</p>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-[#0E0F12]">
            Origin & Design Intent
          </h2>
          <p className="text-sm text-[#575A63] leading-relaxed">{product.story.origin}</p>
          <p className="text-sm text-[#575A63] leading-relaxed">{product.story.inspiration}</p>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-black/10 p-6 space-y-3">
            <h3 className="font-display text-base font-semibold text-[#0E0F12]">
              Materials & Anatomy
            </h3>
            <ul className="space-y-2 text-sm text-[#575A63]">
              {product.story.materials.map((m) => (
                <li key={m} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#0E0F12] shrink-0 mt-0.5" />
                  <span>{m}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-black/10 p-6 space-y-3">
            <h3 className="font-display text-base font-semibold text-[#0E0F12]">
              Construction & Details
            </h3>
            <p className="text-sm text-[#575A63] leading-relaxed">{product.story.construction}</p>
            <ul className="space-y-1.5 pt-2 border-t border-black/10 text-xs text-[#575A63]">
              {product.story.designDetails.map((d) => (
                <li key={d}>· {d}</li>
              ))}
            </ul>
          </div>
        </div>
      </RevealBlock>

      {/* Reviews Section */}
      <section className="mt-20 pt-16 border-t border-black/10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-medium text-[#575A63]">02. Field Reviews</p>
          <h2 className="font-display text-2xl font-bold text-[#0E0F12]">
            Wearer Notes ({reviews.length})
          </h2>
          <form onSubmit={handleReviewSubmit} className="bg-white border border-black/10 p-5 space-y-3">
            <p className="text-xs font-semibold text-[#0E0F12]">
              {user ? `Reviewing as ${user.name}` : 'Sign in under Account to submit a review'}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="rev-rating" className="text-xs text-[#575A63]">Rating</label>
              <select
                id="rev-rating"
                value={revRating}
                onChange={(e) => setRevRating(Number(e.target.value))}
                className="min-h-9 px-2 border border-black/15 text-xs bg-white"
              >
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>{r} / 5</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder="Headline (e.g. Locked heel fit)"
              className="w-full min-h-10 px-3 border border-black/15 text-sm outline-none focus:border-[#0E0F12]"
            />
            <textarea
              required
              rows={3}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder="Share fit, cushioning, and pavement performance notes..."
              className="w-full p-3 border border-black/15 text-sm outline-none focus:border-[#0E0F12]"
            />
            <Button type="submit" variant="primary" size="sm" loading={submittingReview}>
              Submit Review
            </Button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.map((rev) => (
            <div key={rev.id} className="bg-white border border-black/10 p-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0E0F12]">{rev.authorName}</span>
                <span className="text-[#575A63] tabular-nums">
                  {rev.rating}/5 {rev.verifiedPurchase ? '· Verified Buyer' : ''}
                </span>
              </div>
              <p className="font-display text-sm font-semibold text-[#0E0F12]">{rev.title}</p>
              <p className="text-sm text-[#575A63]">{rev.comment}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Related & Recently Viewed */}
      {related.length > 0 && (
        <section className="mt-20 pt-16 border-t border-black/10 space-y-6">
          <h2 className="font-display text-2xl font-bold text-[#0E0F12]">Related Silhouettes</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {recentProducts.length > 0 && (
        <section className="mt-16 pt-12 border-t border-black/10 space-y-6">
          <h2 className="font-display text-xl font-semibold text-[#0E0F12]">Recently Viewed</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recentProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Add-to-Cart Bar (<= 15% mobile viewport height) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-black/15 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0E0F12] truncate">{product.title}</p>
          <p className="text-xs font-mono tabular-nums text-[#575A63]">
            {formatPKR(product.pricePaisa)} · EU {selectedSize ?? '-'}
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          disabled={!activeVariant || activeVariant.stock <= 0 || adding}
          onClick={() => void handleAdd(false)}
          className="shrink-0"
        >
          {!activeVariant || activeVariant.stock <= 0 ? 'Sold Out' : 'Add to Bag'}
        </Button>
      </div>

      {/* Dynamically Imported Desktop/Modal High-Res Image Zoom */}
      {zoomModalOpen && (
        <ProductImageZoom
          open={zoomModalOpen}
          onClose={() => setZoomModalOpen(false)}
          images={product.images}
          activeIndex={activeImgIdx}
          onChangeIndex={setActiveImgIdx}
          title={product.title}
        />
      )}

      {/* Lazily Imported Size Guide Dialog */}
      {sizeGuideOpen && (
        <SizeGuideDialog open={sizeGuideOpen} onClose={() => setSizeGuideOpen(false)} />
      )}
    </div>
  );
}
