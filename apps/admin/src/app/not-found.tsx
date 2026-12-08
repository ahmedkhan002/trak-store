import React from 'react';
import Link from 'next/link';

export default function AdminNotFound() {
  return (
    <main
      id="admin-main-content"
      className="min-h-screen bg-[#F7F6F2] text-[#0E0F12] flex items-center justify-center p-6"
    >
      <div className="max-w-md w-full border border-[#0E0F12] bg-white p-8 space-y-4">
        <p className="font-mono text-xs text-[#575A63]">404 · Route Not Found</p>
        <h1 className="font-display text-2xl font-bold text-[#0E0F12]">
          Operations route does not exist.
        </h1>
        <p className="text-xs text-[#575A63]">
          Return to the dashboard or check the sidebar navigation.
        </p>
        <div className="pt-1 flex gap-3">
          <Link
            href="/"
            className="min-h-10 px-5 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
