'use client';

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => !el.hasAttribute('aria-hidden'));
}

export function Drawer({
  open,
  onClose,
  side = 'right',
  title,
  ariaLabel,
  headerIcon,
  children,
}: {
  open: boolean;
  onClose: () => void;
  side?: 'left' | 'right';
  title?: string;
  ariaLabel?: string;
  headerIcon?: React.ReactNode;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      if (!panelRef.current) return;
      const focusables = getFocusableElements(panelRef.current);
      if (focusables[0]) focusables[0].focus();
      else panelRef.current.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = getFocusableElements(panelRef.current);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title || 'Drawer'}
      className={`fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex ${
        side === 'right' ? 'justify-end' : 'justify-start'
      }`}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full max-w-md bg-[#F7F6F2] h-full flex flex-col shadow-2xl outline-none ${
          side === 'right' ? 'border-l border-black/15' : 'border-r border-black/15'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="px-6 h-16 flex items-center justify-between border-b border-black/10 bg-white shrink-0">
            <div className="flex items-center gap-2">
              {headerIcon}
              <h2 className="font-display text-base font-semibold tracking-tight text-[#0E0F12]">
                {title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="min-w-11 min-h-11 inline-flex items-center justify-center hover:bg-black/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
