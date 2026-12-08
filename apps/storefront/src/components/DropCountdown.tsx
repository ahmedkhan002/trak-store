'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/components/StoreProvider';

export function DropCountdown({
  dropEndsAt,
  productSlug,
  showNotify = true,
}: {
  dropEndsAt: string;
  productSlug?: string;
  showNotify?: boolean;
}) {
  const { notify } = useStore();
  const [remaining, setRemaining] = useState<{
    days: number;
    hours: number;
    mins: number;
    secs: number;
  } | null>(null);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const target = new Date(dropEndsAt).getTime();
    const update = () => {
      const diff = Math.max(0, target - Date.now());
      setRemaining({
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        mins: Math.floor((diff % 3600000) / 60000),
        secs: Math.floor((diff % 60000) / 1000),
      });
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [dropEndsAt]);

  const handleNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !productSlug) return;
    setSubmitting(true);
    try {
      await apiFetch('/drops/notify', {
        method: 'POST',
        body: JSON.stringify({ email, productSlug }),
      });
      notify('Registered for drop release alert', 'success');
      setEmail('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to subscribe', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 font-mono text-sm tabular-nums">
        <div>
          <span className="text-lg font-bold">{String(remaining?.days ?? 0).padStart(2, '0')}</span>
          <span className="text-xs opacity-70 ml-1">d</span>
        </div>
        <span aria-hidden="true">·</span>
        <div>
          <span className="text-lg font-bold">{String(remaining?.hours ?? 0).padStart(2, '0')}</span>
          <span className="text-xs opacity-70 ml-1">h</span>
        </div>
        <span aria-hidden="true">·</span>
        <div>
          <span className="text-lg font-bold">{String(remaining?.mins ?? 0).padStart(2, '0')}</span>
          <span className="text-xs opacity-70 ml-1">m</span>
        </div>
        <span aria-hidden="true">·</span>
        <div>
          <span className="text-lg font-bold">{String(remaining?.secs ?? 0).padStart(2, '0')}</span>
          <span className="text-xs opacity-70 ml-1">s</span>
        </div>
      </div>

      {showNotify && productSlug && (
        <form onSubmit={handleNotify} className="flex flex-wrap sm:flex-nowrap gap-2 max-w-sm">
          <label htmlFor={`notify-${productSlug}`} className="sr-only">
            Notify email
          </label>
          <input
            id={`notify-${productSlug}`}
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Notify me on restock..."
            className="flex-1 min-w-0 min-h-10 px-3 text-xs bg-white/10 border border-white/25 placeholder:text-white/50 outline-none focus:border-[#C8F000]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="min-h-10 px-4 bg-[#C8F000] text-[#0E0F12] text-xs font-semibold hover:brightness-95 whitespace-nowrap"
          >
            {submitting ? 'Saving...' : 'Notify Me'}
          </button>
        </form>
      )}
    </div>
  );
}
