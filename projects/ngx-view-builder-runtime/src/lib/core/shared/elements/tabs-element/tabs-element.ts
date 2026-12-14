import { NgClass, NgTemplateOutlet } from '@angular/common';
import { isTemplateContainerType } from '../../utils/template-container';
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  NgZone,
  OnDestroy,
  OnInit,
  signal,
  TemplateRef,
  ChangeDetectionStrategy,
} from '@angular/core';

import { DragAndDropService } from '../../services/drag-and-drop.service';

import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';

import { StateService } from '../../services/state.service';

import { ITabDefinition, TabsModel } from '../../models/elements/tabs.model';

import { ColumnModel } from '../../models/structure/column.model';

import { RowModel } from '../../models/structure/row.model';

import { DataService } from '../../services/data.service';

import { ElementActionService } from '../../services/element-action.service';
import { NgxViewBuilderApiService } from '../../services/ngx-view-builder-api.service';

import { EventService } from '../../services/event.service';

import { ExpressionService } from '../../services/expression.service';

import { MarkupSecurityService } from '../../services/markup-security.service';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { hasRenderableRows } from '../../utils/has-renderable-rows';
import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import { TemplateEngineService } from '../../services/template-engine.service';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../components/element-wrapper/element-identity-host';
import {
  getMobileBreakpoint,
  isMobileViewport as isMobileViewportWidth,
} from '../../utils/viewport-breakpoints';

import { createElementTestId } from '../../utils/element-test-id';
import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

@Component({
  selector: 'tabs-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [NvbTemplateHtmlPipe, NgClass, NgTemplateOutlet, UiTranslatePipe, DynamicTextPipe, NvbStyleOutlet],

  templateUrl: './tabs-element.html',

  styleUrl: './tabs-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class TabsElement implements OnInit, OnDestroy {
  readonly tabTemplateScopeId = `nvb-tabs-template-${Math.random().toString(36).slice(2, 11)}`;

  readonly tabTemplateScopeSelector = `[data-nvb-template-scope="${this.tabTemplateScopeId}"]`;

  model = input.required<TabsModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-tabs', 'tabs');

  column = input<ColumnModel>();

  rowsTemplate = input<TemplateRef<unknown> | null>(null);

  templateContext = input<Record<string, unknown> | null>(null);

  isMobileView = input<boolean>(false);

  isEditor = signal<boolean>(StateService.isEditor());

  readonly loadingPlaceholderItems = [0, 1, 2];

  dropOverlay = signal<boolean>(false);

  activeTabValue = signal<string>('');

  hostWidth = signal<number>(0);

  private hostResizeObserver: ResizeObserver | null = null;

  private hostRef = inject(ElementRef<HTMLElement>);

  private ngZone = inject(NgZone);

  private dragAutoScrollService = inject(DragAutoScrollService);

  private dataVersion = signal<number>(0);

  hoveredElementName: string | null = null;

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private expressionService = inject(ExpressionService);

  private markupSecurityService = inject(MarkupSecurityService);

  private dragAndDropService = inject(DragAndDropService);

  private elementActionService = inject(ElementActionService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  private templateEngineService = inject(TemplateEngineService);

  private readonly dragStartHandler = (): void => {
    this.dropOverlay.set(true);
  };

  private readonly dragEndHandler = (): void => {
    this.dropOverlay.set(false);
  };

  private readonly dropHandler = (): void => {
    this.dropOverlay.set(false);
    this.dataVersion.update((value) => value + 1);
  };

  private readonly dataChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);

    this.ensureValidActiveTab();
  };

  private readonly propertyChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);

    this.ensureValidActiveTab();
  };

  private readonly dataSourceLoadedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);

    this.initializeTabRowsStorage();

    this.ensureValidActiveTab();
  };

  visibleTabs = computed<ITabDefinition[]>(() => {
    this.dataVersion();

    return this.computeVisibleTabs();
  });

  dataSourceLoading = computed<boolean>(() => {
    this.dataVersion();

    return (
      Boolean(this.model()?.dataSource) &&
      !Boolean((this.model() as unknown as Record<string, unknown>)['dataSourceLoaded']) &&
      !this.isEditor()
    );
  });

  readonly tabTemplateSource = computed<string | null>(() => {
    this.dataVersion();

    const source = this.templateEngineService.resolveTemplateContentByName(
      String(this.model()?.tabTemplateName ?? '').trim(),

      String(this.model()?.tabTemplate ?? '').trim(),
    );

    return this.normalizeTemplate(source);
  });

  readonly hasTabTemplate = computed<boolean>(() => this.tabTemplateSource() !== null);

  readonly tabTemplateCss = computed<string>(() => {
    const template = this.tabTemplateSource();

    if (!template) {
      return '';
    }

    return this.templateEngineService.resolveTemplateCss(template, this.tabTemplateScopeSelector);
  });

  readonly tabTemplateStyleKey = computed<string>(() => {
    const elementName = String(this.model()?.name ?? '').trim();

    return `tabs:${elementName || this.tabTemplateScopeId}:tab-template-css`;
  });

  ngOnInit(): void {
    this.isEditor.set(StateService.isEditor());

    this.dropOverlay.set(this.dragAutoScrollService.isDragging());

    this.initializeTabRowsStorage();

    this.initializeActiveTab();

    this.eventService.onDragStart.add(this.dragStartHandler);

    this.eventService.onDragEnd.add(this.dragEndHandler);

    this.eventService.onDrop.add(this.dropHandler);

    this.dataService.onValueChanged.add(this.dataChangedHandler);

    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);

    this.model().afterDataSourceLoad?.add(this.dataSourceLoadedHandler);

    this.startHostResizeObserver();
  }

  ngOnDestroy(): void {
    this.eventService.onDragStart.remove(this.dragStartHandler);

    this.eventService.onDragEnd.remove(this.dragEndHandler);

    this.eventService.onDrop.remove(this.dropHandler);

    this.dataService.onValueChanged.remove(this.dataChangedHandler);

    this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);

    this.model().afterDataSourceLoad?.remove(this.dataSourceLoadedHandler);

    this.hostResizeObserver?.disconnect();

    this.hostResizeObserver = null;
  }

  hasContentRows(): boolean {
    this.dataVersion();

    return hasRenderableRows(this.column()?.rows);
  }

  buildRowsTemplateContext(): Record<string, unknown> {
    const baseContext = this.templateContext();

    return {
      ...(baseContext ?? {}),

      rows: Array.isArray(this.column()?.rows) ? this.column()!.rows : [],

      parentElement: baseContext?.['parentElement'] ?? this.model(),
    };
  }

  resolveTabsPosition(): 'top' | 'left' | 'right' {
    const normalized = String(this.model()?.tabsPosition ?? 'top')
      .trim()

      .toLowerCase();

    if (normalized === 'left' || normalized === 'right') {
      return normalized;
    }

    return 'top';
  }

  isSideTabsLayout(): boolean {
    if (this.isMobileTabsLayout()) {
      return false;
    }

    const position = this.resolveTabsPosition();

    return position === 'left' || position === 'right';
  }

  isRightSideTabsLayout(): boolean {
    if (this.isMobileTabsLayout()) {
      return false;
    }

    return this.resolveTabsPosition() === 'right';
  }

  isMobileTabsLayout(): boolean {
    return this.isMobileView() || this.isRealMobileViewport() || this.isNarrowHostContainer();
  }

  isHeaderVariant(): boolean {
    return (
      String(this.model()?.tabsVariant ?? 'buttons')
        .trim()
        .toLowerCase() === 'header'
    );
  }

  isUnderlineVariant(): boolean {
    return (
      String(this.model()?.tabsVariant ?? 'buttons')
        .trim()
        .toLowerCase() === 'underline'
    );
  }

  isButtonsVariant(): boolean {
    return !this.isHeaderVariant() && !this.isUnderlineVariant();
  }

  resolveTabIdentity(tab: ITabDefinition, index: number): string {
    const value = this.resolveTabValue(tab, index);

    return value || `tab-${index + 1}`;
  }

  resolveTabDomId(tab: ITabDefinition, index: number): string {
    return this.buildDomId('nvb-tabs-tab', this.resolveTabIdentity(tab, index), index);
  }

  tabsPanelDomId(): string {
    const elementName = String(this.model()?.name ?? 'tabs').trim() || 'tabs';

    return this.buildDomId('nvb-tabs-panel', elementName, 0);
  }

  activeTabDomId(): string | null {
    const tabs = this.visibleTabs();

    const activeIndex = tabs.findIndex((tab, index) => this.isActiveTab(tab, index));

    if (activeIndex < 0) {
      return null;
    }

    return this.resolveTabDomId(tabs[activeIndex], activeIndex);
  }

  resolveTabLabel(tab: ITabDefinition, index: number): string {
    const label = String(tab?.label ?? '').trim();

    if (label) {
      return label;
    }

    return `Tab ${index + 1}`;
  }

  resolveTabValue(tab: ITabDefinition, index: number): string {
    const rawValue = String(tab?.value ?? '').trim();

    if (rawValue) {
      return rawValue;
    }

    const rawId = String(tab?.id ?? '').trim();

    if (rawId) {
      return rawId;
    }

    return `tab${index + 1}`;
  }

  isActiveTab(tab: ITabDefinition, index: number): boolean {
    return this.activeTabValue() === this.resolveTabValue(tab, index);
  }

  renderTabTemplate(tab: ITabDefinition, index: number): string {
    const template = this.tabTemplateSource();

    if (!template) {
      return '';
    }

    return this.templateEngineService.renderTemplate(
      template,

      this.buildTabTemplateContext(tab, index),
    );
  }

  isTabDisabled(tab: ITabDefinition): boolean {
    return this.evaluateCondition(tab?.disabledIf, false);
  }

  onTabClick(tab: ITabDefinition, index: number, event: Event): void {
    event.preventDefault();

    event.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    if (this.isTabDisabled(tab)) {
      return;
    }

    const nextValue = this.resolveTabValue(tab, index);

    const previousValue = this.activeTabValue();
    const actionValue = this.resolveTabActionValue(tab, index);
    const runtimeContext: Record<string, unknown> = {
      previousValue,
      value: actionValue,
      activeValue: nextValue,

      index,

      tab,

      item: tab,

      row: tab,
    };

    const elementName = String(this.model().name ?? '').trim();

    if (elementName) {
      runtimeContext[elementName] = this.buildRuntimeStatePayload(
        nextValue,
        actionValue,
        tab,
        index,
      );
    }

    if (!this.isEditor()) {
      void this.elementActionService.runActions(
        this.model(),
        this.model().events ?? [],
        'click',
        runtimeContext,
      );
    }

    if (!nextValue || previousValue === nextValue) {
      return;
    }

    this.persistRowsForTab(previousValue);

    this.activeTabValue.set(nextValue);

    this.activateRowsForTab(nextValue);

    this.ngxViewBuilderApiService.notifyElementTabChanged({
      elementName: String(this.model().name ?? ''),

      elementDataPath: String(this.model().dataPath ?? ''),

      elementType: String(this.model().type ?? ''),

      element: this.model(),

      previousTabValue: previousValue || null,

      tabValue: nextValue,

      tabIndex: index,
    });

    if (!this.isEditor()) {
      this.syncActiveTabToData(nextValue, actionValue, tab, index);
      void this.elementActionService.runActions(
        this.model(),
        this.model().events ?? [],
        'change',
        runtimeContext,
      );
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();

    this.hoveredElementName = this.model().name;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();

    this.hoveredElementName = null;
  }

  onDrop(event: DragEvent): void {
    if (!this.isEditor() && this.isInteractionLocked()) {
      return;
    }

    event.preventDefault();

    this.ensureActiveTabRowsReference();

    if (!Array.isArray(this.column()?.rows)) {
      this.column().rows = [];
    }

    if (this.column().rows.length === 0) {
      this.column().rows.push(
        new RowModel({
          columns: [],
        }),
      );
    }

    const targetRow = this.column().rows[0];

    const dragParent =
      isTemplateContainerType(this.model()?.parentElement?.type)
        ? this.model().parentElement
        : this.model();

    this.dragAndDropService.onColumnDrop(event, dragParent, -1, targetRow.columns, 'right');

    this.hoveredElementName = null;
  }

  private initializeActiveTab(): void {
    const externalValue = this.resolveExternalActiveTabValue();

    if (externalValue) {
      this.activeTabValue.set(externalValue);
    }

    const dataValue = this.dataService.getValue(this.resolveActiveTabPath());

    if (typeof dataValue === 'string' && dataValue.trim()) {
      this.activeTabValue.set(dataValue.trim());
    }

    this.ensureValidActiveTab();
  }

  private buildTabTemplateContext(
    tab: ITabDefinition,

    index: number,
  ): Record<string, unknown> {
    const tabValue = this.resolveTabValue(tab, index);

    const context: Record<string, unknown> = {
      ...(this.dataService.getData() ?? {}),

      tab,

      item: tab,

      row: tab,

      value: tab,

      tabValue,

      itemValue: tabValue,

      label: this.resolveTabLabel(tab, index),

      content: String(tab?.content ?? '').trim(),

      index,

      active: this.isActiveTab(tab, index),

      selected: this.isActiveTab(tab, index),

      disabled: this.isTabDisabled(tab),

      element: this.model(),
    };

    const elementName = String(this.model()?.name ?? '').trim();

    if (elementName) {
      context[elementName] = tabValue;
    }

    return this.templateEngineService.applyTemplateFieldMap(
      context,

      this.resolveTabTemplateFieldMap(),
    );
  }

  private resolveTabTemplateFieldMap(): Record<string, unknown> | null {
    const target = this.model() as unknown as Record<string, unknown>;

    const tabFieldMap = target['tabTemplateFieldMap'];

    if (tabFieldMap && typeof tabFieldMap === 'object' && !Array.isArray(tabFieldMap)) {
      return tabFieldMap as Record<string, unknown>;
    }

    const fieldMap = target['templateFieldMap'];

    return fieldMap && typeof fieldMap === 'object' && !Array.isArray(fieldMap)
      ? (fieldMap as Record<string, unknown>)
      : null;
  }

  private normalizeTemplate(source: unknown): string | null {
    if (typeof source !== 'string') {
      return null;
    }

    const normalized = source.trim();

    if (!normalized) {
      return null;
    }

    const lowered = normalized.toLowerCase();

    return lowered === 'null' || lowered === 'undefined' ? null : normalized;
  }

  private ensureValidActiveTab(): void {
    const tabs = this.computeVisibleTabs();

    if (!tabs.length) {
      this.persistRowsForTab(this.activeTabValue());

      this.activeTabValue.set('');

      if (!this.isEditor()) {
        this.syncActiveTabToData('');
      }

      return;
    }

    const allowedValues = tabs.map((tab, index) => this.resolveTabValue(tab, index));

    const current = this.activeTabValue();

    if (current && allowedValues.includes(current)) {
      this.activateRowsForTab(current);

      return;
    }

    const firstEnabledIndex = tabs.findIndex((tab) => !this.isTabDisabled(tab));

    const targetIndex = firstEnabledIndex >= 0 ? firstEnabledIndex : 0;

    const targetValue = this.resolveTabValue(tabs[targetIndex], targetIndex);

    this.persistRowsForTab(current);

    this.activeTabValue.set(targetValue);

    this.activateRowsForTab(targetValue);

    if (!this.isEditor()) {
      this.syncActiveTabToData(targetValue);
    }
  }

  private initializeTabRowsStorage(): void {
    const column = this.column();

    if (!column) {
      return;
    }

    const allTabs = this.getAllTabs();

    const tabRows = this.ensureTabRowsStorage();

    const currentRows = Array.isArray(column.rows) ? column.rows : [];

    const hasAnySavedRows = Object.values(tabRows).some((rows) => hasRenderableRows(rows));

    if (!hasAnySavedRows && allTabs.length > 0 && hasRenderableRows(currentRows)) {
      const firstTabValue = this.resolveTabValue(allTabs[0], 0);

      tabRows[firstTabValue] = currentRows;
    }

    allTabs.forEach((tab, index) => {
      const tabValue = this.resolveTabValue(tab, index);

      if (!Array.isArray(tabRows[tabValue])) {
        tabRows[tabValue] = [];
      }
    });
  }

  private ensureActiveTabRowsReference(): void {
    const currentTabValue = String(this.activeTabValue() ?? '').trim();

    if (!currentTabValue) {
      return;
    }

    this.activateRowsForTab(currentTabValue);
  }

  private ensureTabRowsStorage(): Record<string, RowModel[]> {
    const column = this.column();

    if (!column) {
      return {};
    }

    if (!column.tabRows || typeof column.tabRows !== 'object') {
      column.tabRows = {};
    }

    return column.tabRows;
  }

  private persistRowsForTab(tabValue: string): void {
    const column = this.column();

    const normalizedTabValue = String(tabValue ?? '').trim();

    if (!column || !normalizedTabValue) {
      return;
    }

    const tabRows = this.ensureTabRowsStorage();

    tabRows[normalizedTabValue] = Array.isArray(column.rows) ? column.rows : [];
  }

  private activateRowsForTab(tabValue: string): void {
    const column = this.column();

    const normalizedTabValue = String(tabValue ?? '').trim();

    if (!column || !normalizedTabValue) {
      return;
    }

    const tabRows = this.ensureTabRowsStorage();

    if (!Array.isArray(tabRows[normalizedTabValue])) {
      tabRows[normalizedTabValue] = [];
    }

    column.rows = tabRows[normalizedTabValue];
  }

  private getAllTabs(): ITabDefinition[] {
    return Array.isArray(this.model()?.tabs) ? this.model().tabs : [];
  }

  private computeVisibleTabs(): ITabDefinition[] {
    const tabs = Array.isArray(this.model()?.tabs) ? this.model().tabs : [];

    return tabs.filter((tab) => this.evaluateCondition(tab?.visibleIf, true));
  }

  activeTabContent(): string | null {
    const currentValue = String(this.activeTabValue() ?? '').trim();

    if (!currentValue) {
      return null;
    }

    const tabs = this.visibleTabs();

    const activeTab =
      tabs.find((tab, index) => this.resolveTabValue(tab, index) === currentValue) ?? null;

    const content = String(activeTab?.content ?? '').trim();

    return content || null;
  }

  sanitizeTabContent(value: string | null | undefined): string {
    return this.markupSecurityService.sanitizeHtml(String(value ?? ''));
  }

  private evaluateCondition(expression: string | undefined, fallback: boolean): boolean {
    const normalized = this.normalizeConditionExpression(expression);

    if (!normalized) {
      return fallback;
    }

    try {
      const contextualExpression = this.expressionService.applyContextToExpression(
        normalized,

        this.model(),
      );

      const result = this.expressionService.runPropertyConditionSync(
        this.dataService.getData() ?? {},

        contextualExpression,
      );

      return Boolean(result);
    } catch {
      return fallback;
    }
  }

  private normalizeConditionExpression(expression: string | undefined): string {
    return String(expression ?? '')
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())

      .trim();
  }

  private resolveActiveTabPath(): string {
    const elementName = String(this.model()?.name ?? 'tabs').trim() || 'tabs';

    return `__tabs.${elementName}.active`;
  }

  private buildDomId(prefix: string, value: string, index: number): string {
    const slug = String(value ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return `${prefix}-${slug || index + 1}`;
  }

  private syncActiveTabToData(
    value: string,
    selectedValue?: unknown,
    tab?: ITabDefinition | null,
    index?: number,
  ): void {
    const resolvedState = this.resolveRuntimeState(value, selectedValue, tab, index);

    void this.dataService.setValue(this.resolveActiveTabPath(), value);
    void this.dataService.setValue(
      `__tabs.${resolvedState.elementName}.selectedTab`,
      resolvedState.selectedValue,
    );
    void this.dataService.setValue(`__tabs.${resolvedState.elementName}.activeTab`, value);
    void this.dataService.setValue(
      `__tabs.${resolvedState.elementName}.selectedTabItem`,
      resolvedState.tab,
    );
    void this.dataService.setValue(
      `__tabs.${resolvedState.elementName}.selectedTabIndex`,
      resolvedState.index,
    );
    const externalPath = String(this.model()?.activeTabDataPath ?? '').trim();
    if (externalPath) {
      void this.dataService.setValue(externalPath, value);
    }
  }

  private resolveExternalActiveTabValue(): string {
    const externalPath = String(this.model()?.activeTabDataPath ?? '').trim();
    if (!externalPath) {
      return '';
    }
    return String(this.dataService.getValue(externalPath) ?? '').trim();
  }

  private resolveTabActionValue(tab: ITabDefinition, index: number): unknown {
    const configuredValueKey = String(this.model()?.dataSource?.optionValue ?? '').trim();
    if (!configuredValueKey) {
      return tab;
    }
    const rawMappedValue = this.readPath(
      tab as unknown as Record<string, unknown>,
      configuredValueKey,
    );
    return rawMappedValue ?? this.resolveTabValue(tab, index);
  }

  private buildRuntimeStatePayload(
    activeValue: string,
    selectedValue: unknown,
    tab: ITabDefinition,
    index: number,
  ): Record<string, unknown> {
    return {
      selectedTab: selectedValue,
      activeTab: activeValue,
      selectedTabItem: tab,
      selectedTabIndex: index,
      value: selectedValue,
      item: tab,
      index,
    };
  }

  private resolveRuntimeState(
    activeValue: string,
    selectedValue?: unknown,
    tab?: ITabDefinition | null,
    index?: number,
  ): {
    elementName: string;
    selectedValue: unknown;
    tab: ITabDefinition | null;
    index: number;
  } {
    const elementName = String(this.model()?.name ?? 'tabs').trim() || 'tabs';

    if (tab && typeof index === 'number' && index >= 0) {
      return {
        elementName,
        selectedValue: selectedValue ?? this.resolveTabActionValue(tab, index),
        tab,
        index,
      };
    }

    const tabs = this.computeVisibleTabs();
    const resolvedIndex = tabs.findIndex(
      (candidate, candidateIndex) =>
        this.resolveTabValue(candidate, candidateIndex) === activeValue,
    );
    if (resolvedIndex >= 0) {
      const resolvedTab = tabs[resolvedIndex];
      return {
        elementName,
        selectedValue: selectedValue ?? this.resolveTabActionValue(resolvedTab, resolvedIndex),
        tab: resolvedTab,
        index: resolvedIndex,
      };
    }

    return {
      elementName,
      selectedValue: selectedValue ?? (activeValue || null),
      tab: null,
      index: typeof index === 'number' ? index : -1,
    };
  }

  private readPath(source: Record<string, unknown> | null | undefined, path: string): unknown {
    const segments = String(path ?? '')
      .trim()
      .split('.')
      .filter((segment) => segment.length > 0);
    if (!segments.length || !source) {
      return undefined;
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

  private isInteractionLocked(): boolean {
    const model = this.model();

    if (!model) {
      return false;
    }

    if (Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }

    return Boolean(model.disabled) || Boolean(model.readOnly);
  }

  private isRealMobileViewport(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }

    return isMobileViewportWidth();
  }

  private isNarrowHostContainer(): boolean {
    const width = Number(this.hostWidth());

    return Number.isFinite(width) && width > 0 && width <= getMobileBreakpoint();
  }

  private startHostResizeObserver(): void {
    const hostElement = this.hostRef?.nativeElement;

    if (!hostElement || typeof ResizeObserver !== 'function') {
      return;
    }

    const initialWidth = Number(hostElement.getBoundingClientRect().width);

    this.hostWidth.set(Number.isFinite(initialWidth) && initialWidth > 0 ? initialWidth : 0);

    this.hostResizeObserver = new ResizeObserver((entries) => {
      const entry = entries?.[0];

      if (!entry) {
        return;
      }

      const width = Number(entry.contentRect?.width ?? hostElement.getBoundingClientRect().width);

      this.ngZone.run(() => {
        this.hostWidth.set(Number.isFinite(width) && width > 0 ? width : 0);
      });
    });

    this.hostResizeObserver.observe(hostElement);
  }
}
