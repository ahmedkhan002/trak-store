import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DropCountdown } from '@/components/DropCountdown';
import { ShopCatalogClient, type CatalogFilters } from '@/components/ShopCatalogClient';
import { fetchCollectionsServer, fetchProductsServer } from '@/lib/serverApi';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const collections = await fetchCollectionsServer();
  const col = collections.find((c) => c.slug === slug);
  if (!col) return { title: 'Collection' };
  return {
    title: col.title,
    description: col.subtitle,
    alternates: { canonical: `/collections/${col.slug}` },
  };
}

export default async function CollectionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const get = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] || '' : v || '';
  };
  const q = get('q');
  const category = get('category');
  const size = get('size');
  const color = get('color');
  const sort = get('sort') || 'featured';
  const inStockOnly = get('inStockOnly') === 'true';
  const page = Math.max(1, Number(get('page') || '1') || 1);

  const apiParams = new URLSearchParams();
  apiParams.set('collection', slug);
  if (q) apiParams.set('q', q);
  if (category) apiParams.set('category', category);
  if (size) apiParams.set('size', size);
  if (color) apiParams.set('color', color);
  if (sort) apiParams.set('sort', sort);
  if (inStockOnly) apiParams.set('inStockOnly', 'true');
  apiParams.set('limit', String(page * 12));
  apiParams.set('page', '1');

  const initialFilters: CatalogFilters = {
    q,
    category,
    collection: slug,
    size,
    color,
    sort,
    inStockOnly,
    page,
  };

  const initialSignature = JSON.stringify(initialFilters);

  const [collections, productsRes] = await Promise.all([
    fetchCollectionsServer(),
    fetchProductsServer(apiParams.toString()),
  ]);

  const col = collections.find((c) => c.slug === slug);
  if (!col) notFound();

  return (
    <div>
      {col.isDrop && col.dropEndsAt && (
        <section className="bg-[#0E0F12] text-[#F7F6F2] border-b border-white/10">
          <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#C8F000] tracking-wider uppercase">
                Limited Batch Drop · {col.title}
              </p>
              <p className="text-sm text-white/80">{col.subtitle}</p>
            </div>
            <DropCountdown
              dropEndsAt={col.dropEndsAt}
              productSlug={productsRes.items[0]?.slug || 'trak-karachi-apex-high'}
            />
          </div>
        </section>
      )}
      <ShopCatalogClient
        initialItems={productsRes.items}
        initialTotal={productsRes.pagination.total}
        title={col.title}
        subtitle={col.story}
        lockedCollection={col.slug}
        initialSignature={initialSignature}
        initialFilters={initialFilters}
        apiUnavailable={Boolean(productsRes.apiUnavailable)}
      />
    </div>
  );
}
