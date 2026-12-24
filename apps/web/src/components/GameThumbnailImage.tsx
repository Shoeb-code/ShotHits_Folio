'use client';

import type { MotionStyle } from 'motion/react';
import { motion } from 'motion/react';
import React, { useEffect, useState } from 'react';

interface FallbackPalette {
  bg: string;
  accent: string;
  secondary: string;
  kind: 'tower' | 'snake' | 'marble' | 'water' | 'mathbot' | 'gyro' | 'racing' | 'runner' | 'arena' | 'hex' | 'orbit' | 'default';
}

function resolvePalette(slug?: string, category?: string): FallbackPalette {
  switch (slug) {
    case 'tower-master-3d':
      return { bg: 'linear-gradient(135deg, #14233C 0%, #28436B 65%, #8A4D2F 100%)', accent: '#F59E0B', secondary: '#7B8CDE', kind: 'tower' };
    case 'snake-evolution-3d':
      return { bg: 'linear-gradient(135deg, #10182B 0%, #172238 60%, #084E41 100%)', accent: '#20D99A', secondary: '#FFB52E', kind: 'snake' };
    case 'marble-rush-3d':
      return { bg: 'linear-gradient(135deg, #071936 0%, #0F3566 100%)', accent: '#38BDF8', secondary: '#FDE047', kind: 'marble' };
    case 'water-sort-3d':
      return { bg: 'linear-gradient(135deg, #091326 0%, #15294A 100%)', accent: '#38BDF8', secondary: '#A855F7', kind: 'water' };
    case 'mathbot-rush-3d':
      return { bg: 'linear-gradient(135deg, #061428 0%, #112A52 100%)', accent: '#22D3EE', secondary: '#3B82F6', kind: 'mathbot' };
    case 'robot-balance-3d':
      return { bg: 'linear-gradient(135deg, #0A1326 0%, #17294B 100%)', accent: '#0EA5E9', secondary: '#FACC15', kind: 'gyro' };
    case 'apex-circuit-3d':
      return { bg: 'linear-gradient(135deg, #0B1220 0%, #1B2C48 100%)', accent: '#38BDF8', secondary: '#FB7185', kind: 'racing' };
    case 'stratos-runner-3d':
      return { bg: 'linear-gradient(135deg, #0B162C 0%, #1C2E52 100%)', accent: '#38BDF8', secondary: '#34D399', kind: 'runner' };
    case 'strike-sector-arena':
      return { bg: 'linear-gradient(135deg, #111329 0%, #241942 100%)', accent: '#34D399', secondary: '#F43F5E', kind: 'arena' };
    case 'hexgrid-vault':
      return { bg: 'linear-gradient(135deg, #0B1324 0%, #1C2645 100%)', accent: '#22D3EE', secondary: '#818CF8', kind: 'hex' };
    case 'orbit-pulse':
      return { bg: 'linear-gradient(135deg, #12102B 0%, #23194D 100%)', accent: '#818CF8', secondary: '#FB7185', kind: 'orbit' };
    default: {
      const cat = (category ?? '').toLowerCase();
      if (cat.includes('racing')) return { bg: 'linear-gradient(135deg, #0B1220 0%, #1B2C48 100%)', accent: '#38BDF8', secondary: '#FB7185', kind: 'racing' };
      if (cat.includes('puzzle')) return { bg: 'linear-gradient(135deg, #091326 0%, #1C2645 100%)', accent: '#A855F7', secondary: '#38BDF8', kind: 'hex' };
      return { bg: 'linear-gradient(135deg, #0A1326 0%, #172A4D 100%)', accent: '#38BDF8', secondary: '#20D99A', kind: 'default' };
    }
  }
}

function renderGameArtworkSvg(kind: FallbackPalette['kind'], accent: string, secondary: string): React.ReactNode {
  switch (kind) {
    case 'tower':
      return (
        <svg viewBox="0 0 240 150" className="w-[62%] h-[62%] drop-shadow-xl" fill="none" aria-hidden="true">
          <polygon points="120,104 172,126 120,146 68,126" fill="#0F172A" />
          <polygon points="120,86 164,105 120,124 76,105" fill="#E39D69" />
          <polygon points="76,105 120,124 120,136 76,117" fill="#B86449" />
          <polygon points="164,105 120,124 120,136 164,117" fill="#9A4E37" />
          <polygon points="120,62 160,80 120,98 80,80" fill="#73BC9B" />
          <polygon points="80,80 120,98 120,109 80,91" fill="#549B7C" />
          <polygon points="160,80 120,98 120,109 160,91" fill="#3F7E62" />
          <polygon points="104,34 144,52 104,70 64,52" fill={secondary} />
          <polygon points="64,52 104,70 104,80 64,62" fill="#4E5FB8" />
          <polygon points="144,52 104,70 104,80 144,62" fill="#394899" />
          <polygon points="120,54 168,75 120,96 72,75" stroke={accent} strokeWidth="2.5" opacity="0.85" />
        </svg>
      );
    case 'snake':
      return (
        <svg viewBox="0 0 240 150" className="w-[64%] h-[64%] drop-shadow-xl" fill="none" aria-hidden="true">
          <polygon points="120,38 208,82 120,126 32,82" fill="#263653" stroke="#8FFFCB" strokeOpacity="0.28" strokeWidth="2" />
          <path d="M62 88 C78 66, 102 68, 114 82 C128 96, 148 96, 162 82" stroke={accent} strokeWidth="14" strokeLinecap="round" />
          <circle cx="164" cy="80" r="10" fill={accent} stroke="#8FFFCB" strokeWidth="1.5" />
          <circle cx="168" cy="76" r="2.2" fill="#10182B" />
          <circle cx="167" cy="84" r="2.2" fill="#10182B" />
          <polygon points="190,66 198,75 190,84 182,75" fill={secondary} />
        </svg>
      );
    case 'marble':
      return (
        <svg viewBox="0 0 240 150" className="w-[62%] h-[62%] drop-shadow-xl" fill="none" aria-hidden="true">
          <path d="M32 120 C75 88, 120 75, 162 60 C186 52, 200 42, 212 34" stroke="#E2E8F0" strokeWidth="16" strokeLinecap="round" />
          <circle cx="120" cy="72" r="22" fill={accent} stroke="#BAE6FD" strokeWidth="2.5" />
          <circle cx="113" cy="64" r="5" fill="#FFFFFF" fillOpacity="0.65" />
          <polygon points="178,42 185,52 178,62 171,52" fill={secondary} />
        </svg>
      );
    case 'water':
      return (
        <svg viewBox="0 0 240 150" className="w-[62%] h-[62%] drop-shadow-xl" fill="none" aria-hidden="true">
          <rect x="64" y="34" width="24" height="82" rx="12" fill="#0F172A" stroke="#BAE6FD" strokeWidth="2" />
          <rect x="68" y="64" width="16" height="48" rx="8" fill={accent} />
          <rect x="108" y="28" width="24" height="88" rx="12" fill="#0F172A" stroke="#BAE6FD" strokeWidth="2" />
          <rect x="112" y="54" width="16" height="58" rx="8" fill={secondary} />
          <rect x="152" y="34" width="24" height="82" rx="12" fill="#0F172A" stroke="#BAE6FD" strokeWidth="2" />
          <rect x="156" y="76" width="16" height="36" rx="8" fill="#34D399" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 240 150" className="w-[56%] h-[56%] drop-shadow-lg" fill="none" aria-hidden="true">
          <rect x="62" y="42" width="116" height="66" rx="24" fill="rgba(255,255,255,0.12)" stroke={accent} strokeWidth="3" />
          <rect x="84" y="68" width="24" height="8" rx="4" fill={accent} />
          <rect x="92" y="60" width="8" height="24" rx="4" fill={accent} />
          <circle cx="144" cy="68" r="6" fill={secondary} />
          <circle cx="158" cy="80" r="6" fill={accent} />
        </svg>
      );
  }
}

export function GameThumbnailImage({
  src,
  slug,
  title,
  primaryCategory,
  gameType,
  alt,
  className = 'w-full h-full object-cover',
  loading = 'lazy',
  compact = false,
  motionStyle,
}: {
  src?: string | null;
  slug?: string;
  title: string;
  primaryCategory?: string;
  gameType?: '2d' | '3d';
  alt?: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  compact?: boolean;
  motionStyle?: MotionStyle;
}) {
  const cleanSrc = src?.trim() || '';
  const slugFallbackSrc = slug ? `/thumbnails/${slug}.svg` : '';

  const [phase, setPhase] = useState<'primary' | 'slug_retry' | 'fallback'>(() =>
    cleanSrc ? 'primary' : slugFallbackSrc ? 'slug_retry' : 'fallback'
  );

  useEffect(() => {
    setPhase(cleanSrc ? 'primary' : slugFallbackSrc ? 'slug_retry' : 'fallback');
  }, [cleanSrc, slugFallbackSrc]);

  const activeUrl = phase === 'primary' ? cleanSrc : phase === 'slug_retry' ? slugFallbackSrc : '';

  const handleError = () => {
    if (phase === 'primary' && slugFallbackSrc && slugFallbackSrc !== cleanSrc) {
      setPhase('slug_retry');
    } else {
      setPhase('fallback');
    }
  };

  if (phase !== 'fallback' && activeUrl) {
    if (motionStyle) {
      return (
        <motion.img
          src={activeUrl}
          alt={alt ?? title}
          loading={loading}
          style={motionStyle}
          onError={handleError}
          className={className}
        />
      );
    }
    return (
      <img
        src={activeUrl}
        alt={alt ?? title}
        loading={loading}
        onError={handleError}
        className={className}
      />
    );
  }

  const palette = resolvePalette(slug, primaryCategory);
  return (
    <motion.div
      role="img"
      aria-label={alt ?? title}
      style={{
        background: palette.bg,
        ...(motionStyle ?? {}),
      }}
      className="w-full h-full relative flex flex-col items-center justify-center overflow-hidden select-none p-2"
    >
      {renderGameArtworkSvg(palette.kind, palette.accent, palette.secondary)}
      {!compact && (
        <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 pointer-events-none">
          <span className="truncate text-[11px] font-black tracking-wide text-white/90 drop-shadow">
            {title}
          </span>
          {gameType && (
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase border shrink-0"
              style={{
                borderColor: `${palette.accent}66`,
                color: palette.accent,
                background: 'rgba(7,12,24,0.65)',
              }}
            >
              {gameType}
            </span>
          )}
        </div>
      )}
    </motion.div>
  );
}
