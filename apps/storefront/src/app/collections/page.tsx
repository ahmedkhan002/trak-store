import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { DropCountdown } from '@/components/DropCountdown';
import { fetchCollectionsServer } from '@/lib/serverApi';

export const metadata: Metadata = {
  title: 'Collections & Limited Drops',
  description:
    'Explore TRAK footwear series: Kinetic Asphalt, Monolith Drops, Court Classics, and Atelier Heritage.',
  alternates: { canonical: '/collections' },
};

export const revalidate = 30;

export default async function CollectionsPage() {
  const collections = await fetchCollectionsServer();

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-14 space-y-12">
      <div className="border-b border-black/10 pb-8 max-w-2xl">
        <p className="text-xs font-medium text-[#575A63]">Series Archive</p>
        <h1 className="font-display text-3xl md:text-5xl font-bold text-[#0E0F12] mt-1">
          Collections & Limited Drops
        </h1>
        <p className="text-sm text-[#575A63] mt-3 leading-relaxed">
          Each TRAK series investigates a specific terrain, material system, or cultural craft lineage across Pakistan.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {collections.map((col) => (
          <div
            key={col.id}
            className="bg-white border border-black/10 overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="relative aspect-[16/10] bg-[#ECEAE4]">
                <Image
                  src={col.heroImage}
                  alt={col.title}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 50vw"
                />
              </div>
              <div className="p-7 space-y-3">
                <div className="flex items-center justify-between text-xs text-[#575A63]">
                  <span>{col.isDrop ? 'Limited Batch Drop' : 'Core Collection'}</span>
                  <span>{col.slug}</span>
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#0E0F12]">{col.title}</h2>
                <p className="text-sm text-[#575A63] leading-relaxed">{col.story}</p>
                {col.isDrop && col.dropEndsAt && (
                  <div className="pt-3 border-t border-black/10">
                    <p className="text-xs font-medium text-[#B53816] mb-2">Drop Window Closes In</p>
                    <DropCountdown dropEndsAt={col.dropEndsAt} showNotify={false} />
                  </div>
                )}
              </div>
            </div>
            <div className="px-7 pb-7">
              <Link
                href={`/collections/${col.slug}`}
                className="min-h-11 px-5 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#14171F]"
              >
                <span>Explore {col.title}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
