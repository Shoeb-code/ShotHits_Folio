'use client';

import type { TowerPlacementResult, TowerSnapshot } from '@playgrid/game-tower-master';
import type { GraphicsQuality } from '@playgrid/shared-types';
import {
  Award,
  Flame,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

export interface TowerOverlayProps {
  snapshot: TowerSnapshot;
  lastPlacement: TowerPlacementResult | null;
  muted: boolean;
  volume: number;
  quality: GraphicsQuality;
  onStartPlay: () => void;
  onDrop: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onExitToLobby: () => void;
  onToggleMute: () => void;
  onChangeVolume: (vol: number) => void;
  onChangeQuality: (q: GraphicsQuality) => void;
}

export function TowerMasterOverlay({
  snapshot,
  lastPlacement,
  muted,
  volume,
  quality,
  onStartPlay,
  onDrop,
  onPause,
  onResume,
  onRestart,
  onReturnToMenu,
  onExitToLobby,
  onToggleMute,
  onChangeVolume,
  onChangeQuality,
}: TowerOverlayProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showGameOverCard, setShowGameOverCard] = useState(false);
  const [feedbackKey, setFeedbackKey] = useState(0);
  const [visibleFeedback, setVisibleFeedback] = useState<TowerPlacementResult | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!lastPlacement || lastPlacement.grade === 'miss') return;
    setVisibleFeedback(lastPlacement);
    setFeedbackKey((k) => k + 1);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setVisibleFeedback(null);
    }, 950);
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, [lastPlacement]);

  useEffect(() => {
    if (snapshot.status !== 'gameover') {
      setShowGameOverCard(false);
      return;
    }
    const timer = setTimeout(() => setShowGameOverCard(true), 420);
    return () => clearTimeout(timer);
  }, [snapshot.status]);

  useEffect(() => {
    if (snapshot.status !== 'paused' && snapshot.status !== 'start') {
      setShowSettings(false);
    }
  }, [snapshot.status]);

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none overflow-hidden font-sans text-slate-100">
      {/* ===================================================================
          ACTIVE GAMEPLAY HUD + FULL-STAGE DROP INTERACTION LAYER
         =================================================================== */}
      {snapshot.status === 'playing' && (
        <div
          role="button"
          tabIndex={-1}
          aria-label="Drop block"
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            e.preventDefault();
            onDrop();
          }}
          className="pointer-events-auto absolute inset-0 flex flex-col justify-between p-3 sm:p-5 touch-none cursor-pointer"
        >
          {/* Top Minimal Telemetry Strip */}
          <div className="flex items-start justify-between gap-2">
            {/* Left: Level, Floor & Block Width */}
            <div
              onPointerDown={stopBubble}
              className="flex flex-col gap-1.5 rounded-2xl border border-amber-300/25 bg-slate-950/65 px-3 py-2 backdrop-blur-md shadow-lg"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-black tracking-wider text-amber-300 uppercase">
                  <Layers className="w-3 h-3" /> LV {snapshot.level}
                </span>
                <span className="text-xs font-bold text-slate-200 hidden sm:inline">{snapshot.levelName}</span>
                {snapshot.isBonusFloor && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    2x PERFECT
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-300">
                <span>Floor {snapshot.floor}</span>
                <span className="text-slate-600">&bull;</span>
                <span>Size {snapshot.blockWidthPct}%</span>
              </div>
            </div>

            {/* Center: Score & Combo */}
            <div className="flex flex-col items-center gap-1.5">
              <div className="rounded-2xl border border-white/15 bg-slate-950/60 px-5 py-1.5 backdrop-blur-md shadow-xl text-center">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-400">
                  SCORE
                </div>
                <div className="text-2xl sm:text-4xl font-black tracking-tight text-white tabular-nums leading-none">
                  {snapshot.score.toLocaleString()}
                </div>
              </div>

              {snapshot.combo >= 2 && (
                <div className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-3 py-0.5 text-xs font-black text-amber-300 backdrop-blur-md">
                  <Flame className="w-3.5 h-3.5 fill-amber-300" />
                  PERFECT &times;{snapshot.combo}
                </div>
              )}

              {visibleFeedback && (
                <div
                  key={feedbackKey}
                  className={`rounded-full px-3.5 py-1 text-xs font-black tracking-wide shadow-lg backdrop-blur-md animate-[fadeIn_140ms_ease-out] ${
                    visibleFeedback.grade === 'perfect'
                      ? 'bg-amber-400 text-slate-950'
                      : visibleFeedback.grade === 'good'
                        ? 'bg-emerald-500/90 text-white'
                        : visibleFeedback.grade === 'close'
                          ? 'bg-sky-500/90 text-white'
                          : 'bg-slate-800/90 text-slate-100'
                  }`}
                >
                  {visibleFeedback.grade === 'perfect'
                    ? visibleFeedback.expandedWidth
                      ? `PERFECT! +${visibleFeedback.pointsAwarded} · EXPANDED`
                      : `PERFECT! +${visibleFeedback.pointsAwarded}`
                    : visibleFeedback.grade === 'good'
                      ? `GOOD +${visibleFeedback.pointsAwarded}`
                      : visibleFeedback.grade === 'close'
                        ? `CLOSE SAVE +${visibleFeedback.pointsAwarded}`
                        : `+${visibleFeedback.pointsAwarded}`}
                </div>
              )}
            </div>

            {/* Right: Best Score, Mute, Pause */}
            <div onPointerDown={stopBubble} className="flex items-center gap-1.5 sm:gap-2">
              <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/65 px-3 py-2 text-xs font-bold text-slate-200 backdrop-blur-md">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span className="tabular-nums">{snapshot.bestScore.toLocaleString()}</span>
              </div>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-950/70 text-slate-200 hover:bg-slate-900 hover:text-white backdrop-blur-md transition active:scale-95 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
              </button>

              <button
                type="button"
                onClick={onPause}
                aria-label="Pause game"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/70 px-3 text-xs font-extrabold text-white hover:bg-slate-900 backdrop-blur-md transition active:scale-95 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pause</span>
              </button>
            </div>
          </div>

          {/* Non-intrusive Level-Up Banner */}
          {snapshot.levelUpBanner && (
            <div className="pointer-events-none self-center rounded-2xl border border-sky-300/40 bg-slate-950/75 px-5 py-2.5 text-center backdrop-blur-md shadow-2xl animate-[fadeIn_180ms_ease-out]">
              <div className="text-[10px] font-black uppercase tracking-[0.22em] text-sky-300">
                ALTITUDE MILESTONE
              </div>
              <div className="text-base sm:text-lg font-black text-white">
                Level {snapshot.levelUpBanner.level} &middot; {snapshot.levelUpBanner.name}
              </div>
            </div>
          )}

          {/* Subtle Bottom Input Hint */}
          <div className="self-center rounded-full border border-white/10 bg-slate-950/45 px-4 py-1 text-[11px] font-semibold tracking-wide text-slate-300/90 backdrop-blur-sm">
            Space, Click, or Tap anywhere to drop block
          </div>
        </div>
      )}

      {/* ===================================================================
          START SCREEN OVERLAY (Showcase 3D Tower Live Behind)
         =================================================================== */}
      {snapshot.status === 'start' && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-slate-950/55 p-4 sm:p-7">
          {/* Top Bar: Best Score & Quick Audio/Settings */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-slate-950/70 px-3.5 py-1.5 text-xs font-extrabold text-amber-200 backdrop-blur-md">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              BEST SCORE: <span className="tabular-nums text-white">{snapshot.bestScore.toLocaleString()}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/70 text-slate-200 hover:bg-slate-900 backdrop-blur-md transition cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
              </button>
              <button
                type="button"
                onClick={() => setShowSettings((s) => !s)}
                aria-label="Sound and graphics settings"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-slate-950/70 px-3 text-xs font-bold text-slate-200 hover:bg-slate-900 backdrop-blur-md transition cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </button>
            </div>
          </div>

          {/* Inline Settings Panel on Start */}
          {showSettings ? (
            <div className="mx-auto w-full max-w-sm rounded-3xl border border-amber-300/35 bg-slate-950/90 p-5 backdrop-blur-xl shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black uppercase tracking-wider text-amber-300">Audio &amp; Graphics</h3>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
              <SettingsControls
                muted={muted}
                volume={volume}
                quality={quality}
                onToggleMute={onToggleMute}
                onChangeVolume={onChangeVolume}
                onChangeQuality={onChangeQuality}
              />
            </div>
          ) : (
            <div />
          )}

          {/* Bottom Hero Title + Play Action */}
          <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 text-center">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.24em] text-amber-300">
                <Sparkles className="w-3.5 h-3.5" /> 3D ARCHITECTURAL ARCADE
              </div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white drop-shadow-[0_6px_22px_rgba(0,0,0,0.65)]">
                TOWER MASTER 3D
              </h1>
            </div>

            <button
              type="button"
              onClick={onStartPlay}
              className="inline-flex items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-10 py-3.5 text-base font-black tracking-wider text-slate-950 shadow-[0_14px_34px_-6px_rgba(245,158,11,0.55)] hover:brightness-110 active:scale-95 transition cursor-pointer"
            >
              <Play className="w-5 h-5 fill-slate-950" />
              PLAY NOW
            </button>

            <p className="text-xs font-medium text-slate-300">
              Space, Click, or Tap to align &amp; stack blocks &bull; Esc to Pause
            </p>
          </div>
        </div>
      )}

      {/* ===================================================================
          PAUSE SCREEN OVERLAY
         =================================================================== */}
      {snapshot.status === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game Paused"
          className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-sm rounded-3xl border border-amber-300/30 bg-[#0B1222]/95 p-6 text-center shadow-2xl space-y-4">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                Level {snapshot.level} &middot; Floor {snapshot.floor}
              </div>
              <h2 className="mt-1 text-2xl font-black text-white">GAME PAUSED</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Current Score: <span className="font-bold text-white">{snapshot.score.toLocaleString()}</span>
              </p>
            </div>

            {showSettings ? (
              <div className="space-y-4 text-left">
                <SettingsControls
                  muted={muted}
                  volume={volume}
                  quality={quality}
                  onToggleMute={onToggleMute}
                  onChangeVolume={onChangeVolume}
                  onChangeQuality={onChangeQuality}
                />
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-extrabold text-white hover:bg-slate-700 cursor-pointer"
                >
                  Back to Pause Menu
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onResume}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-black text-slate-950 hover:bg-amber-300 transition active:scale-95 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" /> Resume Game
                </button>

                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-extrabold text-slate-100 hover:bg-slate-800 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Restart Run
                </button>

                <button
                  type="button"
                  onClick={() => setShowSettings(true)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-extrabold text-slate-100 hover:bg-slate-800 transition cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" /> Sound &amp; Graphics
                </button>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onReturnToMenu}
                    className="rounded-xl border border-slate-700/80 bg-slate-900/70 py-2.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Start Menu
                  </button>
                  <button
                    type="button"
                    onClick={onExitToLobby}
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                  >
                    Exit Lobby
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          GAME OVER OVERLAY
         =================================================================== */}
      {snapshot.status === 'gameover' && showGameOverCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game Over"
          className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm animate-[fadeIn_240ms_ease-out]"
        >
          <div className="w-full max-w-md rounded-3xl border border-amber-300/35 bg-[#0B1222]/95 p-6 text-center shadow-2xl space-y-5">
            <div className="space-y-1.5">
              {snapshot.isNewBestScore && snapshot.score > 0 ? (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-400/20 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-300">
                  <Award className="w-3.5 h-3.5" /> New Personal Record!
                </div>
              ) : (
                <div className="text-[11px] font-black uppercase tracking-[0.2em] text-rose-300">
                  TOWER COMPLETE
                </div>
              )}
              <h2 className="text-3xl font-black text-white">GAME OVER</h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-left">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Final Score</div>
                <div className="mt-0.5 text-2xl font-black text-amber-300 tabular-nums">
                  {snapshot.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Best Score</div>
                <div className="mt-0.5 text-2xl font-black text-white tabular-nums">
                  {snapshot.bestScore.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Level Reached</div>
                <div className="mt-0.5 text-base font-black text-sky-300">
                  Lv.{snapshot.level} <span className="text-xs font-semibold text-slate-400">({snapshot.floor}F)</span>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Perfect Stacks</div>
                <div className="mt-0.5 text-base font-black text-emerald-300">
                  {snapshot.perfectCount} <span className="text-xs font-semibold text-slate-400">(Best &times;{snapshot.bestCombo})</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-black text-slate-950 hover:bg-amber-300 active:scale-95 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Play Again
              </button>
              <button
                type="button"
                onClick={onExitToLobby}
                className="inline-flex flex-1 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 py-3 text-xs font-extrabold text-slate-200 hover:bg-slate-800 transition cursor-pointer"
              >
                Return to Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SettingsControls({
  muted,
  volume,
  quality,
  onToggleMute,
  onChangeVolume,
  onChangeQuality,
}: {
  muted: boolean;
  volume: number;
  quality: GraphicsQuality;
  onToggleMute: () => void;
  onChangeVolume: (v: number) => void;
  onChangeQuality: (q: GraphicsQuality) => void;
}) {
  return (
    <div className="space-y-3 text-xs font-bold text-slate-200">
      <div className="flex items-center justify-between">
        <span>Sound Effects</span>
        <button
          type="button"
          onClick={onToggleMute}
          className={`rounded-lg px-3 py-1 text-[11px] font-black cursor-pointer ${
            muted ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40' : 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
          }`}
        >
          {muted ? 'MUTED' : 'ACTIVE'}
        </button>
      </div>

      <label className="block space-y-1">
        <div className="flex justify-between text-slate-400">
          <span>Volume</span>
          <span>{Math.round(volume * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => onChangeVolume(Number(e.target.value))}
          className="w-full accent-amber-400 cursor-pointer"
        />
      </label>

      <div className="space-y-1.5">
        <div className="text-slate-400">3D Graphics Quality</div>
        <div className="grid grid-cols-3 gap-1.5">
          {(['low', 'medium', 'high'] as const).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onChangeQuality(q)}
              className={`rounded-lg py-1.5 text-[11px] font-black uppercase cursor-pointer ${
                quality === q
                  ? 'bg-amber-400 text-slate-950'
                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
