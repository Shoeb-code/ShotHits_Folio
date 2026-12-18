'use client';

import React from 'react';

const CLAY_PALETTES: Record<string, { top: string; mid: string; base: string }> = {
  racing: { top: '#FDA4AF', mid: '#FB7185', base: '#E11D48' },
  adventure: { top: '#6EE7B7', mid: '#34D399', base: '#059669' },
  puzzle: { top: '#FDE047', mid: '#FACC15', base: '#CA8A04' },
  sports: { top: '#7DD3FC', mid: '#38BDF8', base: '#0284C7' },
  shooting: { top: '#FDBA74', mid: '#FB923C', base: '#EA580C' },
  arcade: { top: '#C4B5FD', mid: '#A78BFA', base: '#7C3AED' },
  simulation: { top: '#93C5FD', mid: '#60A5FA', base: '#2563EB' },
  multiplayer: { top: '#DDD6FE', mid: '#8B5CF6', base: '#6D28D9' },
  'casual-games': { top: '#FEF08A', mid: '#FBBF24', base: '#D97706' },
  '3d-games': { top: '#A5F3FC', mid: '#22D3EE', base: '#0891B2' },
};

export function CategoryIcon3D({ slug }: { slug: string }) {
  const pal = CLAY_PALETTES[slug] ?? CLAY_PALETTES.arcade;
  const gradId = `clay-cat-${slug}`;

  return (
    <svg viewBox="0 0 80 80" className="w-14 h-14 shrink-0 drop-shadow-sm" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="30%" cy="28%" r="72%">
          <stop offset="0%" stopColor={pal.top} />
          <stop offset="58%" stopColor={pal.mid} />
          <stop offset="100%" stopColor={pal.base} />
        </radialGradient>
      </defs>
      {/* Clay rounded badge base */}
      <rect x="6" y="8" width="68" height="66" rx="22" fill={`url(#${gradId})`} />
      <ellipse cx="26" cy="20" rx="14" ry="5" fill="#FFFFFF" opacity="0.35" />

      {/* Crisp clay 3D glyph per category */}
      {slug === 'racing' && (
        <g fill="#FFFFFF">
          <path d="M22 48 L28 34 H52 L58 48 Z" rx="6" />
          <circle cx="30" cy="51" r="6" fill="#1E1B4B" />
          <circle cx="50" cy="51" r="6" fill="#1E1B4B" />
          <rect x="33" y="29" width="14" height="6" rx="3" opacity="0.9" />
        </g>
      )}
      {slug === 'adventure' && (
        <g fill="#FFFFFF">
          <circle cx="40" cy="41" r="17" fill="none" stroke="#FFFFFF" strokeWidth="4.5" />
          <polygon points="40,29 46,41 40,53 34,41" fill="#FDE047" />
        </g>
      )}
      {slug === 'puzzle' && (
        <g fill="#FFFFFF">
          <rect x="25" y="27" width="26" height="26" rx="6" />
          <circle cx="38" cy="25" r="6" />
          <circle cx="53" cy="40" r="6" />
        </g>
      )}
      {slug === 'sports' && (
        <g fill="#FFFFFF">
          <path d="M27 28 H53 V38 C53 46 47 51 40 51 C33 51 27 46 27 38 Z" />
          <rect x="37" y="51" width="6" height="7" />
          <rect x="31" y="57" width="18" height="4" rx="2" />
        </g>
      )}
      {slug === 'shooting' && (
        <g stroke="#FFFFFF" strokeWidth="4" fill="none">
          <circle cx="40" cy="41" r="14" />
          <circle cx="40" cy="41" r="5" fill="#FFFFFF" />
          <path d="M40 22 V30 M40 52 V60 M21 41 H29 M51 41 H59" strokeLinecap="round" />
        </g>
      )}
      {slug === 'arcade' && (
        <g fill="#FFFFFF">
          <rect x="22" y="45" width="36" height="12" rx="6" />
          <rect x="38" y="32" width="4" height="14" rx="2" />
          <circle cx="40" cy="29" r="7" fill="#FDE047" />
        </g>
      )}
      {slug === 'simulation' && (
        <g fill="#FFFFFF">
          <circle cx="40" cy="41" r="14" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeDasharray="7 5" />
          <circle cx="40" cy="41" r="6" />
        </g>
      )}
      {slug === 'multiplayer' && (
        <g fill="#FFFFFF">
          <circle cx="32" cy="36" r="7" />
          <circle cx="48" cy="36" r="7" opacity="0.9" />
          <path d="M21 54 C21 47 26 44 32 44 C38 44 43 47 43 54 Z" />
          <path d="M37 54 C37 47 42 44 48 44 C54 44 59 47 59 54 Z" opacity="0.9" />
        </g>
      )}
      {slug === 'casual-games' && (
        <g fill="#FFFFFF">
          <polygon points="40,23 45,35 58,36 48,44 51,57 40,50 29,57 32,44 22,36 35,35" />
        </g>
      )}
      {slug === '3d-games' && (
        <g fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinejoin="round">
          <polygon points="40,23 56,32 56,50 40,59 24,50 24,32" fill="#FFFFFF" fillOpacity="0.2" />
          <path d="M24 32 L40 41 L56 32 M40 41 V59" />
        </g>
      )}
    </svg>
  );
}
