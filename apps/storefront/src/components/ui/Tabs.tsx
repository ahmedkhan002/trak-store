'use client';

import React, { useId, useState } from 'react';

export interface TabItem {
  id: string;
  label: string;
  content: React.ReactNode;
}

export function Tabs({
  items,
  defaultTabId,
  ariaLabel = 'Content sections',
}: {
  items: TabItem[];
  defaultTabId?: string;
  ariaLabel?: string;
}) {
  const [activeId, setActiveId] = useState(defaultTabId || items[0]?.id || '');
  const baseId = useId();

  const onKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = items[(idx + 1) % items.length];
      if (next) setActiveId(next.id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = items[(idx - 1 + items.length) % items.length];
      if (prev) setActiveId(prev.id);
    }
  };

  const activeItem = items.find((t) => t.id === activeId) || items[0];

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label={ariaLabel} className="flex border-b border-black/10 gap-2 overflow-x-auto">
        {items.map((item, idx) => {
          const selected = item.id === activeItem?.id;
          return (
            <button
              key={item.id}
              id={`${baseId}-tab-${item.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(item.id)}
              onKeyDown={(e) => onKeyDown(e, idx)}
              className={`min-h-11 px-4 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                selected
                  ? 'border-[#0E0F12] text-[#0E0F12]'
                  : 'border-transparent text-[#575A63] hover:text-[#0E0F12]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {activeItem && (
        <div
          id={`${baseId}-panel-${activeItem.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
