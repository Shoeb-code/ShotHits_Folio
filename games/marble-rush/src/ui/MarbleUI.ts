import {
  injectGameUiKitStyles,
  renderConfirmModalHtml,
  renderFailShieldSvg,
  renderInstructionsModalHtml,
  renderStarSvg,
  renderTrophySvg,
  type GameInstructionSpec,
} from '@playgrid/game-sdk';
import { MARBLE_LEVELS, getLevelsByWorld } from '../config/levels.js';
import { MARBLE_SKINS } from '../config/skins.js';
import { MARBLE_WORLDS } from '../config/worlds.js';
import type {
  MarbleHudData,
  MarbleProgressState,
  MarbleRunResult,
  MarbleSettings,
  MarbleSkinId,
  MarbleWorldStyle,
} from '../types.js';

export interface MarbleUICallbacks {
  onPreviewLevel: (levelId: number) => void;
  onStartLevel: (levelId: number) => void;
  onPause: () => void;
  onResume: () => void;
  onRestartCheckpoint: () => void;
  onRestartLevel: () => void;
  onResetCamera: () => void;
  onOpenWorldMap: () => void;
  onSelectSkin: (skinId: MarbleSkinId) => { ok: boolean; reason?: string };
  onUpdateSettings: (patch: Partial<MarbleSettings>) => void;
  onResetSettings: () => MarbleSettings;
  onTouchControl: (moveX: number, moveZ: number, jump: boolean) => void;
}

const MARBLE_INSTRUCTIONS: GameInstructionSpec = {
  gameTitle: 'Marble Rush 3D',
  subtitle: '3D Physics Marble Roller',
  objective:
    'Roll across floating worlds, activate checkpoints, gather gems & power-ups, and reach the finish portal.',
  controls: [
    { action: 'Roll & Steer', keys: ['W', 'A', 'S', 'D'] },
    { action: 'Jump', keys: ['Space'] },
    { action: 'Orbit Camera', keys: ['Drag', 'Swipe'] },
    { action: 'Reset Camera', keys: ['C'] },
    { action: 'Retry Checkpoint', keys: ['R'] },
    { action: 'Pause', keys: ['Esc', 'P'] },
  ],
  howToPlay: [
    'Build downhill momentum and carve turns around open elevated edges.',
    'Collect Speed, Magnet, and Shield orbs plus hidden Secret Diamonds.',
    'Unlock all 30 multi-section courses and 9 PBR marble skins.',
  ],
  scoringRules: [
    'Score scales with checkpoints, gems, secret diamonds, and completion speed.',
    'Beat par thresholds with track gems collected to earn up to 3 stars.',
  ],
  specialMechanics: [
    'Surface-accurate stone, metal, wood, crystal, lava & low-friction ice physics.',
    'Power-ups: Speed Boost, Gem Magnet, and One-Hit Collision Shield.',
  ],
};

function renderWorldEmblem(style: MarbleWorldStyle, accent: string, size = 28): string {
  switch (style) {
    case 'sky':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none"><path d="M8 21L18 14L28 21L18 28L8 21Z" fill="#22C55E"/><path d="M10 22L18 28L26 22L18 33L10 22Z" fill="#64748B"/><circle cx="18" cy="11" r="5" fill="${accent}"/></svg>`;
    case 'neon':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none"><rect x="7" y="10" width="6" height="20" rx="1.5" fill="#1E293B" stroke="${accent}" stroke-width="1.5"/><rect x="15" y="5" width="7" height="25" rx="1.5" fill="#0F172A" stroke="${accent}" stroke-width="1.8"/><rect x="24" y="13" width="5" height="17" rx="1.5" fill="#1E293B" stroke="#EC4899" stroke-width="1.5"/></svg>`;
    case 'lava':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none"><path d="M5 29L14 11L20 18L25 13L31 29H5Z" fill="#451A14" stroke="${accent}" stroke-width="1.6"/><path d="M14 18L18 29L22 21" stroke="#FDE047" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'crystal':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none"><polygon points="18,4 28,15 18,32 8,15" fill="${accent}" fill-opacity="0.85" stroke="#E9D5FF" stroke-width="1.5"/><polygon points="18,4 24,15 18,32" fill="rgba(255,255,255,0.22)"/></svg>`;
    case 'jungle':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none"><polygon points="6,29 18,8 30,29" fill="#3F4F34" stroke="${accent}" stroke-width="1.6"/><rect x="14" y="19" width="8" height="10" fill="#14532D"/><circle cx="18" cy="9" r="3" fill="#F59E0B"/></svg>`;
    case 'arctic':
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none"><polygon points="4,29 13,10 19,20 25,8 32,29" fill="#E0F2FE" stroke="${accent}" stroke-width="1.5"/></svg>`;
  }
}

function renderMiniCoursePreview(levelId: number, accent: string): string {
  const pathVariant = levelId % 3;
  const d =
    pathVariant === 0
      ? 'M8 32 C18 32, 22 14, 34 14 C46 14, 52 28, 66 12'
      : pathVariant === 1
        ? 'M8 28 L26 22 L42 28 L66 12'
        : 'M8 14 C22 14, 24 30, 38 28 C52 26, 54 12, 66 16';
  return `<svg width="74" height="42" viewBox="0 0 74 42" fill="none" aria-hidden="true">
    <rect width="74" height="42" rx="8" fill="#071020"/>
    <path d="${d}" stroke="rgba(148,163,184,0.25)" stroke-width="8" stroke-linecap="round"/>
    <path d="${d}" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="11" cy="${pathVariant === 2 ? 14 : 30}" r="3.5" fill="#F8FAFC"/>
    <circle cx="65" cy="${pathVariant === 2 ? 16 : 12}" r="4" fill="#34D399"/>
  </svg>`;
}

export class MarbleUI {
  private root: HTMLDivElement;
  private selectedWorldId = 1;
  private selectedLevelId = 1;
  private showSkinsModal = false;
  private showSettingsModal = false;
  private showInstructionsModal = false;
  private confirmAction: 'restart' | 'exit' | null = null;
  private skinErrorMsg = '';

  private hudScoreEl: HTMLElement | null = null;
  private hudGemsEl: HTMLElement | null = null;
  private hudProgBarEl: HTMLElement | null = null;
  private hudProgTxtEl: HTMLElement | null = null;
  private hudPowersEl: HTMLElement | null = null;
  private hudToastEl: HTMLElement | null = null;
  private toastTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(private container: HTMLElement, private cb: MarbleUICallbacks) {
    injectGameUiKitStyles();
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
    this.hudGemsEl = null;
    this.hudProgBarEl = null;
    this.hudProgTxtEl = null;
    this.hudPowersEl = null;
    this.hudToastEl = null;
    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
      this.toastTimeout = null;
    }
  }

  public showToast(text: string, accentHex = '#38BDF8'): void {
    if (!this.hudToastEl) return;
    this.hudToastEl.textContent = text;
    this.hudToastEl.style.borderColor = `${accentHex}88`;
    this.hudToastEl.style.color = accentHex;
    this.hudToastEl.style.display = 'inline-block';
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => {
      if (this.hudToastEl) this.hudToastEl.style.display = 'none';
    }, 1500);
  }

  public renderWorldMap(
    progress: MarbleProgressState,
    settings: MarbleSettings,
    worldUnlockedFn: (wId: number) => boolean
  ): void {
    this.clearHudRefs();

    if (this.showSkinsModal) {
      this.root.style.pointerEvents = 'auto';
      this.renderSkinsModal(progress, settings, worldUnlockedFn);
      return;
    }
    if (this.showSettingsModal) {
      this.root.style.pointerEvents = 'auto';
      this.renderSettingsModal(progress, settings, () => {
        this.showSettingsModal = false;
        this.renderWorldMap(progress, settings, worldUnlockedFn);
      });
      return;
    }
    if (this.showInstructionsModal) {
      this.root.style.pointerEvents = 'auto';
      this.root.innerHTML = renderInstructionsModalHtml(MARBLE_INSTRUCTIONS, {
        accentHex: '#38BDF8',
        secondaryHex: '#34D399',
        radiusPx: 24,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.showInstructionsModal = false;
        this.renderWorldMap(progress, settings, worldUnlockedFn);
      });
      return;
    }

    this.root.style.pointerEvents = 'none';
    const activeWorld = MARBLE_WORLDS.find((w) => w.id === this.selectedWorldId) ?? MARBLE_WORLDS[0];
    const worldLevels = getLevelsByWorld(activeWorld.id);
    if (!worldLevels.some((l) => l.id === this.selectedLevelId)) {
      const unlockedInWorld = worldLevels.filter((l) => l.id <= progress.unlockedLevelId);
      this.selectedLevelId = (unlockedInWorld[unlockedInWorld.length - 1] ?? worldLevels[0]).id;
    }
    const activeLevel = worldLevels.find((l) => l.id === this.selectedLevelId) ?? worldLevels[0];
    const activeSkin = MARBLE_SKINS.find((s) => s.id === progress.selectedSkin) ?? MARBLE_SKINS[0];
    const canPlaySelected = activeLevel.id <= progress.unlockedLevelId;

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:14px 16px;pointer-events:none;">
        <!-- Minimal Top Bar overlooking live 3D world -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="pointer-events:auto;display:flex;align-items:center;gap:10px;padding:7px 14px;border-radius:16px;background:rgba(7,12,24,0.84);backdrop-filter:blur(10px);border:1px solid ${activeWorld.accentHex}44;">
            ${renderWorldEmblem(activeWorld.style, activeWorld.accentHex, 24)}
            <div>
              <div style="font-size:15px;font-weight:900;letter-spacing:-0.01em;">MARBLE RUSH 3D</div>
              <div style="font-size:11px;font-weight:800;color:${activeWorld.accentHex};">${activeWorld.name} &bull; ${activeWorld.difficultyLabel}</div>
            </div>
          </div>

          <div style="pointer-events:auto;display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
            <span style="padding:7px 12px;border-radius:999px;background:rgba(7,12,24,0.84);border:1px solid rgba(56,189,248,0.35);font-size:12px;font-weight:900;color:#7DD3FC;">&#9670; ${progress.gems}</span>
            <span style="padding:7px 12px;border-radius:999px;background:rgba(7,12,24,0.84);border:1px solid rgba(251,191,36,0.35);font-size:12px;font-weight:900;color:#FDE047;">XP ${progress.xp}</span>
            <button type="button" data-act="skins" style="display:inline-flex;align-items:center;gap:7px;padding:7px 12px;border-radius:999px;border:1px solid ${activeSkin.accentHex}55;background:rgba(7,12,24,0.88);color:#F8FAFC;font-size:12px;font-weight:800;cursor:pointer;">
              <span style="width:14px;height:14px;border-radius:99px;background:radial-gradient(circle at 30% 30%, ${activeSkin.accentHex}, ${activeSkin.baseHex});display:inline-block;"></span>
              ${activeSkin.name}
            </button>
            <button type="button" data-act="help" style="padding:7px 11px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(7,12,24,0.88);color:#E2E8F0;font-size:12px;font-weight:800;cursor:pointer;">?</button>
            <button type="button" data-act="settings" style="padding:7px 12px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(7,12,24,0.88);color:#E2E8F0;font-size:12px;font-weight:800;cursor:pointer;">Settings</button>
          </div>
        </div>

        <!-- Center stays clear for the real 3D World & Course -->

        <!-- Bottom World & Mini-3D Level Dock -->
        <div style="pointer-events:auto;width:min(820px,100%);margin:0 auto;background:rgba(7,12,24,0.88);backdrop-filter:blur(14px);border:1px solid rgba(148,163,184,0.22);border-radius:22px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;box-shadow:0 24px 48px rgba(0,0,0,0.6);">
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;">
            ${MARBLE_WORLDS.map((w) => {
              const unlocked = worldUnlockedFn(w.id);
              const sel = w.id === activeWorld.id;
              return `
                <button type="button" data-world="${w.id}" style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:14px;border:1px solid ${
                  sel ? w.accentHex : 'rgba(148,163,184,0.16)'
                };background:${sel ? 'rgba(30,41,59,0.92)' : 'rgba(15,23,42,0.7)'};opacity:${
                  unlocked ? '1' : '0.55'
                };cursor:pointer;">
                  ${renderWorldEmblem(w.style, w.accentHex, 26)}
                  <span style="font-size:11px;font-weight:900;color:#F8FAFC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">${w.name}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;flex:1;min-width:260px;">
              ${worldLevels
                .map((lvl) => {
                  const unlocked = lvl.id <= progress.unlockedLevelId;
                  const rec = progress.levels[lvl.id];
                  const stars = rec?.stars ?? 0;
                  const sel = lvl.id === activeLevel.id;
                  return `
                    <button type="button" ${unlocked ? '' : 'disabled'} data-pick="${lvl.id}" style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border-radius:14px;border:1px solid ${
                      sel ? activeWorld.accentHex : unlocked ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.16)'
                    };background:${sel ? '#13223A' : '#0B1324'};opacity:${
                      unlocked ? '1' : '0.45'
                    };cursor:${unlocked ? 'pointer' : 'not-allowed'};">
                      ${renderMiniCoursePreview(lvl.id, activeWorld.accentHex)}
                      <div style="display:flex;align-items:center;gap:4px;font-size:11px;font-weight:900;color:#FFF;">
                        <span>${String(lvl.id).padStart(2, '0')}</span>
                        <span style="font-size:10px;color:#FBBF24;">${unlocked ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : 'LOCK'}</span>
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>

            <button type="button" ${canPlaySelected ? '' : 'disabled'} data-play="${activeLevel.id}" style="min-width:146px;padding:14px 22px;border-radius:16px;border:none;background:${
              canPlaySelected ? activeWorld.accentHex : '#334155'
            };color:#04101D;font-size:14px;font-weight:900;letter-spacing:0.06em;cursor:${
              canPlaySelected ? 'pointer' : 'not-allowed'
            };box-shadow:0 10px 24px ${activeWorld.accentHex}44;">
              &#9654; PLAY LV.${activeLevel.id}
            </button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll('[data-world]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedWorldId = Number((b as HTMLElement).dataset.world ?? 1);
        const wLvls = getLevelsByWorld(this.selectedWorldId);
        this.selectedLevelId = wLvls[0].id;
        this.cb.onPreviewLevel(this.selectedLevelId);
        this.renderWorldMap(progress, settings, worldUnlockedFn);
      });
    });
    this.root.querySelectorAll('[data-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        const lid = Number((b as HTMLElement).dataset.pick ?? 1);
        this.selectedLevelId = lid;
        this.cb.onPreviewLevel(lid);
        this.renderWorldMap(progress, settings, worldUnlockedFn);
      });
    });
    this.root.querySelector('[data-play]')?.addEventListener('click', () => {
      this.cb.onStartLevel(activeLevel.id);
    });
    this.root.querySelector('[data-act="skins"]')?.addEventListener('click', () => {
      this.showSkinsModal = true;
      this.skinErrorMsg = '';
      this.renderWorldMap(progress, settings, worldUnlockedFn);
    });
    this.root.querySelector('[data-act="help"]')?.addEventListener('click', () => {
      this.showInstructionsModal = true;
      this.renderWorldMap(progress, settings, worldUnlockedFn);
    });
    this.root.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderWorldMap(progress, settings, worldUnlockedFn);
    });
  }

  private renderSkinsModal(
    progress: MarbleProgressState,
    settings: MarbleSettings,
    worldUnlockedFn: (wId: number) => boolean
  ): void {
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Marble Armory">
        <div class="pg-modal" style="max-width:820px;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;--pg-radius:26px;border-color:rgba(56,189,248,0.4);display:flex;flex-direction:column;gap:14px;max-height:90%;overflow-y:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="font-size:20px;font-weight:900;">Marble Armory</div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="padding:6px 12px;border-radius:999px;background:rgba(56,189,248,0.16);color:#7DD3FC;font-size:12px;font-weight:900;">&#9670; ${progress.gems}</span>
              <button type="button" data-close="1" class="pg-btn pg-btn-secondary" style="padding:7px 14px;border-radius:999px;font-size:12px;">Done</button>
            </div>
          </div>
          ${this.skinErrorMsg ? `<div style="padding:8px 12px;border-radius:12px;background:rgba(249,115,22,0.16);color:#FDBA74;font-size:12px;font-weight:700;">${this.skinErrorMsg}</div>` : ''}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px;">
            ${MARBLE_SKINS.map((s) => {
              const unlocked = progress.unlockedSkins.includes(s.id);
              const selected = progress.selectedSkin === s.id;
              return `
                <div style="padding:12px;border-radius:18px;border:1px solid ${
                  selected ? s.accentHex : 'rgba(148,163,184,0.22)'
                };background:#0F172A;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;">
                  <div style="width:50px;height:50px;border-radius:999px;background:radial-gradient(circle at 32% 30%, ${s.accentHex}, ${s.baseHex} 72%);box-shadow:0 0 18px ${s.accentHex}55;"></div>
                  <div style="font-size:13px;font-weight:900;">${s.name}</div>
                  <button type="button" data-skin="${s.id}" style="width:100%;padding:7px 8px;border-radius:999px;border:none;background:${
                    selected ? '#34D399' : unlocked ? s.accentHex : '#FBBF24'
                  };color:#04101D;font-size:12px;font-weight:900;cursor:pointer;">${selected ? 'Equipped' : unlocked ? 'Equip' : `${s.costGems} Gems`}</button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', () => {
      this.showSkinsModal = false;
      this.renderWorldMap(progress, settings, worldUnlockedFn);
    });
    this.root.querySelectorAll('[data-skin]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.cb.onSelectSkin((b as HTMLElement).dataset.skin as MarbleSkinId);
        this.skinErrorMsg = res.ok ? '' : res.reason ?? 'Locked';
        this.renderSkinsModal(progress, settings, worldUnlockedFn);
      });
    });
  }

  private renderSettingsModal(progress: MarbleProgressState, settings: MarbleSettings, onClose: () => void): void {
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Marble Rush Settings">
        <div class="pg-modal" style="max-width:440px;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;--pg-radius:26px;border-color:rgba(56,189,248,0.45);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="font-size:19px;font-weight:900;">Settings</div>
            <button type="button" data-close="1" class="pg-btn pg-btn-secondary" style="padding:6px 12px;border-radius:999px;font-size:12px;">Done</button>
          </div>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Camera Sensitivity</span>
            <select data-cam="1" style="padding:7px 12px;border-radius:999px;background:#0F172A;color:#FFF;border:1px solid rgba(56,189,248,0.35);">
              <option value="low" ${settings.cameraSensitivity === 'low' ? 'selected' : ''}>Low</option>
              <option value="medium" ${settings.cameraSensitivity === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${settings.cameraSensitivity === 'high' ? 'selected' : ''}>High</option>
            </select>
          </label>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:12px;font-weight:700;color:#CBD5E1;">Graphics</span>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              ${(['low', 'medium', 'high'] as const)
                .map(
                  (q) =>
                    `<button type="button" data-gfx="${q}" class="pg-btn ${
                      settings.graphicsQuality === q ? 'pg-btn-primary' : 'pg-btn-secondary'
                    }" style="border-radius:999px;padding:7px;font-size:11px;text-transform:uppercase;">${q}</button>`
                )
                .join('')}
            </div>
          </div>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Sound Effects</span>
            <input type="checkbox" data-sfx="1" ${settings.sfxEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#34D399;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#CBD5E1;">
            <span>Volume (<span data-vol-lbl="1">${Math.round(settings.sfxVolume * 100)}</span>%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-vol="1" style="accent-color:#38BDF8;" />
          </label>
          <div style="display:flex;justify-content:space-between;gap:10px;padding-top:4px;">
            <button type="button" data-reset-set="1" class="pg-btn pg-btn-ghost" style="border-radius:999px;font-size:12px;">Reset</button>
            <button type="button" data-close="1" class="pg-btn pg-btn-primary" style="border-radius:999px;padding:9px 20px;">Save</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', onClose));
    this.root.querySelector('[data-cam]')?.addEventListener('change', (e) => {
      this.cb.onUpdateSettings({
        cameraSensitivity: (e.target as HTMLSelectElement).value as MarbleSettings['cameraSensitivity'],
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-gfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.gfx as MarbleSettings['graphicsQuality'];
        this.cb.onUpdateSettings({ graphicsQuality: q });
        this.renderSettingsModal(progress, { ...settings, graphicsQuality: q }, onClose);
      });
    });
    this.root.querySelector('[data-sfx]')?.addEventListener('change', (e) => {
      this.cb.onUpdateSettings({ sfxEnabled: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('[data-vol]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.cb.onUpdateSettings({ sfxVolume: val });
      const lbl = this.root.querySelector('[data-vol-lbl]');
      if (lbl) lbl.textContent = String(Math.round(val * 100));
    });
    this.root.querySelector('[data-reset-set]')?.addEventListener('click', () => {
      const reset = this.cb.onResetSettings();
      this.renderSettingsModal(progress, reset, onClose);
    });
  }

  /**
   * Minimal Gameplay HUD restricted cleanly to Score, Gems, Progress, and Pause (+ active Power-Up pills)
   */
  public mountHud(data: MarbleHudData, isTouch: boolean): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'none';

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 14px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
          <div style="display:flex;align-items:center;gap:10px;padding:7px 14px;border-radius:14px;background:rgba(7,12,24,0.8);backdrop-filter:blur(8px);border:1px solid ${data.worldAccent}44;">
            <div>
              <div style="font-size:9px;color:#94A3B8;font-weight:800;">SCORE</div>
              <div data-h="score" style="font-size:16px;font-weight:900;font-variant-numeric:tabular-nums;">${data.score.toLocaleString()}</div>
            </div>
            <div style="width:1px;height:24px;background:rgba(148,163,184,0.22);"></div>
            <div>
              <div style="font-size:9px;color:#94A3B8;font-weight:800;">GEMS</div>
              <div data-h="gems" style="font-size:15px;font-weight:900;color:#7DD3FC;">${data.gemsCollected}/${data.totalGems}</div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
            <div style="display:flex;align-items:center;gap:8px;padding:7px 14px;border-radius:14px;background:rgba(7,12,24,0.8);backdrop-filter:blur(8px);border:1px solid rgba(148,163,184,0.22);">
              <span style="font-size:10px;font-weight:900;color:${data.worldAccent};">PROGRESS</span>
              <div style="width:110px;height:7px;border-radius:99px;background:rgba(255,255,255,0.12);overflow:hidden;">
                <div data-h="prog-bar" style="height:100%;width:${data.progressPct}%;background:${data.worldAccent};transition:width 120ms;"></div>
              </div>
              <span data-h="prog-txt" style="font-size:11px;font-weight:900;color:#F8FAFC;">${data.progressPct}%</span>
            </div>
            <div data-h="powers" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;"></div>
          </div>

          <div style="pointer-events:auto;">
            <button type="button" data-h-pause="1" aria-label="Pause" style="padding:8px 14px;border-radius:12px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,24,0.86);color:#FFF;font-size:12px;font-weight:900;cursor:pointer;">II PAUSE</button>
          </div>
        </div>

        <div style="align-self:center;">
          <div data-h="toast" style="display:none;padding:6px 16px;border-radius:999px;background:rgba(6,12,26,0.9);border:1px solid rgba(56,189,248,0.55);font-size:12px;font-weight:900;letter-spacing:0.05em;"></div>
        </div>

        ${
          isTouch
            ? `
          <div style="display:flex;align-items:flex-end;justify-content:space-between;pointer-events:auto;touch-action:none;padding-bottom:6px;">
            <div data-joy="1" style="width:110px;height:110px;border-radius:999px;background:rgba(8,14,28,0.65);border:2px solid ${data.worldAccent}66;position:relative;touch-action:none;">
              <div data-joy-knob="1" style="width:42px;height:42px;border-radius:999px;background:${data.worldAccent};position:absolute;left:34px;top:34px;"></div>
            </div>
            <button type="button" data-touch-jump="1" style="width:78px;height:58px;border-radius:14px;border:1px solid ${data.worldAccent};background:rgba(14,116,144,0.82);color:#ECFEFF;font-size:12px;font-weight:900;touch-action:none;">JUMP</button>
          </div>`
            : `<div></div>`
        }
      </div>
    `;

    this.hudScoreEl = this.root.querySelector('[data-h="score"]');
    this.hudGemsEl = this.root.querySelector('[data-h="gems"]');
    this.hudProgBarEl = this.root.querySelector('[data-h="prog-bar"]');
    this.hudProgTxtEl = this.root.querySelector('[data-h="prog-txt"]');
    this.hudPowersEl = this.root.querySelector('[data-h="powers"]');
    this.hudToastEl = this.root.querySelector('[data-h="toast"]');

    this.root.querySelector('[data-h-pause]')?.addEventListener('click', () => this.cb.onPause());

    if (isTouch) {
      this.bindTouchJoystick();
    }
    this.updateHud(data);
  }

  private bindTouchJoystick(): void {
    const joy = this.root.querySelector('[data-joy]') as HTMLElement | null;
    const knob = this.root.querySelector('[data-joy-knob]') as HTMLElement | null;
    let mx = 0;
    let mz = 0;

    const updateStick = (clientX: number, clientY: number) => {
      if (!joy || !knob) return;
      const r = joy.getBoundingClientRect();
      const dx = clientX - (r.left + r.width / 2);
      const dy = clientY - (r.top + r.height / 2);
      const maxR = r.width * 0.36;
      const dist = Math.hypot(dx, dy);
      const clampD = Math.min(maxR, dist);
      const nx = dist > 1 ? (dx / dist) * (clampD / maxR) : 0;
      const nz = dist > 1 ? (-dy / dist) * (clampD / maxR) : 0;
      mx = nx;
      mz = nz;
      knob.style.left = `${34 + nx * 28}px`;
      knob.style.top = `${34 - nz * 28}px`;
      this.cb.onTouchControl(mx, mz, false);
    };

    joy?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });
    joy?.addEventListener('pointermove', (e) => {
      if (e.buttons > 0 || e.pointerType === 'touch') updateStick(e.clientX, e.clientY);
    });
    const resetStick = () => {
      mx = 0;
      mz = 0;
      if (knob) {
        knob.style.left = '34px';
        knob.style.top = '34px';
      }
      this.cb.onTouchControl(0, 0, false);
    };
    joy?.addEventListener('pointerup', resetStick);
    joy?.addEventListener('pointercancel', resetStick);
    this.root.querySelector('[data-touch-jump]')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchControl(mx, mz, true);
    });
  }

  public updateHud(data: MarbleHudData): void {
    if (this.hudScoreEl) this.hudScoreEl.textContent = data.score.toLocaleString();
    if (this.hudGemsEl) this.hudGemsEl.textContent = `${data.gemsCollected}/${data.totalGems}`;
    if (this.hudProgBarEl) this.hudProgBarEl.style.width = `${data.progressPct}%`;
    if (this.hudProgTxtEl) this.hudProgTxtEl.textContent = `${data.progressPct}%`;

    if (this.hudPowersEl) {
      const pills: string[] = [];
      if (data.speedBoostSec > 0) {
        pills.push(
          `<span style="padding:3px 9px;border-radius:999px;background:rgba(7,12,24,0.88);border:1px solid #22D3EE;color:#67E8F9;font-size:11px;font-weight:900;">BOOST ${Math.ceil(data.speedBoostSec)}s</span>`
        );
      }
      if (data.magnetSec > 0) {
        pills.push(
          `<span style="padding:3px 9px;border-radius:999px;background:rgba(7,12,24,0.88);border:1px solid #A855F7;color:#D8B4FE;font-size:11px;font-weight:900;">MAGNET ${Math.ceil(data.magnetSec)}s</span>`
        );
      }
      if (data.hasShield) {
        pills.push(
          `<span style="padding:3px 9px;border-radius:999px;background:rgba(7,12,24,0.88);border:1px solid #34D399;color:#6EE7B7;font-size:11px;font-weight:900;">SHIELD</span>`
        );
      }
      this.hudPowersEl.innerHTML = pills.join('');
    }
  }

  public renderPause(progress: MarbleProgressState, settings: MarbleSettings): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';
    if (this.showSettingsModal) {
      this.renderSettingsModal(progress, settings, () => {
        this.showSettingsModal = false;
        this.renderPause(progress, settings);
      });
      return;
    }
    if (this.showInstructionsModal) {
      this.root.innerHTML = renderInstructionsModalHtml(MARBLE_INSTRUCTIONS, {
        accentHex: '#38BDF8',
        secondaryHex: '#34D399',
        radiusPx: 26,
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
        title: isRestart ? 'Restart Level?' : 'Exit to World Map?',
        message: 'Your current course progress will be lost.',
        confirmLabel: isRestart ? 'Restart' : 'Exit',
        danger: !isRestart,
        accentHex: '#38BDF8',
      });
      this.root.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
        this.confirmAction = null;
        this.renderPause(progress, settings);
      });
      this.root.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
        const act = this.confirmAction;
        this.confirmAction = null;
        if (act === 'restart') this.cb.onRestartLevel();
        else this.cb.onOpenWorldMap();
      });
      return;
    }

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div class="pg-modal" style="max-width:360px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;--pg-radius:26px;border-color:rgba(56,189,248,0.45);display:flex;flex-direction:column;gap:10px;">
          <h2 style="margin:0 0 4px;font-size:22px;font-weight:900;color:#FFFFFF;">PAUSED</h2>
          <button type="button" data-p="resume" class="pg-btn pg-btn-primary" style="border-radius:999px;">Resume</button>
          <button type="button" data-p="cp" class="pg-btn pg-btn-secondary" style="border-radius:999px;">Checkpoint</button>
          <button type="button" data-p="restart" class="pg-btn pg-btn-secondary" style="border-radius:999px;">Restart</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" data-p="settings" class="pg-btn pg-btn-secondary" style="border-radius:999px;font-size:12px;">Settings</button>
            <button type="button" data-p="help" class="pg-btn pg-btn-secondary" style="border-radius:999px;font-size:12px;">Help</button>
          </div>
          <button type="button" data-p="map" class="pg-btn pg-btn-danger" style="border-radius:999px;background:rgba(244,63,94,0.14);border-color:rgba(251,113,133,0.4);color:#FDA4AF;">World Map</button>
        </div>
      </div>
    `;
    this.root.querySelector('[data-p="resume"]')?.addEventListener('click', () => this.cb.onResume());
    this.root.querySelector('[data-p="cp"]')?.addEventListener('click', () => this.cb.onRestartCheckpoint());
    this.root.querySelector('[data-p="restart"]')?.addEventListener('click', () => {
      this.confirmAction = 'restart';
      this.renderPause(progress, settings);
    });
    this.root.querySelector('[data-p="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderPause(progress, settings);
    });
    this.root.querySelector('[data-p="help"]')?.addEventListener('click', () => {
      this.showInstructionsModal = true;
      this.renderPause(progress, settings);
    });
    this.root.querySelector('[data-p="map"]')?.addEventListener('click', () => {
      this.confirmAction = 'exit';
      this.renderPause(progress, settings);
    });
  }

  public renderFallRetry(hasCheckpoint: boolean): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Marble Off Track">
        <div class="pg-modal pg-fail-enter" style="max-width:360px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;--pg-radius:26px;border-color:rgba(251,146,60,0.48);display:flex;flex-direction:column;gap:12px;">
          <div style="margin-bottom:2px;">${renderFailShieldSvg(52)}</div>
          <h2 style="margin:0;font-size:22px;font-weight:900;color:#FFFFFF;">OFF TRACK</h2>
          <button type="button" data-f="cp" class="pg-btn pg-btn-primary" style="border-radius:999px;">${
            hasCheckpoint ? 'Checkpoint' : 'Retry'
          }</button>
          <button type="button" data-f="lvl" class="pg-btn pg-btn-secondary" style="border-radius:999px;">Restart</button>
          <button type="button" data-f="map" class="pg-btn pg-btn-ghost" style="border-radius:999px;">World Map</button>
        </div>
      </div>
    `;
    this.root.querySelector('[data-f="cp"]')?.addEventListener('click', () => this.cb.onRestartCheckpoint());
    this.root.querySelector('[data-f="lvl"]')?.addEventListener('click', () => this.cb.onRestartLevel());
    this.root.querySelector('[data-f="map"]')?.addEventListener('click', () => this.cb.onOpenWorldMap());
  }

  public renderVictory(result: MarbleRunResult): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';
    const hasNext = result.level.id < MARBLE_LEVELS.length;
    const accent = result.world.accentHex;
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
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Course Complete">
        <div class="pg-modal" style="max-width:450px;text-align:center;--pg-accent:${accent};--pg-accent-dark:#0284C7;--pg-radius:26px;border-color:${accent}66;display:flex;flex-direction:column;gap:14px;">
          <div>
            <div class="pg-trophy-float" style="margin-bottom:4px;">${renderTrophySvg(accent, 54)}</div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.16em;color:${accent};text-transform:uppercase;">${result.world.name} &bull; LV ${result.level.id}</div>
            <h2 style="font-size:24px;font-weight:900;margin:3px 0 2px;color:#FFFFFF;">${result.level.title}</h2>
          </div>

          <div style="display:flex;justify-content:center;gap:10px;">${starsHtml}</div>

          <div class="pg-stat-grid">
            <div class="pg-stat-box" style="border-radius:16px;">
              <div class="pg-stat-label">Score</div>
              <div class="pg-stat-val" style="color:${accent};">${result.score.toLocaleString()}</div>
            </div>
            <div class="pg-stat-box" style="border-radius:16px;">
              <div class="pg-stat-label">Gems</div>
              <div class="pg-stat-val" style="color:#34D399;">${result.gemsCollected}/${result.totalGems}</div>
            </div>
            <div class="pg-stat-box" style="border-radius:16px;">
              <div class="pg-stat-label">Time</div>
              <div class="pg-stat-val" style="color:#FDE047;">${result.elapsedSec.toFixed(1)}s</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:2px;">
            ${
              hasNext
                ? `<button type="button" data-v="next" class="pg-btn pg-btn-primary" style="flex:1;min-width:140px;border-radius:999px;--pg-accent:#10B981;--pg-accent-dark:#059669;">Next (${result.level.id + 1}) &rarr;</button>`
                : ''
            }
            <button type="button" data-v="replay" class="pg-btn ${hasNext ? 'pg-btn-secondary' : 'pg-btn-primary'}" style="flex:1;min-width:110px;border-radius:999px;">Replay</button>
            <button type="button" data-v="map" class="pg-btn pg-btn-ghost" style="flex:1;min-width:110px;border-radius:999px;">Map</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('[data-v="next"]')?.addEventListener('click', () => this.cb.onStartLevel(result.level.id + 1));
    this.root.querySelector('[data-v="replay"]')?.addEventListener('click', () => this.cb.onRestartLevel());
    this.root.querySelector('[data-v="map"]')?.addEventListener('click', () => this.cb.onOpenWorldMap());
  }

  public dispose(): void {
    this.clearHudRefs();
    this.root.remove();
  }
}
