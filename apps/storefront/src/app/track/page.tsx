'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PackageCheck, Search } from 'lucide-react';
import { formatPKR } from '@trak/shared';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/Button';

interface TrackingData {
  orderNumber: string;
  trackingNumber: string;
  fulfillmentStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  destination: string;
  totalPaisa: number;
  itemsCount: number;
  courierName: string;
  etaDays: string;
  timeline: Array<{
    status: string;
    location: string;
    message: string;
    timestamp: string;
  }>;
}

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const [orderInput, setOrderInput] = useState(searchParams.get('order') || 'TRK-2026-1002');
  const [contactInput, setContactInput] = useState('');
  const [tracking, setTracking] = useState<TrackingData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = async (num: string, contact = '') => {
    const clean = num.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      const trimmedContact = contact.trim();
      if (trimmedContact) {
        if (trimmedContact.includes('@')) qs.set('email', trimmedContact);
        else qs.set('phone', trimmedContact);
      }
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiFetch<{ tracking: TrackingData }>(
        `/orders/track/${encodeURIComponent(clean)}${query}`
      );
      setTracking(res.tracking);
    } catch (err) {
      setTracking(null);
      setError(err instanceof Error ? err.message : 'Order not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderInput) void lookup(orderInput, contactInput);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-12 space-y-8">
      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-medium text-[#575A63]">Simulated Pakistani Courier</p>
        <h1 className="font-display text-3xl font-bold text-[#0E0F12] mt-1">Track Your Order</h1>
        <p className="text-sm text-[#575A63] mt-1">
          Enter any order number (seeded samples <span className="font-mono">TRK-2026-1001</span> through <span className="font-mono">TRK-2026-1005</span>) and optionally verify with your email or Pakistan mobile number.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void lookup(orderInput, contactInput);
        }}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2"
      >
        <div className="sm:col-span-5">
          <label htmlFor="track-order-input" className="sr-only">
            Order or tracking number
          </label>
          <input
            id="track-order-input"
            type="text"
            value={orderInput}
            onChange={(e) => setOrderInput(e.target.value.toUpperCase())}
            placeholder="TRK-2026-1002"
            className="w-full min-h-12 px-4 bg-white border border-black/15 font-mono text-sm uppercase outline-none focus:border-[#0E0F12]"
          />
        </div>
        <div className="sm:col-span-5">
          <label htmlFor="track-contact-input" className="sr-only">
            Phone or email verification (optional)
          </label>
          <input
            id="track-contact-input"
            type="text"
            value={contactInput}
            onChange={(e) => setContactInput(e.target.value)}
            placeholder="Phone or Email (optional)"
            className="w-full min-h-12 px-4 bg-white border border-black/15 text-sm outline-none focus:border-[#0E0F12]"
          />
        </div>
        <Button type="submit" variant="primary" size="lg" loading={loading} className="sm:col-span-2">
          <Search className="w-4 h-4" />
          <span>Track</span>
        </Button>
      </form>

      {error && (
        <div role="alert" className="p-4 bg-[#B53816]/10 border border-[#B53816] text-sm text-[#B53816]">
          {error}
        </div>
      )}

      {tracking && (
        <div className="bg-white border border-black/10 p-6 md:p-8 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-black/10 text-xs tabular-nums">
            <div>
              <p className="text-[#575A63]">Order</p>
              <p className="font-mono font-bold mt-0.5">{tracking.orderNumber}</p>
            </div>
            <div>
              <p className="text-[#575A63]">Tracking ID</p>
              <p className="font-mono font-semibold mt-0.5">{tracking.trackingNumber}</p>
            </div>
            <div>
              <p className="text-[#575A63]">Status</p>
              <p className="font-semibold mt-0.5">{tracking.fulfillmentStatus}</p>
            </div>
            <div>
              <p className="text-[#575A63]">Destination</p>
              <p className="font-semibold mt-0.5">{tracking.destination}</p>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#575A63] tabular-nums">
            <span>
              {tracking.courierName} · ETA {tracking.etaDays}
            </span>
            <span className="font-mono text-[#0E0F12] font-semibold">
              {tracking.itemsCount} {tracking.itemsCount === 1 ? 'pair' : 'pairs'} · {formatPKR(tracking.totalPaisa)}
            </span>
          </div>

          <div className="space-y-4 pt-2">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <PackageCheck className="w-4 h-4" />
              <span>Courier Timeline</span>
            </h2>
            <ol className="space-y-4 border-l border-black/15 ml-2 pl-5">
              {tracking.timeline.map((ev, idx) => (
                <li key={`${ev.status}-${idx}`} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0E0F12]">{ev.status} · {ev.location}</span>
                    <span className="font-mono text-[#575A63] tabular-nums">
                      {new Date(ev.timestamp).toLocaleDateString('en-PK')}
                    </span>
                  </div>
                  <p className="text-sm text-[#575A63]">{ev.message}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<div className="max-w-3xl mx-auto px-8 py-16 text-sm">Loading tracker...</div>}>
      <TrackOrderContent />
    </Suspense>
  );
}
