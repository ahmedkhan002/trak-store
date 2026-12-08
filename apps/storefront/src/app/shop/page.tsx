import React from 'react';
import type { Metadata } from 'next';
import { ShopCatalogClient, type CatalogFilters } from '@/components/ShopCatalogClient';
import { fetchProductsServer } from '@/lib/serverApi';

export const metadata: Metadata = {
  title: 'Shop Exhibition',
  description:
    'Browse the complete TRAK footwear catalog with EU sizing, color variants, PKR pricing, and story specifications.',
  alternates: { canonical: '/shop' },
};

function buildCatalogQuery(sp: Record<string, string | string[] | undefined>) {
  const get = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] || '' : v || '';
  };
  const initialFilters: CatalogFilters = {
    q: get('q'),
    category: get('category'),
    collection: get('collection'),
    size: get('size'),
    color: get('color'),
    sort: get('sort') || 'featured',
    inStockOnly: get('inStockOnly') === 'true',
    page: Math.max(1, Number(get('page') || '1') || 1),
  };

  const apiParams = new URLSearchParams();
  if (initialFilters.q) apiParams.set('q', initialFilters.q);
  if (initialFilters.category) apiParams.set('category', initialFilters.category);
  if (initialFilters.collection) apiParams.set('collection', initialFilters.collection);
  if (initialFilters.size) apiParams.set('size', initialFilters.size);
  if (initialFilters.color) apiParams.set('color', initialFilters.color);
  if (initialFilters.sort) apiParams.set('sort', initialFilters.sort);
  if (initialFilters.inStockOnly) apiParams.set('inStockOnly', 'true');
  apiParams.set('limit', String(initialFilters.page * 12));
  apiParams.set('page', '1');

  const signature = JSON.stringify(initialFilters);

  return { queryString: apiParams.toString(), signature, initialFilters };
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const { queryString, signature, initialFilters } = buildCatalogQuery(sp);
  const initial = await fetchProductsServer(queryString);

  return (
    <ShopCatalogClient
      initialItems={initial.items}
      initialTotal={initial.pagination.total}
      initialSignature={signature}
      initialFilters={initialFilters}
      apiUnavailable={Boolean(initial.apiUnavailable)}
    />
  );
}
