'use client';

import React from 'react';
import { SHOE_SIZE_CONVERSION } from '@trak/shared';
import { Dialog } from '@/components/ui/Dialog';

export function SizeGuideDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="EU / UK / US Size Conversion"
      maxWidthClass="max-w-lg"
    >
      <div
        tabIndex={0}
        role="region"
        aria-label="Size conversion table"
        className="p-6 overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#0E0F12]"
      >
        <table className="w-full text-xs text-left border-collapse tabular-nums">
          <thead>
            <tr className="border-b border-black/15 text-[#575A63]">
              <th className="py-2 pr-3">EU</th>
              <th className="py-2 pr-3">UK</th>
              <th className="py-2 pr-3">US Men</th>
              <th className="py-2 pr-3">US Women</th>
              <th className="py-2">Foot (cm)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10 font-mono">
            {SHOE_SIZE_CONVERSION.map((row) => (
              <tr key={row.eu}>
                <td className="py-2 pr-3 font-semibold">{row.eu}</td>
                <td className="py-2 pr-3">{row.uk}</td>
                <td className="py-2 pr-3">{row.usMen}</td>
                <td className="py-2 pr-3">{row.usWomen}</td>
                <td className="py-2">{row.footCm}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
