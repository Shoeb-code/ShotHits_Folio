import {
  injectGameUiKitStyles,
  renderConfirmModalHtml,
  renderFailShieldSvg,
  renderInstructionsModalHtml,
  type GameInstructionSpec,
} from '@playgrid/game-sdk';
import { ROBOT_SKINS, RUNNER_LEVELS, RUNNER_WORLDS, getLevelsByWorld } from '../config/levels.js';
import type {
  LevelDifficulty,
  PowerUpKind,
  RobotSkinId,
  RunEvaluationResult,
  RunnerLevel,
  RunnerProgressState,
  WorldDefinition,
} from '../types.js';

export type RunnerScreen = 'map' | 'skins' | 'racing' | 'paused' | 'results';
export type GarageCameraPreset = 'quarter' | 'side' | 'rear';

export interface RunnerHudState {
  level: RunnerLevel;
  world: WorldDefinition;
  score: number;
  distance: number;
  coins: number;
  bestScore: number;
  missionLabel: string;
  missionPct: number;
  objectivePct: number;
  activePowerUp?: { kind: PowerUpKind; label: string; pct: number };
  hasShield: boolean;
  doubleCoins: boolean;
  muted: boolean;
  toast?: string;
}

export interface RunnerUICallbacks {
  onSelectWorld(worldId: number): void;
  onSelectLevel(levelId: number): void;
  onPlayLevel(level: RunnerLevel): void;
  onOpenGarage(): void;
  onBackToMap(): void;
  onSelectOrBuySkin(skinId: RobotSkinId): void;
  onGarageCameraPreset(preset: GarageCameraPreset): void;
  onTogglePause(): void;
  onRestart(): void;
  onNextLevel(level: RunnerLevel): void;
  onCancelAutoAdvance(): void;
  onToggleMute(): void;
  onSetVolume?(vol: number): void;
  onGetAudioState?(): { muted: boolean; volume: number };
  onTouchLane(delta: -1 | 1): void;
  onTouchJump(): void;
  onTouchSlide(): void;
  onUserInteract(): void;
}

const STYLE_ID = 'stratos-futuristic-robot-ui-v3';

const RUNNER_INSTRUCTIONS: GameInstructionSpec = {
  gameTitle: 'Stratos Runner 3D',
  subtitle: 'Orbital Sky-Lane Runner',
  objective: 'Dash through 30 orbital levels across 6 worlds, clear target distances and stage missions, and unlock all 6 robot chassis skins.',
  controls: [
    { action: 'Switch Lane', keys: ['A', 'D', '←', '→'] },
    { action: 'Jump', keys: ['Space', 'W', '↑'] },
    { action: 'Slide', keys: ['S', '↓'] },
    { action: 'Pause', keys: ['P', 'Esc'] },
  ],
  howToPlay: [
    'Switch between the 3 orbital lanes to dodge barriers and grab energy cores.',
    'Jump over low walls, gears, and boulders; slide under overhead laser gates.',
    'Pick up Shields, Magnets, Turbo Boosts, and 2x Coin power-ups.',
  ],
  scoringRules: [
    'Score rises continuously with distance traveled, cores collected, and cleared obstacles.',
    'Complete target distance and mission objectives to earn up to 3 stars.',
  ],
  specialMechanics: [
    'Turbo Boost smashes straight through obstacles safely.',
    'Shield absorbs one impact collision automatically.',
  ],
};

function injectStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    .sr-overlay {
      position: absolute; inset: 0; pointer-events: none; z-index: 15;
      font-family: "Inter", "Space Grotesk", ui-sans-serif, system-ui, -apple-system, sans-serif;
      color: #F8FAFC; display: flex; flex-direction: column; overflow: hidden;
      user-select: none; -webkit-user-select: none;
    }
    .sr-pe { pointer-events: auto; }
    .sr-glass {
      background: rgba(8, 14, 28, 0.84);
      border: 1px solid rgba(148, 163, 184, 0.22);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      box-shadow: 0 18px 44px -14px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.06);
    }
    .sr-btn {
      pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 10px 18px; border-radius: 12px; border: 1px solid rgba(148, 163, 184, 0.28);
      font-weight: 800; font-size: 13px; letter-spacing: 0.06em; text-transform: uppercase;
      cursor: pointer; transition: transform 0.14s ease, filter 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
    }
    .sr-btn:hover:not(:disabled) { transform: translateY(-1px); filter: brightness(1.08); }
    .sr-btn:active:not(:disabled) { transform: translateY(1px); }
    .sr-btn:disabled { opacity: 0.42; cursor: not-allowed; }
    .sr-btn-primary {
      background: linear-gradient(180deg, #0EA5E9 0%, #0284C7 100%);
      color: #FFFFFF; border-color: rgba(125, 211, 252, 0.65);
      box-shadow: 0 6px 20px -6px rgba(14, 165, 233, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.25);
    }
    .sr-btn-success {
      background: linear-gradient(180deg, #10B981 0%, #059669 100%);
      color: #FFFFFF; border-color: rgba(110, 231, 183, 0.65);
      box-shadow: 0 6px 20px -6px rgba(16, 185, 129, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.25);
    }
    .sr-btn-danger {
      background: linear-gradient(180deg, #EF4444 0%, #B91C1C 100%);
      color: #FFFFFF; border-color: rgba(252, 165, 165, 0.55);
      box-shadow: 0 6px 20px -6px rgba(239, 68, 68, 0.55);
    }
    .sr-btn-slate {
      background: rgba(15, 23, 42, 0.9); color: #E2E8F0;
      border-color: rgba(148, 163, 184, 0.3);
    }
    .sr-btn-slate:hover:not(:disabled) { border-color: rgba(56, 189, 248, 0.55); }
    .sr-btn-icon {
      padding: 8px 11px; min-width: 38px; border-radius: 10px;
      background: rgba(15, 23, 42, 0.85); color: #E2E8F0;
      border: 1px solid rgba(148, 163, 184, 0.28); font-size: 13px;
    }
    .sr-scroll { overflow-y: auto; scrollbar-width: thin; scrollbar-color: rgba(148,163,184,0.3) transparent; }
    .sr-scroll::-webkit-scrollbar { width: 5px; height: 5px; }
    .sr-scroll::-webkit-scrollbar-thumb { background: rgba(148,163,184,0.3); border-radius: 99px; }

    .sr-topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 12px 16px; background: linear-gradient(180deg, rgba(6,11,22,0.92) 0%, rgba(6,11,22,0.52) 70%, transparent 100%);
    }
    .sr-stat-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; border-radius: 10px;
      background: rgba(15, 23, 42, 0.86); border: 1px solid rgba(148, 163, 184, 0.22);
      font-size: 12px; font-weight: 700; color: #E2E8F0;
    }
    .sr-world-card {
      text-align: left; padding: 10px 12px; border-radius: 12px; cursor: pointer;
      background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(148, 163, 184, 0.18);
      transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
    }
    .sr-world-card:hover:not(:disabled) { background: rgba(20, 31, 52, 0.88); transform: translateY(-1px); }
    .sr-world-card.is-active { background: rgba(14, 28, 52, 0.94); box-shadow: 0 0 0 1px var(--accent), 0 10px 24px -10px var(--accent); border-color: var(--accent); }
    .sr-world-card.is-locked { opacity: 0.52; cursor: not-allowed; }
    .sr-lvl-node {
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
      padding: 10px 6px; border-radius: 12px; cursor: pointer; min-width: 68px;
      background: rgba(15, 23, 42, 0.82); border: 1px solid rgba(148, 163, 184, 0.22);
      transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
    }
    .sr-lvl-node:hover:not(:disabled) { transform: translateY(-2px); border-color: var(--accent); }
    .sr-lvl-node.is-selected { border-color: var(--accent); background: rgba(14, 28, 52, 0.96); box-shadow: 0 0 0 1px var(--accent), 0 10px 24px -10px var(--accent); }
    .sr-lvl-node.is-done { border-color: rgba(16, 185, 129, 0.55); }
    .sr-lvl-node.is-locked { opacity: 0.45; cursor: not-allowed; }
    .sr-skin-card {
      text-align: left; width: 100%; padding: 10px 12px; border-radius: 12px;
      background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(148, 163, 184, 0.2);
      cursor: pointer; transition: border-color 0.14s ease, background 0.14s ease;
    }
    .sr-skin-card.is-selected { border-color: #38BDF8; background: rgba(14, 42, 71, 0.72); }
    .sr-skin-card:hover:not(.is-locked) { border-color: rgba(125, 211, 252, 0.6); }
    .sr-skin-card.is-locked { opacity: 0.68; cursor: not-allowed; }
    .sr-badge {
      display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 6px;
      font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
    }
    .sr-touch-btn {
      pointer-events: auto; width: 52px; height: 52px; border-radius: 14px;
      background: rgba(8, 14, 28, 0.78); border: 1px solid rgba(148, 163, 184, 0.35);
      color: #F8FAFC; font-weight: 800; font-size: 13px; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .sr-touch-btn:active { background: rgba(14, 165, 233, 0.55); border-color: #7DD3FC; }
    @keyframes srPopIn {
      from { opacity: 0; transform: scale(0.92) translateY(10px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
    @keyframes srStarPop {
      0% { transform: scale(0.2) rotate(-25deg); opacity: 0; }
      70% { transform: scale(1.22) rotate(6deg); opacity: 1; }
      100% { transform: scale(1) rotate(0deg); opacity: 1; }
    }
    @keyframes srToast {
      0% { opacity: 0; transform: translate(-50%, -8px); }
      15% { opacity: 1; transform: translate(-50%, 0); }
      85% { opacity: 1; transform: translate(-50%, 0); }
      100% { opacity: 0; transform: translate(-50%, -8px); }
    }
    .sr-modal-anim { animation: srPopIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    .sr-star-anim { animation: srStarPop 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .sr-toast {
      position: absolute; top: 72px; left: 50%; transform: translateX(-50%); z-index: 30;
      padding: 8px 16px; border-radius: 999px; font-size: 12px; font-weight: 800;
      letter-spacing: 0.05em; text-transform: uppercase;
      background: rgba(14, 165, 233, 0.92); color: #FFFFFF; border: 1px solid #BAE6FD;
      box-shadow: 0 10px 26px -8px rgba(14, 165, 233, 0.7);
      animation: srToast 2.4s ease forwards;
      pointer-events: none;
    }
    @media (max-width: 760px) {
      .sr-map-grid { grid-template-columns: 1fr !important; }
      .sr-garage-drawer { width: min(92vw, 340px) !important; }
    }
  `;
  document.head.appendChild(s);
}

function difficultyMeta(diff: LevelDifficulty): { label: string; bg: string; color: string } {
  switch (diff) {
    case 'beginner':
      return { label: 'Beginner', bg: 'rgba(16,185,129,0.2)', color: '#6EE7B7' };
    case 'easy':
      return { label: 'Easy', bg: 'rgba(56,189,248,0.2)', color: '#7DD3FC' };
    case 'normal':
      return { label: 'Normal', bg: 'rgba(245,158,11,0.2)', color: '#FCD34D' };
    case 'hard':
      return { label: 'Hard', bg: 'rgba(249,115,22,0.22)', color: '#FDBA74' };
    case 'very-hard':
      return { label: 'Very Hard', bg: 'rgba(168,85,247,0.22)', color: '#D8B4FE' };
    case 'extreme':
      return { label: 'Extreme', bg: 'rgba(236,72,153,0.24)', color: '#F9A8D4' };
  }
}

function starSvg(filled: boolean, size = 14): string {
  const fill = filled ? '#FACC15' : 'rgba(148,163,184,0.28)';
  const stroke = filled ? '#FEF08A' : 'rgba(148,163,184,0.45)';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.2 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;
}

function lockSvg(size = 14): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
}

function trophySvg(accentHex: string): string {
  return `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="srTrophyGrad" x1="16" y1="8" x2="48" y2="44" gradientUnits="userSpaceOnUse">
        <stop stop-color="#FEF08A"/>
        <stop offset="0.5" stop-color="#F59E0B"/>
        <stop offset="1" stop-color="#B45309"/>
      </linearGradient>
    </defs>
    <path d="M20 14h24v16c0 7.73-5.37 14-12 14s-12-6.27-12-14V14z" fill="url(#srTrophyGrad)" stroke="#FEF08A" stroke-width="1.6"/>
    <path d="M20 18h-7c0 9 3.5 13 7 13M44 18h7c0 9-3.5 13-7 13" stroke="${accentHex}" stroke-width="3" stroke-linecap="round"/>
    <rect x="28" y="44" width="8" height="8" rx="1" fill="#D97706"/>
    <rect x="19" y="52" width="26" height="6" rx="2" fill="#334155" stroke="${accentHex}" stroke-width="1.5"/>
  </svg>`;
}

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export class RunnerUI {
  private root: HTMLDivElement;
  private cb: RunnerUICallbacks;
  private toastTimer: number | null = null;
  private countRafId: number | null = null;
  private confettiRafId: number | null = null;
  private pauseSubModal: null | 'settings' | 'instructions' | 'confirm_restart' | 'confirm_exit' = null;
  private hudRefs: {
    score?: HTMLElement | null;
    distance?: HTMLElement | null;
    coins?: HTMLElement | null;
    best?: HTMLElement | null;
    missionLabel?: HTMLElement | null;
    missionBar?: HTMLElement | null;
    objLabel?: HTMLElement | null;
    objBar?: HTMLElement | null;
    puWrap?: HTMLElement | null;
    puLabel?: HTMLElement | null;
    puBar?: HTMLElement | null;
    shieldBadge?: HTMLElement | null;
    doubleBadge?: HTMLElement | null;
    muteBtn?: HTMLElement | null;
  } = {};

  constructor(parent: HTMLElement, callbacks: RunnerUICallbacks) {
    injectStyles();
    injectGameUiKitStyles();
    this.cb = callbacks;
    this.root = document.createElement('div');
    this.root.className = 'sr-overlay';
    parent.appendChild(this.root);
  }

  private clearAnimTimers(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.countRafId !== null) {
      cancelAnimationFrame(this.countRafId);
      this.countRafId = null;
    }
    if (this.confettiRafId !== null) {
      cancelAnimationFrame(this.confettiRafId);
      this.confettiRafId = null;
    }
  }

  private clearHudRefs(): void {
    this.hudRefs = {};
  }

  public renderWorldAndLevelSelect(
    progress: RunnerProgressState,
    selectedWorld: WorldDefinition,
    selectedLevel: RunnerLevel,
    isWorldUnlocked: (worldId: number) => boolean,
    isLevelUnlocked: (levelId: number) => boolean,
    muted: boolean
  ): void {
    this.clearAnimTimers();
    this.clearHudRefs();

    const totalStars = Object.values(progress.levels).reduce((sum, l) => sum + (l.stars ?? 0), 0);
    const maxStars = RUNNER_LEVELS.length * 3;
    const completedTotal = Object.values(progress.levels).filter((l) => l.completed).length;
    const worldLevels = getLevelsByWorld(selectedWorld.id);
    const lvlRec = progress.levels[selectedLevel.id];
    const diff = difficultyMeta(selectedLevel.difficulty);
    const canLaunch = isLevelUnlocked(selectedLevel.id);

    const worldsHtml = RUNNER_WORLDS.map((w) => {
      const unlocked = isWorldUnlocked(w.id);
      const wLevels = getLevelsByWorld(w.id);
      const wStars = wLevels.reduce((s, l) => s + (progress.levels[l.id]?.stars ?? 0), 0);
      const wDone = wLevels.filter((l) => progress.levels[l.id]?.completed).length;
      const active = w.id === selectedWorld.id;
      return `
        <button type="button" data-world-id="${w.id}"
          class="sr-world-card sr-pe ${active ? 'is-active' : ''} ${!unlocked ? 'is-locked' : ''}"
          style="--accent:${w.accentHex};" ${!unlocked ? 'disabled' : ''}>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:${unlocked ? w.accentHex : '#64748B'};">
              World ${w.id}
            </span>
            <span style="font-size:11px;font-weight:700;color:${unlocked ? '#CBD5E1' : '#64748B'};display:inline-flex;align-items:center;gap:4px;">
              ${unlocked ? `${wDone}/5` : lockSvg(12)}
            </span>
          </div>
          <div style="font-size:14px;font-weight:800;color:#F8FAFC;margin-top:2px;">${escapeHtml(w.name)}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px;">
            <span style="font-size:10px;color:#94A3B8;">${escapeHtml(w.difficultyLabel)}</span>
            <span style="display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:800;color:#FACC15;">
              ${starSvg(wStars > 0, 11)} ${wStars}/15
            </span>
          </div>
        </button>
      `;
    }).join('');

    const levelsHtml = worldLevels
      .map((l) => {
        const unlocked = isLevelUnlocked(l.id);
        const rec = progress.levels[l.id];
        const selected = l.id === selectedLevel.id;
        const stars = rec?.stars ?? 0;
        return `
          <button type="button" data-level-id="${l.id}"
            class="sr-lvl-node sr-pe ${selected ? 'is-selected' : ''} ${rec?.completed ? 'is-done' : ''} ${!unlocked ? 'is-locked' : ''}"
            style="--accent:${selectedWorld.accentHex};" ${!unlocked ? 'disabled' : ''}>
            <span style="font-size:10px;font-weight:800;letter-spacing:0.08em;color:${selected ? selectedWorld.accentHex : '#94A3B8'};">
              LVL ${l.id}
            </span>
            <span style="font-size:13px;font-weight:900;color:#F8FAFC;">
              ${unlocked ? l.orderInWorld : lockSvg(14)}
            </span>
            <span style="display:inline-flex;gap:1px;">
              ${starSvg(stars >= 1, 11)}${starSvg(stars >= 2, 11)}${starSvg(stars >= 3, 11)}
            </span>
          </button>
        `;
      })
      .join('');

    const missionsHtml = selectedLevel.missions
      .map((m) => {
        const done = lvlRec?.completedMissionIds?.includes(m.id) ?? false;
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:8px;background:${done ? 'rgba(16,185,129,0.12)' : 'rgba(15,23,42,0.58)'};border:1px solid ${done ? 'rgba(16,185,129,0.4)' : 'rgba(148,163,184,0.14)'};">
            <span style="font-size:12px;color:${done ? '#A7F3D0' : '#E2E8F0'};font-weight:600;">${escapeHtml(m.label)}</span>
            <span style="font-size:10px;font-weight:800;letter-spacing:0.08em;color:${done ? '#34D399' : '#64748B'};">${done ? 'DONE' : 'ACTIVE'}</span>
          </div>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div class="sr-topbar">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:10px;height:10px;border-radius:99px;background:${selectedWorld.accentHex};box-shadow:0 0 12px ${selectedWorld.accentHex};"></div>
          <div>
            <div style="font-size:14px;font-weight:900;letter-spacing:0.08em;text-transform:uppercase;">Stratos Runner 3D</div>
            <div style="font-size:10px;font-weight:700;color:#94A3B8;letter-spacing:0.08em;text-transform:uppercase;">30-Level Robot Campaign</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="sr-stat-pill">LV ${progress.playerLevel} <span style="color:#38BDF8;">${progress.xp} XP</span></span>
          <span class="sr-stat-pill" style="color:#FDE047;">${starSvg(true, 13)} ${totalStars}/${maxStars}</span>
          <span class="sr-stat-pill" style="color:#FCD34D;">${progress.walletCoins} COINS</span>
          <span class="sr-stat-pill" style="color:#94A3B8;">${completedTotal}/30 CLEARED</span>
          <button type="button" id="sr-open-garage" class="sr-btn sr-btn-slate" style="padding:7px 13px;font-size:11px;">Robot Garage</button>
          <button type="button" id="sr-mute-btn" class="sr-btn sr-btn-icon" aria-label="Toggle Sound">${muted ? 'MUTE' : 'SFX'}</button>
        </div>
      </div>

      <div class="sr-scroll" style="flex:1;display:flex;align-items:flex-end;padding:12px 16px 16px;">
        <div class="sr-map-grid sr-pe" style="width:100%;max-width:1180px;margin:0 auto;display:grid;grid-template-columns:1.08fr 1fr;gap:14px;align-items:end;">
          <!-- Left: 6 Worlds Selector -->
          <div class="sr-glass" style="border-radius:16px;padding:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <span style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#94A3B8;">Select Sector (6 Worlds)</span>
              <span style="font-size:11px;font-weight:700;color:${selectedWorld.accentHex};">${escapeHtml(selectedWorld.themeLabel)}</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:8px;">
              ${worldsHtml}
            </div>
          </div>

          <!-- Right: 5 Levels & Mission Briefing -->
          <div class="sr-glass" style="border-radius:16px;padding:16px;border-color:${selectedWorld.accentHex}44;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:10px;">
              <div>
                <div style="font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${selectedWorld.accentHex};">
                  World ${selectedWorld.id} &middot; ${escapeHtml(selectedWorld.name)} &middot; Level ${selectedLevel.id}/30
                </div>
                <div style="font-size:21px;font-weight:900;letter-spacing:-0.01em;margin-top:2px;">${escapeHtml(selectedLevel.name)}</div>
              </div>
              <span class="sr-badge" style="background:${diff.bg};color:${diff.color};">${diff.label}</span>
            </div>

            <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:12px;">
              ${levelsHtml}
            </div>

            <div style="font-size:12px;color:#CBD5E1;line-height:1.45;margin-bottom:10px;">${escapeHtml(selectedLevel.summary)}</div>

            <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:12px;">
              ${missionsHtml}
            </div>

            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid rgba(148,163,184,0.16);">
              <div style="display:flex;gap:14px;font-size:11px;color:#94A3B8;font-weight:700;">
                <span>BEST <strong style="color:#F8FAFC;">${(lvlRec?.bestScore ?? 0).toLocaleString()}</strong></span>
                <span>TARGET <strong style="color:${selectedWorld.accentHex};">${selectedLevel.targetDistance}m</strong></span>
                <span>REWARD <strong style="color:#FCD34D;">+${selectedLevel.rewards.bonusCoins}c</strong></span>
              </div>
              <button type="button" id="sr-launch-btn" class="sr-btn sr-btn-primary"
                style="background:linear-gradient(180deg, ${selectedWorld.accentHex}, #0284C7);border-color:${selectedWorld.accentHex};"
                ${!canLaunch ? 'disabled' : ''}>
                ${canLaunch ? `Launch Mission ${selectedLevel.id}` : 'Locked'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#sr-open-garage')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onOpenGarage();
    });
    this.root.querySelector('#sr-mute-btn')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onToggleMute();
    });
    this.root.querySelector('#sr-launch-btn')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      if (canLaunch) this.cb.onPlayLevel(selectedLevel);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-world-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.worldId);
        this.cb.onUserInteract();
        this.cb.onSelectWorld(id);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-level-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.levelId);
        this.cb.onUserInteract();
        this.cb.onSelectLevel(id);
      });
    });
  }

  public renderGarage(
    progress: RunnerProgressState,
    canUnlockSkin: (skinId: RobotSkinId) => { canBuy: boolean; reason?: string }
  ): void {
    this.clearAnimTimers();
    this.clearHudRefs();

    const cardsHtml = ROBOT_SKINS.map((sk) => {
      const unlocked = progress.unlockedSkinIds.includes(sk.id);
      const selected = progress.selectedSkinId === sk.id;
      const check = canUnlockSkin(sk.id);
      const disabled = !unlocked && !check.canBuy;
      const statusText = selected
        ? 'EQUIPPED'
        : unlocked
          ? 'EQUIP'
          : check.canBuy
            ? `BUY ${sk.costCoins}c`
            : check.reason ?? 'LOCKED';

      return `
        <button type="button" data-skin-id="${sk.id}"
          class="sr-skin-card sr-pe ${selected ? 'is-selected' : ''} ${disabled ? 'is-locked' : ''}"
          ${disabled ? 'disabled' : ''}>
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,${sk.armorHex} 0%,${sk.bodyHex} 100%);border:2px solid ${sk.accentHex};flex-shrink:0;box-shadow:0 0 12px ${sk.accentHex}44;"></div>
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <span style="font-size:13px;font-weight:800;color:#F8FAFC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(sk.name)}</span>
                <span style="font-size:10px;font-weight:800;letter-spacing:0.06em;color:${selected ? '#38BDF8' : unlocked ? '#6EE7B7' : check.canBuy ? '#FCD34D' : '#94A3B8'};flex-shrink:0;">
                  ${escapeHtml(statusText)}
                </span>
              </div>
              <div style="font-size:11px;color:#94A3B8;margin-top:2px;line-height:1.3;">${escapeHtml(sk.tagline)}</div>
              ${!unlocked ? `<div style="font-size:10px;font-weight:700;color:${check.canBuy ? '#FDE047' : '#F87171'};margin-top:4px;">Requirement: ${escapeHtml(sk.unlockRequirementLabel)}</div>` : ''}
            </div>
          </div>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="sr-topbar">
        <button type="button" id="sr-garage-back" class="sr-btn sr-btn-slate" style="padding:8px 14px;font-size:11px;">&larr; Back to Levels</button>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="sr-stat-pill" style="color:#FCD34D;">${progress.walletCoins} COINS</span>
          <span class="sr-stat-pill">HIGHEST LVL ${progress.highestUnlockedLevel}</span>
        </div>
      </div>

      <div style="flex:1;display:flex;justify-content:space-between;align-items:flex-end;padding:12px 16px 16px;gap:12px;">
        <!-- Bottom-left drag hint & camera angle presets -->
        <div class="sr-glass sr-pe" style="border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#94A3B8;">Drag Robot to Rotate &middot; Camera</div>
          <div style="display:flex;gap:6px;">
            <button type="button" data-cam-preset="quarter" class="sr-btn sr-btn-slate" style="padding:6px 10px;font-size:10px;">3/4 Hero</button>
            <button type="button" data-cam-preset="side" class="sr-btn sr-btn-slate" style="padding:6px 10px;font-size:10px;">Side</button>
            <button type="button" data-cam-preset="rear" class="sr-btn sr-btn-slate" style="padding:6px 10px;font-size:10px;">Rear</button>
          </div>
        </div>

        <!-- Right side drawer with 6 Robot Skins -->
        <div class="sr-glass sr-garage-drawer sr-scroll sr-pe" style="width:356px;max-height:calc(100% - 12px);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:8px;">
          <div style="padding-bottom:6px;border-bottom:1px solid rgba(148,163,184,0.16);">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#38BDF8;">Customization Bay</div>
            <div style="font-size:18px;font-weight:900;">Robot Chassis Skins</div>
          </div>
          ${cardsHtml}
        </div>
      </div>
    `;

    this.root.querySelector('#sr-garage-back')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onBackToMap();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-cam-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.camPreset as GarageCameraPreset;
        this.cb.onUserInteract();
        this.cb.onGarageCameraPreset(preset);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-skin-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const skinId = btn.dataset.skinId as RobotSkinId;
        this.cb.onUserInteract();
        this.cb.onSelectOrBuySkin(skinId);
      });
    });
  }

  public mountHud(initial: RunnerHudState): void {
    this.clearAnimTimers();
    this.root.innerHTML = `
      <div class="sr-topbar" style="padding:12px 16px;">
        <div class="sr-glass" style="border-radius:12px;padding:8px 14px;display:flex;align-items:center;gap:14px;border-color:${initial.world.accentHex}44;">
          <div>
            <div style="font-size:9px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${initial.world.accentHex};">
              W${initial.world.id} &middot; LVL ${initial.level.id} ${escapeHtml(initial.level.name)}
            </div>
            <div id="sr-hud-score" style="font-size:22px;font-weight:900;line-height:1.1;font-variant-numeric:tabular-nums;">${initial.score.toLocaleString()}</div>
          </div>
          <div style="width:1px;height:28px;background:rgba(148,163,184,0.2);"></div>
          <div>
            <div style="font-size:9px;font-weight:800;letter-spacing:0.1em;color:#94A3B8;text-transform:uppercase;">Best</div>
            <div id="sr-hud-best" style="font-size:14px;font-weight:800;color:#CBD5E1;font-variant-numeric:tabular-nums;">${initial.bestScore.toLocaleString()}</div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;">
          <span id="sr-hud-shield" class="sr-badge" style="display:none;background:rgba(14,165,233,0.25);color:#7DD3FC;border:1px solid #38BDF8;">SHIELD</span>
          <span id="sr-hud-double" class="sr-badge" style="display:none;background:rgba(16,185,129,0.25);color:#6EE7B7;border:1px solid #34D399;">2X COINS</span>
          <div class="sr-stat-pill" style="color:#FCD34D;padding:8px 12px;">
            <span id="sr-hud-coins" style="font-variant-numeric:tabular-nums;">${initial.coins}</span> ${escapeHtml(initial.world.coinLabel.toUpperCase())}
          </div>
          <button type="button" id="sr-hud-mute" class="sr-btn sr-btn-icon">${initial.muted ? 'MUTE' : 'SFX'}</button>
          <button type="button" id="sr-hud-pause" class="sr-btn sr-btn-icon">II</button>
        </div>
      </div>

      <div id="sr-hud-pu-wrap" style="display:none;margin:0 auto;width:220px;" class="sr-glass">
        <div style="padding:5px 10px;">
          <div id="sr-hud-pu-label" style="font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;text-align:center;color:#FDE047;margin-bottom:3px;"></div>
          <div style="height:4px;border-radius:99px;background:rgba(148,163,184,0.22);overflow:hidden;">
            <div id="sr-hud-pu-bar" style="height:100%;width:100%;background:#FACC15;"></div>
          </div>
        </div>
      </div>

      <div style="flex:1;"></div>

      <!-- Bottom Telemetry & Mobile Controls -->
      <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:12px 16px 16px;">
        <div style="display:flex;gap:8px;">
          <button type="button" id="sr-t-left" class="sr-touch-btn" aria-label="Move Left">&larr;</button>
          <button type="button" id="sr-t-right" class="sr-touch-btn" aria-label="Move Right">&rarr;</button>
        </div>

        <div class="sr-glass" style="flex:1;max-width:460px;border-radius:12px;padding:9px 14px;display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:800;">
            <span id="sr-hud-obj-label" style="color:${initial.world.accentHex};letter-spacing:0.06em;text-transform:uppercase;">TARGET 0 / ${initial.level.targetDistance}m</span>
            <span id="sr-hud-distance" style="color:#F8FAFC;font-variant-numeric:tabular-nums;">0m</span>
          </div>
          <div style="height:6px;border-radius:99px;background:rgba(148,163,184,0.2);overflow:hidden;">
            <div id="sr-hud-obj-bar" style="height:100%;width:0%;background:${initial.world.accentHex};transition:width 0.12s linear;"></div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:10px;color:#94A3B8;font-weight:700;">
            <span id="sr-hud-mission-label">${escapeHtml(initial.missionLabel)}</span>
            <div style="width:90px;height:4px;border-radius:99px;background:rgba(148,163,184,0.2);overflow:hidden;">
              <div id="sr-hud-mission-bar" style="height:100%;width:0%;background:#10B981;"></div>
            </div>
          </div>
        </div>

        <div style="display:flex;gap:8px;">
          <button type="button" id="sr-t-slide" class="sr-touch-btn" aria-label="Slide">SLD</button>
          <button type="button" id="sr-t-jump" class="sr-touch-btn" aria-label="Jump">JMP</button>
        </div>
      </div>
    `;

    this.hudRefs = {
      score: this.root.querySelector<HTMLElement>('#sr-hud-score'),
      distance: this.root.querySelector<HTMLElement>('#sr-hud-distance'),
      coins: this.root.querySelector<HTMLElement>('#sr-hud-coins'),
      best: this.root.querySelector<HTMLElement>('#sr-hud-best'),
      missionLabel: this.root.querySelector<HTMLElement>('#sr-hud-mission-label'),
      missionBar: this.root.querySelector<HTMLElement>('#sr-hud-mission-bar'),
      objLabel: this.root.querySelector<HTMLElement>('#sr-hud-obj-label'),
      objBar: this.root.querySelector<HTMLElement>('#sr-hud-obj-bar'),
      puWrap: this.root.querySelector<HTMLElement>('#sr-hud-pu-wrap'),
      puLabel: this.root.querySelector<HTMLElement>('#sr-hud-pu-label'),
      puBar: this.root.querySelector<HTMLElement>('#sr-hud-pu-bar'),
      shieldBadge: this.root.querySelector<HTMLElement>('#sr-hud-shield'),
      doubleBadge: this.root.querySelector<HTMLElement>('#sr-hud-double'),
      muteBtn: this.root.querySelector<HTMLElement>('#sr-hud-mute'),
    };

    this.root.querySelector('#sr-hud-pause')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onTogglePause();
    });
    this.root.querySelector('#sr-hud-mute')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onToggleMute();
    });
    this.root.querySelector('#sr-t-left')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onUserInteract();
      this.cb.onTouchLane(-1);
    });
    this.root.querySelector('#sr-t-right')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onUserInteract();
      this.cb.onTouchLane(1);
    });
    this.root.querySelector('#sr-t-jump')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onUserInteract();
      this.cb.onTouchJump();
    });
    this.root.querySelector('#sr-t-slide')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onUserInteract();
      this.cb.onTouchSlide();
    });

    this.updateHud(initial);
  }

  public updateHud(data: RunnerHudState): void {
    const r = this.hudRefs;
    if (r.score) r.score.textContent = data.score.toLocaleString();
    if (r.distance) r.distance.textContent = `${Math.floor(data.distance)}m`;
    if (r.coins) r.coins.textContent = String(data.coins);
    if (r.best) r.best.textContent = data.bestScore.toLocaleString();
    if (r.missionLabel) r.missionLabel.textContent = data.missionLabel;
    if (r.missionBar) r.missionBar.style.width = `${Math.max(0, Math.min(100, data.missionPct * 100))}%`;
    if (r.objLabel) {
      r.objLabel.textContent =
        data.distance >= data.level.targetDistance
          ? 'TARGET REACHED — KEEP GOING!'
          : `TARGET ${Math.floor(data.distance)} / ${data.level.targetDistance}m`;
    }
    if (r.objBar) r.objBar.style.width = `${Math.max(0, Math.min(100, data.objectivePct * 100))}%`;
    if (r.shieldBadge) r.shieldBadge.style.display = data.hasShield ? 'inline-flex' : 'none';
    if (r.doubleBadge) r.doubleBadge.style.display = data.doubleCoins ? 'inline-flex' : 'none';
    if (r.muteBtn) r.muteBtn.textContent = data.muted ? 'MUTE' : 'SFX';

    if (r.puWrap && r.puLabel && r.puBar) {
      if (data.activePowerUp) {
        r.puWrap.style.display = 'block';
        r.puLabel.textContent = data.activePowerUp.label;
        r.puBar.style.width = `${Math.max(0, Math.min(100, data.activePowerUp.pct * 100))}%`;
      } else {
        r.puWrap.style.display = 'none';
      }
    }
  }

  public showToast(msg: string): void {
    const old = this.root.querySelector('.sr-toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'sr-toast';
    el.textContent = msg;
    this.root.appendChild(el);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.remove();
      this.toastTimer = null;
    }, 2400);
  }

  public renderPause(muted: boolean): void {
    this.clearHudRefs();
    const audio = this.cb.onGetAudioState?.() ?? { muted, volume: 0.75 };

    if (this.pauseSubModal === 'instructions') {
      this.root.innerHTML = renderInstructionsModalHtml(RUNNER_INSTRUCTIONS, {
        accentHex: '#38BDF8',
        secondaryHex: '#818CF8',
        radiusPx: 20,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.pauseSubModal = null;
        this.renderPause(audio.muted);
      });
      return;
    }

    if (this.pauseSubModal === 'confirm_restart' || this.pauseSubModal === 'confirm_exit') {
      const isRestart = this.pauseSubModal === 'confirm_restart';
      this.root.innerHTML = renderConfirmModalHtml({
        title: isRestart ? 'Restart Mission?' : 'Exit to Level Select?',
        message: 'Your current progress in this round will be lost.',
        confirmLabel: isRestart ? 'Restart' : 'Exit Game',
        danger: !isRestart,
        accentHex: '#38BDF8',
      });
      this.root.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
        this.pauseSubModal = null;
        this.renderPause(audio.muted);
      });
      this.root.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
        const act = this.pauseSubModal;
        this.pauseSubModal = null;
        this.cb.onUserInteract();
        if (act === 'confirm_restart') this.cb.onRestart();
        else this.cb.onBackToMap();
      });
      return;
    }

    if (this.pauseSubModal === 'settings') {
      this.root.innerHTML = `
        <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Stratos Runner Sound Settings">
          <div class="pg-modal" style="max-width:410px;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(56,189,248,0.45);display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#38BDF8;text-transform:uppercase;">Stratos Runner 3D</div>
                <div style="font-size:19px;font-weight:900;">Sound &amp; Audio Settings</div>
              </div>
              <button type="button" id="sr-s-back" class="pg-btn pg-btn-secondary" style="padding:6px 12px;font-size:12px;">Back</button>
            </div>
            <div style="padding:12px;border-radius:12px;background:rgba(15,23,42,0.84);border:1px solid rgba(148,163,184,0.18);display:flex;flex-direction:column;gap:12px;">
              <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
                <span>Sound Effects</span>
                <button type="button" id="sr-s-mute" class="pg-btn ${audio.muted ? 'pg-btn-secondary' : 'pg-btn-primary'}" style="padding:5px 12px;font-size:11px;">${audio.muted ? 'Muted' : 'Active'}</button>
              </label>
              <div>
                <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:5px;">
                  <span>Master Volume</span>
                  <span id="sr-vol-lbl">${Math.round(audio.volume * 100)}%</span>
                </div>
                <input id="sr-vol-range" type="range" min="0" max="100" value="${Math.round(audio.volume * 100)}" style="width:100%;accent-color:#38BDF8;" />
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;gap:10px;">
              <button type="button" id="sr-s-reset" class="pg-btn pg-btn-ghost" style="font-size:12px;">Reset Audio</button>
              <button type="button" id="sr-s-done" class="pg-btn pg-btn-primary">Done</button>
            </div>
          </div>
        </div>
      `;
      const closeSettings = () => {
        this.pauseSubModal = null;
        this.renderPause(this.cb.onGetAudioState?.().muted ?? audio.muted);
      };
      this.root.querySelector('#sr-s-back')?.addEventListener('click', closeSettings);
      this.root.querySelector('#sr-s-done')?.addEventListener('click', closeSettings);
      this.root.querySelector('#sr-s-mute')?.addEventListener('click', () => {
        this.cb.onUserInteract();
        this.cb.onToggleMute();
        this.renderPause(this.cb.onGetAudioState?.().muted ?? !audio.muted);
      });
      this.root.querySelector<HTMLInputElement>('#sr-vol-range')?.addEventListener('input', (e) => {
        const val = Number((e.target as HTMLInputElement).value);
        const lbl = this.root.querySelector('#sr-vol-lbl');
        if (lbl) lbl.textContent = `${val}%`;
        this.cb.onSetVolume?.(val / 100);
      });
      this.root.querySelector('#sr-s-reset')?.addEventListener('click', () => {
        if (this.cb.onGetAudioState?.().muted) this.cb.onToggleMute();
        this.cb.onSetVolume?.(0.75);
        this.renderPause(false);
      });
      return;
    }

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div class="pg-modal" style="max-width:370px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(56,189,248,0.45);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#38BDF8;text-transform:uppercase;">Stratos Runner 3D</div>
          <h2 style="margin:0;font-size:24px;font-weight:900;color:#FFFFFF;">Game Paused</h2>
          <p style="margin:0 0 4px;font-size:12px;color:#94A3B8;">Orbital run &amp; power-up timers are paused.</p>
          <button type="button" id="sr-p-resume" class="pg-btn pg-btn-primary">Resume Game</button>
          <button type="button" id="sr-p-restart" class="pg-btn pg-btn-secondary">Restart Game</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" id="sr-p-settings" class="pg-btn pg-btn-secondary" style="font-size:12px;">Sound Settings</button>
            <button type="button" id="sr-p-help" class="pg-btn pg-btn-secondary" style="font-size:12px;">Instructions</button>
          </div>
          <button type="button" id="sr-p-map" class="pg-btn pg-btn-danger" style="background:rgba(244,63,94,0.14);border-color:rgba(251,113,133,0.4);color:#FDA4AF;">Exit to Levels</button>
        </div>
      </div>
    `;
    this.root.querySelector('#sr-p-resume')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onTogglePause();
    });
    this.root.querySelector('#sr-p-restart')?.addEventListener('click', () => {
      this.pauseSubModal = 'confirm_restart';
      this.renderPause(audio.muted);
    });
    this.root.querySelector('#sr-p-settings')?.addEventListener('click', () => {
      this.pauseSubModal = 'settings';
      this.renderPause(audio.muted);
    });
    this.root.querySelector('#sr-p-help')?.addEventListener('click', () => {
      this.pauseSubModal = 'instructions';
      this.renderPause(audio.muted);
    });
    this.root.querySelector('#sr-p-map')?.addEventListener('click', () => {
      this.pauseSubModal = 'confirm_exit';
      this.renderPause(audio.muted);
    });
  }

  public renderResultPopup(
    level: RunnerLevel,
    world: WorldDefinition,
    score: number,
    distance: number,
    coins: number,
    evalRes: RunEvaluationResult,
    crashReason?: string,
    nextCountdownSec?: number
  ): void {
    this.clearAnimTimers();
    this.clearHudRefs();

    const victory = evalRes.completedTarget;
    const nextLvl = evalRes.unlockedNextLevel;
    const bestShown = Math.max(score, evalRes.previousBestScore);

    const starsHtml = [1, 2, 3]
      .map(
        (n, i) => `
        <span class="sr-star-anim" style="animation-delay:${i * 140}ms;display:inline-flex;filter:${evalRes.starsEarned >= n ? 'drop-shadow(0 0 10px rgba(250,204,21,0.65))' : 'none'};">
          ${starSvg(evalRes.starsEarned >= n, 38)}
        </span>`
      )
      .join('');

    const missionsHtml =
      evalRes.newlyCompletedMissions.length > 0
        ? `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:10px;">
            ${evalRes.newlyCompletedMissions
              .map(
                (m) => `<span class="sr-badge" style="background:rgba(16,185,129,0.2);color:#6EE7B7;border:1px solid rgba(16,185,129,0.45);">+${escapeHtml(m.label)}</span>`
              )
              .join('')}
           </div>`
        : '';

    const achHtml = evalRes.unlockedAchievement
      ? `<div style="margin-top:10px;padding:7px 12px;border-radius:10px;background:rgba(245,158,11,0.16);border:1px solid rgba(251,191,36,0.45);font-size:11px;font-weight:800;color:#FDE047;">
           ACHIEVEMENT UNLOCKED: ${escapeHtml(evalRes.unlockedAchievement.title)}
         </div>`
      : '';

    this.root.innerHTML = `
      <div class="sr-pe" style="position:absolute;inset:0;background:rgba(4,8,18,0.72);backdrop-filter:blur(9px);display:flex;align-items:center;justify-content:center;padding:16px;">
        <canvas id="sr-confetti-canvas" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></canvas>
        <div class="sr-glass sr-modal-anim ${victory ? '' : 'pg-fail-enter'}" style="position:relative;width:100%;max-width:460px;border-radius:20px;padding:22px 24px;text-align:center;border-color:${victory ? `${world.accentHex}77` : 'rgba(239,68,68,0.45)'};">
          <div style="display:flex;justify-content:center;margin-bottom:6px;">
            ${victory ? `<span class="pg-trophy-float">${trophySvg(world.accentHex)}</span>` : renderFailShieldSvg(54)}
          </div>
          <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${victory ? world.accentHex : '#F87171'};">
            World ${world.id} &middot; Level ${level.id}: ${escapeHtml(level.name)}
          </div>
          <h2 style="font-size:26px;font-weight:900;letter-spacing:-0.01em;margin:4px 0 4px;">
            ${victory ? 'MISSION COMPLETE!' : 'SYSTEM FAILURE!'}
          </h2>
          <p style="font-size:12px;color:#CBD5E1;margin:0 0 12px;">
            ${
              victory
                ? 'Another world conquered. Your next challenge awaits.'
                : escapeHtml(crashReason ?? 'Your robot needs a recharge. Ready to try again?')
            }
          </p>

          ${victory ? `<div style="display:flex;justify-content:center;gap:8px;margin-bottom:12px;">${starsHtml}</div>` : ''}

          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px;">
            <div style="padding:10px;border-radius:12px;background:rgba(15,23,42,0.8);border:1px solid rgba(148,163,184,0.16);">
              <div style="font-size:10px;font-weight:800;color:#94A3B8;letter-spacing:0.08em;">FINAL SCORE ${evalRes.isNewRecord ? '<span style="color:#FACC15;">NEW!</span>' : ''}</div>
              <div id="sr-res-score" style="font-size:22px;font-weight:900;font-variant-numeric:tabular-nums;">0</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:rgba(15,23,42,0.8);border:1px solid rgba(148,163,184,0.16);">
              <div style="font-size:10px;font-weight:800;color:#94A3B8;letter-spacing:0.08em;">DISTANCE / TARGET</div>
              <div style="font-size:18px;font-weight:900;font-variant-numeric:tabular-nums;">${Math.floor(distance)}m <span style="font-size:12px;color:#64748B;">/ ${level.targetDistance}m</span></div>
            </div>
            <div style="padding:10px;border-radius:12px;background:rgba(15,23,42,0.8);border:1px solid rgba(148,163,184,0.16);">
              <div style="font-size:10px;font-weight:800;color:#94A3B8;letter-spacing:0.08em;">REWARDS EARNED</div>
              <div style="font-size:15px;font-weight:800;color:#FCD34D;">+${evalRes.coinsEarnedTotal} Coins &middot; +${evalRes.xpAwarded} XP</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:rgba(15,23,42,0.8);border:1px solid rgba(148,163,184,0.16);">
              <div style="font-size:10px;font-weight:800;color:#94A3B8;letter-spacing:0.08em;">BEST SCORE</div>
              <div style="font-size:18px;font-weight:900;color:#E2E8F0;font-variant-numeric:tabular-nums;">${bestShown.toLocaleString()}</div>
            </div>
          </div>

          ${missionsHtml}
          ${achHtml}

          ${
            victory && nextLvl
              ? `<div style="margin-top:12px;padding:9px 12px;border-radius:12px;background:rgba(14,28,52,0.85);border:1px solid ${world.accentHex}44;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;">
                   <span style="color:#94A3B8;font-weight:700;">Next: <strong style="color:#F8FAFC;">LVL ${nextLvl.id} &middot; ${escapeHtml(nextLvl.name)}</strong></span>
                   ${nextCountdownSec ? `<span id="sr-next-countdown" style="color:${world.accentHex};font-weight:800;font-variant-numeric:tabular-nums;">${nextCountdownSec}s</span>` : ''}
                 </div>`
              : ''
          }

          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:16px;">
            ${
              victory && nextLvl
                ? `<button type="button" id="sr-res-next" class="sr-btn sr-btn-success" style="flex:1;min-width:155px;">Next Mission &rarr;</button>`
                : ''
            }
            <button type="button" id="sr-res-replay" class="sr-btn ${victory ? 'sr-btn-slate' : 'sr-btn-danger'}" style="${victory ? '' : 'flex:1;'}">
              ${victory ? 'Replay' : 'Restart Mission'}
            </button>
            <button type="button" id="sr-res-map" class="sr-btn sr-btn-slate">Back to Levels</button>
          </div>
        </div>
      </div>
    `;

    // Animated score roll-up
    const scoreEl = this.root.querySelector('#sr-res-score');
    if (scoreEl) {
      const start = performance.now();
      const dur = 580;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        scoreEl.textContent = Math.round(score * eased).toLocaleString();
        if (p < 1) this.countRafId = requestAnimationFrame(tick);
      };
      this.countRafId = requestAnimationFrame(tick);
    }

    if (victory) this.startConfetti(world.accentHex);

    this.root.querySelector('#sr-res-next')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onCancelAutoAdvance();
      if (nextLvl) this.cb.onNextLevel(nextLvl);
    });
    this.root.querySelector('#sr-res-replay')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onCancelAutoAdvance();
      this.cb.onRestart();
    });
    this.root.querySelector('#sr-res-map')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onCancelAutoAdvance();
      this.cb.onBackToMap();
    });
  }

  public updateNextCountdown(sec: number): void {
    const el = this.root.querySelector('#sr-next-countdown');
    if (el) el.textContent = sec > 0 ? `${sec}s` : '';
  }

  private startConfetti(accentHex: string): void {
    const canvas = this.root.querySelector<HTMLCanvasElement>('#sr-confetti-canvas');
    if (!canvas) return;
    canvas.width = canvas.clientWidth || 800;
    canvas.height = canvas.clientHeight || 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = [accentHex, '#FACC15', '#38BDF8', '#10B981', '#F8FAFC'];
    const parts = Array.from({ length: 48 }, () => ({
      x: Math.random() * canvas.width,
      y: -15 - Math.random() * canvas.height * 0.4,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 2.1 + Math.random() * 2.8,
      s: 4 + Math.random() * 5,
      r: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.2,
      c: palette[Math.floor(Math.random() * palette.length)],
    }));

    const start = performance.now();
    const step = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s * 0.5, -p.s * 0.28, p.s, p.s * 0.56);
        ctx.restore();
      }
      if (now - start < 3200) {
        this.confettiRafId = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
    this.confettiRafId = requestAnimationFrame(step);
  }

  public dispose(): void {
    this.clearAnimTimers();
    this.root.remove();
  }
}
