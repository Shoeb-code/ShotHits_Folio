'use client';

import type { GameHudState, PerformanceMetrics } from '@playgrid/game-sdk';
import type { GameRegistryEntry } from '@playgrid/shared-types';
import {
  ArrowLeft,
  Bot,
  Car,
  CircleDot,
  Copy,
  Crosshair,
  Droplets,
  Footprints,
  Gauge,
  HelpCircle,
  Hexagon,
  Layers,
  Maximize2,
  Minimize2,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React from 'react';
import type { GameVisualTheme } from './gameThemes';

function renderEmblem(emblem: GameVisualTheme['emblem'], color: string) {
  const cls = 'w-4 h-4';
  switch (emblem) {
    case 'bot':
      return <Bot className={cls} style={{ color }} />;
    case 'marble':
      return <CircleDot className={cls} style={{ color }} />;
    case 'gyro':
      return <Gauge className={cls} style={{ color }} />;
    case 'runner':
      return <Footprints className={cls} style={{ color }} />;
    case 'car':
      return <Car className={cls} style={{ color }} />;
    case 'crosshair':
      return <Crosshair className={cls} style={{ color }} />;
    case 'hex':
      return <Hexagon className={cls} style={{ color }} />;
    case 'orbit':
      return <Orbit className={cls} style={{ color }} />;
    case 'tower':
      return <Layers className={cls} style={{ color }} />;
    case 'snake':
      return <Sparkles className={cls} style={{ color }} />;
    case 'droplet':
      return <Droplets className={cls} style={{ color }} />;
  }
}

export function GameHeader({
  game,
  theme,
  hud,
  metrics,
  paused,
  muted,
  fullscreen,
  copiedCode,
  onExit,
  onTogglePause,
  onRestart,
  onToggleMute,
  onOpenSettings,
  onOpenHelp,
  onToggleFullscreen,
  onCopyRoomCode,
}: {
  game: GameRegistryEntry;
  theme: GameVisualTheme;
  hud: GameHudState;
  metrics: PerformanceMetrics | null;
  paused: boolean;
  muted: boolean;
  fullscreen: boolean;
  copiedCode: boolean;
  onExit: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onToggleFullscreen: () => void;
  onCopyRoomCode: () => void;
}) {
  const statusLabel = hud.statusText
    ? hud.statusText
    : typeof hud.lap === 'number'
      ? `LAP ${hud.lap}/${hud.totalLaps ?? 3}`
      : paused
        ? 'PAUSED'
        : null;

  const iconBtnCls =
    'inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-slate-700/80 bg-slate-900/85 hover:bg-slate-800/95 hover:border-slate-500 text-slate-200 hover:text-white text-xs font-bold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer';

  return (
    <header
      className={`${theme.roundedStyle} px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-[0_18px_42px_-16px_rgba(0,0,0,0.82)] backdrop-blur-md`}
      style={{
        background: theme.headerBg,
        border: `1px solid ${theme.borderColor}`,
      }}
    >
      {/* Left Section: Exit · Game Logo/Title · Mode/Status · Subtitle */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit game"
          title="Exit game"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-slate-700/80 bg-slate-900/80 hover:bg-rose-500/15 hover:border-rose-400/50 text-slate-200 hover:text-rose-200 text-xs font-extrabold tracking-wide transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Exit</span>
        </button>

        <div className="h-6 w-px bg-slate-700/70 shrink-0 hidden xs:block" />

        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
            style={{
              background: theme.pillBg,
              borderColor: theme.borderColor,
              boxShadow: `0 0 18px -6px ${theme.accentHex}`,
            }}
          >
            {renderEmblem(theme.emblem, theme.accentHex)}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white truncate">
                {game.title}
              </h1>
              {statusLabel && (
                <span
                  className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border truncate max-w-[190px]"
                  style={{
                    background: theme.pillBg,
                    color: theme.pillText,
                    borderColor: theme.borderColor,
                  }}
                >
                  {statusLabel}
                </span>
              )}
            </div>
            {!theme.hideTechnicalMeta && (
              <div className="flex items-center gap-2 text-[11px] text-slate-400 truncate">
                <span className="font-semibold text-slate-300 truncate">{theme.subtitle}</span>
                {metrics && process.env.NODE_ENV === 'development' && (
                  <>
                    <span className="text-slate-600">•</span>
                    <span className="font-mono font-bold" style={{ color: theme.accentHex }}>
                      {metrics.fps} FPS
                    </span>
                    <span className="hidden sm:inline text-slate-500 font-mono uppercase">
                      {metrics.backend}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Section: Pause/Resume · Restart · Sound · Settings · Help · Fullscreen */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
        {hud.roomCode && (
          <button
            type="button"
            onClick={onCopyRoomCode}
            aria-label="Copy private room code"
            title="Copy private room code"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs font-mono font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{hud.roomCode}</span>
            <Copy className="w-3 h-3" />
            {copiedCode && <span className="text-[10px] text-emerald-200">Copied</span>}
          </button>
        )}

        <button
          type="button"
          onClick={onTogglePause}
          aria-label={paused ? 'Resume game' : 'Pause game'}
          title={paused ? 'Resume (P)' : 'Pause (P)'}
          className={iconBtnCls}
          style={
            paused
              ? {
                  background: theme.pillBg,
                  borderColor: theme.accentHex,
                  color: theme.pillText,
                }
              : undefined
          }
        >
          {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
          <span className="hidden lg:inline">{paused ? 'Resume' : 'Pause'}</span>
        </button>

        <button
          type="button"
          onClick={onRestart}
          aria-label="Restart game"
          title="Restart round"
          className={iconBtnCls}
        >
          <RotateCcw className="w-4 h-4" />
          <span className="hidden xl:inline">Restart</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute audio' : 'Mute audio'}
          className={iconBtnCls}
          style={
            muted
              ? {
                  background: 'rgba(244, 63, 94, 0.16)',
                  borderColor: 'rgba(251, 113, 133, 0.45)',
                  color: '#FDA4AF',
                }
              : undefined
          }
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open game settings"
          title="Settings"
          className={iconBtnCls}
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Open game instructions"
          title="How to play"
          className={iconBtnCls}
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {game.launchConfig?.allowFullscreen !== false && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className={iconBtnCls}
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}
      </div>
    </header>
  );
}
