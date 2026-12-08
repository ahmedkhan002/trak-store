'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';

export function SiteFooter() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus('submitting');
    try {
      await apiFetch('/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email, source: 'footer' }),
      });
      setStatus('done');
      setMsg('Added to TRAK studio dispatches.');
      setEmail('');
    } catch (err) {
      setStatus('error');
      setMsg(err instanceof Error ? err.message : 'Subscription failed');
    }
  };

  return (
    <footer className="bg-[#0E0F12] text-[#F7F6F2] border-t border-white/10 mt-24">
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-16 grid grid-cols-1 md:grid-cols-12 gap-12">
        <div className="md:col-span-4 space-y-4">
          <p className="font-display text-2xl font-bold tracking-[0.16em]">TRAK</p>
          <p className="text-sm text-white/70 max-w-sm leading-relaxed">
            An editorial footwear exhibition engineered for Pakistani pavement and all-day structural comfort.
          </p>
          <p className="text-xs text-[#C8F000] font-medium">
            Demo project, no real orders or payments. Built as a full-stack engineering portfolio showcase.
          </p>
        </div>

        <div className="md:col-span-2 space-y-3 text-sm">
          <p className="text-xs font-semibold text-white/50 tracking-wider">Exhibition</p>
          <ul className="space-y-2 text-white/80">
            <li><Link href="/shop" className="hover:text-white">All Footwear</Link></li>
            <li><Link href="/collections" className="hover:text-white">Collections & Drops</Link></li>
            <li><Link href="/journal" className="hover:text-white">Journal</Link></li>
            <li><Link href="/about" className="hover:text-white">Brand Story</Link></li>
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3 text-sm">
          <p className="text-xs font-semibold text-white/50 tracking-wider">Support</p>
          <ul className="space-y-2 text-white/80">
            <li><Link href="/track" className="hover:text-white">Track Order</Link></li>
            <li><Link href="/size-guide" className="hover:text-white">Size Guide</Link></li>
            <li><Link href="/shipping-returns" className="hover:text-white">Shipping & Returns</Link></li>
            <li><Link href="/faq" className="hover:text-white">FAQ</Link></li>
            <li><Link href="/contact" className="hover:text-white">Contact</Link></li>
          </ul>
        </div>

        <div className="md:col-span-4 space-y-3">
          <p className="text-xs font-semibold text-white/50 tracking-wider">Studio Dispatch</p>
          <p className="text-sm text-white/75">
            Receive limited drop timings and material field notes.
          </p>
          <form onSubmit={handleSubscribe} className="flex flex-wrap sm:flex-nowrap gap-2">
            <label htmlFor="footer-email" className="sr-only">Email address</label>
            <input
              id="footer-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="flex-1 min-w-0 min-h-11 px-3 bg-white/5 border border-white/15 text-sm text-white placeholder:text-white/40 outline-none focus:border-[#C8F000]"
            />
            <button
              type="submit"
              disabled={status === 'submitting'}
              className="min-h-11 px-5 bg-[#C8F000] text-[#0E0F12] text-xs font-semibold hover:brightness-95 transition disabled:opacity-50"
            >
              {status === 'submitting' ? 'Saving...' : 'Subscribe'}
            </button>
          </form>
          {msg && (
            <p className={`text-xs ${status === 'error' ? 'text-[#FF7A59]' : 'text-[#C8F000]'}`}>
              {msg}
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/55">
          <p>© {new Date().getFullYear()} TRAK Footwear Portfolio Demo · Prices shown in PKR</p>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <a href="/admin" className="hover:text-[#C8F000]">Admin Portal</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
