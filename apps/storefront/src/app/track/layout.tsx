import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Track Order',
  robots: { index: false, follow: false },
};

export default function TrackLayout({ children }: { children: React.ReactNode }) {
  return children;
}
