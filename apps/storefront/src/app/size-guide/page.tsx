import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SHOE_SIZE_CONVERSION } from '@trak/shared';

export const metadata: Metadata = {
  title: 'Footwear Size Guide (EU / UK / US)',
  description: 'Convert EU, UK, US Men, US Women, and centimeter foot length measurements for TRAK footwear.',
  alternates: { canonical: '/size-guide' },
};

export default function SizeGuidePage() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-14 space-y-8">
      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-medium text-[#575A63]">Fit Specification</p>
        <h1 className="font-display text-3xl font-bold mt-1">Size Conversion Guide</h1>
        <p className="text-sm text-[#575A63] mt-2">
          Measure heel-to-longest-toe against a wall at the end of the day for the most accurate fit. If between sizes, choose the larger EU size.
        </p>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="Shoe size conversion table"
        className="bg-white border border-black/10 overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#0E0F12]"
      >
        <table className="w-full text-sm text-left border-collapse tabular-nums">
          <thead>
            <tr className="border-b border-black/15 bg-[#ECEAE4] text-xs font-semibold">
              <th className="py-3 px-4">EU Size</th>
              <th className="py-3 px-4">UK Size</th>
              <th className="py-3 px-4">US Men</th>
              <th className="py-3 px-4">US Women</th>
              <th className="py-3 px-4">Foot Length (cm)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10 font-mono">
            {SHOE_SIZE_CONVERSION.map((row) => (
              <tr key={row.eu} className="hover:bg-[#F7F6F2]">
                <td className="py-3 px-4 font-bold">{row.eu}</td>
                <td className="py-3 px-4">{row.uk}</td>
                <td className="py-3 px-4">{row.usMen}</td>
                <td className="py-3 px-4">{row.usWomen}</td>
                <td className="py-3 px-4">{row.footCm} cm</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Link
        href="/shop"
        className="min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center"
      >
        Browse In-Stock Sizes
      </Link>
    </div>
  );
}
