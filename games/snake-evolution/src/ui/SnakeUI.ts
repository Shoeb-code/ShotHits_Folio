import { animateNumberCountUp, injectGameUiKitStyles, renderStarSvg } from '@playgrid/game-sdk';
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
  onRequestRestartConfirm: () => void;
  onReturnToLobby: () => void;
  onDirectionInput: (dir: Direction) => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onUpdateSettings: (patch: Partial<SnakeSettings>) => void;
}

const MODE_DEFS: Array<{ id: SnakeMode; name: string; accent: string }> = [
  { id: 'classic', name: 'Classic', accent: '#20D99A' },
  { id: 'survival', name: 'Survival', accent: '#FFB52E' },
  { id: 'endless', name: 'Endless', accent: '#8FFFCB' },
  { id: 'time_attack', name: 'Time Attack', accent: '#FF5265' },
  { id: 'maze', name: 'Maze', accent: '#A66BFF' },
  { id: 'boss', name: 'Boss', accent: '#FFB52E' },
];

function render3dModeIcon(mode: SnakeMode, size = 28): string {
  switch (mode) {
    case 'classic':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <defs><linearGradient id="snkH" x1="6" y1="6" x2="30" y2="30" gradientUnits="userSpaceOnUse"><stop stop-color="#8FFFCB"/><stop offset="0.55" stop-color="#20D99A"/><stop offset="1" stop-color="#087B60"/></linearGradient></defs>
        <path d="M9 24C7 17 10 9 18 8C26 9 29 17 27 24L22 29H14L9 24Z" fill="url(#snkH)" stroke="#8FFFCB" stroke-width="1.2"/>
        <ellipse cx="13.5" cy="17.5" rx="2.6" ry="3.2" fill="#FFF"/>
        <ellipse cx="22.5" cy="17.5" rx="2.6" ry="3.2" fill="#FFF"/>
        <circle cx="13.8" cy="18" r="1.4" fill="#10182B"/>
        <circle cx="22.2" cy="18" r="1.4" fill="#10182B"/>
        <path d="M18 29V33L16 35M18 33L20 35" stroke="#FF5265" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    case 'survival':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <defs><linearGradient id="shG" x1="6" y1="4" x2="30" y2="32" gradientUnits="userSpaceOnUse"><stop stop-color="#FFD97D"/><stop offset="0.55" stop-color="#FFB52E"/><stop offset="1" stop-color="#9A5B06"/></linearGradient></defs>
        <path d="M18 4L30 9V17.5C30 24.8 24.8 30.2 18 33C11.2 30.2 6 24.8 6 17.5V9L18 4Z" fill="url(#shG)" stroke="#FFE7A6" stroke-width="1.3"/>
        <path d="M18 8L25 11V17.2C25 22 21.8 25.8 18 27.6V8Z" fill="rgba(16,24,43,0.28)"/>
      </svg>`;
    case 'endless':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <defs><linearGradient id="infG" x1="4" y1="10" x2="32" y2="26" gradientUnits="userSpaceOnUse"><stop stop-color="#8FFFCB"/><stop offset="0.5" stop-color="#20D99A"/><stop offset="1" stop-color="#087B60"/></linearGradient></defs>
        <path d="M11 12C7.4 12 4.8 14.7 4.8 18C4.8 21.3 7.4 24 11 24C14.8 24 16.9 20.6 18 18C19.1 15.4 21.2 12 25 12C28.6 12 31.2 14.7 31.2 18C31.2 21.3 28.6 24 25 24C21.2 24 19.1 20.6 18 18C16.9 15.4 14.8 12 11 12Z" stroke="url(#infG)" stroke-width="4.2" stroke-linecap="round"/>
      </svg>`;
    case 'time_attack':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <defs><linearGradient id="clkG" x1="6" y1="8" x2="30" y2="32" gradientUnits="userSpaceOnUse"><stop stop-color="#FF8DA0"/><stop offset="0.55" stop-color="#FF5265"/><stop offset="1" stop-color="#8D182A"/></linearGradient></defs>
        <rect x="14.5" y="4" width="7" height="3.2" rx="1.5" fill="#FFE7EA"/>
        <circle cx="18" cy="20" r="11.5" fill="url(#clkG)" stroke="#FFD1D8" stroke-width="1.3"/>
        <circle cx="18" cy="20" r="8" fill="#172238"/>
        <path d="M18 14.5V20.5L22.2 22.8" stroke="#8FFFCB" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    case 'maze':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <defs><linearGradient id="mzG" x1="5" y1="5" x2="31" y2="31" gradientUnits="userSpaceOnUse"><stop stop-color="#D4B5FF"/><stop offset="0.5" stop-color="#A66BFF"/><stop offset="1" stop-color="#4A2192"/></linearGradient></defs>
        <rect x="5" y="5" width="26" height="26" rx="5" fill="#172238" stroke="url(#mzG)" stroke-width="2.2"/>
        <path d="M12 5V16H20V24M12 24V31M24 11V24H31" stroke="url(#mzG)" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
    case 'boss':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <defs><linearGradient id="crG" x1="6" y1="6" x2="30" y2="30" gradientUnits="userSpaceOnUse"><stop stop-color="#FFE694"/><stop offset="0.55" stop-color="#FFB52E"/><stop offset="1" stop-color="#8C4E00"/></linearGradient></defs>
        <path d="M5 26L7.5 11L14 17.5L18 8L22 17.5L28.5 11L31 26H5Z" fill="url(#crG)" stroke="#FFF0B8" stroke-width="1.2" stroke-linejoin="round"/>
        <rect x="6" y="27" width="24" height="4" rx="2" fill="#8C4E00"/>
        <circle cx="18" cy="20" r="2.2" fill="#FF5265"/>
      </svg>`;
  }
}

function render3dTrophy(size = 52): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 56 56" fill="none" aria-hidden="true">
    <defs><linearGradient id="trG" x1="10" y1="6" x2="46" y2="48" gradientUnits="userSpaceOnUse"><stop stop-color="#FFE89C"/><stop offset="0.5" stop-color="#FFB52E"/><stop offset="1" stop-color="#9A5900"/></linearGradient></defs>
    <path d="M16 10H40V22C40 28.6 34.6 34 28 34C21.4 34 16 28.6 16 22V10Z" fill="url(#trG)" stroke="#FFF2BE" stroke-width="1.5"/>
    <path d="M16 13H10C10 21 12.5 25 16.5 25.5M40 13H46C46 21 43.5 25 39.5 25.5" stroke="#FFB52E" stroke-width="3" stroke-linecap="round"/>
    <rect x="24" y="34" width="8" height="8" rx="1.5" fill="#D48810"/>
    <rect x="17" y="42" width="22" height="6" rx="3" fill="#263653" stroke="#FFB52E" stroke-width="1.2"/>
  </svg>`;
}

function render3dBrokenCrystal(size = 52): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 56 56" fill="none" aria-hidden="true">
    <defs><linearGradient id="crB" x1="10" y1="6" x2="46" y2="50" gradientUnits="userSpaceOnUse"><stop stop-color="#FF9EAA"/><stop offset="0.5" stop-color="#FF5265"/><stop offset="1" stop-color="#8A1426"/></linearGradient></defs>
    <path d="M28 6L46 16V33L28 49L10 33V16L28 6Z" fill="url(#crB)" stroke="#FFC7CF" stroke-width="1.6"/>
    <path d="M21 21L35 35M35 21L21 35" stroke="#10182B" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}

const SNAKE_UI_STYLES = `
  .snk-ui-root * { box-sizing: border-box; }
  .snk-tactile {
    transition: transform 120ms ease, filter 120ms ease, box-shadow 120ms ease;
    cursor: pointer;
  }
  .snk-tactile:hover:not(:disabled) { transform: translateY(-2px); filter: brightness(1.06); }
  .snk-tactile:active:not(:disabled) { transform: translateY(2px); }
  .snk-mode-btn {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px;
    padding: 9px 6px; border-radius: 13px; cursor: pointer;
    background: #10182B; border: 1px solid rgba(143,255,203,0.12);
    box-shadow: 0 3px 0 #09101E;
    transition: transform 130ms ease, background 130ms ease, border-color 130ms ease, box-shadow 130ms ease;
  }
  .snk-mode-btn:hover { transform: translateY(-1px); border-color: rgba(143,255,203,0.34); }
  .snk-mode-btn[data-active="true"] {
    transform: translateY(-3px);
    background: linear-gradient(180deg, rgba(38,54,83,0.96), #172238);
    border-color: var(--m-accent, #20D99A);
    box-shadow: 0 5px 0 #087B60, 0 10px 18px rgba(8,123,96,0.28);
  }
  .snk-play-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 10px;
    padding: 12px 26px; border-radius: 14px; border: none;
    background: linear-gradient(180deg, #20D99A 0%, #16C98B 100%);
    color: #06251C; font-size: 15px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase;
    box-shadow: 0 5px 0 #087B60, 0 12px 24px rgba(22,201,139,0.28);
    cursor: pointer; transition: transform 110ms ease, box-shadow 110ms ease, filter 110ms ease;
  }
  .snk-play-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }
  .snk-play-btn:active { transform: translateY(3px); box-shadow: 0 2px 0 #087B60; }
  .snk-icon-btn {
    width: 34px; height: 34px; border-radius: 10px;
    border: 1px solid rgba(143,255,203,0.16);
    background: rgba(23,34,56,0.9); color: #E2E8F0;
    display: inline-flex; align-items: center; justify-content: center;
    box-shadow: 0 3px 0 #0B1220; cursor: pointer;
    transition: transform 110ms ease, border-color 110ms ease;
  }
  .snk-icon-btn:hover { border-color: rgba(143,255,203,0.45); transform: translateY(-1px); }
  .snk-icon-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 #0B1220; }
  .snk-pill {
    display: inline-flex; align-items: center; gap: 7px;
    padding: 6px 12px; border-radius: 12px;
    background: rgba(23,34,56,0.88); backdrop-filter: blur(8px);
    border: 1px solid rgba(143,255,203,0.16);
    box-shadow: 0 4px 12px rgba(5,10,20,0.4);
  }
  .snk-key {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 22px; height: 22px; padding: 0 5px; border-radius: 6px;
    background: #263653; border: 1px solid rgba(143,255,203,0.22);
    box-shadow: 0 2px 0 #0B1220; color: #8FFFCB;
    font-size: 10px; font-weight: 800; font-family: ui-monospace, monospace;
  }
  .snk-dpad-btn {
    width: 46px; height: 46px; border-radius: 13px;
    border: 1px solid rgba(143,255,203,0.24);
    background: rgba(23,34,56,0.86); color: #F8FAFC;
    font-size: 16px; font-weight: 900;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 3px 0 #0B1220;
    cursor: pointer; touch-action: manipulation;
  }
  .snk-dpad-btn:active { background: #16C98B; color: #06251C; transform: translateY(2px); }
  .snk-modal-card {
    width: 100%; border-radius: 20px; padding: 20px;
    background: linear-gradient(180deg, #1C2944 0%, #172238 100%);
    border: 1px solid rgba(143,255,203,0.22);
    box-shadow: 0 24px 48px rgba(4,8,18,0.72), inset 0 1px 0 rgba(255,255,255,0.08);
    color: #F8FAFC;
  }
  @media (max-width: 720px) {
    .snk-modes-grid { grid-template-columns: repeat(3, 1fr) !important; }
    .snk-lobby-pad { padding: 10px 12px !important; }
    .snk-key-strip { display: none !important; }
  }
`;

export class SnakeUI {
  private root: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private selectedMode: SnakeMode = 'classic';
  private selectedDifficulty: SnakeDifficulty = 'medium';
  private selectedLevel = 1;
  private activeSubModal: 'none' | 'levels' | 'settings' | 'help' | 'restart_confirm' = 'none';
  private cancelScoreAnim: (() => void) | null = null;

  private scoreEl: HTMLElement | null = null;
  private bestEl: HTMLElement | null = null;
  private lenEl: HTMLElement | null = null;
  private progressEl: HTMLElement | null = null;
  private timerEl: HTMLElement | null = null;
  private powersEl: HTMLElement | null = null;
  private bossWrapEl: HTMLElement | null = null;
  private bossFillEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;
  private muteBtnEl: HTMLButtonElement | null = null;
  private toastEl: HTMLElement | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private container: HTMLElement, private cb: SnakeUICallbacks) {
    injectGameUiKitStyles();
    this.styleEl = document.createElement('style');
    this.styleEl.textContent = SNAKE_UI_STYLES;
    container.appendChild(this.styleEl);

    this.root = document.createElement('div');
    this.root.className = 'snk-ui-root';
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

  public hasSubModalOpen(): boolean {
    return this.activeSubModal !== 'none';
  }

  public closeSubModal(level: number, settings: SnakeSettings): void {
    this.activeSubModal = 'none';
    this.renderPause(level, settings);
  }

  public closeLobbySubModal(progress: SnakeProgressState, settings: SnakeSettings): void {
    this.activeSubModal = 'none';
    this.renderStartScreen(progress, settings);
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
    this.timerEl = null;
    this.powersEl = null;
    this.bossWrapEl = null;
    this.bossFillEl = null;
    this.camBtnEl = null;
    this.muteBtnEl = null;
    this.toastEl = null;
  }

  public showToast(msg: string, accent = '#20D99A'): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.style.display = 'inline-block';
    this.toastEl.style.borderColor = accent;
    this.toastEl.style.color = accent;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.toastEl) this.toastEl.style.display = 'none';
    }, 1500);
  }

  public renderStartScreen(progress: SnakeProgressState, settings: SnakeSettings): void {
    this.clearRefs();
    this.selectedLevel = Math.min(TOTAL_SNAKE_LEVELS, Math.max(1, this.selectedLevel || progress.unlockedLevel));

    if (this.activeSubModal === 'settings') {
      this.root.style.pointerEvents = 'auto';
      this.renderSettingsModal(settings, () => {
        this.activeSubModal = 'none';
        this.renderStartScreen(progress, settings);
      });
      return;
    }

    if (this.activeSubModal === 'help') {
      this.root.style.pointerEvents = 'auto';
      this.renderHowToPlayModal(() => {
        this.activeSubModal = 'none';
        this.renderStartScreen(progress, settings);
      });
      return;
    }

    if (this.activeSubModal === 'levels') {
      this.root.style.pointerEvents = 'auto';
      this.renderLevelSelect(progress, settings);
      return;
    }

    this.root.style.pointerEvents = 'none';
    this.root.innerHTML = `
      <div class="snk-lobby-pad" style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:14px 18px;pointer-events:none;">
        <!-- Compact Top Bar -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div class="snk-pill" style="pointer-events:auto;">
            ${render3dModeIcon('classic', 22)}
            <span style="font-size:15px;font-weight:900;letter-spacing:-0.01em;color:#F8FAFC;">Snake Evolution 3D</span>
          </div>

          <div style="pointer-events:auto;display:flex;align-items:center;gap:8px;">
            <div class="snk-pill" title="Best Score">
              ${render3dTrophy(20)}
              <span style="font-size:13px;font-weight:900;color:#FFB52E;">${progress.bestScore.toLocaleString()}</span>
            </div>
            <button type="button" data-act="help" class="snk-icon-btn" aria-label="How to Play" title="How to Play">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 .5c0 1.8-2.5 2-2.5 3.8"/><circle cx="12" cy="17.2" r="1" fill="currentColor"/></svg>
            </button>
            <button type="button" data-act="settings" class="snk-icon-btn" aria-label="Settings" title="Settings">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            </button>
          </div>
        </div>

        <!-- Open center showcases live 3D snake on tabletop board -->

        <!-- Compact Arcade Bottom Console -->
        <div style="pointer-events:auto;width:min(700px,100%);margin:0 auto;display:flex;flex-direction:column;gap:10px;background:rgba(23,34,56,0.92);backdrop-filter:blur(14px);border:1px solid rgba(143,255,203,0.18);border-radius:20px;padding:12px 14px;box-shadow:0 20px 44px rgba(4,8,18,0.62);">
          <div class="snk-modes-grid" style="display:grid;grid-template-columns:repeat(6,1fr);gap:7px;">
            ${MODE_DEFS.map((m) => {
              const sel = this.selectedMode === m.id;
              return `
                <button type="button" data-mode="${m.id}" data-active="${sel}" class="snk-mode-btn" style="--m-accent:${m.accent};">
                  ${render3dModeIcon(m.id, 26)}
                  <span style="font-size:11px;font-weight:800;color:${sel ? '#8FFFCB' : '#CBD5E1'};">${m.name}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${(['easy', 'medium', 'hard'] as const)
                .map((d) => {
                  const sel = this.selectedDifficulty === d;
                  return `<button type="button" data-diff="${d}" class="snk-tactile" style="padding:7px 11px;border-radius:10px;border:1px solid ${
                    sel ? '#20D99A' : 'rgba(143,255,203,0.14)'
                  };background:${sel ? '#263653' : '#10182B'};color:${
                    sel ? '#8FFFCB' : '#94A3B8'
                  };font-size:11px;font-weight:800;text-transform:uppercase;box-shadow:0 2px 0 #09101E;">${d}</button>`;
                })
                .join('')}
              <button type="button" data-act="levels" class="snk-tactile" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(166,107,255,0.4);background:#263653;color:#F8FAFC;font-size:11px;font-weight:800;box-shadow:0 2px 0 #09101E;">LV ${this.selectedLevel} &#9662;</button>
            </div>

            <div class="snk-key-strip" style="display:flex;align-items:center;gap:4px;">
              <span class="snk-key">W</span><span class="snk-key">A</span><span class="snk-key">S</span><span class="snk-key">D</span>
              <span style="color:#64748B;font-size:11px;margin:0 2px;">/</span>
              <span class="snk-key">&larr;&uarr;&darr;&rarr;</span>
            </div>

            <button type="button" data-act="play" class="snk-play-btn" style="min-width:155px;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>
              PLAY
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
      this.activeSubModal = 'levels';
      this.renderStartScreen(progress, settings);
    });
    this.root.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      this.activeSubModal = 'settings';
      this.renderStartScreen(progress, settings);
    });
    this.root.querySelector('[data-act="help"]')?.addEventListener('click', () => {
      this.activeSubModal = 'help';
      this.renderStartScreen(progress, settings);
    });
    this.root.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      this.activeSubModal = 'none';
      this.cb.onStartPlay(this.selectedMode, this.selectedDifficulty, this.selectedLevel);
    });
  }

  private renderLevelSelect(progress: SnakeProgressState, settings: SnakeSettings): void {
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Select Level">
        <div class="snk-modal-card" style="max-width:560px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:10px;">
              ${render3dModeIcon('maze', 28)}
              <span style="font-size:18px;font-weight:900;">Select Level</span>
            </div>
            <button type="button" data-close="1" class="snk-icon-btn" aria-label="Close">✕</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(62px,1fr));gap:8px;max-height:320px;overflow-y:auto;padding-right:4px;">
            ${Array.from({ length: TOTAL_SNAKE_LEVELS }, (_, i) => i + 1)
              .map((lv) => {
                const unlocked = lv <= progress.unlockedLevel;
                const stars = progress.levelStars[lv] ?? 0;
                const sel = lv === this.selectedLevel;
                return `
                  <button ${unlocked ? '' : 'disabled'} data-pick-lv="${lv}" class="snk-tactile" style="padding:8px 4px;border-radius:11px;border:1px solid ${
                    sel ? '#20D99A' : unlocked ? 'rgba(143,255,203,0.2)' : 'rgba(100,116,139,0.16)'
                  };background:${sel ? '#263653' : unlocked ? '#10182B' : 'rgba(16,24,43,0.5)'};color:${
                    unlocked ? '#FFF' : '#475569'
                  };display:flex;flex-direction:column;align-items:center;gap:2px;">
                    <span style="font-size:13px;font-weight:900;">${lv}</span>
                    <span style="font-size:9px;color:#FFB52E;">${unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : '—'}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', () => {
      this.activeSubModal = 'none';
      this.renderStartScreen(progress, settings);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-pick-lv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedLevel = Number(btn.dataset.pickLv ?? 1);
        this.activeSubModal = 'none';
        this.cb.onStartPlay(this.selectedMode, this.selectedDifficulty, this.selectedLevel);
      });
    });
  }

  private renderSettingsModal(settings: SnakeSettings, onClose: () => void): void {
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="snk-modal-card" style="max-width:380px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:18px;font-weight:900;">Settings</span>
            <button type="button" data-close="1" class="snk-icon-btn" aria-label="Close">✕</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:11px;font-weight:800;color:#8FFFCB;text-transform:uppercase;">Camera</span>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;">
              ${(
                [
                  ['isometric', 'Isometric'],
                  ['follow', 'Follow'],
                  ['topdown', 'Top-Down'],
                ] as const
              )
                .map(
                  ([c, label]) =>
                    `<button type="button" data-cam="${c}" class="snk-tactile" style="padding:8px 4px;border-radius:10px;border:1px solid ${
                      settings.cameraStyle === c ? '#20D99A' : 'rgba(143,255,203,0.16)'
                    };background:${settings.cameraStyle === c ? '#263653' : '#10182B'};color:#F8FAFC;font-size:11px;font-weight:800;">${label}</button>`
                )
                .join('')}
            </div>
          </div>

          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Sound Effects</span>
            <input type="checkbox" data-sfx="1" ${settings.sfxEnabled ? 'checked' : ''} style="width:17px;height:17px;accent-color:#16C98B;" />
          </label>

          <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700;color:#CBD5E1;">
            <span>Volume (<span data-vol-txt="1">${Math.round(settings.sfxVolume * 100)}</span>%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-vol="1" style="accent-color:#16C98B;" />
          </label>

          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:11px;font-weight:800;color:#8FFFCB;text-transform:uppercase;">Graphics</span>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;">
              ${(['low', 'medium', 'high'] as const)
                .map(
                  (q) =>
                    `<button type="button" data-gfx="${q}" class="snk-tactile" style="padding:8px;border-radius:10px;border:1px solid ${
                      settings.graphicsQuality === q ? '#20D99A' : 'rgba(143,255,203,0.16)'
                    };background:${settings.graphicsQuality === q ? '#263653' : '#10182B'};color:#F8FAFC;font-size:11px;font-weight:800;text-transform:uppercase;">${q}</button>`
                )
                .join('')}
            </div>
          </div>

          <button type="button" data-done="1" class="snk-play-btn" style="width:100%;">Done</button>
        </div>
      </div>
    `;

    this.root.querySelector('[data-close]')?.addEventListener('click', onClose);
    this.root.querySelector('[data-done]')?.addEventListener('click', onClose);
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

  private renderHowToPlayModal(onClose: () => void): void {
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="How to Play">
        <div class="snk-modal-card" style="max-width:420px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:10px;">
              ${render3dModeIcon('classic', 30)}
              <span style="font-size:18px;font-weight:900;">How to Play</span>
            </div>
            <button type="button" data-close="1" class="snk-icon-btn" aria-label="Close">✕</button>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;">
            <div style="padding:10px;border-radius:12px;background:#10182B;border:1px solid rgba(143,255,203,0.12);display:flex;flex-direction:column;gap:6px;">
              <span style="color:#8FFFCB;font-weight:800;font-size:11px;">STEER</span>
              <div style="display:flex;gap:4px;flex-wrap:wrap;"><span class="snk-key">W A S D</span><span class="snk-key">Arrows</span><span class="snk-key">Swipe</span></div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#10182B;border:1px solid rgba(143,255,203,0.12);display:flex;flex-direction:column;gap:6px;">
              <span style="color:#8FFFCB;font-weight:800;font-size:11px;">SHORTCUTS</span>
              <div style="display:flex;gap:4px;flex-wrap:wrap;"><span class="snk-key">Space</span><span class="snk-key">C</span><span class="snk-key">M</span><span class="snk-key">R</span></div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;font-weight:700;">
            <div style="padding:9px 10px;border-radius:11px;background:#10182B;color:#FFB52E;">Golden Food &bull; Growth &amp; Combo</div>
            <div style="padding:9px 10px;border-radius:11px;background:#10182B;color:#A66BFF;">Power-Ups &bull; Speed, Shield, 2x, Slow, Magnet</div>
          </div>

          <button type="button" data-done="1" class="snk-play-btn" style="width:100%;">Got It</button>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', onClose);
    this.root.querySelector('[data-done]')?.addEventListener('click', onClose);
  }

  public mountGameplayHud(snap: SnakeHudSnapshot, muted: boolean): void {
    this.clearRefs();
    this.activeSubModal = 'none';
    this.root.style.pointerEvents = 'none';

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 14px;pointer-events:none;">
        <!-- Compact Edge HUD Top -->
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;width:100%;">
          <!-- Top-Left: Level + Length -->
          <div class="snk-pill">
            ${render3dModeIcon(snap.mode, 18)}
            <span style="font-size:12px;font-weight:900;color:#8FFFCB;">LV ${snap.level}</span>
            <span style="color:rgba(148,163,184,0.4);">|</span>
            <span data-snk="len" style="font-size:12px;font-weight:900;color:#F8FAFC;">${snap.snakeLength}</span>
          </div>

          <!-- Top-Center: Score + Best + Conditional Timer / Boss -->
          <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
            <div class="snk-pill" style="gap:12px;">
              <span style="display:inline-flex;align-items:center;gap:5px;">
                <span style="width:8px;height:8px;border-radius:99px;background:#FFB52E;"></span>
                <strong data-snk="score" style="font-size:15px;font-weight:900;color:#FFFFFF;">${snap.score}</strong>
              </span>
              <span style="display:inline-flex;align-items:center;gap:4px;">
                ${render3dTrophy(15)}
                <span data-snk="best" style="font-size:12px;font-weight:800;color:#FFB52E;">${snap.bestScore}</span>
              </span>
              <span data-snk="prog" style="font-size:12px;font-weight:900;color:#8FFFCB;"></span>
              <span data-snk="timer" style="display:none;font-size:12px;font-weight:900;color:#FF5265;"></span>
            </div>

            <div data-snk="powers" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;"></div>

            <div data-snk="boss-wrap" style="display:none;align-items:center;gap:8px;padding:4px 12px;border-radius:999px;background:rgba(23,34,56,0.92);border:1px solid rgba(255,82,101,0.5);">
              ${render3dModeIcon('boss', 15)}
              <div style="width:104px;height:6px;border-radius:999px;background:#10182B;overflow:hidden;">
                <div data-snk="boss-fill" style="height:100%;width:100%;background:#FF5265;transition:width 0.18s;"></div>
              </div>
            </div>

            <span data-snk="toast" style="display:none;padding:4px 12px;border-radius:999px;background:rgba(23,34,56,0.95);border:1px solid #20D99A;font-size:11px;font-weight:900;letter-spacing:0.05em;"></span>
          </div>

          <!-- Top-Right: Compact Controls -->
          <div style="pointer-events:auto;display:flex;align-items:center;gap:6px;">
            <button type="button" data-snk-cam="1" class="snk-icon-btn" title="Switch Camera (C)" aria-label="Switch Camera" style="width:auto;padding:0 9px;font-size:10px;font-weight:900;text-transform:uppercase;color:#8FFFCB;">${snap.cameraStyle}</button>
            <button type="button" data-snk-mute="1" class="snk-icon-btn" title="Mute (M)" aria-label="Toggle Sound"></button>
            <button type="button" data-snk-pause="1" class="snk-icon-btn" title="Pause (Space)" aria-label="Pause Game">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
            </button>
          </div>
        </div>

        <!-- Bottom Touch D-Pad (Edge Only) -->
        <div style="display:flex;align-items:flex-end;justify-content:flex-end;pointer-events:none;">
          <div style="pointer-events:auto;display:grid;grid-template-columns:repeat(3,46px);gap:4px;opacity:0.88;">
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
    this.timerEl = this.root.querySelector('[data-snk="timer"]');
    this.powersEl = this.root.querySelector('[data-snk="powers"]');
    this.bossWrapEl = this.root.querySelector('[data-snk="boss-wrap"]');
    this.bossFillEl = this.root.querySelector('[data-snk="boss-fill"]');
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
      this.muteBtnEl.style.color = muted ? '#64748B' : '#20D99A';
      this.muteBtnEl.innerHTML = muted
        ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
        : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
    }

    if (this.progressEl) {
      if (snap.targetFood !== null) {
        this.progressEl.textContent = `${snap.foodCollected}/${snap.targetFood}`;
      } else {
        this.progressEl.textContent = `${snap.foodCollected}`;
      }
    }
    if (this.timerEl) {
      if (snap.modeTimerRemainingSec !== null) {
        this.timerEl.style.display = 'inline';
        this.timerEl.textContent = `${Math.ceil(snap.modeTimerRemainingSec)}s`;
      } else {
        this.timerEl.style.display = 'none';
      }
    }

    if (this.powersEl) {
      const pills: string[] = [];
      const addPill = (label: string, color: string) =>
        pills.push(
          `<span style="padding:3px 9px;border-radius:999px;background:rgba(23,34,56,0.92);border:1px solid ${color};color:${color};font-size:11px;font-weight:900;">${label}</span>`
        );
      if (snap.combo > 1 && snap.comboRemainingSec > 0) addPill(`x${snap.combo}`, '#FFB52E');
      if (snap.speedRushRemainingSec > 0) addPill(`SPD ${Math.ceil(snap.speedRushRemainingSec)}s`, '#8FFFCB');
      if (snap.shieldRemainingSec > 0) addPill(`SHD ${Math.ceil(snap.shieldRemainingSec)}s`, '#20D99A');
      if (snap.multiplierRemainingSec > 0) addPill(`2X ${Math.ceil(snap.multiplierRemainingSec)}s`, '#A66BFF');
      if (snap.slowMoRemainingSec > 0) addPill(`SLO ${Math.ceil(snap.slowMoRemainingSec)}s`, '#A66BFF');
      if (snap.magnetRemainingSec > 0) addPill(`MAG ${Math.ceil(snap.magnetRemainingSec)}s`, '#A66BFF');
      this.powersEl.innerHTML = pills.join('');
    }

    if (this.bossWrapEl && this.bossFillEl) {
      if (snap.bossHp !== null && snap.bossMaxHp) {
        this.bossWrapEl.style.display = 'flex';
        this.bossFillEl.style.width = `${Math.round((snap.bossHp / snap.bossMaxHp) * 100)}%`;
      } else {
        this.bossWrapEl.style.display = 'none';
      }
    }
  }

  public renderRestartConfirm(level: number, settings: SnakeSettings): void {
    this.clearRefs();
    this.activeSubModal = 'restart_confirm';
    this.root.style.pointerEvents = 'auto';
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Restart Run">
        <div class="snk-modal-card" style="max-width:340px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
          ${render3dModeIcon('time_attack', 48)}
          <div>
            <h2 style="margin:0;font-size:21px;font-weight:900;">Restart Run?</h2>
            <p style="margin:4px 0 0;font-size:12px;color:#94A3B8;">Current Level ${level} progress resets.</p>
          </div>
          <button type="button" data-rc="confirm" class="snk-play-btn" style="width:100%;">Restart</button>
          <button type="button" data-rc="cancel" class="snk-tactile" style="width:100%;padding:9px;border-radius:11px;border:1px solid rgba(143,255,203,0.16);background:#10182B;color:#CBD5E1;font-size:13px;font-weight:800;">Cancel</button>
        </div>
      </div>
    `;
    this.root.querySelector('[data-rc="confirm"]')?.addEventListener('click', () => {
      this.activeSubModal = 'none';
      this.cb.onRestart();
    });
    this.root.querySelector('[data-rc="cancel"]')?.addEventListener('click', () => {
      this.activeSubModal = 'none';
      this.renderPause(level, settings);
    });
  }

  public renderPause(level: number, settings: SnakeSettings): void {
    this.clearRefs();
    this.root.style.pointerEvents = 'auto';

    if (this.activeSubModal === 'settings') {
      this.renderSettingsModal(settings, () => {
        this.activeSubModal = 'none';
        this.renderPause(level, settings);
      });
      return;
    }

    if (this.activeSubModal === 'help') {
      this.renderHowToPlayModal(() => {
        this.activeSubModal = 'none';
        this.renderPause(level, settings);
      });
      return;
    }

    if (this.activeSubModal === 'restart_confirm') {
      this.renderRestartConfirm(level, settings);
      return;
    }

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div class="snk-modal-card" style="max-width:340px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px;">
          ${render3dModeIcon('classic', 44)}
          <h2 style="margin:0;font-size:22px;font-weight:900;letter-spacing:0.02em;">PAUSED</h2>
          <button type="button" data-p="resume" class="snk-play-btn" style="width:100%;">Resume</button>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:100%;">
            <button type="button" data-p="restart" class="snk-tactile" style="padding:9px 6px;border-radius:11px;border:1px solid rgba(143,255,203,0.16);background:#10182B;color:#F8FAFC;font-size:12px;font-weight:800;">Restart</button>
            <button type="button" data-p="settings" class="snk-tactile" style="padding:9px 6px;border-radius:11px;border:1px solid rgba(143,255,203,0.16);background:#10182B;color:#F8FAFC;font-size:12px;font-weight:800;">Settings</button>
            <button type="button" data-p="help" class="snk-tactile" style="padding:9px 6px;border-radius:11px;border:1px solid rgba(143,255,203,0.16);background:#10182B;color:#F8FAFC;font-size:12px;font-weight:800;">Help</button>
          </div>
          <button type="button" data-p="lobby" class="snk-tactile" style="width:100%;padding:9px;border-radius:11px;border:1px solid rgba(148,163,184,0.16);background:transparent;color:#94A3B8;font-size:12px;font-weight:800;">Lobby</button>
        </div>
      </div>
    `;

    this.root.querySelector('[data-p="resume"]')?.addEventListener('click', () => this.cb.onResume());
    this.root.querySelector('[data-p="restart"]')?.addEventListener('click', () => this.cb.onRequestRestartConfirm());
    this.root.querySelector('[data-p="settings"]')?.addEventListener('click', () => {
      this.activeSubModal = 'settings';
      this.renderPause(level, settings);
    });
    this.root.querySelector('[data-p="help"]')?.addEventListener('click', () => {
      this.activeSubModal = 'help';
      this.renderPause(level, settings);
    });
    this.root.querySelector('[data-p="lobby"]')?.addEventListener('click', () => this.cb.onReturnToLobby());
  }

  public renderResults(summary: SnakeRunSummary, settings: SnakeSettings, progress: SnakeProgressState): void {
    this.clearRefs();
    this.activeSubModal = 'none';
    this.root.style.pointerEvents = 'auto';
    const hasNext = summary.won && summary.mode === 'classic' && summary.level < TOTAL_SNAKE_LEVELS;
    const starsHtml = [1, 2, 3]
      .map(
        (n, idx) =>
          `<span class="pg-star-reveal" style="animation-delay:${idx * 110}ms;">${renderStarSvg(
            summary.starsEarned >= n,
            30
          )}</span>`
      )
      .join('');

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Results">
        <div class="snk-modal-card ${summary.won ? '' : 'pg-fail-enter'}" style="max-width:390px;text-align:center;border-color:${
          summary.won ? 'rgba(32,217,154,0.45)' : 'rgba(255,82,101,0.45)'
        };display:flex;flex-direction:column;align-items:center;gap:14px;">
          <div class="${summary.won ? 'pg-trophy-float' : ''}">
            ${summary.won ? render3dTrophy(56) : summary.isNewBest && summary.score > 0 ? render3dTrophy(56) : render3dBrokenCrystal(52)}
          </div>

          <div>
            <h2 style="margin:0;font-size:23px;font-weight:900;letter-spacing:0.03em;color:#FFFFFF;">
              ${summary.won ? 'LEVEL COMPLETE' : 'GAME OVER'}
            </h2>
            ${
              summary.isNewBest && summary.score > 0
                ? `<div style="display:inline-block;margin-top:6px;padding:3px 12px;border-radius:999px;background:rgba(255,181,46,0.18);border:1px solid #FFB52E;color:#FFB52E;font-size:11px;font-weight:900;">NEW HIGH SCORE</div>`
                : ''
            }
          </div>

          ${summary.won && summary.starsEarned > 0 ? `<div style="display:flex;justify-content:center;gap:8px;">${starsHtml}</div>` : ''}

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;">
            <div style="padding:10px;border-radius:12px;background:#10182B;">
              <div style="font-size:10px;font-weight:800;color:#94A3B8;text-transform:uppercase;">Score</div>
              <div data-res-score="1" style="font-size:22px;font-weight:900;color:${summary.won ? '#20D99A' : '#FFFFFF'};">0</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#10182B;">
              <div style="font-size:10px;font-weight:800;color:#94A3B8;text-transform:uppercase;">Best</div>
              <div style="font-size:22px;font-weight:900;color:#FFB52E;">${summary.bestScore.toLocaleString()}</div>
            </div>
          </div>

          <div style="display:flex;gap:8px;width:100%;">
            ${
              hasNext
                ? `<button type="button" data-r="next" class="snk-play-btn" style="flex:1;">Next &rarr;</button>`
                : `<button type="button" data-r="retry" class="snk-play-btn" style="flex:1;">Retry</button>`
            }
            ${
              hasNext
                ? `<button type="button" data-r="retry" class="snk-tactile" style="padding:0 16px;border-radius:14px;border:1px solid rgba(143,255,203,0.2);background:#10182B;color:#F8FAFC;font-size:13px;font-weight:800;">Retry</button>`
                : ''
            }
            <button type="button" data-r="lobby" class="snk-tactile" style="padding:0 18px;border-radius:14px;border:1px solid rgba(143,255,203,0.2);background:#10182B;color:#CBD5E1;font-size:13px;font-weight:800;">Lobby</button>
          </div>
        </div>
      </div>
    `;

    this.cancelScoreAnim = animateNumberCountUp(this.root.querySelector('[data-res-score]'), summary.score, 460);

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
