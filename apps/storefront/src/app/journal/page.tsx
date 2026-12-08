import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { fetchCmsServer } from '@/lib/serverApi';

export const metadata: Metadata = {
  title: 'Journal & Field Notes',
  description: 'Editorial essays on footwear construction, South Asian urban running, and material transparency.',
  alternates: { canonical: '/journal' },
};

export const revalidate = 60;

export default async function JournalPage() {
  const cms = await fetchCmsServer();

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-14 space-y-12">
      <div className="border-b border-black/10 pb-8 max-w-2xl">
        <p className="text-xs font-medium text-[#575A63]">Editorial Monograph</p>
        <h1 className="font-display text-3xl md:text-5xl font-bold text-[#0E0F12] mt-1">
          TRAK Journal
        </h1>
        <p className="text-sm text-[#575A63] mt-3">
          Studio notes on sole geometry, material durability, and running along Pakistan’s concrete avenues.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {cms.journalArticles.map((article) => (
          <Link
            key={article.slug}
            href={`/journal/${article.slug}`}
            className="group bg-white border border-black/10 hover:border-black/30 transition-all overflow-hidden flex flex-col"
          >
            <div className="relative aspect-[16/10] bg-[#ECEAE4] overflow-hidden">
              <Image
                src={article.coverImage}
                alt={article.title}
                fill
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
            </div>
            <div className="p-6 space-y-2.5 flex-1">
              <p className="text-xs text-[#575A63]">
                {article.tags[0] || 'Notes'} · {article.readMinutes} min read · {article.publishedAt}
              </p>
              <h2 className="font-display text-xl font-semibold text-[#0E0F12] group-hover:underline">
                {article.title}
              </h2>
              <p className="text-sm text-[#575A63] leading-relaxed">{article.excerpt}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
