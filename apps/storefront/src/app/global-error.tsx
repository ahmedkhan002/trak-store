'use client';

import React from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F7F6F2] text-[#0E0F12] flex items-center justify-center p-6">
        <div className="max-w-md w-full border border-[#0E0F12] bg-white p-8 text-center space-y-4">
          <p className="font-mono text-xs uppercase tracking-wider text-[#B53816]">
            Storefront Recovery
          </p>
          <h1 className="text-2xl font-bold">An unexpected error occurred.</h1>
          <p className="text-sm text-[#575A63]">
            {error.message || 'Please reload to restore the storefront session.'}
          </p>
          <button
            type="button"
            onClick={reset}
            className="min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold"
          >
            Reload Storefront
          </button>
        </div>
      </body>
    </html>
  );
}
