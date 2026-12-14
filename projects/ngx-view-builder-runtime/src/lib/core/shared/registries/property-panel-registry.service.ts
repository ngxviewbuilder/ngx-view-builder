import { Injectable, signal } from '@angular/core';
import { INgxViewBuilderPropertyPanelDefinition } from '../interfaces/ngx-view-builder-platform.interface';

/** Property panel sections contributed by plugins, in the order they appear. */
@Injectable({
  providedIn: 'root',
})
export class PropertyPanelRegistryService {
  private readonly extensionPanels = signal<INgxViewBuilderPropertyPanelDefinition[]>([]);

  get panels() {
    return this.extensionPanels.asReadonly();
  }

  registerPanels(panels: INgxViewBuilderPropertyPanelDefinition[] | null | undefined): void {
    if (!Array.isArray(panels) || panels.length === 0) {
      return;
    }
    const current = new Map(this.extensionPanels().map((panel) => [panel.id, panel] as const));
    panels.forEach((panel) => {
      const id = String(panel?.id ?? '').trim();
      if (!id || !panel?.component) {
        return;
      }
      current.set(id, {
        ...panel,
        id,
        label: String(panel.label ?? id).trim() || id,
        elementTypes: (panel.elementTypes ?? [])
          .map((type) => String(type ?? '').trim())
          .filter(Boolean),
      });
    });
    this.extensionPanels.set(
      Array.from(current.values()).sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000)),
    );
  }

  /** The panels that apply to an element of this type. */
  panelsFor(elementType: string | null | undefined): INgxViewBuilderPropertyPanelDefinition[] {
    const type = String(elementType ?? '').trim();
    return this.extensionPanels().filter(
      (panel) => !panel.elementTypes?.length || panel.elementTypes.includes(type),
    );
  }
}
