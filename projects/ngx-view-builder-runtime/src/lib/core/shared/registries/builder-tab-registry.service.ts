import { Injectable, signal } from '@angular/core';
import {
  INgxViewBuilderBuilderTabDefinition,
  NgxViewBuilderBuilderTabCode,
} from '../interfaces/ngx-view-builder-platform.interface';

@Injectable({
  providedIn: 'root',
})
export class BuilderTabRegistryService {
  private readonly extensionTabs = signal<INgxViewBuilderBuilderTabDefinition[]>([]);

  get tabs() {
    return this.extensionTabs.asReadonly();
  }

  registerTabs(tabs: INgxViewBuilderBuilderTabDefinition[] | null | undefined): void {
    if (!Array.isArray(tabs) || tabs.length === 0) {
      return;
    }
    const current = new Map(
      this.extensionTabs().map((tab) => [String(tab.id ?? '').trim(), tab] as const),
    );
    tabs.forEach((tab) => {
      const id = String(tab?.id ?? '').trim();
      if (!id || !tab?.component) {
        return;
      }
      current.set(id, {
        ...tab,
        id,
        label: String(tab.label ?? id).trim() || id,
      });
    });
    this.extensionTabs.set(
      Array.from(current.values()).sort(
        (a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER),
      ),
    );
  }

  getTab(code: NgxViewBuilderBuilderTabCode | null | undefined): INgxViewBuilderBuilderTabDefinition | null {
    const normalizedCode = String(code ?? '').trim();
    if (!normalizedCode) {
      return null;
    }
    return this.extensionTabs().find((tab) => tab.id === normalizedCode) ?? null;
  }
}
