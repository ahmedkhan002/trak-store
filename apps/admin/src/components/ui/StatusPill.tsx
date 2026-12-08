'use client';

import React from 'react';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'accent' | 'obsidian';

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-[#ECEAE4] text-[#0E0F12] border-[#D5D1C7]',
  success: 'bg-[#ECFDF5] text-[#14532D] border-[#A7F3D0]',
  warning: 'bg-[#FEFCE8] text-[#713F12] border-[#FDE047]',
  danger: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  accent: 'bg-[#C8F000] text-[#0E0F12] border-[#A3C700]',
  obsidian: 'bg-[#0E0F12] text-[#FFFFFF] border-[#0E0F12]',
};

const VALUE_TONES: Record<string, Tone> = {
  PUBLISHED: 'success',
  PAID: 'success',
  DELIVERED: 'success',
  ACTIVE: 'success',
  SENT: 'success',
  RETRY_SUCCEEDED: 'success',
  IN_STOCK: 'success',
  CONFIRMED: 'accent',
  PACKED: 'accent',
  SHIPPED: 'obsidian',
  DRAFT: 'warning',
  PENDING: 'warning',
  LOW_STOCK: 'warning',
  LOGGED_PREVIEW: 'warning',
  ARCHIVED: 'neutral',
  INACTIVE: 'neutral',
  CANCELLED: 'danger',
  FAILED: 'danger',
  REFUNDED: 'danger',
  OUT_OF_STOCK: 'danger',
  DISABLED: 'danger',
  OWNER: 'obsidian',
  ADMIN: 'obsidian',
  DEMO_ADMIN: 'warning',
};

export interface StatusPillProps {
  value: string;
  label?: string;
  tone?: Tone;
  className?: string;
}

export function StatusPill({ value, label, tone, className = '' }: StatusPillProps) {
  const normalized = value.toUpperCase().replaceAll(' ', '_');
  const resolvedTone = tone || VALUE_TONES[normalized] || 'neutral';
  const display = label ?? value.replaceAll('_', ' ');

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-semibold tracking-wide uppercase border rounded-sm whitespace-nowrap ${TONE_CLASSES[resolvedTone]} ${className}`}
    >
      {display}
    </span>
  );
}
