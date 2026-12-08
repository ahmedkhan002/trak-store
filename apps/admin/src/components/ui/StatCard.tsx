'use client';

import React from 'react';
import Link from 'next/link';

export interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  href?: string;
  tone?: 'default' | 'warning' | 'danger' | 'success';
}

export function StatCard({ label, value, hint, href, tone = 'default' }: StatCardProps) {
  const valueColor =
    tone === 'danger'
      ? 'text-[#B53816]'
      : tone === 'warning'
        ? 'text-[#A16207]'
        : tone === 'success'
          ? 'text-[#15803D]'
          : 'text-[#0E0F12]';

  const inner = (
    <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 h-full flex flex-col justify-between transition-colors hover:border-[#C9C4B8]">
      <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#575A63]">
        {label}
      </p>
      <p className={`mt-2 text-2xl sm:text-[26px] font-display font-bold tabular-nums tracking-tight ${valueColor}`}>
        {value}
      </p>
      {hint && <p className="mt-1.5 text-xs text-[#575A63] truncate">{hint}</p>}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block focus:outline-none focus:ring-2 focus:ring-[#0E0F12]">
        {inner}
      </Link>
    );
  }

  return inner;
}
