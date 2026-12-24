import {
  animateNumberCountUp,
  injectGameUiKitStyles,
  renderConfirmModalHtml,
  renderFailShieldSvg,
  renderInstructionsModalHtml,
  renderStarSvg,
  renderTrophySvg,
  type GameInstructionSpec,
} from '@playgrid/game-sdk';
import { BALANCE_LEVELS, BALANCE_WORLDS, getBalanceLevelsByWorld } from '../config/levels.js';
import type {
  BalanceLevelDefinition,
  BalanceProgressState,
  BalanceSettings,
  BalanceStatus,
  BalanceWorldDefinition,
  LevelCompletionResult,
} from '../types.js';

export interface BalanceHudData {
  level: BalanceLevelDefinition;
  world: BalanceWorldDefinition;
  checkpointIdx: number;
  totalCheckpoints: number;
  progressPct: number;
  distanceRemaining: number;
  sectionName?: string;
  hintText?: string;
  stabilityPct: number;
  rollAngle?: number;
  balanceStatus: BalanceStatus;
  crystals: number;
  totalCrystals: number;
  muted: boolean;
}

export interface BalanceUICallbacks {
  onSelectWorld(worldId: number): void;
  onSelectLevel(levelId: number): void;
  onPlayLevel(level: BalanceLevelDefinition): void;
  onTogglePause(): void;
  onToggleSound(): void;
  onVolumeChange(vol: number): void;
  onUpdateSettings(partial: Partial<BalanceSettings>): void;
  onResetSettings(): BalanceSettings;
  onResetCamera(): void;
  onOpenSettings(): void;
  onRetryCheckpoint(): void;
  onRestartLevel(): void;
  onBackToLevels(): void;
  onNextLevel(level: BalanceLevelDefinition): void;
  onDismissTutorial(): void;
  onTouchMove(x: number, z: number): void;
  onTouchBalance(dir: -1 | 0 | 1): void;
  onTouchJump(): void;
  onUserInteract(): void;
}

const BALANCE_INSTRUCTIONS: GameInstructionSpec = {
  gameTitle: 'Robot Balance 3D',
  subtitle: 'Gyro Physics Balance Platformer',
  objective: 'Keep your gyro-stabilized robot upright across narrow beams, rotating gears, and crosswinds to reach each stage finish beacon.',
  controls: [
    { action: 'Move Robot', keys: ['W', 'A', 'S', 'D'] },
    { action: 'Counter-Lean Balance', keys: ['Q', 'E'] },
    { action: 'Jump', keys: ['Space'] },
    { action: 'Orbit Camera', keys: ['Drag', 'Swipe'] },
    { action: 'Retry Checkpoint / Reset Cam', keys: ['R', 'C'] },
  ],
  howToPlay: [
    'Watch the top-center stability bar and roll needle while crossing narrow beams.',
    'Tap or hold Q / E to counter-lean against tilting platforms and wind gusts.',
    'Activate checkpoints along the route and collect energy crystals.',
  ],
  scoringRules: [
    'Stars (1–3) depend on average stability %, completion time vs par, and crystals.',
    'Fewer falls boost your stability score and bonus coin payout.',
  ],
  specialMechanics: [
    'Slippery cryo beams, crosswind zones, bounce pads, and zero-G platforms.',
    'Independent manual camera orbit that never alters movement steering.',
  ],
};

const STYLE_ID = 'robot-balance-ui-styles-v1';

function injectStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    .rb-overlay {
      position: absolute; inset: 0; pointer-events: none; z-index: 16;
      font-family: "Inter", ui-sans-serif, system-ui, -apple-system, sans-serif;
      color: #F8FAFC; display: flex; flex-direction: column; overflow: hidden;
      user-select: none; -webkit-user-select: none;
    }
    .rb-pe { pointer-events: auto; }
    .rb-glass {
      background: linear-gradient(180deg, rgba(16, 24, 42, 0.92) 0%, rgba(8, 13, 25, 0.94) 100%);
      border: 1px solid rgba(148, 163, 184, 0.25);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      box-shadow: 0 18px 42px -12px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.1);
    }
    .rb-recessed {
      background: rgba(4, 8, 16, 0.85);
      border: 1px solid rgba(51, 65, 85, 0.65);
      box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.75);
    }
    .rb-btn {
      pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 10px 16px; border-radius: 12px; border: 1px solid rgba(148, 163, 184, 0.28);
      font-weight: 800; font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase;
      cursor: pointer; transition: transform 0.12s ease, filter 0.12s ease;
    }
    .rb-btn:hover:not(:disabled) { transform: translateY(-1px); filter: brightness(1.08); }
    .rb-btn:active:not(:disabled) { transform: translateY(1px); }
    .rb-btn:disabled { opacity: 0.42; cursor: not-allowed; }
    .rb-btn-primary {
      background: linear-gradient(180deg, #0EA5E9 0%, #0284C7 100%);
      color: #FFFFFF; border-color: rgba(125, 211, 252, 0.65);
    }
    .rb-btn-success {
      background: linear-gradient(180deg, #10B981 0%, #059669 100%);
      color: #FFFFFF; border-color: rgba(110, 231, 183, 0.65);
    }
    .rb-btn-danger {
      background: linear-gradient(180deg, #EF4444 0%, #B91C1C 100%);
      color: #FFFFFF; border-color: rgba(252, 165, 165, 0.55);
    }
    .rb-btn-slate {
      background: rgba(15, 23, 42, 0.9); color: #E2E8F0;
      border-color: rgba(148, 163, 184, 0.3);
    }
    .rb-btn-icon {
      padding: 7px 10px; min-width: 36px; border-radius: 10px;
      background: rgba(15, 23, 42, 0.85); color: #E2E8F0;
      border: 1px solid rgba(148, 163, 184, 0.28); font-size: 12px;
    }
    .rb-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; border-radius: 10px;
      background: rgba(15, 23, 42, 0.86); border: 1px solid rgba(148, 163, 184, 0.22);
      font-size: 11px; font-weight: 800; color: #E2E8F0;
    }
    .rb-scroll { overflow-y: auto; scrollbar-width: thin; scrollbar-color: rgba(148,163,184,0.3) transparent; }
    .rb-world-card {
      text-align: left; padding: 10px 12px; border-radius: 12px; cursor: pointer;
      background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(148, 163, 184, 0.18);
      transition: transform 0.14s ease, border-color 0.14s ease;
    }
    .rb-world-card.is-active { background: rgba(14, 28, 52, 0.94); border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
    .rb-world-card.is-locked { opacity: 0.5; cursor: not-allowed; }
    .rb-lvl-node {
      display: flex; flex-direction: column; align-items: center; gap: 3px;
      padding: 10px 6px; border-radius: 12px; cursor: pointer;
      background: rgba(15, 23, 42, 0.82); border: 1px solid rgba(148, 163, 184, 0.22);
    }
    .rb-lvl-node.is-selected { border-color: var(--accent); background: rgba(14, 28, 52, 0.96); box-shadow: 0 0 0 1px var(--accent); }
    .rb-lvl-node.is-done { border-color: rgba(16, 185, 129, 0.55); }
    .rb-lvl-node.is-locked { opacity: 0.45; cursor: not-allowed; }
    .rb-touch-pad {
      pointer-events: auto; position: relative; width: 104px; height: 104px; border-radius: 999px;
      background: rgba(8, 14, 28, 0.72); border: 1px solid rgba(148, 163, 184, 0.32);
      touch-action: none;
    }
    .rb-touch-knob {
      position: absolute; left: 50%; top: 50%; width: 40px; height: 40px;
      margin-left: -20px; margin-top: -20px; border-radius: 999px;
      background: rgba(14, 165, 233, 0.85); border: 2px solid #BAE6FD;
      pointer-events: none;
    }
    .rb-touch-btn {
      pointer-events: auto; width: 52px; height: 48px; border-radius: 12px;
      background: rgba(8, 14, 28, 0.78); border: 1px solid rgba(148, 163, 184, 0.35);
      color: #F8FAFC; font-weight: 800; font-size: 12px; cursor: pointer;
    }
    .rb-touch-btn:active { background: rgba(14, 165, 233, 0.55); }
    @keyframes rbToast {
      0% { opacity: 0; transform: translate(-50%, -8px); }
      15% { opacity: 1; transform: translate(-50%, 0); }
      85% { opacity: 1; transform: translate(-50%, 0); }
      100% { opacity: 0; transform: translate(-50%, -8px); }
    }
    .rb-toast {
      position: absolute; top: 76px; left: 50%; transform: translateX(-50%); z-index: 30;
      padding: 8px 16px; border-radius: 999px; font-size: 11px; font-weight: 800;
      letter-spacing: 0.06em; text-transform: uppercase;
      background: rgba(16, 185, 129, 0.92); color: #FFFFFF; border: 1px solid #A7F3D0;
      animation: rbToast 2.2s ease forwards; pointer-events: none;
    }
    @media (max-width: 760px) {
      .rb-map-grid { grid-template-columns: 1fr !important; }
    }
  `;
  document.head.appendChild(s);
}

function starSvg(filled: boolean, size = 14): string {
  const fill = filled ? '#FACC15' : 'rgba(148,163,184,0.28)';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.2 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;
}

function esc(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export class BalanceUI {
  private root: HTMLDivElement;
  private cb: BalanceUICallbacks;
  private toastTimer: number | null = null;
  private pauseSubModal: null | 'settings' | 'instructions' | 'confirm_restart' | 'confirm_exit' = null;
  private cancelScoreAnim: (() => void) | null = null;
  private hudRefs: {
    cp?: HTMLElement | null;
    prog?: HTMLElement | null;
    dist?: HTMLElement | null;
    sec?: HTMLElement | null;
    hint?: HTMLElement | null;
    balBar?: HTMLElement | null;
    balNeedle?: HTMLElement | null;
    balLed?: HTMLElement | null;
    balPct?: HTMLElement | null;
    balStatus?: HTMLElement | null;
    crystals?: HTMLElement | null;
    mute?: HTMLElement | null;
  } = {};

  constructor(parent: HTMLElement, callbacks: BalanceUICallbacks) {
    injectStyles();
    injectGameUiKitStyles();
    this.cb = callbacks;
    this.root = document.createElement('div');
    this.root.className = 'rb-overlay';
    parent.appendChild(this.root);
  }

  public showToast(msg: string): void {
    this.root.querySelector('.rb-toast')?.remove();
    const el = document.createElement('div');
    el.className = 'rb-toast';
    el.textContent = msg;
    this.root.appendChild(el);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.remove();
      this.toastTimer = null;
    }, 2200);
  }

  public renderWorldSelect(
    progress: BalanceProgressState,
    selectedWorld: BalanceWorldDefinition,
    selectedLevel: BalanceLevelDefinition,
    isWorldUnlocked: (id: number) => boolean,
    isLevelUnlocked: (id: number) => boolean,
    muted: boolean
  ): void {
    this.hudRefs = {};
    const totalStars = Object.values(progress.levels).reduce((s, r) => s + (r.stars ?? 0), 0);
    const completedTotal = Object.values(progress.levels).filter((r) => r.completed).length;
    const worldLevels = getBalanceLevelsByWorld(selectedWorld.id);
    const lvlRec = progress.levels[selectedLevel.id];
    const canLaunch = isLevelUnlocked(selectedLevel.id);

    const worldsHtml = BALANCE_WORLDS.map((w) => {
      const unlocked = isWorldUnlocked(w.id);
      const wLvls = getBalanceLevelsByWorld(w.id);
      const wStars = wLvls.reduce((s, l) => s + (progress.levels[l.id]?.stars ?? 0), 0);
      const wDone = wLvls.filter((l) => progress.levels[l.id]?.completed).length;
      const active = w.id === selectedWorld.id;
      return `
        <button type="button" data-world-id="${w.id}"
          class="rb-world-card rb-pe ${active ? 'is-active' : ''} ${!unlocked ? 'is-locked' : ''}"
          style="--accent:${w.accentHex};" ${!unlocked ? 'disabled' : ''}>
          <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:800;color:${unlocked ? w.accentHex : '#64748B'};text-transform:uppercase;">
            <span>World ${w.id}</span>
            <span>${unlocked ? `${wDone}/5` : 'LOCKED'}</span>
          </div>
          <div style="font-size:14px;font-weight:800;margin-top:2px;">${esc(w.name)}</div>
          <div style="display:flex;justify-content:space-between;margin-top:5px;font-size:10px;color:#94A3B8;">
            <span>${esc(w.difficultyLabel)}</span>
            <span style="color:#FACC15;font-weight:800;">${wStars}/15 ★</span>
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
            class="rb-lvl-node rb-pe ${selected ? 'is-selected' : ''} ${rec?.completed ? 'is-done' : ''} ${!unlocked ? 'is-locked' : ''}"
            style="--accent:${selectedWorld.accentHex};" ${!unlocked ? 'disabled' : ''}>
            <span style="font-size:10px;font-weight:800;color:${selected ? selectedWorld.accentHex : '#94A3B8'};">LVL ${l.id}</span>
            <span style="font-size:13px;font-weight:900;">${unlocked ? l.orderInWorld : '🔒'}</span>
            <span style="display:inline-flex;gap:1px;">${starSvg(stars >= 1, 11)}${starSvg(stars >= 2, 11)}${starSvg(stars >= 3, 11)}</span>
          </button>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;gap:10px;flex-wrap:wrap;background:linear-gradient(180deg,rgba(6,11,22,0.92),transparent);">
        <div>
          <div style="font-size:15px;font-weight:900;letter-spacing:0.08em;text-transform:uppercase;">Robot Balance 3D</div>
          <div style="font-size:10px;font-weight:700;color:#94A3B8;text-transform:uppercase;letter-spacing:0.08em;">30 Physics Balance Courses</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <span class="rb-pill">LV ${progress.playerLevel} &middot; ${progress.xp} XP</span>
          <span class="rb-pill" style="color:#FDE047;">★ ${totalStars}/90</span>
          <span class="rb-pill" style="color:#FCD34D;">${progress.walletCoins} COINS</span>
          <span class="rb-pill" style="color:#94A3B8;">${completedTotal}/30 CLEARED</span>
          <button type="button" id="rb-mute-btn" class="rb-btn rb-btn-icon">${muted ? 'MUTE' : 'SFX'}</button>
        </div>
      </div>

      <div class="rb-scroll" style="flex:1;display:flex;align-items:flex-end;padding:12px 16px 16px;">
        <div class="rb-map-grid rb-pe" style="width:100%;max-width:1160px;margin:0 auto;display:grid;grid-template-columns:1.05fr 1fr;gap:14px;align-items:end;">
          <div class="rb-glass" style="border-radius:16px;padding:14px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:10px;">
              <span style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#94A3B8;">6 Balance Worlds</span>
              <span style="font-size:11px;font-weight:700;color:${selectedWorld.accentHex};">${esc(selectedWorld.subtitle)}</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;">
              ${worldsHtml}
            </div>
          </div>

          <div class="rb-glass" style="border-radius:16px;padding:16px;border-color:${selectedWorld.accentHex}44;">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${selectedWorld.accentHex};">
              World ${selectedWorld.id} &middot; ${esc(selectedWorld.name)} &middot; Level ${selectedLevel.id}/30
            </div>
            <div style="font-size:21px;font-weight:900;margin:2px 0 10px;">${esc(selectedLevel.name)}</div>

            <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:12px;">
              ${levelsHtml}
            </div>

            <div style="font-size:12px;color:#CBD5E1;line-height:1.45;margin-bottom:12px;">${esc(selectedLevel.description)}</div>

            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid rgba(148,163,184,0.16);">
              <div style="display:flex;gap:14px;font-size:11px;color:#94A3B8;font-weight:700;">
                <span>BEST TIME <strong style="color:#F8FAFC;">${lvlRec?.bestTimeSec ? `${lvlRec.bestTimeSec.toFixed(1)}s` : '—'}</strong></span>
                <span>PAR <strong style="color:${selectedWorld.accentHex};">${selectedLevel.parTimeSec}s</strong></span>
                <span>CRYSTALS <strong style="color:#67E8F9;">${selectedLevel.crystals.length}</strong></span>
              </div>
              <button type="button" id="rb-launch-btn" class="rb-btn rb-btn-primary"
                style="background:${selectedWorld.accentHex};color:#04101B;border-color:${selectedWorld.accentHex};"
                ${!canLaunch ? 'disabled' : ''}>
                ${canLaunch ? `Start Level ${selectedLevel.id}` : 'Locked'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#rb-mute-btn')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onToggleSound();
    });
    this.root.querySelector('#rb-launch-btn')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      if (canLaunch) this.cb.onPlayLevel(selectedLevel);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-world-id]').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onUserInteract();
        this.cb.onSelectWorld(Number(b.dataset.worldId));
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-level-id]').forEach((b) => {
      b.addEventListener('click', () => {
        this.cb.onUserInteract();
        this.cb.onSelectLevel(Number(b.dataset.levelId));
      });
    });
  }

  public mountHud(data: BalanceHudData, showTutorial: boolean): void {
    this.root.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:12px 16px;">
        <!-- Top Left: World, Level, Checkpoint, Progress -->
        <div class="rb-glass" style="border-radius:12px;padding:8px 13px;min-width:175px;">
          <div style="font-size:9px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:${data.world.accentHex};">
            W${data.world.id} ${esc(data.world.name)} &middot; LVL ${data.level.id}
          </div>
          <div style="font-size:12px;font-weight:900;margin-top:1px;">${esc(data.level.name)}</div>
          <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;margin-top:3px;color:#CBD5E1;">
            <span id="rb-hud-cp">CP ${data.checkpointIdx}/${data.totalCheckpoints}</span>
            <span id="rb-hud-prog" style="color:${data.world.accentHex};">${data.progressPct}%</span>
          </div>
        </div>

        <!-- Top Center: 4-State Gyro Stability Instrument -->
        <div class="rb-glass" style="border-radius:14px;padding:9px 15px;min-width:228px;text-align:center;">
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">
            <span style="display:inline-flex;align-items:center;gap:5px;color:#94A3B8;">
              <span id="rb-hud-bal-led" style="width:7px;height:7px;border-radius:99px;background:#10B981;box-shadow:0 0 8px #10B981;"></span>
              STABILITY
            </span>
            <span id="rb-hud-bal-status" style="color:#10B981;">STABLE</span>
            <span id="rb-hud-bal-pct" style="font-variant-numeric:tabular-nums;">${data.stabilityPct}%</span>
          </div>
          <div class="rb-recessed" style="height:8px;border-radius:99px;margin-top:6px;overflow:hidden;">
            <div id="rb-hud-bal-bar" style="height:100%;width:${data.stabilityPct}%;background:#10B981;transition:width 0.08s linear,background 0.12s;"></div>
          </div>
          <div class="rb-recessed" style="position:relative;height:5px;border-radius:99px;margin-top:5px;">
            <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:rgba(148,163,184,0.45);"></div>
            <div id="rb-hud-bal-needle" style="position:absolute;top:-2px;left:50%;width:9px;height:9px;margin-left:-4.5px;border-radius:99px;background:#38BDF8;box-shadow:0 0 8px #38BDF8;transition:left 0.06s linear;"></div>
          </div>
        </div>

        <!-- Top Right: Crystals, Sound, Settings, Pause -->
        <div style="display:flex;align-items:center;gap:6px;">
          <span id="rb-hud-crystals" class="rb-pill" style="color:#67E8F9;">💎 ${data.crystals}/${data.totalCrystals}</span>
          <button type="button" id="rb-hud-mute" class="rb-btn rb-btn-icon">${data.muted ? 'MUTE' : 'SFX'}</button>
          <button type="button" id="rb-hud-settings" class="rb-btn rb-btn-icon">⚙</button>
          <button type="button" id="rb-hud-pause" class="rb-btn rb-btn-icon">II</button>
        </div>
      </div>

      ${
        showTutorial
          ? `<div id="rb-tutorial" class="rb-pe" style="margin:auto;max-width:420px;padding:18px;border-radius:16px;background:rgba(8,14,28,0.94);border:1px solid rgba(56,189,248,0.5);text-align:center;">
               <div style="font-size:11px;font-weight:800;letter-spacing:0.12em;color:#38BDF8;text-transform:uppercase;">First-Time Calibration</div>
               <div style="font-size:18px;font-weight:900;margin:4px 0 8px;">Keep Your Balance!</div>
               <p style="font-size:12px;color:#CBD5E1;line-height:1.5;margin:0 0 12px;">
                 Move with <strong>WASD / Arrow Keys</strong>, jump with <strong>Space</strong>, and counter-lean with <strong>Q / E</strong> when beams tilt or crosswinds hit. Press <strong>R</strong> to retry your last checkpoint.
               </p>
               <button type="button" id="rb-tut-ok" class="rb-btn rb-btn-primary">Got It, Let's Go</button>
             </div>`
          : '<div style="flex:1;"></div>'
      }

      <!-- Bottom Objective + Mobile Touch Controls -->
      <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:12px 16px 16px;">
        <div id="rb-joy-pad" class="rb-touch-pad" aria-label="Movement Joystick">
          <div id="rb-joy-knob" class="rb-touch-knob"></div>
        </div>

        <div class="rb-glass" style="flex:1;max-width:440px;border-radius:12px;padding:8px 14px;text-align:center;">
          <div style="font-size:11px;font-weight:800;color:#E2E8F0;">
            <span id="rb-hud-sec" style="color:${data.world.accentHex};">${esc(data.sectionName ?? 'Course')}</span>
            &middot; <span id="rb-hud-dist">${data.distanceRemaining.toFixed(1)}m</span> left
          </div>
          <div id="rb-hud-hint" style="font-size:10px;font-weight:800;color:#FDE047;margin-top:2px;letter-spacing:0.06em;">
            ${esc(data.hintText ?? 'WASD Move · Q/E Balance · Right-Drag / 2-Finger Cam · C Reset')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end;">
          <div style="display:flex;gap:6px;">
            <button type="button" id="rb-t-bal-l" class="rb-touch-btn">Q ⟲</button>
            <button type="button" id="rb-t-bal-r" class="rb-touch-btn">⟳ E</button>
          </div>
          <button type="button" id="rb-t-jump" class="rb-touch-btn" style="width:110px;background:rgba(14,165,233,0.35);border-color:#38BDF8;">JUMP</button>
        </div>
      </div>
    `;

    this.hudRefs = {
      cp: this.root.querySelector<HTMLElement>('#rb-hud-cp'),
      prog: this.root.querySelector<HTMLElement>('#rb-hud-prog'),
      dist: this.root.querySelector<HTMLElement>('#rb-hud-dist'),
      sec: this.root.querySelector<HTMLElement>('#rb-hud-sec'),
      hint: this.root.querySelector<HTMLElement>('#rb-hud-hint'),
      balBar: this.root.querySelector<HTMLElement>('#rb-hud-bal-bar'),
      balNeedle: this.root.querySelector<HTMLElement>('#rb-hud-bal-needle'),
      balLed: this.root.querySelector<HTMLElement>('#rb-hud-bal-led'),
      balPct: this.root.querySelector<HTMLElement>('#rb-hud-bal-pct'),
      balStatus: this.root.querySelector<HTMLElement>('#rb-hud-bal-status'),
      crystals: this.root.querySelector<HTMLElement>('#rb-hud-crystals'),
      mute: this.root.querySelector<HTMLElement>('#rb-hud-mute'),
    };

    this.root.querySelector('#rb-tut-ok')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.root.querySelector('#rb-tutorial')?.remove();
      this.cb.onDismissTutorial();
    });
    this.root.querySelector('#rb-hud-pause')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onTogglePause();
    });
    this.root.querySelector('#rb-hud-mute')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onToggleSound();
    });
    this.root.querySelector('#rb-hud-settings')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onOpenSettings();
    });

    // Virtual Joystick
    const pad = this.root.querySelector<HTMLElement>('#rb-joy-pad');
    const knob = this.root.querySelector<HTMLElement>('#rb-joy-knob');
    if (pad && knob) {
      let activeId: number | null = null;
      const updateJoy = (clientX: number, clientY: number) => {
        const rect = pad.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.36;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.cb.onTouchMove(dx / maxR, -dy / maxR);
      };
      pad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.cb.onUserInteract();
        activeId = e.pointerId;
        pad.setPointerCapture(e.pointerId);
        updateJoy(e.clientX, e.clientY);
      });
      pad.addEventListener('pointermove', (e) => {
        if (activeId !== e.pointerId) return;
        updateJoy(e.clientX, e.clientY);
      });
      const endJoy = (e: PointerEvent) => {
        if (activeId !== e.pointerId) return;
        activeId = null;
        knob.style.transform = 'translate(0px, 0px)';
        this.cb.onTouchMove(0, 0);
      };
      pad.addEventListener('pointerup', endJoy);
      pad.addEventListener('pointercancel', endJoy);
    }

    const bindHold = (sel: string, dir: -1 | 1) => {
      const btn = this.root.querySelector(sel);
      btn?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.cb.onUserInteract();
        this.cb.onTouchBalance(dir);
      });
      btn?.addEventListener('pointerup', () => this.cb.onTouchBalance(0));
      btn?.addEventListener('pointerleave', () => this.cb.onTouchBalance(0));
    };
    bindHold('#rb-t-bal-l', -1);
    bindHold('#rb-t-bal-r', 1);

    this.root.querySelector('#rb-t-jump')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onUserInteract();
      this.cb.onTouchJump();
    });

    this.updateHud(data);
  }

  public updateHud(data: BalanceHudData): void {
    const r = this.hudRefs;
    if (r.cp) r.cp.textContent = `CP ${data.checkpointIdx}/${data.totalCheckpoints}`;
    if (r.prog) r.prog.textContent = `${data.progressPct}%`;
    if (r.dist) r.dist.textContent = `${Math.max(0, data.distanceRemaining).toFixed(1)}m`;
    if (r.sec && data.sectionName) r.sec.textContent = data.sectionName;
    if (r.hint) r.hint.textContent = data.hintText ?? 'WASD Move · Q/E Balance · Space Jump';
    if (r.crystals) r.crystals.textContent = `💎 ${data.crystals}/${data.totalCrystals}`;
    if (r.mute) r.mute.textContent = data.muted ? 'MUTE' : 'SFX';

    const pct = data.stabilityPct;
    const color =
      pct >= 70
        ? '#10B981'
        : pct >= 45
          ? '#FACC15'
          : pct >= 20
            ? '#F97316'
            : '#EF4444';
    const label =
      pct >= 70
        ? 'STABLE'
        : pct >= 45
          ? 'WARNING'
          : pct >= 20
            ? 'CRITICAL'
            : 'FALLING RISK';
    if (r.balPct) r.balPct.textContent = `${pct}%`;
    if (r.balStatus) {
      r.balStatus.textContent = label;
      r.balStatus.style.color = color;
    }
    if (r.balBar) {
      r.balBar.style.width = `${pct}%`;
      r.balBar.style.background = color;
    }
    if (r.balLed) {
      r.balLed.style.background = color;
      r.balLed.style.boxShadow = `0 0 8px ${color}`;
    }
    if (r.balNeedle) {
      const roll = data.rollAngle ?? 0;
      const needlePct = Math.max(6, Math.min(94, 50 + (roll / 0.56) * 44));
      r.balNeedle.style.left = `${needlePct}%`;
      r.balNeedle.style.background = color;
      r.balNeedle.style.boxShadow = `0 0 8px ${color}`;
    }
  }

  public renderPause(settings: BalanceSettings): void {
    this.hudRefs = {};
    this.cancelScoreAnim?.();
    this.cancelScoreAnim = null;

    if (this.pauseSubModal === 'instructions') {
      this.root.innerHTML = renderInstructionsModalHtml(BALANCE_INSTRUCTIONS, {
        accentHex: '#0EA5E9',
        secondaryHex: '#FACC15',
        radiusPx: 20,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.pauseSubModal = null;
        this.renderPause(settings);
      });
      return;
    }

    if (this.pauseSubModal === 'confirm_restart' || this.pauseSubModal === 'confirm_exit') {
      const isRestart = this.pauseSubModal === 'confirm_restart';
      this.root.innerHTML = renderConfirmModalHtml({
        title: isRestart ? 'Restart Level?' : 'Exit to Level Select?',
        message: 'Your current progress in this round will be lost.',
        confirmLabel: isRestart ? 'Restart' : 'Exit Game',
        danger: !isRestart,
        accentHex: '#0EA5E9',
      });
      this.root.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
        this.pauseSubModal = null;
        this.renderPause(settings);
      });
      this.root.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
        const act = this.pauseSubModal;
        this.pauseSubModal = null;
        this.cb.onUserInteract();
        if (act === 'confirm_restart') this.cb.onRestartLevel();
        else this.cb.onBackToLevels();
      });
      return;
    }

    if (this.pauseSubModal === 'settings') {
      this.root.innerHTML = `
        <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Robot Balance Settings">
          <div class="pg-modal" style="max-width:440px;--pg-accent:#0EA5E9;--pg-accent-dark:#0284C7;border-color:rgba(14,165,233,0.45);display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#0EA5E9;text-transform:uppercase;">Robot Balance 3D</div>
                <div style="font-size:19px;font-weight:900;">Audio, Controls &amp; Camera</div>
              </div>
              <button type="button" id="rb-s-close" class="pg-btn pg-btn-secondary" style="padding:6px 12px;font-size:12px;">Back</button>
            </div>

            <div style="padding:12px;border-radius:12px;background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.16);display:flex;flex-direction:column;gap:10px;">
              <label style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;">
                <span>Sound Effects</span>
                <button type="button" id="rb-p-mute" class="pg-btn ${settings.sfxEnabled ? 'pg-btn-primary' : 'pg-btn-secondary'}" style="padding:5px 12px;font-size:11px;">${settings.sfxEnabled ? 'Active' : 'Muted'}</button>
              </label>
              <div>
                <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;margin-bottom:4px;">
                  <span>Sound Effects Volume</span>
                  <span id="rb-vol-val">${Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input id="rb-vol-range" type="range" min="0" max="100" value="${Math.round(settings.sfxVolume * 100)}" style="width:100%;accent-color:#0EA5E9;" />
              </div>
              <div>
                <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;margin-bottom:4px;">
                  <span>Control Sensitivity</span>
                  <span id="rb-ctrl-val">${settings.controlSensitivity.toFixed(1)}x</span>
                </div>
                <input id="rb-ctrl-range" type="range" min="50" max="160" value="${Math.round(settings.controlSensitivity * 100)}" style="width:100%;accent-color:#0EA5E9;" />
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;">
                <span>Camera Sensitivity</span>
                <div style="display:flex;gap:4px;">
                  ${(['low', 'medium', 'high'] as const)
                    .map(
                      (v) =>
                        `<button type="button" data-camsens="${v}" class="rb-btn ${settings.cameraSensitivityTier === v ? 'rb-btn-primary' : 'rb-btn-slate'}" style="padding:4px 8px;font-size:10px;">${v}</button>`
                    )
                    .join('')}
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;">
                <span>Auto Follow Camera</span>
                <div style="display:flex;gap:4px;">
                  <button type="button" id="rb-cam-auto-btn" class="rb-btn ${settings.cameraAutoFollow ? 'rb-btn-primary' : 'rb-btn-slate'}" style="padding:4px 9px;font-size:10px;">${settings.cameraAutoFollow ? 'Enabled' : 'Manual'}</button>
                  <button type="button" id="rb-cam-reset-btn" class="rb-btn rb-btn-slate" style="padding:4px 8px;font-size:10px;">Reset Cam</button>
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;">
                <span>Graphics Quality</span>
                <div style="display:flex;gap:4px;">
                  ${(['low', 'medium', 'high'] as const)
                    .map(
                      (q) =>
                        `<button type="button" data-qual="${q}" class="rb-btn ${settings.graphicsQuality === q ? 'rb-btn-primary' : 'rb-btn-slate'}" style="padding:4px 8px;font-size:10px;">${q}</button>`
                    )
                    .join('')}
                </div>
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;gap:10px;">
              <button type="button" id="rb-s-reset" class="pg-btn pg-btn-ghost" style="font-size:12px;">Reset Settings</button>
              <button type="button" id="rb-s-done" class="pg-btn pg-btn-primary">Done</button>
            </div>
          </div>
        </div>
      `;
      const closeSettings = () => {
        this.pauseSubModal = null;
        this.renderPause(settings);
      };
      this.root.querySelector('#rb-s-close')?.addEventListener('click', closeSettings);
      this.root.querySelector('#rb-s-done')?.addEventListener('click', closeSettings);
      this.root.querySelector('#rb-s-reset')?.addEventListener('click', () => {
        const next = this.cb.onResetSettings();
        this.renderPause(next);
      });
      this.root.querySelector('#rb-p-mute')?.addEventListener('click', () => {
        this.cb.onUserInteract();
        this.cb.onToggleSound();
      });
      this.root.querySelector<HTMLInputElement>('#rb-vol-range')?.addEventListener('input', (e) => {
        const val = Number((e.target as HTMLInputElement).value);
        const lbl = this.root.querySelector('#rb-vol-val');
        if (lbl) lbl.textContent = `${val}%`;
        this.cb.onVolumeChange(val / 100);
      });
      this.root.querySelector<HTMLInputElement>('#rb-ctrl-range')?.addEventListener('input', (e) => {
        const val = Number((e.target as HTMLInputElement).value) / 100;
        const lbl = this.root.querySelector('#rb-ctrl-val');
        if (lbl) lbl.textContent = `${val.toFixed(1)}x`;
        this.cb.onUpdateSettings({ controlSensitivity: val });
      });
      this.root.querySelectorAll<HTMLButtonElement>('[data-camsens]').forEach((b) => {
        b.addEventListener('click', () => {
          this.cb.onUpdateSettings({
            cameraSensitivityTier: b.dataset.camsens as BalanceSettings['cameraSensitivityTier'],
          });
        });
      });
      this.root.querySelector('#rb-cam-auto-btn')?.addEventListener('click', () => {
        this.cb.onUpdateSettings({ cameraAutoFollow: !settings.cameraAutoFollow });
      });
      this.root.querySelector('#rb-cam-reset-btn')?.addEventListener('click', () => {
        this.cb.onResetCamera();
      });
      this.root.querySelectorAll<HTMLButtonElement>('[data-qual]').forEach((b) => {
        b.addEventListener('click', () => {
          const q = b.dataset.qual as BalanceSettings['graphicsQuality'];
          this.cb.onUpdateSettings({ graphicsQuality: q });
        });
      });
      return;
    }

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div class="pg-modal" style="max-width:380px;text-align:center;--pg-accent:#0EA5E9;--pg-accent-dark:#0284C7;border-color:rgba(14,165,233,0.45);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#0EA5E9;text-transform:uppercase;">Robot Balance 3D</div>
          <h2 style="margin:0;font-size:24px;font-weight:900;color:#FFFFFF;">Game Paused</h2>
          <p style="margin:0 0 4px;font-size:12px;color:#94A3B8;">Gyro simulation &amp; timers are safely paused.</p>
          <button type="button" id="rb-p-resume" class="pg-btn pg-btn-primary">Resume Game</button>
          <button type="button" id="rb-p-cp" class="pg-btn pg-btn-secondary">Restart Checkpoint</button>
          <button type="button" id="rb-p-restart" class="pg-btn pg-btn-secondary">Restart Level</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" id="rb-p-settings" class="pg-btn pg-btn-secondary" style="font-size:12px;">Settings</button>
            <button type="button" id="rb-p-help" class="pg-btn pg-btn-secondary" style="font-size:12px;">Instructions</button>
          </div>
          <button type="button" id="rb-p-levels" class="pg-btn pg-btn-danger" style="background:rgba(244,63,94,0.14);border-color:rgba(251,113,133,0.4);color:#FDA4AF;">Exit to Levels</button>
        </div>
      </div>
    `;
    this.root.querySelector('#rb-p-resume')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onTogglePause();
    });
    this.root.querySelector('#rb-p-cp')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onRetryCheckpoint();
    });
    this.root.querySelector('#rb-p-restart')?.addEventListener('click', () => {
      this.pauseSubModal = 'confirm_restart';
      this.renderPause(settings);
    });
    this.root.querySelector('#rb-p-settings')?.addEventListener('click', () => {
      this.pauseSubModal = 'settings';
      this.renderPause(settings);
    });
    this.root.querySelector('#rb-p-help')?.addEventListener('click', () => {
      this.pauseSubModal = 'instructions';
      this.renderPause(settings);
    });
    this.root.querySelector('#rb-p-levels')?.addEventListener('click', () => {
      this.pauseSubModal = 'confirm_exit';
      this.renderPause(settings);
    });
  }

  public renderVictory(params: {
    level: BalanceLevelDefinition;
    world: BalanceWorldDefinition;
    elapsedSec: number;
    avgStabilityPct: number;
    falls: number;
    crystals: number;
    totalCrystals: number;
    result: LevelCompletionResult;
  }): void {
    this.hudRefs = {};
    this.cancelScoreAnim?.();
    const { level, world, elapsedSec, avgStabilityPct, falls, crystals, totalCrystals, result } = params;
    const starsHtml = [1, 2, 3]
      .map(
        (n, idx) =>
          `<span class="pg-star-reveal" style="animation-delay:${idx * 120}ms;">${renderStarSvg(
            result.starsEarned >= n,
            34
          )}</span>`
      )
      .join('');

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Level Complete">
        <div class="pg-modal" style="max-width:460px;text-align:center;--pg-accent:${world.accentHex};--pg-accent-dark:#0284C7;border-color:${world.accentHex}77;display:flex;flex-direction:column;gap:14px;">
          <div>
            <div class="pg-trophy-float" style="margin-bottom:4px;">${renderTrophySvg(world.accentHex, 56)}</div>
            <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:${world.accentHex};text-transform:uppercase;">
              World ${world.id} &middot; Level ${level.id}: ${esc(level.name)}
            </div>
            <h2 style="font-size:25px;font-weight:900;margin:4px 0 2px;color:#FFFFFF;">BALANCE MASTER!</h2>
            <p style="margin:0;font-size:12px;color:#94A3B8;">Stage cleared with precision gyro control.</p>
          </div>
          <div style="display:flex;justify-content:center;gap:10px;">${starsHtml}</div>
          <div class="pg-stat-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
            <div class="pg-stat-box">
              <div class="pg-stat-label">Time</div>
              <div class="pg-stat-val" style="color:${world.accentHex};">${elapsedSec.toFixed(1)}s</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Stability Score</div>
              <div class="pg-stat-val"><span id="rb-v-score">0</span> <span style="font-size:12px;color:#94A3B8;">(${Math.round(avgStabilityPct)}%)</span></div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Crystals &middot; Falls</div>
              <div class="pg-stat-val" style="font-size:15px;">💎 ${crystals}/${totalCrystals} &middot; ${falls} Falls</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Rewards</div>
              <div class="pg-stat-val" style="font-size:14px;color:#FDE047;">+${result.coinsAwarded}c &middot; +${result.xpAwarded} XP</div>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${
              result.unlockedNextLevel
                ? `<button type="button" id="rb-v-next" class="pg-btn pg-btn-primary" style="flex:1;min-width:140px;--pg-accent:#10B981;--pg-accent-dark:#059669;">Next Level &rarr;</button>`
                : ''
            }
            <button type="button" id="rb-v-replay" class="pg-btn ${result.unlockedNextLevel ? 'pg-btn-secondary' : 'pg-btn-primary'}" style="flex:1;">Replay</button>
            <button type="button" id="rb-v-world" class="pg-btn pg-btn-ghost" style="flex:1;">Back to World</button>
          </div>
        </div>
      </div>
    `;

    this.cancelScoreAnim = animateNumberCountUp(
      this.root.querySelector('#rb-v-score'),
      result.stabilityScore,
      480
    );

    this.root.querySelector('#rb-v-next')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      if (result.unlockedNextLevel) this.cb.onNextLevel(result.unlockedNextLevel);
    });
    this.root.querySelector('#rb-v-replay')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onRestartLevel();
    });
    this.root.querySelector('#rb-v-world')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onBackToLevels();
    });
  }

  public renderGameOver(params: {
    level: BalanceLevelDefinition;
    checkpointIdx: number;
    totalCheckpoints: number;
    falls: number;
    progressPct: number;
  }): void {
    this.hudRefs = {};
    const { level, checkpointIdx, totalCheckpoints, falls, progressPct } = params;

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Over">
        <div class="pg-modal pg-fail-enter" style="max-width:410px;text-align:center;--pg-accent:#0EA5E9;--pg-accent-dark:#0284C7;border-color:rgba(239,68,68,0.5);display:flex;flex-direction:column;gap:12px;">
          <div>${renderFailShieldSvg(52)}</div>
          <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#F87171;text-transform:uppercase;">
            Level ${level.id} &middot; ${esc(level.name)}
          </div>
          <h2 style="font-size:23px;font-weight:900;margin:0;color:#FFFFFF;">LOST YOUR BALANCE!</h2>
          <p style="margin:0;font-size:12px;color:#94A3B8;">Resume at your checkpoint or restart the stage cleanly.</p>
          <div class="pg-stat-grid">
            <div class="pg-stat-box">
              <div class="pg-stat-label">Checkpoint</div>
              <div class="pg-stat-val">${checkpointIdx}/${totalCheckpoints}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Falls</div>
              <div class="pg-stat-val" style="color:#FB923C;">${falls}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Progress</div>
              <div class="pg-stat-val" style="color:#38BDF8;">${progressPct}%</div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;padding-top:4px;">
            <button type="button" id="rb-f-cp" class="pg-btn pg-btn-primary">Retry Checkpoint</button>
            <button type="button" id="rb-f-restart" class="pg-btn pg-btn-danger">Restart Level</button>
            <button type="button" id="rb-f-levels" class="pg-btn pg-btn-ghost">Back to Levels</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#rb-f-cp')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onRetryCheckpoint();
    });
    this.root.querySelector('#rb-f-restart')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onRestartLevel();
    });
    this.root.querySelector('#rb-f-levels')?.addEventListener('click', () => {
      this.cb.onUserInteract();
      this.cb.onBackToLevels();
    });
  }

  public dispose(): void {
    this.cancelScoreAnim?.();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.root.remove();
  }
}
