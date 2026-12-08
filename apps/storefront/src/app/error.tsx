'use client';

import React from 'react';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
      <p className="font-mono text-xs text-[#B53816]">Runtime Recovery</p>
      <h1 className="font-display text-3xl font-bold text-[#0E0F12]">
        Something interrupted this view.
      </h1>
      <p className="text-sm text-[#575A63]">
        {error.message || 'Please try reloading the section.'}
      </p>
      <button
        type="button"
        onClick={reset}
        className="min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold"
      >
        Try Again
      </button>
    </div>
  );
}
