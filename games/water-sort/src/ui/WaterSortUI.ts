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
  subtitle: 'Luxury Glass Liquid Sorting',
  objective: 'Sort coloured liquids across the glass bottles until each non-empty bottle holds 4 matching units.',
  controls: [
    { action: 'Select / Pour Bottle', keys: ['Click', 'Tap'] },
    { action: 'Undo Move', keys: ['Z', 'U'] },
    { action: 'Hint', keys: ['H'] },
    { action: 'Restart Level', keys: ['R'] },
    { action: 'Pause', keys: ['Esc'] },
  ],
  howToPlay: [
    'Tap a bottle to lift it, then tap a destination bottle to pour.',
    'Liquids pour only into an empty bottle or onto the same colour with free capacity.',
    'Use Undo, Hint, or Extra Bottle whenever you want to rethink a sequence.',
  ],
  scoringRules: [
    'Earn 1 to 3 Stars by solving near the Par move count.',
    'Completed levels grant Crystals to unlock extra sorting bottles.',
  ],
  specialMechanics: [
    '120 solver-verified puzzles across Easy, Medium, Hard, and Expert tiers.',
    'Matching contiguous top layers pour together in one fluid stream.',
  ],
};

function iconDifficulty(diff: WaterDifficulty): string {
  const bars = diff === 'easy' ? 1 : diff === 'medium' ? 2 : diff === 'hard' ? 3 : 4;
  const color = DIFF_META[diff].color;
  return `<svg viewBox="0 0 18 16" width="14" height="13" aria-hidden="true" style="flex-shrink:0;">
    ${[0, 1, 2, 3]
      .map((i) => {
        const active = i < bars;
        const h = 3.5 + i * 2.8;
        const y = 14.5 - h;
        return `<rect x="${1 + i * 4.2}" y="${y}" width="2.8" height="${h}" rx="1.2" fill="${
          active ? color : 'rgba(148,163,184,0.22)'
        }" />`;
      })
      .join('')}
  </svg>`;
}

function iconTubeProgress(): string {
  return `<svg viewBox="0 0 16 20" width="13" height="16" aria-hidden="true" style="flex-shrink:0;">
    <rect x="4" y="2" width="8" height="16" rx="4" fill="none" stroke="#94A3B8" stroke-width="1.5"/>
    <rect x="5.4" y="9" width="5.2" height="7.5" rx="2.6" fill="#38BDF8"/>
    <path d="M2.8 3.2 H13.2" stroke="#CBD5E1" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}

function iconCrystal(): string {
  return `<svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true" style="flex-shrink:0;">
    <polygon points="9,1.5 15.5,7.2 9,16.5 2.5,7.2" fill="#38BDF8" fill-opacity="0.85" stroke="#BAE6FD" stroke-width="1.1"/>
  </svg>`;
}

function iconUndo(): string {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M8.5 7.5 L4 11.5 L8.5 15.5" fill="none" stroke="#E2E8F0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M4.8 11.5 H14.5 C17.8 11.5 20 13.7 20 16.5 C20 18 19.2 19 18 19.5" fill="none" stroke="#E2E8F0" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function iconRestart(): string {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M19.2 12 A7.2 7.2 0 1 1 17 6.8" fill="none" stroke="#E2E8F0" stroke-width="2" stroke-linecap="round"/>
    <polygon points="19.5,3.8 19.8,8.6 15,8.1" fill="#E2E8F0"/>
  </svg>`;
}

function iconHint(): string {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M12 3.8 C8.7 3.8 6.4 6.2 6.4 9.2 C6.4 11.3 7.5 12.9 8.8 14.1 C9.4 14.7 9.7 15.4 9.8 16.3 H14.2 C14.3 15.4 14.6 14.7 15.2 14.1 C16.5 12.9 17.6 11.3 17.6 9.2 C17.6 6.2 15.3 3.8 12 3.8 Z" fill="none" stroke="#FBBF24" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M9.8 19 H14.2" stroke="#CBD5E1" stroke-width="1.9" stroke-linecap="round"/>
  </svg>`;
}

function iconExtraTube(): string {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <rect x="5.5" y="4.2" width="8.5" height="15.2" rx="4.2" fill="none" stroke="#38BDF8" stroke-width="1.9"/>
    <path d="M4 5.2 H15.5" stroke="#BAE6FD" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M18.2 13 V18.6 M15.4 15.8 H21" stroke="#E2E8F0" stroke-width="1.9" stroke-linecap="round"/>
  </svg>`;
}

function iconPlay(): string {
  return `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
    <polygon points="5.5,3.5 16.5,10 5.5,16.5" fill="#0F172A"/>
  </svg>`;
}

function iconGrid(): string {
  return `<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <rect x="2.5" y="2.5" width="6" height="6" rx="1.5" fill="#94A3B8"/>
    <rect x="11.5" y="2.5" width="6" height="6" rx="1.5" fill="#94A3B8"/>
    <rect x="2.5" y="11.5" width="6" height="6" rx="1.5" fill="#94A3B8"/>
    <rect x="11.5" y="11.5" width="6" height="6" rx="1.5" fill="#38BDF8"/>
  </svg>`;
}

const STYLES = `
  @keyframes wsPop {
    0% { opacity: 0; transform: translateY(5px) scale(0.96); }
    100% { opacity: 1; transform: translateY(0) scale(1); }
  }
  .ws-pop { animation: wsPop 160ms cubic-bezier(0.22, 1, 0.36, 1); }
  .ws-tool-btn {
    transition: transform 130ms ease, background 130ms ease, opacity 130ms ease;
    cursor: pointer;
  }
  .ws-tool-btn:hover:not(:disabled) {
    transform: translateY(-2px);
    background: rgba(30, 41, 59, 0.85) !important;
  }
  .ws-tool-btn:active:not(:disabled) { transform: scale(0.96); }
  .ws-tool-btn:disabled { opacity: 0.35; cursor: not-allowed; }
  @media (max-width: 640px) {
    .ws-pad { padding: 10px 10px !important; }
    .ws-tool-btn { padding: 8px 10px !important; min-width: 58px !important; }
    .ws-lv-grid { grid-template-columns: repeat(4, 1fr) !important; }
  }
`;

const DIFF_META: Record<WaterDifficulty, { label: string; color: string }> = {
  easy: { label: 'Easy', color: '#34D399' },
  medium: { label: 'Medium', color: '#38BDF8' },
  hard: { label: 'Hard', color: '#F59E0B' },
  expert: { label: 'Expert', color: '#F472B6' },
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
  private undoBadgeEl: HTMLElement | null = null;
  private restartBtnEl: HTMLButtonElement | null = null;
  private hintBtnEl: HTMLButtonElement | null = null;
  private extraBtnEl: HTMLButtonElement | null = null;
  private extraCostEl: HTMLElement | null = null;
  private toastEl: HTMLElement | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private progressEl: HTMLElement | null = null;
  private crystalsEl: HTMLElement | null = null;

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
    this.undoBadgeEl = null;
    this.restartBtnEl = null;
    this.hintBtnEl = null;
    this.extraBtnEl = null;
    this.extraCostEl = null;
    this.toastEl = null;
    this.progressEl = null;
    this.crystalsEl = null;
  }

  public showToast(msg: string, tone: 'info' | 'warn' | 'good' = 'info'): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.style.display = 'inline-block';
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
        secondaryHex: '#64748B',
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

    // Clean, minimal studio overlay without competing borders or duplicate header controls
    this.root.innerHTML = `
      <div class="ws-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:16px 20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="display:inline-flex;align-items:center;gap:14px;padding:6px 14px;border-radius:999px;background:rgba(10,15,28,0.55);backdrop-filter:blur(8px);">
            <span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:800;color:#FDE68A;">
              ${renderStarSvg(true, 13)} ${totalStars}
            </span>
            <span style="width:1px;height:12px;background:rgba(148,163,184,0.22);"></span>
            <span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:800;color:#BAE6FD;">
              ${iconCrystal()} ${progress.crystals}
            </span>
          </div>
          <div></div>
        </div>

        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;">
          <div style="pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px;">
            <button type="button" data-act="play" class="ws-tool-btn" style="display:inline-flex;align-items:center;gap:8px;padding:12px 30px;border-radius:14px;border:none;background:#E2E8F0;color:#0F172A;font-size:15px;font-weight:900;letter-spacing:0.02em;box-shadow:0 12px 28px rgba(0,0,0,0.45);">
              ${iconPlay()} Play Level ${nextLv}
            </button>
            <button type="button" data-act="levels" class="ws-tool-btn" style="display:inline-flex;align-items:center;gap:8px;padding:12px 20px;border-radius:14px;border:1px solid rgba(148,163,184,0.22);background:rgba(10,15,28,0.72);backdrop-filter:blur(10px);color:#E2E8F0;font-size:14px;font-weight:800;">
              ${iconGrid()} Levels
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
        <div class="pg-modal" style="max-width:560px;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(148,163,184,0.24);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <span style="font-size:18px;font-weight:900;color:#FFF;">Select Level</span>
            <button type="button" data-close="1" class="pg-btn pg-btn-secondary" style="padding:6px 14px;font-size:12px;">Back</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${(['all', 'easy', 'medium', 'hard', 'expert'] as const)
              .map(
                (f) =>
                  `<button type="button" data-filter="${f}" class="ws-tool-btn" style="padding:5px 12px;border-radius:999px;border:1px solid ${
                    this.levelFilter === f ? 'rgba(56,189,248,0.55)' : 'rgba(148,163,184,0.2)'
                  };background:${
                    this.levelFilter === f ? 'rgba(56,189,248,0.16)' : 'rgba(15,23,42,0.75)'
                  };color:${this.levelFilter === f ? '#FFF' : '#94A3B8'};font-size:11px;font-weight:800;text-transform:uppercase;">${f}</button>`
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
                  <button ${unlocked ? '' : 'disabled'} data-lv="${lv}" class="ws-tool-btn" style="padding:9px 6px;border-radius:12px;border:1px solid ${
                    unlocked ? `${accent}44` : 'rgba(100,116,139,0.18)'
                  };background:${unlocked ? 'rgba(15,23,42,0.88)' : 'rgba(9,13,24,0.5)'};color:${
                    unlocked ? '#FFF' : '#64748B'
                  };display:flex;flex-direction:column;align-items:center;gap:4px;">
                    <span style="font-size:15px;font-weight:900;">${lv}</span>
                    <span style="display:inline-flex;gap:2px;align-items:center;">${
                      unlocked
                        ? [1, 2, 3].map((n) => renderStarSvg(stars >= n, 11)).join('')
                        : `<span style="font-size:9px;font-weight:700;color:#64748B;">LOCKED</span>`
                    }</span>
                  </button>
                `;
              })
              .join('')}
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;">
            <button type="button" data-page="-1" ${safePage === 0 ? 'disabled' : ''} class="pg-btn pg-btn-secondary" style="padding:6px 14px;font-size:12px;">Prev</button>
            <span style="font-size:12px;font-weight:800;color:#94A3B8;">${safePage + 1} / ${totalPages}</span>
            <button type="button" data-page="1" ${safePage >= totalPages - 1 ? 'disabled' : ''} class="pg-btn pg-btn-secondary" style="padding:6px 14px;font-size:12px;">Next</button>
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
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="pg-modal" style="max-width:380px;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(148,163,184,0.24);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:18px;font-weight:900;">Settings</span>
            <button type="button" data-close="1" class="pg-btn pg-btn-secondary" style="padding:6px 12px;font-size:12px;">Done</button>
          </div>

          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Sound Effects</span>
            <input type="checkbox" data-sfx="1" ${settings.sfxEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#38BDF8;" />
          </label>

          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#CBD5E1;">
            <span>Volume (<span data-vol-txt="1">${Math.round(settings.sfxVolume * 100)}</span>%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-vol="1" style="accent-color:#38BDF8;" />
          </label>

          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:12px;font-weight:700;color:#CBD5E1;">Visual Quality</span>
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

  /**
   * Uncluttered single-strip Gameplay HUD + unified 4-action bottom dock.
   * No duplicate Pause / Sound / Settings controls inside the canvas viewport since GameHeader provides them.
   */
  public mountGameplayHud(snap: WaterSortHudState, _muted: boolean): void {
    this.clearRefs();
    this.root.style.pointerEvents = 'none';
    const dm = DIFF_META[snap.difficulty];

    this.root.innerHTML = `
      <div class="ws-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 16px;">
        <!-- Subtle single-pill Gameplay Status Strip -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;">
          <div style="display:inline-flex;align-items:center;gap:14px;padding:6px 16px;border-radius:999px;background:rgba(9,14,26,0.58);backdrop-filter:blur(10px);border:1px solid rgba(148,163,184,0.14);">
            <span title="${dm.label}" style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:#F8FAFC;">
              ${iconDifficulty(snap.difficulty)}
              <span>Level ${snap.level}</span>
            </span>
            <span style="width:1px;height:12px;background:rgba(148,163,184,0.2);"></span>
            <span style="font-size:12px;font-weight:700;color:#94A3B8;">
              Moves <strong data-ws="moves" style="color:#F8FAFC;font-weight:900;">${snap.moves}</strong>
            </span>
            <span style="width:1px;height:12px;background:rgba(148,163,184,0.2);"></span>
            <span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#94A3B8;">
              ${iconTubeProgress()}
              <strong data-ws="prog" style="color:#E2E8F0;font-weight:900;">${snap.completedTubes}/${snap.totalColorTubes}</strong>
            </span>
            <span style="width:1px;height:12px;background:rgba(148,163,184,0.2);"></span>
            <span style="display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:800;color:#BAE6FD;">
              ${iconCrystal()}
              <span data-ws="crystals">${snap.crystals}</span>
            </span>
          </div>

          <div data-ws="toast" class="ws-pop" style="display:none;padding:5px 14px;border-radius:999px;background:rgba(9,14,26,0.85);font-size:12px;font-weight:700;"></div>
        </div>

        <!-- Unified Minimal Bottom Bar: Undo · Restart · Hint · +1 Bottle -->
        <div style="display:flex;justify-content:center;pointer-events:auto;">
          <div style="display:inline-flex;align-items:center;gap:6px;padding:6px 8px;border-radius:16px;background:rgba(9,14,26,0.68);backdrop-filter:blur(12px);border:1px solid rgba(148,163,184,0.16);box-shadow:0 12px 30px rgba(0,0,0,0.4);">
            <button type="button" data-ws-undo="1" class="ws-tool-btn" style="position:relative;min-width:68px;padding:8px 12px;border-radius:11px;border:none;background:rgba(15,23,42,0.72);color:#E2E8F0;display:flex;flex-direction:column;align-items:center;gap:2px;">
              ${iconUndo()}
              <span style="font-size:10px;font-weight:700;letter-spacing:0.02em;">Undo</span>
              <span data-ws="undo-cnt" style="position:absolute;top:4px;right:6px;font-size:9px;font-weight:800;color:#38BDF8;">${snap.undoCount}</span>
            </button>

            <button type="button" data-ws-restart="1" class="ws-tool-btn" style="min-width:68px;padding:8px 12px;border-radius:11px;border:none;background:rgba(15,23,42,0.72);color:#E2E8F0;display:flex;flex-direction:column;align-items:center;gap:2px;">
              ${iconRestart()}
              <span style="font-size:10px;font-weight:700;letter-spacing:0.02em;">Restart</span>
            </button>

            <button type="button" data-ws-hint="1" class="ws-tool-btn" style="min-width:68px;padding:8px 12px;border-radius:11px;border:none;background:rgba(15,23,42,0.72);color:#FDE68A;display:flex;flex-direction:column;align-items:center;gap:2px;">
              ${iconHint()}
              <span style="font-size:10px;font-weight:700;letter-spacing:0.02em;">Hint</span>
            </button>

            <button type="button" data-ws-extra="1" class="ws-tool-btn" style="position:relative;min-width:74px;padding:8px 12px;border-radius:11px;border:none;background:rgba(15,23,42,0.72);color:#BAE6FD;display:flex;flex-direction:column;align-items:center;gap:2px;">
              ${iconExtraTube()}
              <span style="font-size:10px;font-weight:700;letter-spacing:0.02em;">+1 Bottle</span>
              <span data-ws="extra-cost" style="position:absolute;top:4px;right:5px;font-size:9px;font-weight:800;color:#7DD3FC;">${snap.extraTubeCost}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    this.movesEl = this.root.querySelector('[data-ws="moves"]');
    this.progressEl = this.root.querySelector('[data-ws="prog"]');
    this.crystalsEl = this.root.querySelector('[data-ws="crystals"]');
    this.toastEl = this.root.querySelector('[data-ws="toast"]');
    this.undoBtnEl = this.root.querySelector('[data-ws-undo="1"]');
    this.undoBadgeEl = this.root.querySelector('[data-ws="undo-cnt"]');
    this.restartBtnEl = this.root.querySelector('[data-ws-restart="1"]');
    this.hintBtnEl = this.root.querySelector('[data-ws-hint="1"]');
    this.extraBtnEl = this.root.querySelector('[data-ws-extra="1"]');
    this.extraCostEl = this.root.querySelector('[data-ws="extra-cost"]');

    this.undoBtnEl?.addEventListener('click', () => this.cb.onUndo());
    this.restartBtnEl?.addEventListener('click', () => this.cb.onRestart());
    this.hintBtnEl?.addEventListener('click', () => this.cb.onHint());
    this.extraBtnEl?.addEventListener('click', () => this.cb.onAddExtraTube());

    this.updateGameplayHud(snap, _muted);
  }

  public updateGameplayHud(snap: WaterSortHudState, _muted: boolean): void {
    if (!this.movesEl) return;
    this.movesEl.textContent = String(snap.moves);
    if (this.progressEl) this.progressEl.textContent = `${snap.completedTubes}/${snap.totalColorTubes}`;
    if (this.crystalsEl) this.crystalsEl.textContent = String(snap.crystals);
    if (this.undoBadgeEl) {
      this.undoBadgeEl.textContent = String(snap.undoCount);
      this.undoBadgeEl.style.display = snap.undoCount > 0 ? 'inline' : 'none';
    }
    if (this.undoBtnEl) {
      this.undoBtnEl.disabled = snap.isAnimating || snap.undoCount === 0;
    }
    if (this.restartBtnEl) {
      this.restartBtnEl.disabled = snap.isAnimating;
    }
    if (this.hintBtnEl) {
      this.hintBtnEl.disabled = snap.isAnimating;
    }
    if (this.extraCostEl) {
      this.extraCostEl.textContent = snap.canAddExtraTube ? String(snap.extraTubeCost) : '—';
    }
    if (this.extraBtnEl) {
      this.extraBtnEl.disabled = snap.isAnimating || !snap.canAddExtraTube || snap.crystals < snap.extraTubeCost;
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
        secondaryHex: '#64748B',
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
        <div class="pg-modal" style="max-width:340px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(148,163,184,0.24);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:11px;font-weight:800;letter-spacing:0.12em;color:#94A3B8;text-transform:uppercase;">Level ${level}</div>
          <h2 style="margin:0;font-size:22px;font-weight:900;">Paused</h2>
          <button type="button" data-p="resume" class="pg-btn pg-btn-primary">Resume</button>
          <button type="button" data-p="restart" class="pg-btn pg-btn-secondary">Restart Level</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" data-p="settings" class="pg-btn pg-btn-secondary" style="font-size:12px;">Settings</button>
            <button type="button" data-p="help" class="pg-btn pg-btn-secondary" style="font-size:12px;">How to Play</button>
          </div>
          <button type="button" data-p="lobby" class="pg-btn pg-btn-ghost">Main Menu</button>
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
            32
          )}</span>`
      )
      .join('');

    this.root.innerHTML = `
      <div class="pg-backdrop" style="background:rgba(4,8,18,0.48);backdrop-filter:blur(4px);" role="dialog" aria-modal="true" aria-label="Level Cleared">
        <div class="pg-modal" style="max-width:390px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(148,163,184,0.28);display:flex;flex-direction:column;gap:14px;">
          <div>
            <div class="pg-trophy-float">${renderTrophySvg('#38BDF8', 48)}</div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.14em;color:#34D399;text-transform:uppercase;">Level ${summary.level} Complete</div>
            <h2 style="margin:3px 0;font-size:23px;font-weight:900;color:#FFF;">Sorted</h2>
          </div>

          <div style="display:flex;justify-content:center;gap:10px;">${starsHtml}</div>

          <div class="pg-stat-grid" style="grid-template-columns:repeat(3,1fr);">
            <div class="pg-stat-box">
              <div class="pg-stat-label">Moves</div>
              <div class="pg-stat-val" style="color:#FFF;">${summary.moves}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Par</div>
              <div class="pg-stat-val" style="color:#94A3B8;">${summary.parMoves}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Crystals</div>
              <div class="pg-stat-val" style="color:#BAE6FD;">+${summary.crystalsEarned}</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${
              hasNext
                ? `<button type="button" data-v="next" class="pg-btn pg-btn-primary" style="flex:1;min-width:130px;--pg-accent:#10B981;--pg-accent-dark:#059669;">Next Level</button>`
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
