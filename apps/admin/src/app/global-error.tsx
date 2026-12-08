'use client';

import React from 'react';

export default function AdminGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F7F6F2] text-[#0E0F12] flex items-center justify-center p-6">
        <div className="max-w-md w-full border border-[#0E0F12] bg-white p-7 space-y-4">
          <p className="font-mono text-xs uppercase tracking-wider text-[#B53816]">
            Admin Console Recovery
          </p>
          <h1 className="text-xl font-bold">Unexpected console failure.</h1>
          <p className="text-xs text-[#575A63]">
            {error.message || 'Reload the operations console to continue.'}
          </p>
          <button
            type="button"
            onClick={reset}
            className="min-h-10 px-5 bg-[#0E0F12] text-white text-xs font-semibold"
          >
            Reload Console
          </button>
        </div>
      </body>
    </html>
  );
}
