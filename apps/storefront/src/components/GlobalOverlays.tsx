'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useStore } from '@/components/StoreProvider';

const CartDrawer = dynamic(
  () => import('@/components/CartDrawer').then((mod) => mod.CartDrawer),
  { ssr: false }
);

const SearchModal = dynamic(
  () => import('@/components/SearchModal').then((mod) => mod.SearchModal),
  { ssr: false }
);

export function GlobalOverlays() {
  const { isCartOpen, isSearchOpen } = useStore();
  return (
    <>
      {isCartOpen && <CartDrawer />}
      {isSearchOpen && <SearchModal />}
    </>
  );
}
