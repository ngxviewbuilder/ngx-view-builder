import { EventEmitter } from '../../events/event-emitter';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { ElementBaseModel } from '../structure/element-base.model';
import { ILegacyTabsProItem, ITabDefinition, TabsPosition, TabsVariant } from './tabs.types';

export type { ILegacyTabsProItem, ITabDefinition, TabsPosition, TabsVariant } from './tabs.types';

export type TabsItemSourceMode = 'manual' | 'dataSource';

export class TabsModel extends ElementBaseModel {
  tabs: ITabDefinition[] = [
    { value: 'tab1', label: 'Tab 1' },
    { value: 'tab2', label: 'Tab 2' },
  ];

  itemSourceMode: TabsItemSourceMode = 'manual';

  tabsDataPath = '';

  activeTabDataPath = '';

  showContent = true;

  tabTemplateName?: string;

  tabTemplate?: string;

  fullWidthTabs = false;

  tabsPosition: TabsPosition = 'top';

  tabsVariant: TabsVariant = 'buttons';

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(
    data?: Partial<TabsModel> & {
      items?: ILegacyTabsProItem[];
    },
  ) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    const legacyItems = Array.isArray(data?.items) ? data.items : [];
    if ((!Array.isArray(this.tabs) || this.tabs.length === 0) && legacyItems.length > 0) {
      this.tabs = legacyItems.map((item, index) => ({
        value: `tab${index + 1}`,
        label: String(item?.label ?? '').trim() || `Tab ${index + 1}`,
        content: String(item?.value ?? '').trim(),
      }));
    }
    if (!Array.isArray(this.tabs) || this.tabs.length === 0) {
      this.tabs = [
        { value: 'tab1', label: 'Tab 1' },
        { value: 'tab2', label: 'Tab 2' },
      ];
    }
    this.tabs = this.normalizeTabs(this.tabs);
    this.fullWidthTabs = Boolean(this.fullWidthTabs);
    const normalizedTabsPosition = String(this.tabsPosition ?? 'top')
      .trim()
      .toLowerCase();
    this.tabsPosition =
      normalizedTabsPosition === 'left' || normalizedTabsPosition === 'right'
        ? normalizedTabsPosition
        : 'top';
    const normalizedTabsVariant = String(this.tabsVariant ?? 'buttons')
      .trim()
      .toLowerCase();
    this.tabsVariant =
      normalizedTabsVariant === 'header' || normalizedTabsVariant === 'underline'
        ? normalizedTabsVariant
        : 'buttons';
    this.itemSourceMode = this.normalizeItemSourceMode(this.itemSourceMode);
    this.tabsDataPath = String(this.tabsDataPath ?? '').trim();
    this.activeTabDataPath = String(this.activeTabDataPath ?? '').trim();
    this.showContent = this.showContent !== false;
    this.tabTemplateName = this.normalizeOptionalText(this.tabTemplateName);
    this.tabTemplate = this.normalizeOptionalText(this.tabTemplate);
    this.dataSourceLoaded = !this.hasActiveItemsDataSource();
    this.onDataSourceChanged.add((event) => {
      if (!this.shouldConsumeItemsDataSourceEvent(event)) {
        this.dataSourceLoaded = !this.hasActiveItemsDataSource();
        this.afterDataSourceLoad.fire();
        return;
      }
      this.setTabsFromSource(event.result);
      this.dataSourceLoaded = true;
      this.afterDataSourceLoad.fire();
    });
  }

  @IgnoreInJson()
  setTabsFromSource(result: unknown): void {
    this.tabs = this.normalizeSourceTabs(this.resolveItemsFromSource(result));
  }

  @IgnoreInJson()
  private normalizeTabs(source: unknown): ITabDefinition[] {
    if (!Array.isArray(source)) {
      return [];
    }
    return source.map((tab, index) => {
      const id = String(tab?.id ?? '').trim();
      const value = String(tab?.value ?? id).trim() || `tab${index + 1}`;
      return {
        ...(tab ?? {}),
        id: id || value,
        value,
        label: String(tab?.label ?? '').trim() || `Tab ${index + 1}`,
        visibleIf: String(tab?.visibleIf ?? '').trim() || undefined,
        disabledIf: String(tab?.disabledIf ?? '').trim() || undefined,
        content: String(tab?.content ?? '').trim() || undefined,
      };
    });
  }

  @IgnoreInJson()
  private normalizeSourceTabs(source: unknown): ITabDefinition[] {
    if (!Array.isArray(source)) {
      return [];
    }
    return source.map((item, index) => this.normalizeSourceTab(item, index));
  }

  @IgnoreInJson()
  private normalizeSourceTab(source: unknown, index: number): ITabDefinition {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      const label = String(source ?? '').trim();
      const value = `tab${index + 1}`;
      return {
        id: value,
        value,
        label: label || `Tab ${index + 1}`,
      };
    }
    const item = source as Record<string, unknown>;
    const labelKey = String(this.dataSource?.optionLabel ?? 'label').trim() || 'label';
    const valueKey = String(this.dataSource?.optionValue ?? 'value').trim() || 'value';
    const mappedValue = this.resolveMappedValue(item, valueKey);
    const value = this.firstText(
      item['id'],
      mappedValue,
      item['code'],
      item['value'],
      `tab${index + 1}`,
    );
    const label = this.firstText(
      this.resolveMappedValue(item, labelKey),
      item['label'],
      item['title'],
      item['name'],
      `Tab ${index + 1}`,
    );
    return {
      ...item,
      id: value,
      value,
      label,
      visibleIf: String(item['visibleIf'] ?? '').trim() || undefined,
      disabledIf: String(item['disabledIf'] ?? '').trim() || undefined,
      content: this.firstText(item['content'], item['description'], item['text']) || undefined,
    };
  }

  @IgnoreInJson()
  private resolveItemsFromSource(source: unknown): unknown[] {
    const configuredPath = String(this.tabsDataPath ?? '').trim();
    if (configuredPath) {
      const configuredValue = this.readPath(source, configuredPath);
      if (Array.isArray(configuredValue)) {
        return configuredValue;
      }
    }
    if (Array.isArray(source)) {
      return source;
    }
    if (!source || typeof source !== 'object') {
      return [];
    }
    const candidatePaths = [
      'tabs',
      'items',
      'data.tabs',
      'data.items',
      'data.rows',
      'data.records',
      'data.results',
      'records',
      'rows',
      'results',
      'result',
      'data',
    ];
    for (const path of candidatePaths) {
      const value = this.readPath(source, path);
      if (Array.isArray(value)) {
        return value;
      }
    }
    return [];
  }

  @IgnoreInJson()
  private hasActiveItemsDataSource(): boolean {
    return (
      this.normalizeItemSourceMode(this.itemSourceMode) === 'dataSource' &&
      String(this.dataSource?.name ?? '').trim().length > 0
    );
  }

  @IgnoreInJson()
  private shouldConsumeItemsDataSourceEvent(
    event: IDataSourceChangedEvent | null | undefined,
  ): boolean {
    if (!this.hasActiveItemsDataSource()) {
      return false;
    }
    const activeName = String(this.dataSource?.name ?? '').trim();
    const eventName = String(event?.dataSource?.name ?? '').trim();
    return Boolean(activeName && eventName && activeName === eventName);
  }

  @IgnoreInJson()
  private normalizeItemSourceMode(value: unknown): TabsItemSourceMode {
    return String(value ?? '')
      .trim()
      .toLowerCase() === 'datasource'
      ? 'dataSource'
      : 'manual';
  }

  @IgnoreInJson()
  private normalizeOptionalText(value: unknown): string | undefined {
    const normalized = String(value ?? '').trim();
    return normalized || undefined;
  }

  @IgnoreInJson()
  private resolveMappedValue(source: Record<string, unknown>, path: string): unknown {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return undefined;
    }
    return this.readPath(source, normalizedPath);
  }

  @IgnoreInJson()
  private readPath(source: unknown, path: string): unknown {
    const segments = String(path ?? '')
      .trim()
      .split('.')
      .filter((segment) => segment.length > 0);
    if (segments.length === 0) {
      return source;
    }
    let current: unknown = source;
    for (const segment of segments) {
      if (!current || typeof current !== 'object' || Array.isArray(current)) {
        return undefined;
      }
      current = (current as Record<string, unknown>)[segment];
    }
    return current;
  }

  @IgnoreInJson()
  private firstText(...values: unknown[]): string {
    for (const value of values) {
      const normalized = String(value ?? '').trim();
      if (normalized) {
        return normalized;
      }
    }
    return '';
  }
}
