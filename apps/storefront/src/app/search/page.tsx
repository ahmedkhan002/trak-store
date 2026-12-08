import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { ShopCatalogClient } from '@/components/ShopCatalogClient';
import { fetchProductsServer } from '@/lib/serverApi';

export const metadata: Metadata = {
  title: 'Search Footwear',
  description: 'Search TRAK silhouettes by name, material, or series.',
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q || '';
  const initial = await fetchProductsServer(
    q ? `q=${encodeURIComponent(q)}&limit=24` : 'limit=24'
  );

  return (
    <Suspense fallback={<div className="max-w-[1440px] mx-auto px-8 py-16 text-sm">Searching...</div>}>
      <ShopCatalogClient
        initialItems={initial.items}
        initialTotal={initial.pagination.total}
        title={q ? `Results for “${q}”` : 'Search Footwear'}
        subtitle="Explore silhouettes matching your search across TRAK collections."
      />
    </Suspense>
  );
}
