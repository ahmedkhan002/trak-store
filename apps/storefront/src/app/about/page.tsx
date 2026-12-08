import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'About the Atelier',
  description: 'The craft philosophy, architectural inspiration, and portfolio architecture behind TRAK Footwear.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-14 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs font-medium text-[#575A63]">01. Brand Manifesto</p>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-[#0E0F12]">
            Designed like an architectural study, worn on daily pavement.
          </h1>
          <p className="text-base text-[#575A63] leading-relaxed">
            TRAK began as a thought experiment: what if an independent South Asian footwear studio stripped away disposable hype cycles and documented every shoe with the transparency of an architectural monograph?
          </p>
          <p className="text-sm text-[#575A63] leading-relaxed">
            Note: TRAK is a full-stack portfolio showcase demonstrating modern editorial commerce, atomic stock control, and clean engineering—no physical shoes are sold.
          </p>
          <Link
            href="/shop"
            className="min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center gap-2"
          >
            <span>Explore Silhouettes</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="lg:col-span-6 relative aspect-[4/3] bg-[#ECEAE4] border border-black/10 overflow-hidden">
          <Image
            src="/images/editorial/editorial-craft-atelier.jpg"
            alt="TRAK design atelier table with leather hides, midsole molds, and calipers"
            fill
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-12 border-t border-black/10">
        <div className="space-y-2">
          <p className="font-mono text-xs text-[#575A63]">01. Form</p>
          <h2 className="font-display text-xl font-semibold">Anatomical Lasts</h2>
          <p className="text-sm text-[#575A63] leading-relaxed">
            2mm additional lateral forefoot room keeps weight balanced across 10-hour city days without widening the external profile.
          </p>
        </div>
        <div className="space-y-2">
          <p className="font-mono text-xs text-[#575A63]">02. Materials</p>
          <h2 className="font-display text-xl font-semibold">Honest Specifications</h2>
          <p className="text-sm text-[#575A63] leading-relaxed">
            Every product detail page names exact leather weights, breathable textile meshes, and sidewall stitch construction.
          </p>
        </div>
        <div className="space-y-2">
          <p className="font-mono text-xs text-[#575A63]">03. Systems</p>
          <h2 className="font-display text-xl font-semibold">Production Engineering</h2>
          <p className="text-sm text-[#575A63] leading-relaxed">
            Backed by integer PKR paisa pricing, atomic MongoDB inventory locks, HMAC payment webhooks, and WCAG AA accessibility.
          </p>
        </div>
      </div>
    </div>
  );
}
