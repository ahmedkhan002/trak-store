import React from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { paisaToPkr } from '@trak/shared';
import { ProductDetailClient } from '@/components/ProductDetailClient';
import { fetchProductDetailServer } from '@/lib/serverApi';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchProductDetailServer(slug);
  if (!data) return { title: 'Product Not Found' };
  const p = data.product;

  const rawTitle = p.seo?.metaTitle;
  return {
    title: rawTitle ? { absolute: rawTitle } : p.title,
    description: p.seo?.metaDescription || p.subtitle,
    openGraph: {
      title: p.seo?.metaTitle || p.title,
      description: p.seo?.metaDescription || p.subtitle,
      images: [{ url: p.seo?.ogImage || p.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg' }],
    },
    alternates: { canonical: `/products/${p.slug}` },
  };
}

export const revalidate = 30;

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [data, reqHeaders] = await Promise.all([fetchProductDetailServer(slug), headers()]);
  if (!data) notFound();
  const nonce = reqHeaders.get('x-nonce') || undefined;

  const { product, reviews, related } = data;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const totalStock = (product.variants || []).reduce((s, v) => s + v.stock, 0);

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: product.description,
    image: product.images.map((i) => (i.startsWith('http') ? i : `${siteUrl}${i}`)),
    sku: product.variants?.[0]?.sku || product.slug,
    brand: { '@type': 'Brand', name: 'TRAK' },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: product.ratingAverage,
      reviewCount: Math.max(1, reviews.length),
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'PKR',
      price: String(paisaToPkr(product.pricePaisa)),
      availability:
        totalStock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      url: `${siteUrl}/products/${product.slug}`,
    },
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: 'Exhibition', item: `${siteUrl}/shop` },
      {
        '@type': 'ListItem',
        position: 3,
        name: product.title,
        item: `${siteUrl}/products/${product.slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([productJsonLd, breadcrumbJsonLd]).replace(/</g, '\\u003c'),
        }}
      />
      <ProductDetailClient
        product={product}
        initialReviews={reviews}
        related={related}
      />
    </>
  );
}
