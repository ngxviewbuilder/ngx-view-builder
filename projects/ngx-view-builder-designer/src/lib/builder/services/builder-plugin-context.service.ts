import { Injectable, computed, signal } from '@angular/core';
import { INgxViewBuilderBuilderTabDefinition } from '@ngxviewbuilder/runtime';
import { BuilderPageDisplayMode } from '@ngxviewbuilder/runtime';

@Injectable({
  providedIn: 'root',
})
export class BuilderPluginContextService {
  private readonly activePluginTab = signal<INgxViewBuilderBuilderTabDefinition | null>(null);

  private readonly builderPageDisplayMode = signal<BuilderPageDisplayMode>('single');

  readonly pluginTab = this.activePluginTab.asReadonly();

  readonly renderMode = computed<'standalone' | 'builder' | null>(() => {
    return this.activePluginTab()?.renderMode ?? null;
  });

  readonly allowedElementTypes = computed<Set<string> | null>(() => {
    const values = this.activePluginTab()?.allowedElementTypes ?? [];
    const normalized = values.map((value) => String(value ?? '').trim()).filter(Boolean);
    return normalized.length ? new Set(normalized) : null;
  });

  readonly allowedGroupCodes = computed<Set<string> | null>(() => {
    const values = this.activePluginTab()?.allowedGroupCodes ?? [];
    const normalized = values.map((value) => String(value ?? '').trim()).filter(Boolean);
    return normalized.length ? new Set(normalized) : null;
  });

  readonly showTemplatesLibrary = computed<boolean>(() => {
    return this.activePluginTab()?.showTemplatesLibrary !== false;
  });

  readonly showCopiesLibrary = computed<boolean>(() => {
    return this.activePluginTab()?.showCopiesLibrary !== false;
  });

  readonly showFooter = computed<boolean>(() => {
    return this.activePluginTab()?.showFooter !== false;
  });

  readonly showPagesFooterTab = computed<boolean>(() => {
    return this.activePluginTab()?.showPagesFooterTab !== false;
  });

  readonly showDataSourcesFooterTab = computed<boolean>(() => {
    return this.activePluginTab()?.showDataSourcesFooterTab !== false;
  });

  readonly pageDisplayMode = computed<BuilderPageDisplayMode>(() => {
    return this.activePluginTab()?.singlePage === true ? 'single' : this.builderPageDisplayMode();
  });

  readonly singlePage = computed<boolean>(() => {
    return this.pageDisplayMode() === 'single';
  });

  setActivePluginTab(tab: INgxViewBuilderBuilderTabDefinition | null | undefined): void {
    this.activePluginTab.set(tab ?? null);
  }

  setBuilderPageDisplayMode(mode: BuilderPageDisplayMode | null | undefined): boolean {
    const nextMode = mode === 'all' ? 'all' : 'single';
    if (this.builderPageDisplayMode() === nextMode) {
      return false;
    }
    this.builderPageDisplayMode.set(nextMode);
    return true;
  }

  clear(): void {
    this.activePluginTab.set(null);
    this.builderPageDisplayMode.set('single');
  }
}
