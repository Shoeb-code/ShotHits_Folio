'use client';

import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import React from 'react';
import type { DiscoveryPortalEntry } from './discovery-logic';

export function DiscoveryControls({
  entries,
  selectedIndex,
  onSelectIndex,
  onResetAngle,
  compact = false,
}: {
  entries: DiscoveryPortalEntry[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onResetAngle?: () => void;
  compact?: boolean;
}) {
  if (entries.length === 0) return null;

  const stepPrev = () => {
    onSelectIndex((selectedIndex - 1 + entries.length) % entries.length);
  };

  const stepNext = () => {
    onSelectIndex((selectedIndex + 1) % entries.length);
  };

  return (
    <div
      role="group"
      aria-label="Portal selection controls"
      className={`flex items-center gap-2 ${
        compact ? 'flex-wrap justify-center' : 'flex-wrap justify-end'
      }`}
    >
      <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white/95 backdrop-blur-md border border-[#BAE6FD] shadow-[0_10px_24px_-12px_rgba(2,132,199,0.22)]">
        <button
          type="button"
          onClick={stepPrev}
          aria-label="Previous portal"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-600 hover:text-[#0284C7] hover:bg-[#F0F9FF] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1 px-0.5">
          {entries.map((entry, idx) => {
            const active = idx === selectedIndex;
            return (
              <button
                key={entry.game.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                aria-label={`Select ${entry.game.title} portal`}
                aria-pressed={active}
                className={`h-8 px-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
                  active
                    ? 'bg-[#0284C7] text-white shadow-[0_4px_10px_-3px_rgba(2,132,199,0.45)]'
                    : 'text-slate-600 hover:text-[#0284C7] hover:bg-[#F0F9FF]'
                }`}
              >
                <span className="sm:hidden">{idx + 1}</span>
                <span className="hidden sm:inline capitalize">
                  {entry.game.primaryCategory.replace('-', ' ')}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={stepNext}
          aria-label="Next portal"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-600 hover:text-[#0284C7] hover:bg-[#F0F9FF] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {onResetAngle && (
        <button
          type="button"
          onClick={onResetAngle}
          aria-label="Reset island camera angle"
          title="Reset island angle"
          className="w-10 h-10 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 hover:border-[#7DD3FC] text-slate-600 hover:text-[#0284C7] shadow-sm flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
