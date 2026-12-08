import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { DropCountdown } from '@/components/DropCountdown';
import { RevealBlock } from '@/components/MotionPrimitives';
import { ProductCard } from '@/components/ProductCard';
import { fetchCmsServer, fetchCollectionsServer, fetchProductsServer } from '@/lib/serverApi';

export const revalidate = 30;

export default async function HomePage() {
  const [cms, catalog, collections] = await Promise.all([
    fetchCmsServer(),
    fetchProductsServer('limit=6&sort=featured'),
    fetchCollectionsServer(),
  ]);

  const featuredProducts = catalog.items.slice(0, 6);
  const activeDrop = collections.find((c) => c.isDrop && c.dropEndsAt);
  const journalHighlights = cms.journalArticles.slice(0, 3);

  return (
    <div>
      {/* Section 1: Full-Viewport Editorial Hero */}
      <section className="relative bg-[#0E0F12] text-[#F7F6F2] overflow-hidden">
        <div className="relative min-h-[78vh] max-w-[1440px] mx-auto px-4 md:px-8 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 z-10 space-y-6">
            <p className="text-xs font-medium tracking-[0.14em] text-[#C8F000]">
              {cms.heroEyebrow}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.05] tracking-tight text-white">
              {cms.heroHeadline}
            </h1>
            <p className="text-base text-white/75 max-w-xl leading-relaxed">
              {cms.heroSubheadline}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <Link
                href={cms.heroCtaHref || '/shop'}
                className="min-h-12 px-7 py-3 bg-[#C8F000] text-[#0E0F12] text-sm font-semibold inline-flex items-center gap-2 hover:brightness-95 transition"
              >
                <span>{cms.heroCtaLabel || 'Explore Exhibition'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/collections"
                className="min-h-12 px-6 py-3 border border-white/25 text-white text-sm font-medium inline-flex items-center hover:bg-white/10 transition"
              >
                View Collections
              </Link>
            </div>
            <p className="text-xs text-white/50 pt-2">
              Demo project, no real orders or payments · Free courier over PKR 15,000
            </p>
          </div>

          <div className="lg:col-span-6 relative aspect-[16/10] lg:aspect-[16/11] w-full overflow-hidden border border-white/10">
            <Image
              src="/images/editorial/hero-kinetic-asphalt.jpg"
              alt="TRAK Kinetic Asphalt sculpted running silhouette on dark basalt stone"
              fill
              priority
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E0F12]/50 via-transparent to-transparent pointer-events-none" />
          </div>
        </div>
      </section>

      {/* Section 2: Featured Exhibition Grid */}
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-black/10">
          <div>
            <p className="text-xs font-medium text-[#575A63] tracking-wider">
              Current Exhibition
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#0E0F12] mt-1">
              Curated Footwear Silhouettes
            </h2>
          </div>
          <Link
            href="/shop"
            className="text-sm font-semibold text-[#0E0F12] inline-flex items-center gap-1.5 hover:underline whitespace-nowrap"
          >
            <span>Enter Full Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {featuredProducts.length === 0 ? (
          <div className="py-16 text-center bg-white border border-black/10 mt-8">
            <p className="text-sm text-[#575A63]">
              Exhibition catalog is warming up. Refresh or visit the catalog page.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8 mt-8">
            {featuredProducts.map((product, idx) => (
              <RevealBlock key={product.id} delay={idx * 0.05}>
                <ProductCard product={product} />
              </RevealBlock>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Craftsmanship & Limited Drop Split */}
      <section className="bg-[#ECEAE4] border-y border-black/10 py-20">
        <div className="max-w-[1440px] mx-auto px-4 md:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 bg-white border border-black/10 grid grid-cols-1 md:grid-cols-2 overflow-hidden">
            <div className="relative aspect-[4/3] md:aspect-auto md:h-full min-h-[260px]">
              <Image
                src="/images/editorial/editorial-craft-atelier.jpg"
                alt="TRAK pattern atelier workbench with leather swatches and EVA midsole molds"
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 35vw"
              />
            </div>
            <div className="p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#575A63]">01. Material Study</p>
                <h2 className="font-display text-2xl font-semibold text-[#0E0F12]">
                  Built from the last up, never from logos.
                </h2>
                <p className="text-sm text-[#575A63] leading-relaxed">
                  Every pair begins with an anatomical forefoot mold, 360-degree cupsole stitching, and full material disclosure on each product page.
                </p>
              </div>
              <Link
                href="/about"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E0F12] hover:underline"
              >
                <span>Read the Atelier Story</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#0E0F12] text-[#F7F6F2] p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <p className="text-xs font-medium text-[#C8F000]">
                02. Limited Drop · Monolith Series
              </p>
              <h2 className="font-display text-2xl font-semibold">
                {activeDrop?.title || 'Monolith Drops'}
              </h2>
              <p className="text-sm text-white/75 leading-relaxed">
                {activeDrop?.subtitle ||
                  'Numbered studio batches with live per-size inventory locking.'}
              </p>
              {activeDrop?.dropEndsAt && (
                <div className="pt-2">
                  <DropCountdown
                    dropEndsAt={activeDrop.dropEndsAt}
                    productSlug="trak-karachi-apex-high"
                  />
                </div>
              )}
            </div>
            <Link
              href="/collections/monolith-drops"
              className="min-h-11 px-5 bg-white text-[#0E0F12] text-xs font-semibold inline-flex items-center justify-center gap-2 w-fit hover:bg-[#C8F000] transition-colors"
            >
              <span>Inspect Drop Capsule</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Section 4: Courier Guarantees & Journal Field Notes */}
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 pt-20 space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-12 border-b border-black/10">
          <div className="bg-white border border-black/10 p-6 space-y-2">
            <Truck className="w-5 h-5 text-[#0E0F12]" />
            <h3 className="font-display text-base font-semibold">Pakistan-Wide Courier</h3>
            <p className="text-sm text-[#575A63]">
              City-based PKR shipping from PKR 250 in Karachi; complimentary above PKR 15,000.
            </p>
          </div>
          <div className="bg-white border border-black/10 p-6 space-y-2">
            <ShieldCheck className="w-5 h-5 text-[#0E0F12]" />
            <h3 className="font-display text-base font-semibold">14-Day Size Exchange</h3>
            <p className="text-sm text-[#575A63]">
              Transparent EU/UK/US conversion charts and straightforward exchange policy.
            </p>
          </div>
          <div className="bg-white border border-black/10 p-6 space-y-2">
            <Sparkles className="w-5 h-5 text-[#0E0F12]" />
            <h3 className="font-display text-base font-semibold">Code TRAK10 Active</h3>
            <p className="text-sm text-[#575A63]">
              Try TRAK10 (10% off), KARACHI500 (PKR 500 off), or FREESHIP at checkout.
            </p>
          </div>
        </div>

        {journalHighlights.length > 0 && (
          <div className="space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#575A63]">Field Notes</p>
                <h2 className="font-display text-2xl font-semibold text-[#0E0F12]">
                  From the TRAK Journal
                </h2>
              </div>
              <Link
                href="/journal"
                className="text-xs font-semibold text-[#0E0F12] inline-flex items-center gap-1 hover:underline"
              >
                <span>All Dispatches</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {journalHighlights.map((article) => (
                <Link
                  key={article.slug}
                  href={`/journal/${article.slug}`}
                  className="bg-white border border-black/10 hover:border-black/30 p-5 space-y-2 transition-colors"
                >
                  <p className="text-xs text-[#575A63]">
                    {article.tags[0] || 'Notes'} · {article.readMinutes} min read
                  </p>
                  <h3 className="font-display text-base font-semibold text-[#0E0F12]">
                    {article.title}
                  </h3>
                  <p className="text-xs text-[#575A63] line-clamp-2">{article.excerpt}</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
