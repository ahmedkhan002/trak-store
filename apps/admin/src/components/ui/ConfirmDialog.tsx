'use client';

import React, { useState } from 'react';
import { Dialog } from './Dialog';
import { inputBaseClass } from './FormField';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  requireTextMatch?: string;
  busy?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'danger',
  requireTextMatch,
  busy = false,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('');

  const matchOk = !requireTextMatch || typed.trim() === requireTextMatch;

  const handleConfirm = async () => {
    if (!matchOk || busy) return;
    await onConfirm();
    setTyped('');
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        setTyped('');
        onClose();
      }}
      title={title}
      size="sm"
    >
      <div className="space-y-4">
        <p className="text-sm sm:text-xs text-[#0E0F12] leading-relaxed">{description}</p>
        {requireTextMatch && (
          <div className="space-y-1.5">
            <label htmlFor="confirm-match-input" className="block text-xs font-semibold text-[#0E0F12]">
              Type <span className="font-mono bg-[#ECEAE4] px-1.5 py-0.5">{requireTextMatch}</span> to continue
            </label>
            <input
              id="confirm-match-input"
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className={inputBaseClass}
              placeholder={requireTextMatch}
            />
          </div>
        )}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTyped('');
              onClose();
            }}
            className="min-h-10 px-4 text-xs font-semibold border border-[#E2DFD7] bg-white text-[#0E0F12] hover:bg-[#F7F6F2]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!matchOk || busy}
            onClick={() => void handleConfirm()}
            className={`min-h-10 px-4 text-xs font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed ${
              tone === 'danger'
                ? 'bg-[#B53816] hover:bg-[#962D10]'
                : 'bg-[#0E0F12] hover:bg-[#23262E]'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
