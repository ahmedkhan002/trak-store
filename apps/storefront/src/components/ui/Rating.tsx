import React from 'react';
import { Star } from 'lucide-react';

export function Rating({
  value,
  count,
}: {
  value: number;
  count?: number;
}) {
  const safeValue = Number.isFinite(value) ? value : 0;
  return (
    <div
      className="inline-flex items-center gap-1 text-xs text-[#0E0F12] tabular-nums"
      aria-label={`Rated ${safeValue.toFixed(1)} out of 5${count !== undefined ? ` across ${count} reviews` : ''}`}
    >
      <Star className="w-3.5 h-3.5 fill-[#0E0F12]" aria-hidden="true" />
      <span className="font-semibold">{safeValue.toFixed(1)}</span>
      {count !== undefined && <span className="text-[#575A63]">({count})</span>}
    </div>
  );
}
