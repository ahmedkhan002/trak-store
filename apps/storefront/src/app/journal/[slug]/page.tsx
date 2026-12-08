import React from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { fetchCmsServer } from '@/lib/serverApi';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cms = await fetchCmsServer();
  const article = cms.journalArticles.find((a) => a.slug === slug);
  if (!article) return { title: 'Article' };
  return {
    title: article.title,
    description: article.excerpt,
    openGraph: { images: [{ url: article.coverImage }] },
    alternates: { canonical: `/journal/${article.slug}` },
  };
}

export default async function JournalArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [cms, reqHeaders] = await Promise.all([fetchCmsServer(), headers()]);
  const article = cms.journalArticles.find((a) => a.slug === slug);
  if (!article) notFound();
  const nonce = reqHeaders.get('x-nonce') || undefined;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.excerpt,
    image: article.coverImage.startsWith('http')
      ? article.coverImage
      : `${siteUrl}${article.coverImage}`,
    datePublished: article.publishedAt,
    author: { '@type': 'Person', name: article.author },
    publisher: { '@type': 'Organization', name: 'TRAK Footwear' },
  };

  return (
    <article className="max-w-3xl mx-auto px-4 md:px-8 py-14 space-y-8">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(articleJsonLd).replace(/</g, '\\u003c'),
        }}
      />

      <Link
        href="/journal"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#575A63] hover:text-[#0E0F12]"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Journal</span>
      </Link>

      <header className="space-y-4">
        <p className="text-xs text-[#575A63]">
          {article.author} · {article.publishedAt} · {article.readMinutes} min read
        </p>
        <h1 className="font-display text-3xl md:text-5xl font-bold text-[#0E0F12]">
          {article.title}
        </h1>
        <p className="text-base text-[#575A63] leading-relaxed">{article.excerpt}</p>
      </header>

      <div className="relative aspect-[16/9] bg-[#ECEAE4] border border-black/10 overflow-hidden">
        <Image
          src={article.coverImage}
          alt={article.title}
          fill
          priority
          className="object-cover"
          sizes="(max-width: 768px) 100vw, 768px"
        />
      </div>

      <div className="space-y-5 text-base text-[#0E0F12]/85 leading-relaxed">
        {article.body.map((para, idx) => (
          <p key={idx}>{para}</p>
        ))}
      </div>

      <div className="pt-8 border-t border-black/10 flex items-center justify-between">
        <p className="text-xs text-[#575A63]">Explore silhouettes featured in this field study</p>
        <Link
          href="/shop"
          className="min-h-10 px-5 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center"
        >
          Shop Exhibition
        </Link>
      </div>
    </article>
  );
}
