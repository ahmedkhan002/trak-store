'use client';

import React from 'react';

export interface TabDefinition {
  id: string;
  label: string;
  badge?: string | number;
}

export function Tabs({
  tabs,
  activeTab,
  onChange,
  className = '',
}: {
  tabs: TabDefinition[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label="Section tabs"
      className={`flex items-center gap-1 border-b border-[#E2DFD7] overflow-x-auto ${className}`}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`min-h-11 sm:min-h-10 px-3.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors inline-flex items-center gap-2 ${
              selected
                ? 'border-[#0E0F12] text-[#0E0F12]'
                : 'border-transparent text-[#575A63] hover:text-[#0E0F12]'
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 bg-[#ECEAE4] text-[#0E0F12] tabular-nums">
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
