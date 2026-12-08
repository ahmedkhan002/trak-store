'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '@/components/StoreProvider';
import { Drawer } from '@/components/ui/Drawer';

export function SiteHeader({
  announcementText,
  announcementLink,
}: {
  announcementText: string;
  announcementLink: string;
}) {
  const { cartCount, setCartOpen, setSearchOpen, user } = useStore();
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="sticky top-0 z-40 w-full bg-[#F7F6F2]/95 backdrop-blur-md border-b border-black/10">
      {!announcementDismissed && (
        <div className="bg-[#0E0F12] text-[#F7F6F2] text-xs px-4 h-9 flex items-center justify-between gap-4">
          <div className="w-6 shrink-0" aria-hidden="true" />
          <Link
            href={announcementLink || '/shop'}
            className="truncate text-center hover:text-[#C8F000] transition-colors"
          >
            {announcementText}
          </Link>
          <button
            type="button"
            onClick={() => setAnnouncementDismissed(true)}
            aria-label="Dismiss announcement"
            className="min-w-8 min-h-8 inline-flex items-center justify-center text-white/70 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Strict 3-zone Top Bar Contract */}
      <header className="max-w-[1440px] mx-auto px-3 sm:px-4 md:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <Link
          href="/"
          className="font-display text-lg sm:text-xl font-bold tracking-[0.14em] text-[#0E0F12] whitespace-nowrap shrink-0"
        >
          TRAK
        </Link>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#575A63]"
        >
          <Link
            href="/shop"
            className="hover:text-[#0E0F12] transition-colors whitespace-nowrap shrink-0"
          >
            Exhibition
          </Link>
          <Link
            href="/collections"
            className="hover:text-[#0E0F12] transition-colors whitespace-nowrap shrink-0"
          >
            Collections
          </Link>
          <Link
            href="/journal"
            className="hover:text-[#0E0F12] transition-colors whitespace-nowrap shrink-0"
          >
            Journal
          </Link>
          <Link
            href="/track"
            className="hover:text-[#0E0F12] transition-colors whitespace-nowrap shrink-0"
          >
            Track Order
          </Link>
          <Link
            href="/about"
            className="hover:text-[#0E0F12] transition-colors whitespace-nowrap shrink-0"
          >
            Atelier
          </Link>
        </nav>

        {/* Zone 3: Action cluster */}
        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search catalog"
            className="min-w-10 sm:min-w-11 min-h-11 inline-flex items-center justify-center text-[#0E0F12] hover:bg-black/5 transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>
          <Link
            href="/account"
            aria-label={user ? `Account (${user.name})` : 'Sign in or view account'}
            className="min-w-10 sm:min-w-11 min-h-11 inline-flex items-center justify-center text-[#0E0F12] hover:bg-black/5 transition-colors"
          >
            <User className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Open bag with ${cartCount} items`}
            className="min-h-11 px-2.5 sm:px-4 py-2 bg-[#0E0F12] text-[#F7F6F2] text-xs font-semibold tracking-wide hover:bg-[#14171F] transition-colors inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 tabular-nums"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Bag ({cartCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            className="md:hidden min-w-10 sm:min-w-11 min-h-11 inline-flex items-center justify-center text-[#0E0F12]"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      <Drawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        side="left"
        title="TRAK Navigation"
        ariaLabel="Mobile Navigation"
      >
        <nav aria-label="Mobile Navigation" className="p-4 flex flex-col gap-1 flex-1 overflow-y-auto">
          {[
            { href: '/shop', label: 'Exhibition Catalog' },
            { href: '/collections', label: 'Collections & Drops' },
            { href: '/journal', label: 'Journal & Field Notes' },
            { href: '/track', label: 'Track Order' },
            { href: '/about', label: 'About Atelier' },
            { href: '/size-guide', label: 'Size Guide (EU / UK / US)' },
            { href: '/shipping-returns', label: 'Shipping & Returns' },
            { href: '/faq', label: 'FAQ' },
            { href: '/account', label: user ? `Account (${user.name})` : 'Sign In / Account' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-12 px-3 flex items-center text-sm font-medium text-[#0E0F12] hover:bg-white border-b border-black/5"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="p-4 border-t border-black/10 bg-white text-xs text-[#575A63]">
          Demo project, no real orders or payments.
        </div>
      </Drawer>
    </div>
  );
}
