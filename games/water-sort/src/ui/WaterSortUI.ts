import {
  injectGameUiKitStyles,
  renderConfirmModalHtml,
  renderInstructionsModalHtml,
  renderStarSvg,
  renderTrophySvg,
  type GameInstructionSpec,
} from '@playgrid/game-sdk';
import { TOTAL_LEVELS, getLevelDifficultySpec } from '../engine/WaterSortPuzzle.js';
import type {
  VictorySummary,
  WaterDifficulty,
  WaterSortHudState,
  WaterSortProgressState,
  WaterSortSettings,
} from '../types.js';

export interface WaterSortUICallbacks {
  onPlayLevel: (level: number) => void;
  onUndo: () => void;
  onRestart: () => void;
  onHint: () => void;
  onAddExtraTube: () => void;
  onPause: () => void;
  onResume: () => void;
  onOpenMenu: () => void;
  onToggleMute: () => void;
  onUpdateSettings: (patch: Partial<WaterSortSettings>) => void;
}

const WATER_SORT_INSTRUCTIONS: GameInstructionSpec = {
  gameTitle: 'Water Sort Puzzle 3D',
  subtitle: 'Borosilicate 3D Liquid Sorting',
  objective: 'Pour coloured liquids between 3D glass tubes until every non-empty tube holds 4 units of one matching colour.',
  controls: [
    { action: 'Select / Pour Tube', keys: ['Click', 'Tap'] },
    { action: 'Undo Last Pour', keys: ['Z', 'U'] },
    { action: 'Show Solver Hint', keys: ['H'] },
    { action: 'Restart Level', keys: ['R'] },
    { action: 'Pause / Menu', keys: ['Esc'] },
  ],
  howToPlay: [
    'Click or tap a glass tube to lift it, then tap a destination tube to pour.',
    'You can pour only into an empty tube or onto matching top liquid with enough space.',
    'Use Undo, Hint, or +1 Tube if you want to explore a new strategy.',
  ],
  scoringRules: [
    'Earn up to 3 Stars by solving within the Par Move count.',
    'Clearing levels awards Alchemist Crystals you can spend on temporary extra sorting tubes.',
  ],
  specialMechanics: [
    '120 solver-verified solvable levels spanning Easy, Medium, Hard, and Expert tiers.',
    'Contiguous matching top layers pour together smoothly whenever space permits.',
  ],
};

const STYLES = `
  @keyframes wsPop {
    0% { opacity: 0; transform: translateY(6px) scale(0.95); }
    100% { opacity: 1; transform: translateY(0) scale(1); }
  }
  .ws-pop { animation: wsPop 180ms cubic-bezier(0.22, 1, 0.36, 1); }
  .ws-btn {
    transition: transform 130ms ease, background 130ms ease, border-color 130ms ease, opacity 130ms ease;
    cursor: pointer;
  }
  .ws-btn:hover:not(:disabled) { transform: translateY(-2px); }
  .ws-btn:active:not(:disabled) { transform: translateY(0); }
  .ws-btn:disabled { opacity: 0.45; cursor: not-allowed; }
  @media (max-width: 640px) {
    .ws-pad { padding: 10px 10px !important; }
    .ws-act-btn { padding: 9px 11px !important; font-size: 11px !important; }
    .ws-lv-grid { grid-template-columns: repeat(4, 1fr) !important; }
  }
`;

const DIFF_META: Record<WaterDifficulty, { label: string; color: string }> = {
  easy: { label: 'EASY', color: '#34D399' },
  medium: { label: 'MEDIUM', color: '#38BDF8' },
  hard: { label: 'HARD', color: '#F59E0B' },
  expert: { label: 'EXPERT', color: '#F472B6' },
};

export class WaterSortUI {
  private root: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private levelFilter: 'all' | WaterDifficulty = 'all';
  private levelPage = 0;
  private showLevelSelect = false;
  private showSettings = false;
  private showInstructions = false;
  private confirmRestart = false;

  // Live HUD elements
  private movesEl: HTMLElement | null = null;
  private undoBtnEl: HTMLButtonElement | null = null;
  private restartBtnEl: HTMLButtonElement | null = null;
  private hintBtnEl: HTMLButtonElement | null = null;
  private extraBtnEl: HTMLButtonElement | null = null;
  private toastEl: HTMLElement | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private progressEl: HTMLElement | null = null;
  private crystalsEl: HTMLElement | null = null;
  private muteBtnEl: HTMLButtonElement | null = null;

  constructor(private container: HTMLElement, private cb: WaterSortUICallbacks) {
    injectGameUiKitStyles();
    this.styleEl = document.createElement('style');
    this.styleEl.textContent = STYLES;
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
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = null;
    this.movesEl = null;
    this.undoBtnEl = null;
    this.restartBtnEl = null;
    this.hintBtnEl = null;
    this.extraBtnEl = null;
    this.toastEl = null;
    this.progressEl = null;
    this.crystalsEl = null;
    this.muteBtnEl = null;
  }

  public showToast(msg: string, tone: 'info' | 'warn' | 'good' = 'info'): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.style.display = 'inline-block';
    this.toastEl.style.borderColor =
      tone === 'warn' ? 'rgba(244,63,94,0.55)' : tone === 'good' ? 'rgba(52,211,153,0.55)' : 'rgba(56,189,248,0.55)';
    this.toastEl.style.color =
      tone === 'warn' ? '#FDA4AF' : tone === 'good' ? '#6EE7B7' : '#BAE6FD';
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.toastEl) this.toastEl.style.display = 'none';
    }, 1800);
  }

  public renderStartMenu(progress: WaterSortProgressState, settings: WaterSortSettings): void {
    this.clearRefs();

    if (this.showSettings) {
      this.root.style.pointerEvents = 'auto';
      this.renderSettingsModal(settings, () => {
        this.showSettings = false;
        this.renderStartMenu(progress, settings);
      });
      return;
    }

    if (this.showInstructions) {
      this.root.style.pointerEvents = 'auto';
      this.root.innerHTML = renderInstructionsModalHtml(WATER_SORT_INSTRUCTIONS, {
        accentHex: '#38BDF8',
        secondaryHex: '#8B5CF6',
        radiusPx: 20,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.showInstructions = false;
        this.renderStartMenu(progress, settings);
      });
      return;
    }

    if (this.showLevelSelect) {
      this.root.style.pointerEvents = 'auto';
      this.renderLevelSelectModal(progress, settings);
      return;
    }

    this.root.style.pointerEvents = 'none';
    const nextLv = Math.min(TOTAL_LEVELS, Math.max(1, progress.unlockedLevel));
    const totalStars = Object.values(progress.levels).reduce((acc, r) => acc + (r?.stars ?? 0), 0);

    this.root.innerHTML = `
      <div class="ws-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:18px 22px;background:linear-gradient(180deg, rgba(6,10,22,0.52) 0%, rgba(6,10,22,0) 24%, rgba(6,10,22,0) 68%, rgba(6,10,22,0.78) 100%);">
        <!-- Top Bar -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="pointer-events:auto;display:flex;align-items:center;gap:8px;">
            <span style="padding:6px 12px;border-radius:999px;background:rgba(8,14,32,0.76);backdrop-filter:blur(10px);border:1px solid rgba(56,189,248,0.35);font-size:12px;font-weight:900;color:#7DD3FC;">&#9733; ${totalStars} Stars</span>
            <span style="padding:6px 12px;border-radius:999px;background:rgba(8,14,32,0.76);backdrop-filter:blur(10px);border:1px solid rgba(167,139,250,0.38);font-size:12px;font-weight:900;color:#DDD6FE;">${progress.crystals} Crystals</span>
          </div>

          <div style="pointer-events:auto;display:flex;align-items:center;gap:8px;">
            <button type="button" data-act="help" class="ws-btn" style="padding:7px 12px;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(8,14,32,0.78);color:#E2E8F0;font-size:12px;font-weight:800;">?</button>
            <button type="button" data-act="settings" class="ws-btn" style="padding:7px 14px;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(8,14,32,0.78);color:#E2E8F0;font-size:12px;font-weight:800;">Sound &amp; Quality</button>
          </div>
        </div>

        <!-- Bottom Action Dock leaving 3D Glass Tubes Open -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;">
          <div>
            <div style="font-size:11px;font-weight:900;letter-spacing:0.22em;color:#38BDF8;text-transform:uppercase;">3D BOROSILICATE ALCHEMY</div>
            <h1 style="margin:2px 0 0;font-size:clamp(28px, 4vw, 44px);font-weight:900;letter-spacing:-0.02em;color:#FFFFFF;text-shadow:0 6px 24px rgba(0,0,0,0.7);">
              WATER SORT PUZZLE 3D
            </h1>
          </div>

          <div style="pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px;">
            <button type="button" data-act="play" class="ws-btn" style="padding:13px 34px;border-radius:16px;border:1px solid rgba(125,211,252,0.65);background:linear-gradient(135deg,#0EA5E9,#6366F1);color:#FFFFFF;font-size:16px;font-weight:900;letter-spacing:0.05em;box-shadow:0 12px 30px rgba(14,165,233,0.4);">
              &#9654; PLAY LEVEL ${nextLv}
            </button>
            <button type="button" data-act="levels" class="ws-btn" style="padding:13px 22px;border-radius:16px;border:1px solid rgba(148,163,184,0.38);background:rgba(9,16,34,0.84);backdrop-filter:blur(12px);color:#F1F5F9;font-size:14px;font-weight:900;">
              LEVELS (1–${TOTAL_LEVELS})
            </button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-act="play"]')?.addEventListener('click', () => this.cb.onPlayLevel(nextLv));
    this.root.querySelector('[data-act="levels"]')?.addEventListener('click', () => {
      this.showLevelSelect = true;
      this.levelPage = Math.floor((nextLv - 1) / 20);
      this.renderStartMenu(progress, settings);
    });
    this.root.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      this.showSettings = true;
      this.renderStartMenu(progress, settings);
    });
    this.root.querySelector('[data-act="help"]')?.addEventListener('click', () => {
      this.showInstructions = true;
      this.renderStartMenu(progress, settings);
    });
  }

  private renderLevelSelectModal(progress: WaterSortProgressState, settings: WaterSortSettings): void {
    const allIds = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1).filter((lv) => {
      if (this.levelFilter === 'all') return true;
      return getLevelDifficultySpec(lv).difficulty === this.levelFilter;
    });

    const pageSize = 20;
    const totalPages = Math.max(1, Math.ceil(allIds.length / pageSize));
    const safePage = Math.max(0, Math.min(totalPages - 1, this.levelPage));
    this.levelPage = safePage;
    const slice = allIds.slice(safePage * pageSize, (safePage + 1) * pageSize);

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Select Level">
        <div class="pg-modal" style="max-width:620px;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(56,189,248,0.4);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div>
              <div style="font-size:10px;font-weight:800;letter-spacing:0.16em;color:#38BDF8;text-transform:uppercase;">120 Verified Puzzles</div>
              <div style="font-size:20px;font-weight:900;color:#FFF;">Select Level</div>
            </div>
            <button type="button" data-close="1" class="pg-btn pg-btn-secondary" style="padding:6px 14px;font-size:12px;">Back</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${(['all', 'easy', 'medium', 'hard', 'expert'] as const)
              .map(
                (f) =>
                  `<button type="button" data-filter="${f}" class="ws-btn" style="padding:5px 12px;border-radius:999px;border:1px solid ${
                    this.levelFilter === f ? '#38BDF8' : 'rgba(148,163,184,0.28)'
                  };background:${
                    this.levelFilter === f ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.8)'
                  };color:${this.levelFilter === f ? '#FFFFFF' : '#94A3B8'};font-size:11px;font-weight:800;text-transform:uppercase;">${f}</button>`
              )
              .join('')}
          </div>

          <div class="ws-lv-grid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;">
            ${slice
              .map((lv) => {
                const unlocked = lv <= progress.unlockedLevel;
                const rec = progress.levels[lv];
                const stars = rec?.stars ?? 0;
                const diff = getLevelDifficultySpec(lv).difficulty;
                const accent = DIFF_META[diff].color;
                return `
                  <button ${unlocked ? '' : 'disabled'} data-lv="${lv}" class="ws-btn" style="padding:9px 6px;border-radius:12px;border:1px solid ${
                    unlocked ? `${accent}55` : 'rgba(100,116,139,0.24)'
                  };background:${unlocked ? 'rgba(15,23,42,0.92)' : 'rgba(9,13,24,0.65)'};color:${
                    unlocked ? '#FFF' : '#64748B'
                  };display:flex;flex-direction:column;align-items:center;gap:2px;">
                    <span style="font-size:15px;font-weight:900;">${lv}</span>
                    <span style="font-size:10px;color:#FBBF24;letter-spacing:1px;">${
                      unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : 'LOCK'
                    }</span>
                  </button>
                `;
              })
              .join('')}
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;">
            <button type="button" data-page="-1" ${safePage === 0 ? 'disabled' : ''} class="pg-btn pg-btn-secondary" style="padding:6px 14px;font-size:12px;">&#9664; Prev</button>
            <span style="font-size:12px;font-weight:800;color:#94A3B8;">Page ${safePage + 1} / ${totalPages}</span>
            <button type="button" data-page="1" ${safePage >= totalPages - 1 ? 'disabled' : ''} class="pg-btn pg-btn-secondary" style="padding:6px 14px;font-size:12px;">Next &#9654;</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-close]')?.addEventListener('click', () => {
      this.showLevelSelect = false;
      this.renderStartMenu(progress, settings);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.levelFilter = btn.dataset.filter as 'all' | WaterDifficulty;
        this.levelPage = 0;
        this.renderLevelSelectModal(progress, settings);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.levelPage += Number(btn.dataset.page ?? 0);
        this.renderLevelSelectModal(progress, settings);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-lv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lv = Number(btn.dataset.lv ?? 1);
        this.showLevelSelect = false;
        this.cb.onPlayLevel(lv);
      });
    });
  }

  private renderSettingsModal(settings: WaterSortSettings, onClose: () => void): void {
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Sound and Graphics Settings">
        <div class="pg-modal" style="max-width:420px;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(56,189,248,0.4);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div>
              <div style="font-size:10px;font-weight:800;letter-spacing:0.15em;color:#38BDF8;text-transform:uppercase;">Water Sort 3D</div>
              <div style="font-size:19px;font-weight:900;">Sound &amp; 3D Graphics</div>
            </div>
            <button type="button" data-close="1" class="pg-btn pg-btn-secondary" style="padding:6px 12px;font-size:12px;">Done</button>
          </div>

          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Sound Effects (SFX)</span>
            <input type="checkbox" data-sfx="1" ${settings.sfxEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#38BDF8;" />
          </label>

          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#CBD5E1;">
            <span>Volume (<span data-vol-txt="1">${Math.round(settings.sfxVolume * 100)}</span>%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-vol="1" style="accent-color:#38BDF8;" />
          </label>

          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:12px;font-weight:700;color:#CBD5E1;">Glass &amp; Shadow Quality</span>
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
    this.root.querySelector('[data-close]')?.addEventListener('click', onClose);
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
        const q = btn.dataset.gfx as WaterSortSettings['graphicsQuality'];
        this.cb.onUpdateSettings({ graphicsQuality: q });
        this.renderSettingsModal({ ...settings, graphicsQuality: q }, onClose);
      });
    });
  }

  public mountGameplayHud(snap: WaterSortHudState, muted: boolean): void {
    this.clearRefs();
    this.root.style.pointerEvents = 'none';
    const dm = DIFF_META[snap.difficulty];

    this.root.innerHTML = `
      <div class="ws-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:14px 18px;">
        <!-- TOP HUD -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;width:100%;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
            <!-- Left: Level & Tier -->
            <div style="display:flex;align-items:center;gap:8px;padding:7px 13px;border-radius:14px;background:rgba(7,12,26,0.76);backdrop-filter:blur(10px);border:1px solid ${dm.color}44;">
              <span style="font-size:13px;font-weight:900;color:#FFF;">LEVEL ${snap.level}</span>
              <span style="padding:2px 7px;border-radius:999px;background:${dm.color}22;color:${dm.color};font-size:10px;font-weight:900;">${dm.label}</span>
            </div>

            <!-- Center: Moves & Completed Tubes -->
            <div style="display:flex;align-items:center;gap:12px;padding:7px 16px;border-radius:14px;background:rgba(7,12,26,0.8);backdrop-filter:blur(10px);border:1px solid rgba(56,189,248,0.32);">
              <span style="font-size:12px;font-weight:800;color:#94A3B8;">MOVES <strong data-ws="moves" style="color:#FFF;font-size:14px;">${snap.moves}</strong> <span style="color:#64748B;">/ ${snap.parMoves}</span></span>
              <span style="width:1px;height:14px;background:rgba(148,163,184,0.28);"></span>
              <span style="font-size:12px;font-weight:800;color:#94A3B8;">SORTED <strong data-ws="prog" style="color:#34D399;font-size:13px;">${snap.completedTubes}/${snap.totalColorTubes}</strong></span>
            </div>

            <!-- Right: Crystals · Sound · Pause -->
            <div style="display:flex;align-items:center;gap:6px;pointer-events:auto;">
              <span style="padding:7px 11px;border-radius:12px;background:rgba(7,12,26,0.78);backdrop-filter:blur(10px);border:1px solid rgba(167,139,250,0.35);font-size:12px;font-weight:900;color:#DDD6FE;">
                <span data-ws="crystals">${snap.crystals}</span> C
              </span>
              <button type="button" data-ws-mute="1" class="ws-btn" style="padding:7px 10px;border-radius:12px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,26,0.82);color:#E2E8F0;font-size:11px;font-weight:800;">${muted ? 'SFX OFF' : 'SFX ON'}</button>
              <button type="button" data-ws-pause="1" class="ws-btn" style="padding:7px 12px;border-radius:12px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,26,0.84);color:#FFF;font-size:12px;font-weight:900;">II</button>
            </div>
          </div>

          <div data-ws="toast" class="ws-pop" style="display:none;padding:6px 15px;border-radius:999px;background:rgba(7,12,26,0.9);border:1px solid rgba(56,189,248,0.5);font-size:12px;font-weight:800;"></div>
        </div>

        <!-- BOTTOM ACTION BAR -->
        <div style="display:flex;justify-content:center;pointer-events:auto;">
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;padding:8px 12px;border-radius:18px;background:rgba(7,12,26,0.8);backdrop-filter:blur(12px);border:1px solid rgba(148,163,184,0.22);">
            <button type="button" data-ws-undo="1" class="ws-btn ws-act-btn" style="padding:9px 15px;border-radius:12px;border:1px solid rgba(56,189,248,0.38);background:rgba(15,23,42,0.9);color:#BAE6FD;font-size:12px;font-weight:900;">Undo (${snap.undoCount})</button>
            <button type="button" data-ws-restart="1" class="ws-btn ws-act-btn" style="padding:9px 15px;border-radius:12px;border:1px solid rgba(148,163,184,0.3);background:rgba(15,23,42,0.9);color:#E2E8F0;font-size:12px;font-weight:900;">Restart</button>
            <button type="button" data-ws-hint="1" class="ws-btn ws-act-btn" style="padding:9px 15px;border-radius:12px;border:1px solid rgba(251,191,36,0.45);background:rgba(30,22,12,0.9);color:#FDE68A;font-size:12px;font-weight:900;">Hint</button>
            <button type="button" data-ws-extra="1" class="ws-btn ws-act-btn" style="padding:9px 15px;border-radius:12px;border:1px solid rgba(167,139,250,0.45);background:rgba(20,14,42,0.9);color:#E9D5FF;font-size:12px;font-weight:900;">+1 Tube (${snap.extraTubeCost}C)</button>
          </div>
        </div>
      </div>
    `;

    this.movesEl = this.root.querySelector('[data-ws="moves"]');
    this.progressEl = this.root.querySelector('[data-ws="prog"]');
    this.crystalsEl = this.root.querySelector('[data-ws="crystals"]');
    this.toastEl = this.root.querySelector('[data-ws="toast"]');
    this.muteBtnEl = this.root.querySelector('[data-ws-mute="1"]');
    this.undoBtnEl = this.root.querySelector('[data-ws-undo="1"]');
    this.restartBtnEl = this.root.querySelector('[data-ws-restart="1"]');
    this.hintBtnEl = this.root.querySelector('[data-ws-hint="1"]');
    this.extraBtnEl = this.root.querySelector('[data-ws-extra="1"]');

    this.undoBtnEl?.addEventListener('click', () => this.cb.onUndo());
    this.restartBtnEl?.addEventListener('click', () => this.cb.onRestart());
    this.hintBtnEl?.addEventListener('click', () => this.cb.onHint());
    this.extraBtnEl?.addEventListener('click', () => this.cb.onAddExtraTube());
    this.muteBtnEl?.addEventListener('click', () => this.cb.onToggleMute());
    this.root.querySelector('[data-ws-pause="1"]')?.addEventListener('click', () => this.cb.onPause());

    this.updateGameplayHud(snap, muted);
  }

  public updateGameplayHud(snap: WaterSortHudState, muted: boolean): void {
    if (!this.movesEl) return;
    this.movesEl.textContent = String(snap.moves);
    if (this.progressEl) this.progressEl.textContent = `${snap.completedTubes}/${snap.totalColorTubes}`;
    if (this.crystalsEl) this.crystalsEl.textContent = String(snap.crystals);
    if (this.muteBtnEl) {
      this.muteBtnEl.textContent = muted ? 'SFX OFF' : 'SFX ON';
      this.muteBtnEl.style.color = muted ? '#94A3B8' : '#34D399';
    }
    if (this.undoBtnEl) {
      this.undoBtnEl.textContent = `Undo (${snap.undoCount})`;
      this.undoBtnEl.disabled = snap.isAnimating || snap.undoCount === 0;
    }
    if (this.restartBtnEl) {
      this.restartBtnEl.disabled = snap.isAnimating;
    }
    if (this.hintBtnEl) {
      this.hintBtnEl.disabled = snap.isAnimating;
    }
    if (this.extraBtnEl) {
      this.extraBtnEl.disabled = snap.isAnimating || !snap.canAddExtraTube || snap.crystals < snap.extraTubeCost;
      this.extraBtnEl.textContent = snap.canAddExtraTube ? `+1 Tube (${snap.extraTubeCost}C)` : '+1 Tube Used';
    }
  }

  public renderPause(level: number, settings: WaterSortSettings): void {
    this.clearRefs();
    this.root.style.pointerEvents = 'auto';

    if (this.showSettings) {
      this.renderSettingsModal(settings, () => {
        this.showSettings = false;
        this.renderPause(level, settings);
      });
      return;
    }

    if (this.showInstructions) {
      this.root.innerHTML = renderInstructionsModalHtml(WATER_SORT_INSTRUCTIONS, {
        accentHex: '#38BDF8',
        secondaryHex: '#8B5CF6',
        radiusPx: 20,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.showInstructions = false;
        this.renderPause(level, settings);
      });
      return;
    }

    if (this.confirmRestart) {
      this.root.innerHTML = renderConfirmModalHtml({
        title: 'Restart Level?',
        message: 'Current moves in this puzzle will reset cleanly.',
        confirmLabel: 'Restart',
        accentHex: '#38BDF8',
      });
      this.root.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
        this.confirmRestart = false;
        this.renderPause(level, settings);
      });
      this.root.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
        this.confirmRestart = false;
        this.cb.onRestart();
      });
      return;
    }

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div class="pg-modal" style="max-width:370px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(56,189,248,0.42);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.16em;color:#38BDF8;text-transform:uppercase;">Level ${level}</div>
          <h2 style="margin:0;font-size:24px;font-weight:900;">Puzzle Paused</h2>
          <button type="button" data-p="resume" class="pg-btn pg-btn-primary">Resume</button>
          <button type="button" data-p="restart" class="pg-btn pg-btn-secondary">Restart Level</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" data-p="settings" class="pg-btn pg-btn-secondary" style="font-size:12px;">Sound</button>
            <button type="button" data-p="help" class="pg-btn pg-btn-secondary" style="font-size:12px;">How to Play</button>
          </div>
          <button type="button" data-p="lobby" class="pg-btn pg-btn-ghost">Return to Lobby</button>
        </div>
      </div>
    `;

    this.root.querySelector('[data-p="resume"]')?.addEventListener('click', () => this.cb.onResume());
    this.root.querySelector('[data-p="restart"]')?.addEventListener('click', () => {
      this.confirmRestart = true;
      this.renderPause(level, settings);
    });
    this.root.querySelector('[data-p="settings"]')?.addEventListener('click', () => {
      this.showSettings = true;
      this.renderPause(level, settings);
    });
    this.root.querySelector('[data-p="help"]')?.addEventListener('click', () => {
      this.showInstructions = true;
      this.renderPause(level, settings);
    });
    this.root.querySelector('[data-p="lobby"]')?.addEventListener('click', () => this.cb.onOpenMenu());
  }

  public renderVictory(summary: VictorySummary, progress: WaterSortProgressState, settings: WaterSortSettings): void {
    this.clearRefs();
    this.root.style.pointerEvents = 'auto';
    const hasNext = summary.level < TOTAL_LEVELS;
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
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Level Cleared">
        <div class="pg-modal" style="max-width:440px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(56,189,248,0.48);display:flex;flex-direction:column;gap:14px;">
          <div>
            <div class="pg-trophy-float">${renderTrophySvg('#38BDF8', 56)}</div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.16em;color:#34D399;text-transform:uppercase;">LEVEL ${summary.level} SORTED</div>
            <h2 style="margin:3px 0;font-size:26px;font-weight:900;color:#FFF;">Puzzle Complete!</h2>
            ${
              summary.nextLevelUnlocked
                ? `<div style="display:inline-block;margin-top:4px;padding:3px 12px;border-radius:999px;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.45);color:#6EE7B7;font-size:11px;font-weight:800;">Level ${summary.nextLevelUnlocked} Unlocked</div>`
                : ''
            }
          </div>

          <div style="display:flex;justify-content:center;gap:10px;">${starsHtml}</div>

          <div class="pg-stat-grid" style="grid-template-columns:repeat(3,1fr);">
            <div class="pg-stat-box">
              <div class="pg-stat-label">Moves Used</div>
              <div class="pg-stat-val" style="color:#FFF;">${summary.moves}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Par Target</div>
              <div class="pg-stat-val" style="color:#7DD3FC;">${summary.parMoves}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Reward</div>
              <div class="pg-stat-val" style="color:#DDD6FE;">+${summary.crystalsEarned} C</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${
              hasNext
                ? `<button type="button" data-v="next" class="pg-btn pg-btn-primary" style="flex:1;min-width:140px;--pg-accent:#10B981;--pg-accent-dark:#059669;">Next Level &rarr;</button>`
                : ''
            }
            <button type="button" data-v="replay" class="pg-btn ${hasNext ? 'pg-btn-secondary' : 'pg-btn-primary'}" style="flex:1;">Replay</button>
            <button type="button" data-v="levels" class="pg-btn pg-btn-ghost" style="flex:1;">Levels</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-v="next"]')?.addEventListener('click', () => {
      this.cb.onPlayLevel(summary.level + 1);
    });
    this.root.querySelector('[data-v="replay"]')?.addEventListener('click', () => {
      this.cb.onPlayLevel(summary.level);
    });
    this.root.querySelector('[data-v="levels"]')?.addEventListener('click', () => {
      this.showLevelSelect = true;
      this.levelPage = Math.floor((summary.level - 1) / 20);
      this.renderStartMenu(progress, settings);
    });
  }

  public dispose(): void {
    this.clearRefs();
    this.styleEl.remove();
    this.root.remove();
  }
}
