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

  // Cached HUD DOM elements for smooth 60fps updates without full innerHTML thrashing
  private hudScoreEl: HTMLElement | null = null;
  private hudComboEl: HTMLElement | null = null;
  private hudCoinsEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudEnergyFill: HTMLElement | null = null;
  private hudProgressFill: HTMLElement | null = null;
  private hudPromptEl: HTMLElement | null = null;
  private hudBossEl: HTMLElement | null = null;
  private hudChoiceBtns: HTMLButtonElement[] = [];
  private hudExplainEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private lastQuestionId = '';
  private lastLane = -1;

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
    this.hudScoreEl = null;
    this.hudComboEl = null;
    this.hudCoinsEl = null;
    this.hudTimerEl = null;
    this.hudEnergyFill = null;
    this.hudProgressFill = null;
    this.hudPromptEl = null;
    this.hudBossEl = null;
    this.hudChoiceBtns = [];
    this.hudExplainEl = null;
    this.hudBannerEl = null;
    this.lastQuestionId = '';
    this.lastLane = -1;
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
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 20% 10%, rgba(14,165,233,0.18), rgba(6,11,25,0.92) 60%);backdrop-filter:blur(8px);display:flex;flex-direction:column;padding:16px 20px;overflow-y:auto;gap:14px;">
        <!-- Top Header -->
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.18em;color:#22D3EE;text-transform:uppercase;">3D Mental Math Adventure</div>
            <div style="font-size:24px;font-weight:900;letter-spacing:-0.02em;color:#FFFFFF;">MATHBOT RUSH 3D</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span style="padding:6px 12px;border-radius:999px;background:rgba(251,191,36,0.14);border:1px solid rgba(251,191,36,0.4);font-size:12px;font-weight:800;color:#FDE047;">COINS: ${progress.coins}</span>
            <span style="padding:6px 12px;border-radius:999px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.4);font-size:12px;font-weight:800;color:#7DD3FC;">XP: ${progress.xp}</span>
            <span style="padding:6px 12px;border-radius:999px;background:rgba(168,85,247,0.14);border:1px solid rgba(168,85,247,0.4);font-size:12px;font-weight:800;color:#E9D5FF;">BEST COMBO: ${progress.bestCombo}x</span>
            <button data-action="skins" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(34,211,238,0.45);background:rgba(15,23,42,0.85);color:#67E8F9;font-size:12px;font-weight:800;cursor:pointer;">Robot Skins</button>
            <button data-action="settings" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.85);color:#E2E8F0;font-size:12px;font-weight:800;cursor:pointer;">Settings</button>
          </div>
        </div>

        <!-- Quick Modes Row -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
          <button data-mode="quick_math" style="text-align:left;padding:12px 14px;border-radius:14px;border:1px solid rgba(34,211,238,0.35);background:rgba(8,22,44,0.85);color:#FFF;cursor:pointer;">
            <div style="font-size:10px;font-weight:800;color:#22D3EE;letter-spacing:0.12em;">60 SEC ARCADE</div>
            <div style="font-size:15px;font-weight:900;margin-top:2px;">Quick Math</div>
            <div style="font-size:11px;color:#94A3B8;margin-top:3px;">Solve as many as you can in 60s &bull; Best: ${progress.bestQuickMathScore}</div>
          </button>

          <button data-mode="time_attack" style="text-align:left;padding:12px 14px;border-radius:14px;border:1px solid rgba(249,115,22,0.4);background:rgba(36,15,12,0.82);color:#FFF;cursor:pointer;">
            <div style="font-size:10px;font-weight:800;color:#FB923C;letter-spacing:0.12em;">ESCALATING SPEED</div>
            <div style="font-size:15px;font-weight:900;margin-top:2px;">Time Attack</div>
            <div style="font-size:11px;color:#CBD5E1;margin-top:3px;">+2.5s per answer &bull; Best: ${progress.bestTimeAttackScore}</div>
          </button>

          <div style="padding:12px 14px;border-radius:14px;border:1px solid rgba(52,211,153,0.4);background:rgba(8,28,28,0.82);display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div>
                <div style="font-size:10px;font-weight:800;color:#34D399;letter-spacing:0.12em;">NO TIMER &bull; EXPLANATIONS</div>
                <div style="font-size:15px;font-weight:900;">Practice Mode</div>
              </div>
              <button data-mode="practice" style="padding:6px 12px;border-radius:9px;border:none;background:#10B981;color:#022C22;font-size:12px;font-weight:900;cursor:pointer;">Practice</button>
            </div>
            <select data-topic-select="1" style="width:100%;padding:5px 8px;border-radius:8px;border:1px solid rgba(52,211,153,0.35);background:#07191B;color:#E2E8F0;font-size:12px;font-weight:700;">
              <option value="all" ${this.selectedPracticeTopic === 'all' ? 'selected' : ''}>All Topics Mixed</option>
              ${ALL_MATH_TOPICS.map(
                (t) => `<option value="${t.id}" ${this.selectedPracticeTopic === t.id ? 'selected' : ''}>${t.symbol} ${t.label}</option>`
              ).join('')}
            </select>
          </div>
        </div>

        <!-- World Tabs -->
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

        <!-- Adventure World Levels -->
        <div style="background:rgba(10,17,34,0.78);border:1px solid rgba(148,163,184,0.2);border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <div>
              <div style="font-size:14px;font-weight:900;color:${activeWorld.accentHex};">World ${activeWorld.id}: ${activeWorld.name} (${activeWorld.difficultyLabel})</div>
              <div style="font-size:12px;color:#94A3B8;">${activeWorld.subtitle}</div>
            </div>
            <button data-level-start="${Math.min(progress.unlockedLevelId, MATH_LEVELS.length)}" style="padding:8px 16px;border-radius:10px;border:none;background:${activeWorld.accentHex};color:#04101D;font-size:12px;font-weight:900;cursor:pointer;">Continue Lv.${progress.unlockedLevelId}</button>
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
                        <span style="font-size:11px;font-weight:900;color:${activeWorld.accentHex};">LV ${lvl.id}</span>
                        <span style="font-size:12px;color:#FBBF24;letter-spacing:1px;">${starStr}</span>
                      </div>
                      <div style="font-size:13px;font-weight:800;margin-top:3px;color:#F8FAFC;">${lvl.title}</div>
                      <div style="font-size:11px;color:#94A3B8;margin-top:2px;">${lvl.objectiveText}</div>
                      ${lvl.bossQuestions > 0 ? `<span style="display:inline-block;margin-top:4px;padding:2px 6px;border-radius:6px;background:rgba(244,63,94,0.2);color:#FDA4AF;font-size:10px;font-weight:800;">BOSS CORE &bull; ${lvl.bossQuestions} EQ</span>` : ''}
                    </div>
                    <button ${unlocked ? '' : 'disabled'} data-level-start="${lvl.id}" style="padding:7px 10px;border-radius:9px;border:none;background:${
                      unlocked ? activeWorld.accentHex : '#1E293B'
                    };color:${unlocked ? '#03121F' : '#64748B'};font-size:12px;font-weight:900;cursor:${
                      unlocked ? 'pointer' : 'not-allowed'
                    };">${unlocked ? (rec?.completed ? 'Replay' : 'Play') : 'Locked'}</button>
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
              <div style="font-size:11px;font-weight:800;color:#22D3EE;letter-spacing:0.14em;">ROBOT ARMORY</div>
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
    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:rgba(5,9,20,0.9);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;">
        <div style="width:min(440px,100%);background:#0B1326;border:1px solid rgba(56,189,248,0.35);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="font-size:18px;font-weight:900;">Audio &amp; Game Settings</div>
            <button data-close="1" style="padding:6px 12px;border-radius:9px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:12px;font-weight:800;cursor:pointer;">Done</button>
          </div>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Sound Effects</span>
            <input type="checkbox" data-set="sfxEnabled" ${settings.sfxEnabled ? 'checked' : ''} />
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Background Synth Music</span>
            <input type="checkbox" data-set="musicEnabled" ${settings.musicEnabled ? 'checked' : ''} />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;">
            <span>SFX Volume (${Math.round(settings.sfxVolume * 100)}%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-range="sfxVolume" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;">
            <span>Music Volume (${Math.round(settings.musicVolume * 100)}%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.musicVolume}" data-range="musicVolume" />
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Practice Explanations</span>
            <input type="checkbox" data-set="showHintsInPractice" ${settings.showHintsInPractice ? 'checked' : ''} />
          </label>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', onClose);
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
    const modeLabel =
      snap.mode === 'quick_math'
        ? 'QUICK MATH 60s'
        : snap.mode === 'time_attack'
          ? 'TIME ATTACK'
          : snap.mode === 'practice'
            ? 'PRACTICE'
            : `LV ${snap.levelId} · ${snap.worldName.toUpperCase()}`;

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 14px;">
        <!-- Top Bar -->
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <div style="padding:7px 12px;border-radius:12px;background:rgba(7,12,26,0.78);backdrop-filter:blur(8px);border:1px solid ${snap.worldAccent}55;">
              <div style="font-size:10px;font-weight:900;color:${snap.worldAccent};letter-spacing:0.12em;">${modeLabel}</div>
              <div style="font-size:13px;font-weight:800;">${snap.levelTitle}</div>
            </div>
            <div style="padding:7px 12px;border-radius:12px;background:rgba(7,12,26,0.78);border:1px solid rgba(148,163,184,0.22);font-size:12px;font-weight:800;">
              SCORE <span data-hud="score" style="color:#38BDF8;font-size:14px;margin-left:4px;">0</span>
            </div>
            <div data-hud="combo" style="padding:7px 12px;border-radius:12px;background:rgba(168,85,247,0.2);border:1px solid rgba(192,132,252,0.45);font-size:12px;font-weight:900;color:#E9D5FF;">
              x1 COMBO
            </div>
            <div style="padding:7px 12px;border-radius:12px;background:rgba(251,191,36,0.16);border:1px solid rgba(251,191,36,0.4);font-size:12px;font-weight:900;color:#FDE047;">
              COINS <span data-hud="coins">0</span>
            </div>
            <div data-hud="timer" style="display:${snap.timeRemainingSec !== null ? 'block' : 'none'};padding:7px 12px;border-radius:12px;background:rgba(249,115,22,0.2);border:1px solid rgba(251,146,60,0.5);font-size:13px;font-weight:900;color:#FDBA74;">
              ${snap.timeRemainingSec ?? 60}s
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:8px;pointer-events:auto;">
            <div style="width:130px;padding:6px 10px;border-radius:12px;background:rgba(7,12,26,0.78);border:1px solid rgba(148,163,184,0.2);">
              <div style="display:flex;justify-content:space-between;font-size:9px;font-weight:800;color:#94A3B8;margin-bottom:3px;"><span>ENERGY</span><span>PROGRESS</span></div>
              <div style="height:6px;border-radius:999px;background:#1E293B;overflow:hidden;margin-bottom:3px;"><div data-hud="energy" style="width:100%;height:100%;background:#10B981;transition:width 0.15s;"></div></div>
              <div style="height:4px;border-radius:999px;background:#1E293B;overflow:hidden;"><div data-hud="progress" style="width:0%;height:100%;background:#22D3EE;transition:width 0.15s;"></div></div>
            </div>
            <button data-hud-pause="1" style="padding:8px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,26,0.84);color:#FFF;font-size:12px;font-weight:800;cursor:pointer;">Pause</button>
          </div>
        </div>

        <!-- Feedback Banner & Practice Explanation -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
          <div data-hud="banner" style="display:none;padding:6px 14px;border-radius:999px;font-size:13px;font-weight:900;letter-spacing:0.04em;"></div>
          <div data-hud="explain" style="display:none;max-width:520px;padding:10px 14px;border-radius:12px;background:rgba(7,24,27,0.92);border:1px solid rgba(52,211,153,0.5);color:#A7F3D0;font-size:12px;font-weight:700;text-align:center;"></div>
        </div>

        <!-- Bottom Non-Blocking Answer Dock & Lane Controls -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:auto;">
          <div style="width:min(560px,100%);background:rgba(6,11,24,0.86);backdrop-filter:blur(10px);border:1px solid rgba(34,211,238,0.4);border-radius:16px;padding:10px 14px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div data-hud="prompt" style="font-size:20px;font-weight:900;color:#FFFFFF;letter-spacing:0.01em;">Get Ready...</div>
              <div data-hud="boss" style="display:none;padding:3px 9px;border-radius:999px;background:rgba(244,63,94,0.22);border:1px solid rgba(251,113,133,0.5);font-size:11px;font-weight:900;color:#FDA4AF;"></div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              ${[0, 1, 2]
                .map(
                  (i) =>
                    `<button data-choice="${i}" style="padding:10px 8px;border-radius:12px;border:2px solid rgba(56,189,248,0.4);background:rgba(15,23,42,0.92);color:#F8FAFC;font-size:18px;font-weight:900;cursor:pointer;transition:transform 0.08s,border-color 0.12s;">—</button>`
                )
                .join('')}
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <button data-steer="-1" style="padding:6px 14px;border-radius:9px;border:1px solid rgba(148,163,184,0.3);background:#0F172A;color:#E2E8F0;font-size:12px;font-weight:900;cursor:pointer;">◀ Left (A)</button>
              <button data-jump="1" style="padding:6px 18px;border-radius:9px;border:1px solid rgba(34,211,238,0.45);background:rgba(8,51,68,0.85);color:#67E8F9;font-size:12px;font-weight:900;cursor:pointer;">JUMP (Space)</button>
              <button data-steer="1" style="padding:6px 14px;border-radius:9px;border:1px solid rgba(148,163,184,0.3);background:#0F172A;color:#E2E8F0;font-size:12px;font-weight:900;cursor:pointer;">Right (D) ▶</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.hudScoreEl = this.root.querySelector('[data-hud="score"]');
    this.hudComboEl = this.root.querySelector('[data-hud="combo"]');
    this.hudCoinsEl = this.root.querySelector('[data-hud="coins"]');
    this.hudTimerEl = this.root.querySelector('[data-hud="timer"]');
    this.hudEnergyFill = this.root.querySelector('[data-hud="energy"]');
    this.hudProgressFill = this.root.querySelector('[data-hud="progress"]');
    this.hudPromptEl = this.root.querySelector('[data-hud="prompt"]');
    this.hudBossEl = this.root.querySelector('[data-hud="boss"]');
    this.hudExplainEl = this.root.querySelector('[data-hud="explain"]');
    this.hudBannerEl = this.root.querySelector('[data-hud="banner"]');
    this.hudChoiceBtns = Array.from(this.root.querySelectorAll('[data-choice]')) as HTMLButtonElement[];

    this.hudChoiceBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => this.cb.onChooseAnswer(idx as 0 | 1 | 2));
    });
    this.root.querySelector('[data-steer="-1"]')?.addEventListener('click', () => this.cb.onShiftLane(-1));
    this.root.querySelector('[data-steer="1"]')?.addEventListener('click', () => this.cb.onShiftLane(1));
    this.root.querySelector('[data-jump="1"]')?.addEventListener('click', () => this.cb.onJump());
    this.root.querySelector('[data-hud-pause="1"]')?.addEventListener('click', () => this.cb.onPause());

    this.updateHud(snap);
  }

  public updateHud(snap: HudSnapshot): void {
    if (!this.hudScoreEl) return;
    this.hudScoreEl.textContent = snap.score.toLocaleString();
    if (this.hudComboEl) {
      this.hudComboEl.textContent = snap.combo > 1 ? `x${snap.multiplier} COMBO (${snap.combo})` : 'x1 COMBO';
    }
    if (this.hudCoinsEl) this.hudCoinsEl.textContent = String(snap.coins);
    if (this.hudTimerEl && snap.timeRemainingSec !== null) {
      this.hudTimerEl.textContent = `${Math.ceil(snap.timeRemainingSec)}s`;
    }
    if (this.hudEnergyFill) {
      this.hudEnergyFill.style.width = `${Math.max(0, Math.min(100, snap.energyPct))}%`;
      this.hudEnergyFill.style.background = snap.energyPct < 30 ? '#F97316' : '#10B981';
    }
    if (this.hudProgressFill) {
      this.hudProgressFill.style.width = `${Math.max(0, Math.min(100, snap.progressPct))}%`;
    }
    if (this.hudBossEl) {
      if (snap.bossStep) {
        this.hudBossEl.style.display = 'inline-block';
        this.hudBossEl.textContent = `BOSS CORE ${snap.bossStep.current}/${snap.bossStep.total}`;
      } else {
        this.hudBossEl.style.display = 'none';
      }
    }

    const qId = snap.question?.id ?? 'none';
    if (qId !== this.lastQuestionId || snap.lane !== this.lastLane) {
      this.lastQuestionId = qId;
      this.lastLane = snap.lane;
      if (this.hudPromptEl) {
        this.hudPromptEl.textContent = snap.question
          ? `${snap.question.isBonus ? 'BONUS: ' : ''}${snap.question.prompt}`
          : 'Sprint to the Portal!';
      }
      this.hudChoiceBtns.forEach((btn, idx) => {
        const val = snap.question ? snap.question.choices[idx] : '—';
        btn.innerHTML = `<span style="font-size:11px;color:#38BDF8;margin-right:6px;">[${idx + 1}]</span>${val}`;
        const activeLane = snap.lane === idx;
        btn.style.borderColor = activeLane ? '#22D3EE' : 'rgba(56,189,248,0.28)';
        btn.style.background = activeLane ? 'rgba(8,51,68,0.92)' : 'rgba(15,23,42,0.92)';
      });
    }

    if (this.hudBannerEl) {
      if (snap.bannerText) {
        this.hudBannerEl.style.display = 'block';
        this.hudBannerEl.textContent = snap.bannerText;
        this.hudBannerEl.style.background =
          snap.bannerKind === 'bad'
            ? 'rgba(239,68,68,0.88)'
            : snap.bannerKind === 'bonus'
              ? 'rgba(245,158,11,0.9)'
              : 'rgba(16,185,129,0.88)';
      } else {
        this.hudBannerEl.style.display = 'none';
      }
    }

    if (this.hudExplainEl) {
      if (snap.explanationText) {
        this.hudExplainEl.style.display = 'block';
        this.hudExplainEl.textContent = snap.explanationText;
      } else {
        this.hudExplainEl.style.display = 'none';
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
          <div style="font-size:22px;font-weight:900;">Game Paused</div>
          <button data-act="resume" style="padding:11px;border-radius:11px;border:none;background:#22D3EE;color:#04101D;font-size:14px;font-weight:900;cursor:pointer;">Resume</button>
          <button data-act="restart" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:13px;font-weight:800;cursor:pointer;">Restart Run</button>
          <button data-act="settings" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#0F172A;color:#E2E8F0;font-size:13px;font-weight:800;cursor:pointer;">Audio &amp; Settings</button>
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
        <div style="width:min(480px,100%);background:#0B1326;border:1px solid rgba(34,211,238,0.45);border-radius:22px;padding:22px;display:flex;flex-direction:column;gap:14px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.55);">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.16em;color:${summary.won ? '#34D399' : '#FB923C'};text-transform:uppercase;">
              ${summary.won ? 'MISSION ACCOMPLISHED' : 'MISSION COMPLETE'}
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
              <div style="font-size:15px;font-weight:900;"><span style="color:#34D399;">${summary.correctCount}✓</span> / <span style="color:#FB923C;">${summary.wrongCount}✕</span></div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">TIME</div>
              <div style="font-size:15px;font-weight:900;color:#E2E8F0;">${summary.elapsedSec}s</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">REWARDS</div>
              <div style="font-size:14px;font-weight:900;color:#FDE047;">+${summary.coinsCollected + summary.bonusCoins}C &bull; +${summary.xpEarned}XP</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;">
            ${hasNext ? `<button data-res="next" style="flex:1;min-width:140px;padding:11px;border-radius:11px;border:none;background:#10B981;color:#022C22;font-size:13px;font-weight:900;cursor:pointer;">Next Level (${summary.level.id + 1})</button>` : ''}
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
