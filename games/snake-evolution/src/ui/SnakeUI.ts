import {
  animateNumberCountUp,
  injectGameUiKitStyles,
  renderFailShieldSvg,
  renderInstructionsModalHtml,
  renderStarSvg,
  renderTrophySvg,
  type GameInstructionSpec,
} from '@playgrid/game-sdk';
import { TOTAL_SNAKE_LEVELS } from '../config/levels.js';
import type {
  CameraStyle,
  Direction,
  SnakeDifficulty,
  SnakeHudSnapshot,
  SnakeMode,
  SnakeProgressState,
  SnakeRunSummary,
  SnakeSettings,
} from '../types.js';

export interface SnakeUICallbacks {
  onStartPlay: (mode: SnakeMode, difficulty: SnakeDifficulty, level: number) => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToLobby: () => void;
  onDirectionInput: (dir: Direction) => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onUpdateSettings: (patch: Partial<SnakeSettings>) => void;
}

const MODE_LABELS: Array<{ id: SnakeMode; name: string; sub: string; accent: string }> = [
  { id: 'classic', name: 'Classic', sub: '55 Levels', accent: '#10B981' },
  { id: 'survival', name: 'Survival', sub: 'Speed Ramp', accent: '#F59E0B' },
  { id: 'endless', name: 'Endless', sub: 'Infinite Chase', accent: '#38BDF8' },
  { id: 'time_attack', name: 'Time Attack', sub: '90s Blitz', accent: '#FB7185' },
  { id: 'maze', name: 'Maze', sub: '3D Labyrinths', accent: '#A78BFA' },
  { id: 'boss', name: 'Boss Mode', sub: 'Sentinel Core', accent: '#F97316' },
];

const SNAKE_INSTRUCTIONS: GameInstructionSpec = {
  gameTitle: 'Snake Evolution 3D',
  subtitle: '3D Tactical Arcade Snake',
  objective: 'Guide your 3D snake to eat energy foods, trigger power-ups & portals, defeat Sentinel Bosses, and grow as long as possible without crashing.',
  controls: [
    { action: 'Steer Snake', keys: ['W A S D', 'Arrows', 'Swipe'] },
    { action: 'Switch Camera', keys: ['C'] },
    { action: 'Pause / Resume', keys: ['Space', 'Esc'] },
    { action: 'Quick Restart', keys: ['R'] },
  ],
  howToPlay: [
    'Collect emerald fruits to grow and earn points, and grab timed Golden Cores for 3.5x score.',
    'Cyan bolts activate Speed Rush; blue rings activate a protective Shield Bubble.',
    'Enter glowing linked Teleport Portals to warp safely across the arena.',
  ],
  scoringRules: [
    'Consecutive pickups within 4.8s stack Combo Multipliers up to x2.25.',
    'Boss Mode: collect Golden Strike Cores to shatter Sentinel Boss HP.',
  ],
  specialMechanics: [
    '6 Game Modes and 55 progressive levels introducing moving barriers, rotating blades, traps, mazes & bosses.',
    '3 Camera Views: Isometric 3D, Dynamic Follow, and Classic Top-Down.',
  ],
};

const HUD_STYLES = `
  .snk-btn {
    transition: transform 130ms ease, background 130ms ease, border-color 130ms ease;
    cursor: pointer;
  }
  .snk-btn:hover:not(:disabled) { transform: translateY(-2px); }
  .snk-btn:active:not(:disabled) { transform: translateY(0); }
  .snk-dpad-btn {
    width: 44px; height: 44px; border-radius: 12px;
    border: 1px solid rgba(148,163,184,0.34);
    background: rgba(8,14,28,0.78);
    color: #F8FAFC; font-size: 16px; font-weight: 900;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; touch-action: manipulation;
  }
  .snk-dpad-btn:active { background: rgba(16,185,129,0.35); border-color: #34D399; }
  @media (max-width: 680px) {
    .snk-pad { padding: 10px !important; }
    .snk-modes { grid-template-columns: repeat(2, 1fr) !important; }
  }
`;

export class SnakeUI {
  private root: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private selectedMode: SnakeMode = 'classic';
  private selectedDifficulty: SnakeDifficulty = 'medium';
  private selectedLevel = 1;
  private showLevelModal = false;
  private showSettingsModal = false;
  private showInstructionsModal = false;
  private cancelScoreAnim: (() => void) | null = null;

  // Live HUD elements
  private scoreEl: HTMLElement | null = null;
  private bestEl: HTMLElement | null = null;
  private lenEl: HTMLElement | null = null;
  private progressEl: HTMLElement | null = null;
  private comboEl: HTMLElement | null = null;
  private speedEl: HTMLElement | null = null;
  private shieldEl: HTMLElement | null = null;
  private bossBarWrapEl: HTMLElement | null = null;
  private bossBarFillEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;
  private muteBtnEl: HTMLButtonElement | null = null;
  private toastEl: HTMLElement | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private container: HTMLElement, private cb: SnakeUICallbacks) {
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

  private clearRefs(): void {
    this.cancelScoreAnim?.();
    this.cancelScoreAnim = null;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = null;
    this.scoreEl = null;
    this.bestEl = null;
    this.lenEl = null;
    this.progressEl = null;
    this.comboEl = null;
    this.speedEl = null;
    this.shieldEl = null;
    this.bossBarWrapEl = null;
    this.bossBarFillEl = null;
    this.camBtnEl = null;
    this.muteBtnEl = null;
    this.toastEl = null;
  }

  public showToast(msg: string, accent = '#34D399'): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.style.display = 'inline-block';
    this.toastEl.style.borderColor = `${accent}88`;
    this.toastEl.style.color = accent;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.toastEl) this.toastEl.style.display = 'none';
    }, 1700);
  }

  public renderStartScreen(progress: SnakeProgressState, settings: SnakeSettings): void {
    this.clearRefs();
    this.selectedLevel = Math.min(TOTAL_SNAKE_LEVELS, Math.max(1, this.selectedLevel || progress.unlockedLevel));

    if (this.showSettingsModal) {
      this.root.style.pointerEvents = 'auto';
      this.renderSettingsModal(settings, () => {
        this.showSettingsModal = false;
        this.renderStartScreen(progress, settings);
      });
      return;
    }

    if (this.showInstructionsModal) {
      this.root.style.pointerEvents = 'auto';
      this.root.innerHTML = renderInstructionsModalHtml(SNAKE_INSTRUCTIONS, {
        accentHex: '#10B981',
        secondaryHex: '#38BDF8',
        radiusPx: 20,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.showInstructionsModal = false;
        this.renderStartScreen(progress, settings);
      });
      return;
    }

    if (this.showLevelModal) {
      this.root.style.pointerEvents = 'auto';
      this.renderLevelSelect(progress, settings);
      return;
    }

    this.root.style.pointerEvents = 'none';

    this.root.innerHTML = `
      <div class="snk-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:16px 20px;background:linear-gradient(180deg, rgba(6,10,18,0.55) 0%, rgba(6,10,18,0.08) 32%, rgba(6,10,18,0.82) 100%);overflow-y:auto;">
        <!-- Header -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div style="pointer-events:auto;">
            <div style="font-size:10px;font-weight:900;letter-spacing:0.2em;color:#34D399;text-transform:uppercase;">Babylon.js 3D Arcade</div>
            <h1 style="margin:0;font-size:clamp(24px, 3.6vw, 36px);font-weight:900;color:#FFF;letter-spacing:-0.02em;">SNAKE EVOLUTION 3D</h1>
          </div>

          <div style="pointer-events:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="padding:6px 12px;border-radius:999px;background:rgba(10,16,30,0.82);border:1px solid rgba(251,191,36,0.4);font-size:12px;font-weight:900;color:#FDE047;">BEST: ${progress.bestScore.toLocaleString()}</span>
            <button type="button" data-act="help" class="snk-btn" style="padding:7px 12px;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(10,16,30,0.82);color:#E2E8F0;font-size:12px;font-weight:800;">?</button>
            <button type="button" data-act="settings" class="snk-btn" style="padding:7px 13px;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(10,16,30,0.82);color:#E2E8F0;font-size:12px;font-weight:800;">Settings</button>
          </div>
        </div>

        <!-- Bottom Console keeping 3D Slithering Snake Preview Open -->
        <div style="pointer-events:auto;width:min(760px,100%);margin:0 auto;display:flex;flex-direction:column;gap:10px;background:rgba(8,14,26,0.82);backdrop-filter:blur(14px);border:1px solid rgba(52,211,153,0.28);border-radius:20px;padding:14px 16px;">
          <!-- 6 Modes Grid -->
          <div class="snk-modes" style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;">
            ${MODE_LABELS.map((m) => {
              const sel = this.selectedMode === m.id;
              return `
                <button type="button" data-mode="${m.id}" class="snk-btn" style="padding:8px 6px;border-radius:12px;border:1px solid ${
                  sel ? m.accent : 'rgba(148,163,184,0.22)'
                };background:${sel ? `${m.accent}22` : 'rgba(15,23,42,0.75)'};color:#FFF;text-align:center;">
                  <div style="font-size:12px;font-weight:900;color:${sel ? m.accent : '#F1F5F9'};">${m.name}</div>
                  <div style="font-size:10px;color:#94A3B8;">${m.sub}</div>
                </button>
              `;
            }).join('')}
          </div>

          <!-- Difficulty + Level + Play -->
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div style="display:flex;align-items:center;gap:6px;">
              ${(['easy', 'medium', 'hard'] as const)
                .map(
                  (d) =>
                    `<button type="button" data-diff="${d}" class="snk-btn" style="padding:7px 12px;border-radius:10px;border:1px solid ${
                      this.selectedDifficulty === d ? '#34D399' : 'rgba(148,163,184,0.24)'
                    };background:${
                      this.selectedDifficulty === d ? 'rgba(16,185,129,0.2)' : 'rgba(15,23,42,0.8)'
                    };color:${this.selectedDifficulty === d ? '#6EE7B7' : '#94A3B8'};font-size:11px;font-weight:900;text-transform:uppercase;">${d}</button>`
                )
                .join('')}
              <button type="button" data-act="levels" class="snk-btn" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(56,189,248,0.38);background:rgba(15,23,42,0.9);color:#7DD3FC;font-size:11px;font-weight:900;">Level ${this.selectedLevel} &#9662;</button>
            </div>

            <button type="button" data-act="play" class="snk-btn" style="flex:1;min-width:170px;padding:11px 24px;border-radius:13px;border:none;background:linear-gradient(135deg,#10B981,#059669);color:#022C22;font-size:15px;font-weight:900;letter-spacing:0.06em;box-shadow:0 10px 26px rgba(16,185,129,0.35);">
              &#9654; PLAY NOW
            </button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMode = btn.dataset.mode as SnakeMode;
        this.renderStartScreen(progress, settings);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedDifficulty = btn.dataset.diff as SnakeDifficulty;
        this.renderStartScreen(progress, settings);
      });
    });
    this.root.querySelector('[data-act="levels"]')?.addEventListener('click', () => {
      this.showLevelModal = true;
      this.renderStartScreen(progress, settings);
    });
    this.root.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderStartScreen(progress, settings);
    });
    this.root.querySelector('[data-act="help"]')?.addEventListener('click', () => {
      this.showInstructionsModal = true;
      this.renderStartScreen(progress, settings);
    });
    this.root.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      this.cb.onStartPlay(this.selectedMode, this.selectedDifficulty, this.selectedLevel);
    });
  }

  private renderLevelSelect(progress: SnakeProgressState, settings: SnakeSettings): void {
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Select Level">
        <div class="pg-modal" style="max-width:640px;--pg-accent:#10B981;--pg-accent-dark:#059669;border-color:rgba(16,185,129,0.42);display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:10px;font-weight:800;letter-spacing:0.15em;color:#34D399;text-transform:uppercase;">55 Arena Stages</div>
              <div style="font-size:20px;font-weight:900;">Select Level</div>
            </div>
            <button type="button" data-close="1" class="pg-btn pg-btn-secondary" style="padding:6px 14px;font-size:12px;">Done</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:7px;max-height:330px;overflow-y:auto;padding-right:4px;">
            ${Array.from({ length: TOTAL_SNAKE_LEVELS }, (_, i) => i + 1)
              .map((lv) => {
                const unlocked = lv <= progress.unlockedLevel;
                const stars = progress.levelStars[lv] ?? 0;
                const sel = lv === this.selectedLevel;
                return `
                  <button ${unlocked ? '' : 'disabled'} data-pick-lv="${lv}" class="snk-btn" style="padding:8px 4px;border-radius:11px;border:1px solid ${
                    sel ? '#34D399' : unlocked ? 'rgba(56,189,248,0.35)' : 'rgba(100,116,139,0.22)'
                  };background:${sel ? 'rgba(16,185,129,0.22)' : unlocked ? 'rgba(15,23,42,0.9)' : 'rgba(9,13,22,0.6)'};color:${
                    unlocked ? '#FFF' : '#64748B'
                  };display:flex;flex-direction:column;align-items:center;gap:2px;">
                    <span style="font-size:13px;font-weight:900;">${lv}</span>
                    <span style="font-size:9px;color:#FBBF24;">${unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : 'LOCK'}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', () => {
      this.showLevelModal = false;
      this.renderStartScreen(progress, settings);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-pick-lv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedLevel = Number(btn.dataset.pickLv ?? 1);
        this.showLevelModal = false;
        this.cb.onStartPlay(this.selectedMode, this.selectedDifficulty, this.selectedLevel);
      });
    });
  }

  private renderSettingsModal(settings: SnakeSettings, onClose: () => void): void {
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Snake Settings">
        <div class="pg-modal" style="max-width:420px;--pg-accent:#10B981;--pg-accent-dark:#059669;border-color:rgba(16,185,129,0.42);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:10px;font-weight:800;letter-spacing:0.15em;color:#34D399;text-transform:uppercase;">Snake Evolution 3D</div>
              <div style="font-size:19px;font-weight:900;">Camera, Sound &amp; Quality</div>
            </div>
            <button type="button" data-close="1" class="pg-btn pg-btn-secondary" style="padding:6px 12px;font-size:12px;">Done</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:12px;font-weight:700;color:#CBD5E1;">3D Camera Mode</span>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              {(['isometric', 'follow', 'topdown'] as const).map(() => '')}
            </div>
          </div>

          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Sound Effects (SFX)</span>
            <input type="checkbox" data-sfx="1" ${settings.sfxEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#10B981;" />
          </label>

          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#CBD5E1;">
            <span>Volume (<span data-vol-txt="1">${Math.round(settings.sfxVolume * 100)}</span>%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-vol="1" style="accent-color:#10B981;" />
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
        </div>
      </div>
    `;

    // Replace camera row cleanly without literal string
    const camGrid = this.root.querySelector('[style*="repeat(3,1fr)"]') as HTMLElement | null;
    if (camGrid) {
      camGrid.innerHTML = (
        [
          ['isometric', 'Isometric'],
          ['follow', 'Follow'],
          ['topdown', 'Top-Down'],
        ] as const
      )
        .map(
          ([c, label]) =>
            `<button type="button" data-cam="${c}" class="pg-btn ${
              settings.cameraStyle === c ? 'pg-btn-primary' : 'pg-btn-secondary'
            }" style="padding:7px 4px;font-size:11px;">${label}</button>`
        )
        .join('');
    }

    this.root.querySelector('[data-close]')?.addEventListener('click', onClose);
    this.root.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cam = btn.dataset.cam as CameraStyle;
        this.cb.onUpdateSettings({ cameraStyle: cam });
        this.renderSettingsModal({ ...settings, cameraStyle: cam }, onClose);
      });
    });
    this.root.querySelector('[data-sfx]')?.addEventListener('change', (e) => {
      this.cb.onUpdateSettings({ sfxEnabled: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('[data-vol]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.cb.onUpdateSettings({ sfxVolume: val });
      const lbl = this.root.querySelector('[data-vol-txt]');
      if (lbl) lbl.textContent = String(Math.round(val * 100));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-gfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.gfx as SnakeSettings['graphicsQuality'];
        this.cb.onUpdateSettings({ graphicsQuality: q });
        this.renderSettingsModal({ ...settings, graphicsQuality: q }, onClose);
      });
    });
  }

  public mountGameplayHud(snap: SnakeHudSnapshot, muted: boolean): void {
    this.clearRefs();
    this.root.style.pointerEvents = 'none';

    this.root.innerHTML = `
      <div class="snk-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 16px;">
        <!-- TOP HUD -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;flex-wrap:wrap;">
            <!-- Left: Level, Mode & Length -->
            <div style="display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:14px;background:rgba(7,12,24,0.78);backdrop-filter:blur(10px);border:1px solid rgba(52,211,153,0.35);">
              <span style="font-size:12px;font-weight:900;color:#34D399;text-transform:uppercase;">${snap.mode.replace('_', ' ')} &bull; LV ${snap.level}</span>
              <span style="font-size:12px;font-weight:800;color:#E2E8F0;">LEN <strong data-snk="len" style="color:#FFF;">${snap.snakeLength}</strong></span>
            </div>

            <!-- Center: Score, Best & Target Progress -->
            <div style="display:flex;align-items:center;gap:12px;padding:6px 15px;border-radius:14px;background:rgba(7,12,24,0.82);backdrop-filter:blur(10px);border:1px solid rgba(56,189,248,0.32);">
              <span style="font-size:12px;font-weight:800;color:#94A3B8;">SCORE <strong data-snk="score" style="color:#FFF;font-size:15px;">${snap.score}</strong></span>
              <span style="font-size:11px;font-weight:800;color:#FDE047;">BEST <span data-snk="best">${snap.bestScore}</span></span>
              <span data-snk="prog" style="font-size:12px;font-weight:900;color:#7DD3FC;"></span>
            </div>

            <!-- Right: Camera, Audio, Pause -->
            <div style="pointer-events:auto;display:flex;align-items:center;gap:6px;">
              <button type="button" data-snk-cam="1" class="snk-btn" style="padding:6px 10px;border-radius:11px;border:1px solid rgba(56,189,248,0.38);background:rgba(7,12,24,0.82);color:#7DD3FC;font-size:11px;font-weight:800;text-transform:uppercase;">${snap.cameraStyle}</button>
              <button type="button" data-snk-mute="1" class="snk-btn" style="padding:6px 9px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,24,0.82);color:#E2E8F0;font-size:11px;font-weight:800;">${muted ? 'OFF' : 'SFX'}</button>
              <button type="button" data-snk-pause="1" class="snk-btn" style="padding:6px 11px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,24,0.85);color:#FFF;font-size:12px;font-weight:900;">II</button>
            </div>
          </div>

          <!-- Active Power-up & Boss HP Pills -->
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;">
            <span data-snk="combo" style="display:none;padding:3px 10px;border-radius:999px;background:rgba(251,191,36,0.22);border:1px solid rgba(251,191,36,0.5);color:#FDE047;font-size:11px;font-weight:900;"></span>
            <span data-snk="speed" style="display:none;padding:3px 10px;border-radius:999px;background:rgba(34,211,238,0.22);border:1px solid rgba(34,211,238,0.5);color:#67E8F9;font-size:11px;font-weight:900;"></span>
            <span data-snk="shield" style="display:none;padding:3px 10px;border-radius:999px;background:rgba(59,130,246,0.24);border:1px solid rgba(96,165,250,0.55);color:#93C5FD;font-size:11px;font-weight:900;"></span>
            <div data-snk="boss-wrap" style="display:none;align-items:center;gap:8px;padding:4px 12px;border-radius:999px;background:rgba(30,10,16,0.86);border:1px solid rgba(244,63,94,0.5);">
              <span style="font-size:10px;font-weight:900;color:#FDA4AF;">SENTINEL BOSS</span>
              <div style="width:96px;height:6px;border-radius:999px;background:rgba(255,255,255,0.14);overflow:hidden;">
                <div data-snk="boss-fill" style="height:100%;width:100%;background:#F43F5E;transition:width 0.2s;"></div>
              </div>
            </div>
          </div>

          <span data-snk="toast" style="display:none;padding:5px 14px;border-radius:999px;background:rgba(7,12,24,0.9);border:1px solid #34D399;font-size:12px;font-weight:800;"></span>
        </div>

        <!-- Bottom Touch D-Pad + Keyboard Hint -->
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;">
          <div style="font-size:11px;font-weight:700;color:rgba(226,232,240,0.72);background:rgba(7,12,24,0.62);padding:4px 11px;border-radius:999px;">
            WASD / Arrows / Swipe &bull; C Camera &bull; Space Pause
          </div>

          <div style="pointer-events:auto;display:grid;grid-template-columns:repeat(3,44px);gap:4px;">
            <div></div>
            <button type="button" data-dir="up" class="snk-dpad-btn" aria-label="Move Up">&#9650;</button>
            <div></div>
            <button type="button" data-dir="left" class="snk-dpad-btn" aria-label="Move Left">&#9664;</button>
            <button type="button" data-dir="down" class="snk-dpad-btn" aria-label="Move Down">&#9660;</button>
            <button type="button" data-dir="right" class="snk-dpad-btn" aria-label="Move Right">&#9654;</button>
          </div>
        </div>
      </div>
    `;

    this.scoreEl = this.root.querySelector('[data-snk="score"]');
    this.bestEl = this.root.querySelector('[data-snk="best"]');
    this.lenEl = this.root.querySelector('[data-snk="len"]');
    this.progressEl = this.root.querySelector('[data-snk="prog"]');
    this.comboEl = this.root.querySelector('[data-snk="combo"]');
    this.speedEl = this.root.querySelector('[data-snk="speed"]');
    this.shieldEl = this.root.querySelector('[data-snk="shield"]');
    this.bossBarWrapEl = this.root.querySelector('[data-snk="boss-wrap"]');
    this.bossBarFillEl = this.root.querySelector('[data-snk="boss-fill"]');
    this.camBtnEl = this.root.querySelector('[data-snk-cam="1"]');
    this.muteBtnEl = this.root.querySelector('[data-snk-mute="1"]');
    this.toastEl = this.root.querySelector('[data-snk="toast"]');

    this.camBtnEl?.addEventListener('click', () => this.cb.onCycleCamera());
    this.muteBtnEl?.addEventListener('click', () => this.cb.onToggleMute());
    this.root.querySelector('[data-snk-pause="1"]')?.addEventListener('click', () => this.cb.onPause());
    this.root.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.cb.onDirectionInput(btn.dataset.dir as Direction);
      });
    });

    this.updateGameplayHud(snap, muted);
  }

  public updateGameplayHud(snap: SnakeHudSnapshot, muted: boolean): void {
    if (!this.scoreEl) return;
    this.scoreEl.textContent = snap.score.toLocaleString();
    if (this.bestEl) this.bestEl.textContent = snap.bestScore.toLocaleString();
    if (this.lenEl) this.lenEl.textContent = String(snap.snakeLength);
    if (this.camBtnEl) this.camBtnEl.textContent = snap.cameraStyle;
    if (this.muteBtnEl) {
      this.muteBtnEl.textContent = muted ? 'OFF' : 'SFX';
      this.muteBtnEl.style.color = muted ? '#94A3B8' : '#34D399';
    }

    if (this.progressEl) {
      if (snap.modeTimerRemainingSec !== null) {
        this.progressEl.textContent = `${Math.ceil(snap.modeTimerRemainingSec)}s`;
      } else if (snap.targetFood !== null) {
        this.progressEl.textContent = `${snap.foodCollected}/${snap.targetFood} FOOD`;
      } else {
        this.progressEl.textContent = `${snap.foodCollected} EATEN`;
      }
    }

    if (this.comboEl) {
      if (snap.combo > 1 && snap.comboRemainingSec > 0) {
        this.comboEl.style.display = 'inline-block';
        this.comboEl.textContent = `COMBO x${snap.combo}`;
      } else {
        this.comboEl.style.display = 'none';
      }
    }
    if (this.speedEl) {
      if (snap.speedRushRemainingSec > 0) {
        this.speedEl.style.display = 'inline-block';
        this.speedEl.textContent = `SPEED RUSH ${Math.ceil(snap.speedRushRemainingSec)}s`;
      } else {
        this.speedEl.style.display = 'none';
      }
    }
    if (this.shieldEl) {
      if (snap.shieldRemainingSec > 0) {
        this.shieldEl.style.display = 'inline-block';
        this.shieldEl.textContent = `SHIELD ${Math.ceil(snap.shieldRemainingSec)}s`;
      } else {
        this.shieldEl.style.display = 'none';
      }
    }
    if (this.bossBarWrapEl && this.bossBarFillEl) {
      if (snap.bossHp !== null && snap.bossMaxHp) {
        this.bossBarWrapEl.style.display = 'flex';
        this.bossBarFillEl.style.width = `${Math.round((snap.bossHp / snap.bossMaxHp) * 100)}%`;
      } else {
        this.bossBarWrapEl.style.display = 'none';
      }
    }
  }

  public renderPause(level: number, settings: SnakeSettings): void {
    this.clearRefs();
    this.root.style.pointerEvents = 'auto';

    if (this.showSettingsModal) {
      this.renderSettingsModal(settings, () => {
        this.showSettingsModal = false;
        this.renderPause(level, settings);
      });
      return;
    }

    if (this.showInstructionsModal) {
      this.root.innerHTML = renderInstructionsModalHtml(SNAKE_INSTRUCTIONS, {
        accentHex: '#10B981',
        secondaryHex: '#38BDF8',
        radiusPx: 20,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.showInstructionsModal = false;
        this.renderPause(level, settings);
      });
      return;
    }

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div class="pg-modal" style="max-width:370px;text-align:center;--pg-accent:#10B981;--pg-accent-dark:#059669;border-color:rgba(16,185,129,0.45);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.16em;color:#34D399;text-transform:uppercase;">Level ${level}</div>
          <h2 style="margin:0;font-size:24px;font-weight:900;">Game Paused</h2>
          <button type="button" data-p="resume" class="pg-btn pg-btn-primary">Resume</button>
          <button type="button" data-p="restart" class="pg-btn pg-btn-secondary">Restart Run</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" data-p="settings" class="pg-btn pg-btn-secondary" style="font-size:12px;">Settings</button>
            <button type="button" data-p="help" class="pg-btn pg-btn-secondary" style="font-size:12px;">How to Play</button>
          </div>
          <button type="button" data-p="lobby" class="pg-btn pg-btn-ghost">Return to Lobby</button>
        </div>
      </div>
    `;

    this.root.querySelector('[data-p="resume"]')?.addEventListener('click', () => this.cb.onResume());
    this.root.querySelector('[data-p="restart"]')?.addEventListener('click', () => this.cb.onRestart());
    this.root.querySelector('[data-p="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderPause(level, settings);
    });
    this.root.querySelector('[data-p="help"]')?.addEventListener('click', () => {
      this.showInstructionsModal = true;
      this.renderPause(level, settings);
    });
    this.root.querySelector('[data-p="lobby"]')?.addEventListener('click', () => this.cb.onReturnToLobby());
  }

  public renderResults(summary: SnakeRunSummary, settings: SnakeSettings, progress: SnakeProgressState): void {
    this.clearRefs();
    this.root.style.pointerEvents = 'auto';
    const hasNext = summary.won && summary.mode === 'classic' && summary.level < TOTAL_SNAKE_LEVELS;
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
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Results">
        <div class="pg-modal ${summary.won ? '' : 'pg-fail-enter'}" style="max-width:460px;text-align:center;--pg-accent:${
          summary.won ? '#10B981' : '#FB7185'
        };--pg-accent-dark:#059669;border-color:${summary.won ? 'rgba(16,185,129,0.5)' : 'rgba(251,113,133,0.45)'};display:flex;flex-direction:column;gap:14px;">
          <div>
            <div class="${summary.won ? 'pg-trophy-float' : ''}">
              ${summary.won ? renderTrophySvg('#10B981', 56) : renderFailShieldSvg(52)}
            </div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.16em;color:${
              summary.won ? '#34D399' : '#FDA4AF'
            };text-transform:uppercase;">
              ${summary.won ? `STAGE CLEARED · LV ${summary.level}` : 'GAME OVER'}
            </div>
            <h2 style="margin:3px 0;font-size:25px;font-weight:900;color:#FFF;">${summary.levelTitle}</h2>
            <p style="margin:0;font-size:12px;color:#94A3B8;">${summary.reason}</p>
            ${
              summary.isNewBest && summary.score > 0
                ? `<div style="display:inline-block;margin-top:6px;padding:3px 12px;border-radius:999px;background:rgba(251,191,36,0.2);border:1px solid rgba(251,191,36,0.45);color:#FDE047;font-size:11px;font-weight:900;">NEW BEST SCORE!</div>`
                : ''
            }
          </div>

          ${summary.won && summary.starsEarned > 0 ? `<div style="display:flex;justify-content:center;gap:10px;">${starsHtml}</div>` : ''}

          <div class="pg-stat-grid">
            <div class="pg-stat-box">
              <div class="pg-stat-label">Final Score</div>
              <div data-res-score="1" class="pg-stat-val" style="color:${summary.won ? '#34D399' : '#F8FAFC'};">0</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Best Score</div>
              <div class="pg-stat-val" style="color:#FDE047;">${summary.bestScore.toLocaleString()}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Snake Length</div>
              <div class="pg-stat-val" style="color:#7DD3FC;">${summary.snakeLength}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Food / Combo</div>
              <div class="pg-stat-val" style="font-size:14px;">${summary.foodCollected} &bull; ${summary.bestCombo}x</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${
              hasNext
                ? `<button type="button" data-r="next" class="pg-btn pg-btn-primary" style="flex:1;min-width:140px;">Next Level &rarr;</button>`
                : ''
            }
            <button type="button" data-r="retry" class="pg-btn ${hasNext ? 'pg-btn-secondary' : 'pg-btn-primary'}" style="flex:1;">Play Again</button>
            <button type="button" data-r="lobby" class="pg-btn pg-btn-ghost" style="flex:1;">Return to Lobby</button>
          </div>
        </div>
      </div>
    `;

    this.cancelScoreAnim = animateNumberCountUp(this.root.querySelector('[data-res-score]'), summary.score, 480);

    this.root.querySelector('[data-r="next"]')?.addEventListener('click', () => {
      this.selectedLevel = summary.level + 1;
      this.cb.onStartPlay(summary.mode, this.selectedDifficulty, summary.level + 1);
    });
    this.root.querySelector('[data-r="retry"]')?.addEventListener('click', () => this.cb.onRestart());
    this.root.querySelector('[data-r="lobby"]')?.addEventListener('click', () => this.cb.onReturnToLobby());
    void settings;
    void progress;
  }

  public dispose(): void {
    this.clearRefs();
    this.styleEl.remove();
    this.root.remove();
  }
}
