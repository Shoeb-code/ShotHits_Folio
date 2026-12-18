import type { GameRegistryEntry } from '@playgrid/shared-types';
import { ExternalHtml5GameRuntime, UnityWebGLStubRuntime } from './external-runtime.js';
import type { GameContext, GameInstance, GameModuleFactory } from './types.js';

export type GameLoaderResolver = () => Promise<GameModuleFactory>;

export class GameLoader {
  private readonly factories = new Map<string, GameLoaderResolver>();
  private activeInstance: GameInstance | null = null;
  private readonly allowedOrigins: string[];

  constructor(allowedOrigins: string[] = ['http://localhost:3000', 'https://cdn.playgrid.gg']) {
    this.allowedOrigins = allowedOrigins;
  }

  public registerInternal(slug: string, loader: GameLoaderResolver): void {
    this.factories.set(slug, loader);
  }

  public hasInternal(slug: string): boolean {
    return this.factories.has(slug);
  }

  public getActiveInstance(): GameInstance | null {
    return this.activeInstance;
  }

  public async loadAndInit(entry: GameRegistryEntry, context: GameContext): Promise<GameInstance> {
    // Always dispose previous active game instance before loading a new one
    await this.disposeActive();

    let instance: GameInstance;

    if (entry.engine === 'html5') {
      const iframeUrl = entry.launchConfig.iframeUrl ?? entry.assetLocation;
      instance = new ExternalHtml5GameRuntime({
        id: entry.slug,
        iframeUrl,
        allowedOrigins: this.allowedOrigins,
        sandboxPermissions: entry.launchConfig.sandboxPermissions,
      });
    } else if (entry.engine === 'unity-webgl') {
      instance = new UnityWebGLStubRuntime(entry.slug);
    } else {
      const resolver = this.factories.get(entry.slug);
      if (!resolver) {
        throw new Error(`No runtime registered for game "${entry.slug}" (engine: ${entry.engine}).`);
      }
      const factory = await resolver();
      instance = factory();
    }

    this.activeInstance = instance;
    try {
      await instance.init(context);
      return instance;
    } catch (err) {
      await instance.dispose();
      if (this.activeInstance === instance) {
        this.activeInstance = null;
      }
      throw err;
    }
  }

  public async disposeActive(): Promise<void> {
    if (!this.activeInstance) return;
    const current = this.activeInstance;
    this.activeInstance = null;
    try {
      await current.dispose();
    } catch {
      // Ensure loader reference is cleared even if runtime throws on cleanup
    }
  }
}
