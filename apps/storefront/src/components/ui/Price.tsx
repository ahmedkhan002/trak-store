import React from 'react';
import { formatPKR } from '@trak/shared';

export function Price({
  paisa,
  compareAtPaisa,
  size = 'md',
}: {
  paisa: number;
  compareAtPaisa?: number | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'lg' ? 'text-2xl font-bold' : size === 'sm' ? 'text-xs font-semibold' : 'text-sm font-semibold';

  return (
    <div className="inline-flex items-baseline gap-2.5 tabular-nums font-mono">
      <span className={`${sizeClass} text-[#0E0F12]`}>{formatPKR(paisa)}</span>
      {compareAtPaisa != null && compareAtPaisa > paisa && (
        <span className="text-xs text-[#575A63] line-through">
          {formatPKR(compareAtPaisa)}
        </span>
      )}
    </div>
  );
}
