import { Injectable, signal } from '@angular/core';
import { INgxViewBuilderFeaturePackSummary } from './feature-pack-registry.types';

export type { INgxViewBuilderFeaturePackSummary } from './feature-pack-registry.types';

const FEATURE_PACK_CONTRIBUTION_KEYS = [
  'builderTabs',
  'propertyPanels',
  'dataSourceEditorExtensions',
  'elementProperties',
  'globalProperties',
  'elements',
  'elementGroups',
  'expressionFunctions',
  'triggers',
  'rules',
  'process',
  'fragments',
  'runtimeVariables',
  'runtimeVariableContext',
  'uiDictionaries',
  'svgIcons',
] as const;

const TEMPLATES_CAPABILITY = 'templates';

@Injectable({
  providedIn: 'root',
})
export class FeaturePackRegistryService {
  private readonly registeredFeaturePacks = signal<INgxViewBuilderFeaturePackSummary[]>([]);

  get featurePacks() {
    return this.registeredFeaturePacks.asReadonly();
  }

  registerFeaturePacks(
    packs:
      | Array<{
          id?: unknown;
          title?: unknown;
          capabilities?: unknown;
          builderTabs?: unknown;
          propertyPanels?: unknown;
          dataSourceEditorExtensions?: unknown;
          elementProperties?: unknown;
          globalProperties?: unknown;
          elements?: unknown;
          elementGroups?: unknown;
          expressionFunctions?: unknown;
          triggers?: unknown;
          rules?: unknown;
          process?: unknown;
          fragments?: unknown;
          runtimeVariables?: unknown;
          runtimeVariableContext?: unknown;
          uiDictionaries?: unknown;
          svgIcons?: unknown;
        }>
      | null
      | undefined,
  ): void {
    if (!Array.isArray(packs) || packs.length === 0) {
      return;
    }
    const next = new Map(this.registeredFeaturePacks().map((pack) => [pack.id, pack] as const));
    packs.forEach((pack) => {
      const id = String(pack?.id ?? '').trim();
      if (!id) {
        return;
      }
      const title = String(pack?.title ?? '').trim() || id;
      next.set(id, {
        id,
        title,
        capabilities: this.resolveCapabilities(pack),
      });
    });
    this.registeredFeaturePacks.set(Array.from(next.values()));
  }

  hasFeaturePack(id: string | null | undefined): boolean {
    const normalizedId = String(id ?? '').trim();
    if (!normalizedId) {
      return false;
    }
    return this.registeredFeaturePacks().some((pack) => pack.id === normalizedId);
  }

  hasCapability(capability: string | null | undefined): boolean {
    const normalizedCapability = String(capability ?? '').trim();
    if (!normalizedCapability) {
      return false;
    }
    return this.registeredFeaturePacks().some((pack) =>
      pack.capabilities.includes(normalizedCapability),
    );
  }

  private resolveCapabilities(
    pack:
      | {
          capabilities?: unknown;
          [key: string]: unknown;
        }
      | null
      | undefined,
  ): string[] {
    const capabilities = new Set<string>();

    (Array.isArray(pack?.capabilities) ? pack.capabilities : []).forEach((capability) => {
      const normalizedCapability = String(capability ?? '').trim();
      if (normalizedCapability) {
        capabilities.add(normalizedCapability);
      }
    });

    FEATURE_PACK_CONTRIBUTION_KEYS.forEach((key) => {
      if (this.hasContribution(pack?.[key])) {
        capabilities.add(key);
      }
    });

    if (this.hasTemplatesBuilderTab(pack?.['builderTabs'])) {
      capabilities.add(TEMPLATES_CAPABILITY);
    }

    return Array.from(capabilities).sort((left, right) => left.localeCompare(right));
  }

  private hasTemplatesBuilderTab(value: unknown): boolean {
    if (!Array.isArray(value)) {
      return false;
    }

    return value.some((tab) => {
      if (!tab || typeof tab !== 'object') {
        return false;
      }

      const id = String((tab as Record<string, unknown>)['id'] ?? '')
        .trim()
        .toLowerCase();

      return id === TEMPLATES_CAPABILITY;
    });
  }

  private hasContribution(value: unknown): boolean {
    if (Array.isArray(value)) {
      return value.length > 0;
    }

    if (value && typeof value === 'object') {
      return Object.keys(value).length > 0;
    }

    return Boolean(value);
  }
}
