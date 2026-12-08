'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Search, X } from 'lucide-react';
import { formatPKR } from '@trak/shared';
import { trackSearch } from '@/lib/analytics';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/components/StoreProvider';
import { Dialog } from '@/components/ui/Dialog';

interface Suggestion {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  pricePaisa: number;
  image: string;
  category: string;
}

export function SearchModal() {
  const { isSearchOpen, setSearchOpen } = useStore();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiFetch<{ suggestions: Suggestion[] }>(
          `/products/suggestions?q=${encodeURIComponent(trimmed)}`
        );
        setSuggestions(res.suggestions);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    trackSearch(query);
    setSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <Dialog
      open={isSearchOpen}
      onClose={() => setSearchOpen(false)}
      ariaLabel="Search TRAK catalog"
      maxWidthClass="max-w-2xl"
    >
      <div className="bg-[#F7F6F2]">
        <form
          onSubmit={submitSearch}
          className="flex items-center gap-3 px-4 h-14 border-b border-black/10 bg-white"
        >
          <Search className="w-4 h-4 text-[#575A63] shrink-0" />
          <label htmlFor="trak-global-search" className="sr-only">
            Search footwear catalog
          </label>
          <input
            id="trak-global-search"
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search silhouettes, materials, or collections (e.g. Apex, Runner, Suede)..."
            className="w-full text-sm bg-transparent outline-none text-[#0E0F12] placeholder:text-[#575A63]"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="min-w-11 min-h-11 inline-flex items-center justify-center text-[#575A63] hover:text-[#0E0F12]"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        <div className="p-4 max-h-[65vh] overflow-y-auto">
          {query.trim().length < 2 ? (
            <div className="py-4">
              <p className="text-xs font-medium text-[#575A63] mb-3">Quick Collections</p>
              <div className="flex flex-wrap gap-2">
                {['Apex', 'Runner', 'Court', 'Heel', 'Mule'].map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="min-h-10 px-3.5 text-xs font-medium bg-white border border-black/10 hover:border-black/40 transition-colors"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          ) : loading ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 bg-black/5 animate-pulse" />
              ))}
            </div>
          ) : suggestions.length === 0 ? (
            <p className="text-sm text-[#575A63] py-6 text-center">
              No footwear found for &ldquo;{query}&rdquo;. Try browsing the full exhibition.
            </p>
          ) : (
            <div className="divide-y divide-black/10">
              {suggestions.map((s) => (
                <Link
                  key={s.id}
                  href={`/products/${s.slug}`}
                  onClick={() => setSearchOpen(false)}
                  className="flex items-center gap-4 py-3 hover:bg-white px-2 transition-colors"
                >
                  <div className="relative w-14 h-14 bg-[#ECEAE4] shrink-0 overflow-hidden">
                    <Image src={s.image} alt={s.title} fill className="object-cover" sizes="56px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#0E0F12] truncate">{s.title}</p>
                    <p className="text-xs text-[#575A63] truncate">{s.subtitle}</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#0E0F12] shrink-0">
                    {formatPKR(s.pricePaisa)}
                  </span>
                </Link>
              ))}
              <button
                type="button"
                onClick={submitSearch}
                className="w-full min-h-11 py-3 text-xs font-semibold text-[#0E0F12] flex items-center justify-center gap-2 hover:bg-white"
              >
                <span>View all results for &ldquo;{query}&rdquo;</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
