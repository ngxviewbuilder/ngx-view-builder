import { builderTestId } from '../../utils/builder-test-id';
import { NgComponentOutlet } from '@angular/common';
import {
  Component,
  HostListener,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DataSourceModel } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { FormsModule } from '@angular/forms';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NativeCodeEditor } from '../native-code-editor/native-code-editor';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { NvbJsonObjectCreator } from '../json-object-creator/json-object-creator';
import {
  DataSourceEditorExtensionRegistryService,
  INgxViewBuilderDataSourceEditorContext,
  INgxViewBuilderDataSourceEditorExtensionDefinition,
  INgxViewBuilderDataSourceEditorPatch,
  INgxViewBuilderDataSourceTypeSettings,
  NgxViewBuilderApiService,
} from '@ngxviewbuilder/runtime';
import {
  NgxViewBuilderWebsocketMessageModeEnum,
  type NgxViewBuilderDataSourceType,
} from '@ngxviewbuilder/runtime';

import { renameDataSourceReferences } from '../../utils/rename-data-source';

@Component({
  selector: 'data-source',
  imports: [
    FormsModule,
    UiTranslatePipe,
    NativeCodeEditor,
    NvbIcon,
    NvbSelect,
    NvbJsonObjectCreator,
    NgComponentOutlet,
  ],
  templateUrl: './data-source.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './data-source.scss',
})
export class DataSource implements OnInit, OnDestroy {
  /** Test ids: `builder-data-source-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('data-source');

  private structureService = inject(CreatorStructureService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  private dataSourceEditorExtensions = inject(DataSourceEditorExtensionRegistryService);

  /** What plugin components in the editor get to change the selected source with. */
  readonly extensionContext: INgxViewBuilderDataSourceEditorContext = {
    apply: (patch) => this.applyExtensionPatch(patch),
    openBodyBuilder: () => this.openBodyJsonObjectCreator(),
  };

  extensionsFor(source: DataSourceModel | null): INgxViewBuilderDataSourceEditorExtensionDefinition[] {
    return source ? this.dataSourceEditorExtensions.extensionsFor(source.type) : [];
  }

  /**
   * A plugin's edit goes through the same steps as a person's: params merged, a new name
   * carried into everything bound to the old one, the editors refreshed, the structure
   * marked changed.
   */
  private applyExtensionPatch(patch: INgxViewBuilderDataSourceEditorPatch): void {
    const source = this.selectedSource();
    if (!source || !patch) {
      return;
    }
    const nextType = String(patch.type ?? '').trim().toLowerCase();
    if (nextType && nextType !== source.type && this.isSourceTypeVisible(nextType)) {
      source.type = nextType as NgxViewBuilderDataSourceType;
    }
    this.ensureSourceParams(source);
    Object.entries(patch.params ?? {}).forEach(([key, value]) => {
      if (value === undefined) {
        delete source.params[key];
      } else {
        source.params[key] = value;
      }
    });
    if (typeof patch.title === 'string' && patch.title.trim()) {
      source.title = patch.title.trim();
    }
    const nextName = String(patch.name ?? '').trim();
    const previousName = String(source.name ?? '').trim();
    const nameTaken = (this.ensureDataSources() ?? []).some(
      (other) => other !== source && String(other?.name ?? '').trim() === nextName,
    );
    if (nextName && nextName !== previousName && !nameTaken) {
      source.name = nextName;
      if (previousName) {
        renameDataSourceReferences(
          this.structureService.getStructure() as unknown as Record<string, unknown>,
          previousName,
          nextName,
        );
      }
    }
    this.sources.set([...(this.ensureDataSources() ?? [])]);
    this.selectedSource.set(source);
    this.syncSelectedSourceEditorValues(source);
    this.refreshBodyEditorInstance();
    this.scheduleStructureChangedNotify();
  }

  readonly fieldTooltips: Record<string, string> = {
    type: [
      'Select where the data will come from.',
      'REST - HTTP request.',
      'Route - data from the active route.',
      'Local JSON - static or generated data.',
      'WebSocket - live data stream.',
    ].join('\n'),
    method: [
      'HTTP method used to call the REST source.',
      'GET - fetch data only.',
      'POST/PUT/PATCH/DELETE - send payload.',
      'TABLE-POST - POST with automatic table paging and filter params.',
    ].join('\n'),
    url: ['Request URL.', 'You can use placeholders with {...}.', 'Example: /api/users/{id}'].join(
      '\n',
    ),
    body: [
      'REST request body.',
      'Write JSON manually or use the object creator.',
      'Example: {"userId":"{el1}","rows":"{__table.el1.selectedRows}"}',
    ].join('\n'),
    routeKey: [
      'Key from the Angular route data object.',
      'Example: if the route has data: { user: ... }, write user here.',
    ].join('\n'),
    routePath: [
      'Additional path to a specific value in the route data object.',
      'Example: profile.name or items.0.id',
    ].join('\n'),
    websocketProtocols: [
      'Additional WebSocket sub-protocols sent during the handshake.',
      'Comma-separated.',
      'Example: json, updates',
    ].join('\n'),
    websocketMessage: [
      'Initial message sent immediately after connecting.',
      'Can be text or a JSON object.',
      'Example: {"type":"subscribe","channel":"orders"}',
    ].join('\n'),
    websocketMessagePath: [
      'Path to the useful payload in the received WebSocket message.',
      'If empty, the entire received message is used.',
      'Example: data.items or payload.result',
    ].join('\n'),
    sseEvents: [
      'Event types to listen to, from the event: line of the stream.',
      'Comma-separated. Empty takes every event.',
      'Example: order.updated, order.created',
    ].join('\n'),
    websocketMessageMode: [
      'Controls how incoming WebSocket messages update the datasource value.',
      'Replace current value - every new message overwrites the previous value.',
      'Push values in array - every new message is appended to an array.',
    ].join('\n'),
    localMode: [
      'JSON - write data directly here.',
      'Field value - data is taken from an existing field or variable.',
    ].join('\n'),
    localJson: [
      'Static or placeholder-assembled local data.',
      'You can use the object creator.',
      'Example: [{"id":1,"label":"New"}]',
    ].join('\n'),
    localFunction: [
      'Additional expression transformation after JSON loading.',
      'Context has data and all available placeholders.',
      'Example: {{ data.filter(x => x.active) }}',
    ].join('\n'),
    dataPath: [
      'Path to the current field, variable, or another source value.',
      'Example: el1, panel.userId or __variables.customerId',
    ].join('\n'),
  };

  sources = signal<DataSourceModel[]>([]);

  dataSourceTypeSettings = signal<INgxViewBuilderDataSourceTypeSettings>({
    enableWebsocket: false,
    enableEventStream: false,
  });

  allElementPaths = signal<string[]>([]);

  leftWidth = signal<number>(32);

  readonly sourceTypeOptions = [
    { value: 'rest', key: 'sources.type.api', label: 'API request' },
    { value: 'route', key: 'sources.type.route', label: 'Route data' },
    { value: 'local', key: 'sources.type.localData', label: 'Local data' },
    { value: 'websocket', key: 'sources.type.websocket', label: 'WebSocket' },
    { value: 'sse', key: 'sources.type.sse', label: 'Event stream' },
  ];

  readonly restMethods = [
    { value: 'GET', label: 'GET' },
    { value: 'POST', label: 'POST' },
    { value: 'PUT', label: 'PUT' },
    { value: 'PATCH', label: 'PATCH' },
    { value: 'DELETE', label: 'DELETE' },
  ];

  /**
   * The method as the picker shows it. TABLE-POST is stored for a POST that also sends the
   * table's paging, sorting and filters; it reads as POST plus a switch below the URL.
   */
  displayMethod(source: DataSourceModel): string {
    const method = String(source?.params?.['method'] ?? 'GET').toUpperCase();
    return method === 'TABLE-POST' ? 'POST' : method;
  }

  isTableQuery(source: DataSourceModel): boolean {
    return String(source?.params?.['method'] ?? '').toUpperCase() === 'TABLE-POST';
  }

  setTableQuery(enabled: boolean): void {
    const source = this.selectedSource();
    if (!source) {
      return;
    }
    source.params['method'] = enabled ? 'TABLE-POST' : 'POST';
    this.scheduleStructureChangedNotify();
  }

  /**
   * Tables and list grids that load from this source. The table-query switch is offered
   * only for these: a POST nobody pages through has no table state to send.
   */
  tableConsumers(source: DataSourceModel): string[] {
    const name = String(source?.name ?? '').trim();
    if (!name) {
      return [];
    }
    const labels: string[] = [];
    const walk = (elements: Record<string, unknown> | null | undefined): void => {
      Object.values(elements ?? {}).forEach((raw) => {
        const element = raw as Record<string, unknown> | null;
        if (!element) {
          return;
        }
        const type = String(element['type'] ?? '');
        const bound =
          String((element['dataSource'] as Record<string, unknown> | undefined)?.['name'] ?? '') === name ||
          String(element['tableDataSourceName'] ?? '') === name;
        if (bound && (type === 'table' || type === 'listGrid')) {
          labels.push(String(element['label'] ?? '').trim() || String(element['name'] ?? ''));
        }
        if (element['template'] && typeof element['template'] === 'object') {
          walk(element['template'] as Record<string, unknown>);
        }
      });
    };
    walk(this.structureService.getStructure()?.elements as Record<string, unknown>);
    return labels;
  }

  /** The small type mark in the list: the HTTP method for a request. */
  typeBadge(source: DataSourceModel): { text: string; tone: string } {
    switch (source?.type) {
      case 'route':
        return { text: 'ROUTE', tone: 'neutral' };
      case 'local':
        return { text: 'JSON', tone: 'neutral' };
      case 'websocket':
        return { text: 'WS', tone: 'neutral' };
      case 'sse':
        return { text: 'SSE', tone: 'neutral' };
      default: {
        const method = String(source?.params?.['method'] ?? 'GET').toUpperCase();
        const shown = method === 'TABLE-POST' ? 'POST' : method;
        return { text: shown, tone: shown.toLowerCase() };
      }
    }
  }

  /** One line under the name: where the data comes from, without the noise. */
  summaryOf(source: DataSourceModel): string {
    const params = (source?.params ?? {}) as Record<string, unknown>;
    if (source?.type === 'route') {
      return String(params['routeDataKey'] ?? '').trim();
    }
    if (source?.type === 'local') {
      return params['localMode'] === 'dataPath' ? String(params['dataPath'] ?? '').trim() : '';
    }
    const url = String(params['url'] ?? '').trim();
    return url.replace(/^https?:\/\/[^/]+/i, '') || url;
  }

  setMethod(method: string): void {
    const source = this.selectedSource();
    if (!source) {
      return;
    }
    // Picking POST again keeps a table query a table query.
    source.params['method'] = method === 'POST' && this.isTableQuery(source) ? 'TABLE-POST' : method;
    this.syncSelectedSourceEditorValues(source);
    this.scheduleStructureChangedNotify();
  }

  isResizing = signal<boolean>(false);

  selectedSource = signal<DataSourceModel | null>(null);

  selectedIndex = signal<number | null>(null);

  editorTheme = signal<'light' | 'dark'>('light');

  bodyFormatError = signal<string>('');

  bodyEditorValue = signal<string>('');

  showBodyEditorInstance = signal<boolean>(true);

  localJsonFormatError = signal<string>('');

  localJsonEditorValue = signal<string>('[]');

  showLocalJsonEditorInstance = signal<boolean>(true);

  websocketMessageFormatError = signal<string>('');

  websocketMessageEditorValue = signal<string>('');

  showWebsocketMessageEditorInstance = signal<boolean>(true);

  jsonObjectCreatorBindingPaths = signal<string[]>([]);

  isBodyJsonObjectCreatorOpen = signal<boolean>(false);

  bodyJsonObjectCreatorInitialJson = signal<string>('');

  isLocalJsonObjectCreatorOpen = signal<boolean>(false);

  localJsonObjectCreatorInitialJson = signal<string>('');

  isWebsocketMessageJsonObjectCreatorOpen = signal<boolean>(false);

  websocketMessageJsonObjectCreatorInitialJson = signal<string>('');

  // v2: the list is a narrow column now; the old key held a 50/50 split.
  private readonly STORAGE_KEY = 'data-source-split-width-v2';

  private structureChangedTimer: ReturnType<typeof setTimeout> | null = null;

  private bodyEditorRefreshTimer: ReturnType<typeof setTimeout> | null = null;

  private localJsonEditorRefreshTimer: ReturnType<typeof setTimeout> | null = null;

  private websocketMessageEditorRefreshTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly dataSourceTypeSettingsListener = (event: {
    settings: INgxViewBuilderDataSourceTypeSettings;
  }): void => {
    this.dataSourceTypeSettings.set({
      enableWebsocket: Boolean(event?.settings?.enableWebsocket),
      enableEventStream: Boolean(event?.settings?.enableEventStream),
    });
  };

  ngOnInit(): void {
    const savedWidth = localStorage.getItem(this.STORAGE_KEY);
    if (savedWidth) {
      const width = parseFloat(savedWidth);
      if (width >= 20 && width <= 80) {
        this.leftWidth.set(width);
      }
    }
    const configuredTheme = String(this.structureService.getStructure()?.settings?.theme ?? 'light')
      .trim()
      .toLowerCase();
    this.editorTheme.set(configuredTheme === 'dark' ? 'dark' : 'light');
    this.dataSourceTypeSettings.set(this.ngxViewBuilderApiService.getDataSourceTypeSettings());
    this.ngxViewBuilderApiService.onDataSourceTypeSettingsChanged.add(
      this.dataSourceTypeSettingsListener,
    );
    this.loadSources();
    this.loadAllElementPaths();
  }

  ngOnDestroy(): void {
    this.ngxViewBuilderApiService.onDataSourceTypeSettingsChanged.remove(
      this.dataSourceTypeSettingsListener,
    );
    if (this.structureChangedTimer !== null) {
      clearTimeout(this.structureChangedTimer);
      this.structureChangedTimer = null;
    }
    if (this.bodyEditorRefreshTimer !== null) {
      clearTimeout(this.bodyEditorRefreshTimer);
      this.bodyEditorRefreshTimer = null;
    }
    if (this.localJsonEditorRefreshTimer !== null) {
      clearTimeout(this.localJsonEditorRefreshTimer);
      this.localJsonEditorRefreshTimer = null;
    }
    if (this.websocketMessageEditorRefreshTimer !== null) {
      clearTimeout(this.websocketMessageEditorRefreshTimer);
      this.websocketMessageEditorRefreshTimer = null;
    }
  }

  deleteSource(index: number): void {
    const dataSources = this.ensureDataSources();
    if (!dataSources) return;
    if (index < 0 || index >= dataSources.length) return;
    dataSources.splice(index, 1);
    this.sources.set([...dataSources]);
    this.loadAllElementPaths();
    const currentSelectedIndex = this.selectedIndex();
    if (currentSelectedIndex === null) return;
    if (this.sources().length === 0) {
      this.selectedIndex.set(null);
      this.selectedSource.set(null);
      this.scheduleStructureChangedNotify();
      return;
    }
    let nextIndex = currentSelectedIndex;
    if (index < currentSelectedIndex) {
      nextIndex = currentSelectedIndex - 1;
    } else if (index === currentSelectedIndex) {
      nextIndex = Math.min(currentSelectedIndex, this.sources().length - 1);
    }
    this.selectSource(this.sources()[nextIndex], nextIndex);
    this.scheduleStructureChangedNotify();
  }

  loadSources(): void {
    const dataSources = this.ensureDataSources();
    if (!dataSources) {
      this.sources.set([]);
      this.selectedSource.set(null);
      this.selectedIndex.set(null);
      return;
    }
    dataSources.forEach((source, index) => this.ensureSourceIdentity(source, index));
    this.sources.set([...dataSources]);
  }

  getDefaultSourceName(index: number): string {
    return `source${index + 1}`;
  }

  getDefaultSourceTitle(index: number): string {
    return `Source ${index + 1}`;
  }

  /** The name a source had when its name field took focus; see normalizeSourceIdentity. */
  private sourceNameBeforeEdit: { source: DataSourceModel; name: string } | null = null;

  rememberSourceName(source: DataSourceModel): void {
    this.sourceNameBeforeEdit = source ? { source, name: String(source.name ?? '').trim() } : null;
  }

  normalizeSourceIdentity(source: DataSourceModel, index: number): void {
    if (!source) {
      return;
    }
    source.name = String(source.name ?? '').trim();
    this.ensureSourceIdentity(source, index);
    const before = this.sourceNameBeforeEdit;
    this.sourceNameBeforeEdit = null;
    const nameStillUsed = (this.ensureDataSources() ?? []).some(
      (other) => other !== source && String(other?.name ?? '').trim() === before?.name,
    );
    if (before && before.source === source && before.name && before.name !== source.name && !nameStillUsed) {
      // Everything bound to the old name follows the rename, or a table bound to it
      // is left asking for a source that no longer exists and empties.
      renameDataSourceReferences(
        this.structureService.getStructure() as unknown as Record<string, unknown>,
        before.name,
        source.name,
      );
    }
    this.sources.set([...(this.ensureDataSources() ?? [])]);
    this.loadAllElementPaths();
    this.scheduleStructureChangedNotify();
  }

  addSource(): void {
    const dataSources = this.ensureDataSources();
    if (!dataSources) return;
    const order = dataSources.length + 1;
    const name = this.getNextSourceName();
    const newSource = new DataSourceModel({
      name,
      title: `Source ${order}`,
      params: {
        method: 'GET',
        url: '',
      },
      type: 'rest',
    });
    dataSources.push(newSource);
    this.sources.set([...dataSources]);
    this.selectSource(newSource, dataSources.length - 1);
    this.loadAllElementPaths();
    this.scheduleStructureChangedNotify();
  }

  selectSource(source: DataSourceModel, index?: number): void {
    if (!source) {
      this.selectedSource.set(null);
      this.selectedIndex.set(null);
      this.bodyFormatError.set('');
      this.localJsonFormatError.set('');
      this.websocketMessageFormatError.set('');
      this.syncSelectedSourceEditorValues(null);
      return;
    }
    this.ensureSourceParams(source);
    this.selectedSource.set(source);
    this.bodyFormatError.set('');
    this.localJsonFormatError.set('');
    this.websocketMessageFormatError.set('');
    if (typeof index === 'number') {
      this.selectedIndex.set(index);
    } else {
      this.selectedIndex.set(this.sources().findIndex((s) => s === source));
    }
    this.syncSelectedSourceEditorValues(source);
  }

  setSourceType(type: NgxViewBuilderDataSourceType): void {
    const source = this.selectedSource();
    if (!source) return;
    if (!['rest', 'route', 'local', 'websocket', 'sse'].includes(type)) return;
    if (!this.isSourceTypeVisible(type)) return;
    source.type = type;
    this.ensureSourceParams(source);
    this.bodyFormatError.set('');
    this.localJsonFormatError.set('');
    this.websocketMessageFormatError.set('');
    this.syncSelectedSourceEditorValues(source);
    this.scheduleStructureChangedNotify();
  }

  setLocalMode(mode: 'json' | 'dataPath'): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'local') return;
    source.params['localMode'] = mode;
    this.ensureSourceParams(source);
    this.localJsonFormatError.set('');
    this.syncSelectedSourceEditorValues(source);
    this.scheduleStructureChangedNotify();
  }

  shouldShowBodyEditor(source: DataSourceModel | null): boolean {
    if (!source || source.type !== 'rest') {
      return false;
    }
    const method = String(source.params?.['method'] ?? 'GET')
      .trim()
      .toUpperCase();
    return method !== 'GET';
  }

  /** Sources whose URL field the user has left at least once; only those show the error. */
  private touchedUrlSources = new Set<string>();

  markUrlTouched(source: DataSourceModel | null): void {
    if (source?.name) {
      this.touchedUrlSources.add(source.name);
    }
  }

  /**
   * A new source starts without a URL, and calling that an error before anyone typed was
   * just noise. The message waits until the field has been visited and left empty.
   */
  showRestUrlError(source: DataSourceModel | null): boolean {
    return (
      Boolean(source?.name) &&
      this.touchedUrlSources.has(source!.name) &&
      this.isRestUrlMissing(source)
    );
  }

  isRestUrlMissing(source: DataSourceModel | null): boolean {
    if (!source || source.type !== 'rest') {
      return false;
    }
    const url = String(source.params?.['url'] ?? '').trim();
    return !url;
  }

  getBodyTemplateText(source: DataSourceModel | null): string {
    if (!source) {
      return '';
    }
    const value = source.params?.['body'] ?? source.params?.['payload'];
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }

  onBodyTemplateChange(value: string): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'rest') {
      return;
    }
    this.bodyEditorValue.set(String(value ?? ''));
    this.bodyFormatError.set('');
    const parsed = this.parseBodyTemplate(value);
    if (parsed === undefined) {
      delete source.params['body'];
      delete source.params['payload'];
      this.scheduleStructureChangedNotify();
      return;
    }
    source.params['body'] = parsed;
    delete source.params['payload'];
    this.scheduleStructureChangedNotify();
  }

  async onBodyTemplateBlur(value: string): Promise<void> {
    const source = this.selectedSource();
    if (!source || source.type !== 'rest') {
      return;
    }
    const raw = String(value ?? '').trim();
    if (!raw) {
      this.bodyFormatError.set('');
      this.onBodyTemplateChange('');
      return;
    }
    try {
      const formatted = await this.formatJsonWithPrettier(raw);
      this.bodyEditorValue.set(formatted);
      this.onBodyTemplateChange(formatted);
      this.bodyFormatError.set('');
    } catch {
      this.onBodyTemplateChange(value);
      this.bodyFormatError.set('Invalid JSON format. Saved as text until you fix the syntax.');
    }
  }

  openBodyJsonObjectCreator(): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'rest' || !this.shouldShowBodyEditor(source)) {
      return;
    }
    this.bodyJsonObjectCreatorInitialJson.set(this.bodyEditorValue());
    this.isBodyJsonObjectCreatorOpen.set(true);
  }

  closeBodyJsonObjectCreator(): void {
    this.isBodyJsonObjectCreatorOpen.set(false);
  }

  onBodyJsonObjectCreatorSave(json: string): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'rest') {
      this.closeBodyJsonObjectCreator();
      return;
    }
    try {
      const parsedJson = JSON.parse(String(json ?? '{}'));
      const normalizedJson = JSON.stringify(parsedJson, null, 2);
      source.params['body'] = parsedJson;
      delete source.params['payload'];
      this.bodyEditorValue.set(normalizedJson);
      this.bodyFormatError.set('');
      this.sources.set([...(this.ensureDataSources() ?? [])]);
      this.selectedSource.set(source);
      this.refreshBodyEditorInstance();
      this.scheduleStructureChangedNotify();
    } catch {
      this.bodyFormatError.set('Failed to save JSON builder value.');
    }
    this.closeBodyJsonObjectCreator();
  }

  getLocalJsonText(source: DataSourceModel | null): string {
    if (!source || source.type !== 'local') {
      return '';
    }
    const value = source.params?.['dataJson'];
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }

  onLocalJsonChange(value: string): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'local') {
      return;
    }
    this.localJsonEditorValue.set(String(value ?? ''));
    source.params['dataJson'] = String(value ?? '');
    this.localJsonFormatError.set('');
    this.scheduleStructureChangedNotify();
  }

  async onLocalJsonBlur(value: string): Promise<void> {
    const source = this.selectedSource();
    if (!source || source.type !== 'local') {
      return;
    }
    const raw = String(value ?? '').trim();
    if (!raw) {
      source.params['dataJson'] = '[]';
      this.localJsonEditorValue.set('[]');
      this.localJsonFormatError.set('');
      this.scheduleStructureChangedNotify();
      return;
    }
    try {
      const formatted = await this.formatJsonWithPrettier(raw);
      source.params['dataJson'] = formatted;
      this.localJsonEditorValue.set(formatted);
      this.localJsonFormatError.set('');
    } catch {
      source.params['dataJson'] = String(value ?? '');
      this.localJsonEditorValue.set(String(value ?? ''));
      this.localJsonFormatError.set('Invalid JSON format.');
    }
    this.scheduleStructureChangedNotify();
  }

  openLocalJsonObjectCreator(): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'local') {
      return;
    }
    this.localJsonObjectCreatorInitialJson.set(this.localJsonEditorValue());
    this.isLocalJsonObjectCreatorOpen.set(true);
  }

  closeLocalJsonObjectCreator(): void {
    this.isLocalJsonObjectCreatorOpen.set(false);
  }

  onLocalJsonObjectCreatorSave(json: string): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'local') {
      this.closeLocalJsonObjectCreator();
      return;
    }
    try {
      const parsedJson = JSON.parse(String(json ?? '[]'));
      const normalizedJson = JSON.stringify(parsedJson, null, 2);
      // Stored as text, the same as when the JSON is typed into the editor.
      source.params['dataJson'] = normalizedJson;
      this.localJsonEditorValue.set(normalizedJson);
      this.localJsonFormatError.set('');
      this.sources.set([...(this.ensureDataSources() ?? [])]);
      this.selectedSource.set(source);
      this.refreshLocalJsonEditorInstance();
      this.scheduleStructureChangedNotify();
    } catch {
      this.localJsonFormatError.set('Invalid JSON format.');
    }
    this.closeLocalJsonObjectCreator();
  }

  @HostListener('input')
  onAnyInputChange(): void {
    this.scheduleStructureChangedNotify();
  }

  @HostListener('change')
  onAnyControlChange(): void {
    this.scheduleStructureChangedNotify();
  }

  onMouseDown(event: MouseEvent): void {
    event.preventDefault();
    const resizer = event.currentTarget as HTMLElement | null;
    const container = resizer?.closest('.nvb-pages') as HTMLElement | null;
    if (!container) {
      return;
    }
    this.isResizing.set(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    const onMouseMove = (e: MouseEvent) => {
      if (!this.isResizing()) return;
      const containerRect = container.getBoundingClientRect();
      const newWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;
      if (newWidth >= 20 && newWidth <= 80) {
        this.leftWidth.set(newWidth);
      }
    };
    const onMouseUp = () => {
      this.isResizing.set(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      localStorage.setItem(this.STORAGE_KEY, this.leftWidth().toString());
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }

  private scheduleStructureChangedNotify(): void {
    if (this.structureChangedTimer !== null) {
      clearTimeout(this.structureChangedTimer);
    }
    this.structureChangedTimer = setTimeout(() => {
      this.structureChangedTimer = null;
      this.ngxViewBuilderApiService.notifyStructureChanged();
    }, 80);
  }

  private ensureDataSources(): DataSourceModel[] | null {
    const structure = this.structureService.getStructure();
    if (!structure) {
      return null;
    }
    if (!structure.dataSources) {
      structure.dataSources = [];
    }
    return structure.dataSources;
  }

  private loadAllElementPaths(): void {
    const structure = this.structureService.getStructure();
    const structureElements = Object.keys(structure?.elements ?? {});
    const flatMapElements = Object.keys(this.structureService.flatModelMap ?? {});
    const elementPaths = Array.from(new Set([...structureElements, ...flatMapElements]))
      .filter((path) => String(path ?? '').trim().length > 0)
      .sort();
    const variableNames = Array.isArray(structure?.settings?.['variables'])
      ? (structure.settings['variables'] as unknown[])
          .map((row) => String((row as Record<string, unknown>)?.['name'] ?? '').trim())
          .filter((name) => name.length > 0)
      : [];
    const sourceNames = Array.isArray(structure?.dataSources)
      ? structure.dataSources
          .map((source) => String(source?.name ?? '').trim())
          .filter((name) => name.length > 0)
      : [];
    this.allElementPaths.set(elementPaths);
    this.jsonObjectCreatorBindingPaths.set(
      this.buildJsonObjectCreatorBindingPaths(elementPaths, variableNames, sourceNames),
    );
  }

  private ensureSourceParams(source: DataSourceModel): void {
    if (!source.params) {
      source.params = {};
    }
    if (source.type === 'rest') {
      if (!source.params['method']) {
        source.params['method'] = 'GET';
      }
      if (!source.params['url']) {
        source.params['url'] = '';
      }
      return;
    }
    if (source.type === 'websocket') {
      if (!source.params['url']) {
        source.params['url'] = '';
      }
      if (!source.params['protocols']) {
        source.params['protocols'] = '';
      }
      if (!source.params['message']) {
        source.params['message'] = '';
      }
      if (!source.params['messagePath']) {
        source.params['messagePath'] = '';
      }
      if (!source.params['messageMode']) {
        source.params['messageMode'] = NgxViewBuilderWebsocketMessageModeEnum.ReplaceCurrent;
      }
      return;
    }
    if (source.type === 'sse') {
      source.params['url'] ??= '';
      source.params['events'] ??= '';
      source.params['messagePath'] ??= '';
      source.params['messageMode'] ??= NgxViewBuilderWebsocketMessageModeEnum.ReplaceCurrent;
      return;
    }
    if (source.type === 'route') {
      if (!source.params['routeDataKey']) {
        source.params['routeDataKey'] = '';
      }
      if (!source.params['routeDataPath']) {
        source.params['routeDataPath'] = '';
      }
      return;
    }
    if (source.type === 'local') {
      if (!source.params['localMode']) {
        source.params['localMode'] = 'json';
      }
      const mode = String(source.params['localMode']);
      if (mode === 'dataPath') {
        if (!source.params['dataPath']) {
          source.params['dataPath'] = '';
        }
        return;
      }
      if (!source.params['dataJson']) {
        source.params['dataJson'] = '[]';
      }
      if (!source.params['dataFunction']) {
        source.params['dataFunction'] = '';
      }
    }
  }

  isSourceTypeVisible(type: string): boolean {
    const normalizedType = String(type ?? '')
      .trim()
      .toLowerCase();
    if (['rest', 'route', 'local'].includes(normalizedType)) {
      return true;
    }
    if (normalizedType === 'websocket') {
      return Boolean(this.dataSourceTypeSettings().enableWebsocket);
    }
    if (normalizedType === 'sse') {
      return Boolean(this.dataSourceTypeSettings().enableEventStream);
    }
    return false;
  }

  getWebsocketMessageText(source: DataSourceModel | null): string {
    if (!source || source.type !== 'websocket') {
      return '';
    }
    const value = source.params?.['message'];
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }

  onWebsocketMessageChange(value: string): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'websocket') {
      return;
    }
    this.websocketMessageEditorValue.set(String(value ?? ''));
    this.websocketMessageFormatError.set('');
    const parsed = this.parseBodyTemplate(value);
    source.params['message'] = parsed === undefined ? '' : parsed;
    this.scheduleStructureChangedNotify();
  }

  async onWebsocketMessageBlur(value: string): Promise<void> {
    const source = this.selectedSource();
    if (!source || source.type !== 'websocket') {
      return;
    }
    const raw = String(value ?? '').trim();
    if (!raw) {
      source.params['message'] = '';
      this.websocketMessageEditorValue.set('');
      this.websocketMessageFormatError.set('');
      this.scheduleStructureChangedNotify();
      return;
    }
    try {
      const formatted = await this.formatJsonWithPrettier(raw);
      source.params['message'] = JSON.parse(formatted);
      this.websocketMessageEditorValue.set(formatted);
      this.websocketMessageFormatError.set('');
    } catch {
      source.params['message'] = String(value ?? '');
      this.websocketMessageEditorValue.set(String(value ?? ''));
      this.websocketMessageFormatError.set('');
    }
    this.scheduleStructureChangedNotify();
  }

  openWebsocketMessageJsonObjectCreator(): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'websocket') {
      return;
    }
    this.websocketMessageJsonObjectCreatorInitialJson.set(this.websocketMessageEditorValue());
    this.isWebsocketMessageJsonObjectCreatorOpen.set(true);
  }

  closeWebsocketMessageJsonObjectCreator(): void {
    this.isWebsocketMessageJsonObjectCreatorOpen.set(false);
  }

  onWebsocketMessageJsonObjectCreatorSave(json: string): void {
    const source = this.selectedSource();
    if (!source || source.type !== 'websocket') {
      this.closeWebsocketMessageJsonObjectCreator();
      return;
    }
    try {
      const parsedJson = JSON.parse(String(json ?? '{}'));
      const normalizedJson = JSON.stringify(parsedJson, null, 2);
      source.params['message'] = parsedJson;
      this.websocketMessageEditorValue.set(normalizedJson);
      this.websocketMessageFormatError.set('');
      this.sources.set([...(this.ensureDataSources() ?? [])]);
      this.selectedSource.set(source);
      this.refreshWebsocketMessageEditorInstance();
      this.scheduleStructureChangedNotify();
    } catch {
      this.websocketMessageFormatError.set('Failed to save WebSocket message value.');
    }
    this.closeWebsocketMessageJsonObjectCreator();
  }

  private parseBodyTemplate(raw: string): unknown {
    const value = String(raw ?? '');
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    if (/^\{[^{}]+\}$/.test(trimmed)) {
      return trimmed;
    }
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return value;
      }
    }
    return value;
  }

  private async formatJsonWithPrettier(value: string): Promise<string> {
    const [{ format }, estreePluginModule] = await Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/estree'),
    ]);
    const estreePlugin =
      (
        estreePluginModule as {
          default?: unknown;
        }
      ).default ?? estreePluginModule;
    return format(String(value ?? ''), {
      parser: 'json',
      plugins: [estreePlugin as any],
      printWidth: 100,
      tabWidth: 2,
    });
  }

  private buildJsonObjectCreatorBindingPaths(
    elementPaths: string[],
    variableNames: string[],
    sourceNames: string[],
  ): string[] {
    return Array.from(
      new Set([
        ...elementPaths,
        ...sourceNames,
        '__route.id',
        '__route.url',
        '__route.params',
        '__route.queryParams',
        '__route.data',
        '__route.fragment',
        '__external',
        '__variables',
        '__variables.route.id',
        '__variables.external',
        '__table.request',
        ...variableNames,
        ...variableNames.map((name) => `__variables.${name}`),
      ]),
    )
      .filter((path) => String(path ?? '').trim().length > 0)
      .sort();
  }

  private syncSelectedSourceEditorValues(source: DataSourceModel | null): void {
    this.bodyEditorValue.set(this.getBodyTemplateText(source));
    this.localJsonEditorValue.set(this.getLocalJsonText(source));
    this.websocketMessageEditorValue.set(this.getWebsocketMessageText(source));
  }

  private refreshBodyEditorInstance(): void {
    if (this.bodyEditorRefreshTimer !== null) {
      clearTimeout(this.bodyEditorRefreshTimer);
      this.bodyEditorRefreshTimer = null;
    }
    this.showBodyEditorInstance.set(false);
    this.bodyEditorRefreshTimer = setTimeout(() => {
      this.bodyEditorRefreshTimer = null;
      this.showBodyEditorInstance.set(true);
    }, 0);
  }

  private refreshLocalJsonEditorInstance(): void {
    if (this.localJsonEditorRefreshTimer !== null) {
      clearTimeout(this.localJsonEditorRefreshTimer);
      this.localJsonEditorRefreshTimer = null;
    }
    this.showLocalJsonEditorInstance.set(false);
    this.localJsonEditorRefreshTimer = setTimeout(() => {
      this.localJsonEditorRefreshTimer = null;
      this.showLocalJsonEditorInstance.set(true);
    }, 0);
  }

  private refreshWebsocketMessageEditorInstance(): void {
    if (this.websocketMessageEditorRefreshTimer !== null) {
      clearTimeout(this.websocketMessageEditorRefreshTimer);
      this.websocketMessageEditorRefreshTimer = null;
    }
    this.showWebsocketMessageEditorInstance.set(false);
    this.websocketMessageEditorRefreshTimer = setTimeout(() => {
      this.websocketMessageEditorRefreshTimer = null;
      this.showWebsocketMessageEditorInstance.set(true);
    }, 0);
  }

  private getNextSourceName(): string {
    const usedNames = new Set((this.ensureDataSources() ?? []).map((source) => source.name));
    let index = 1;
    while (usedNames.has(`source${index}`)) {
      index++;
    }
    return `source${index}`;
  }

  private ensureSourceIdentity(source: DataSourceModel, index: number): void {
    if (!source) {
      return;
    }
    const normalizedName = String(source.name ?? '').trim();
    if (!normalizedName) {
      source.name = this.getDefaultUniqueSourceName(source, index);
    }
    const normalizedTitle = String(source.title ?? '').trim();
    if (!normalizedTitle) {
      source.title = this.getDefaultSourceTitle(index);
    }
  }

  private getDefaultUniqueSourceName(source: DataSourceModel, index: number): string {
    const baseName = this.getDefaultSourceName(index);
    const usedNames = new Set(
      (this.ensureDataSources() ?? [])
        .filter((currentSource) => currentSource !== source)
        .map((currentSource) => String(currentSource?.name ?? '').trim())
        .filter((name) => !!name),
    );
    if (!usedNames.has(baseName)) {
      return baseName;
    }
    let suffix = 1;
    while (usedNames.has(`${baseName}_${suffix}`)) {
      suffix++;
    }
    return `${baseName}_${suffix}`;
  }
}
