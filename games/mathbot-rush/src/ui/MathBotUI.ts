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
import { ALL_MATH_TOPICS } from '../math/MathGenerator.js';
import { MATH_LEVELS, MATH_WORLDS, ROBOT_SKINS, getLevelsByWorld } from '../config/levels.js';
import { NEXT_CHALLENGE_INTERVAL_SEC } from '../engine/MathRunnerSimulation.js';
import type {
  GameMode,
  HudSnapshot,
  MathSettings,
  MathTopic,
  PlayerProgressState,
  RobotSkinId,
  RunSummary,
} from '../types.js';

export type HubScreen = 'menu' | 'world_map' | 'level_select' | 'skins';

export interface MathBotUICallbacks {
  onStartLevel: (levelId: number, mode: GameMode) => void;
  onStartPractice: (topic: MathTopic | 'all') => void;
  onChooseAnswer: (lane: 0 | 1 | 2) => void;
  onShiftLane: (delta: -1 | 1) => void;
  onJump: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenHub: () => void;
  onNavigateHub: (screen: HubScreen) => void;
  onSelectWorld: (worldId: number) => void;
  onSelectLevel: (levelId: number) => void;
  onSelectSkin: (skinId: RobotSkinId) => { ok: boolean; reason?: string };
  onUpdateSettings: (patch: Partial<MathSettings>) => void;
  onResetSettings: () => MathSettings;
  onToggleSfxMute: () => void;
  onToggleMusic: () => void;
}

const MATHBOT_INSTRUCTIONS: GameInstructionSpec = {
  gameTitle: 'MathBot Rush 3D',
  subtitle: 'Futuristic Mental Math Runner',
  objective:
    'Sprint through futuristic skyways, solve each equation in the static HUD, and dash through the matching 3D gateway portal.',
  controls: [
    { action: 'Select Portal 1 / 2 / 3', keys: ['1', '2', '3', 'Click'] },
    { action: 'Switch Lane', keys: ['A', 'D', '←', '→'] },
    { action: 'Confirm Current Lane', keys: ['Enter'] },
    { action: 'Jump Barrier', keys: ['Space', 'W'] },
    { action: 'Pause', keys: ['P', 'Esc'] },
  ],
  howToPlay: [
    'Read the fixed holographic question at the top-center while running.',
    'Choose the matching answer portal with keys 1/2/3, clicking the 3D gateway, or steering into its lane.',
    'Leap over orange energy barriers with Space and grab coins & crystals.',
  ],
  scoringRules: [
    'Correct portals earn 140+ PTS multiplied by your streak combo (up to x5).',
    'Bonus crystal gates award 200 PTS; Boss trials award 220 PTS & 35 XP.',
    'Stars (1–3) depend on target score and accuracy.',
  ],
  specialMechanics: [
    'Speed accelerates progressively as your combo climbs.',
    'Timers scale by tier: Beginner 8–10s, Intermediate 6–8s, Advanced 4–6s, Expert 3–5s.',
  ],
};

const HUD_STYLES = `
  @keyframes mbQuestionIn {
    0% { opacity: 0; transform: translateY(-8px) scale(0.96); }
    100% { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes mbPopIn {
    0% { opacity: 0; transform: translateY(6px) scale(0.94); }
    100% { opacity: 1; transform: translateY(0) scale(1); }
  }
  .mb-q-anim { animation: mbQuestionIn 220ms cubic-bezier(0.22, 1, 0.36, 1); }
  .mb-pop-anim { animation: mbPopIn 200ms cubic-bezier(0.22, 1, 0.36, 1); }
  .mb-dock-btn {
    transition: transform 140ms ease, background 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
    cursor: pointer;
  }
  .mb-dock-btn:hover:not(:disabled) {
    transform: translateY(-2px);
  }
  .mb-dock-btn:active:not(:disabled) {
    transform: translateY(0);
  }
  @media (max-width: 720px) {
    .mb-hud-pad { padding: 8px 10px !important; }
    .mb-left-chip { padding: 5px 9px !important; font-size: 11px !important; }
    .mb-top-row { grid-template-columns: auto 1fr auto !important; gap: 6px !important; }
    .mb-stat-pill { padding: 5px 8px !important; font-size: 11px !important; }
    .mb-q-card { padding: 8px 14px !important; min-width: 0 !important; width: 100% !important; }
    .mb-choice-btn { min-width: 88px !important; padding: 8px 12px !important; font-size: 15px !important; }
    .mb-menu-dock { padding: 10px !important; gap: 8px !important; }
  }
`;

export class MathBotUI {
  private root: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private selectedPracticeTopic: MathTopic | 'all' = 'all';
  private showSettingsModal = false;
  private showInstructionsModal = false;
  private confirmAction: 'restart' | 'exit' | null = null;
  private cancelScoreAnim: (() => void) | null = null;
  private skinStatusMsg = '';

  // Cached DOM references for lightweight 60fps HUD updates
  private ringCircleEl: SVGCircleElement | null = null;
  private ringTextEl: HTMLElement | null = null;
  private qProgressEl: HTMLElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private coinsEl: HTMLElement | null = null;
  private comboEl: HTMLElement | null = null;
  private modeTimerEl: HTMLElement | null = null;
  private bossPillEl: HTMLElement | null = null;
  private questionCardEl: HTMLElement | null = null;
  private questionTagEl: HTMLElement | null = null;
  private questionTextEl: HTMLElement | null = null;
  private questionBarEl: HTMLElement | null = null;
  private sfxBtnEl: HTMLButtonElement | null = null;
  private musicBtnEl: HTMLButtonElement | null = null;
  private explainCardEl: HTMLElement | null = null;
  private feedbackBadgeEl: HTMLElement | null = null;
  private rewardFloatEl: HTMLElement | null = null;
  private quickChoiceWrapEl: HTMLElement | null = null;
  private choiceBtns: HTMLButtonElement[] = [];
  private laneDots: HTMLElement[] = [];

  private lastQuestionKey = '';
  private lastPhase = '';
  private lastRewardId = -1;

  constructor(private container: HTMLElement, private cb: MathBotUICallbacks) {
    injectGameUiKitStyles();
    this.styleEl = document.createElement('style');
    this.styleEl.textContent = HUD_STYLES;
    container.appendChild(this.styleEl);

    this.root = document.createElement('div');
    this.root.style.position = 'absolute';
    this.root.style.inset = '0';
    this.root.style.zIndex = '20';
    this.root.style.overflow = 'hidden';
    this.root.style.pointerEvents = 'none';
    this.root.style.fontFamily = 'Inter, system-ui, -apple-system, sans-serif';
    this.root.style.color = '#F8FAFC';
    this.root.style.userSelect = 'none';
    container.appendChild(this.root);
  }

  private clearHudRefs(): void {
    this.cancelScoreAnim?.();
    this.cancelScoreAnim = null;
    this.ringCircleEl = null;
    this.ringTextEl = null;
    this.qProgressEl = null;
    this.scoreEl = null;
    this.coinsEl = null;
    this.comboEl = null;
    this.modeTimerEl = null;
    this.bossPillEl = null;
    this.questionCardEl = null;
    this.questionTagEl = null;
    this.questionTextEl = null;
    this.questionBarEl = null;
    this.sfxBtnEl = null;
    this.musicBtnEl = null;
    this.explainCardEl = null;
    this.feedbackBadgeEl = null;
    this.rewardFloatEl = null;
    this.quickChoiceWrapEl = null;
    this.choiceBtns = [];
    this.laneDots = [];
    this.lastQuestionKey = '';
    this.lastPhase = '';
    this.lastRewardId = -1;
  }

  public renderHub(progress: PlayerProgressState, settings: MathSettings): void {
    this.renderHubView('menu', progress, settings, 1, progress.unlockedLevelId);
  }

  public renderHubView(
    screen: HubScreen,
    progress: PlayerProgressState,
    settings: MathSettings,
    selectedWorldId: number,
    selectedLevelId: number
  ): void {
    this.clearHudRefs();

    if (this.showSettingsModal) {
      this.root.style.pointerEvents = 'auto';
      this.renderSettingsOverlay(progress, settings, () => {
        this.showSettingsModal = false;
        this.renderHubView(screen, progress, settings, selectedWorldId, selectedLevelId);
      });
      return;
    }

    if (this.showInstructionsModal) {
      this.root.style.pointerEvents = 'auto';
      this.root.innerHTML = renderInstructionsModalHtml(MATHBOT_INSTRUCTIONS, {
        accentHex: '#22D3EE',
        secondaryHex: '#3B82F6',
        radiusPx: 20,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.showInstructionsModal = false;
        this.renderHubView(screen, progress, settings, selectedWorldId, selectedLevelId);
      });
      return;
    }

    // Leave pointerEvents = 'none' on outer wrapper so clicks & drags reach the 3D Babylon canvas!
    this.root.style.pointerEvents = 'none';

    if (screen === 'world_map') {
      this.renderWorldMapOverlay(progress, selectedWorldId);
      return;
    }
    if (screen === 'level_select') {
      this.renderLevelPathwayOverlay(progress, settings, selectedWorldId, selectedLevelId);
      return;
    }
    if (screen === 'skins') {
      this.renderSkinsOverlay(progress, settings);
      return;
    }
    this.renderMainMenuOverlay(progress, settings);
  }

  private topCurrencyHtml(progress: PlayerProgressState): string {
    return `
      <div style="display:flex;align-items:center;gap:8px;pointer-events:auto;">
        <span style="padding:6px 12px;border-radius:999px;background:rgba(7,12,26,0.72);backdrop-filter:blur(10px);border:1px solid rgba(251,191,36,0.35);font-size:12px;font-weight:900;color:#FDE047;">${progress.coins} C</span>
        <span style="padding:6px 12px;border-radius:999px;background:rgba(7,12,26,0.72);backdrop-filter:blur(10px);border:1px solid rgba(56,189,248,0.35);font-size:12px;font-weight:900;color:#7DD3FC;">${progress.xp} XP</span>
      </div>
    `;
  }

  private renderMainMenuOverlay(progress: PlayerProgressState, settings: MathSettings): void {
    const nextLvl = Math.min(MATH_LEVELS.length, Math.max(1, progress.unlockedLevelId));

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:18px 22px;background:linear-gradient(180deg, rgba(4,8,20,0.48) 0%, rgba(4,8,20,0) 24%, rgba(4,8,20,0) 70%, rgba(4,8,20,0.68) 100%);">
        <!-- Minimal Header Bar -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="pointer-events:auto;display:flex;align-items:center;gap:10px;">
            <div style="width:10px;height:28px;border-radius:4px;background:linear-gradient(180deg,#22D3EE,#3B82F6);box-shadow:0 0 14px rgba(34,211,238,0.5);"></div>
            <div>
              <div style="font-size:20px;font-weight:900;letter-spacing:0.04em;color:#FFFFFF;text-shadow:0 2px 12px rgba(0,0,0,0.6);">MATHBOT RUSH 3D</div>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:8px;pointer-events:auto;">
            ${this.topCurrencyHtml(progress)}
            <button type="button" data-act="help" class="mb-dock-btn" title="How to Play" style="padding:7px 11px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,26,0.74);backdrop-filter:blur(10px);color:#E2E8F0;font-size:12px;font-weight:800;">?</button>
            <button type="button" data-act="settings" class="mb-dock-btn" style="padding:7px 13px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,26,0.74);backdrop-filter:blur(10px);color:#E2E8F0;font-size:12px;font-weight:800;">Settings</button>
          </div>
        </div>

        <!-- Bottom Minimal Console Dock (leaves 3D MathBot hero stage wide open) -->
        <div class="mb-menu-dock" style="display:flex;flex-direction:column;align-items:center;gap:10px;pointer-events:none;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px;pointer-events:auto;">
            <button type="button" data-act="play" class="mb-dock-btn" style="padding:13px 34px;border-radius:16px;border:1px solid rgba(103,232,249,0.75);background:linear-gradient(135deg,#06B6D4,#2563EB);color:#FFFFFF;font-size:16px;font-weight:900;letter-spacing:0.06em;box-shadow:0 12px 30px rgba(6,182,212,0.38);">
              &#9654; PLAY LV.${nextLvl}
            </button>
            <button type="button" data-act="world-map" class="mb-dock-btn" style="padding:13px 22px;border-radius:16px;border:1px solid rgba(56,189,248,0.42);background:rgba(7,14,32,0.82);backdrop-filter:blur(12px);color:#E0F2FE;font-size:14px;font-weight:900;letter-spacing:0.04em;">
              WORLD MAP
            </button>
            <button type="button" data-act="skins" class="mb-dock-btn" style="padding:13px 20px;border-radius:16px;border:1px solid rgba(168,85,247,0.42);background:rgba(15,14,38,0.82);backdrop-filter:blur(12px);color:#F3E8FF;font-size:14px;font-weight:900;letter-spacing:0.04em;">
              ROBOT SKINS
            </button>
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;pointer-events:auto;">
            <button type="button" data-mode="quick_math" class="mb-dock-btn" style="padding:7px 14px;border-radius:999px;border:1px solid rgba(34,211,238,0.28);background:rgba(6,12,28,0.76);backdrop-filter:blur(10px);color:#67E8F9;font-size:12px;font-weight:800;">Quick Math 60s</button>
            <button type="button" data-mode="time_attack" class="mb-dock-btn" style="padding:7px 14px;border-radius:999px;border:1px solid rgba(251,146,60,0.32);background:rgba(20,12,18,0.76);backdrop-filter:blur(10px);color:#FDBA74;font-size:12px;font-weight:800;">Time Attack</button>
            <div style="display:flex;align-items:center;gap:4px;padding:3px 4px 3px 8px;border-radius:999px;border:1px solid rgba(52,211,153,0.32);background:rgba(6,22,22,0.8);backdrop-filter:blur(10px);">
              <select data-topic-select="1" style="background:transparent;border:none;color:#A7F3D0;font-size:12px;font-weight:800;outline:none;cursor:pointer;">
                <option value="all" style="background:#09141C;" ${this.selectedPracticeTopic === 'all' ? 'selected' : ''}>Practice: Mixed</option>
                ${ALL_MATH_TOPICS.map(
                  (t) => `<option value="${t.id}" style="background:#09141C;" ${this.selectedPracticeTopic === t.id ? 'selected' : ''}>${t.label}</option>`
                ).join('')}
              </select>
              <button type="button" data-mode="practice" class="mb-dock-btn" style="padding:5px 12px;border-radius:999px;border:none;background:#10B981;color:#022C22;font-size:11px;font-weight:900;">Go</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      this.cb.onStartLevel(nextLvl, 'adventure');
    });
    this.root.querySelector('[data-act="world-map"]')?.addEventListener('click', () => {
      this.cb.onNavigateHub('world_map');
    });
    this.root.querySelector('[data-act="skins"]')?.addEventListener('click', () => {
      this.skinStatusMsg = '';
      this.cb.onNavigateHub('skins');
    });
    this.root.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderHubView('menu', progress, settings, 1, nextLvl);
    });
    this.root.querySelector('[data-act="help"]')?.addEventListener('click', () => {
      this.showInstructionsModal = true;
      this.renderHubView('menu', progress, settings, 1, nextLvl);
    });
    this.root.querySelector('[data-mode="quick_math"]')?.addEventListener('click', () => {
      this.cb.onStartLevel(Math.min(15, nextLvl), 'quick_math');
    });
    this.root.querySelector('[data-mode="time_attack"]')?.addEventListener('click', () => {
      this.cb.onStartLevel(Math.min(20, nextLvl), 'time_attack');
    });
    const topicSel = this.root.querySelector('[data-topic-select]') as HTMLSelectElement | null;
    topicSel?.addEventListener('change', () => {
      this.selectedPracticeTopic = (topicSel.value as MathTopic | 'all') || 'all';
    });
    this.root.querySelector('[data-mode="practice"]')?.addEventListener('click', () => {
      this.cb.onStartPractice(this.selectedPracticeTopic);
    });
  }

  private renderWorldMapOverlay(progress: PlayerProgressState, selectedWorldId: number): void {
    const world = MATH_WORLDS.find((w) => w.id === selectedWorldId) ?? MATH_WORLDS[0];
    const worldLevels = getLevelsByWorld(world.id);
    const firstLvlId = worldLevels[0]?.id ?? 1;
    const unlocked = firstLvlId <= progress.unlockedLevelId;
    const stars = worldLevels.reduce((sum, l) => sum + (progress.levels[l.id]?.stars ?? 0), 0);

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:18px 22px;background:linear-gradient(180deg, rgba(4,8,20,0.45) 0%, rgba(4,8,20,0) 20%, rgba(4,8,20,0) 76%, rgba(4,8,20,0.72) 100%);">
        <!-- Minimal Top Bar -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <button type="button" data-back="1" class="mb-dock-btn" style="pointer-events:auto;padding:8px 14px;border-radius:12px;border:1px solid rgba(148,163,184,0.32);background:rgba(7,12,26,0.76);backdrop-filter:blur(10px);color:#F8FAFC;font-size:13px;font-weight:800;">
            &larr; Menu
          </button>
          <div style="font-size:12px;font-weight:900;letter-spacing:0.18em;color:#7DD3FC;text-transform:uppercase;text-shadow:0 2px 10px rgba(0,0,0,0.7);">3D WORLD MAP</div>
          ${this.topCurrencyHtml(progress)}
        </div>

        <!-- Bottom Minimal World Focus Controls -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;">
          <div style="display:flex;align-items:center;gap:10px;pointer-events:auto;flex-wrap:wrap;justify-content:center;">
            <button type="button" data-wstep="-1" class="mb-dock-btn" style="padding:11px 15px;border-radius:14px;border:1px solid rgba(148,163,184,0.34);background:rgba(7,14,32,0.84);backdrop-filter:blur(10px);color:#FFF;font-size:15px;font-weight:900;">&#9664;</button>

            <div style="min-width:220px;padding:10px 18px;border-radius:16px;border:1px solid ${world.accentHex}66;background:rgba(7,14,32,0.84);backdrop-filter:blur(12px);text-align:center;">
              <div style="display:flex;align-items:center;justify-content:center;gap:8px;">
                <span style="font-size:11px;font-weight:900;letter-spacing:0.14em;color:${world.accentHex};">W${world.id}</span>
                <span style="font-size:16px;font-weight:900;color:#FFFFFF;">${world.name}</span>
                <span style="font-size:12px;font-weight:900;color:#FBBF24;">&#9733; ${stars}/15</span>
              </div>
            </div>

            <button type="button" data-wstep="1" class="mb-dock-btn" style="padding:11px 15px;border-radius:14px;border:1px solid rgba(148,163,184,0.34);background:rgba(7,14,32,0.84);backdrop-filter:blur(10px);color:#FFF;font-size:15px;font-weight:900;">&#9654;</button>

            <button type="button" data-enter-world="1" ${unlocked ? '' : 'disabled'} class="mb-dock-btn" style="padding:12px 24px;border-radius:14px;border:none;background:${
              unlocked ? world.accentHex : 'rgba(30,41,59,0.85)'
            };color:${unlocked ? '#04121F' : '#64748B'};font-size:14px;font-weight:900;letter-spacing:0.04em;cursor:${
              unlocked ? 'pointer' : 'not-allowed'
            };">
              ${unlocked ? 'ENTER WORLD' : `LOCKED · LV ${firstLvlId}`}
            </button>
          </div>
          <div style="font-size:11px;font-weight:700;color:rgba(226,232,240,0.75);text-shadow:0 1px 6px rgba(0,0,0,0.8);">
            Click any 3D island to inspect &bull; &#9664; &#9654; switch worlds
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-back]')?.addEventListener('click', () => this.cb.onNavigateHub('menu'));
    this.root.querySelectorAll('[data-wstep]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number((btn as HTMLElement).dataset.wstep ?? 0);
        const nextId = ((selectedWorldId - 1 + delta + MATH_WORLDS.length) % MATH_WORLDS.length) + 1;
        this.cb.onSelectWorld(nextId);
      });
    });
    this.root.querySelector('[data-enter-world]')?.addEventListener('click', () => {
      if (unlocked) this.cb.onNavigateHub('level_select');
    });
  }

  private renderLevelPathwayOverlay(
    progress: PlayerProgressState,
    settings: MathSettings,
    selectedWorldId: number,
    selectedLevelId: number
  ): void {
    const world = MATH_WORLDS.find((w) => w.id === selectedWorldId) ?? MATH_WORLDS[0];
    const worldLevels = getLevelsByWorld(world.id);
    const lvlIdx = Math.max(0, worldLevels.findIndex((l) => l.id === selectedLevelId));
    const lvl = worldLevels[lvlIdx] ?? worldLevels[0];
    const unlocked = lvl.id <= progress.unlockedLevelId;
    const rec = progress.levels[lvl.id];
    const stars = rec?.stars ?? 0;
    const qSec = settings.answerTimerOverrideSec > 0 ? settings.answerTimerOverrideSec : lvl.questionTimeSec;
    const shortNum = String(lvlIdx + 1).padStart(2, '0');

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:18px 22px;background:linear-gradient(180deg, rgba(4,8,20,0.45) 0%, rgba(4,8,20,0) 20%, rgba(4,8,20,0) 76%, rgba(4,8,20,0.72) 100%);">
        <!-- Minimal Top Bar -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <button type="button" data-back="1" class="mb-dock-btn" style="pointer-events:auto;padding:8px 14px;border-radius:12px;border:1px solid rgba(148,163,184,0.32);background:rgba(7,12,26,0.76);backdrop-filter:blur(10px);color:#F8FAFC;font-size:13px;font-weight:800;">
            &larr; Worlds
          </button>
          <div style="font-size:13px;font-weight:900;letter-spacing:0.12em;color:${world.accentHex};text-transform:uppercase;text-shadow:0 2px 10px rgba(0,0,0,0.7);">W${world.id} &middot; ${world.name}</div>
          ${this.topCurrencyHtml(progress)}
        </div>

        <!-- Bottom Minimal Monument Selector Bar -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;">
          <div style="display:flex;align-items:center;gap:10px;pointer-events:auto;flex-wrap:wrap;justify-content:center;">
            <button type="button" data-lstep="-1" class="mb-dock-btn" style="padding:11px 15px;border-radius:14px;border:1px solid rgba(148,163,184,0.34);background:rgba(7,14,32,0.84);backdrop-filter:blur(10px);color:#FFF;font-size:15px;font-weight:900;">&#9664;</button>

            <div style="min-width:240px;padding:10px 18px;border-radius:16px;border:1px solid ${world.accentHex}66;background:rgba(7,14,32,0.86);backdrop-filter:blur(12px);text-align:center;">
              <div style="display:flex;align-items:center;justify-content:center;gap:8px;">
                <span style="font-size:15px;font-weight:900;color:#FFFFFF;">${shortNum} &ndash; ${lvl.title}</span>
                <span style="font-size:13px;color:#FBBF24;letter-spacing:1px;">${'&#9733;'.repeat(stars)}${'&#9734;'.repeat(3 - stars)}</span>
              </div>
              <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-top:3px;font-size:11px;font-weight:800;color:#94A3B8;">
                <span>${qSec}s Window</span>
                ${rec?.bestScore ? `<span>&bull; Best ${rec.bestScore}</span>` : ''}
                ${lvl.bossQuestions > 0 ? `<span style="color:#FDA4AF;">&bull; Boss Stage</span>` : ''}
              </div>
            </div>

            <button type="button" data-lstep="1" class="mb-dock-btn" style="padding:11px 15px;border-radius:14px;border:1px solid rgba(148,163,184,0.34);background:rgba(7,14,32,0.84);backdrop-filter:blur(10px);color:#FFF;font-size:15px;font-weight:900;">&#9654;</button>

            <button type="button" data-play-lvl="1" ${unlocked ? '' : 'disabled'} class="mb-dock-btn" style="padding:12px 28px;border-radius:14px;border:none;background:${
              unlocked ? world.accentHex : 'rgba(30,41,59,0.85)'
            };color:${unlocked ? '#04121F' : '#64748B'};font-size:14px;font-weight:900;letter-spacing:0.06em;cursor:${
              unlocked ? 'pointer' : 'not-allowed'
            };">
              ${unlocked ? (rec?.completed ? 'REPLAY' : 'RUN STAGE') : 'LOCKED'}
            </button>
          </div>
          <div style="font-size:11px;font-weight:700;color:rgba(226,232,240,0.75);text-shadow:0 1px 6px rgba(0,0,0,0.8);">
            Click any 3D monument on the pathway to select
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-back]')?.addEventListener('click', () => this.cb.onNavigateHub('world_map'));
    this.root.querySelectorAll('[data-lstep]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number((btn as HTMLElement).dataset.lstep ?? 0);
        const nextIdx = (lvlIdx + delta + worldLevels.length) % worldLevels.length;
        this.cb.onSelectLevel(worldLevels[nextIdx].id);
      });
    });
    this.root.querySelector('[data-play-lvl]')?.addEventListener('click', () => {
      if (unlocked) this.cb.onStartLevel(lvl.id, 'adventure');
    });
  }

  private renderSkinsOverlay(progress: PlayerProgressState, settings: MathSettings): void {
    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:18px 22px;background:linear-gradient(180deg, rgba(4,8,20,0.45) 0%, rgba(4,8,20,0) 20%, rgba(4,8,20,0) 68%, rgba(4,8,20,0.78) 100%);">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <button type="button" data-close="1" class="mb-dock-btn" style="pointer-events:auto;padding:8px 14px;border-radius:12px;border:1px solid rgba(148,163,184,0.32);background:rgba(7,12,26,0.76);backdrop-filter:blur(10px);color:#FFF;font-size:13px;font-weight:800;">
            &larr; Menu
          </button>
          <div style="font-size:12px;font-weight:900;color:#E9D5FF;letter-spacing:0.16em;">ROBOT ARMORY</div>
          ${this.topCurrencyHtml(progress)}
        </div>

        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;">
          ${
            this.skinStatusMsg
              ? `<div style="pointer-events:auto;padding:6px 14px;border-radius:999px;background:rgba(249,115,22,0.22);border:1px solid rgba(251,146,60,0.5);color:#FED7AA;font-size:12px;font-weight:800;">${this.skinStatusMsg}</div>`
              : ''
          }
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;pointer-events:auto;">
            ${ROBOT_SKINS.map((s) => {
              const unlocked = progress.unlockedSkins.includes(s.id);
              const selected = progress.selectedSkin === s.id;
              const c1 = `rgb(${s.primaryRgb.map((v) => Math.round(v * 255)).join(',')})`;
              const c2 = `rgb(${s.secondaryRgb.map((v) => Math.round(v * 255)).join(',')})`;
              return `
                <button type="button" data-skin="${s.id}" class="mb-dock-btn" style="min-width:128px;padding:10px 14px;border-radius:14px;border:1.5px solid ${
                  selected ? s.visorHex : 'rgba(148,163,184,0.26)'
                };background:rgba(8,14,32,0.86);backdrop-filter:blur(12px);color:#FFF;text-align:left;display:flex;align-items:center;gap:10px;">
                  <span style="width:24px;height:24px;border-radius:8px;flex-shrink:0;background:linear-gradient(135deg,${c1},${c2});border:2px solid ${s.visorHex};"></span>
                  <span>
                    <div style="font-size:12px;font-weight:900;">${s.name}</div>
                    <div style="font-size:10px;font-weight:800;color:${
                      selected ? '#34D399' : unlocked ? '#7DD3FC' : '#FDE047'
                    };">${selected ? 'Equipped' : unlocked ? 'Equip' : `${s.costCoins} C`}</div>
                  </span>
                </button>
              `;
            }).join('')}
          </div>
          <div style="font-size:11px;font-weight:700;color:rgba(226,232,240,0.72);">Drag horizontally to inspect chassis 360&deg;</div>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', () => {
      this.cb.onNavigateHub('menu');
    });
    this.root.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.skin as RobotSkinId;
        const res = this.cb.onSelectSkin(id);
        this.skinStatusMsg = res.ok ? '' : res.reason ?? 'Cannot unlock skin';
        this.renderHubView('skins', progress, settings, 1, progress.unlockedLevelId);
      });
    });
  }

  private renderSettingsOverlay(progress: PlayerProgressState, settings: MathSettings, onClose: () => void): void {
    const timerOpts: Array<{ v: 0 | 3 | 5 | 6 | 8 | 10 | 12; label: string }> = [
      { v: 0, label: 'Auto by Level Tier (3s–10s)' },
      { v: 3, label: '3 Seconds (Expert)' },
      { v: 5, label: '5 Seconds (Advanced)' },
      { v: 6, label: '6 Seconds (Intermediate)' },
      { v: 8, label: '8 Seconds (Beginner)' },
      { v: 10, label: '10 Seconds (Relaxed)' },
      { v: 12, label: '12 Seconds (Extended)' },
    ];
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="MathBot Rush Settings">
        <div class="pg-modal" style="max-width:460px;--pg-accent:#22D3EE;--pg-accent-dark:#0284C7;border-color:rgba(34,211,238,0.45);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#22D3EE;text-transform:uppercase;">MathBot Rush 3D</div>
              <div style="font-size:19px;font-weight:900;">Timer, Audio &amp; Graphics</div>
            </div>
            <button data-close="1" class="pg-btn pg-btn-secondary" style="padding:6px 12px;font-size:12px;">Done</button>
          </div>
          <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700;color:#CBD5E1;">
            <span>Answer Window Per Question</span>
            <select data-timer-opt="1" style="padding:9px 10px;border-radius:10px;border:1px solid rgba(56,189,248,0.35);background:#0F172A;color:#F8FAFC;font-size:13px;font-weight:700;">
              ${timerOpts.map((o) => `<option value="${o.v}" ${settings.answerTimerOverrideSec === o.v ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          </label>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:12px;font-weight:700;color:#CBD5E1;">Graphics Quality</span>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              ${(['low', 'medium', 'high'] as const)
                .map(
                  (q) =>
                    `<button type="button" data-gfx="${q}" class="pg-btn ${
                      settings.graphicsQuality === q ? 'pg-btn-primary' : 'pg-btn-secondary'
                    }" style="padding:7px;font-size:11px;text-transform:uppercase;">${q}</button>`
                )
                .join('')}
            </div>
          </div>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Sound Effects (SFX)</span>
            <input type="checkbox" data-set="sfxEnabled" ${settings.sfxEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#22D3EE;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#CBD5E1;">
            <span>SFX Volume (<span data-vol-label="sfxVolume">${Math.round(settings.sfxVolume * 100)}</span>%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-range="sfxVolume" style="accent-color:#22D3EE;" />
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Background Synth Music</span>
            <input type="checkbox" data-set="musicEnabled" ${settings.musicEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#22D3EE;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#CBD5E1;">
            <span>Music Volume (<span data-vol-label="musicVolume">${Math.round(settings.musicVolume * 100)}</span>%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.musicVolume}" data-range="musicVolume" style="accent-color:#22D3EE;" />
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Show Solution Explanations</span>
            <input type="checkbox" data-set="showHintsInPractice" ${settings.showHintsInPractice ? 'checked' : ''} style="width:16px;height:16px;accent-color:#22D3EE;" />
          </label>
          <div style="display:flex;justify-content:space-between;gap:10px;padding-top:4px;">
            <button type="button" data-reset-set="1" class="pg-btn pg-btn-ghost" style="font-size:12px;">Reset Settings</button>
            <button type="button" data-close="1" class="pg-btn pg-btn-primary" style="padding:9px 20px;">Save &amp; Close</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', onClose));
    this.root.querySelector('[data-timer-opt]')?.addEventListener('change', (e) => {
      const val = Number((e.target as HTMLSelectElement).value) as MathSettings['answerTimerOverrideSec'];
      this.cb.onUpdateSettings({ answerTimerOverrideSec: val });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-gfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.gfx as MathSettings['graphicsQuality'];
        this.cb.onUpdateSettings({ graphicsQuality: q });
        this.renderSettingsOverlay(progress, { ...settings, graphicsQuality: q }, onClose);
      });
    });
    this.root.querySelectorAll('[data-set]').forEach((el) => {
      el.addEventListener('change', () => {
        const key = (el as HTMLElement).dataset.set as keyof MathSettings;
        this.cb.onUpdateSettings({ [key]: (el as HTMLInputElement).checked });
      });
    });
    this.root.querySelectorAll('[data-range]').forEach((el) => {
      el.addEventListener('input', () => {
        const key = (el as HTMLElement).dataset.range as keyof MathSettings;
        const val = Number((el as HTMLInputElement).value);
        this.cb.onUpdateSettings({ [key]: val });
        const lbl = this.root.querySelector(`[data-vol-label="${key}"]`);
        if (lbl) lbl.textContent = String(Math.round(val * 100));
      });
    });
    this.root.querySelector('[data-reset-set]')?.addEventListener('click', () => {
      const reset = this.cb.onResetSettings();
      this.renderSettingsOverlay(progress, reset, onClose);
    });
  }

  public mountHud(snap: HudSnapshot): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'none';
    const circ = 2 * Math.PI * 16;

    this.root.innerHTML = `
      <div class="mb-hud-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 16px;">
        <!-- MINIMAL TOP GAMING HUD -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;width:100%;">
          <div class="mb-top-row" style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;width:100%;">
            <!-- Compact Top-Left: Logo & Level -->
            <div class="mb-left-chip" style="justify-self:start;display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:rgba(6,12,28,0.72);backdrop-filter:blur(10px);border:1px solid ${snap.worldAccent}44;">
              <span style="font-size:11px;font-weight:900;color:#38BDF8;letter-spacing:0.12em;">MATHBOT</span>
              <span style="width:1px;height:12px;background:rgba(148,163,184,0.3);"></span>
              <span style="font-size:12px;font-weight:900;color:#FFFFFF;">LV ${snap.levelId}</span>
              <span data-hud="qprog" style="font-size:11px;font-weight:800;color:#94A3B8;">${snap.questionIndex}/${snap.questionTotal}</span>
              <span data-hud="boss" style="display:none;padding:2px 6px;border-radius:999px;background:rgba(244,63,94,0.24);color:#FDA4AF;font-size:10px;font-weight:900;"></span>
            </div>

            <!-- Compact Top-Center: Circular Countdown + Score + Combo -->
            <div style="justify-self:center;display:flex;align-items:center;gap:10px;padding:4px 12px;border-radius:999px;background:rgba(6,12,28,0.78);backdrop-filter:blur(10px);border:1px solid rgba(56,189,248,0.3);">
              <div style="position:relative;width:38px;height:38px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                <svg width="38" height="38" viewBox="0 0 38 38" style="transform:rotate(-90deg);">
                  <circle cx="19" cy="19" r="16" stroke="rgba(148,163,184,0.2)" stroke-width="3.5" fill="none"/>
                  <circle data-hud="ring" cx="19" cy="19" r="16" stroke="#22D3EE" stroke-width="3.5" stroke-linecap="round" fill="none" stroke-dasharray="${circ}" stroke-dashoffset="0" style="transition:stroke-dashoffset 0.1s linear,stroke 0.2s;"/>
                </svg>
                <span data-hud="ring-text" style="position:absolute;font-size:11px;font-weight:900;color:#F8FAFC;">${snap.questionTimeLimitSec}s</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:900;">
                <span data-hud="score" style="color:#FFFFFF;font-size:14px;">0</span>
                <span data-hud="combo" style="color:#FBBF24;font-size:11px;">x1</span>
              </div>
              <div data-hud="mode-timer" style="display:${snap.modeTimerRemainingSec !== null ? 'block' : 'none'};padding:2px 7px;border-radius:999px;background:rgba(249,115,22,0.24);font-size:11px;font-weight:900;color:#FDBA74;">
                ${snap.modeTimerRemainingSec ?? 60}s
              </div>
            </div>

            <!-- Compact Top-Right: Coins · Audio · Pause -->
            <div style="justify-self:end;display:flex;align-items:center;gap:6px;pointer-events:auto;">
              <div class="mb-stat-pill" style="padding:6px 10px;border-radius:999px;background:rgba(6,12,28,0.74);backdrop-filter:blur(10px);border:1px solid rgba(251,191,36,0.34);font-size:12px;font-weight:900;color:#FDE047;">
                +<span data-hud="coins">0</span> C
              </div>
              <button data-hud-sfx="1" title="Toggle SFX" style="padding:6px 9px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(6,12,28,0.78);color:#E2E8F0;font-size:11px;font-weight:800;cursor:pointer;">SFX</button>
              <button data-hud-music="1" title="Toggle BGM" style="padding:6px 9px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(6,12,28,0.78);color:#94A3B8;font-size:11px;font-weight:800;cursor:pointer;">BGM</button>
              <button data-hud-pause="1" title="Pause" style="padding:6px 12px;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(6,12,28,0.82);color:#FFF;font-size:11px;font-weight:900;cursor:pointer;">II</button>
            </div>
          </div>

          <!-- STATIC HOLOGRAPHIC QUESTION PANEL (Fixed Screen Coordinates) -->
          <div data-hud="qcard" class="mb-q-card" style="min-width:min(340px,86vw);max-width:540px;padding:9px 24px 11px;border-radius:16px;background:rgba(8,14,34,0.74);backdrop-filter:blur(14px);border:1px solid rgba(56,189,248,0.35);box-shadow:0 10px 28px rgba(0,0,0,0.35);text-align:center;position:relative;overflow:hidden;">
            <div data-hud="qtag" style="font-size:9px;font-weight:900;letter-spacing:0.2em;color:#38BDF8;text-transform:uppercase;opacity:0.88;">NEXT GATE</div>
            <div data-hud="qtext" style="font-size:clamp(22px, 3vw, 32px);font-weight:900;letter-spacing:0.02em;color:#FFFFFF;line-height:1.18;margin-top:2px;">Get Ready...</div>
            <div style="position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(148,163,184,0.16);">
              <div data-hud="qbar" style="height:100%;width:100%;background:#22D3EE;transition:width 0.08s linear;"></div>
            </div>
          </div>
        </div>

        <!-- Middle Floating Feedback (compact, never obscures portals) -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;">
          <div data-hud="reward" class="mb-pop-anim" style="display:none;padding:5px 14px;border-radius:999px;background:rgba(16,185,129,0.24);border:1px solid rgba(52,211,153,0.5);color:#6EE7B7;font-size:12px;font-weight:900;"></div>
          <div data-hud="feedback" class="mb-pop-anim" style="display:none;padding:6px 15px;border-radius:999px;font-size:12px;font-weight:900;letter-spacing:0.05em;"></div>
          <div data-hud="explain" class="mb-pop-anim" style="display:none;max-width:460px;padding:7px 14px;border-radius:12px;background:rgba(6,22,28,0.88);border:1px solid rgba(34,211,238,0.4);color:#CCFBF1;font-size:12px;font-weight:700;text-align:center;"></div>
        </div>

        <!-- Minimal Bottom Controls -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:auto;">
          <div data-hud="choices" style="display:none;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;">
            ${[0, 1, 2]
              .map(
                (i) =>
                  `<button data-choice="${i}" class="mb-choice-btn mb-dock-btn" style="min-width:112px;padding:9px 16px;border-radius:14px;border:1px solid rgba(56,189,248,0.4);background:rgba(7,14,32,0.82);backdrop-filter:blur(10px);color:#FFFFFF;font-size:16px;font-weight:900;box-shadow:0 6px 20px rgba(0,0,0,0.34);">—</button>`
              )
              .join('')}
          </div>

          <div style="display:flex;align-items:center;gap:8px;">
            <button data-steer="-1" class="mb-dock-btn" aria-label="Steer Left" style="padding:7px 13px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(7,14,32,0.74);color:#E2E8F0;font-size:12px;font-weight:900;">&#9664;</button>
            <div style="display:flex;align-items:center;gap:4px;padding:4px 8px;border-radius:999px;background:rgba(6,12,28,0.68);">
              ${[0, 1, 2]
                .map(
                  (l) =>
                    `<span data-lane-dot="${l}" style="width:8px;height:8px;border-radius:999px;background:rgba(148,163,184,0.3);"></span>`
                )
                .join('')}
            </div>
            <button data-jump="1" class="mb-dock-btn" aria-label="Jump" style="padding:7px 14px;border-radius:999px;border:1px solid rgba(34,211,238,0.38);background:rgba(8,47,73,0.78);color:#67E8F9;font-size:11px;font-weight:900;">JUMP</button>
            <button data-steer="1" class="mb-dock-btn" aria-label="Steer Right" style="padding:7px 13px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(7,14,32,0.74);color:#E2E8F0;font-size:12px;font-weight:900;">&#9654;</button>
          </div>
        </div>
      </div>
    `;

    this.ringCircleEl = this.root.querySelector('[data-hud="ring"]');
    this.ringTextEl = this.root.querySelector('[data-hud="ring-text"]');
    this.qProgressEl = this.root.querySelector('[data-hud="qprog"]');
    this.bossPillEl = this.root.querySelector('[data-hud="boss"]');
    this.scoreEl = this.root.querySelector('[data-hud="score"]');
    this.coinsEl = this.root.querySelector('[data-hud="coins"]');
    this.comboEl = this.root.querySelector('[data-hud="combo"]');
    this.modeTimerEl = this.root.querySelector('[data-hud="mode-timer"]');
    this.questionCardEl = this.root.querySelector('[data-hud="qcard"]');
    this.questionTagEl = this.root.querySelector('[data-hud="qtag"]');
    this.questionTextEl = this.root.querySelector('[data-hud="qtext"]');
    this.questionBarEl = this.root.querySelector('[data-hud="qbar"]');
    this.sfxBtnEl = this.root.querySelector('[data-hud-sfx="1"]');
    this.musicBtnEl = this.root.querySelector('[data-hud-music="1"]');
    this.explainCardEl = this.root.querySelector('[data-hud="explain"]');
    this.feedbackBadgeEl = this.root.querySelector('[data-hud="feedback"]');
    this.rewardFloatEl = this.root.querySelector('[data-hud="reward"]');
    this.quickChoiceWrapEl = this.root.querySelector('[data-hud="choices"]');
    this.choiceBtns = Array.from(this.root.querySelectorAll('[data-choice]')) as HTMLButtonElement[];
    this.laneDots = Array.from(this.root.querySelectorAll('[data-lane-dot]')) as HTMLElement[];

    this.choiceBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => this.cb.onChooseAnswer(idx as 0 | 1 | 2));
    });
    this.root.querySelector('[data-steer="-1"]')?.addEventListener('click', () => this.cb.onShiftLane(-1));
    this.root.querySelector('[data-steer="1"]')?.addEventListener('click', () => this.cb.onShiftLane(1));
    this.root.querySelector('[data-jump="1"]')?.addEventListener('click', () => this.cb.onJump());
    this.root.querySelector('[data-hud-pause="1"]')?.addEventListener('click', () => this.cb.onPause());
    this.sfxBtnEl?.addEventListener('click', () => this.cb.onToggleSfxMute());
    this.musicBtnEl?.addEventListener('click', () => this.cb.onToggleMusic());

    this.updateHud(snap);
  }

  public updateHud(snap: HudSnapshot): void {
    if (!this.scoreEl) return;

    this.scoreEl.textContent = snap.score.toLocaleString();
    if (this.coinsEl) this.coinsEl.textContent = String(snap.coins);
    if (this.comboEl) {
      this.comboEl.textContent = snap.combo > 1 ? `x${snap.multiplier}` : 'x1';
    }
    if (this.qProgressEl) this.qProgressEl.textContent = `${snap.questionIndex}/${snap.questionTotal}`;

    if (this.bossPillEl) {
      if (snap.bossStep) {
        this.bossPillEl.style.display = 'inline-block';
        this.bossPillEl.textContent = `BOSS ${snap.bossStep.current}/${snap.bossStep.total}`;
      } else {
        this.bossPillEl.style.display = 'none';
      }
    }

    if (this.modeTimerEl && snap.modeTimerRemainingSec !== null) {
      this.modeTimerEl.textContent = `${Math.ceil(snap.modeTimerRemainingSec)}s`;
    }

    if (this.sfxBtnEl) {
      const muted = Boolean(snap.sfxMuted);
      this.sfxBtnEl.textContent = muted ? 'SFX OFF' : 'SFX ON';
      this.sfxBtnEl.style.color = muted ? '#94A3B8' : '#34D399';
      this.sfxBtnEl.style.borderColor = muted ? 'rgba(148,163,184,0.28)' : 'rgba(52,211,153,0.45)';
    }
    if (this.musicBtnEl) {
      const on = Boolean(snap.musicEnabled) && !snap.sfxMuted;
      this.musicBtnEl.textContent = on ? 'BGM ON' : 'BGM OFF';
      this.musicBtnEl.style.color = on ? '#38BDF8' : '#94A3B8';
      this.musicBtnEl.style.borderColor = on ? 'rgba(56,189,248,0.45)' : 'rgba(148,163,184,0.28)';
    }

    this.laneDots.forEach((dot, idx) => {
      const active = snap.activeLane === idx;
      dot.style.background = active ? '#22D3EE' : 'rgba(148,163,184,0.3)';
      dot.style.transform = active ? 'scale(1.25)' : 'scale(1)';
    });

    const circ = 2 * Math.PI * 16;
    let barFrac = 1;
    let barColor = '#22D3EE';

    if (this.ringCircleEl && this.ringTextEl) {
      if (snap.mode === 'practice' && snap.phase === 'challenge') {
        this.ringTextEl.textContent = '∞';
        this.ringCircleEl.style.strokeDashoffset = '0';
        this.ringCircleEl.style.stroke = '#34D399';
        barFrac = 1;
        barColor = '#34D399';
      } else if (snap.phase === 'challenge') {
        const limit = Math.max(1, snap.questionTimeLimitSec);
        const rem = Math.max(0, snap.questionTimeRemainingSec);
        barFrac = Math.min(1, rem / limit);
        barColor = rem <= 2.5 ? '#F43F5E' : rem <= 4.5 ? '#FBBF24' : '#22D3EE';
        this.ringCircleEl.style.strokeDashoffset = String(circ * (1 - barFrac));
        this.ringCircleEl.style.stroke = barColor;
        this.ringTextEl.textContent = `${Math.ceil(rem)}s`;
      } else if (snap.phase === 'running') {
        const rem = Math.max(0, snap.nextChallengeInSec);
        barFrac = Math.min(1, rem / NEXT_CHALLENGE_INTERVAL_SEC);
        barColor = '#818CF8';
        this.ringCircleEl.style.strokeDashoffset = String(circ * (1 - barFrac));
        this.ringCircleEl.style.stroke = '#818CF8';
        this.ringTextEl.textContent = `${Math.ceil(rem)}s`;
      } else {
        this.ringCircleEl.style.strokeDashoffset = '0';
        this.ringCircleEl.style.stroke = '#38BDF8';
        this.ringTextEl.textContent = 'GO';
      }
    }

    if (this.questionBarEl) {
      this.questionBarEl.style.width = `${Math.round(barFrac * 100)}%`;
      this.questionBarEl.style.background = barColor;
    }

    const showChoices = (snap.phase === 'challenge' || snap.phase === 'portal_travel') && Boolean(snap.question);
    const key = snap.question?.id ?? 'none';
    if (snap.phase !== this.lastPhase || key !== this.lastQuestionKey) {
      const questionChanged = key !== this.lastQuestionKey && Boolean(snap.question);
      this.lastPhase = snap.phase;
      this.lastQuestionKey = key;

      if (this.questionTagEl && this.questionTextEl && this.questionCardEl) {
        if (snap.question && (snap.phase === 'challenge' || snap.phase === 'portal_travel')) {
          this.questionTagEl.textContent = snap.question.challengeType;
          this.questionTagEl.style.color = snap.question.isBoss
            ? '#FB7185'
            : snap.question.isBonus
              ? '#FBBF24'
              : '#38BDF8';
          this.questionCardEl.style.borderColor = snap.question.isBoss
            ? 'rgba(244,63,94,0.6)'
            : snap.question.isBonus
              ? 'rgba(251,191,36,0.55)'
              : 'rgba(56,189,248,0.42)';
          this.questionTextEl.textContent = snap.question.prompt;
          if (questionChanged) {
            this.questionCardEl.classList.remove('mb-q-anim');
            void this.questionCardEl.offsetWidth;
            this.questionCardEl.classList.add('mb-q-anim');
          }
        } else {
          this.questionTagEl.textContent = 'NEXT GATE';
          this.questionTagEl.style.color = '#94A3B8';
          this.questionCardEl.style.borderColor = 'rgba(148,163,184,0.28)';
          this.questionTextEl.textContent = 'Next Equation Ahead...';
        }
      }

      if (this.quickChoiceWrapEl) {
        this.quickChoiceWrapEl.style.display = showChoices ? 'flex' : 'none';
      }
      if (snap.question) {
        this.choiceBtns.forEach((btn, idx) => {
          btn.innerHTML = `<span style="font-size:10px;color:#38BDF8;margin-right:6px;">${idx + 1}</span>${snap.question!.choices[idx]}`;
        });
      }
    }

    if (showChoices) {
      this.choiceBtns.forEach((btn, idx) => {
        const selected = snap.selectedPortal === idx;
        const highlighted = snap.hoveredPortal === idx || (snap.selectedPortal === null && snap.activeLane === idx);
        btn.style.borderColor = selected ? '#34D399' : highlighted ? '#22D3EE' : 'rgba(56,189,248,0.34)';
        btn.style.background = selected
          ? 'rgba(6,78,59,0.9)'
          : highlighted
            ? 'rgba(8,51,68,0.9)'
            : 'rgba(7,14,32,0.82)';
        btn.style.transform = highlighted || selected ? 'translateY(-2px)' : 'none';
      });
    }

    if (this.feedbackBadgeEl) {
      if (snap.feedbackBanner) {
        this.feedbackBadgeEl.style.display = 'block';
        this.feedbackBadgeEl.textContent = snap.feedbackBanner.text;
        this.feedbackBadgeEl.style.background =
          snap.feedbackBanner.kind === 'bad' || snap.feedbackBanner.kind === 'timeout'
            ? 'rgba(239,68,68,0.92)'
            : snap.feedbackBanner.kind === 'bonus'
              ? 'rgba(245,158,11,0.94)'
              : 'rgba(16,185,129,0.94)';
      } else {
        this.feedbackBadgeEl.style.display = 'none';
      }
    }

    if (this.explainCardEl) {
      if (snap.explanationText) {
        this.explainCardEl.style.display = 'block';
        this.explainCardEl.textContent = snap.explanationText;
      } else {
        this.explainCardEl.style.display = 'none';
      }
    }

    if (this.rewardFloatEl) {
      if (snap.rewardPopup) {
        if (snap.rewardPopup.id !== this.lastRewardId) {
          this.lastRewardId = snap.rewardPopup.id;
        }
        this.rewardFloatEl.style.display = 'block';
        this.rewardFloatEl.textContent = snap.rewardPopup.text;
      } else {
        this.rewardFloatEl.style.display = 'none';
      }
    }
  }

  public renderPause(progress: PlayerProgressState, settings: MathSettings): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';
    if (this.showSettingsModal) {
      this.renderSettingsOverlay(progress, settings, () => {
        this.showSettingsModal = false;
        this.renderPause(progress, settings);
      });
      return;
    }
    if (this.showInstructionsModal) {
      this.root.innerHTML = renderInstructionsModalHtml(MATHBOT_INSTRUCTIONS, {
        accentHex: '#22D3EE',
        secondaryHex: '#3B82F6',
        radiusPx: 20,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.showInstructionsModal = false;
        this.renderPause(progress, settings);
      });
      return;
    }
    if (this.confirmAction) {
      const isRestart = this.confirmAction === 'restart';
      this.root.innerHTML = renderConfirmModalHtml({
        title: isRestart ? 'Restart Game?' : 'Exit to World Map?',
        message: 'Your current progress in this round will be lost.',
        confirmLabel: isRestart ? 'Restart' : 'Exit Game',
        danger: !isRestart,
        accentHex: '#22D3EE',
      });
      this.root.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
        this.confirmAction = null;
        this.renderPause(progress, settings);
      });
      this.root.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
        const act = this.confirmAction;
        this.confirmAction = null;
        if (act === 'restart') this.cb.onRestart();
        else this.cb.onOpenHub();
      });
      return;
    }

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div class="pg-modal" style="max-width:380px;text-align:center;--pg-accent:#22D3EE;--pg-accent-dark:#0284C7;border-color:rgba(34,211,238,0.45);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.16em;color:#22D3EE;text-transform:uppercase;">MathBot Rush 3D</div>
          <h2 style="margin:0;font-size:24px;font-weight:900;color:#FFFFFF;">Game Paused</h2>
          <p style="margin:0 0 6px;font-size:12px;color:#94A3B8;">Countdown &amp; runner physics are paused.</p>
          <button type="button" data-act="resume" class="pg-btn pg-btn-primary">Resume Game</button>
          <button type="button" data-act="restart" class="pg-btn pg-btn-secondary">Restart Game</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" data-act="settings" class="pg-btn pg-btn-secondary" style="font-size:12px;">Settings</button>
            <button type="button" data-act="help" class="pg-btn pg-btn-secondary" style="font-size:12px;">How to Play</button>
          </div>
          <button type="button" data-act="hub" class="pg-btn pg-btn-danger" style="background:rgba(244,63,94,0.14);border-color:rgba(251,113,133,0.4);color:#FDA4AF;">Exit to Menu</button>
        </div>
      </div>
    `;
    this.root.querySelector('[data-act="resume"]')?.addEventListener('click', () => this.cb.onResume());
    this.root.querySelector('[data-act="restart"]')?.addEventListener('click', () => {
      this.confirmAction = 'restart';
      this.renderPause(progress, settings);
    });
    this.root.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderPause(progress, settings);
    });
    this.root.querySelector('[data-act="help"]')?.addEventListener('click', () => {
      this.showInstructionsModal = true;
      this.renderPause(progress, settings);
    });
    this.root.querySelector('[data-act="hub"]')?.addEventListener('click', () => {
      this.confirmAction = 'exit';
      this.renderPause(progress, settings);
    });
  }

  public renderResults(summary: RunSummary): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';
    const hasNext = summary.mode === 'adventure' && summary.won && summary.level.id < MATH_LEVELS.length;
    const accent = summary.won ? summary.world.accentHex : '#FB7185';
    const starsHtml = [1, 2, 3]
      .map(
        (n, idx) =>
          `<span class="pg-star-reveal" style="animation-delay:${idx * 120}ms;">${renderStarSvg(
            summary.starsEarned >= n,
            34
          )}</span>`
      )
      .join('');

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Level Results">
        <div class="pg-modal ${summary.won ? '' : 'pg-fail-enter'}" style="max-width:500px;text-align:center;--pg-accent:${accent};--pg-accent-dark:#0284C7;border-color:${accent}66;display:flex;flex-direction:column;gap:14px;">
          <div>
            <div class="${summary.won ? 'pg-trophy-float' : ''}" style="margin-bottom:4px;">
              ${summary.won ? renderTrophySvg(accent, 58) : renderFailShieldSvg(54)}
            </div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.16em;color:${summary.won ? '#34D399' : '#FDA4AF'};text-transform:uppercase;">
              ${summary.won ? `WORLD ${summary.world.id} &bull; STAGE CLEARED` : 'RUN COMPLETE'}
            </div>
            <h2 style="font-size:25px;font-weight:900;margin:3px 0 2px;color:#FFFFFF;">${summary.level.title}</h2>
            <p style="margin:0;font-size:12px;color:#94A3B8;">
              ${summary.reason ?? (summary.won ? 'High-speed run completed!' : 'Hit the target score to advance.')}
            </p>
            ${
              summary.nextLevelUnlocked
                ? `<div style="display:inline-block;margin-top:6px;padding:4px 12px;border-radius:999px;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.45);color:#6EE7B7;font-size:11px;font-weight:800;">Level ${summary.nextLevelUnlocked} Unlocked!</div>`
                : ''
            }
          </div>

          ${summary.won ? `<div style="display:flex;justify-content:center;gap:10px;">${starsHtml}</div>` : ''}

          <div class="pg-stat-grid">
            <div class="pg-stat-box">
              <div class="pg-stat-label">Final Score</div>
              <div data-res-score="1" class="pg-stat-val" style="color:${accent};">0</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Accuracy</div>
              <div class="pg-stat-val" style="color:#34D399;">${summary.accuracyPct}%</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Best Combo</div>
              <div class="pg-stat-val" style="color:#C084FC;">${summary.bestCombo}x</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Correct / Wrong</div>
              <div class="pg-stat-val" style="font-size:15px;">
                <span style="color:#34D399;">${summary.correctCount}&#10003;</span>
                <span style="color:#64748B;margin:0 3px;">/</span>
                <span style="color:#FB923C;">${summary.wrongCount + summary.unansweredCount}&#10005;</span>
              </div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Time Taken</div>
              <div class="pg-stat-val" style="color:#E2E8F0;">${summary.elapsedSec}s</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Rewards</div>
              <div class="pg-stat-val" style="font-size:13px;color:#FDE047;">+${summary.coinsCollected + summary.bonusCoins}C &bull; +${summary.xpEarned}XP</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding-top:2px;">
            ${
              hasNext
                ? `<button type="button" data-res="next" class="pg-btn pg-btn-primary" style="flex:1;min-width:150px;--pg-accent:#10B981;--pg-accent-dark:#059669;">Next Level &rarr;</button>`
                : ''
            }
            <button type="button" data-res="replay" class="pg-btn ${hasNext ? 'pg-btn-secondary' : 'pg-btn-primary'}" style="flex:1;min-width:120px;">Play Again</button>
            <button type="button" data-res="hub" class="pg-btn pg-btn-ghost" style="flex:1;min-width:120px;">World Map</button>
          </div>
        </div>
      </div>
    `;

    this.cancelScoreAnim = animateNumberCountUp(this.root.querySelector('[data-res-score]'), summary.score, 540);

    this.root.querySelector('[data-res="next"]')?.addEventListener('click', () => {
      this.cb.onStartLevel(summary.level.id + 1, 'adventure');
    });
    this.root.querySelector('[data-res="replay"]')?.addEventListener('click', () => this.cb.onRestart());
    this.root.querySelector('[data-res="hub"]')?.addEventListener('click', () => this.cb.onOpenHub());
  }

  public dispose(): void {
    this.clearHudRefs();
    this.styleEl.remove();
    this.root.remove();
  }
}
