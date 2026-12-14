import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { buildOpenApiCatalog } from './openapi-catalog';
import type {
  INgxViewBuilderOpenApiConfig,
  IOpenApiCatalog,
  IOpenApiOperation,
  OpenApiSpecStatus,
} from './openapi.types';

export const NGX_VIEW_BUILDER_OPENAPI_CONFIG = new InjectionToken<INgxViewBuilderOpenApiConfig>(
  'NGX_VIEW_BUILDER_OPENAPI_CONFIG',
);

export const NGX_VIEW_BUILDER_OPENAPI_TAB_ID = 'openApi';

/**
 * The API descriptions the host configured, loaded once and shared by the API tab, the
 * data source picker and the AI plugin.
 */
@Injectable({ providedIn: 'root' })
export class OpenApiState {
  private readonly config = inject(NGX_VIEW_BUILDER_OPENAPI_CONFIG, { optional: true });

  private readonly http = inject(HttpClient, { optional: true });

  private readonly statuses = signal<Record<string, OpenApiSpecStatus>>({});

  private loading: Promise<void> | null = null;

  /** Operation the API tab shows, set from the picker or by an AI client. */
  readonly selectedKey = signal<string | null>(null);

  readonly specs = computed(() =>
    (this.config?.specs ?? []).map((spec) => ({
      spec,
      status: this.statuses()[spec.id] ?? ({ state: 'loading' } as OpenApiSpecStatus),
    })),
  );

  readonly catalogs = computed<IOpenApiCatalog[]>(() =>
    this.specs()
      .map(({ status }) => (status.state === 'ready' ? status.catalog : null))
      .filter((catalog): catalog is IOpenApiCatalog => !!catalog),
  );

  readonly operations = computed<IOpenApiOperation[]>(() =>
    this.catalogs().flatMap((catalog) => catalog.operations),
  );

  readonly hasSpecs = computed(() => (this.config?.specs ?? []).length > 0);

  /** Loads every spec once; later calls wait for the same load. */
  ensureLoaded(): Promise<void> {
    this.loading ??= this.loadAll();
    return this.loading;
  }

  /** Loads every spec again, e.g. after the API was deployed with new endpoints. */
  reload(): Promise<void> {
    this.statuses.set({});
    this.loading = this.loadAll();
    return this.loading;
  }

  catalogOf(specId: string): IOpenApiCatalog | null {
    return this.catalogs().find((catalog) => catalog.specId === specId) ?? null;
  }

  findOperation(specId: string, operationId: string): IOpenApiOperation | null {
    return (
      this.operations().find(
        (operation) => operation.specId === specId && operation.operationId === operationId,
      ) ?? null
    );
  }

  private async loadAll(): Promise<void> {
    await Promise.all((this.config?.specs ?? []).map((spec) => this.loadOne(spec.id)));
  }

  private async loadOne(specId: string): Promise<void> {
    const spec = this.config?.specs.find((candidate) => candidate.id === specId);
    if (!spec) {
      return;
    }
    this.setStatus(specId, { state: 'loading' });
    try {
      const document = spec.document ?? (await this.fetchDocument(spec.url));
      const catalog = buildOpenApiCatalog(document, spec, spec.url);
      this.setStatus(specId, { state: 'ready', catalog });
    } catch (error) {
      this.setStatus(specId, { state: 'error', message: describeError(error) });
    }
  }

  private async fetchDocument(url: string | undefined): Promise<unknown> {
    const target = String(url ?? '').trim();
    if (!target) {
      throw new Error('The spec has neither a url nor a document.');
    }
    // Through the host's HttpClient when there is one, so its interceptors add the
    // authentication the API description may need.
    if (this.http) {
      return firstValueFrom(this.http.get<unknown>(target));
    }
    const response = await fetch(target);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response.json();
  }

  private setStatus(specId: string, status: OpenApiSpecStatus): void {
    this.statuses.update((current) => ({ ...current, [specId]: status }));
  }
}

function describeError(error: unknown): string {
  const record = error as { status?: number; statusText?: string; message?: string } | null;
  if (record && typeof record.status === 'number' && record.status > 0) {
    return `HTTP ${record.status}${record.statusText ? ` ${record.statusText}` : ''}`;
  }
  if (record && record.status === 0) {
    return 'The address could not be reached.';
  }
  return String(record?.message ?? error ?? 'Unknown error');
}
