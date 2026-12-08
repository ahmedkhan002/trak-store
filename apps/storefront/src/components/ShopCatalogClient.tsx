'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { SlidersHorizontal, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { ProductDTO } from '@/lib/types';
import { ProductCard } from '@/components/ProductCard';
import { Button } from '@/components/ui/Button';
import { ProductCardSkeleton } from '@/components/ui/Skeleton';

const Drawer = dynamic(
  () => import('@/components/ui/Drawer').then((mod) => mod.Drawer),
  { ssr: false }
);

export interface CatalogFilters {
  q: string;
  category: string;
  collection: string;
  size: string;
  color: string;
  sort: string;
  inStockOnly: boolean;
  page: number;
}

const DEFAULT_FILTERS: CatalogFilters = {
  q: '',
  category: '',
  collection: '',
  size: '',
  color: '',
  sort: 'featured',
  inStockOnly: false,
  page: 1,
};

const CATEGORIES = [
  { value: '', label: 'All Categories' },
  { value: 'limited-drops', label: 'Limited Drops' },
  { value: 'trail-running', label: 'Trail & Running' },
  { value: 'court-classics', label: 'Court Classics' },
  { value: 'mens-shoes', label: "Men's Shoes" },
  { value: 'womens-shoes', label: "Women's Shoes" },
];

const SIZES = [37, 38, 39, 40, 41, 42, 43, 44, 45];
const COLORS = [
  { value: '', label: 'Any Tone' },
  { value: 'Crimson', label: 'Crimson / Terracotta' },
  { value: 'Obsidian', label: 'Obsidian / Noir' },
  { value: 'Chalk', label: 'Chalk / Bone' },
  { value: 'Graphite', label: 'Graphite / Slate' },
  { value: 'Brass', label: 'Brass / Sand' },
];

function serializeFilters(f: CatalogFilters, lockedCollection?: string): string {
  return JSON.stringify({
    q: f.q,
    category: f.category,
    collection: lockedCollection || f.collection,
    size: f.size,
    color: f.color,
    sort: f.sort,
    inStockOnly: f.inStockOnly,
    page: f.page,
  });
}

function SearchParamsSync({
  onSync,
}: {
  onSync: (next: CatalogFilters, serialized: string) => void;
}) {
  const sp = useSearchParams();
  const serialized = sp.toString();

  useEffect(() => {
    const params = new URLSearchParams(serialized);
    onSync(
      {
        q: params.get('q') || '',
        category: params.get('category') || '',
        collection: params.get('collection') || '',
        size: params.get('size') || '',
        color: params.get('color') || '',
        sort: params.get('sort') || 'featured',
        inStockOnly: params.get('inStockOnly') === 'true',
        page: Math.max(1, Number(params.get('page') || '1') || 1),
      },
      serialized
    );
  }, [serialized, onSync]);

  return null;
}

export function ShopCatalogClient({
  initialItems,
  initialTotal,
  title = 'Footwear Exhibition',
  subtitle = 'Filter by silhouette, EU size, color tone, or availability.',
  lockedCollection,
  initialSignature,
  initialFilters,
  apiUnavailable = false,
}: {
  initialItems: ProductDTO[];
  initialTotal: number;
  title?: string;
  subtitle?: string;
  lockedCollection?: string;
  initialSignature?: string;
  initialFilters?: CatalogFilters;
  apiUnavailable?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [filters, setFilters] = useState<CatalogFilters>(() => initialFilters || DEFAULT_FILTERS);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const [items, setItems] = useState<ProductDTO[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(initialTotal / 12)));
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [fetchError, setFetchError] = useState(apiUnavailable);
  const [retryCount, setRetryCount] = useState(0);

  const { q, category, collection: collectionParam, size, color, sort, inStockOnly, page } = filters;

  const hasInitialSsrDataRef = useRef(initialItems.length > 0);
  const pendingUrlsRef = useRef<Set<string>>(new Set());
  const initialQuerySignatureRef = useRef(
    initialSignature || serializeFilters(initialFilters || DEFAULT_FILTERS, lockedCollection)
  );

  const handleExternalUrlSync = useCallback(
    (next: CatalogFilters, serialized: string) => {
      if (pendingUrlsRef.current.has(serialized)) {
        pendingUrlsRef.current.delete(serialized);
        return;
      }
      if (
        serializeFilters(next, lockedCollection) !==
        serializeFilters(filtersRef.current, lockedCollection)
      ) {
        setFilters(next);
      }
    },
    [lockedCollection]
  );

  useEffect(() => {
    const currentSignature = serializeFilters(
      { q, category, collection: collectionParam, size, color, sort, inStockOnly, page },
      lockedCollection
    );
    if (
      hasInitialSsrDataRef.current &&
      currentSignature === initialQuerySignatureRef.current
    ) {
      hasInitialSsrDataRef.current = false;
      return;
    }
    hasInitialSsrDataRef.current = false;

    let active = true;
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    if (lockedCollection) params.set('collection', lockedCollection);
    else if (collectionParam) params.set('collection', collectionParam);
    if (size) params.set('size', size);
    if (color) params.set('color', color);
    if (sort) params.set('sort', sort);
    if (inStockOnly) params.set('inStockOnly', 'true');
    params.set('limit', String(page * 12));
    params.set('page', '1');

    if (page === 1) setLoading(true);
    else setLoadingMore(true);

    apiFetch<{
      items: ProductDTO[];
      pagination: { total: number; totalPages: number };
    }>(`/products?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setFetchError(false);
        setItems(res.items);
        setTotal(res.pagination.total);
        setTotalPages(Math.max(1, Math.ceil(res.pagination.total / 12)));
      })
      .catch(() => {
        if (active) setFetchError(true);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => {
      active = false;
    };
  }, [q, category, collectionParam, size, color, sort, inStockOnly, lockedCollection, page, retryCount]);

  const commitFiltersToUrl = useCallback(
    (nextFilters: CatalogFilters) => {
      setFilters(nextFilters);
      const urlParams = new URLSearchParams();
      if (nextFilters.q) urlParams.set('q', nextFilters.q);
      if (nextFilters.category) urlParams.set('category', nextFilters.category);
      if (nextFilters.collection && !lockedCollection) {
        urlParams.set('collection', nextFilters.collection);
      }
      if (nextFilters.size) urlParams.set('size', nextFilters.size);
      if (nextFilters.color) urlParams.set('color', nextFilters.color);
      if (nextFilters.sort && nextFilters.sort !== 'featured') {
        urlParams.set('sort', nextFilters.sort);
      }
      if (nextFilters.inStockOnly) urlParams.set('inStockOnly', 'true');
      if (nextFilters.page > 1) urlParams.set('page', String(nextFilters.page));
      const qs = urlParams.toString();
      pendingUrlsRef.current.add(qs);
      setTimeout(() => pendingUrlsRef.current.delete(qs), 3000);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [lockedCollection, pathname, router]
  );

  const updateParam = (key: keyof CatalogFilters, value: string) => {
    const cur = filtersRef.current;
    const next: CatalogFilters = {
      ...cur,
      page: key === 'page' ? Math.max(1, Number(value || '1') || 1) : 1,
    };
    if (key === 'inStockOnly') {
      next.inStockOnly = value === 'true';
    } else if (key === 'sort') {
      next.sort = value || 'featured';
    } else if (key !== 'page') {
      next[key] = value;
    }
    commitFiltersToUrl(next);
  };

  const resetFilters = () => {
    commitFiltersToUrl(DEFAULT_FILTERS);
  };

  const activeChips = useMemo(() => {
    const chips: Array<{ key: keyof CatalogFilters; label: string }> = [];
    if (q) chips.push({ key: 'q', label: `Search: "${q}"` });
    if (category) {
      const catLabel = CATEGORIES.find((c) => c.value === category)?.label || category;
      chips.push({ key: 'category', label: catLabel });
    }
    if (size) chips.push({ key: 'size', label: `EU ${size}` });
    if (color) chips.push({ key: 'color', label: `Tone: ${color}` });
    if (inStockOnly) chips.push({ key: 'inStockOnly', label: 'In Stock Only' });
    if (sort !== 'featured') chips.push({ key: 'sort', label: `Sort: ${sort}` });
    return chips;
  }, [q, category, size, color, inStockOnly, sort]);

  const filterControls = (
    <>
      {!lockedCollection && (
        <div className="space-y-2 lg:space-y-0 lg:flex lg:flex-wrap lg:gap-1.5">
          <p className="text-xs font-semibold text-[#575A63] lg:hidden">Category</p>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.value || 'all'}
                type="button"
                aria-pressed={category === c.value}
                onClick={() => updateParam('category', c.value)}
                className={`min-h-10 px-3 text-xs font-medium border transition-colors ${
                  category === c.value
                    ? 'bg-[#0E0F12] text-white border-[#0E0F12]'
                    : 'bg-white text-[#575A63] border-black/15 hover:text-[#0E0F12]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:flex lg:items-center gap-3">
        <select
          aria-label="Filter by EU size"
          value={size}
          onChange={(e) => updateParam('size', e.target.value)}
          className="min-h-10 px-3 bg-white border border-black/15 text-xs font-medium text-[#0E0F12]"
        >
          <option value="">Any Size (EU)</option>
          {SIZES.map((s) => (
            <option key={s} value={String(s)}>
              EU {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by color"
          value={color}
          onChange={(e) => updateParam('color', e.target.value)}
          className="min-h-10 px-3 bg-white border border-black/15 text-xs font-medium text-[#0E0F12]"
        >
          {COLORS.map((col) => (
            <option key={col.value || 'any'} value={col.value}>
              {col.label}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        aria-pressed={inStockOnly}
        onClick={() => updateParam('inStockOnly', inStockOnly ? '' : 'true')}
        className={`min-h-10 px-3 text-xs font-medium border transition-colors ${
          inStockOnly
            ? 'bg-[#0E0F12] text-white border-[#0E0F12]'
            : 'bg-white text-[#575A63] border-black/15 hover:text-[#0E0F12]'
        }`}
      >
        In Stock Only
      </button>
    </>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-12">
      <Suspense fallback={null}>
        <SearchParamsSync onSync={handleExternalUrlSync} />
      </Suspense>

      <div className="pb-8 border-b border-black/10 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#575A63] tabular-nums">
            {total} {total === 1 ? 'Silhouette' : 'Silhouettes'}
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-[#0E0F12] mt-1">
            {title}
          </h1>
          <p className="text-sm text-[#575A63] mt-2 max-w-2xl">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden min-h-11 px-4 bg-white border border-black/20 text-xs font-semibold inline-flex items-center gap-2"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeChips.length > 0 ? ` (${activeChips.length})` : ''}</span>
          </button>

          <label htmlFor="sort-select" className="text-xs font-medium text-[#575A63]">
            Sort
          </label>
          <select
            id="sort-select"
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="min-h-11 px-3 bg-white border border-black/15 text-xs font-medium text-[#0E0F12]"
          >
            <option value="featured">Featured</option>
            <option value="newest">Newest Arrivals</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
          </select>
        </div>
      </div>

      {/* Desktop Filter Bar */}
      <div className="hidden lg:flex py-5 border-b border-black/10 flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E0F12] mr-1">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filters
        </span>
        {filterControls}
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div
          aria-label="Active filters"
          className="py-3 border-b border-black/10 flex flex-wrap items-center gap-2"
        >
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => updateParam(chip.key, '')}
              className="min-h-8 px-2.5 bg-[#ECEAE4] border border-black/15 text-xs font-medium text-[#0E0F12] inline-flex items-center gap-1.5 hover:border-[#0E0F12]"
            >
              <span>{chip.label}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-8 px-2 text-xs font-semibold text-[#B53816] hover:underline"
          >
            Clear All
          </button>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <ProductCardSkeleton key={n} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-20 text-center bg-white border border-black/10 mt-8 px-4">
          <p className="font-display text-xl font-semibold text-[#0E0F12]">
            {fetchError ? 'Catalog temporarily unreachable' : 'No silhouettes match these filters'}
          </p>
          <p className="text-sm text-[#575A63] mt-2">
            {fetchError
              ? 'We could not reach the catalog service right now. Please retry in a moment.'
              : 'Adjust size or category filters to explore the rest of the exhibition.'}
          </p>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              if (fetchError) {
                hasInitialSsrDataRef.current = false;
                setRetryCount((c) => c + 1);
              } else {
                resetFilters();
              }
            }}
            className="mt-6"
          >
            {fetchError ? 'Retry Loading Catalog' : 'Reset All Filters'}
          </Button>
        </div>
      ) : (
        <>
          <h2 className="sr-only">Catalog Silhouettes</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8 mt-8">
            {items.map((product, idx) => (
              <ProductCard key={product.id} product={product} priority={idx < 2} />
            ))}
          </div>

          <div className="mt-12 flex flex-col items-center gap-3">
            <p className="text-xs text-[#575A63] tabular-nums">
              Showing {items.length} of {total} silhouettes
            </p>
            {page < totalPages && items.length < total && (
              <Button
                variant="secondary"
                size="lg"
                loading={loadingMore}
                onClick={() => updateParam('page', String(page + 1))}
              >
                Load More Silhouettes
              </Button>
            )}
          </div>
        </>
      )}

      {/* Mobile Filter Drawer (mounted lazily when opened) */}
      {mobileFilterOpen && (
        <Drawer
          open={mobileFilterOpen}
          onClose={() => setMobileFilterOpen(false)}
          side="left"
          title="Filter Exhibition"
          ariaLabel="Filter footwear catalog"
          headerIcon={<SlidersHorizontal className="w-4 h-4 text-[#0E0F12]" />}
        >
          <div className="p-6 space-y-6 flex-1 overflow-y-auto">{filterControls}</div>
          <div className="p-4 bg-white border-t border-black/10 grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                resetFilters();
                setMobileFilterOpen(false);
              }}
            >
              Reset
            </Button>
            <Button variant="primary" onClick={() => setMobileFilterOpen(false)}>
              Apply ({total})
            </Button>
          </div>
        </Drawer>
      )}
    </div>
  );
}
