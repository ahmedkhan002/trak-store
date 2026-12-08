import React from 'react';

export type BadgeTone = 'neutral' | 'volt' | 'alert' | 'success';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'text-[#0E0F12] border-black/15 bg-[#F7F6F2]',
  volt: 'text-[#0E0F12] border-[#0E0F12] bg-[#C8F000]',
  alert: 'text-[#B53816] border-[#B53816]/40 bg-[#B53816]/5',
  success: 'text-[#15803D] border-[#15803D]/40 bg-[#15803D]/5',
};

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold tracking-wide border ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
