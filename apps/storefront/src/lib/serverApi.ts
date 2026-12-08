import type { CmsContentDTO, CollectionDTO, ProductDTO, ReviewDTO } from '@/lib/types';

const INTERNAL_API = process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000/api/v1';

const FALLBACK_CMS: CmsContentDTO = {
  announcementText:
    'Complimentary nationwide courier on orders over PKR 15,000 · Use TRAK10 for 10% off · Demo portfolio store',
  announcementLink: '/shop',
  heroEyebrow: 'Edition 01 · Architectural Footwear',
  heroHeadline: 'Engineered for concrete mileage. Told through craft.',
  heroSubheadline:
    'Every TRAK silhouette pairs supercritical studio cushioning with honest, small-batch materials—designed as a living exhibition.',
  heroCtaLabel: 'Explore Exhibition',
  heroCtaHref: '/shop',
  faqs: [
    {
      category: 'Demo Notice',
      question: 'Is TRAK a real store?',
      answer: 'TRAK is a portfolio engineering showcase. No real orders or payments are processed.',
    },
  ],
  journalArticles: [
    {
      slug: 'clifton-dawn-mileage-notes',
      title: 'Clifton Dawn: Designing a Sole for Coastal Concrete',
      excerpt: 'How morning humidity and rough aggregate shaped our dual-density EVA geometry.',
      body: [
        'Running along the Arabian Sea at 5:45 AM exposes every flaw in a midsole compound.',
        'For our Kinetic Asphalt series, we paired a firmer perimeter EVA carrier with a nitrogen-infused heel pod.',
      ],
      coverImage: '/images/editorial/journal-karachi-run.jpg',
      author: 'Zainab Raza · Lead Footwear Architect',
      publishedAt: '2026-11-18',
      readMinutes: 4,
      tags: ['Field Notes', 'Karachi'],
    },
  ],
};

async function safeGet<T>(
  path: string,
  options: { revalidate?: number | false; tags?: string[]; cache?: RequestCache } = {}
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const fetchInit: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } } = {
      signal: controller.signal,
    };
    if (options.cache === 'no-store') {
      fetchInit.cache = 'no-store';
    } else {
      fetchInit.cache = options.cache || 'force-cache';
      fetchInit.next = {
        revalidate: options.revalidate ?? 30,
        tags: options.tags,
      };
    }
    const res = await fetch(`${INTERNAL_API}${path}`, fetchInit);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchCmsServer(): Promise<CmsContentDTO> {
  const data = await safeGet<{ cms: CmsContentDTO }>('/cms', {
    revalidate: 60,
    tags: ['cms'],
  });
  return data?.cms || FALLBACK_CMS;
}

export async function fetchProductsServer(queryString = ''): Promise<{
  items: ProductDTO[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  apiUnavailable?: boolean;
}> {
  const sp = new URLSearchParams(queryString);
  const hasFreeText = Boolean(sp.get('q')?.trim());
  const limitNum = Number(sp.get('limit') || '12') || 12;
  const isCommonCatalogView = !hasFreeText && limitNum <= 36;

  const data = await safeGet<{
    items: ProductDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }>(`/products${queryString ? `?${queryString}` : ''}`, {
    cache: isCommonCatalogView ? 'force-cache' : 'no-store',
    revalidate: isCommonCatalogView ? 45 : false,
    tags: ['products', 'shop-catalog'],
  });
  if (!data) {
    return {
      items: [],
      pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
      apiUnavailable: true,
    };
  }
  return { ...data, apiUnavailable: false };
}

export async function fetchProductDetailServer(slug: string): Promise<{
  product: ProductDTO;
  reviews: ReviewDTO[];
  related: ProductDTO[];
} | null> {
  return safeGet(`/products/${encodeURIComponent(slug)}`, {
    revalidate: 30,
    tags: ['products', `product-${slug}`],
  });
}

export async function fetchCollectionsServer(): Promise<CollectionDTO[]> {
  const data = await safeGet<{ collections: CollectionDTO[] }>('/collections', {
    revalidate: 60,
    tags: ['collections'],
  });
  return data?.collections || [];
}
