import { MARBLE_LEVELS, getLevelsByWorld } from '../config/levels.js';
import { MARBLE_SKINS } from '../config/skins.js';
import { MARBLE_WORLDS } from '../config/worlds.js';
import type {
  MarbleHudData,
  MarbleProgressState,
  MarbleRunResult,
  MarbleSettings,
  MarbleSkinId,
} from '../types.js';

export interface MarbleUICallbacks {
  onStartLevel: (levelId: number) => void;
  onPause: () => void;
  onResume: () => void;
  onRestartCheckpoint: () => void;
  onRestartLevel: () => void;
  onResetCamera: () => void;
  onOpenWorldMap: () => void;
  onSelectSkin: (skinId: MarbleSkinId) => { ok: boolean; reason?: string };
  onUpdateSettings: (patch: Partial<MarbleSettings>) => void;
  onTouchControl: (moveX: number, moveZ: number, jump: boolean) => void;
}

export class MarbleUI {
  private root: HTMLDivElement;
  private selectedWorldId = 1;
  private showSkinsModal = false;
  private showSettingsModal = false;
  private skinErrorMsg = '';

  private hudTimerEl: HTMLElement | null = null;
  private hudSpeedEl: HTMLElement | null = null;
  private hudDistEl: HTMLElement | null = null;
  private hudGemsEl: HTMLElement | null = null;
  private hudCpEl: HTMLElement | null = null;
  private hudToastEl: HTMLElement | null = null;
  private toastTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(private container: HTMLElement, private cb: MarbleUICallbacks) {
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
    this.hudTimerEl = null;
    this.hudSpeedEl = null;
    this.hudDistEl = null;
    this.hudGemsEl = null;
    this.hudCpEl = null;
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
    }, 1650);
  }

  public renderWorldMap(progress: MarbleProgressState, settings: MarbleSettings, worldUnlockedFn: (wId: number) => boolean): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';

    if (this.showSkinsModal) {
      this.renderSkinsModal(progress, settings, worldUnlockedFn);
      return;
    }
    if (this.showSettingsModal) {
      this.renderSettingsModal(progress, settings, () => {
        this.showSettingsModal = false;
        this.renderWorldMap(progress, settings, worldUnlockedFn);
      });
      return;
    }

    const activeWorld = MARBLE_WORLDS.find((w) => w.id === this.selectedWorldId) ?? MARBLE_WORLDS[0];
    const worldLevels = getLevelsByWorld(activeWorld.id);
    const activeSkin = MARBLE_SKINS.find((s) => s.id === progress.selectedSkin) ?? MARBLE_SKINS[0];

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 20% 10%, rgba(56,189,248,0.16), rgba(5,10,20,0.92) 60%);backdrop-filter:blur(10px);display:flex;flex-direction:column;padding:16px 20px;overflow-y:auto;gap:14px;">
        <!-- Header -->
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.18em;color:${activeWorld.accentHex};text-transform:uppercase;">3D Sphere Physics Adventure</div>
            <div style="font-size:24px;font-weight:900;letter-spacing:-0.02em;">MARBLE RUSH 3D</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span style="padding:6px 12px;border-radius:999px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.38);font-size:12px;font-weight:800;color:#7DD3FC;">GEMS: ${progress.gems}</span>
            <span style="padding:6px 12px;border-radius:999px;background:rgba(251,191,36,0.14);border:1px solid rgba(251,191,36,0.38);font-size:12px;font-weight:800;color:#FDE047;">XP: ${progress.xp}</span>
            <button data-act="skins" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(168,85,247,0.45);background:rgba(15,23,42,0.9);color:#E9D5FF;font-size:12px;font-weight:800;cursor:pointer;">Marble: ${activeSkin.name}</button>
            <button data-act="settings" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.9);color:#E2E8F0;font-size:12px;font-weight:800;cursor:pointer;">Settings</button>
          </div>
        </div>

        <!-- 6 World Cards -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
          ${MARBLE_WORLDS.map((w) => {
            const wLevels = getLevelsByWorld(w.id);
            const completedCount = wLevels.filter((l) => progress.levels[l.id]?.completed).length;
            const unlocked = worldUnlockedFn(w.id);
            const sel = w.id === activeWorld.id;
            return `
              <button data-world="${w.id}" style="text-align:left;padding:10px 12px;border-radius:13px;border:1px solid ${
                sel ? w.accentHex : 'rgba(148,163,184,0.2)'
              };background:${sel ? 'rgba(15,23,42,0.95)' : 'rgba(10,16,30,0.72)'};opacity:${
                unlocked ? '1' : '0.62'
              };cursor:pointer;">
                <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:900;color:${w.accentHex};">
                  <span>WORLD ${w.id}</span>
                  <span>${unlocked ? `${completedCount}/5` : 'LOCKED'}</span>
                </div>
                <div style="font-size:13px;font-weight:900;color:#FFF;margin-top:2px;">${w.name}</div>
                <div style="font-size:10px;color:#94A3B8;margin-top:1px;">${w.difficultyLabel}</div>
              </button>
            `;
          }).join('')}
        </div>

        <!-- 5 Levels in Active World -->
        <div style="background:rgba(8,14,28,0.82);border:1px solid rgba(148,163,184,0.22);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <div style="font-size:15px;font-weight:900;color:${activeWorld.accentHex};">${activeWorld.name} &middot; ${activeWorld.difficultyLabel}</div>
              <div style="font-size:12px;color:#94A3B8;">${activeWorld.subtitle}</div>
            </div>
            <button data-lvl="${Math.min(progress.unlockedLevelId, MARBLE_LEVELS.length)}" style="padding:8px 16px;border-radius:10px;border:none;background:${activeWorld.accentHex};color:#04101D;font-size:12px;font-weight:900;cursor:pointer;">Continue Lv.${progress.unlockedLevelId}</button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;">
            ${worldLevels
              .map((lvl) => {
                const unlocked = lvl.id <= progress.unlockedLevelId;
                const rec = progress.levels[lvl.id];
                const stars = rec?.stars ?? 0;
                const starStr = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
                return `
                  <div style="padding:12px;border-radius:13px;border:1px solid ${
                    unlocked ? `${activeWorld.accentHex}55` : 'rgba(100,116,139,0.2)'
                  };background:${unlocked ? 'rgba(15,23,42,0.9)' : 'rgba(8,12,24,0.6)'};opacity:${
                    unlocked ? '1' : '0.6'
                  };display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:11px;font-weight:900;color:${activeWorld.accentHex};">LEVEL ${lvl.id}</span>
                        <span style="font-size:12px;color:#FBBF24;letter-spacing:1px;">${starStr}</span>
                      </div>
                      <div style="font-size:14px;font-weight:900;color:#FFF;margin-top:3px;">${lvl.title}</div>
                      <div style="font-size:11px;color:#94A3B8;margin-top:2px;">${lvl.description}</div>
                      <div style="font-size:10px;color:#CBD5E1;margin-top:4px;">${rec?.bestTimeSec ? `Best: ${rec.bestTimeSec.toFixed(1)}s` : `Par: ${lvl.targetTimeSec}s`} &bull; ${lvl.gems.length} Gems</div>
                    </div>
                    <button ${unlocked ? '' : 'disabled'} data-lvl="${lvl.id}" style="padding:7px 10px;border-radius:9px;border:none;background:${
                      unlocked ? activeWorld.accentHex : '#1E293B'
                    };color:${unlocked ? '#04101D' : '#64748B'};font-size:12px;font-weight:900;cursor:${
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

    this.root.querySelectorAll('[data-world]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedWorldId = Number((b as HTMLElement).dataset.world ?? 1);
        this.renderWorldMap(progress, settings, worldUnlockedFn);
      });
    });
    this.root.querySelectorAll('[data-lvl]').forEach((b) => {
      b.addEventListener('click', () => {
        const lid = Number((b as HTMLElement).dataset.lvl ?? 1);
        this.cb.onStartLevel(lid);
      });
    });
    this.root.querySelector('[data-act="skins"]')?.addEventListener('click', () => {
      this.showSkinsModal = true;
      this.skinErrorMsg = '';
      this.renderWorldMap(progress, settings, worldUnlockedFn);
    });
    this.root.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderWorldMap(progress, settings, worldUnlockedFn);
    });
  }

  private renderSkinsModal(progress: MarbleProgressState, settings: MarbleSettings, worldUnlockedFn: (wId: number) => boolean): void {
    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:rgba(4,9,20,0.92);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;">
        <div style="width:min(820px,100%);background:#0B1326;border:1px solid rgba(56,189,248,0.35);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:14px;max-height:90%;overflow-y:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:11px;font-weight:800;color:#38BDF8;letter-spacing:0.14em;">MARBLE COLLECTION</div>
              <div style="font-size:20px;font-weight:900;">8 PBR Marble Skins</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="padding:6px 12px;border-radius:999px;background:rgba(56,189,248,0.16);color:#7DD3FC;font-size:12px;font-weight:800;">GEMS: ${progress.gems}</span>
              <button data-close="1" style="padding:7px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:12px;font-weight:800;cursor:pointer;">Back</button>
            </div>
          </div>
          ${this.skinErrorMsg ? `<div style="padding:8px 12px;border-radius:10px;background:rgba(249,115,22,0.16);color:#FDBA74;font-size:12px;font-weight:700;">${this.skinErrorMsg}</div>` : ''}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;">
            ${MARBLE_SKINS.map((s) => {
              const unlocked = progress.unlockedSkins.includes(s.id);
              const selected = progress.selectedSkin === s.id;
              return `
                <div style="padding:14px;border-radius:14px;border:1px solid ${
                  selected ? s.accentHex : 'rgba(148,163,184,0.22)'
                };background:#0F172A;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;">
                  <div style="width:52px;height:52px;border-radius:999px;background:radial-gradient(circle at 32% 30%, ${s.accentHex}, ${s.baseHex} 72%);box-shadow:0 0 18px ${s.accentHex}55;"></div>
                  <div style="font-size:14px;font-weight:900;">${s.name}</div>
                  <div style="font-size:11px;color:#94A3B8;">${unlocked ? (selected ? 'Equipped' : 'Unlocked') : `${s.costGems} Gems`}</div>
                  <button data-skin="${s.id}" style="width:100%;padding:7px 10px;border-radius:9px;border:none;background:${
                    selected ? '#34D399' : unlocked ? s.accentHex : '#FBBF24'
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

  private renderSettingsModal(_progress: MarbleProgressState, settings: MarbleSettings, onClose: () => void): void {
    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:rgba(4,9,20,0.9);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;">
        <div style="width:min(430px,100%);background:#0B1326;border:1px solid rgba(56,189,248,0.35);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="font-size:18px;font-weight:900;">Camera &amp; Audio Settings</div>
            <button data-close="1" style="padding:6px 12px;border-radius:9px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:12px;font-weight:800;cursor:pointer;">Done</button>
          </div>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Camera Orbit Sensitivity</span>
            <select data-cam="1" style="padding:6px 10px;border-radius:8px;background:#0F172A;color:#FFF;border:1px solid rgba(56,189,248,0.3);">
              <option value="low" ${settings.cameraSensitivity === 'low' ? 'selected' : ''}>Low</option>
              <option value="medium" ${settings.cameraSensitivity === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${settings.cameraSensitivity === 'high' ? 'selected' : ''}>High</option>
            </select>
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Graphics Quality</span>
            <select data-gfx="1" style="padding:6px 10px;border-radius:8px;background:#0F172A;color:#FFF;border:1px solid rgba(56,189,248,0.3);">
              <option value="low" ${settings.graphicsQuality === 'low' ? 'selected' : ''}>Low (Fast)</option>
              <option value="medium" ${settings.graphicsQuality === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${settings.graphicsQuality === 'high' ? 'selected' : ''}>High</option>
            </select>
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Rolling &amp; Impact Audio</span>
            <input type="checkbox" data-sfx="1" ${settings.sfxEnabled ? 'checked' : ''} />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;">
            <span>Master Volume (${Math.round(settings.sfxVolume * 100)}%)</span>
            <input type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}" data-vol="1" />
          </label>
        </div>
      </div>
    `;
    this.root.querySelector('[data-close]')?.addEventListener('click', onClose);
    this.root.querySelector('[data-cam]')?.addEventListener('change', (e) => {
      this.cb.onUpdateSettings({ cameraSensitivity: (e.target as HTMLSelectElement).value as MarbleSettings['cameraSensitivity'] });
    });
    this.root.querySelector('[data-gfx]')?.addEventListener('change', (e) => {
      this.cb.onUpdateSettings({ graphicsQuality: (e.target as HTMLSelectElement).value as MarbleSettings['graphicsQuality'] });
    });
    this.root.querySelector('[data-sfx]')?.addEventListener('change', (e) => {
      this.cb.onUpdateSettings({ sfxEnabled: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('[data-vol]')?.addEventListener('input', (e) => {
      this.cb.onUpdateSettings({ sfxVolume: Number((e.target as HTMLInputElement).value) });
    });
  }

  public mountHud(data: MarbleHudData, isTouch: boolean): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'none';

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:12px 14px;">
        <div style="display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:8px;">
          <!-- Top-Left: World, Level & Checkpoint -->
          <div style="padding:8px 13px;border-radius:14px;background:rgba(7,12,24,0.8);backdrop-filter:blur(8px);border:1px solid ${data.worldAccent}55;">
            <div style="font-size:10px;font-weight:900;color:${data.worldAccent};letter-spacing:0.14em;text-transform:uppercase;">${data.worldName} &bull; LV ${data.levelId}</div>
            <div style="font-size:14px;font-weight:900;">${data.levelTitle}</div>
            <div data-h="cp" style="font-size:10px;color:#94A3B8;font-weight:700;margin-top:2px;">Checkpoint ${data.checkpointIdx}/${data.totalCheckpoints}</div>
          </div>

          <!-- Top-Center: Timer · Speed · Distance -->
          <div style="display:flex;align-items:center;gap:12px;padding:8px 16px;border-radius:14px;background:rgba(7,12,24,0.82);backdrop-filter:blur(8px);border:1px solid rgba(148,163,184,0.24);">
            <div style="text-align:center;">
              <div style="font-size:9px;color:#94A3B8;font-weight:800;">TIME</div>
              <div data-h="time" style="font-size:16px;font-weight:900;font-variant-numeric:tabular-nums;">0.0s</div>
            </div>
            <div style="width:1px;height:26px;background:rgba(148,163,184,0.22);"></div>
            <div style="text-align:center;">
              <div style="font-size:9px;color:#94A3B8;font-weight:800;">SPEED</div>
              <div data-h="speed" style="font-size:16px;font-weight:900;color:${data.worldAccent};">0 km/h</div>
            </div>
            <div style="width:1px;height:26px;background:rgba(148,163,184,0.22);"></div>
            <div style="text-align:center;">
              <div style="font-size:9px;color:#94A3B8;font-weight:800;">GOAL</div>
              <div data-h="dist" style="font-size:16px;font-weight:900;">${data.distanceRemainingM}m</div>
            </div>
          </div>

          <!-- Top-Right: Gems & Quick Actions -->
          <div style="display:flex;align-items:center;gap:7px;pointer-events:auto;">
            <div style="padding:7px 11px;border-radius:11px;background:rgba(7,12,24,0.8);border:1px solid ${data.worldAccent}55;font-size:12px;font-weight:900;color:#7DD3FC;">
              GEMS <span data-h="gems">${data.gemsCollected}/${data.totalGems}</span>
            </div>
            <button data-h-cam="1" title="Reset Camera (C)" style="padding:7px 10px;border-radius:10px;border:1px solid rgba(148,163,184,0.28);background:rgba(7,12,24,0.84);color:#E2E8F0;font-size:11px;font-weight:800;cursor:pointer;">Cam (C)</button>
            <button data-h-cp="1" title="Restart Checkpoint (R)" style="padding:7px 10px;border-radius:10px;border:1px solid rgba(148,163,184,0.28);background:rgba(7,12,24,0.84);color:#E2E8F0;font-size:11px;font-weight:800;cursor:pointer;">Retry (R)</button>
            <button data-h-pause="1" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:rgba(7,12,24,0.88);color:#FFF;font-size:12px;font-weight:800;cursor:pointer;">Pause</button>
          </div>
        </div>

        <!-- Floating Checkpoint / Gem Toast -->
        <div style="align-self:center;">
          <div data-h="toast" style="display:none;padding:6px 16px;border-radius:999px;background:rgba(6,12,26,0.88);border:1px solid rgba(56,189,248,0.55);font-size:13px;font-weight:900;letter-spacing:0.04em;box-shadow:0 8px 24px rgba(0,0,0,0.4);"></div>
        </div>

        <!-- Bottom Touch Controls & Desktop Controls Reminder -->
        ${
          isTouch
            ? `
          <div style="display:flex;align-items:flex-end;justify-content:space-between;pointer-events:auto;touch-action:none;padding-bottom:6px;">
            <div data-joy="1" style="width:110px;height:110px;border-radius:999px;background:rgba(8,14,28,0.65);border:2px solid ${data.worldAccent}66;position:relative;touch-action:none;">
              <div data-joy-knob="1" style="width:42px;height:42px;border-radius:999px;background:${data.worldAccent};position:absolute;left:34px;top:34px;"></div>
            </div>
            <div style="display:flex;gap:10px;touch-action:none;">
              <button data-touch-brake="1" style="width:68px;height:56px;border-radius:14px;border:1px solid rgba(251,146,60,0.6);background:rgba(124,45,18,0.75);color:#FED7AA;font-size:12px;font-weight:900;touch-action:none;">BRAKE</button>
              <button data-touch-jump="1" style="width:74px;height:56px;border-radius:14px;border:1px solid ${data.worldAccent};background:rgba(14,116,144,0.82);color:#ECFEFF;font-size:12px;font-weight:900;touch-action:none;">JUMP</button>
            </div>
          </div>`
            : `<div style="align-self:center;padding:4px 12px;border-radius:999px;background:rgba(5,10,20,0.68);font-size:11px;font-weight:700;color:#94A3B8;">WASD / Arrows: Roll &amp; Steer &bull; Space: Jump &bull; Right-Drag / Two-Finger: Orbit Cam &bull; R: Checkpoint &bull; C: Reset Cam</div>`
        }
      </div>
    `;

    this.hudTimerEl = this.root.querySelector('[data-h="time"]');
    this.hudSpeedEl = this.root.querySelector('[data-h="speed"]');
    this.hudDistEl = this.root.querySelector('[data-h="dist"]');
    this.hudGemsEl = this.root.querySelector('[data-h="gems"]');
    this.hudCpEl = this.root.querySelector('[data-h="cp"]');
    this.hudToastEl = this.root.querySelector('[data-h="toast"]');

    this.root.querySelector('[data-h-cam]')?.addEventListener('click', () => this.cb.onResetCamera());
    this.root.querySelector('[data-h-cp]')?.addEventListener('click', () => this.cb.onRestartCheckpoint());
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

    this.root.querySelector('[data-touch-brake]')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchControl(mx, -1, false);
    });
    this.root.querySelector('[data-touch-brake]')?.addEventListener('pointerup', () => this.cb.onTouchControl(mx, 0, false));
    this.root.querySelector('[data-touch-jump]')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchControl(mx, mz, true);
    });
  }

  public updateHud(data: MarbleHudData): void {
    if (this.hudTimerEl) this.hudTimerEl.textContent = `${data.elapsedSec.toFixed(1)}s`;
    if (this.hudSpeedEl) this.hudSpeedEl.textContent = `${data.speedKmh} km/h`;
    if (this.hudDistEl) this.hudDistEl.textContent = `${data.distanceRemainingM}m`;
    if (this.hudGemsEl) this.hudGemsEl.textContent = `${data.gemsCollected}/${data.totalGems}`;
    if (this.hudCpEl) this.hudCpEl.textContent = `Checkpoint ${data.checkpointIdx}/${data.totalCheckpoints}`;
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

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:rgba(4,9,20,0.84);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:20px;">
        <div style="width:min(360px,100%);background:#0B1326;border:1px solid rgba(56,189,248,0.4);border-radius:20px;padding:22px;display:flex;flex-direction:column;gap:10px;text-align:center;">
          <div style="font-size:22px;font-weight:900;">Paused</div>
          <button data-p="resume" style="padding:11px;border-radius:11px;border:none;background:#38BDF8;color:#04101D;font-size:14px;font-weight:900;cursor:pointer;">Resume</button>
          <button data-p="cp" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:13px;font-weight:800;cursor:pointer;">Restart from Checkpoint</button>
          <button data-p="restart" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#0F172A;color:#E2E8F0;font-size:13px;font-weight:800;cursor:pointer;">Restart Level</button>
          <button data-p="settings" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#0F172A;color:#E2E8F0;font-size:13px;font-weight:800;cursor:pointer;">Settings</button>
          <button data-p="map" style="padding:10px;border-radius:11px;border:1px solid rgba(244,63,94,0.35);background:transparent;color:#FDA4AF;font-size:13px;font-weight:800;cursor:pointer;">Level Map</button>
        </div>
      </div>
    `;
    this.root.querySelector('[data-p="resume"]')?.addEventListener('click', () => this.cb.onResume());
    this.root.querySelector('[data-p="cp"]')?.addEventListener('click', () => this.cb.onRestartCheckpoint());
    this.root.querySelector('[data-p="restart"]')?.addEventListener('click', () => this.cb.onRestartLevel());
    this.root.querySelector('[data-p="settings"]')?.addEventListener('click', () => {
      this.showSettingsModal = true;
      this.renderPause(progress, settings);
    });
    this.root.querySelector('[data-p="map"]')?.addEventListener('click', () => this.cb.onOpenWorldMap());
  }

  public renderFallRetry(hasCheckpoint: boolean): void {
    this.clearHudRefs();
    this.root.style.pointerEvents = 'auto';
    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:rgba(12,6,18,0.84);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:20px;">
        <div style="width:min(380px,100%);background:#0F172A;border:1px solid rgba(251,146,60,0.45);border-radius:20px;padding:22px;display:flex;flex-direction:column;gap:12px;text-align:center;">
          <div style="font-size:11px;font-weight:800;color:#FB923C;letter-spacing:0.14em;">OFF TRACK</div>
          <div style="font-size:24px;font-weight:900;">Marble Rolled Off!</div>
          <button data-f="cp" style="padding:11px;border-radius:11px;border:none;background:#38BDF8;color:#04101D;font-size:14px;font-weight:900;cursor:pointer;">${
            hasCheckpoint ? 'Restart from Checkpoint' : 'Try Again'
          }</button>
          <button data-f="lvl" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:13px;font-weight:800;cursor:pointer;">Restart Level</button>
          <button data-f="map" style="padding:10px;border-radius:11px;border:1px solid rgba(148,163,184,0.2);background:transparent;color:#94A3B8;font-size:13px;font-weight:800;cursor:pointer;">Level Map</button>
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
    const starsStr = `${'★'.repeat(result.starsEarned)}${'☆'.repeat(3 - result.starsEarned)}`;
    const hasNext = result.level.id < MARBLE_LEVELS.length;

    this.root.innerHTML = `
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 25%, rgba(56,189,248,0.22), rgba(4,8,18,0.92) 70%);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:18px;">
        <div style="width:min(460px,100%);background:#0B1326;border:1px solid rgba(56,189,248,0.45);border-radius:22px;padding:22px;display:flex;flex-direction:column;gap:14px;text-align:center;">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.16em;color:${result.world.accentHex};text-transform:uppercase;">${result.world.name} &bull; FINISH</div>
            <div style="font-size:26px;font-weight:900;margin-top:2px;">${result.level.title}</div>
            <div style="font-size:32px;color:#FBBF24;letter-spacing:4px;margin-top:4px;">${starsStr}</div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">TIME</div>
              <div style="font-size:17px;font-weight:900;color:#38BDF8;">${result.elapsedSec.toFixed(2)}s</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">GEMS</div>
              <div style="font-size:17px;font-weight:900;color:#34D399;">${result.gemsCollected}/${result.totalGems}</div>
            </div>
            <div style="padding:10px;border-radius:12px;background:#0F172A;border:1px solid rgba(148,163,184,0.18);">
              <div style="font-size:10px;color:#94A3B8;font-weight:800;">XP EARNED</div>
              <div style="font-size:17px;font-weight:900;color:#FDE047;">+${result.xpEarned}</div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${hasNext ? `<button data-v="next" style="flex:1;min-width:140px;padding:11px;border-radius:11px;border:none;background:#10B981;color:#022C22;font-size:13px;font-weight:900;cursor:pointer;">Next Level (${result.level.id + 1})</button>` : ''}
            <button data-v="replay" style="flex:1;min-width:120px;padding:11px;border-radius:11px;border:none;background:#38BDF8;color:#04101D;font-size:13px;font-weight:900;cursor:pointer;">Replay</button>
            <button data-v="map" style="flex:1;min-width:120px;padding:11px;border-radius:11px;border:1px solid rgba(148,163,184,0.3);background:#1E293B;color:#FFF;font-size:13px;font-weight:800;cursor:pointer;">Level Map</button>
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
