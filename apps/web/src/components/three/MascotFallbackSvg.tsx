'use client';

import React from 'react';

export type MascotVariant = 'blue' | 'purple' | 'yellow' | 'green' | 'coral' | 'peach';

export const MASCOT_COLORS: Record<
  MascotVariant,
  { main: string; shade: string; highlight: string; antenna: string }
> = {
  blue: { main: '#0EA5E9', shade: '#0369A1', highlight: '#E0F2FE', antenna: '#38BDF8' },
  purple: { main: '#8B5CF6', shade: '#6D28D9', highlight: '#DDD6FE', antenna: '#34D399' },
  yellow: { main: '#FACC15', shade: '#CA8A04', highlight: '#FEF08A', antenna: '#FB7185' },
  green: { main: '#34D399', shade: '#059669', highlight: '#A7F3D0', antenna: '#FACC15' },
  coral: { main: '#FB7185', shade: '#E11D48', highlight: '#FECDD3', antenna: '#38BDF8' },
  peach: { main: '#FDBA74', shade: '#EA580C', highlight: '#FED7AA', antenna: '#8B5CF6' },
};

export function MascotFallbackSvg({
  variant = 'blue',
  className = 'w-full h-full',
  pointDirection,
}: {
  variant?: MascotVariant;
  className?: string;
  pointDirection?: 'left' | 'right';
}) {
  const c = MASCOT_COLORS[variant];
  const gradId = `mascot-clay-${variant}`;

  return (
    <svg viewBox="0 0 220 240" fill="none" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={c.highlight} />
          <stop offset="55%" stopColor={c.main} />
          <stop offset="100%" stopColor={c.shade} />
        </radialGradient>
      </defs>
      {/* Ground shadow */}
      <ellipse cx="110" cy="222" rx="52" ry="10" fill="#1E1B4B" opacity="0.1" />
      {/* Antenna */}
      <rect x="106" y="22" width="8" height="26" rx="4" fill={c.main} />
      <circle cx="110" cy="20" r="12" fill={c.antenna} />
      {/* Legs */}
      <rect x="76" y="176" width="22" height="34" rx="11" fill={c.shade} />
      <rect x="122" y="176" width="22" height="34" rx="11" fill={c.shade} />
      <ellipse cx="87" cy="210" rx="15" ry="9" fill="#FFFFFF" />
      <ellipse cx="133" cy="210" rx="15" ry="9" fill="#FFFFFF" />
      {/* Arms */}
      <rect
        x={pointDirection === 'left' ? '26' : '44'}
        y={pointDirection === 'left' ? '114' : '122'}
        width={pointDirection === 'left' ? '44' : '24'}
        height="22"
        rx="11"
        transform={pointDirection === 'left' ? 'rotate(-10 40 124)' : 'rotate(24 56 132)'}
        fill={c.main}
      />
      <rect
        x={pointDirection === 'right' ? '148' : '152'}
        y={pointDirection === 'right' ? '114' : '122'}
        width={pointDirection === 'right' ? '44' : '24'}
        height="22"
        rx="11"
        transform={pointDirection === 'right' ? 'rotate(10 165 124)' : 'rotate(-24 164 132)'}
        fill={c.main}
      />
      {/* Body */}
      <rect x="64" y="110" width="92" height="82" rx="42" fill={`url(#${gradId})`} />
      <ellipse cx="110" cy="154" rx="28" ry="25" fill="#FFFFFF" opacity="0.92" />
      {/* Head */}
      <ellipse cx="110" cy="84" rx="52" ry="46" fill={`url(#${gradId})`} />
      {/* Eyes */}
      <ellipse cx="90" cy="82" rx="8" ry="10" fill="#1E1B4B" />
      <ellipse cx="130" cy="82" rx="8" ry="10" fill="#1E1B4B" />
      <circle cx="93" cy="78" r="3" fill="#FFFFFF" />
      <circle cx="133" cy="78" r="3" fill="#FFFFFF" />
      {/* Cheeks */}
      <ellipse cx="75" cy="95" rx="8" ry="5" fill="#FDA4AF" opacity="0.8" />
      <ellipse cx="145" cy="95" rx="8" ry="5" fill="#FDA4AF" opacity="0.8" />
      {/* Smile */}
      <path d="M98 96 Q110 107 122 96" stroke="#1E1B4B" strokeWidth="4.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}
