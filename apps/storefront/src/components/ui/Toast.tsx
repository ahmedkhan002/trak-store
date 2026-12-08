'use client';

import React from 'react';
import { X } from 'lucide-react';

export interface ToastItem {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss?: (id: string) => void;
}) {
  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto px-4 py-3 text-sm font-medium border shadow-sm flex items-center justify-between gap-3 transition-transform ${
            t.tone === 'error'
              ? 'bg-[#D94E28] text-white border-[#B93C1A]'
              : t.tone === 'success'
                ? 'bg-[#0E0F12] text-[#F7F6F2] border-[#C8F000]/40'
                : 'bg-white text-[#0E0F12] border-black/15'
          }`}
        >
          <span>{t.message}</span>
          {onDismiss && (
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="p-1 opacity-75 hover:opacity-100 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
