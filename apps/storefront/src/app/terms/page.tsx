import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'Demonstration terms for the TRAK portfolio project.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-14 space-y-6 text-sm text-[#575A63] leading-relaxed">
      <h1 className="font-display text-3xl font-bold text-[#0E0F12]">Terms of Demo Use</h1>
      <p>
        TRAK is not a commercial retailer. No real products are sold, no real payments are processed, and no real courier deliveries are made.
      </p>
      <p>
        Prices in PKR, stock movements, and tracking timelines are provided strictly to demonstrate full-stack e-commerce engineering capabilities.
      </p>
    </div>
  );
}
