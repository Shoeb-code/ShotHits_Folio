import { ALL_MATH_TOPICS } from '../math/MathGenerator.js';
import { MATH_LEVELS, MATH_WORLDS, ROBOT_SKINS, getLevelsByWorld } from '../config/levels.js';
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
}

export class MathBotUI {
  private root: HTMLDivElement;
  private selectedWorldId = 1;
  private selectedPracticeTopic: MathTopic | 'all' = 'all';
  private showSkinsModal = false;
  private showSettingsModal = false;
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
  private modeTimerEl: HTMLElement | null = null;
  private diffBadgeEl: HTMLElement | null = null;
  private bossPillEl: HTMLElement | null = null;
  private hintTextEl: HTMLElement | null = null;
  private explainCardEl: HTMLElement | null = null;
  private feedbackBadgeEl: HTMLElement | null = null;
  private rewardFloatEl: HTMLElement | null = null;
  private quickChoiceWrapEl: HTMLElement | null = null;
  private exploreCtrlWrapEl: HTMLElement | null = null;
  private choiceBtns: HTMLButtonElement[] = [];

  private lastQuestionKey = '';
  private lastPhase = '';
  private lastRewardId = -1;

  constructor(private container: HTMLElement, private cb: MathBotUICallbacks) {
    this.root = document.createElement('div');
    this.root.style.position = 'absolute';
    this.root.style.inset = '0';
    this.root.style.zIndex = '20';
    this.root.style.pointerEvents = 'none';
    this.root.style.fontFamily = 'Inter, system-ui, -apple-system, sans-serif';
    this.root.style.color = '#F8FAFC';
    this.root.style.userSelect = 'none';
    container.appendChild(this.root);
  }

  private clearHudRefs(): void {
    this.ringCircleEl = null;
    this.ringTextEl = null;
    this.qProgressEl = null;
    this.accuracyEl = null;
    this.scoreEl = null;
    this.coinsEl = null;
    this.xpEl = null;
    this.comboEl = null;
    this.modeTimerEl = null;
    this.diffBadgeEl = null;
    this.bossPillEl = null;
    this.hintTextEl = null;
    this.explainCardEl = null;
    this.feedbackBadgeEl = null;
    this.rewardFloatEl = null;
    this.quickChoiceWrapEl = null;
    this.exploreCtrlWrapEl = null;
    this.choiceBtns = [];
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
            <div style="font-size:11px;font-weight:800;letter-spacing:0.2em;color:#38BDF8;text-transform:uppercase;">3D Science &amp; Mental Math Adventure</div>
            <div style="font-size:24px;font-weight:900;letter-spacing:-0.02em;color:#FFFFFF;">MATHBOT RUSH 3D</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span style="padding:6px 12px;border-radius:999px;background:rgba(251,191,36,0.14);border:1px solid rgba(251,191,36,0.4);font-size:12px;font-weight:800;color:#FDE047;">COINS: ${progress.coins}</span>
            <span style="padding:6px 12px;border-radius:999px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.4);font-size:12px;font-weight:800;color:#7DD3FC;">XP: ${progress.xp}</span>
            <button data-action="skins" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(168,85,247,0.45);background:rgba(15,23,42,0.85);color:#E9D5FF;font-size:12px;font-weight:800;cursor:pointer;">Robot Skins</button>
            <button data-action="settings" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.85);color:#E2E8F0;font-size:12px;font-weight:800;cursor:pointer;">Timer &amp; Settings</button>
          </div>
        </div>

        <!-- Gameplay Modes -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
          <button data-mode="quick_math" style="text-align:left;padding:12px 14px;border-radius:14px;border:1px solid rgba(34,211,238,0.35);background:rgba(7,18,40,0.85);color:#FFF;cursor:pointer;">
            <div style="font-size:10px;font-weight:800;color:#22D3EE;letter-spacing:0.12em;">60 SEC CHALLENGE</div>
            <div style="font-size:15px;font-weight:900;margin-top:2px;">Quick Math</div>
            <div style="font-size:11px;color:#94A3B8;margin-top:3px;">10s+ per equation &bull; Best: ${progress.bestQuickMathScore}</div>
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
            <button data-level-start="${Math.min(progress.unlockedLevelId, MATH_LEVELS.length)}" style="padding:8px 16px;border-radius:10px;border:none;background:${activeWorld.accentHex};color:#04101D;font-size:12px;font-weight:900;cursor:pointer;">Explore Lv.${progress.unlockedLevelId}</button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            ${worldLevels
              .map((lvl) => {
                const unlocked = lvl.id <= progress.unlockedLevelId;
                const rec = progress.levels[lvl.id];
                const stars = rec?.stars ?? 0;
                const starStr = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
                return `
                  <div style="padding:11px 12px;border-radius:13px;border:1px solid ${
                    unlocked ? 'rgba(56,189,248,0.35)' : 'rgba(100,116,139,0.22)'
                  };background:${unlocked ? 'rgba(15,23,42,0.9)' : 'rgba(9,13,26,0.65)'};opacity:${
                    unlocked ? '1' : '0.62'
                  };display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:11px;font-weight:900;color:${activeWorld.accentHex};">LV ${lvl.id} &bull; ${Math.max(10, settings.answerTimerOverrideSec || lvl.questionTimeSec)}s</span>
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
                    };">${unlocked ? (rec?.completed ? 'Replay' : 'Enter Arena') : 'Locked'}</button>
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
    const timerOpts: Array<{ v: 0 | 10 | 12 | 15 | 20 | 25; label: string }> = [
      { v: 0, label: 'Auto by World (12s–25s)' },
      { v: 10, label: '10 Seconds' },
      { v: 12, label: '12 Seconds' },
      { v: 15, label: '15 Seconds' },
      { v: 20, label: '20 Seconds' },
      { v: 25, label: '25 Seconds' },
    ];
    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:rgba(5,9,20,0.9);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;">
        <div style="width:min(460px,100%);background:#0B1326;border:1px solid rgba(56,189,248,0.35);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="font-size:18px;font-weight:900;">Calculation Timer &amp; Audio</div>
            <button data-close="1" style="padding:6px 12px;border-radius:9px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:12px;font-weight:800;cursor:pointer;">Done</button>
          </div>
          <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700;">
            <span>Calculation Window Per Question (Min 10s Guaranteed)</span>
            <select data-timer-opt="1" style="padding:8px 10px;border-radius:10px;border:1px solid rgba(56,189,248,0.35);background:#0F172A;color:#F8FAFC;font-size:13px;font-weight:700;">
              ${timerOpts.map((o) => `<option value="${o.v}" ${settings.answerTimerOverrideSec === o.v ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Sound Effects</span>
            <input type="checkbox" data-set="sfxEnabled" ${settings.sfxEnabled ? 'checked' : ''} />
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Ambient Science Synth Music</span>
            <input type="checkbox" data-set="musicEnabled" ${settings.musicEnabled ? 'checked' : ''} />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;">
            <span>SFX Volume (${Math.round(settings.sfxVolume * 100)}%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-range="sfxVolume" />
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Show Solution Explanations</span>
            <input type="checkbox" data-set="showHintsInPractice" ${settings.showHintsInPractice ? 'checked' : ''} />
          </label>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', onClose);
    this.root.querySelector('[data-timer-opt]')?.addEventListener('change', (e) => {
      const val = Number((e.target as HTMLSelectElement).value) as MathSettings['answerTimerOverrideSec'];
      this.cb.onUpdateSettings({ answerTimerOverrideSec: val });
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
        this.cb.onUpdateSettings({ [key]: Number((el as HTMLInputElement).value) });
      });
    });
  }

  public mountHud(snap: HudSnapshot): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'none';
    const circ = 2 * Math.PI * 22;

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 16px;">
        <!-- TOP ROW: World/Objective (Left) · Circular Timer & Progress (Center) · Coins/XP/Pause (Right) -->
        <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:start;gap:10px;">
          <!-- Top-Left -->
          <div style="justify-self:start;padding:8px 13px;border-radius:14px;background:rgba(6,12,28,0.78);backdrop-filter:blur(10px);border:1px solid ${snap.worldAccent}44;max-width:260px;">
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="font-size:10px;font-weight:900;color:${snap.worldAccent};letter-spacing:0.14em;text-transform:uppercase;">${snap.worldName}</span>
              <span style="font-size:10px;font-weight:800;color:#94A3B8;">&bull; LV ${snap.levelId}</span>
            </div>
            <div style="font-size:13px;font-weight:800;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${snap.levelTitle}</div>
            <div style="font-size:10px;color:#94A3B8;margin-top:1px;">${snap.objectiveText}</div>
          </div>

          <!-- Top-Center: Question Progress · Circular Timer · Accuracy -->
          <div style="justify-self:center;display:flex;align-items:center;gap:12px;padding:7px 16px;border-radius:18px;background:rgba(6,12,28,0.82);backdrop-filter:blur(12px);border:1px solid rgba(56,189,248,0.35);box-shadow:0 8px 28px rgba(0,0,0,0.35);">
            <div style="position:relative;width:54px;height:54px;display:flex;align-items:center;justify-content:center;">
              <svg width="54" height="54" viewBox="0 0 54 54" style="transform:rotate(-90deg);">
                <circle cx="27" cy="27" r="22" stroke="rgba(148,163,184,0.22)" stroke-width="4.5" fill="none"/>
                <circle data-hud="ring" cx="27" cy="27" r="22" stroke="#22D3EE" stroke-width="4.5" stroke-linecap="round" fill="none" stroke-dasharray="${circ}" stroke-dashoffset="0" style="transition:stroke-dashoffset 0.12s linear,stroke 0.2s;"/>
              </svg>
              <span data-hud="ring-text" style="position:absolute;font-size:14px;font-weight:900;color:#F8FAFC;">${snap.questionTimeLimitSec}s</span>
            </div>

            <div style="display:flex;flex-direction:column;gap:2px;">
              <div style="display:flex;align-items:center;gap:6px;">
                <span data-hud="qprog" style="font-size:13px;font-weight:900;color:#FFFFFF;">${snap.questionIndex}/${snap.questionTotal}</span>
                <span data-hud="diff" style="padding:2px 7px;border-radius:999px;background:rgba(168,85,247,0.22);border:1px solid rgba(192,132,252,0.4);font-size:10px;font-weight:800;color:#E9D5FF;">${snap.difficultyLabel}</span>
                <span data-hud="boss" style="display:none;padding:2px 7px;border-radius:999px;background:rgba(244,63,94,0.24);border:1px solid rgba(251,113,133,0.5);font-size:10px;font-weight:900;color:#FDA4AF;"></span>
              </div>
              <div style="display:flex;align-items:center;gap:10px;font-size:11px;font-weight:700;color:#94A3B8;">
                <span>ACC <strong data-hud="acc" style="color:#34D399;">100%</strong></span>
                <span>SCORE <strong data-hud="score" style="color:#38BDF8;">0</strong></span>
                <span data-hud="combo" style="color:#FBBF24;">x1</span>
              </div>
            </div>

            <div data-hud="mode-timer" style="display:${snap.modeTimerRemainingSec !== null ? 'block' : 'none'};padding:5px 9px;border-radius:10px;background:rgba(249,115,22,0.22);border:1px solid rgba(251,146,60,0.45);font-size:12px;font-weight:900;color:#FDBA74;">
              ${snap.modeTimerRemainingSec ?? 60}s
            </div>
          </div>

          <!-- Top-Right: Coins · XP · Pause -->
          <div style="justify-self:end;display:flex;align-items:center;gap:7px;pointer-events:auto;">
            <div style="padding:7px 11px;border-radius:12px;background:rgba(6,12,28,0.78);border:1px solid rgba(251,191,36,0.38);font-size:12px;font-weight:900;color:#FDE047;">
              +<span data-hud="coins">0</span> C
            </div>
            <div style="padding:7px 11px;border-radius:12px;background:rgba(6,12,28,0.78);border:1px solid rgba(56,189,248,0.38);font-size:12px;font-weight:900;color:#7DD3FC;">
              <span data-hud="xp">${snap.xp}</span> XP
            </div>
            <button data-hud-pause="1" style="padding:8px 12px;border-radius:11px;border:1px solid rgba(148,163,184,0.32);background:rgba(6,12,28,0.86);color:#FFF;font-size:12px;font-weight:800;cursor:pointer;">Pause</button>
          </div>
        </div>

        <!-- Floating Feedback / Explanations / Reward Popups (Never blocks 3D robot or portals) -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;">
          <div data-hud="reward" style="display:none;padding:6px 14px;border-radius:999px;background:rgba(16,185,129,0.22);border:1px solid rgba(52,211,153,0.55);color:#6EE7B7;font-size:13px;font-weight:900;box-shadow:0 6px 20px rgba(16,185,129,0.25);"></div>
          <div data-hud="feedback" style="display:none;padding:7px 16px;border-radius:999px;font-size:13px;font-weight:900;letter-spacing:0.04em;"></div>
          <div data-hud="explain" style="display:none;max-width:540px;padding:10px 16px;border-radius:14px;background:rgba(6,22,28,0.92);border:1px solid rgba(34,211,238,0.5);color:#CCFBF1;font-size:12px;font-weight:700;text-align:center;"></div>
        </div>

        <!-- Bottom Slim Contextual Instruction + Accessibility Portals -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:auto;">
          <div data-hud="choices" style="display:none;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;">
            ${[0, 1, 2]
              .map(
                (i) =>
                  `<button data-choice="${i}" style="min-width:118px;padding:9px 16px;border-radius:999px;border:1.5px solid rgba(56,189,248,0.45);background:rgba(7,14,32,0.84);backdrop-filter:blur(8px);color:#FFFFFF;font-size:16px;font-weight:900;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,0.35);">—</button>`
              )
              .join('')}
          </div>

          <div data-hud="explore-ctrls" style="display:flex;align-items:center;gap:8px;">
            <button data-steer="-1" style="padding:6px 13px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(7,14,32,0.78);color:#CBD5E1;font-size:11px;font-weight:800;cursor:pointer;">◀ A</button>
            <button data-jump="1" style="padding:6px 15px;border-radius:999px;border:1px solid rgba(34,211,238,0.4);background:rgba(8,47,73,0.82);color:#67E8F9;font-size:11px;font-weight:900;cursor:pointer;">JUMP (Space)</button>
            <button data-steer="1" style="padding:6px 13px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(7,14,32,0.78);color:#CBD5E1;font-size:11px;font-weight:800;cursor:pointer;">D ▶</button>
          </div>

          <div data-hud="hint" style="font-size:11px;font-weight:700;color:#94A3B8;background:rgba(5,10,22,0.68);padding:4px 12px;border-radius:999px;">
            Exploring mathematical sanctuary...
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
    this.modeTimerEl = this.root.querySelector('[data-hud="mode-timer"]');
    this.hintTextEl = this.root.querySelector('[data-hud="hint"]');
    this.explainCardEl = this.root.querySelector('[data-hud="explain"]');
    this.feedbackBadgeEl = this.root.querySelector('[data-hud="feedback"]');
    this.rewardFloatEl = this.root.querySelector('[data-hud="reward"]');
    this.quickChoiceWrapEl = this.root.querySelector('[data-hud="choices"]');
    this.exploreCtrlWrapEl = this.root.querySelector('[data-hud="explore-ctrls"]');
    this.choiceBtns = Array.from(this.root.querySelectorAll('[data-choice]')) as HTMLButtonElement[];

    this.choiceBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => this.cb.onChooseAnswer(idx as 0 | 1 | 2));
    });
    this.root.querySelector('[data-steer="-1"]')?.addEventListener('click', () => this.cb.onShiftLane(-1));
    this.root.querySelector('[data-steer="1"]')?.addEventListener('click', () => this.cb.onShiftLane(1));
    this.root.querySelector('[data-jump="1"]')?.addEventListener('click', () => this.cb.onJump());
    this.root.querySelector('[data-hud-pause="1"]')?.addEventListener('click', () => this.cb.onPause());

    this.updateHud(snap);
  }

  public updateHud(snap: HudSnapshot): void {
    if (!this.scoreEl) return;

    this.scoreEl.textContent = snap.score.toLocaleString();
    if (this.coinsEl) this.coinsEl.textContent = String(snap.coins);
    if (this.xpEl) this.xpEl.textContent = String(snap.xp);
    if (this.accuracyEl) this.accuracyEl.textContent = `${snap.accuracyPct}%`;
    if (this.comboEl) {
      this.comboEl.textContent = snap.combo > 1 ? `x${snap.multiplier} (${snap.combo})` : 'x1';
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

    // Update Circular Countdown Ring
    const circ = 2 * Math.PI * 22;
    if (this.ringCircleEl && this.ringTextEl) {
      if (snap.mode === 'practice' && snap.phase === 'challenge') {
        this.ringTextEl.textContent = '∞';
        this.ringCircleEl.style.strokeDashoffset = '0';
        this.ringCircleEl.style.stroke = '#34D399';
      } else if (snap.phase === 'challenge') {
        const limit = Math.max(10, snap.questionTimeLimitSec);
        const rem = Math.max(0, snap.questionTimeRemainingSec);
        const frac = Math.min(1, rem / limit);
        this.ringCircleEl.style.strokeDashoffset = String(circ * (1 - frac));
        this.ringCircleEl.style.stroke = rem <= 4 ? '#F97316' : rem <= 7 ? '#FBBF24' : '#22D3EE';
        this.ringTextEl.textContent = `${Math.ceil(rem)}s`;
      } else if (snap.phase === 'running') {
        const rem = Math.max(0, snap.nextChallengeInSec);
        const frac = Math.min(1, rem / 7.5);
        this.ringCircleEl.style.strokeDashoffset = String(circ * (1 - frac));
        this.ringCircleEl.style.stroke = '#818CF8';
        this.ringTextEl.textContent = `${Math.ceil(rem)}s`;
      } else {
        this.ringCircleEl.style.strokeDashoffset = '0';
        this.ringCircleEl.style.stroke = '#38BDF8';
        this.ringTextEl.textContent = 'GO';
      }
    }

    // Phase-aware contextual controls (accessibility quick-select chips during Challenge vs Move/Jump while Running)
    const showChoices = (snap.phase === 'challenge' || snap.phase === 'portal_travel') && Boolean(snap.question);
    const key = snap.question?.id ?? 'none';
    if (snap.phase !== this.lastPhase || key !== this.lastQuestionKey) {
      this.lastPhase = snap.phase;
      this.lastQuestionKey = key;

      if (this.quickChoiceWrapEl) {
        this.quickChoiceWrapEl.style.display = showChoices ? 'flex' : 'none';
      }
      if (this.exploreCtrlWrapEl) {
        this.exploreCtrlWrapEl.style.display = snap.phase === 'running' ? 'flex' : 'none';
      }
      if (this.hintTextEl) {
        this.hintTextEl.textContent =
          snap.phase === 'challenge'
            ? `${snap.question?.challengeType ?? 'Challenge'} — Click a 3D Portal directly or press [1] [2] [3]`
            : snap.phase === 'portal_travel'
              ? 'Portal Activated! Running through portal...'
              : 'Running continuously — next math challenge approaching ahead (A/D steer · Space jump)';
      }
      if (snap.question) {
        this.choiceBtns.forEach((btn, idx) => {
          btn.innerHTML = `<span style="font-size:11px;color:#38BDF8;margin-right:6px;">[${idx + 1}]</span>${snap.question!.choices[idx]}`;
        });
      }
    }

    if (showChoices) {
      this.choiceBtns.forEach((btn, idx) => {
        const hovered = snap.hoveredPortal === idx || snap.selectedPortal === idx;
        btn.style.borderColor = hovered ? '#22D3EE' : 'rgba(56,189,248,0.4)';
        btn.style.background = hovered ? 'rgba(8,51,68,0.92)' : 'rgba(7,14,32,0.84)';
      });
    }

    if (this.feedbackBadgeEl) {
      if (snap.feedbackBanner) {
        this.feedbackBadgeEl.style.display = 'block';
        this.feedbackBadgeEl.textContent = snap.feedbackBanner.text;
        this.feedbackBadgeEl.style.background =
          snap.feedbackBanner.kind === 'bad' || snap.feedbackBanner.kind === 'timeout'
            ? 'rgba(239,68,68,0.9)'
            : snap.feedbackBanner.kind === 'bonus'
              ? 'rgba(245,158,11,0.92)'
              : 'rgba(16,185,129,0.92)';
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

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:rgba(4,9,20,0.84);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:20px;">
        <div style="width:min(360px,100%);background:#0B1326;border:1px solid rgba(34,211,238,0.4);border-radius:20px;padding:22px;display:flex;flex-direction:column;gap:10px;text-align:center;">
          <div style="font-size:22px;font-weight:900;">Adventure Paused</div>
          <div style="font-size:12px;color:#94A3B8;">Calculation countdown is paused cleanly.</div>
          <button data-act="resume" style="padding:11px;border-radius:11px;border:none;background:#22D3EE;color:#04101D;font-size:14px;font-weight:900;cursor:pointer;">Resume</button>
          <button data-act="restart" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:13px;font-weight:800;cursor:pointer;">Restart Level</button>
          <button data-act="settings" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#0F172A;color:#E2E8F0;font-size:13px;font-weight:800;cursor:pointer;">Timer &amp; Audio Settings</button>
          <button data-act="hub" style="padding:10px;border-radius:11px;border:1px solid rgba(244,63,94,0.35);background:transparent;color:#FDA4AF;font-size:13px;font-weight:800;cursor:pointer;">World Map &amp; Modes</button>
        </div>
      </div>
    `;
    this.root.querySelector('[data-act="resume"]')?.addEventListener('click', () => this.cb.onResume());
    this.root.querySelector('[data-act="restart"]')?.addEventListener('click', () => this.cb.onRestart());
    this.root.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderPause(progress, settings);
    });
    this.root.querySelector('[data-act="hub"]')?.addEventListener('click', () => this.cb.onOpenHub());
  }

  public renderResults(summary: RunSummary): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';
    const starsStr = `${'★'.repeat(summary.starsEarned)}${'☆'.repeat(3 - summary.starsEarned)}`;
    const hasNext = summary.mode === 'adventure' && summary.won && summary.level.id < MATH_LEVELS.length;

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 25%, rgba(34,211,238,0.22), rgba(4,8,18,0.92) 70%);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:18px;">
        <div style="width:min(490px,100%);background:#0B1326;border:1px solid rgba(34,211,238,0.45);border-radius:22px;padding:22px;display:flex;flex-direction:column;gap:14px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.55);">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.16em;color:${summary.won ? '#34D399' : '#FB923C'};text-transform:uppercase;">
              ${summary.won ? 'SANCTUARY CLEARED' : 'SESSION COMPLETE'}
            </div>
            <div style="font-size:26px;font-weight:900;margin-top:2px;">${summary.level.title}</div>
            <div style="font-size:32px;color:#FBBF24;letter-spacing:4px;margin-top:4px;">${starsStr}</div>
            ${summary.reason ? `<div style="font-size:12px;color:#94A3B8;margin-top:2px;">${summary.reason}</div>` : ''}
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;">
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">SCORE</div>
              <div style="font-size:18px;font-weight:900;color:#38BDF8;">${summary.score.toLocaleString()}</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">ACCURACY</div>
              <div style="font-size:18px;font-weight:900;color:#34D399;">${summary.accuracyPct}%</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">BEST COMBO</div>
              <div style="font-size:18px;font-weight:900;color:#C084FC;">${summary.bestCombo}x</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">ANSWERS</div>
              <div style="font-size:14px;font-weight:900;"><span style="color:#34D399;">${summary.correctCount}✓</span> / <span style="color:#FB923C;">${summary.wrongCount}✕</span> / <span style="color:#94A3B8;">${summary.unansweredCount}⏱</span></div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">TIME TAKEN</div>
              <div style="font-size:15px;font-weight:900;color:#E2E8F0;">${summary.elapsedSec}s</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">REWARDS</div>
              <div style="font-size:14px;font-weight:900;color:#FDE047;">+${summary.coinsCollected + summary.bonusCoins}C &bull; +${summary.xpEarned}XP</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;">
            ${hasNext ? `<button data-res="next" style="flex:1;min-width:140px;padding:11px;border-radius:11px;border:none;background:#10B981;color:#022C22;font-size:13px;font-weight:900;cursor:pointer;">Continue to Lv.${summary.level.id + 1}</button>` : ''}
            <button data-res="replay" style="flex:1;min-width:120px;padding:11px;border-radius:11px;border:none;background:#22D3EE;color:#04101D;font-size:13px;font-weight:900;cursor:pointer;">Play Again</button>
            <button data-res="hub" style="flex:1;min-width:120px;padding:11px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:13px;font-weight:800;cursor:pointer;">World Map</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-res="next"]')?.addEventListener('click', () => {
      this.cb.onStartLevel(summary.level.id + 1, 'adventure');
    });
    this.root.querySelector('[data-res="replay"]')?.addEventListener('click', () => this.cb.onRestart());
    this.root.querySelector('[data-res="hub"]')?.addEventListener('click', () => this.cb.onOpenHub());
  }

  public dispose(): void {
    this.clearHudRefs();
    this.root.remove();
  }
}
