export interface GameUiTheme {
  accentHex: string;
  secondaryHex?: string;
  surfaceBg?: string;
  radiusPx?: number;
}

export interface GameInstructionSpec {
  gameTitle: string;
  subtitle: string;
  objective: string;
  howToPlay: string[];
  scoringRules: string[];
  specialMechanics: string[];
  controls: Array<{ action: string; keys: string[] }>;
}

const UI_KIT_STYLE_ID = 'playgrid-game-ui-kit-v1';

export function escapeUiHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function injectGameUiKitStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(UI_KIT_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = UI_KIT_STYLE_ID;
  style.textContent = `
    @keyframes pgModalEnter {
      0% { opacity: 0; transform: translateY(10px) scale(0.95); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes pgStarReveal {
      0% { opacity: 0; transform: scale(0.3) rotate(-18deg); }
      72% { opacity: 1; transform: scale(1.18) rotate(4deg); }
      100% { opacity: 1; transform: scale(1) rotate(0deg); }
    }
    @keyframes pgFailShake {
      0%, 100% { transform: translateX(0); }
      20% { transform: translateX(-5px); }
      45% { transform: translateX(5px); }
      70% { transform: translateX(-3px); }
      85% { transform: translateX(2px); }
    }
    @keyframes pgTrophyFloat {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-4px); }
    }
    .pg-backdrop {
      position: absolute;
      inset: 0;
      z-index: 40;
      background: radial-gradient(circle at 50% 20%, rgba(15, 23, 42, 0.78), rgba(3, 7, 18, 0.9) 75%);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      pointer-events: auto;
      overflow-y: auto;
    }
    .pg-modal {
      width: 100%;
      max-height: calc(100% - 12px);
      overflow-y: auto;
      background: linear-gradient(180deg, rgba(13, 21, 39, 0.96) 0%, rgba(7, 12, 24, 0.98) 100%);
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: var(--pg-radius, 20px);
      box-shadow: 0 26px 64px -16px rgba(0, 0, 0, 0.86), inset 0 1px 0 rgba(255, 255, 255, 0.09);
      padding: 22px;
      color: #F8FAFC;
      animation: pgModalEnter 210ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .pg-modal.pg-fail-enter {
      animation: pgModalEnter 200ms cubic-bezier(0.22, 1, 0.36, 1), pgFailShake 360ms ease 140ms;
    }
    .pg-star-reveal {
      display: inline-flex;
      animation: pgStarReveal 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .pg-trophy-float {
      display: inline-flex;
      animation: pgTrophyFloat 2.6s ease-in-out infinite;
    }
    .pg-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 10px 16px;
      border-radius: 12px;
      border: 1px solid rgba(148, 163, 184, 0.28);
      font-weight: 800;
      font-size: 13px;
      letter-spacing: 0.03em;
      cursor: pointer;
      transition: transform 0.14s ease, filter 0.14s ease, border-color 0.14s ease, background 0.14s ease;
    }
    .pg-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      filter: brightness(1.08);
    }
    .pg-btn:active:not(:disabled) {
      transform: translateY(1px) scale(0.985);
    }
    .pg-btn:focus-visible, .pg-modal button:focus-visible, .pg-modal input:focus-visible, .pg-modal select:focus-visible {
      outline: 2px solid #38BDF8;
      outline-offset: 2px;
    }
    .pg-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .pg-btn-primary {
      background: linear-gradient(180deg, var(--pg-accent, #22D3EE) 0%, var(--pg-accent-dark, #0284C7) 100%);
      color: #04101D;
      border-color: rgba(255, 255, 255, 0.3);
      box-shadow: 0 8px 22px -8px rgba(34, 211, 238, 0.55);
    }
    .pg-btn-secondary {
      background: rgba(21, 31, 52, 0.92);
      color: #F1F5F9;
      border-color: rgba(148, 163, 184, 0.32);
    }
    .pg-btn-danger {
      background: linear-gradient(180deg, #EF4444 0%, #B91C1C 100%);
      color: #FFFFFF;
      border-color: rgba(252, 165, 165, 0.45);
    }
    .pg-btn-ghost {
      background: transparent;
      color: #CBD5E1;
      border-color: rgba(148, 163, 184, 0.24);
    }
    .pg-stat-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .pg-stat-box {
      padding: 10px 8px;
      border-radius: 12px;
      background: rgba(15, 23, 42, 0.84);
      border: 1px solid rgba(148, 163, 184, 0.18);
      text-align: center;
    }
    .pg-stat-label {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #94A3B8;
    }
    .pg-stat-val {
      font-size: 17px;
      font-weight: 900;
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .pg-kbd {
      display: inline-flex;
      align-items: center;
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(15, 23, 42, 0.95);
      border: 1px solid rgba(148, 163, 184, 0.35);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 700;
      color: #E2E8F0;
    }
    @media (max-width: 600px) {
      .pg-modal { padding: 16px; }
      .pg-stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (prefers-reduced-motion: reduce) {
      .pg-modal, .pg-star-reveal, .pg-trophy-float, .pg-modal.pg-fail-enter {
        animation: none !important;
      }
      .pg-btn { transition: none !important; }
    }
  `;
  document.head.appendChild(style);
}

export function renderStarSvg(filled: boolean, size = 32, accent = '#FACC15'): string {
  const fill = filled ? accent : 'rgba(148,163,184,0.2)';
  const stroke = filled ? '#FEF08A' : 'rgba(148,163,184,0.4)';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.2 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;
}

export function renderTrophySvg(accentHex: string, size = 56): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path d="M20 14h24v16c0 7.73-5.37 14-12 14s-12-6.27-12-14V14z" fill="#FBBF24" stroke="#FEF08A" stroke-width="2"/>
    <path d="M20 18h-7c0 9 3.5 13 7 13M44 18h7c0 9-3.5 13-7 13" stroke="${accentHex}" stroke-width="3" stroke-linecap="round"/>
    <rect x="28" y="44" width="8" height="8" rx="1" fill="#D97706"/>
    <rect x="19" y="52" width="26" height="6" rx="2" fill="#1E293B" stroke="${accentHex}" stroke-width="1.5"/>
  </svg>`;
}

export function renderFailShieldSvg(size = 52): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="32" r="24" fill="rgba(239,68,68,0.16)" stroke="#F87171" stroke-width="2.5"/>
    <path d="M23 23l18 18M41 23L23 41" stroke="#FCA5A5" stroke-width="3.5" stroke-linecap="round"/>
  </svg>`;
}

export function renderConfirmModalHtml(opts: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  accentHex?: string;
}): string {
  const accent = opts.accentHex ?? '#22D3EE';
  return `
    <div class="pg-backdrop" data-pg-modal="confirm" role="dialog" aria-modal="true" aria-label="${escapeUiHtml(opts.title)}">
      <div class="pg-modal" style="max-width:380px;text-align:center;--pg-accent:${accent};--pg-accent-dark:${accent};border-color:${opts.danger ? 'rgba(248,113,113,0.45)' : `${accent}55`};">
        <div style="font-size:11px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${opts.danger ? '#FCA5A5' : accent};">Confirm Action</div>
        <h3 style="margin:6px 0 6px;font-size:20px;font-weight:900;color:#FFFFFF;">${escapeUiHtml(opts.title)}</h3>
        <p style="margin:0 0 18px;font-size:13px;color:#CBD5E1;line-height:1.45;">${escapeUiHtml(opts.message)}</p>
        <div style="display:flex;gap:10px;justify-content:center;">
          <button type="button" data-confirm-cancel="1" class="pg-btn pg-btn-secondary" style="flex:1;">${escapeUiHtml(opts.cancelLabel ?? 'Cancel')}</button>
          <button type="button" data-confirm-ok="1" class="pg-btn ${opts.danger ? 'pg-btn-danger' : 'pg-btn-primary'}" style="flex:1;">${escapeUiHtml(opts.confirmLabel)}</button>
        </div>
      </div>
    </div>
  `;
}

export function renderInstructionsModalHtml(spec: GameInstructionSpec, theme: GameUiTheme): string {
  const accent = theme.accentHex;
  const radius = theme.radiusPx ?? 20;
  return `
    <div class="pg-backdrop" data-pg-modal="instructions" role="dialog" aria-modal="true" aria-label="${escapeUiHtml(spec.gameTitle)} Instructions">
      <div class="pg-modal" style="max-width:560px;--pg-accent:${accent};--pg-accent-dark:${theme.secondaryHex ?? accent};--pg-radius:${radius}px;border-color:${accent}55;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
          <div>
            <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${accent};">${escapeUiHtml(spec.subtitle)}</div>
            <h3 style="margin:3px 0 0;font-size:21px;font-weight:900;color:#FFFFFF;">${escapeUiHtml(spec.gameTitle)} — Guide</h3>
          </div>
          <button type="button" data-inst-close="1" class="pg-btn pg-btn-secondary" style="padding:7px 12px;font-size:12px;">Close</button>
        </div>

        <div style="padding:11px 13px;border-radius:12px;background:rgba(15,23,42,0.85);border:1px solid ${accent}33;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:${accent};margin-bottom:4px;">Objective</div>
          <div style="font-size:13px;color:#E2E8F0;line-height:1.45;">${escapeUiHtml(spec.objective)}</div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
          <div style="padding:11px 13px;border-radius:12px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#94A3B8;margin-bottom:6px;">Controls</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${spec.controls
                .map(
                  (c) => `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;">
                    <span style="color:#CBD5E1;font-weight:600;">${escapeUiHtml(c.action)}</span>
                    <span style="display:inline-flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;">
                      ${c.keys.map((k) => `<kbd class="pg-kbd">${escapeUiHtml(k)}</kbd>`).join('')}
                    </span>
                  </div>`
                )
                .join('')}
            </div>
          </div>

          <div style="padding:11px 13px;border-radius:12px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#94A3B8;margin-bottom:6px;">How To Play</div>
            <ul style="margin:0;padding-left:16px;font-size:12px;color:#CBD5E1;line-height:1.5;display:flex;flex-direction:column;gap:4px;">
              ${spec.howToPlay.map((step) => `<li>${escapeUiHtml(step)}</li>`).join('')}
            </ul>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
          <div style="padding:11px 13px;border-radius:12px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#FBBF24;margin-bottom:6px;">Scoring Rules</div>
            <ul style="margin:0;padding-left:16px;font-size:12px;color:#CBD5E1;line-height:1.5;display:flex;flex-direction:column;gap:4px;">
              ${spec.scoringRules.map((rule) => `<li>${escapeUiHtml(rule)}</li>`).join('')}
            </ul>
          </div>

          <div style="padding:11px 13px;border-radius:12px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#34D399;margin-bottom:6px;">Special Mechanics</div>
            <ul style="margin:0;padding-left:16px;font-size:12px;color:#CBD5E1;line-height:1.5;display:flex;flex-direction:column;gap:4px;">
              ${spec.specialMechanics.map((mech) => `<li>${escapeUiHtml(mech)}</li>`).join('')}
            </ul>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function animateNumberCountUp(
  el: HTMLElement | null,
  target: number,
  durationMs = 520,
  formatter: (n: number) => string = (n) => n.toLocaleString()
): () => void {
  if (!el) return () => {};
  const reduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || target <= 0 || typeof requestAnimationFrame === 'undefined') {
    el.textContent = formatter(target);
    return () => {};
  }
  const start = performance.now();
  let rafId = 0;
  const tick = (now: number) => {
    const p = Math.min(1, (now - start) / durationMs);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = formatter(Math.round(target * eased));
    if (p < 1) {
      rafId = requestAnimationFrame(tick);
    }
  };
  rafId = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(rafId);
}
