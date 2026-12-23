import {
  injectGameUiKitStyles,
  renderConfirmModalHtml,
  renderFailShieldSvg,
  renderInstructionsModalHtml,
  renderStarSvg,
  renderTrophySvg,
  type GameInstructionSpec,
  type TouchInputState,
} from '@playgrid/game-sdk';
import {
  CAR_MODELS,
  CAR_SKINS,
  ENVIRONMENT_THEMES,
  RACE_LEVELS,
  computeVehicleStats,
} from '../levels/levelConfig.js';
import type { RaceCompletionSummary } from '../progression/ProgressionManager.js';
import type {
  CameraMode,
  CarModelId,
  GameModeId,
  PlayerProgressState,
  RaceLevel,
  UpgradeState,
} from '../types.js';

export type UIScreenState = 'menu' | 'levels' | 'garage' | 'settings' | 'racing' | 'paused' | 'results';

export interface HudRenderData {
  levelName: string;
  mode: GameModeId;
  countdownText?: string;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  elapsedMs: number;
  bestLapMs?: number;
  speedKmh: number;
  gear: number;
  rpm: number;
  isDrifting: boolean;
  driftAngleDeg: number;
  totalDriftScore: number;
  checkpoint: number;
  totalCheckpoints: number;
  collisions: number;
  objectiveSummary: string;
  isOffTrack: boolean;
  surface?: string;
  integrity?: number;
  hazardWarning?: string;
  raceAlert?: string;
  cameraMode: CameraMode;
  muted: boolean;
}

export interface RacingUICallbacks {
  onStartRace(level: RaceLevel, mode: GameModeId): void;
  onContinueCareer(): void;
  onSelectScreen(screen: UIScreenState): void;
  onSelectCar(carId: CarModelId): void;
  onSelectSkin(skinId: string): void;
  onSetUpgrade(category: keyof UpgradeState, tier: number): void;
  onShowroomCameraPreset(preset: 'quarter' | 'side' | 'rear'): void;
  onCycleCamera(): void;
  onRecoverVehicle(): void;
  onTogglePause(): void;
  onToggleMuteQuick?(): void;
  onRestartRace(): void;
  onCancelAutoAdvance?(): void;
  onQuitToMenu(): void;
  onSetAudio(muted: boolean, master: number, engine: number, sfx: number): void;
  onGetAudioState?(): { muted: boolean; masterVolume: number; engineVolume: number; sfxVolume: number };
  onTouchInput(patch: Partial<TouchInputState>): void;
  onUserInteraction(): void;
}

const RACING_INSTRUCTIONS: GameInstructionSpec = {
  gameTitle: 'Apex Circuit 3D',
  subtitle: 'Championship 3D Circuit Racer',
  objective: 'Race rival drivers across 5 championship circuits, hit every checkpoint gate cleanly, and finish on the podium.',
  controls: [
    { action: 'Accelerate / Brake', keys: ['W / ↑', 'S / ↓'] },
    { action: 'Steer', keys: ['A / D', '← / →'] },
    { action: 'Handbrake Drift', keys: ['Space'] },
    { action: 'Cycle Camera', keys: ['C'] },
    { action: 'Recover to Track', keys: ['R'] },
    { action: 'Pause Race', keys: ['Esc'] },
  ],
  howToPlay: [
    'Stay on asphalt for maximum grip; grass and gravel slow you down.',
    'Hold Space entering corners to initiate controlled drifts and build drift points.',
    'Pass through every sequential checkpoint gate to validate each lap.',
  ],
  scoringRules: [
    'Career finishes award up to 3 stars and XP based on placement & lap speed.',
    'XP unlocks faster sports cars, metallic skins, and T1–T3 tuning upgrades.',
  ],
  specialMechanics: [
    'Real-time chassis integrity, low-grip drift pads, and 3 camera perspectives.',
    'Interactive 3D Garage showroom with live drag rotation.',
  ],
};

const STYLE_ID = 'apex-circuit-ui-styles-v3';

function formatRaceTime(ms?: number): string {
  if (!ms || ms <= 0) return '--:--.--';
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function formatOrdinal(pos: number): string {
  if (pos === 1) return '1st';
  if (pos === 2) return '2nd';
  if (pos === 3) return '3rd';
  return `${pos}th`;
}

function buildTrackSvgPath(level: RaceLevel): string {
  const pts = level.waypoints;
  if (pts.length === 0) return '';
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min(110 / spanX, 62 / spanZ);
  const offsetX = (130 - spanX * scale) / 2;
  const offsetY = (76 - spanZ * scale) / 2;

  return (
    pts
      .map((p, idx) => {
        const sx = offsetX + (p.x - minX) * scale;
        const sy = 76 - (offsetY + (p.z - minZ) * scale);
        return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

function injectStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .apex-overlay { position: absolute; inset: 0; pointer-events: none; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: #F8FAFC; z-index: 10; display: flex; flex-direction: column; overflow: hidden; }
    .apex-pe-auto { pointer-events: auto; }
    .apex-panel { background: rgba(7, 10, 16, 0.86); backdrop-filter: blur(10px); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 16px; box-shadow: 0 20px 44px -16px rgba(0,0,0,0.85); }
    .apex-btn { pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 14px; border-radius: 12px; font-weight: 800; font-size: 13px; letter-spacing: 0.03em; border: 1px solid rgba(148,163,184,0.28); background: rgba(15,23,42,0.92); color: #F8FAFC; cursor: pointer; transition: all 0.16s ease; }
    .apex-btn:hover:not(:disabled) { border-color: #38BDF8; background: rgba(2,132,199,0.22); transform: translateY(-1px); }
    .apex-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .apex-btn-primary { background: #0284C7; border-color: #38BDF8; color: #FFFFFF; box-shadow: 0 6px 18px -6px rgba(2,132,199,0.65); }
    .apex-btn-primary:hover:not(:disabled) { background: #0369A1; }
    .apex-pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 8px; background: rgba(2,132,199,0.16); border: 1px solid rgba(56,189,248,0.35); color: #7DD3FC; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
    .apex-menu-wrap { display: flex; flex-direction: column; justify-content: space-between; height: 100%; padding: 18px; }
    .apex-menu-rail { width: 100%; max-width: 340px; padding: 20px; display: flex; flex-direction: column; gap: 10px; }
    .apex-grid-scroll { flex: 1; overflow-y: auto; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
    .apex-levels-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; }
    .apex-level-card { padding: 14px; border-radius: 14px; background: rgba(11,17,30,0.92); border: 1px solid rgba(51,65,85,0.85); display: flex; flex-direction: column; gap: 10px; transition: border-color 0.16s; }
    .apex-level-card.unlocked:hover { border-color: #38BDF8; }
    .apex-hud-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 14px 18px; flex-wrap: wrap; }
    .apex-hud-box { background: rgba(7,10,16,0.78); border: 1px solid rgba(148,163,184,0.22); border-radius: 14px; padding: 8px 14px; backdrop-filter: blur(8px); }
    .apex-speedo { text-align: center; min-width: 148px; padding: 8px 18px; border-color: rgba(56,189,248,0.45); }
    .apex-rpm-track { height: 5px; width: 100%; background: rgba(255,255,255,0.12); border-radius: 4px; overflow: hidden; margin-top: 6px; }
    .apex-rpm-fill { height: 100%; background: #38BDF8; transition: width 0.08s linear; }
    .apex-hud-bottom { margin-top: auto; padding: 14px 18px; display: flex; flex-direction: column; gap: 10px; }
    .apex-touch-row { display: none; align-items: flex-end; justify-content: space-between; gap: 10px; }
    @media (max-width: 820px), (pointer: coarse) {
      .apex-touch-row { display: flex; }
      .apex-menu-rail { max-width: 100%; }
    }
    .apex-touch-pad { pointer-events: auto; width: 52px; height: 50px; border-radius: 12px; background: rgba(7,10,16,0.82); border: 1px solid rgba(148,163,184,0.35); color: #F8FAFC; font-weight: 800; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; user-select: none; touch-action: none; }
    .apex-touch-pad.gas { background: rgba(2,132,199,0.88); border-color: #7DD3FC; width: 64px; }
  `;
  document.head.appendChild(style);
}

export class RacingUI {
  private root: HTMLDivElement;
  private screen: UIScreenState = 'menu';
  private callbacks: RacingUICallbacks;
  private pauseSubModal: null | 'settings' | 'instructions' | 'confirm_restart' | 'confirm_exit' = null;

  private hudPosEl: HTMLElement | null = null;
  private hudLapEl: HTMLElement | null = null;
  private hudTimeEl: HTMLElement | null = null;
  private hudBestEl: HTMLElement | null = null;
  private hudSpeedEl: HTMLElement | null = null;
  private hudGearEl: HTMLElement | null = null;
  private hudRpmEl: HTMLElement | null = null;
  private hudDriftEl: HTMLElement | null = null;
  private hudObjectiveEl: HTMLElement | null = null;
  private hudCheckpointEl: HTMLElement | null = null;
  private hudCountdownEl: HTMLElement | null = null;
  private hudCamBtn: HTMLElement | null = null;
  private hudMuteBtn: HTMLElement | null = null;
  private hudWarningEl: HTMLElement | null = null;
  private hudAlertEl: HTMLElement | null = null;
  private hudIntegrityEl: HTMLElement | null = null;
  private nextCountdownEl: HTMLElement | null = null;

  constructor(container: HTMLElement, callbacks: RacingUICallbacks) {
    injectStyles();
    injectGameUiKitStyles();
    this.callbacks = callbacks;
    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }
    this.root = document.createElement('div');
    this.root.className = 'apex-overlay';
    container.appendChild(this.root);
  }

  public getScreen(): UIScreenState {
    return this.screen;
  }

  public renderMenu(progress: PlayerProgressState): void {
    this.screen = 'menu';
    this.clearHudRefs();
    const carSpec = CAR_MODELS.find((c) => c.id === progress.selectedCarId) ?? CAR_MODELS[0];

    this.root.innerHTML = `
      <div class="apex-menu-wrap">
        <div class="apex-panel apex-menu-rail apex-pe-auto">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span class="apex-pill">3D RACING STUDIO</span>
            <span style="font-size:11px;font-weight:800;color:#7DD3FC;">LVL ${progress.playerLevel} · ${progress.xp} XP</span>
          </div>
          <div>
            <h2 style="margin:4px 0 2px;font-size:24px;font-weight:900;letter-spacing:-0.02em;">APEX <span style="color:#38BDF8;">CIRCUIT 3D</span></h2>
            <p style="margin:0;font-size:12px;color:#94A3B8;line-height:1.4;">Active Machine: <strong style="color:#FFFFFF;">${carSpec.name}</strong></p>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">
            <button type="button" data-action="continue" class="apex-btn apex-btn-primary">Continue Career</button>
            <button type="button" data-action="levels" class="apex-btn">Select Level (Stages 1–5)</button>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button type="button" data-action="quick" class="apex-btn">Quick Race</button>
              <button type="button" data-action="timetrial" class="apex-btn">Time Trial</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button type="button" data-action="drift" class="apex-btn">Drift Challenge</button>
              <button type="button" data-action="garage" class="apex-btn">3D Garage</button>
            </div>
            <button type="button" data-action="settings" class="apex-btn">Audio &amp; Controls</button>
          </div>
        </div>
      </div>
    `;

    this.bindClick('[data-action="continue"]', () => this.callbacks.onContinueCareer());
    this.bindClick('[data-action="levels"]', () => this.callbacks.onSelectScreen('levels'));
    this.bindClick('[data-action="quick"]', () => this.callbacks.onStartRace(RACE_LEVELS[0], 'quick_race'));
    this.bindClick('[data-action="timetrial"]', () => this.callbacks.onStartRace(RACE_LEVELS[0], 'time_trial'));
    this.bindClick('[data-action="drift"]', () => this.callbacks.onStartRace(RACE_LEVELS[2], 'drift'));
    this.bindClick('[data-action="garage"]', () => this.callbacks.onSelectScreen('garage'));
    this.bindClick('[data-action="settings"]', () => this.callbacks.onSelectScreen('settings'));
  }

  public renderLevelSelect(progress: PlayerProgressState, isUnlocked: (id: string) => boolean): void {
    this.screen = 'levels';
    this.clearHudRefs();

    const cardsHtml = RACE_LEVELS.map((lvl) => {
      const unlocked = isUnlocked(lvl.id);
      const rec = progress.levels[lvl.id];
      const stars = rec?.stars ?? 0;
      const envName = ENVIRONMENT_THEMES[lvl.environment].name;
      const svgPath = buildTrackSvgPath(lvl);
      const starStr = [1, 2, 3]
        .map((n) => `<span style="color:${n <= stars ? '#38BDF8' : '#334155'};font-size:15px;">★</span>`)
        .join('');

      return `
        <div class="apex-level-card ${unlocked ? 'unlocked' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="apex-pill">STAGE 0${lvl.order} · ${lvl.difficulty.toUpperCase()}</span>
            <div>${starStr}</div>
          </div>
          <svg viewBox="0 0 130 76" style="width:100%;height:72px;background:#070A10;border-radius:10px;border:1px solid #1E293B;">
            <path d="${svgPath}" fill="none" stroke="${unlocked ? '#0284C7' : '#334155'}" stroke-width="5" stroke-linejoin="round" />
            <path d="${svgPath}" fill="none" stroke="${unlocked ? '#7DD3FC' : '#475569'}" stroke-width="1.5" stroke-linejoin="round" />
          </svg>
          <div>
            <div style="font-size:15px;font-weight:900;color:#FFFFFF;">${lvl.name}</div>
            <div style="font-size:11px;color:#7DD3FC;font-weight:700;margin-top:2px;">${envName} · ${lvl.laps} Laps</div>
            <div style="font-size:11px;color:#94A3B8;margin-top:4px;line-height:1.35;">${lvl.subtitle}</div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:11px;color:#CBD5E1;border-top:1px solid #1E293B;padding-top:8px;">
            <span>Best: <strong>${formatRaceTime(rec?.bestTimeMs)}</strong></span>
            <span>Reward: <strong style="color:#38BDF8;">+${lvl.rewards.xp} XP</strong></span>
          </div>
          ${
            unlocked
              ? `<button type="button" data-play-level="${lvl.id}" class="apex-btn apex-btn-primary" style="width:100%;">Start Stage</button>`
              : `<button type="button" disabled class="apex-btn" style="width:100%;">Locked · Complete Stage 0${lvl.order - 1}</button>`
          }
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="apex-grid-scroll apex-pe-auto" style="background:rgba(7,10,16,0.92);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <span class="apex-pill">CAREER CHAMPIONSHIP</span>
            <h2 style="margin:6px 0 0;font-size:22px;font-weight:900;">Select Circuit Stage</h2>
          </div>
          <button type="button" data-action="back" class="apex-btn">← Back to Menu</button>
        </div>
        <div class="apex-levels-grid">${cardsHtml}</div>
      </div>
    `;

    this.bindClick('[data-action="back"]', () => this.callbacks.onSelectScreen('menu'));
    this.root.querySelectorAll<HTMLButtonElement>('[data-play-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onUserInteraction();
        const lvl = RACE_LEVELS.find((l) => l.id === btn.dataset.playLevel);
        if (lvl) this.callbacks.onStartRace(lvl, lvl.order === 3 ? 'drift' : 'career');
      });
    });
  }

  public renderGarage(progress: PlayerProgressState, maxTier: number): void {
    this.screen = 'garage';
    this.clearHudRefs();
    const stats = computeVehicleStats(progress.upgrades, progress.selectedCarId);

    const carsHtml = CAR_MODELS.map((car) => {
      const unlocked = progress.unlockedCarIds.includes(car.id);
      const selected = progress.selectedCarId === car.id;
      return `
        <button type="button" data-car="${car.id}" ${unlocked ? '' : 'disabled'}
          class="apex-btn" style="justify-content:space-between;width:100%;padding:8px 12px;${
            selected ? 'border-color:#38BDF8;background:rgba(2,132,199,0.3);' : ''
          }">
          <span style="text-align:left;">
            <span style="display:block;font-size:12px;font-weight:900;">${car.name}</span>
          </span>
          <span style="font-size:10px;color:${unlocked ? '#7DD3FC' : '#64748B'};">
            ${selected ? 'DRIVING' : unlocked ? 'SELECT' : `${car.unlockXp} XP`}
          </span>
        </button>
      `;
    }).join('');

    const skinsHtml = CAR_SKINS.map((skin) => {
      const unlocked = progress.unlockedSkinIds.includes(skin.id);
      const selected = progress.selectedSkinId === skin.id;
      return `
        <button type="button" data-skin="${skin.id}" ${unlocked ? '' : 'disabled'}
          class="apex-btn" style="justify-content:space-between;width:100%;padding:7px 12px;${
            selected ? 'border-color:#38BDF8;background:rgba(2,132,199,0.28);' : ''
          }">
          <span style="display:inline-flex;align-items:center;gap:8px;">
            <span style="width:15px;height:15px;border-radius:5px;background:${skin.bodyHex};border:1px solid ${skin.accentHex};"></span>
            <span style="font-size:12px;">${skin.name}</span>
          </span>
          <span style="font-size:10px;color:${unlocked ? '#7DD3FC' : '#64748B'};">
            ${selected ? 'ACTIVE' : unlocked ? 'EQUIP' : `${skin.unlockXp} XP`}
          </span>
        </button>
      `;
    }).join('');

    const upgradeKeys: Array<{ key: keyof UpgradeState; label: string }> = [
      { key: 'engine', label: 'Twin-Turbo Engine' },
      { key: 'handling', label: 'Suspension & Grip' },
      { key: 'brakes', label: 'Ceramic Brakes' },
    ];

    const upgradesHtml = upgradeKeys
      .map((u) => {
        const curr = progress.upgrades[u.key];
        const tierBtns = [0, 1, 2, 3]
          .map((t) => {
            const avail = t <= maxTier;
            const active = t === curr;
            return `<button type="button" data-upg-key="${u.key}" data-upg-tier="${t}" ${
              avail ? '' : 'disabled'
            } class="apex-btn" style="padding:4px 8px;font-size:11px;${
              active ? 'background:#0284C7;border-color:#38BDF8;' : ''
            }">T${t}</button>`;
          })
          .join('');
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:12px;font-weight:700;color:#E2E8F0;">${u.label}</span>
            <div style="display:flex;gap:4px;">${tierBtns}</div>
          </div>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div class="apex-menu-wrap" style="flex-direction:row;flex-wrap:wrap;align-items:stretch;justify-content:space-between;gap:14px;overflow-y:auto;">
        <div style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
          <div class="apex-panel apex-pe-auto" style="padding:10px 14px;display:inline-flex;align-items:center;gap:12px;">
            <button type="button" data-action="back" class="apex-btn">← Menu</button>
            <span class="apex-pill">3D SHOWROOM · DRAG CAR TO ROTATE</span>
          </div>
          <div class="apex-panel apex-pe-auto" style="padding:8px;display:inline-flex;gap:6px;align-self:flex-start;">
            <button type="button" data-cam="quarter" class="apex-btn">3/4 Hero</button>
            <button type="button" data-cam="side" class="apex-btn">Side Profile</button>
            <button type="button" data-cam="rear" class="apex-btn">Rear Wing</button>
          </div>
        </div>

        <div class="apex-panel apex-pe-auto" style="width:100%;max-width:345px;padding:16px;display:flex;flex-direction:column;gap:11px;max-height:100%;overflow-y:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3 style="margin:0;font-size:18px;font-weight:900;">Vehicle Garage</h3>
            <span style="font-size:11px;color:#7DD3FC;font-weight:800;">Lvl ${progress.playerLevel} (Max T${maxTier})</span>
          </div>

          <div style="background:#070A10;border:1px solid #1E293B;border-radius:12px;padding:9px;font-size:11px;display:grid;grid-template-columns:1fr 1fr;gap:5px;">
            <div>Top Speed: <strong style="color:#38BDF8;">${Math.round(stats.maxForwardSpeed * 3.6)} KM/H</strong></div>
            <div>Accel: <strong style="color:#38BDF8;">${stats.acceleration.toFixed(1)}</strong></div>
            <div>Braking: <strong style="color:#38BDF8;">${stats.brakingForce.toFixed(1)}</strong></div>
            <div>Grip: <strong style="color:#38BDF8;">${stats.tireGrip.toFixed(1)}</strong></div>
          </div>

          <div style="display:flex;flex-direction:column;gap:5px;">
            <span style="font-size:10px;font-weight:800;color:#94A3B8;text-transform:uppercase;">Select Sports Car</span>
            ${carsHtml}
          </div>

          <div style="display:flex;flex-direction:column;gap:5px;">
            <span style="font-size:10px;font-weight:800;color:#94A3B8;text-transform:uppercase;">Metallic Finish</span>
            ${skinsHtml}
          </div>

          <div style="display:flex;flex-direction:column;gap:7px;border-top:1px solid #1E293B;padding-top:8px;">
            <span style="font-size:10px;font-weight:800;color:#94A3B8;text-transform:uppercase;">Performance Tuning</span>
            ${upgradesHtml}
          </div>
        </div>
      </div>
    `;

    this.bindClick('[data-action="back"]', () => this.callbacks.onSelectScreen('menu'));
    this.root.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onUserInteraction();
        this.callbacks.onShowroomCameraPreset(btn.dataset.cam as 'quarter' | 'side' | 'rear');
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-car]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onUserInteraction();
        if (btn.dataset.car) this.callbacks.onSelectCar(btn.dataset.car as CarModelId);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onUserInteraction();
        if (btn.dataset.skin) this.callbacks.onSelectSkin(btn.dataset.skin);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-upg-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onUserInteraction();
        const k = btn.dataset.upgKey as keyof UpgradeState;
        const t = Number(btn.dataset.upgTier);
        this.callbacks.onSetUpgrade(k, t);
      });
    });
  }

  public renderSettings(audioState: {
    muted: boolean;
    masterVolume: number;
    engineVolume: number;
    sfxVolume: number;
  }, onCloseOverride?: () => void): void {
    if (!onCloseOverride) this.screen = 'settings';
    this.clearHudRefs();
    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Audio and Cockpit Settings">
        <div class="pg-modal" style="max-width:460px;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(56,189,248,0.45);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#38BDF8;text-transform:uppercase;">Apex Circuit 3D</div>
              <h2 style="margin:2px 0 0;font-size:20px;font-weight:900;">Audio &amp; Cockpit Settings</h2>
            </div>
            <button type="button" data-action="back" class="pg-btn pg-btn-secondary" style="padding:7px 14px;font-size:12px;">Close</button>
          </div>

          <label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;">
            <span>Mute All Audio</span>
            <input id="apex-set-mute" type="checkbox" ${audioState.muted ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0284C7;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>Master Volume (<span id="apex-lbl-master">${Math.round(audioState.masterVolume * 100)}</span>%)</span>
            <input id="apex-set-master" type="range" min="0" max="100" value="${Math.round(audioState.masterVolume * 100)}" style="accent-color:#38BDF8;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>Engine Volume (<span id="apex-lbl-engine">${Math.round(audioState.engineVolume * 100)}</span>%)</span>
            <input id="apex-set-engine" type="range" min="0" max="100" value="${Math.round(audioState.engineVolume * 100)}" style="accent-color:#38BDF8;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>Effects &amp; Skid Volume (<span id="apex-lbl-sfx">${Math.round(audioState.sfxVolume * 100)}</span>%)</span>
            <input id="apex-set-sfx" type="range" min="0" max="100" value="${Math.round(audioState.sfxVolume * 100)}" style="accent-color:#38BDF8;" />
          </label>

          <div style="border-top:1px solid #1E293B;padding-top:10px;font-size:11px;color:#94A3B8;display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <div><strong>W / ↑</strong> Accelerate</div>
            <div><strong>S / ↓</strong> Brake / Reverse</div>
            <div><strong>A / D / ← / →</strong> Steer</div>
            <div><strong>SPACE</strong> Handbrake Drift</div>
            <div><strong>C</strong> Change Camera</div>
            <div><strong>R</strong> Recover to Track</div>
          </div>

          <div style="display:flex;justify-content:space-between;gap:10px;padding-top:4px;">
            <button type="button" id="apex-reset-set" class="pg-btn pg-btn-ghost" style="font-size:12px;">Reset Audio</button>
            <button type="button" data-action="back" class="pg-btn pg-btn-primary">Done</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll('[data-action="back"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onUserInteraction();
        if (onCloseOverride) onCloseOverride();
        else this.callbacks.onSelectScreen('menu');
      });
    });
    const syncAudio = () => {
      const m = (this.root.querySelector('#apex-set-mute') as HTMLInputElement)?.checked ?? false;
      const master = Number((this.root.querySelector('#apex-set-master') as HTMLInputElement)?.value ?? 75) / 100;
      const engine = Number((this.root.querySelector('#apex-set-engine') as HTMLInputElement)?.value ?? 65) / 100;
      const sfx = Number((this.root.querySelector('#apex-set-sfx') as HTMLInputElement)?.value ?? 85) / 100;
      const lm = this.root.querySelector('#apex-lbl-master');
      const le = this.root.querySelector('#apex-lbl-engine');
      const ls = this.root.querySelector('#apex-lbl-sfx');
      if (lm) lm.textContent = String(Math.round(master * 100));
      if (le) le.textContent = String(Math.round(engine * 100));
      if (ls) ls.textContent = String(Math.round(sfx * 100));
      this.callbacks.onSetAudio(m, master, engine, sfx);
    };
    ['#apex-set-mute', '#apex-set-master', '#apex-set-engine', '#apex-set-sfx'].forEach((sel) => {
      this.root.querySelector(sel)?.addEventListener('input', syncAudio);
      this.root.querySelector(sel)?.addEventListener('change', syncAudio);
    });
    this.root.querySelector('#apex-reset-set')?.addEventListener('click', () => {
      this.callbacks.onSetAudio(false, 0.75, 0.65, 0.85);
      this.renderSettings({ muted: false, masterVolume: 0.75, engineVolume: 0.65, sfxVolume: 0.85 }, onCloseOverride);
    });
  }

  public mountRaceHud(initial: HudRenderData): void {
    this.screen = 'racing';
    this.root.innerHTML = `
      <div class="apex-hud-top">
        <div class="apex-hud-box" style="display:flex;gap:14px;align-items:center;">
          <div>
            <div style="font-size:10px;color:#7DD3FC;font-weight:800;">POSITION</div>
            <div id="hud-pos" style="font-size:18px;font-weight:900;">1st / ${initial.totalRacers}</div>
          </div>
          <div style="width:1px;height:28px;background:rgba(148,163,184,0.2);"></div>
          <div>
            <div style="font-size:10px;color:#7DD3FC;font-weight:800;">LAP</div>
            <div id="hud-lap" style="font-size:18px;font-weight:900;">${initial.lap}/${initial.totalLaps}</div>
          </div>
          <div style="width:1px;height:28px;background:rgba(148,163,184,0.2);"></div>
          <div>
            <div id="hud-time" style="font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;">00:00.00</div>
            <div id="hud-best" style="font-size:10px;color:#94A3B8;font-variant-numeric:tabular-nums;">BEST --:--.--</div>
          </div>
        </div>

        <div class="apex-hud-box apex-speedo">
          <div style="display:flex;align-items:baseline;justify-content:center;gap:6px;">
            <span id="hud-speed" style="font-size:30px;font-weight:900;font-variant-numeric:tabular-nums;line-height:1;">0</span>
            <span style="font-size:11px;font-weight:800;color:#7DD3FC;">KM/H</span>
            <span id="hud-gear" style="margin-left:6px;padding:2px 6px;border-radius:6px;background:#0284C7;font-size:11px;font-weight:900;">G1</span>
          </div>
          <div class="apex-rpm-track"><div id="hud-rpm" class="apex-rpm-fill" style="width:15%;"></div></div>
        </div>

        <div class="apex-pe-auto" style="display:flex;gap:6px;">
          <button id="hud-cam-btn" type="button" class="apex-btn" style="padding:7px 10px;font-size:11px;">CAM</button>
          <button id="hud-reset-btn" type="button" class="apex-btn" style="padding:7px 10px;font-size:11px;" title="Recover to track (R)">R</button>
          <button id="hud-mute-btn" type="button" class="apex-btn" style="padding:7px 10px;font-size:11px;">SFX</button>
          <button id="hud-pause-btn" type="button" class="apex-btn" style="padding:7px 10px;font-size:11px;">PAUSE</button>
        </div>
      </div>

      <div id="hud-countdown" style="margin:auto;font-size:58px;font-weight:900;color:#38BDF8;text-shadow:0 6px 28px rgba(2,132,199,0.85);display:none;"></div>
      <div id="hud-alert" style="margin:8px auto 0;padding:6px 14px;border-radius:10px;background:rgba(7,10,16,0.86);border:1px solid rgba(56,189,248,0.55);font-size:12px;font-weight:900;letter-spacing:0.08em;color:#7DD3FC;display:none;"></div>

      <div class="apex-hud-bottom">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <div id="hud-drift" class="apex-pill" style="display:none;background:rgba(2,132,199,0.88);color:#FFFFFF;"></div>
            <div id="hud-warning" class="apex-pill" style="display:none;background:rgba(245,158,11,0.22);border-color:rgba(251,191,36,0.65);color:#FCD34D;"></div>
          </div>
          <div class="apex-hud-box" style="display:inline-flex;align-items:center;gap:12px;font-size:12px;margin-left:auto;">
            <span id="hud-integrity" style="font-weight:800;color:#38BDF8;">CHASSIS 100%</span>
            <span id="hud-cp" style="font-weight:800;color:#7DD3FC;">CP 0/${initial.totalCheckpoints}</span>
            <span id="hud-obj" style="color:#E2E8F0;font-weight:700;">${initial.objectiveSummary}</span>
          </div>
        </div>

        <div class="apex-touch-row">
          <div style="display:flex;gap:8px;">
            <button type="button" id="t-left" class="apex-touch-pad">◀</button>
            <button type="button" id="t-right" class="apex-touch-pad">▶</button>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" id="t-drift" class="apex-touch-pad">DRIFT</button>
            <button type="button" id="t-brake" class="apex-touch-pad">BRK</button>
            <button type="button" id="t-gas" class="apex-touch-pad gas">GAS</button>
          </div>
        </div>
      </div>
    `;

    this.hudPosEl = this.root.querySelector('#hud-pos');
    this.hudLapEl = this.root.querySelector('#hud-lap');
    this.hudTimeEl = this.root.querySelector('#hud-time');
    this.hudBestEl = this.root.querySelector('#hud-best');
    this.hudSpeedEl = this.root.querySelector('#hud-speed');
    this.hudGearEl = this.root.querySelector('#hud-gear');
    this.hudRpmEl = this.root.querySelector('#hud-rpm');
    this.hudDriftEl = this.root.querySelector('#hud-drift');
    this.hudObjectiveEl = this.root.querySelector('#hud-obj');
    this.hudCheckpointEl = this.root.querySelector('#hud-cp');
    this.hudCountdownEl = this.root.querySelector('#hud-countdown');
    this.hudCamBtn = this.root.querySelector('#hud-cam-btn');
    this.hudMuteBtn = this.root.querySelector('#hud-mute-btn');
    this.hudWarningEl = this.root.querySelector('#hud-warning');
    this.hudAlertEl = this.root.querySelector('#hud-alert');
    this.hudIntegrityEl = this.root.querySelector('#hud-integrity');

    this.bindClick('#hud-cam-btn', () => this.callbacks.onCycleCamera());
    this.bindClick('#hud-reset-btn', () => this.callbacks.onRecoverVehicle());
    this.bindClick('#hud-pause-btn', () => this.callbacks.onTogglePause());
    this.bindClick('#hud-mute-btn', () => this.callbacks.onToggleMuteQuick?.());

    this.bindTouchHold('#t-left', { steer: -1 }, { steer: 0 });
    this.bindTouchHold('#t-right', { steer: 1 }, { steer: 0 });
    this.bindTouchHold('#t-gas', { throttle: 1 }, { throttle: 0 });
    this.bindTouchHold('#t-brake', { brake: 1 }, { brake: 0 });
    this.bindTouchHold('#t-drift', { dash: true }, { dash: false });
  }

  public updateHud(data: HudRenderData): void {
    if (this.screen !== 'racing') return;
    if (this.hudPosEl) {
      this.hudPosEl.textContent =
        data.mode === 'time_trial'
          ? 'TIME TRIAL'
          : `${formatOrdinal(data.position)} / ${data.totalRacers}`;
    }
    if (this.hudLapEl) this.hudLapEl.textContent = `${data.lap}/${data.totalLaps}`;
    if (this.hudTimeEl) this.hudTimeEl.textContent = formatRaceTime(data.elapsedMs);
    if (this.hudBestEl) this.hudBestEl.textContent = `BEST ${formatRaceTime(data.bestLapMs)}`;
    if (this.hudSpeedEl) this.hudSpeedEl.textContent = String(data.speedKmh);
    if (this.hudGearEl) this.hudGearEl.textContent = data.gear === 0 ? 'R' : `G${data.gear}`;
    if (this.hudRpmEl) {
      const pct = Math.max(10, Math.min(100, Math.round((data.rpm / 7900) * 100)));
      this.hudRpmEl.style.width = `${pct}%`;
    }
    if (this.hudDriftEl) {
      if (data.isDrifting || data.totalDriftScore > 0) {
        this.hudDriftEl.style.display = 'inline-flex';
        this.hudDriftEl.textContent = data.isDrifting
          ? `DRIFT ${data.driftAngleDeg}° · ${data.totalDriftScore.toLocaleString()} PTS`
          : `DRIFT SCORE ${data.totalDriftScore.toLocaleString()}`;
      } else {
        this.hudDriftEl.style.display = 'none';
      }
    }
    if (this.hudCheckpointEl) {
      this.hudCheckpointEl.textContent = `CP ${data.checkpoint}/${data.totalCheckpoints}`;
    }
    if (this.hudObjectiveEl) {
      this.hudObjectiveEl.textContent =
        data.surface === 'grass'
          ? 'GRASS VERGE — STEER BACK TO ROAD'
          : data.surface === 'shoulder'
            ? 'GRAVEL SHOULDER · ' + data.objectiveSummary
            : data.surface === 'curb'
              ? 'RUMBLE CURB · ' + data.objectiveSummary
              : data.surface === 'drift_pad'
                ? 'LOW-GRIP DRIFT ZONE · ' + data.objectiveSummary
                : data.objectiveSummary;
    }
    if (this.hudIntegrityEl && data.integrity !== undefined) {
      this.hudIntegrityEl.textContent = `CHASSIS ${data.integrity}%`;
      this.hudIntegrityEl.style.color = data.integrity < 60 ? '#FCA5A5' : '#38BDF8';
    }
    if (this.hudWarningEl) {
      if (data.hazardWarning) {
        this.hudWarningEl.style.display = 'inline-flex';
        this.hudWarningEl.textContent = data.hazardWarning;
      } else {
        this.hudWarningEl.style.display = 'none';
      }
    }
    if (this.hudAlertEl) {
      if (data.raceAlert) {
        this.hudAlertEl.style.display = 'block';
        this.hudAlertEl.textContent = data.raceAlert;
      } else {
        this.hudAlertEl.style.display = 'none';
      }
    }
    if (this.hudCountdownEl) {
      if (data.countdownText) {
        this.hudCountdownEl.style.display = 'block';
        this.hudCountdownEl.textContent = data.countdownText;
      } else {
        this.hudCountdownEl.style.display = 'none';
      }
    }
    if (this.hudCamBtn) this.hudCamBtn.textContent = `CAM: ${data.cameraMode.toUpperCase()}`;
    if (this.hudMuteBtn) this.hudMuteBtn.textContent = data.muted ? 'MUTED' : 'SFX ON';
  }

  public renderPauseOverlay(level: RaceLevel): void {
    this.screen = 'paused';
    this.clearHudRefs();

    if (this.pauseSubModal === 'instructions') {
      this.root.innerHTML = renderInstructionsModalHtml(RACING_INSTRUCTIONS, {
        accentHex: '#38BDF8',
        secondaryHex: '#F97316',
        radiusPx: 18,
      });
      this.root.querySelector('[data-inst-close]')?.addEventListener('click', () => {
        this.pauseSubModal = null;
        this.renderPauseOverlay(level);
      });
      return;
    }

    if (this.pauseSubModal === 'settings') {
      const audio = this.callbacks.onGetAudioState?.() ?? {
        muted: false,
        masterVolume: 0.75,
        engineVolume: 0.65,
        sfxVolume: 0.85,
      };
      this.renderSettings(audio, () => {
        this.pauseSubModal = null;
        this.renderPauseOverlay(level);
      });
      return;
    }

    if (this.pauseSubModal === 'confirm_restart' || this.pauseSubModal === 'confirm_exit') {
      const isRestart = this.pauseSubModal === 'confirm_restart';
      this.root.innerHTML = renderConfirmModalHtml({
        title: isRestart ? 'Restart Stage?' : 'Exit to Main Menu?',
        message: 'Your current race position and lap progress will be lost.',
        confirmLabel: isRestart ? 'Restart' : 'Exit Race',
        danger: !isRestart,
        accentHex: '#38BDF8',
      });
      this.root.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
        this.pauseSubModal = null;
        this.renderPauseOverlay(level);
      });
      this.root.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
        const act = this.pauseSubModal;
        this.pauseSubModal = null;
        this.callbacks.onUserInteraction();
        if (act === 'confirm_restart') this.callbacks.onRestartRace();
        else this.callbacks.onQuitToMenu();
      });
      return;
    }

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Race Paused">
        <div class="pg-modal" style="max-width:360px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:rgba(56,189,248,0.45);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#F97316;text-transform:uppercase;">Race Paused &bull; Stage 0${level.order}</div>
          <h3 style="margin:0;font-size:23px;font-weight:900;color:#FFFFFF;">${level.name}</h3>
          <p style="margin:0 0 4px;font-size:12px;color:#94A3B8;">Race clock &amp; opponents are paused.</p>
          <button type="button" data-action="resume" class="pg-btn pg-btn-primary">Resume Race</button>
          <button type="button" data-action="restart" class="pg-btn pg-btn-secondary">Restart Stage</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" data-action="settings" class="pg-btn pg-btn-secondary" style="font-size:12px;">Audio Settings</button>
            <button type="button" data-action="help" class="pg-btn pg-btn-secondary" style="font-size:12px;">Instructions</button>
          </div>
          <button type="button" data-action="quit" class="pg-btn pg-btn-danger" style="background:rgba(244,63,94,0.14);border-color:rgba(251,113,133,0.4);color:#FDA4AF;">Exit to Main Menu</button>
        </div>
      </div>
    `;
    this.bindClick('[data-action="resume"]', () => this.callbacks.onTogglePause());
    this.bindClick('[data-action="restart"]', () => {
      this.pauseSubModal = 'confirm_restart';
      this.renderPauseOverlay(level);
    });
    this.bindClick('[data-action="settings"]', () => {
      this.pauseSubModal = 'settings';
      this.renderPauseOverlay(level);
    });
    this.bindClick('[data-action="help"]', () => {
      this.pauseSubModal = 'instructions';
      this.renderPauseOverlay(level);
    });
    this.bindClick('[data-action="quit"]', () => {
      this.pauseSubModal = 'confirm_exit';
      this.renderPauseOverlay(level);
    });
  }

  public renderResults(
    level: RaceLevel,
    mode: GameModeId,
    elapsedMs: number,
    bestLapMs: number | undefined,
    driftScore: number,
    position: number,
    totalRacers: number,
    summary: RaceCompletionSummary,
    nextLevel?: RaceLevel,
    autoCountdownSec = 0
  ): void {
    this.screen = 'results';
    this.clearHudRefs();

    const isVictory = summary.won;
    const starsHtml = [1, 2, 3]
      .map(
        (n, idx) =>
          `<span class="pg-star-reveal" style="animation-delay:${idx * 120}ms;">${renderStarSvg(
            summary.starsEarned >= n,
            34,
            '#38BDF8'
          )}</span>`
      )
      .join('');

    this.root.innerHTML = `
      <div class="pg-backdrop" role="dialog" aria-modal="true" aria-label="Race Results">
        <div class="pg-modal ${isVictory ? '' : 'pg-fail-enter'}" style="max-width:470px;text-align:center;--pg-accent:#38BDF8;--pg-accent-dark:#0284C7;border-color:${isVictory ? 'rgba(56,189,248,0.5)' : 'rgba(244,63,94,0.5)'};display:flex;flex-direction:column;gap:14px;">
          <div>
            <div class="${isVictory ? 'pg-trophy-float' : ''}" style="margin-bottom:4px;">
              ${isVictory ? renderTrophySvg('#38BDF8', 56) : renderFailShieldSvg(52)}
            </div>
            <div style="font-size:10px;font-weight:800;letter-spacing:0.16em;text-transform:uppercase;color:${isVictory ? '#38BDF8' : '#FDA4AF'};">
              ${isVictory ? `STAGE 0${level.order} COMPLETED` : 'RACE FAILED'}
            </div>
            <h2 style="margin:4px 0 2px;font-size:24px;font-weight:900;color:#FFFFFF;">${level.name}</h2>
            <p style="margin:0;font-size:12px;color:${isVictory ? '#7DD3FC' : '#FDA4AF'};">
              ${
                isVictory
                  ? mode === 'time_trial'
                    ? 'Time Trial Recorded'
                    : `Finished ${formatOrdinal(position)} of ${totalRacers}`
                  : summary.failureReason ?? 'Objective not completed. Try again!'
              }
            </p>
          </div>

          ${isVictory ? `<div style="display:flex;justify-content:center;gap:10px;">${starsHtml}</div>` : ''}

          <div class="pg-stat-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
            <div class="pg-stat-box">
              <div class="pg-stat-label">Position</div>
              <div class="pg-stat-val">${mode === 'time_trial' ? 'SOLO' : formatOrdinal(position)}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Race Time</div>
              <div class="pg-stat-val">${formatRaceTime(elapsedMs)}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">Best Lap</div>
              <div class="pg-stat-val" style="color:#38BDF8;">${formatRaceTime(bestLapMs)}${summary.isNewBestTime ? ' ★' : ''}</div>
            </div>
            <div class="pg-stat-box">
              <div class="pg-stat-label">${isVictory ? 'XP Earned' : 'Drift Score'}</div>
              <div class="pg-stat-val" style="color:#7DD3FC;">${isVictory ? `+${summary.xpAwarded} XP` : driftScore.toLocaleString()}</div>
            </div>
          </div>

          ${
            isVictory && (summary.unlockedCarName || summary.unlockedSkinName || summary.unlockedAchievement)
              ? `<div style="background:rgba(2,132,199,0.14);border:1px solid rgba(56,189,248,0.4);border-radius:12px;padding:10px 12px;font-size:12px;display:flex;flex-direction:column;gap:4px;">
                  ${summary.unlockedCarName ? `<div>Unlocked Sports Car: <strong>${summary.unlockedCarName}</strong></div>` : ''}
                  ${summary.unlockedSkinName ? `<div>Unlocked Metallic Paint: <strong>${summary.unlockedSkinName}</strong></div>` : ''}
                  ${summary.unlockedAchievement ? `<div>Achievement: <strong>${summary.unlockedAchievement.title}</strong></div>` : ''}
                </div>`
              : ''
          }

          ${
            isVictory && nextLevel
              ? `<div style="background:rgba(15,23,42,0.9);border:1px solid rgba(56,189,248,0.45);border-radius:12px;padding:10px 12px;text-align:center;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:11px;font-weight:800;color:#7DD3FC;letter-spacing:0.06em;">NEXT UP: LEVEL 0${nextLevel.order} – ${nextLevel.name.toUpperCase()}</div>
                  <div id="apex-next-countdown" style="font-size:15px;font-weight:900;color:#FFFFFF;">
                    Starting next level in ${autoCountdownSec}...
                  </div>
                </div>`
              : ''
          }

          <div style="display:flex;flex-direction:column;gap:8px;">
            ${
              isVictory && nextLevel
                ? `<button type="button" data-action="continue-now" class="pg-btn pg-btn-primary">Continue Now &rarr;</button>`
                : `<button type="button" data-action="retry" class="pg-btn pg-btn-primary">${isVictory ? 'Race Again' : 'Retry Stage'}</button>`
            }
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button type="button" data-action="levels" class="pg-btn pg-btn-secondary">Level Select</button>
              <button type="button" data-action="menu" class="pg-btn pg-btn-ghost">Main Menu</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.nextCountdownEl = this.root.querySelector('#apex-next-countdown');
    this.bindClick('[data-action="continue-now"]', () => {
      if (nextLevel) this.callbacks.onStartRace(nextLevel, nextLevel.order === 3 ? 'drift' : 'career');
    });
    this.bindClick('[data-action="retry"]', () => this.callbacks.onRestartRace());
    this.bindClick('[data-action="levels"]', () => {
      this.callbacks.onCancelAutoAdvance?.();
      this.callbacks.onSelectScreen('levels');
    });
    this.bindClick('[data-action="menu"]', () => {
      this.callbacks.onCancelAutoAdvance?.();
      this.callbacks.onQuitToMenu();
    });
  }

  public updateNextLevelCountdown(secondsRemaining: number): void {
    if (this.screen !== 'results' || !this.nextCountdownEl) return;
    this.nextCountdownEl.textContent =
      secondsRemaining > 0
        ? `Auto-starting next stage: ${secondsRemaining}`
        : 'GO! Loading Next Stage...';
  }

  private bindClick(selector: string, fn: () => void): void {
    const el = this.root.querySelector(selector);
    if (!el) return;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUserInteraction();
      fn();
    });
  }

  private bindTouchHold(
    selector: string,
    downPatch: Partial<TouchInputState>,
    upPatch: Partial<TouchInputState>
  ): void {
    const el = this.root.querySelector(selector);
    if (!el) return;
    const onDown = (e: Event) => {
      e.preventDefault();
      this.callbacks.onUserInteraction();
      this.callbacks.onTouchInput(downPatch);
    };
    const onUp = (e: Event) => {
      e.preventDefault();
      this.callbacks.onTouchInput(upPatch);
    };
    el.addEventListener('touchstart', onDown, { passive: false });
    el.addEventListener('touchend', onUp, { passive: false });
    el.addEventListener('mousedown', onDown);
    el.addEventListener('mouseup', onUp);
    el.addEventListener('mouseleave', onUp);
  }

  private clearHudRefs(): void {
    this.hudPosEl = null;
    this.hudLapEl = null;
    this.hudTimeEl = null;
    this.hudBestEl = null;
    this.hudSpeedEl = null;
    this.hudGearEl = null;
    this.hudRpmEl = null;
    this.hudDriftEl = null;
    this.hudObjectiveEl = null;
    this.hudCheckpointEl = null;
    this.hudCountdownEl = null;
    this.hudCamBtn = null;
    this.hudMuteBtn = null;
    this.hudWarningEl = null;
    this.hudAlertEl = null;
    this.hudIntegrityEl = null;
    this.nextCountdownEl = null;
  }

  public dispose(): void {
    this.clearHudRefs();
    this.root.remove();
  }
}
