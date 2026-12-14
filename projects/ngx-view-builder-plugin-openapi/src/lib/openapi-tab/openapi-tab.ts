import { HttpClient, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  BuilderSearchInput,
  IDataSource,
  IStructure,
  NgxViewBuilderApiService,
  NvbIcon,
} from '@ngxviewbuilder/designer';
import { NvbPluginI18n, NvbTranslatePipe } from '@ngxviewbuilder/plugin-shared';
import { exampleFromSchema } from '../openapi-catalog';
import { addSourceForOperation, endpointBadge } from '../openapi-sources';
import { OPENAPI_ICONS } from '../openapi-icons';
import { OpenApiState } from '../openapi.state';
import type { IOpenApiOperation, IOpenApiSchema, IOpenApiSourceLink } from '../openapi.types';
import { matchesOperation } from '../openapi-view';

/** Filter buttons, in this order; only the ones the loaded descriptions use are shown. */
const BADGE_ORDER = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'SSE', 'WS'];

/** Longest response text the Try it panel shows. */
const MAX_RESPONSE_CHARS = 200_000;

interface ITryResult {
  status: number;
  statusText: string;
  ms: number;
  body: string;
  ok: boolean;
}

interface IOperationGroup {
  tag: string;
  description: string;
  operations: IOpenApiOperation[];
}

/**
 * The API tab: every endpoint of the host's API descriptions, grouped like Swagger UI,
 * with parameters, request and response schemas, an example answer, a "Try it" for GET
 * and a button that turns the endpoint into a data source of the open view.
 */
@Component({
  selector: 'nvb-openapi-tab',
  imports: [NgTemplateOutlet, NvbIcon, NvbTranslatePipe, BuilderSearchInput],
  templateUrl: './openapi-tab.html',
  styleUrl: './openapi-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpenApiTab {
  readonly state = inject(OpenApiState);

  private readonly api = inject(NgxViewBuilderApiService);

  private readonly http = inject(HttpClient, { optional: true });

  private readonly i18n = inject(NvbPluginI18n);

  /** The marks the loaded endpoints carry, as filter buttons. */
  readonly methods = computed(() => {
    const present = new Set(this.state.operations().map((operation) => endpointBadge(operation).text));
    return BADGE_ORDER.filter((badge) => present.has(badge));
  });

  readonly icons = OPENAPI_ICONS;

  readonly search = signal('');

  readonly hiddenMethods = signal<ReadonlySet<string>>(new Set());

  readonly specFilter = signal<string>('');

  readonly responseView = signal<'example' | 'schema'>('example');

  readonly tryValues = signal<Record<string, string>>({});

  readonly tryResult = signal<ITryResult | null>(null);

  readonly trying = signal(false);

  readonly lastAdded = signal<string | null>(null);

  readonly visibleOperations = computed(() => {
    const words = this.search().toLowerCase().split(/\s+/).filter(Boolean);
    const hidden = this.hiddenMethods();
    const spec = this.specFilter();
    return this.state
      .operations()
      .filter((operation) => !spec || operation.specId === spec)
      .filter((operation) => !hidden.has(endpointBadge(operation).text))
      .filter((operation) => matchesOperation(operation, words));
  });

  /** Grouped by first tag, in the order the description lists its tags. */
  readonly groups = computed<IOperationGroup[]>(() => {
    const groups = new Map<string, IOperationGroup>();
    const describedTags = new Map<string, string>();
    this.state.catalogs().forEach((catalog) =>
      catalog.tags.forEach((tag) => describedTags.set(tag.name, tag.description)),
    );
    const order = Array.from(describedTags.keys());
    this.visibleOperations().forEach((operation) => {
      const tag = operation.tags[0] ?? this.i18n.t('openApi.untagged');
      if (!groups.has(tag)) {
        groups.set(tag, { tag, description: describedTags.get(tag) ?? '', operations: [] });
      }
      groups.get(tag)!.operations.push(operation);
    });
    const rank = (tag: string) => {
      const index = order.indexOf(tag);
      return index < 0 ? order.length : index;
    };
    return Array.from(groups.values()).sort((a, b) => rank(a.tag) - rank(b.tag));
  });

  readonly selected = computed<IOpenApiOperation | null>(() => {
    const key = this.state.selectedKey();
    const operations = this.state.operations();
    return operations.find((operation) => operation.key === key) ?? null;
  });

  readonly selectedCatalog = computed(() => {
    const operation = this.selected();
    return operation ? this.state.catalogOf(operation.specId) : null;
  });

  readonly exampleResponse = computed(() => {
    const schema = this.selected()?.response?.schema;
    return schema ? JSON.stringify(exampleFromSchema(schema), null, 2) : '';
  });

  readonly exampleBody = computed(() => {
    const schema = this.selected()?.requestBody?.schema;
    return schema ? JSON.stringify(exampleFromSchema(schema), null, 2) : '';
  });

  /** Data sources of the open view already made from the selected operation. */
  readonly linkedSources = computed(() => {
    const operation = this.selected();
    this.lastAdded();
    if (!operation) {
      return [];
    }
    return (this.api.getStructure()?.dataSources ?? [])
      .filter((source: IDataSource) => {
        const link = source?.params?.['openApi'] as IOpenApiSourceLink | undefined;
        return link?.specId === operation.specId && link?.operationId === operation.operationId;
      })
      .map((source: IDataSource) => source.name);
  });

  readonly tryParameters = computed(() =>
    (this.selected()?.parameters ?? []).filter((parameter) => parameter.in === 'path' || parameter.in === 'query'),
  );

  readonly canTry = computed(() => {
    const operation = this.selected();
    if (!operation || operation.kind !== 'rest' || operation.method !== 'GET' || !this.http) {
      return false;
    }
    const values = this.tryValues();
    return this.tryParameters()
      .filter((parameter) => parameter.required)
      .every((parameter) => String(values[parameter.name] ?? '').trim());
  });

  readonly specCount = computed(() => this.state.specs().length);

  constructor() {
    void this.state.ensureLoaded();
    // Opens on the first endpoint, so the right side is never empty once the API loaded.
    effect(() => {
      const operations = this.state.operations();
      if (!untracked(() => this.selected()) && operations.length) {
        untracked(() => this.state.selectedKey.set(operations[0].key));
      }
    });
    effect(() => {
      this.selected();
      untracked(() => {
        this.tryValues.set({});
        this.tryResult.set(null);
      });
    });
  }

  select(operation: IOpenApiOperation): void {
    this.state.selectedKey.set(operation.key);
  }

  toggleMethod(method: string): void {
    this.hiddenMethods.update((current) => {
      const next = new Set(current);
      if (next.has(method)) {
        next.delete(method);
      } else {
        next.add(method);
      }
      return next;
    });
  }

  methodTone(method: string): string {
    return method === 'SSE' || method === 'WS' ? 'live' : method.toLowerCase();
  }

  badge(operation: IOpenApiOperation): { text: string; tone: string } {
    return endpointBadge(operation);
  }

  /** A live endpoint can only become a source the builder offers. */
  readonly canUse = computed(() => {
    const operation = this.selected();
    if (!operation || operation.kind === 'rest') {
      return true;
    }
    const settings = this.api.getDataSourceTypeSettings();
    return operation.kind === 'sse' ? !!settings.enableEventStream : !!settings.enableWebsocket;
  });

  schemaType(schema: IOpenApiSchema | undefined): string {
    if (!schema) {
      return '';
    }
    if (schema.type === 'array') {
      return `${this.schemaType(schema.items) || 'any'}[]`;
    }
    if (schema.variants?.length) {
      return schema.variants.map((variant) => this.schemaType(variant)).join(' | ');
    }
    const base = schema.refName ?? schema.type ?? 'any';
    return schema.format && !schema.refName ? `${base} (${schema.format})` : base;
  }

  /** Fields of an object schema, or of the items of an array of objects. */
  childrenOf(schema: IOpenApiSchema | undefined): { name: string; schema: IOpenApiSchema; required: boolean }[] {
    const target = schema?.type === 'array' ? schema.items : schema;
    if (!target?.properties || target.circular) {
      return [];
    }
    const required = new Set(target.required ?? []);
    return Object.entries(target.properties).map(([name, child]) => ({
      name,
      schema: child,
      required: required.has(name),
    }));
  }

  enumText(schema: IOpenApiSchema): string {
    return (schema.enum ?? []).map((value) => JSON.stringify(value)).join(', ');
  }

  setTryValue(name: string, value: string): void {
    this.tryValues.update((current) => ({ ...current, [name]: value }));
  }

  async tryIt(): Promise<void> {
    const operation = this.selected();
    const catalog = this.selectedCatalog();
    if (!operation || !catalog || !this.http || !this.canTry()) {
      return;
    }
    const values = this.tryValues();
    let path = operation.path;
    const query = new URLSearchParams();
    this.tryParameters().forEach((parameter) => {
      const value = String(values[parameter.name] ?? '').trim();
      if (parameter.in === 'path') {
        path = path.replace(`{${parameter.name}}`, encodeURIComponent(value));
      } else if (value) {
        query.set(parameter.name, value);
      }
    });
    const url = `${catalog.baseUrl}${path}${query.size ? `?${query}` : ''}`;
    this.trying.set(true);
    const started = performance.now();
    try {
      const response = await firstValueFrom(
        this.http.get(url, { observe: 'response', responseType: 'text' }),
      );
      this.tryResult.set(this.toResult(response, started, true));
    } catch (error) {
      const failure = error as HttpErrorResponse;
      this.tryResult.set({
        status: failure.status ?? 0,
        statusText: failure.status ? failure.statusText : this.i18n.t('openApi.try.unreachable'),
        ms: Math.round(performance.now() - started),
        body: this.pretty(typeof failure.error === 'string' ? failure.error : JSON.stringify(failure.error ?? '')),
        ok: false,
      });
    } finally {
      this.trying.set(false);
    }
  }

  /** Adds a data source for the selected endpoint to the open view. */
  useAsDataSource(): void {
    const operation = this.selected();
    const catalog = this.selectedCatalog();
    if (!operation || !catalog || !this.canUse()) {
      return;
    }
    let addedName = '';
    this.api.updateStructure((structure: IStructure) => {
      addedName = addSourceForOperation(structure, operation, catalog);
    });
    if (addedName) {
      this.lastAdded.set(addedName);
    }
  }

  reload(): void {
    void this.state.reload();
  }

  private toResult(response: HttpResponse<string>, started: number, ok: boolean): ITryResult {
    return {
      status: response.status,
      statusText: response.statusText,
      ms: Math.round(performance.now() - started),
      body: this.pretty(response.body ?? ''),
      ok,
    };
  }

  private pretty(raw: string): string {
    let text = raw;
    try {
      text = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      // Not JSON: shown as it came.
    }
    return text.length > MAX_RESPONSE_CHARS
      ? `${text.slice(0, MAX_RESPONSE_CHARS)}\n… ${this.i18n.t('openApi.try.truncated')}`
      : text;
  }
}
