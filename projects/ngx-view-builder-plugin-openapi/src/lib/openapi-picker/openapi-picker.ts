import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  INgxViewBuilderDataSourceEditorContext,
  IDataSource,
  NgxViewBuilderApiService,
  NvbIcon,
} from '@ngxviewbuilder/designer';
import { NvbPluginI18n, NvbTranslatePipe } from '@ngxviewbuilder/plugin-shared';
import { dataSourceName, findArrayPath, rowSchema, suggestOptionFields } from '../openapi-catalog';
import { BODY_METHODS, endpointBadge, sourceParams, sourceType } from '../openapi-sources';
import { OpenApiState } from '../openapi.state';
import type { IOpenApiOperation, IOpenApiSourceLink } from '../openapi.types';
import { matchesOperation } from '../openapi-view';

const MAX_RESULTS = 60;

/**
 * The "API" row of the data source editor: find an endpoint by path, name or description
 * and the source takes its address, method and request body from the API description.
 */
@Component({
  selector: 'nvb-openapi-picker',
  imports: [NvbIcon, NvbTranslatePipe],
  templateUrl: './openapi-picker.html',
  styleUrl: './openapi-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpenApiPicker {
  source = input<IDataSource | null>(null);

  context = input<INgxViewBuilderDataSourceEditorContext | null>(null);

  readonly state = inject(OpenApiState);

  private readonly api = inject(NgxViewBuilderApiService);

  private readonly i18n = inject(NvbPluginI18n);

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  readonly query = signal('');

  readonly open = signal(false);

  readonly activeIndex = signal(0);

  /** Bumped after an apply, so the linked card reads the source's new params. */
  private readonly revision = signal(0);

  readonly listId = `nvb-openapi-picker-${Math.random().toString(36).slice(2, 8)}`;

  readonly link = computed<IOpenApiSourceLink | null>(() => {
    this.revision();
    const raw = this.source()?.params?.['openApi'] as IOpenApiSourceLink | undefined;
    return raw && raw.specId && raw.operationId ? raw : null;
  });

  readonly linkedOperation = computed(() => {
    const link = this.link();
    return link ? this.state.findOperation(link.specId, link.operationId) : null;
  });

  readonly multipleSpecs = computed(() => this.state.catalogs().length > 1);

  readonly results = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const allowed = this.allowedKinds();
    return this.state
      .operations()
      .filter((operation) => allowed.has(operation.kind))
      .filter((operation) => matchesOperation(operation, words))
      .slice(0, MAX_RESULTS);
  });

  readonly loadErrors = computed(() =>
    this.state
      .specs()
      .filter(({ status }) => status.state === 'error')
      .map(({ spec, status }) => ({
        title: spec.title || spec.id,
        message: status.state === 'error' ? status.message : '',
      })),
  );

  readonly loading = computed(() => this.state.specs().some(({ status }) => status.state === 'loading'));

  /** What the linked operation answers with, in words, for the hint under the card. */
  readonly responseHint = computed(() => {
    const operation = this.linkedOperation();
    const schema = operation?.response?.schema;
    if (!operation || !schema || operation.kind !== 'rest') {
      return null;
    }
    const path = findArrayPath(schema);
    const fields = suggestOptionFields(rowSchema(schema));
    return {
      listPath: path,
      value: fields.value ?? null,
      label: fields.label ?? null,
    };
  });

  /** Live endpoints only where the builder offers their source type. */
  private allowedKinds(): Set<string> {
    const settings = this.api.getDataSourceTypeSettings();
    return new Set([
      'rest',
      ...(settings.enableEventStream ? ['sse'] : []),
      ...(settings.enableWebsocket ? ['websocket'] : []),
    ]);
  }

  badge(operation: IOpenApiOperation): { text: string; tone: string } {
    return endpointBadge(operation);
  }

  readonly hasBody = computed(() => {
    this.revision();
    const method = String(this.source()?.params?.['method'] ?? '').toUpperCase();
    return (
      this.linkedOperation()?.kind === 'rest' &&
      BODY_METHODS.has(method === 'TABLE-POST' ? 'POST' : method) &&
      !!this.linkedOperation()?.requestBody
    );
  });

  constructor() {
    void this.state.ensureLoaded();
  }

  methodTone(method: string): string {
    return method.toLowerCase();
  }

  onQuery(value: string): void {
    this.query.set(value);
    this.activeIndex.set(0);
    this.open.set(true);
  }

  onFocus(): void {
    this.open.set(true);
  }

  onBlur(event: FocusEvent): void {
    // A click on a result moves focus into the list first; keep it open for that click.
    const next = event.relatedTarget as HTMLElement | null;
    if (next?.closest(`#${this.listId}`)) {
      return;
    }
    this.open.set(false);
  }

  onKeydown(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.open.set(true);
      this.activeIndex.set(count ? (this.activeIndex() + 1) % count : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex.set(count ? (this.activeIndex() - 1 + count) % count : 0);
    } else if (event.key === 'Enter') {
      const operation = this.results()[this.activeIndex()];
      if (this.open() && operation) {
        event.preventDefault();
        this.choose(operation);
      }
    } else if (event.key === 'Escape' && this.open()) {
      event.stopPropagation();
      this.open.set(false);
    }
  }

  choose(operation: IOpenApiOperation): void {
    const context = this.context();
    const source = this.source();
    const catalog = this.state.catalogOf(operation.specId);
    if (!context || !source || !catalog) {
      return;
    }
    const params = sourceParams(operation, catalog, this.api.getStructure());
    // Only a name and title the editor made up are replaced; ones a person chose stay.
    const keepsName = !/^source\d+(_\d+)?$/i.test(String(source.name ?? '').trim());
    const keepsTitle = !/^source \d+$/i.test(String(source.title ?? '').trim());
    context.apply({
      type: sourceType(operation),
      params,
      ...(keepsName ? {} : { name: dataSourceName(operation) }),
      ...(keepsTitle ? {} : { title: operation.summary || operation.operationId }),
    });
    this.revision.update((value) => value + 1);
    this.query.set('');
    this.open.set(false);
  }

  change(): void {
    this.open.set(true);
    queueMicrotask(() => this.searchInput()?.nativeElement.focus());
  }

  unlink(): void {
    this.context()?.apply({ params: { openApi: undefined } });
    this.revision.update((value) => value + 1);
  }

  openBodyBuilder(): void {
    this.context()?.openBodyBuilder();
  }

  showInApiTab(): void {
    const operation = this.linkedOperation();
    if (!operation) {
      return;
    }
    this.state.selectedKey.set(operation.key);
    this.api.switchToTab('openApi');
  }

  specTitle(specId: string): string {
    return this.state.catalogOf(specId)?.title ?? specId;
  }

  placeholder(): string {
    return this.i18n.t('openApi.picker.placeholder');
  }
}
