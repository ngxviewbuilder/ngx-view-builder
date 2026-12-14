import { Injectable, signal } from '@angular/core';
import type { INgxViewBuilderDataSourceEditorExtensionDefinition } from '../interfaces/ngx-view-builder-platform.interface';

/** Components plugins place in the builder's data source editor. */
@Injectable({
  providedIn: 'root',
})
export class DataSourceEditorExtensionRegistryService {
  private readonly registered = signal<INgxViewBuilderDataSourceEditorExtensionDefinition[]>([]);

  get extensions() {
    return this.registered.asReadonly();
  }

  registerExtensions(
    extensions: INgxViewBuilderDataSourceEditorExtensionDefinition[] | null | undefined,
  ): void {
    if (!Array.isArray(extensions) || extensions.length === 0) {
      return;
    }
    const current = new Map(this.registered().map((extension) => [extension.id, extension] as const));
    extensions.forEach((extension) => {
      const id = String(extension?.id ?? '').trim();
      if (!id || !extension?.component) {
        return;
      }
      current.set(id, {
        ...extension,
        id,
        sourceTypes: (extension.sourceTypes ?? [])
          .map((type) => String(type ?? '').trim())
          .filter(Boolean),
      });
    });
    this.registered.set(
      Array.from(current.values()).sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000)),
    );
  }

  /** The extensions shown for a source of this type. */
  extensionsFor(sourceType: string | null | undefined): INgxViewBuilderDataSourceEditorExtensionDefinition[] {
    const type = String(sourceType ?? '').trim();
    return this.registered().filter(
      (extension) => !extension.sourceTypes?.length || extension.sourceTypes.includes(type),
    );
  }
}
