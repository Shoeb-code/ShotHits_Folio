import { RUNNER_SKINS, RUNNER_WORLDS } from '../config/worlds.js';
import type {
  PowerUpKind,
  RunEvaluationResult,
  RunnerProgressState,
  RunnerSkinId,
  WorldDefinition,
  WorldId,
} from '../types.js';

export type RunnerScreen = 'map' | 'skins' | 'racing' | 'paused' | 'results';

export interface RunnerHudState {
  world: WorldDefinition;
  score: number;
  distance: number;
  coins: number;
  bestScore: number;
  missionLabel: string;
  missionPct: number;
  activePowerUp?: { kind: PowerUpKind; label: string; pct: number };
  hasShield: boolean;
  doubleCoins: boolean;
  muted: boolean;
  toast?: string;
}

export interface RunnerUICallbacks {
  onSelectWorld(worldId: WorldId): void;
  onPlayWorld(world: WorldDefinition): void;
  onOpenSkins(): void;
  onBackToMap(): void;
  onSelectOrBuySkin(skinId: RunnerSkinId): void;
  onTogglePause(): void;
  onRestart(): void;
  onToggleMute(): void;
  onTouchLane(delta: -1 | 1): void;
  onTouchJump(): void;
  onTouchSlide(): void;
  onUserInteract(): void;
}

const STYLE_ID = 'stratos-cartoon-ui-styles-v2';

function injectStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    .sr-overlay { position: absolute; inset: 0; pointer-events: none; font-family: "Fredoka", "Nunito", ui-rounded, ui-sans-serif, system-ui, sans-serif; color: #FFFFFF; z-index: 15; display: flex; flex-direction: column; overflow: hidden; }
    .sr-pe { pointer-events: auto; }
    .sr-btn {
      pointer-events: auto;
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 10px 18px; border-radius: 16px; border: 2px solid rgba(255,255,255,0.28);
      font-weight: 900; font-size: 14px; letter-spacing: 0.03em; cursor: pointer;
      transition: transform 0.12s ease, box-shadow 0.12s ease, filter 0.12s ease;
      text-transform: uppercase;
    }
    .sr-btn:hover:not(:disabled) { transform: translateY(-2px); filter: brightness(1.06); }
    .sr-btn:active:not(:disabled) { transform: translateY(2px); }
    .sr-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .sr-btn-primary {
      background: #0EA5E9; color: #FFFFFF;
      border-color: #7DD3FC;
      box-shadow: 0 5px 0 #0369A1, 0 12px 24px -8px rgba(2,132,199,0.7);
    }
    .sr-btn-gold {
      background: #F59E0B; color: #1E1B4B;
      border-color: #FDE68A;
      box-shadow: 0 5px 0 #B45309, 0 12px 24px -8px rgba(245,158,11,0.7);
    }
    .sr-btn-mint {
      background: #10B981; color: #FFFFFF;
      border-color: #6EE7B7;
      box-shadow: 0 5px 0 #047857, 0 12px 24px -8px rgba(16,185,129,0.65);
    }
    .sr-btn-navy {
      background: #1E293B; color: #F8FAFC;
      border-color: #475569;
      box-shadow: 0 4px 0 #0F172A;
    }
    .sr-card {
      background: #0F172A;
      border: 3px solid #38BDF8;
      border-radius: 26px;
      box-shadow: 0 10px 0 rgba(2,6,23,0.65), 0 28px 60px -12px rgba(0,0,0,0.75);
    }
    .sr-hud-pill {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 6px 13px; border-radius: 999px;
      background: rgba(15, 23, 42, 0.86);
      border: 2px solid rgba(255,255,255,0.22);
      box-shadow: 0 4px 0 rgba(2,6,23,0.55);
      font-weight: 900; font-size: 13px;
    }
    @keyframes sr-pop {
      0% { transform: scale(0.72) translateY(18px); opacity: 0; }
      70% { transform: scale(1.05) translateY(-3px); opacity: 1; }
      100% { transform: scale(1) translateY(0); opacity: 1; }
    }
    @keyframes sr-star-in {
      0% { transform: scale(0) rotate(-35deg); opacity: 0; }
      70% { transform: scale(1.25) rotate(8deg); opacity: 1; }
      100% { transform: scale(1) rotate(0); opacity: 1; }
    }
    .sr-pop-anim { animation: sr-pop 0.34s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    .sr-star-anim { display: inline-block; animation: sr-star-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .sr-touch-row { display: none; justify-content: space-between; align-items: flex-end; gap: 10px; padding: 0 14px 12px; }
    @media (max-width: 820px), (pointer: coarse) {
      .sr-touch-row { display: flex; }
    }
    .sr-tbtn {
      pointer-events: auto; width: 56px; height: 54px; border-radius: 16px;
      border: 2px solid rgba(255,255,255,0.4); color: #FFF; font-weight: 900; font-size: 14px;
      box-shadow: 0 4px 0 rgba(0,0,0,0.45); touch-action: manipulation;
    }
    .sr-island-btn {
      position: absolute; transform: translate(-50%, -50%);
      padding: 9px 13px; border-radius: 20px; border: 3px solid #FFF;
      font-weight: 900; font-size: 12px; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 96px;
      box-shadow: 0 6px 0 rgba(2,6,23,0.65), 0 14px 26px -8px rgba(0,0,0,0.65);
      transition: transform 0.15s ease;
    }
    .sr-island-btn:hover { transform: translate(-50%, -56%) scale(1.06); }
    .sr-island-btn.selected { transform: translate(-50%, -56%) scale(1.1); outline: 4px solid #FACC15; }
  `;
  document.head.appendChild(s);
}

function renderTrophySvg(isVictory: boolean, isRecord: boolean): string {
  const fill = isRecord ? '#FACC15' : isVictory ? '#38BDF8' : '#FB7185';
  const rim = isRecord ? '#FEF08A' : isVictory ? '#BAE6FD' : '#FECDD3';
  return `
    <svg width="72" height="72" viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <circle cx="40" cy="40" r="36" fill="${fill}" fill-opacity="0.22" stroke="${rim}" stroke-width="3"/>
      ${
        isVictory
          ? `<path d="M26 20 H54 V38 C54 47 47 54 40 54 C33 54 26 47 26 38 Z" fill="${fill}" stroke="#FFF" stroke-width="3"/>
             <path d="M26 26 H18 C18 35 22 40 26 40" stroke="${rim}" stroke-width="4" fill="none" stroke-linecap="round"/>
             <path d="M54 26 H62 C62 35 58 40 54 40" stroke="${rim}" stroke-width="4" fill="none" stroke-linecap="round"/>
             <rect x="36" y="54" width="8" height="9" fill="${rim}"/>
             <rect x="28" y="61" width="24" height="7" rx="3" fill="${fill}" stroke="#FFF" stroke-width="2"/>
             <polygon points="40,26 42.5,32 49,32.5 44,36.5 45.5,43 40,39.5 34.5,43 36,36.5 31,32.5 37.5,32" fill="#FFF"/>`
          : `<circle cx="40" cy="40" r="18" fill="${fill}" stroke="#FFF" stroke-width="3"/>
             <circle cx="33" cy="36" r="2.8" fill="#1E1B4B"/>
             <circle cx="47" cy="36" r="2.8" fill="#1E1B4B"/>
             <path d="M32 48 Q40 42 48 48" stroke="#1E1B4B" stroke-width="3.2" stroke-linecap="round" fill="none"/>`
      }
    </svg>
  `;
}

export class RunnerUI {
  private root: HTMLDivElement;
  private screen: RunnerScreen = 'map';
  private callbacks: RunnerUICallbacks;
  private confettiRaf: number | null = null;
  private toastTimer = 0;

  private hudScoreEl: HTMLElement | null = null;
  private hudDistEl: HTMLElement | null = null;
  private hudBestEl: HTMLElement | null = null;
  private hudCoinsEl: HTMLElement | null = null;
  private hudMissionTextEl: HTMLElement | null = null;
  private hudMissionBarEl: HTMLElement | null = null;
  private hudPowerEl: HTMLElement | null = null;
  private hudPowerBarEl: HTMLElement | null = null;
  private hudMuteBtn: HTMLElement | null = null;
  private hudToastEl: HTMLElement | null = null;

  constructor(container: HTMLElement, callbacks: RunnerUICallbacks) {
    injectStyles();
    this.callbacks = callbacks;
    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }
    this.root = document.createElement('div');
    this.root.className = 'sr-overlay';
    container.appendChild(this.root);
  }

  private stopConfetti(): void {
    if (this.confettiRaf !== null) {
      cancelAnimationFrame(this.confettiRaf);
      this.confettiRaf = null;
    }
  }

  private clearHudRefs(): void {
    this.hudScoreEl = null;
    this.hudDistEl = null;
    this.hudBestEl = null;
    this.hudCoinsEl = null;
    this.hudMissionTextEl = null;
    this.hudMissionBarEl = null;
    this.hudPowerEl = null;
    this.hudPowerBarEl = null;
    this.hudMuteBtn = null;
    this.hudToastEl = null;
  }

  public renderWorldMap(
    progress: RunnerProgressState,
    selectedWorld: WorldDefinition,
    isUnlocked: (id: WorldId) => boolean,
    muted: boolean
  ): void {
    this.stopConfetti();
    this.clearHudRefs();
    this.screen = 'map';

    const totalStars = Object.values(progress.worlds).reduce((a, b) => a + (b.stars ?? 0), 0);
    const maxStars = RUNNER_WORLDS.length * 3;
    const selUnlocked = isUnlocked(selectedWorld.id);
    const selRec = progress.worlds[selectedWorld.id];

    const pathD = RUNNER_WORLDS.map(
      (w, idx) => `${idx === 0 ? 'M' : 'L'}${w.mapPos.xPct * 10},${w.mapPos.yPct * 3.2}`
    ).join(' ');

    const islandsHtml = RUNNER_WORLDS.map((w) => {
      const unlocked = isUnlocked(w.id);
      const rec = progress.worlds[w.id];
      const active = w.id === selectedWorld.id;
      const starDots = [1, 2, 3]
        .map((n) => `<span style="color:${n <= (rec?.stars ?? 0) ? '#FACC15' : 'rgba(255,255,255,0.35)'};">★</span>`)
        .join('');
      return `
        <button
          type="button"
          data-world="${w.id}"
          class="sr-island-btn sr-pe ${active ? 'selected' : ''}"
          style="left:${w.mapPos.xPct}%;top:${w.mapPos.yPct}%;background:${unlocked ? w.accentHex : '#334155'};opacity:${unlocked ? 1 : 0.85};"
        >
          <span style="font-size:10px;opacity:0.9;">WORLD ${w.order} ${unlocked ? '' : '· LOCKED'}</span>
          <span style="font-size:13px;">${w.name}</span>
          <span style="font-size:12px;line-height:1;">${starDots}</span>
        </button>
      `;
    }).join('');

    const missionsHtml = selectedWorld.missions
      .map((m) => {
        const done = selRec?.completedMissionIds.includes(m.id);
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:800;padding:4px 8px;border-radius:10px;background:${done ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.06)'};border:1px solid ${done ? '#10B981' : 'rgba(255,255,255,0.1)'};">
            <span>${done ? '✓' : '○'} ${m.label}</span>
          </div>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div style="display:flex;flex-direction:column;justify-content:space-between;height:100%;padding:14px;background:linear-gradient(180deg,rgba(7,14,28,0.62) 0%,rgba(7,14,28,0.28) 45%,rgba(7,14,28,0.82) 100%);">
        <!-- Top Player Bar -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="sr-hud-pill" style="background:#0284C7;border-color:#7DD3FC;">STRATOS RUNNER</span>
            <span class="sr-hud-pill">LVL ${progress.playerLevel} · ${progress.xp} XP</span>
            <span class="sr-hud-pill" style="color:#FDE047;">★ ${totalStars}/${maxStars}</span>
            <span class="sr-hud-pill" style="color:#FDE047;">● ${progress.walletCoins.toLocaleString()}</span>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" data-action="skins" class="sr-btn sr-btn-gold" style="padding:7px 14px;font-size:12px;">SKINS</button>
            <button type="button" data-action="mute" class="sr-btn sr-btn-navy" style="padding:7px 12px;font-size:12px;">${muted ? 'SFX OFF' : 'SFX ON'}</button>
          </div>
        </div>

        <!-- Floating-Island Adventure Map -->
        <div style="position:relative;flex:1;min-height:175px;margin:8px 0;">
          <svg viewBox="0 0 1000 320" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;">
            <path d="${pathD}" stroke="rgba(255,255,255,0.68)" stroke-width="6" stroke-dasharray="14 12" fill="none" stroke-linecap="round"/>
          </svg>
          ${islandsHtml}
        </div>

        <!-- Bottom Selected World Dock -->
        <div class="sr-card sr-pe" style="padding:14px 18px;border-color:${selectedWorld.accentHex};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
          <div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:5px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="padding:2px 9px;border-radius:999px;background:${selectedWorld.accentHex};font-size:10px;font-weight:900;text-transform:uppercase;">WORLD ${selectedWorld.order} · ${selectedWorld.difficulty}</span>
              <span style="font-size:11px;font-weight:800;color:#CBD5E1;">Best: ${(selRec?.bestScore ?? 0).toLocaleString()} · ${selRec?.bestDistance ?? 0}m</span>
            </div>
            <h2 style="margin:0;font-size:21px;font-weight:900;letter-spacing:-0.01em;">${selectedWorld.name}</h2>
            <p style="margin:0;font-size:12px;color:#CBD5E1;">${selectedWorld.tagline}</p>
          </div>

          <div style="display:flex;flex-direction:column;gap:4px;min-width:190px;max-width:240px;">
            ${missionsHtml}
          </div>

          <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
            ${
              selUnlocked
                ? `<button type="button" data-action="play-world" class="sr-btn sr-btn-mint" style="padding:13px 28px;font-size:16px;">▶ PLAY</button>`
                : `<button type="button" disabled class="sr-btn sr-btn-navy" style="padding:12px 22px;font-size:12px;">NEED ${selectedWorld.unlockStarsRequired} ★ &amp; CLEAR PREV</button>`
            }
            <span style="font-size:10px;font-weight:800;color:#FDE047;">+${selectedWorld.rewards.xp} XP · +${selectedWorld.rewards.bonusCoins} BONUS</span>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onUserInteract();
        if (btn.dataset.world) this.callbacks.onSelectWorld(btn.dataset.world as WorldId);
      });
    });
    this.bindClick('[data-action="play-world"]', () => this.callbacks.onPlayWorld(selectedWorld));
    this.bindClick('[data-action="skins"]', () => this.callbacks.onOpenSkins());
    this.bindClick('[data-action="mute"]', () => this.callbacks.onToggleMute());
  }

  public renderSkins(progress: RunnerProgressState): void {
    this.stopConfetti();
    this.clearHudRefs();
    this.screen = 'skins';

    const cards = RUNNER_SKINS.map((sk) => {
      const owned = progress.unlockedSkinIds.includes(sk.id);
      const equipped = progress.selectedSkinId === sk.id;
      const canBuy = progress.walletCoins >= sk.costCoins;
      return `
        <div style="padding:12px;border-radius:18px;background:rgba(30,41,59,0.92);border:2px solid ${equipped ? '#FACC15' : 'rgba(255,255,255,0.16)'};display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:36px;height:36px;border-radius:12px;background:${sk.outfitHex};border:3px solid ${sk.accentHex};"></div>
            <div>
              <div style="font-size:14px;font-weight:900;">${sk.name}</div>
              <div style="font-size:11px;color:#CBD5E1;">${sk.tagline}</div>
            </div>
          </div>
          <button type="button" data-skin="${sk.id}" ${owned || canBuy ? '' : 'disabled'} class="sr-btn ${equipped ? 'sr-btn-gold' : owned ? 'sr-btn-primary' : 'sr-btn-mint'}" style="padding:7px 12px;font-size:11px;white-space:nowrap;">
            ${equipped ? 'EQUIPPED' : owned ? 'SELECT' : `● ${sk.costCoins}`}
          </button>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:stretch;height:100%;padding:16px;gap:14px;flex-wrap:wrap;">
        <div style="display:flex;flex-direction:column;justify-content:space-between;">
          <button type="button" data-action="back" class="sr-btn sr-btn-navy">← World Map</button>
          <span class="sr-hud-pill" style="color:#FDE047;align-self:flex-start;">WALLET: ● ${progress.walletCoins.toLocaleString()}</span>
        </div>
        <div class="sr-card sr-pe" style="width:100%;max-width:380px;padding:18px;display:flex;flex-direction:column;gap:10px;max-height:100%;overflow-y:auto;">
          <h3 style="margin:0;font-size:20px;font-weight:900;">Runner Outfits</h3>
          ${cards}
        </div>
      </div>
    `;

    this.bindClick('[data-action="back"]', () => this.callbacks.onBackToMap());
    this.root.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onUserInteract();
        if (btn.dataset.skin) this.callbacks.onSelectOrBuySkin(btn.dataset.skin as RunnerSkinId);
      });
    });
  }

  public mountHud(initial: RunnerHudState): void {
    this.stopConfetti();
    this.screen = 'racing';
    this.root.innerHTML = `
      <!-- Top Cartoon HUD -->
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:12px 14px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div class="sr-hud-pill" style="background:#0284C7;border-color:#7DD3FC;font-size:15px;">
            <span style="font-size:10px;opacity:0.85;">SCORE</span>
            <span id="sr-score">${initial.score.toLocaleString()}</span>
          </div>
          <div class="sr-hud-pill">
            <span id="sr-dist">${initial.distance}m</span>
          </div>
          <div class="sr-hud-pill" style="font-size:11px;color:#BAE6FD;">
            BEST <span id="sr-best">${initial.bestScore.toLocaleString()}</span>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;">
          <div class="sr-hud-pill" style="color:#FDE047;border-color:#FACC15;">
            ● <span id="sr-coins">${initial.coins}</span>
          </div>
          <button id="sr-mute-btn" type="button" class="sr-btn sr-btn-navy" style="padding:7px 11px;font-size:11px;">${initial.muted ? 'OFF' : 'SFX'}</button>
          <button id="sr-pause-btn" type="button" class="sr-btn sr-btn-gold" style="padding:7px 12px;font-size:11px;">PAUSE</button>
        </div>
      </div>

      <!-- Toast Notification -->
      <div id="sr-toast" style="margin:6px auto 0;padding:6px 14px;border-radius:999px;background:#FACC15;color:#1E1B4B;font-size:12px;font-weight:900;box-shadow:0 4px 0 #B45309;display:none;"></div>

      <!-- Bottom Mission Progress + Active Power-Up + Mobile Controls -->
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 14px 10px;flex-wrap:wrap;">
          <div class="sr-hud-pill" style="flex-direction:column;align-items:flex-start;gap:4px;border-radius:14px;min-width:190px;">
            <span id="sr-mission-text" style="font-size:11px;color:#BAE6FD;">${initial.missionLabel}</span>
            <div style="width:100%;height:6px;background:rgba(255,255,255,0.16);border-radius:99px;overflow:hidden;">
              <div id="sr-mission-bar" style="height:100%;width:${Math.min(100, initial.missionPct)}%;background:#10B981;transition:width 0.15s linear;"></div>
            </div>
          </div>

          <div id="sr-power" class="sr-hud-pill" style="display:none;flex-direction:column;align-items:flex-start;gap:3px;border-radius:14px;border-color:#FACC15;min-width:130px;">
            <span id="sr-power-label" style="font-size:11px;color:#FDE047;">POWER-UP</span>
            <div style="width:100%;height:6px;background:rgba(255,255,255,0.16);border-radius:99px;overflow:hidden;">
              <div id="sr-power-bar" style="height:100%;width:100%;background:#FACC15;"></div>
            </div>
          </div>
        </div>

        <div class="sr-touch-row">
          <div style="display:flex;gap:8px;">
            <button id="sr-t-left" type="button" class="sr-tbtn" style="background:#0284C7;">◀</button>
            <button id="sr-t-right" type="button" class="sr-tbtn" style="background:#0284C7;">▶</button>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="sr-t-slide" type="button" class="sr-tbtn" style="background:#F97316;width:72px;font-size:12px;">SLIDE</button>
            <button id="sr-t-jump" type="button" class="sr-tbtn" style="background:#10B981;width:72px;font-size:12px;">JUMP</button>
          </div>
        </div>
      </div>
    `;

    this.hudScoreEl = this.root.querySelector('#sr-score');
    this.hudDistEl = this.root.querySelector('#sr-dist');
    this.hudBestEl = this.root.querySelector('#sr-best');
    this.hudCoinsEl = this.root.querySelector('#sr-coins');
    this.hudMissionTextEl = this.root.querySelector('#sr-mission-text');
    this.hudMissionBarEl = this.root.querySelector('#sr-mission-bar');
    this.hudPowerEl = this.root.querySelector('#sr-power');
    this.hudPowerBarEl = this.root.querySelector('#sr-power-bar');
    this.hudMuteBtn = this.root.querySelector('#sr-mute-btn');
    this.hudToastEl = this.root.querySelector('#sr-toast');

    this.bindClick('#sr-pause-btn', () => this.callbacks.onTogglePause());
    this.bindClick('#sr-mute-btn', () => this.callbacks.onToggleMute());
    this.bindClick('#sr-t-left', () => this.callbacks.onTouchLane(-1));
    this.bindClick('#sr-t-right', () => this.callbacks.onTouchLane(1));
    this.bindClick('#sr-t-slide', () => this.callbacks.onTouchSlide());
    this.bindClick('#sr-t-jump', () => this.callbacks.onTouchJump());
  }

  public showToast(msg: string): void {
    if (!this.hudToastEl) return;
    this.hudToastEl.textContent = msg;
    this.hudToastEl.style.display = 'inline-block';
    this.toastTimer = 1.6;
  }

  public updateHud(data: RunnerHudState, dtSec = 0.08): void {
    if (this.screen !== 'racing') return;
    if (this.hudScoreEl) this.hudScoreEl.textContent = data.score.toLocaleString();
    if (this.hudDistEl) this.hudDistEl.textContent = `${Math.round(data.distance)}m`;
    if (this.hudBestEl) this.hudBestEl.textContent = data.bestScore.toLocaleString();
    if (this.hudCoinsEl) this.hudCoinsEl.textContent = data.doubleCoins ? `${data.coins} (2×)` : String(data.coins);
    if (this.hudMissionTextEl) this.hudMissionTextEl.textContent = data.missionLabel;
    if (this.hudMissionBarEl) this.hudMissionBarEl.style.width = `${Math.max(0, Math.min(100, data.missionPct))}%`;
    if (this.hudMuteBtn) this.hudMuteBtn.textContent = data.muted ? 'OFF' : 'SFX';

    if (this.hudPowerEl && this.hudPowerBarEl) {
      if (data.activePowerUp) {
        this.hudPowerEl.style.display = 'inline-flex';
        const lbl = this.hudPowerEl.querySelector('#sr-power-label');
        if (lbl) lbl.textContent = data.activePowerUp.label;
        this.hudPowerBarEl.style.width = `${Math.max(0, Math.min(100, data.activePowerUp.pct))}%`;
      } else {
        this.hudPowerEl.style.display = 'none';
      }
    }

    if (this.toastTimer > 0 && this.hudToastEl) {
      this.toastTimer -= dtSec;
      if (this.toastTimer <= 0) this.hudToastEl.style.display = 'none';
    }
  }

  public renderPause(muted: boolean): void {
    this.clearHudRefs();
    this.screen = 'paused';
    this.root.innerHTML = `
      <div class="sr-pe" style="position:absolute;inset:0;background:rgba(6,11,22,0.62);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:16px;">
        <div class="sr-card sr-pop-anim" style="width:100%;max-width:320px;padding:24px;text-align:center;display:flex;flex-direction:column;gap:10px;border-color:#FACC15;">
          <div style="font-size:11px;font-weight:900;color:#FDE047;letter-spacing:0.14em;">TAKING A BREATHER</div>
          <h2 style="margin:0 0 6px;font-size:26px;font-weight:900;">PAUSED</h2>
          <button type="button" data-action="resume" class="sr-btn sr-btn-mint">▶ RESUME</button>
          <button type="button" data-action="restart" class="sr-btn sr-btn-primary">↻ RESTART</button>
          <button type="button" data-action="mute" class="sr-btn sr-btn-navy">${muted ? 'SOUND OFF' : 'SOUND ON'}</button>
          <button type="button" data-action="map" class="sr-btn sr-btn-navy">← WORLD MAP</button>
        </div>
      </div>
    `;
    this.bindClick('[data-action="resume"]', () => this.callbacks.onTogglePause());
    this.bindClick('[data-action="restart"]', () => this.callbacks.onRestart());
    this.bindClick('[data-action="mute"]', () => this.callbacks.onToggleMute());
    this.bindClick('[data-action="map"]', () => this.callbacks.onBackToMap());
  }

  public renderResultPopup(
    world: WorldDefinition,
    score: number,
    distance: number,
    coins: number,
    evalRes: RunEvaluationResult,
    crashReason?: string
  ): void {
    this.clearHudRefs();
    this.stopConfetti();
    this.screen = 'results';

    const isVictory = evalRes.completedTarget;
    const isRecord = evalRes.isNewRecord && score > 0;
    const nextWorld = evalRes.unlockedWorld;

    const heading = isRecord && isVictory
      ? 'NEW RECORD!'
      : isVictory
        ? 'AWESOME RUN!'
        : 'OH NO! THAT WAS CLOSE!';
    const subtitle = isVictory
      ? nextWorld
        ? `You unlocked ${nextWorld.name}! Ready for the next adventure?`
        : 'You went further than ever. Ready for another adventure?'
      : crashReason
        ? `${crashReason} — try again and beat ${world.targetDistance}m!`
        : `Reach ${world.targetDistance}m to clear ${world.name}!`;

    const borderColor = isRecord ? '#FACC15' : isVictory ? '#38BDF8' : '#FB7185';
    const starsHtml = [1, 2, 3]
      .map(
        (n, idx) =>
          `<span class="sr-star-anim" style="animation-delay:${idx * 0.14}s;font-size:36px;color:${n <= evalRes.starsEarned ? '#FACC15' : '#334155'};text-shadow:${n <= evalRes.starsEarned ? '0 4px 0 #B45309' : 'none'};">★</span>`
      )
      .join(' ');

    this.root.innerHTML = `
      <div class="sr-pe" style="position:absolute;inset:0;background:rgba(6,11,22,0.52);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;">
        <canvas id="sr-confetti" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></canvas>
        <div class="sr-card sr-pop-anim" style="position:relative;z-index:2;width:100%;max-width:450px;padding:22px 24px;border-color:${borderColor};display:flex;flex-direction:column;gap:14px;text-align:center;">
          <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
            ${renderTrophySvg(isVictory, isRecord)}
            <span style="padding:3px 12px;border-radius:999px;background:${isVictory ? '#0284C7' : '#E11D48'};font-size:10px;font-weight:900;letter-spacing:0.12em;text-transform:uppercase;margin-top:4px;">
              ${world.name} · WORLD ${world.order}
            </span>
            <h2 style="margin:4px 0 0;font-size:28px;font-weight:900;letter-spacing:-0.01em;color:${isRecord ? '#FDE047' : '#FFFFFF'};">${heading}</h2>
            <p style="margin:2px 0 0;font-size:13px;color:#CBD5E1;max-width:340px;">${subtitle}</p>
            ${isVictory ? `<div style="margin-top:6px;">${starsHtml}</div>` : ''}
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;">
            <div style="padding:10px;border-radius:16px;background:#1E293B;border:2px solid rgba(56,189,248,0.35);">
              <div style="font-size:10px;font-weight:900;color:#7DD3FC;text-transform:uppercase;">Final Score</div>
              <div id="sr-res-score" style="font-size:22px;font-weight:900;">0</div>
              ${isRecord ? `<div style="font-size:10px;font-weight:900;color:#FACC15;">PREV BEST ${evalRes.previousBestScore.toLocaleString()}</div>` : ''}
            </div>
            <div style="padding:10px;border-radius:16px;background:#1E293B;border:2px solid rgba(255,255,255,0.14);">
              <div style="font-size:10px;font-weight:900;color:#7DD3FC;text-transform:uppercase;">Distance</div>
              <div style="font-size:22px;font-weight:900;">${Math.round(distance)}m</div>
              <div style="font-size:10px;font-weight:800;color:#94A3B8;">GOAL ${world.targetDistance}m</div>
            </div>
            <div style="padding:10px;border-radius:16px;background:#1E293B;border:2px solid rgba(250,204,21,0.38);">
              <div style="font-size:10px;font-weight:900;color:#FDE047;text-transform:uppercase;">${world.coinLabel}</div>
              <div style="font-size:20px;font-weight:900;color:#FDE047;">+${evalRes.coinsEarnedTotal}</div>
              ${evalRes.bonusCoinsAwarded > 0 ? `<div style="font-size:10px;color:#6EE7B7;font-weight:800;">INCL. +${evalRes.bonusCoinsAwarded} BONUS</div>` : ''}
            </div>
            <div style="padding:10px;border-radius:16px;background:#1E293B;border:2px solid rgba(16,185,129,0.38);">
              <div style="font-size:10px;font-weight:900;color:#6EE7B7;text-transform:uppercase;">XP Earned</div>
              <div style="font-size:20px;font-weight:900;color:#6EE7B7;">+${evalRes.xpAwarded} XP</div>
              ${evalRes.newlyCompletedMissions.length > 0 ? `<div style="font-size:10px;color:#FDE047;font-weight:800;">+${evalRes.newlyCompletedMissions.length} MISSION!</div>` : ''}
            </div>
          </div>

          ${
            nextWorld
              ? `<div style="padding:10px 14px;border-radius:16px;background:rgba(16,185,129,0.2);border:2px solid #10B981;font-size:12px;font-weight:900;color:#A7F3D0;">
                  WORLD ${nextWorld.order} UNLOCKED: ${nextWorld.name.toUpperCase()}!
                </div>`
              : evalRes.unlockedAchievement
                ? `<div style="padding:10px 14px;border-radius:16px;background:rgba(250,204,21,0.18);border:2px solid #FACC15;font-size:12px;font-weight:900;color:#FEF08A;">
                    ACHIEVEMENT: ${evalRes.unlockedAchievement.title}
                  </div>`
                : ''
          }

          <div style="display:flex;flex-direction:column;gap:8px;margin-top:2px;">
            ${
              nextWorld
                ? `<button type="button" data-action="next" class="sr-btn sr-btn-mint" style="padding:13px;font-size:15px;">NEXT ADVENTURE →</button>`
                : ''
            }
            <button type="button" data-action="again" class="sr-btn ${nextWorld ? 'sr-btn-primary' : 'sr-btn-gold'}" style="padding:13px;font-size:15px;">
              ${isVictory ? '▶ RUN AGAIN' : '↻ TRY AGAIN'}
            </button>
            <button type="button" data-action="map" class="sr-btn sr-btn-navy" style="padding:10px;font-size:12px;">
              ← BACK TO WORLD
            </button>
          </div>
        </div>
      </div>
    `;

    // Animated score roll-up counter
    const scoreEl = this.root.querySelector('#sr-res-score');
    if (scoreEl) {
      const start = performance.now();
      const dur = 520;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        scoreEl.textContent = Math.round(score * eased).toLocaleString();
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    if (isVictory || isRecord) {
      this.startConfetti();
    }

    this.bindClick('[data-action="again"]', () => this.callbacks.onRestart());
    this.bindClick('[data-action="map"]', () => this.callbacks.onBackToMap());
    if (nextWorld) {
      this.bindClick('[data-action="next"]', () => this.callbacks.onPlayWorld(nextWorld));
    }
  }

  private startConfetti(): void {
    const canvas = this.root.querySelector('#sr-confetti') as HTMLCanvasElement | null;
    if (!canvas) return;
    canvas.width = this.root.clientWidth || 800;
    canvas.height = this.root.clientHeight || 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = ['#FACC15', '#38BDF8', '#FB7185', '#10B981', '#A78BFA', '#F97316'];
    const particles = Array.from({ length: 65 }, (_, i) => ({
      x: canvas.width * 0.5 + (Math.random() - 0.5) * 180,
      y: canvas.height * 0.3 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 6.5,
      vy: -4.5 - Math.random() * 5,
      size: 6 + (i % 6),
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.2,
      color: palette[i % palette.length],
    }));

    const loop = () => {
      if (this.screen !== 'results') return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.vy += 0.16;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      }
      this.confettiRaf = requestAnimationFrame(loop);
    };
    this.confettiRaf = requestAnimationFrame(loop);
  }

  private bindClick(selector: string, fn: () => void): void {
    const el = this.root.querySelector(selector);
    if (!el) return;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUserInteract();
      fn();
    });
  }

  public dispose(): void {
    this.stopConfetti();
    this.clearHudRefs();
    this.root.remove();
  }
}
