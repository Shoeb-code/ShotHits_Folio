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
  onSelectSkin: (skinId: RobotSkinId) => { ok: boolean; reason?: string };
  onUpdateSettings: (patch: Partial<MathSettings>) => void;
  onResetSettings: () => MathSettings;
  onToggleSfxMute: () => void;
  onToggleMusic: () => void;
}

const MATHBOT_INSTRUCTIONS: GameInstructionSpec = {
  gameTitle: 'MathBot Rush 3D',
  subtitle: 'Futuristic Mental Math Runner',
  objective: 'Run continuously across futuristic skyways, solve each mental math equation before the countdown ends, and pass through the matching 3D energy portal.',
  controls: [
    { action: 'Select Portal 1 / 2 / 3', keys: ['1', '2', '3', 'Click'] },
    { action: 'Switch Lane', keys: ['A', 'D', '←', '→'] },
    { action: 'Confirm Current Lane', keys: ['Enter'] },
    { action: 'Jump Barrier', keys: ['Space', 'W'] },
    { action: 'Pause', keys: ['P', 'Esc'] },
  ],
  howToPlay: [
    'Keep your eyes on the static top-center equation card while running.',
    'Choose the matching answer portal using keys 1/2/3, clicking a 3D portal, or steering into its lane.',
    'Jump over orange energy barriers with Space and grab coins & crystals.',
  ],
  scoringRules: [
    'Correct portals award 140+ PTS multiplied by your streak multiplier (up to x5).',
    'Bonus crystal gates award 200 PTS; Boss Sanctum seals award 220 PTS & 35 XP.',
    'Stars (1–3) depend on target score and accuracy percentage.',
  ],
  specialMechanics: [
    'Progressive speed acceleration builds as your combo streak climbs.',
    'Answer windows scale by tier: Beginner 8–10s, Intermediate 6–8s, Advanced 4–6s, Expert 3–5s.',
    'Includes Adventure (30 levels), Quick Math 60s, Time Attack (+3s/correct), and Practice.',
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
  @media (max-width: 680px) {
    .mb-hud-pad { padding: 8px 10px !important; }
    .mb-left-card { display: none !important; }
    .mb-top-row { grid-template-columns: 1fr auto !important; }
    .mb-stat-pill { padding: 5px 8px !important; font-size: 11px !important; }
    .mb-q-card { padding: 8px 14px !important; min-width: 0 !important; width: 100% !important; }
    .mb-choice-btn { min-width: 92px !important; padding: 8px 12px !important; font-size: 15px !important; }
  }
`;

export class MathBotUI {
  private root: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private selectedWorldId = 1;
  private selectedPracticeTopic: MathTopic | 'all' = 'all';
  private showSkinsModal = false;
  private showSettingsModal = false;
  private showInstructionsModal = false;
  private confirmAction: 'restart' | 'exit' | null = null;
  private cancelScoreAnim: (() => void) | null = null;
  private skinStatusMsg = '';

  // Cached DOM references for lightweight 60fps HUD updates
  private ringCircleEl: SVGCircleElement | null = null;
  private ringTextEl: HTMLElement | null = null;
  private qProgressEl: HTMLElement | null = null;
  private accuracyEl: HTMLElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private coinsEl: HTMLElement | null = null;
  private xpEl: HTMLElement | null = null;
  private comboEl: HTMLElement | null = null;
  private speedEl: HTMLElement | null = null;
  private modeTimerEl: HTMLElement | null = null;
  private diffBadgeEl: HTMLElement | null = null;
  private bossPillEl: HTMLElement | null = null;
  private questionCardEl: HTMLElement | null = null;
  private questionTagEl: HTMLElement | null = null;
  private questionTextEl: HTMLElement | null = null;
  private questionBarEl: HTMLElement | null = null;
  private sfxBtnEl: HTMLButtonElement | null = null;
  private musicBtnEl: HTMLButtonElement | null = null;
  private hintTextEl: HTMLElement | null = null;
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
    this.accuracyEl = null;
    this.scoreEl = null;
    this.coinsEl = null;
    this.xpEl = null;
    this.comboEl = null;
    this.speedEl = null;
    this.modeTimerEl = null;
    this.diffBadgeEl = null;
    this.bossPillEl = null;
    this.questionCardEl = null;
    this.questionTagEl = null;
    this.questionTextEl = null;
    this.questionBarEl = null;
    this.sfxBtnEl = null;
    this.musicBtnEl = null;
    this.hintTextEl = null;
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
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';

    if (this.showSkinsModal) {
      this.renderSkinsOverlay(progress, settings);
      return;
    }
    if (this.showSettingsModal) {
      this.renderSettingsOverlay(progress, settings, () => {
        this.showSettingsModal = false;
        this.renderHub(progress, settings);
      });
      return;
    }

    const activeWorld = MATH_WORLDS.find((w) => w.id === this.selectedWorldId) ?? MATH_WORLDS[0];
    const worldLevels = getLevelsByWorld(activeWorld.id);

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 18% 12%, rgba(34,211,238,0.16), rgba(5,10,24,0.92) 62%);backdrop-filter:blur(10px);display:flex;flex-direction:column;padding:16px 20px;overflow-y:auto;gap:14px;">
        <!-- Header -->
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.2em;color:#38BDF8;text-transform:uppercase;">High-Speed 3D Mental Math Runner</div>
            <div style="font-size:24px;font-weight:900;letter-spacing:-0.02em;color:#FFFFFF;">MATHBOT RUSH 3D</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span style="padding:6px 12px;border-radius:999px;background:rgba(251,191,36,0.14);border:1px solid rgba(251,191,36,0.4);font-size:12px;font-weight:800;color:#FDE047;">COINS: ${progress.coins}</span>
            <span style="padding:6px 12px;border-radius:999px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.4);font-size:12px;font-weight:800;color:#7DD3FC;">XP: ${progress.xp}</span>
            <button data-action="skins" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(168,85,247,0.45);background:rgba(15,23,42,0.85);color:#E9D5FF;font-size:12px;font-weight:800;cursor:pointer;">Robot Skins</button>
            <button data-action="settings" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.85);color:#E2E8F0;font-size:12px;font-weight:800;cursor:pointer;">Timer &amp; Audio</button>
          </div>
        </div>

        <!-- Gameplay Modes -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
          <button data-mode="quick_math" style="text-align:left;padding:12px 14px;border-radius:14px;border:1px solid rgba(34,211,238,0.35);background:rgba(7,18,40,0.85);color:#FFF;cursor:pointer;">
            <div style="font-size:10px;font-weight:800;color:#22D3EE;letter-spacing:0.12em;">60 SEC SPRINT</div>
            <div style="font-size:15px;font-weight:900;margin-top:2px;">Quick Math</div>
            <div style="font-size:11px;color:#94A3B8;margin-top:3px;">Fast portal rush &bull; Best: ${progress.bestQuickMathScore}</div>
          </button>

          <button data-mode="time_attack" style="text-align:left;padding:12px 14px;border-radius:14px;border:1px solid rgba(249,115,22,0.42);background:rgba(30,14,14,0.84);color:#FFF;cursor:pointer;">
            <div style="font-size:10px;font-weight:800;color:#FB923C;letter-spacing:0.12em;">STREAK MULTIPLIER</div>
            <div style="font-size:15px;font-weight:900;margin-top:2px;">Time Attack</div>
            <div style="font-size:11px;color:#CBD5E1;margin-top:3px;">+3s per correct &bull; Best: ${progress.bestTimeAttackScore}</div>
          </button>

          <div style="padding:12px 14px;border-radius:14px;border:1px solid rgba(52,211,153,0.4);background:rgba(7,26,28,0.84);display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div>
                <div style="font-size:10px;font-weight:800;color:#34D399;letter-spacing:0.12em;">NO TIMER &bull; EXPLANATIONS</div>
                <div style="font-size:15px;font-weight:900;">Practice Mode</div>
              </div>
              <button data-mode="practice" style="padding:6px 12px;border-radius:9px;border:none;background:#10B981;color:#022C22;font-size:12px;font-weight:900;cursor:pointer;">Start</button>
            </div>
            <select data-topic-select="1" style="width:100%;padding:5px 8px;border-radius:8px;border:1px solid rgba(52,211,153,0.35);background:#07191B;color:#E2E8F0;font-size:12px;font-weight:700;">
              <option value="all" ${this.selectedPracticeTopic === 'all' ? 'selected' : ''}>All 11 Topics Mixed</option>
              ${ALL_MATH_TOPICS.map(
                (t) => `<option value="${t.id}" ${this.selectedPracticeTopic === t.id ? 'selected' : ''}>${t.symbol} ${t.label}</option>`
              ).join('')}
            </select>
          </div>
        </div>

        <!-- World Selector -->
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${MATH_WORLDS.map((w) => {
            const selected = w.id === activeWorld.id;
            return `<button data-world="${w.id}" style="padding:7px 12px;border-radius:10px;border:1px solid ${
              selected ? w.accentHex : 'rgba(148,163,184,0.22)'
            };background:${selected ? 'rgba(15,23,42,0.96)' : 'rgba(15,23,42,0.55)'};color:${
              selected ? '#FFFFFF' : '#94A3B8'
            };font-size:12px;font-weight:800;cursor:pointer;">W${w.id}: ${w.name}</button>`;
          }).join('')}
        </div>

        <!-- 30-Level World Matrix -->
        <div style="background:rgba(8,14,30,0.82);border:1px solid rgba(148,163,184,0.22);border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <div>
              <div style="font-size:14px;font-weight:900;color:${activeWorld.accentHex};">World ${activeWorld.id}: ${activeWorld.name} &middot; ${activeWorld.difficultyLabel}</div>
              <div style="font-size:12px;color:#94A3B8;">${activeWorld.subtitle}</div>
            </div>
            <button data-level-start="${Math.min(progress.unlockedLevelId, MATH_LEVELS.length)}" style="padding:8px 16px;border-radius:10px;border:none;background:${activeWorld.accentHex};color:#04101D;font-size:12px;font-weight:900;cursor:pointer;">Run Lv.${progress.unlockedLevelId}</button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            ${worldLevels
              .map((lvl) => {
                const unlocked = lvl.id <= progress.unlockedLevelId;
                const rec = progress.levels[lvl.id];
                const stars = rec?.stars ?? 0;
                const starStr = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
                const qSec = settings.answerTimerOverrideSec > 0 ? settings.answerTimerOverrideSec : lvl.questionTimeSec;
                return `
                  <div style="padding:11px 12px;border-radius:13px;border:1px solid ${
                    unlocked ? 'rgba(56,189,248,0.35)' : 'rgba(100,116,139,0.22)'
                  };background:${unlocked ? 'rgba(15,23,42,0.9)' : 'rgba(9,13,26,0.65)'};opacity:${
                    unlocked ? '1' : '0.62'
                  };display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:11px;font-weight:900;color:${activeWorld.accentHex};">LV ${lvl.id} &bull; ${qSec}s</span>
                        <span style="font-size:12px;color:#FBBF24;letter-spacing:1px;">${starStr}</span>
                      </div>
                      <div style="font-size:13px;font-weight:800;margin-top:3px;color:#F8FAFC;">${lvl.title}</div>
                      <div style="font-size:11px;color:#94A3B8;margin-top:2px;">${lvl.objectiveText}</div>
                      ${lvl.bossQuestions > 0 ? `<span style="display:inline-block;margin-top:4px;padding:2px 6px;border-radius:6px;background:rgba(244,63,94,0.22);color:#FDA4AF;font-size:10px;font-weight:800;">BOSS TRIAL &bull; ${lvl.bossQuestions} EQ</span>` : ''}
                    </div>
                    <button ${unlocked ? '' : 'disabled'} data-level-start="${lvl.id}" style="padding:7px 10px;border-radius:9px;border:none;background:${
                      unlocked ? activeWorld.accentHex : '#1E293B'
                    };color:${unlocked ? '#03121F' : '#64748B'};font-size:12px;font-weight:900;cursor:${
                      unlocked ? 'pointer' : 'not-allowed'
                    };">${unlocked ? (rec?.completed ? 'Replay' : 'Start Run') : 'Locked'}</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll('[data-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedWorldId = Number((btn as HTMLElement).dataset.world ?? 1);
        this.renderHub(progress, settings);
      });
    });

    this.root.querySelectorAll('[data-level-start]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = Number((btn as HTMLElement).dataset.levelStart ?? 1);
        this.cb.onStartLevel(lid, 'adventure');
      });
    });

    this.root.querySelector('[data-mode="quick_math"]')?.addEventListener('click', () => {
      this.cb.onStartLevel(Math.min(15, Math.max(1, progress.unlockedLevelId)), 'quick_math');
    });
    this.root.querySelector('[data-mode="time_attack"]')?.addEventListener('click', () => {
      this.cb.onStartLevel(Math.min(20, Math.max(1, progress.unlockedLevelId)), 'time_attack');
    });
    const topicSel = this.root.querySelector('[data-topic-select]') as HTMLSelectElement | null;
    topicSel?.addEventListener('change', () => {
      this.selectedPracticeTopic = (topicSel.value as MathTopic | 'all') || 'all';
    });
    this.root.querySelector('[data-mode="practice"]')?.addEventListener('click', () => {
      this.cb.onStartPractice(this.selectedPracticeTopic);
    });

    this.root.querySelector('[data-action="skins"]')?.addEventListener('click', () => {
      this.showSkinsModal = true;
      this.skinStatusMsg = '';
      this.renderHub(progress, settings);
    });
    this.root.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderHub(progress, settings);
    });
  }

  private renderSkinsOverlay(progress: PlayerProgressState, settings: MathSettings): void {
    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:rgba(5,9,20,0.92);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;">
        <div style="width:min(760px,100%);background:#0B1326;border:1px solid rgba(34,211,238,0.35);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:14px;max-height:90%;overflow-y:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:11px;font-weight:800;color:#22D3EE;letter-spacing:0.14em;">COMPANION ARMORY</div>
              <div style="font-size:20px;font-weight:900;">Select MathBot Skin</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="padding:6px 12px;border-radius:999px;background:rgba(251,191,36,0.16);color:#FDE047;font-size:12px;font-weight:800;">COINS: ${progress.coins}</span>
              <button data-close="1" style="padding:7px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:12px;font-weight:800;cursor:pointer;">Back</button>
            </div>
          </div>
          ${this.skinStatusMsg ? `<div style="padding:8px 12px;border-radius:10px;background:rgba(249,115,22,0.16);border:1px solid rgba(249,115,22,0.4);color:#FDBA74;font-size:12px;font-weight:700;">${this.skinStatusMsg}</div>` : ''}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;">
            ${ROBOT_SKINS.map((s) => {
              const unlocked = progress.unlockedSkins.includes(s.id);
              const selected = progress.selectedSkin === s.id;
              return `
                <div style="padding:14px;border-radius:14px;border:1px solid ${
                  selected ? s.visorHex : 'rgba(148,163,184,0.22)'
                };background:#0F172A;display:flex;flex-direction:column;gap:8px;">
                  <div style="height:44px;border-radius:10px;background:linear-gradient(135deg, rgb(${s.primaryRgb.map((v) => Math.round(v * 255)).join(',')}), rgb(${s.secondaryRgb.map((v) => Math.round(v * 255)).join(',')}));border:2px solid ${s.visorHex};"></div>
                  <div style="font-size:14px;font-weight:900;">${s.name}</div>
                  <div style="font-size:12px;color:#94A3B8;">${unlocked ? (selected ? 'Equipped' : 'Unlocked') : `${s.costCoins} Coins`}</div>
                  <button data-skin="${s.id}" style="padding:7px 10px;border-radius:9px;border:none;background:${
                    selected ? '#34D399' : unlocked ? s.visorHex : '#FBBF24'
                  };color:#04101D;font-size:12px;font-weight:900;cursor:pointer;">${selected ? 'Equipped' : unlocked ? 'Equip' : 'Unlock'}</button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', () => {
      this.showSkinsModal = false;
      this.renderHub(progress, settings);
    });
    this.root.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.skin as RobotSkinId;
        const res = this.cb.onSelectSkin(id);
        this.skinStatusMsg = res.ok ? '' : res.reason ?? 'Cannot unlock skin';
        this.renderSkinsOverlay(progress, settings);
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
    const circ = 2 * Math.PI * 20;

    this.root.innerHTML = `
      <div class="mb-hud-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 16px;">
        <!-- TOP HUD: Brand/Level (Left) · STATIC Question & Timer (Top-Center) · Stats/Audio/Pause (Right) -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;width:100%;">
          <div class="mb-top-row" style="display:grid;grid-template-columns:1fr auto 1fr;align-items:start;gap:10px;width:100%;">
            <!-- Top-Left: Game Title, World, Level, Speed -->
            <div class="mb-left-card" style="justify-self:start;padding:8px 13px;border-radius:14px;background:rgba(6,12,28,0.78);backdrop-filter:blur(12px);border:1px solid ${snap.worldAccent}44;max-width:255px;box-shadow:0 8px 24px rgba(0,0,0,0.28);">
              <div style="display:flex;align-items:center;gap:6px;">
                <span style="font-size:10px;font-weight:900;color:#38BDF8;letter-spacing:0.14em;">MATHBOT RUSH 3D</span>
                <span style="font-size:10px;font-weight:800;color:#94A3B8;">&bull; LV ${snap.levelId}</span>
              </div>
              <div style="font-size:13px;font-weight:800;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${snap.worldName} &middot; ${snap.levelTitle}</div>
              <div style="display:flex;align-items:center;gap:8px;margin-top:2px;font-size:10px;color:#94A3B8;font-weight:700;">
                <span>SPD <strong data-hud="speed" style="color:${snap.worldAccent};">${snap.speedMps} m/s</strong></span>
                <span>ACC <strong data-hud="acc" style="color:#34D399;">${snap.accuracyPct}%</strong></span>
              </div>
            </div>

            <!-- Top-Center: Telemetry & Circular Countdown -->
            <div style="justify-self:center;display:flex;align-items:center;gap:10px;padding:6px 14px;border-radius:16px;background:rgba(6,12,28,0.82);backdrop-filter:blur(12px);border:1px solid rgba(56,189,248,0.35);box-shadow:0 8px 28px rgba(0,0,0,0.35);">
              <div style="position:relative;width:48px;height:48px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                <svg width="48" height="48" viewBox="0 0 48 48" style="transform:rotate(-90deg);">
                  <circle cx="24" cy="24" r="20" stroke="rgba(148,163,184,0.22)" stroke-width="4" fill="none"/>
                  <circle data-hud="ring" cx="24" cy="24" r="20" stroke="#22D3EE" stroke-width="4" stroke-linecap="round" fill="none" stroke-dasharray="${circ}" stroke-dashoffset="0" style="transition:stroke-dashoffset 0.1s linear,stroke 0.2s;"/>
                </svg>
                <span data-hud="ring-text" style="position:absolute;font-size:13px;font-weight:900;color:#F8FAFC;">${snap.questionTimeLimitSec}s</span>
              </div>

              <div style="display:flex;flex-direction:column;gap:2px;">
                <div style="display:flex;align-items:center;gap:6px;">
                  <span data-hud="qprog" style="font-size:12px;font-weight:900;color:#FFFFFF;">Q${snap.questionIndex}/${snap.questionTotal}</span>
                  <span data-hud="diff" style="padding:2px 7px;border-radius:999px;background:rgba(168,85,247,0.22);border:1px solid rgba(192,132,252,0.4);font-size:10px;font-weight:800;color:#E9D5FF;">${snap.difficultyLabel}</span>
                  <span data-hud="boss" style="display:none;padding:2px 7px;border-radius:999px;background:rgba(244,63,94,0.24);border:1px solid rgba(251,113,133,0.5);font-size:10px;font-weight:900;color:#FDA4AF;"></span>
                </div>
                <div style="display:flex;align-items:center;gap:9px;font-size:11px;font-weight:700;color:#94A3B8;">
                  <span>SCORE <strong data-hud="score" style="color:#38BDF8;">0</strong></span>
                  <span data-hud="combo" style="color:#FBBF24;font-weight:900;">x1</span>
                </div>
              </div>

              <div data-hud="mode-timer" style="display:${snap.modeTimerRemainingSec !== null ? 'block' : 'none'};padding:4px 8px;border-radius:9px;background:rgba(249,115,22,0.22);border:1px solid rgba(251,146,60,0.45);font-size:12px;font-weight:900;color:#FDBA74;">
                ${snap.modeTimerRemainingSec ?? 60}s
              </div>
            </div>

            <!-- Top-Right: Coins · XP · Audio Mutes · Pause -->
            <div style="justify-self:end;display:flex;align-items:center;gap:6px;pointer-events:auto;flex-wrap:wrap;justify-content:flex-end;">
              <div class="mb-stat-pill" style="padding:6px 10px;border-radius:11px;background:rgba(6,12,28,0.8);backdrop-filter:blur(10px);border:1px solid rgba(251,191,36,0.38);font-size:12px;font-weight:900;color:#FDE047;">
                +<span data-hud="coins">0</span> C
              </div>
              <div class="mb-stat-pill" style="padding:6px 10px;border-radius:11px;background:rgba(6,12,28,0.8);backdrop-filter:blur(10px);border:1px solid rgba(56,189,248,0.38);font-size:12px;font-weight:900;color:#7DD3FC;">
                <span data-hud="xp">${snap.xp}</span> XP
              </div>
              <button data-hud-sfx="1" title="Toggle SFX" style="padding:7px 9px;border-radius:10px;border:1px solid rgba(148,163,184,0.32);background:rgba(6,12,28,0.86);color:#E2E8F0;font-size:11px;font-weight:800;cursor:pointer;">SFX</button>
              <button data-hud-music="1" title="Toggle Music" style="padding:7px 9px;border-radius:10px;border:1px solid rgba(148,163,184,0.32);background:rgba(6,12,28,0.86);color:#94A3B8;font-size:11px;font-weight:800;cursor:pointer;">BGM</button>
              <button data-hud-pause="1" style="padding:7px 11px;border-radius:10px;border:1px solid rgba(148,163,184,0.32);background:rgba(6,12,28,0.86);color:#FFF;font-size:11px;font-weight:800;cursor:pointer;">Pause</button>
            </div>
          </div>

          <!-- STATIC VIEWPORT-LOCKED MATHEMATICAL QUESTION PANEL (Never attached to 3D world or camera) -->
          <div data-hud="qcard" class="mb-q-card" style="min-width:min(420px,92vw);max-width:620px;padding:10px 24px 12px;border-radius:18px;background:linear-gradient(135deg, rgba(8,16,38,0.9), rgba(13,26,56,0.86));backdrop-filter:blur(16px);border:1.5px solid rgba(34,211,238,0.48);box-shadow:0 12px 34px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08);text-align:center;position:relative;overflow:hidden;">
            <div data-hud="qtag" style="font-size:10px;font-weight:900;letter-spacing:0.18em;color:#38BDF8;text-transform:uppercase;">APPROACHING NEXT GATE</div>
            <div data-hud="qtext" style="font-size:clamp(22px, 3.2vw, 34px);font-weight:900;letter-spacing:0.01em;color:#FFFFFF;line-height:1.18;margin-top:2px;text-shadow:0 2px 12px rgba(34,211,238,0.28);">Get Ready...</div>
            <div style="position:absolute;left:0;right:0;bottom:0;height:4px;background:rgba(148,163,184,0.18);">
              <div data-hud="qbar" style="height:100%;width:100%;background:linear-gradient(90deg,#22D3EE,#38BDF8);transition:width 0.08s linear;"></div>
            </div>
          </div>
        </div>

        <!-- Middle Floating Feedback / Explanations / Reward Popups (Never blocks 3D robot or portals) -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:7px;pointer-events:none;">
          <div data-hud="reward" class="mb-pop-anim" style="display:none;padding:6px 14px;border-radius:999px;background:rgba(16,185,129,0.24);border:1px solid rgba(52,211,153,0.55);color:#6EE7B7;font-size:13px;font-weight:900;box-shadow:0 6px 20px rgba(16,185,129,0.25);"></div>
          <div data-hud="feedback" class="mb-pop-anim" style="display:none;padding:7px 16px;border-radius:999px;font-size:13px;font-weight:900;letter-spacing:0.04em;box-shadow:0 8px 22px rgba(0,0,0,0.35);"></div>
          <div data-hud="explain" class="mb-pop-anim" style="display:none;max-width:540px;padding:9px 16px;border-radius:14px;background:rgba(6,22,28,0.92);border:1px solid rgba(34,211,238,0.5);color:#CCFBF1;font-size:12px;font-weight:700;text-align:center;"></div>
        </div>

        <!-- Bottom Interface: Portal Quick-Select · Lane Indicator · Mobile & Keyboard Controls -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:7px;pointer-events:auto;">
          <div data-hud="choices" style="display:none;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;">
            ${[0, 1, 2]
              .map(
                (i) =>
                  `<button data-choice="${i}" class="mb-choice-btn" style="min-width:124px;padding:10px 18px;border-radius:14px;border:1.5px solid rgba(56,189,248,0.45);background:rgba(7,14,32,0.88);backdrop-filter:blur(10px);color:#FFFFFF;font-size:17px;font-weight:900;cursor:pointer;box-shadow:0 8px 22px rgba(0,0,0,0.38);transition:transform 0.12s,border-color 0.12s,background 0.12s;">—</button>`
              )
              .join('')}
          </div>

          <!-- Lane Indicator + Touch Controls -->
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;">
            <button data-steer="-1" style="padding:7px 14px;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(7,14,32,0.82);color:#E2E8F0;font-size:12px;font-weight:800;cursor:pointer;">◀ A</button>
            <div style="display:flex;align-items:center;gap:5px;padding:4px 8px;border-radius:999px;background:rgba(6,12,28,0.75);border:1px solid rgba(148,163,184,0.2);">
              ${[0, 1, 2]
                .map(
                  (l) =>
                    `<span data-lane-dot="${l}" style="padding:3px 8px;border-radius:999px;font-size:10px;font-weight:900;color:#64748B;background:transparent;">L${l + 1}</span>`
                )
                .join('')}
            </div>
            <button data-jump="1" style="padding:7px 15px;border-radius:999px;border:1px solid rgba(34,211,238,0.45);background:rgba(8,47,73,0.85);color:#67E8F9;font-size:11px;font-weight:900;cursor:pointer;">JUMP (Space)</button>
            <button data-steer="1" style="padding:7px 14px;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(7,14,32,0.82);color:#E2E8F0;font-size:12px;font-weight:800;cursor:pointer;">D ▶</button>
          </div>

          <div data-hud="hint" style="font-size:11px;font-weight:700;color:#94A3B8;background:rgba(5,10,22,0.72);padding:4px 12px;border-radius:999px;text-align:center;">
            Keys [1][2][3] or click portals to answer &bull; A/D or ←/→ steer &bull; Space jump
          </div>
        </div>
      </div>
    `;

    this.ringCircleEl = this.root.querySelector('[data-hud="ring"]');
    this.ringTextEl = this.root.querySelector('[data-hud="ring-text"]');
    this.qProgressEl = this.root.querySelector('[data-hud="qprog"]');
    this.diffBadgeEl = this.root.querySelector('[data-hud="diff"]');
    this.bossPillEl = this.root.querySelector('[data-hud="boss"]');
    this.accuracyEl = this.root.querySelector('[data-hud="acc"]');
    this.scoreEl = this.root.querySelector('[data-hud="score"]');
    this.coinsEl = this.root.querySelector('[data-hud="coins"]');
    this.xpEl = this.root.querySelector('[data-hud="xp"]');
    this.comboEl = this.root.querySelector('[data-hud="combo"]');
    this.speedEl = this.root.querySelector('[data-hud="speed"]');
    this.modeTimerEl = this.root.querySelector('[data-hud="mode-timer"]');
    this.questionCardEl = this.root.querySelector('[data-hud="qcard"]');
    this.questionTagEl = this.root.querySelector('[data-hud="qtag"]');
    this.questionTextEl = this.root.querySelector('[data-hud="qtext"]');
    this.questionBarEl = this.root.querySelector('[data-hud="qbar"]');
    this.sfxBtnEl = this.root.querySelector('[data-hud-sfx="1"]');
    this.musicBtnEl = this.root.querySelector('[data-hud-music="1"]');
    this.hintTextEl = this.root.querySelector('[data-hud="hint"]');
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
    if (this.xpEl) this.xpEl.textContent = String(snap.xp);
    if (this.accuracyEl) this.accuracyEl.textContent = `${snap.accuracyPct}%`;
    if (this.speedEl) this.speedEl.textContent = `${snap.speedMps.toFixed(1)} m/s`;
    if (this.comboEl) {
      this.comboEl.textContent = snap.combo > 1 ? `COMBO x${snap.multiplier} (${snap.combo})` : 'x1';
    }
    if (this.qProgressEl) this.qProgressEl.textContent = `Q${snap.questionIndex}/${snap.questionTotal}`;
    if (this.diffBadgeEl) this.diffBadgeEl.textContent = snap.question?.difficultyLabel ?? snap.difficultyLabel;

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

    // Lane indicator highlight
    this.laneDots.forEach((dot, idx) => {
      const active = snap.activeLane === idx;
      dot.style.background = active ? 'rgba(34,211,238,0.26)' : 'transparent';
      dot.style.color = active ? '#67E8F9' : '#64748B';
    });

    // Update Circular Countdown Ring & Static Question Timer Bar
    const circ = 2 * Math.PI * 20;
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

    // Update static top-center mathematical question card & portal choices only on question/phase changes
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
            ? 'rgba(244,63,94,0.65)'
            : snap.question.isBonus
              ? 'rgba(251,191,36,0.65)'
              : 'rgba(34,211,238,0.5)';
          this.questionTextEl.textContent = snap.question.prompt;
          if (questionChanged) {
            this.questionCardEl.classList.remove('mb-q-anim');
            void this.questionCardEl.offsetWidth;
            this.questionCardEl.classList.add('mb-q-anim');
          }
        } else {
          this.questionTagEl.textContent = 'HIGH-SPEED RUN';
          this.questionTagEl.style.color = '#A5B4FC';
          this.questionCardEl.style.borderColor = 'rgba(129,140,248,0.4)';
          this.questionTextEl.textContent = 'Next Equation Ahead...';
        }
      }

      if (this.quickChoiceWrapEl) {
        this.quickChoiceWrapEl.style.display = showChoices ? 'flex' : 'none';
      }
      if (this.hintTextEl) {
        this.hintTextEl.textContent =
          snap.phase === 'challenge'
            ? 'Press [1] [2] [3], click a 3D Portal, or steer A/D + Enter'
            : snap.phase === 'portal_travel'
              ? 'Portal Locked! Dashing through gateway...'
              : 'A / D or ← / → to switch lanes · Space to jump over barriers';
      }
      if (snap.question) {
        this.choiceBtns.forEach((btn, idx) => {
          btn.innerHTML = `<span style="font-size:11px;color:#38BDF8;margin-right:6px;">[${idx + 1}]</span>${snap.question!.choices[idx]}`;
        });
      }
    }

    if (showChoices) {
      this.choiceBtns.forEach((btn, idx) => {
        const selected = snap.selectedPortal === idx;
        const highlighted = snap.hoveredPortal === idx || (snap.selectedPortal === null && snap.activeLane === idx);
        btn.style.borderColor = selected ? '#34D399' : highlighted ? '#22D3EE' : 'rgba(56,189,248,0.38)';
        btn.style.background = selected
          ? 'rgba(6,78,59,0.92)'
          : highlighted
            ? 'rgba(8,51,68,0.92)'
            : 'rgba(7,14,32,0.86)';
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
          <p style="margin:0 0 6px;font-size:12px;color:#94A3B8;">Calculation countdown &amp; runner physics are paused.</p>
          <button type="button" data-act="resume" class="pg-btn pg-btn-primary">Resume Game</button>
          <button type="button" data-act="restart" class="pg-btn pg-btn-secondary">Restart Game</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" data-act="settings" class="pg-btn pg-btn-secondary" style="font-size:12px;">Sound Settings</button>
            <button type="button" data-act="help" class="pg-btn pg-btn-secondary" style="font-size:12px;">Instructions</button>
          </div>
          <button type="button" data-act="hub" class="pg-btn pg-btn-danger" style="background:rgba(244,63,94,0.14);border-color:rgba(251,113,133,0.4);color:#FDA4AF;">Exit to World Map</button>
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
          <!-- Top Section: Trophy/Badge · Status · Level Name · Achievement -->
          <div>
            <div class="${summary.won ? 'pg-trophy-float' : ''}" style="margin-bottom:4px;">
              ${summary.won ? renderTrophySvg(accent, 58) : renderFailShieldSvg(54)}
            </div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.16em;color:${summary.won ? '#34D399' : '#FDA4AF'};text-transform:uppercase;">
              ${summary.won ? `WORLD ${summary.world.id} &bull; SANCTUARY CLEARED` : 'RUN COMPLETE'}
            </div>
            <h2 style="font-size:25px;font-weight:900;margin:3px 0 2px;color:#FFFFFF;">${summary.level.title}</h2>
            <p style="margin:0;font-size:12px;color:#94A3B8;">
              ${
                summary.reason ??
                (summary.won
                  ? 'High-speed mental math run completed!'
                  : 'Keep practicing to hit the target score!')
              }
            </p>
            ${
              summary.nextLevelUnlocked
                ? `<div style="display:inline-block;margin-top:6px;padding:4px 12px;border-radius:999px;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.45);color:#6EE7B7;font-size:11px;font-weight:800;">Level ${summary.nextLevelUnlocked} Unlocked!</div>`
                : ''
            }
          </div>

          <!-- Middle Section: Animated 3-Star Rating & Metrics -->
          ${
            summary.won
              ? `<div style="display:flex;justify-content:center;gap:10px;">${starsHtml}</div>`
              : ''
          }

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
                <span style="color:#34D399;">${summary.correctCount}✓</span>
                <span style="color:#64748B;margin:0 3px;">/</span>
                <span style="color:#FB923C;">${summary.wrongCount + summary.unansweredCount}✕</span>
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

          <!-- Bottom Section: Primary & Secondary Actions -->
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

    this.cancelScoreAnim = animateNumberCountUp(
      this.root.querySelector('[data-res-score]'),
      summary.score,
      540
    );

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
