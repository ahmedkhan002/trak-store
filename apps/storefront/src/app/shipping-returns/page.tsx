import React from 'react';
import type { Metadata } from 'next';
import { FREE_SHIPPING_THRESHOLD_PAISA, PAKISTAN_CITY_RATES, formatPKR } from '@trak/shared';

export const metadata: Metadata = {
  title: 'Shipping & Returns',
  description: 'Pakistani city-based courier rates in PKR, free delivery threshold, and 14-day exchange terms.',
  alternates: { canonical: '/shipping-returns' },
};

export default function ShippingReturnsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-14 space-y-10">
      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-medium text-[#575A63]">Dispatch & Policy (Demo)</p>
        <h1 className="font-display text-3xl font-bold mt-1">Shipping & Returns</h1>
        <p className="text-sm text-[#575A63] mt-2">
          Orders of {formatPKR(FREE_SHIPPING_THRESHOLD_PAISA)} or more qualify for complimentary courier delivery nationwide.
        </p>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="Pakistan city courier rates table"
        className="bg-white border border-black/10 overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#0E0F12]"
      >
        <table className="w-full text-sm text-left border-collapse tabular-nums">
          <thead>
            <tr className="border-b border-black/15 bg-[#ECEAE4] text-xs font-semibold">
              <th className="py-3 px-4">City</th>
              <th className="py-3 px-4">Province</th>
              <th className="py-3 px-4">Mock Courier</th>
              <th className="py-3 px-4">Estimated ETA</th>
              <th className="py-3 px-4">Standard Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {PAKISTAN_CITY_RATES.map((row) => (
              <tr key={row.city}>
                <td className="py-3 px-4 font-semibold">{row.city}</td>
                <td className="py-3 px-4 text-[#575A63]">{row.province}</td>
                <td className="py-3 px-4 text-xs">{row.courierName}</td>
                <td className="py-3 px-4 text-xs">{row.etaDays}</td>
                <td className="py-3 px-4 font-mono">{formatPKR(row.ratePaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white border border-black/10 p-6 space-y-3 text-sm text-[#575A63]">
        <h2 className="font-display text-lg font-semibold text-[#0E0F12]">
          14-Day Exchange & Authenticity Policy
        </h2>
        <p>
          In TRAK’s store model, unworn pairs in original archival packaging qualify for size exchange within 14 days of delivery. Remember: TRAK is a portfolio demo and no physical shipments are dispatched.
        </p>
      </div>
    </div>
  );
}
