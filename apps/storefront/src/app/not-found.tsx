import React from 'react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
      <p className="font-mono text-xs text-[#575A63]">404 · Page Missing</p>
      <h1 className="font-display text-4xl font-bold text-[#0E0F12]">
        This exhibition room does not exist.
      </h1>
      <p className="text-sm text-[#575A63]">
        Return to the main catalog or search for a silhouette by name.
      </p>
      <div className="pt-2 flex justify-center gap-3">
        <Link
          href="/"
          className="min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center"
        >
          Back to Home
        </Link>
        <Link
          href="/shop"
          className="min-h-11 px-6 border border-black/20 text-xs font-semibold inline-flex items-center"
        >
          Browse Catalog
        </Link>
      </div>
    </div>
  );
}
