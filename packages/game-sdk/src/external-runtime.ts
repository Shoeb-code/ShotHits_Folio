import { isAllowedGameUrl } from '@playgrid/validation';
import type { GameContext, GameInstance } from './types.js';

export interface ExternalAdapterOptions {
  id: string;
  iframeUrl: string;
  allowedOrigins: string[];
  sandboxPermissions?: string[];
}

export class ExternalHtml5GameRuntime implements GameInstance {
  public readonly id: string;
  private iframe: HTMLIFrameElement | null = null;
  private context: GameContext | null = null;
  private messageHandler: ((event: MessageEvent) => void) | null = null;
  private disposed = false;
  private readonly options: ExternalAdapterOptions;

  constructor(options: ExternalAdapterOptions) {
    this.id = options.id;
    this.options = options;
  }

  public async init(context: GameContext): Promise<void> {
    this.disposed = false;
    this.context = context;

    if (!isAllowedGameUrl(this.options.iframeUrl, this.options.allowedOrigins)) {
      const err = new Error(`Blocked untrusted external game URL: ${this.options.iframeUrl}`);
      context.onError?.(err);
      throw err;
    }

    const iframe = document.createElement('iframe');
    iframe.src = this.options.iframeUrl;
    iframe.title = `PlayGrid Game ${this.id}`;
    iframe.className = 'w-full h-full border-0 block bg-black';
    iframe.setAttribute(
      'sandbox',
      (this.options.sandboxPermissions ?? ['allow-scripts']).join(' ')
    );
    iframe.setAttribute('allow', 'fullscreen; gamepad');
    iframe.setAttribute('referrerpolicy', 'no-referrer');

    this.messageHandler = (event: MessageEvent) => {
      if (this.disposed || !this.iframe || event.source !== this.iframe.contentWindow) return;
      const data = event.data as { type?: string; score?: number; statusText?: string } | undefined;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'PLAYGRID_GAME_READY') {
        this.context?.onReady?.();
      } else if (data.type === 'PLAYGRID_SCORE' && typeof data.score === 'number') {
        this.context?.onHudUpdate?.({ score: data.score, statusText: data.statusText });
        this.context?.onScore?.(data.score);
      } else if (data.type === 'PLAYGRID_GAME_OVER' && typeof data.score === 'number') {
        this.context?.onHudUpdate?.({ score: data.score, isGameOver: true });
        this.context?.onGameOver?.(data.score);
      }
    };

    window.addEventListener('message', this.messageHandler);
    iframe.addEventListener('load', () => {
      this.context?.onReady?.();
    });

    context.container.innerHTML = '';
    context.container.appendChild(iframe);
    this.iframe = iframe;
  }

  private postToIframe(type: string, payload?: Record<string, unknown>): void {
    if (!this.iframe?.contentWindow || this.disposed) return;
    this.iframe.contentWindow.postMessage({ type, ...payload }, '*');
  }

  public start(): void {
    this.postToIframe('PLAYGRID_START');
  }

  public pause(): void {
    this.postToIframe('PLAYGRID_PAUSE');
  }

  public resume(): void {
    this.postToIframe('PLAYGRID_RESUME');
  }

  public restart(): void {
    this.postToIframe('PLAYGRID_RESTART');
  }

  public setMuted(muted: boolean, volume = 0.7): void {
    this.postToIframe('PLAYGRID_AUDIO', { muted, volume });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.messageHandler && typeof window !== 'undefined') {
      window.removeEventListener('message', this.messageHandler);
    }
    this.messageHandler = null;
    if (this.iframe) {
      this.iframe.src = 'about:blank';
      this.iframe.remove();
      this.iframe = null;
    }
    if (this.context) {
      this.context.container.innerHTML = '';
    }
    this.context = null;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }
}

export class UnityWebGLStubRuntime implements GameInstance {
  public readonly id: string;
  private disposed = false;

  constructor(id: string) {
    this.id = id;
  }

  public async init(context: GameContext): Promise<void> {
    this.disposed = false;
    const panel = document.createElement('div');
    panel.className = 'w-full h-full flex items-center justify-center bg-slate-950 text-slate-200 p-8 text-center';
    panel.innerHTML =
      '<div><h3 class="text-lg font-semibold mb-2">Unity WebGL Runtime Ready</h3><p class="text-sm text-slate-400">Configure buildUrl, dataUrl, frameworkUrl, and codeUrl in launchConfig to mount a Unity WebGL bundle.</p></div>';
    context.container.innerHTML = '';
    context.container.appendChild(panel);
    context.onReady?.();
  }

  public start(): void {}
  public pause(): void {}
  public resume(): void {}
  public restart(): void {}
  public dispose(): void {
    this.disposed = true;
  }
  public isDisposed(): boolean {
    return this.disposed;
  }
}
