'use client';

import React from 'react';

export default function AdminErrorPage({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <main
      id="admin-main-content"
      className="min-h-screen bg-[#F7F6F2] text-[#0E0F12] flex items-center justify-center p-6"
    >
      <div className="max-w-md w-full border border-[#0E0F12] bg-white p-7 space-y-4">
        <p className="font-mono text-xs uppercase tracking-wider text-[#B53816]">
          Operations Recovery
        </p>
        <h1 className="font-display text-2xl font-bold text-[#0E0F12]">
          Admin view encountered an error.
        </h1>
        <p className="text-xs text-[#575A63] leading-relaxed">
          {error.message || 'Please retry loading this operations module.'}
        </p>
        <button
          type="button"
          onClick={reset}
          className="min-h-10 px-5 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E]"
        >
          Retry View
        </button>
      </div>
    </main>
  );
}
