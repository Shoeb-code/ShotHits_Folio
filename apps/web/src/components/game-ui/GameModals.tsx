'use client';

import type { GameHudState } from '@playgrid/game-sdk';
import type { GameRegistryEntry, GraphicsBackend, GraphicsQuality } from '@playgrid/shared-types';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Gamepad2,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import type { GameVisualTheme } from './gameThemes';

export type ShellModalKind =
  | null
  | 'pause'
  | 'settings'
  | 'instructions'
  | 'confirm_restart'
  | 'confirm_exit'
  | 'gameover';

function ModalFrame({
  open,
  title,
  theme,
  maxWidth = 'max-w-md',
  shake = false,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  theme: GameVisualTheme;
  maxWidth?: string;
  shake?: boolean;
  onClose?: () => void;
  children: React.ReactNode;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cardRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-[fadeIn_160ms_ease-out] motion-reduce:animate-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto ${theme.roundedStyle} bg-gradient-to-b from-[#0D1529] to-[#060B16] text-slate-100 shadow-[0_28px_72px_-16px_rgba(0,0,0,0.9)] outline-none p-5 sm:p-6 transition-transform duration-200 ${
          shake ? 'motion-safe:animate-[shake_320ms_ease]' : ''
        }`}
        style={{
          border: `1px solid ${theme.borderColor}`,
          boxShadow: `0 28px 72px -16px rgba(0,0,0,0.9), inset 0 1px 0 rgba(255,255,255,0.08)`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function GameModals({
  activeModal,
  game,
  theme,
  hud,
  bestScore,
  prefs,
  webGpuSupported,
  onClose,
  onResume,
  onRequestRestart,
  onConfirmRestart,
  onRequestExit,
  onConfirmExit,
  onOpenSettings,
  onOpenInstructions,
  onToggleMute,
  onChangeVolume,
  onChangeSensitivity,
  onChangeQuality,
  onChangeAdaptiveRes,
  onChangeBackend,
  onResetSettings,
}: {
  activeModal: ShellModalKind;
  game: GameRegistryEntry;
  theme: GameVisualTheme;
  hud: GameHudState;
  bestScore: number;
  prefs: {
    muted: boolean;
    volume: number;
    sensitivity: number;
    quality: GraphicsQuality;
    adaptiveResolution: boolean;
    preferredBackend: GraphicsBackend;
  };
  webGpuSupported: boolean;
  onClose: () => void;
  onResume: () => void;
  onRequestRestart: () => void;
  onConfirmRestart: () => void;
  onRequestExit: () => void;
  onConfirmExit: () => void;
  onOpenSettings: () => void;
  onOpenInstructions: () => void;
  onToggleMute: () => void;
  onChangeVolume: (v: number) => void;
  onChangeSensitivity: (s: number) => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onChangeAdaptiveRes: (enabled: boolean) => void;
  onChangeBackend: (b: GraphicsBackend) => void;
  onResetSettings: () => void;
}) {
  const score = hud.score ?? 0;
  const displayBest = Math.max(score, bestScore);
  const coinsEst = hud.coins ?? Math.floor(score / 40);
  const xpEst = Math.max(15, Math.round(score / 12));

  return (
    <>
      {/* PAUSE MODAL */}
      <ModalFrame open={activeModal === 'pause'} title="Game Paused" theme={theme} maxWidth="max-w-sm" onClose={onResume}>
        <div className="text-center space-y-4">
          <div
            className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center border"
            style={{ background: theme.pillBg, borderColor: theme.borderColor }}
          >
            <Pause className="w-5 h-5" style={{ color: theme.accentHex }} />
          </div>
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.16em]" style={{ color: theme.accentHex }}>
              {game.title}
            </div>
            <h2 className="text-2xl font-black text-white mt-0.5">Game Paused</h2>
            <p className="text-xs text-slate-400 mt-1">Gameplay &amp; match timers are paused safely.</p>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={onResume}
              className="w-full h-11 rounded-xl font-black text-sm text-slate-950 flex items-center justify-center gap-2 transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer"
              style={{ background: theme.accentHex }}
            >
              <Play className="w-4 h-4 fill-slate-950" /> Resume Game
            </button>
            <button
              type="button"
              onClick={onRequestRestart}
              className="w-full h-10 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700 text-slate-100 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Restart Game
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenSettings}
                className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" /> Sound Settings
              </button>
              <button
                type="button"
                onClick={onOpenInstructions}
                className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" /> Instructions
              </button>
            </div>
            <button
              type="button"
              onClick={onRequestExit}
              className="w-full h-10 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-300 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Exit Game
            </button>
          </div>
        </div>
      </ModalFrame>

      {/* SETTINGS MODAL (All Games) */}
      <ModalFrame open={activeModal === 'settings'} title="Game Settings" theme={theme} maxWidth="max-w-md" onClose={onClose}>
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center border"
                style={{ background: theme.pillBg, borderColor: theme.borderColor }}
              >
                <Sliders className="w-4 h-4" style={{ color: theme.accentHex }} />
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.14em]" style={{ color: theme.accentHex }}>
                  {game.title}
                </div>
                <h2 className="text-lg font-black text-white">Audio, Controls &amp; Graphics</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Audio Controls */}
          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                {prefs.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" style={{ color: theme.accentHex }} />}
                Master Audio
              </span>
              <button
                type="button"
                onClick={onToggleMute}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                  prefs.muted
                    ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                    : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                }`}
              >
                {prefs.muted ? 'Muted' : 'Active'}
              </button>
            </div>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-slate-300">
                <span>Master &amp; Effects Volume</span>
                <span style={{ color: theme.accentHex }}>{Math.round(prefs.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(prefs.volume * 100)}
                onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </label>
          </div>

          {/* Control Sensitivity */}
          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-slate-300">
                <span>Control &amp; Camera Sensitivity</span>
                <span style={{ color: theme.accentHex }}>{prefs.sensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={50}
                max={160}
                step={10}
                value={Math.round(prefs.sensitivity * 100)}
                onChange={(e) => onChangeSensitivity(Number(e.target.value) / 100)}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </label>
          </div>

          {/* 3D Graphics Quality (when supported) */}
          {game.gameType === '3d' && (
            <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                3D Graphics Quality
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['low', 'medium', 'high'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChangeQuality(q)}
                    className={`h-9 rounded-xl text-xs font-extrabold uppercase tracking-wider border transition-all cursor-pointer ${
                      prefs.quality === q
                        ? 'text-slate-950'
                        : 'bg-slate-950/80 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                    style={
                      prefs.quality === q
                        ? { background: theme.accentHex, borderColor: theme.accentHex }
                        : undefined
                    }
                  >
                    {q}
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-slate-200">Adaptive Resolution</div>
                  <div className="text-[11px] text-slate-400">Holds target 60 FPS automatically</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.adaptiveResolution}
                  onChange={(e) => onChangeAdaptiveRes(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400 cursor-pointer"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onChangeBackend('webgl2')}
                  className={`h-9 rounded-xl text-xs font-bold border cursor-pointer ${
                    prefs.preferredBackend === 'webgl2'
                      ? 'bg-slate-800 border-cyan-400/70 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  WebGL 2
                </button>
                <button
                  type="button"
                  disabled={!webGpuSupported}
                  onClick={() => onChangeBackend('webgpu')}
                  className={`h-9 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    prefs.preferredBackend === 'webgpu'
                      ? 'bg-slate-800 border-cyan-400/70 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  WebGPU {webGpuSupported ? '(Ready)' : '(N/A)'}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onResetSettings}
              className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Reset Settings
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-6 rounded-xl font-black text-sm text-slate-950 cursor-pointer"
              style={{ background: theme.accentHex }}
            >
              Done
            </button>
          </div>
        </div>
      </ModalFrame>

      {/* GAME-SPECIFIC INSTRUCTIONS MODAL */}
      <ModalFrame open={activeModal === 'instructions'} title={`${game.title} Instructions`} theme={theme} maxWidth="max-w-lg" onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center border shrink-0"
                style={{ background: theme.pillBg, borderColor: theme.borderColor }}
              >
                <Gamepad2 className="w-4 h-4" style={{ color: theme.accentHex }} />
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.14em]" style={{ color: theme.accentHex }}>
                  {theme.subtitle}
                </div>
                <h2 className="text-lg font-black text-white">{game.title} — Field Manual</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close instructions"
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-900/85 border border-slate-800">
            <div className="text-[10px] font-extrabold uppercase tracking-wider mb-1" style={{ color: theme.accentHex }}>
              Objective
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{theme.objective}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-900/85 border border-slate-800 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Controls</div>
              <div className="space-y-1.5">
                {game.controls.map((c) => (
                  <div key={c.action} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300 font-medium">{c.action}</span>
                    <div className="flex gap-1 flex-wrap justify-end">
                      {c.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-700 text-[11px] font-mono font-bold text-slate-100"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-900/85 border border-slate-800 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">How To Play</div>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
                {theme.howToPlay.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-900/85 border border-slate-800 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" /> Scoring Rules
              </div>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
                {theme.scoringRules.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-900/85 border border-slate-800 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Special Mechanics
              </div>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
                {theme.specialMechanics.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 rounded-xl font-black text-sm text-slate-950 cursor-pointer"
            style={{ background: theme.accentHex }}
          >
            Back to Game
          </button>
        </div>
      </ModalFrame>

      {/* RESTART CONFIRMATION MODAL */}
      <ModalFrame open={activeModal === 'confirm_restart'} title="Restart Game?" theme={theme} maxWidth="max-w-sm" onClose={onClose}>
        <div className="text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Restart Game?</h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
              Your current progress in this round will be lost.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirmRestart}
              className="h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm cursor-pointer"
            >
              Restart
            </button>
          </div>
        </div>
      </ModalFrame>

      {/* EXIT CONFIRMATION MODAL */}
      <ModalFrame open={activeModal === 'confirm_exit'} title="Exit Game?" theme={theme} maxWidth="max-w-sm" onClose={onClose}>
        <div className="text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300">
            <LogOut className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Exit to Game Selection?</h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
              Any unsaved progress in the current active round will be lost.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirmExit}
              className="h-10 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-sm cursor-pointer"
            >
              Exit Game
            </button>
          </div>
        </div>
      </ModalFrame>

      {/* GAME OVER / MATCH RESULTS MODAL (For Arena & HTML5 Games) */}
      <ModalFrame
        open={activeModal === 'gameover'}
        title="Match Results"
        theme={theme}
        maxWidth="max-w-md"
        shake={!hud.winnerName}
      >
        <div className="text-center space-y-4">
          <div
            className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center border"
            style={
              hud.winnerName
                ? { background: theme.pillBg, borderColor: theme.borderColor }
                : { background: 'rgba(239, 68, 68, 0.14)', borderColor: 'rgba(248, 113, 113, 0.45)' }
            }
          >
            {hud.winnerName ? (
              <Trophy className="w-7 h-7 text-amber-300" />
            ) : (
              <ShieldAlert className="w-7 h-7 text-rose-400" />
            )}
          </div>

          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.16em]" style={{ color: hud.winnerName ? theme.accentHex : '#FDA4AF' }}>
              {hud.winnerName ? 'Match Complete' : 'Game Over'}
            </div>
            <h2 className="text-2xl font-black text-white mt-0.5">
              {hud.winnerName ? `${hud.winnerName} Wins!` : `${game.title} Ended`}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {score >= displayBest && score > 0 ? 'New Personal Best Recorded!' : 'Review your session performance below.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <div className="text-[10px] font-extrabold text-slate-400 uppercase">Score</div>
              <div className="text-lg font-black text-white tabular-nums">{score.toLocaleString()}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <div className="text-[10px] font-extrabold text-slate-400 uppercase">Best</div>
              <div className="text-lg font-black tabular-nums" style={{ color: theme.accentHex }}>
                {displayBest.toLocaleString()}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <div className="text-[10px] font-extrabold text-slate-400 uppercase">Coins</div>
              <div className="text-lg font-black text-amber-300">+{coinsEst}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <div className="text-[10px] font-extrabold text-slate-400 uppercase">XP</div>
              <div className="text-lg font-black text-emerald-300">+{xpEst}</div>
            </div>
          </div>

          {hud.leaderboard && hud.leaderboard.length > 0 && (
            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800 text-left space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Final Standings
              </div>
              {hud.leaderboard.slice(0, 4).map((p, i) => (
                <div key={p.username} className="flex items-center justify-between text-xs py-1 border-b border-slate-800/80 last:border-0">
                  <span className={p.isSelf ? 'font-extrabold text-cyan-300' : 'text-slate-200'}>
                    #{i + 1} {p.username}
                  </span>
                  <span className="font-mono font-bold text-slate-100">{p.score} pts</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onConfirmRestart}
              className="flex-1 h-11 rounded-xl font-black text-sm text-slate-950 flex items-center justify-center gap-2 cursor-pointer"
              style={{ background: theme.accentHex }}
            >
              <RotateCcw className="w-4 h-4" /> Retry
            </button>
            <button
              type="button"
              onClick={onConfirmExit}
              className="flex-1 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
            >
              Return to Game Selection
            </button>
          </div>
        </div>
      </ModalFrame>
    </>
  );
}
