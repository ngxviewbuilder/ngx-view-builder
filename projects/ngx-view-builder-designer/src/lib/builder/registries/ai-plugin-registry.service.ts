import { Injectable, signal } from '@angular/core';
import type {
  INgxViewBuilderAiPlugin,
  INgxViewBuilderAiPluginSummary,
} from '../services/ngx-view-builder-ai-api.types';

/**
 * Plugins that answer AI clients. A plugin registers itself when its builder part loads
 * and stays registered for the life of the app, so an MCP client sees it whichever tab
 * the person has open.
 */
@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderAiPluginRegistryService {
  private readonly registered = signal<INgxViewBuilderAiPlugin[]>([]);

  get plugins() {
    return this.registered.asReadonly();
  }

  /** Adds or replaces a plugin by id. Returns a function that removes it again. */
  register(plugin: INgxViewBuilderAiPlugin): () => void {
    const id = String(plugin?.id ?? '').trim();
    if (!id || typeof plugin.read !== 'function') {
      return () => undefined;
    }
    const entry = { ...plugin, id };
    this.registered.update((current) => [...current.filter((item) => item.id !== id), entry]);
    return () => this.registered.update((current) => current.filter((item) => item !== entry));
  }

  get(id: string | null | undefined): INgxViewBuilderAiPlugin | null {
    const normalized = String(id ?? '').trim();
    return this.registered().find((plugin) => plugin.id === normalized) ?? null;
  }

  summaries(): INgxViewBuilderAiPluginSummary[] {
    return this.registered().map((plugin) => {
      const available = plugin.available ? plugin.available() !== false : true;
      return {
        id: plugin.id,
        title: plugin.title,
        description: plugin.description,
        available,
        unavailableReason: available ? undefined : plugin.unavailableReason?.(),
        query: { ...(plugin.query ?? {}) },
        commands: (plugin.commands ?? []).map(({ run: _run, ...doc }) => doc),
      };
    });
  }
}
