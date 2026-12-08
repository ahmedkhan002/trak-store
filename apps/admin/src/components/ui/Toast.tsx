'use client';

import React from 'react';
import { X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print"
    >
      {toasts.map((t) => {
        const bg =
          t.tone === 'error'
            ? 'bg-[#B53816] text-white border-[#7F1D1D]'
            : t.tone === 'info'
              ? 'bg-[#ECEAE4] text-[#0E0F12] border-[#0E0F12]'
              : 'bg-[#0E0F12] text-white border-[#0E0F12]';
        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${bg}`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="opacity-80 hover:opacity-100 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
