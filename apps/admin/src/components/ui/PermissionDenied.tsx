'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

export function PermissionDenied({
  role,
  requiredPermission,
}: {
  role: string;
  requiredPermission: string;
}) {
  return (
    <div className="bg-white border border-[#E2DFD7] p-8 max-w-lg mx-auto my-8 space-y-4">
      <div className="flex items-center gap-3 text-[#B53816]">
        <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
        <h1 className="font-display text-lg font-bold text-[#0E0F12]">Access Restricted (403)</h1>
      </div>
      <p className="text-xs text-[#575A63] leading-relaxed">
        Your current role (<span className="font-mono font-semibold text-[#0E0F12]">{role}</span>) does not include the{' '}
        <span className="font-mono font-semibold text-[#0E0F12]">{requiredPermission}</span> permission required for this workspace.
      </p>
      <Link
        href="/"
        className="inline-flex items-center min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E]"
      >
        Return to Dashboard
      </Link>
    </div>
  );
}
