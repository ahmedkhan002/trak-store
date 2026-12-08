'use client';

import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface AccordionEntry {
  id: string;
  kicker?: string;
  question: string;
  answer: React.ReactNode;
}

export function Accordion({
  items,
  allowMultiple = false,
  defaultOpenIds = [],
}: {
  items: AccordionEntry[];
  allowMultiple?: boolean;
  defaultOpenIds?: string[];
}) {
  const [openIds, setOpenIds] = useState<string[]>(defaultOpenIds);
  const baseId = useId();

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const isOpen = prev.includes(id);
      if (isOpen) return prev.filter((x) => x !== id);
      return allowMultiple ? [...prev, id] : [id];
    });
  };

  return (
    <div className="divide-y divide-black/10 bg-white border border-black/10">
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const buttonId = `${baseId}-btn-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;
        return (
          <div key={item.id}>
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                className="w-full min-h-14 px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F7F6F2]/60 transition-colors"
              >
                <div className="space-y-0.5">
                  {item.kicker && (
                    <span className="block text-xs font-medium text-[#575A63]">{item.kicker}</span>
                  )}
                  <span className="font-display text-base md:text-lg font-semibold text-[#0E0F12]">
                    {item.question}
                  </span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#0E0F12] shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </h3>
            {isOpen && (
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className="px-6 pb-5 text-sm text-[#575A63] leading-relaxed"
              >
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
