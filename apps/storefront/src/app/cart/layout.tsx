import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Exhibition Bag',
  robots: { index: false, follow: false },
};

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
