import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  TemplateRef,
  ViewChild,
  computed,
  inject,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { isTemplateContainerType } from '../../utils/template-container';

import { NgClass, NgStyle, NgTemplateOutlet } from '@angular/common';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { SplitterModel, ISplitterPanel } from '../../models/elements/splitter.model';

import { ColumnModel } from '../../models/structure/column.model';

import { RowModel } from '../../models/structure/row.model';

import { EventService } from '../../services/event.service';

import { DataService } from '../../services/data.service';

import { ExpressionService } from '../../services/expression.service';

import { DragAndDropService } from '../../services/drag-and-drop.service';

import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';

import { StateService } from '../../services/state.service';

import { ElementActionService } from '../../services/element-action.service';
import { hasRenderableRows } from '../../utils/has-renderable-rows';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../components/element-wrapper/element-identity-host';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'splitter-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [NgClass, NgStyle, NgTemplateOutlet, UiTranslatePipe, DynamicTextPipe],

  templateUrl: './splitter-element.html',

  styleUrl: './splitter-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class SplitterElement implements OnInit, OnDestroy {
  model = input.required<SplitterModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-splitter', 'splitter');

  column = input<ColumnModel>();

  isMobileView = input<boolean>(false);

  rowsTemplate = input<TemplateRef<unknown> | null>(null);

  templateContext = input<Record<string, unknown> | null>(null);

  private dragAutoScrollService = inject(DragAutoScrollService);

  @ViewChild('container')
  containerRef?: ElementRef<HTMLElement>;

  isEditor = signal<boolean>(false);

  dropOverlay = signal<boolean>(false);

  hoveredPanelKey = signal<string | null>(null);

  panelSizeMap = signal<Record<string, number>>({});

  private dataVersion = signal<number>(0);

  private resizingHandleIndex: number | null = null;

  private resizeStartPosition = 0;

  private resizeStartSizes: number[] = [];

  private resizePanelKeys: string[] = [];

  private readonly onDragStartHandler = (): void => {
    this.dropOverlay.set(true);
  };

  private readonly onDragEndHandler = (): void => {
    this.dropOverlay.set(false);

    this.hoveredPanelKey.set(null);
  };

  private readonly onDropHandler = (): void => {
    this.dropOverlay.set(false);

    this.hoveredPanelKey.set(null);
    this.dataVersion.update((value) => value + 1);
  };

  private readonly onDataChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);

    this.initializePanelRowsStorage();

    this.reconcilePanelSizes();
  };

  private readonly onWindowMouseMoveBound = (event: MouseEvent): void => {
    this.onWindowMouseMove(event);
  };

  private readonly onWindowMouseUpBound = (): void => {
    this.stopResize();
  };

  private eventService = inject(EventService);

  private dataService = inject(DataService);

  private expressionService = inject(ExpressionService);

  private dragAndDropService = inject(DragAndDropService);

  private elementActionService = inject(ElementActionService);

  visiblePanels = computed<ISplitterPanel[]>(() => {
    this.dataVersion();

    const panels = Array.isArray(this.model()?.panels) ? this.model().panels : [];

    return panels.filter((panel) => this.evaluateCondition(panel?.visibleIf, true));
  });

  ngOnInit(): void {
    this.isEditor.set(StateService.isEditor());

    this.dropOverlay.set(this.dragAutoScrollService.isDragging());

    this.initializePanelRowsStorage();

    this.loadPersistedPanelSizes();

    this.reconcilePanelSizes();

    this.eventService.onDragStart.add(this.onDragStartHandler);

    this.eventService.onDragEnd.add(this.onDragEndHandler);

    this.eventService.onDrop.add(this.onDropHandler);

    this.dataService.onValueChanged.add(this.onDataChangedHandler);

    this.eventService.afterPropertyChanged.add(this.onDataChangedHandler);
  }

  ngOnDestroy(): void {
    this.eventService.onDragStart.remove(this.onDragStartHandler);

    this.eventService.onDragEnd.remove(this.onDragEndHandler);

    this.eventService.onDrop.remove(this.onDropHandler);

    this.dataService.onValueChanged.remove(this.onDataChangedHandler);

    this.eventService.afterPropertyChanged.remove(this.onDataChangedHandler);

    this.stopResize();
  }

  resolvePanelIdentity(panel: ISplitterPanel, index: number): string {
    const value = String(panel?.value ?? '').trim();

    if (value) {
      return value;
    }

    return `panel${index + 1}`;
  }

  resolvePanelLabel(panel: ISplitterPanel, index: number): string {
    const label = String(panel?.label ?? '').trim();

    if (label) {
      return label;
    }

    return `Panel ${index + 1}`;
  }

  orientationClass(): Record<string, boolean> {
    return {
      'nvb-splitter--vertical': this.model().orientation === 'vertical',

      'nvb-splitter--horizontal': this.model().orientation !== 'vertical',
    };
  }

  handleStyle(): Record<string, string> {
    const size = `${this.model().gutterSize}px`;

    if (this.model().orientation === 'vertical') {
      return {
        height: size,
      };
    }

    return {
      width: size,
    };
  }

  panelStyle(panel: ISplitterPanel, index: number): Record<string, string | null> {
    const panelKey = this.resolvePanelIdentity(panel, index);

    const panelSize = this.panelSizeMap()[panelKey];

    const normalizedPanelSize = Number.isFinite(panelSize) ? panelSize : 0;

    const minPanelSize = `${this.normalizeMinPanelSize(this.model().minPanelSize)}%`;

    if (this.model().orientation === 'vertical') {
      return {
        'flex-basis': `${normalizedPanelSize}%`,

        'max-height': `${normalizedPanelSize}%`,

        'min-height': minPanelSize,
      };
    }

    return {
      'flex-basis': `${normalizedPanelSize}%`,

      'max-width': `${normalizedPanelSize}%`,

      'min-width': minPanelSize,
    };
  }

  getPanelRows(panel: ISplitterPanel, index: number): RowModel[] {
    const panelKey = this.resolvePanelIdentity(panel, index);

    const storage = this.ensurePanelRowsStorage();

    if (!Array.isArray(storage[panelKey])) {
      storage[panelKey] = [];
    }

    return storage[panelKey];
  }

  buildRowsTemplateContext(panel: ISplitterPanel, index: number): Record<string, unknown> {
    const baseContext: Record<string, unknown> = {
      rows: this.getPanelRows(panel, index),

      parentElement: this.model(),
    };

    const extraContext = this.templateContext();

    if (!extraContext || typeof extraContext !== 'object') {
      return baseContext;
    }

    return {
      ...baseContext,

      ...extraContext,
    };
  }

  hasPanelRows(panel: ISplitterPanel, index: number): boolean {
    this.dataVersion();

    const panelRows = this.getPanelRows(panel, index);

    return hasRenderableRows(panelRows);
  }

  onPanelDragOver(panel: ISplitterPanel, index: number, event: DragEvent): void {
    event.preventDefault();

    this.hoveredPanelKey.set(this.resolvePanelIdentity(panel, index));
  }

  onPanelDragLeave(panel: ISplitterPanel, index: number, event: DragEvent): void {
    event.preventDefault();

    const panelKey = this.resolvePanelIdentity(panel, index);

    if (this.hoveredPanelKey() === panelKey) {
      this.hoveredPanelKey.set(null);
    }
  }

  onPanelDrop(panel: ISplitterPanel, index: number, event: DragEvent): void {
    if (!this.isEditor() && this.isInteractionLocked()) {
      return;
    }

    event.preventDefault();

    const panelRows = this.getPanelRows(panel, index);

    if (panelRows.length === 0) {
      panelRows.push(
        new RowModel({
          columns: [],
        }),
      );
    }

    const targetRow = panelRows[0];

    const dragParent =
      isTemplateContainerType(this.model()?.parentElement?.type)
        ? this.model().parentElement
        : this.model();

    this.dragAndDropService.onColumnDrop(event, dragParent, -1, targetRow.columns, 'right');

    const currentColumn = this.column();

    if (currentColumn) {
      currentColumn.rows = panelRows;
    }

    this.hoveredPanelKey.set(null);
    this.dataVersion.update((value) => value + 1);
  }

  startResize(handleIndex: number, event: MouseEvent): void {
    if (this.isInteractionLocked() || this.model().allowResize === false) {
      return;
    }

    const visiblePanels = this.visiblePanels();

    if (visiblePanels.length < 2) {
      return;
    }

    const container = this.containerRef?.nativeElement;

    if (!container) {
      return;
    }

    const totalSize =
      this.model().orientation === 'vertical' ? container.clientHeight : container.clientWidth;

    if (!Number.isFinite(totalSize) || totalSize <= 0) {
      return;
    }

    event.preventDefault();

    this.reconcilePanelSizes();

    const panelKeys = visiblePanels.map((panel, index) => this.resolvePanelIdentity(panel, index));

    const currentSizes = this.normalizeSizeList(
      panelKeys.map((key) => this.panelSizeMap()[key] ?? 0),
    );

    this.panelSizeMap.set(this.mapPanelSizes(panelKeys, currentSizes));

    this.resizingHandleIndex = handleIndex;

    this.resizeStartPosition =
      this.model().orientation === 'vertical' ? event.clientY : event.clientX;

    this.resizeStartSizes = currentSizes;

    this.resizePanelKeys = panelKeys;

    window.addEventListener('mousemove', this.onWindowMouseMoveBound);

    window.addEventListener('mouseup', this.onWindowMouseUpBound);
  }

  stopResize(): void {
    if (this.resizingHandleIndex === null) {
      return;
    }

    this.resizingHandleIndex = null;

    this.resizeStartPosition = 0;

    this.resizeStartSizes = [];

    this.resizePanelKeys = [];

    window.removeEventListener('mousemove', this.onWindowMouseMoveBound);

    window.removeEventListener('mouseup', this.onWindowMouseUpBound);

    this.persistPanelSizesIfNeeded();

    this.runActions('change', this.panelSizeMap());
  }

  private onWindowMouseMove(event: MouseEvent): void {
    if (this.resizingHandleIndex === null) {
      return;
    }

    const container = this.containerRef?.nativeElement;

    if (!container) {
      return;
    }

    const totalSize =
      this.model().orientation === 'vertical' ? container.clientHeight : container.clientWidth;

    if (!Number.isFinite(totalSize) || totalSize <= 0) {
      return;
    }

    const currentPosition = this.model().orientation === 'vertical' ? event.clientY : event.clientX;

    const deltaPercent = ((currentPosition - this.resizeStartPosition) / totalSize) * 100;

    const leftIndex = this.resizingHandleIndex;

    const rightIndex = leftIndex + 1;

    if (
      leftIndex < 0 ||
      rightIndex < 0 ||
      leftIndex >= this.resizeStartSizes.length ||
      rightIndex >= this.resizeStartSizes.length
    ) {
      return;
    }

    const minPanelSize = this.normalizeMinPanelSize(this.model().minPanelSize);

    const nextSizes = [...this.resizeStartSizes];

    const currentCombinedSize = nextSizes[leftIndex] + nextSizes[rightIndex];

    let leftSize = nextSizes[leftIndex] + deltaPercent;

    let rightSize = nextSizes[rightIndex] - deltaPercent;

    if (leftSize < minPanelSize) {
      leftSize = minPanelSize;

      rightSize = currentCombinedSize - leftSize;
    }

    if (rightSize < minPanelSize) {
      rightSize = minPanelSize;

      leftSize = currentCombinedSize - rightSize;
    }

    if (leftSize < 0 || rightSize < 0) {
      return;
    }

    nextSizes[leftIndex] = leftSize;

    nextSizes[rightIndex] = rightSize;

    const normalizedSizes = this.normalizeSizeList(nextSizes);

    this.panelSizeMap.set(this.mapPanelSizes(this.resizePanelKeys, normalizedSizes));

    this.runActions('input', this.panelSizeMap());
  }

  private initializePanelRowsStorage(): void {
    const currentColumn = this.column();

    if (!currentColumn) {
      return;
    }

    const allPanels = Array.isArray(this.model()?.panels) ? this.model().panels : [];

    if (allPanels.length === 0) {
      return;
    }

    const storage = this.ensurePanelRowsStorage();

    const currentRows = Array.isArray(currentColumn.rows) ? currentColumn.rows : [];

    const hasAnySavedRows = Object.values(storage).some((rows) => hasRenderableRows(rows));

    if (!hasAnySavedRows && hasRenderableRows(currentRows)) {
      const firstPanelKey = this.resolvePanelIdentity(allPanels[0], 0);

      storage[firstPanelKey] = currentRows;
    }

    allPanels.forEach((panel, index) => {
      const panelKey = this.resolvePanelIdentity(panel, index);

      if (!Array.isArray(storage[panelKey])) {
        storage[panelKey] = [];
      }
    });

    const visiblePanels = this.visiblePanels();

    if (visiblePanels.length > 0) {
      const firstVisibleKey = this.resolvePanelIdentity(visiblePanels[0], 0);

      currentColumn.rows = storage[firstVisibleKey] ?? [];
    }
  }

  private ensurePanelRowsStorage(): Record<string, RowModel[]> {
    const currentColumn = this.column();

    if (!currentColumn) {
      return {};
    }

    if (!currentColumn.tabRows || typeof currentColumn.tabRows !== 'object') {
      currentColumn.tabRows = {};
    }

    return currentColumn.tabRows;
  }

  private loadPersistedPanelSizes(): void {
    if (!this.model().stateful || typeof localStorage === 'undefined') {
      return;
    }

    try {
      const raw = localStorage.getItem(this.model().resolveStateKey());

      if (!raw) {
        return;
      }

      const parsed = JSON.parse(raw) as Record<string, unknown>;

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return;
      }

      const nextMap: Record<string, number> = {};

      Object.keys(parsed).forEach((key) => {
        const value = Number(parsed[key]);

        if (!Number.isFinite(value) || value <= 0) {
          return;
        }

        nextMap[key] = value;
      });

      if (Object.keys(nextMap).length > 0) {
        this.panelSizeMap.set(nextMap);
      }
    } catch {}
  }

  private persistPanelSizesIfNeeded(): void {
    if (!this.model().stateful || typeof localStorage === 'undefined') {
      return;
    }

    try {
      localStorage.setItem(this.model().resolveStateKey(), JSON.stringify(this.panelSizeMap()));
    } catch {}
  }

  private reconcilePanelSizes(): void {
    const visiblePanels = this.visiblePanels();

    if (visiblePanels.length === 0) {
      this.panelSizeMap.set({});

      return;
    }

    const panelKeys = visiblePanels.map((panel, index) => this.resolvePanelIdentity(panel, index));

    const currentMap = this.panelSizeMap();

    const nextSizes = panelKeys.map((key) => {
      const size = Number(currentMap[key]);

      return Number.isFinite(size) && size > 0 ? size : 0;
    });

    const hasAnyDefinedSize = nextSizes.some((size) => size > 0);

    const normalizedSizes = hasAnyDefinedSize
      ? this.normalizeSizeList(nextSizes)
      : this.normalizeSizeList(Array(panelKeys.length).fill(1));

    this.panelSizeMap.set(this.mapPanelSizes(panelKeys, normalizedSizes));
  }

  private mapPanelSizes(keys: string[], sizes: number[]): Record<string, number> {
    const nextMap: Record<string, number> = {};

    keys.forEach((key, index) => {
      const size = Number(sizes[index]);

      nextMap[key] = Number.isFinite(size) ? size : 0;
    });

    return nextMap;
  }

  private normalizeSizeList(sizes: number[]): number[] {
    if (!Array.isArray(sizes) || sizes.length === 0) {
      return [];
    }

    const sanitized = sizes.map((value) => {
      const normalized = Number(value);

      return Number.isFinite(normalized) && normalized > 0 ? normalized : 0;
    });

    const sum = sanitized.reduce((accumulator, value) => accumulator + value, 0);

    if (!Number.isFinite(sum) || sum <= 0) {
      const equalSize = 100 / sanitized.length;

      return sanitized.map(() => equalSize);
    }

    return sanitized.map((value) => (value / sum) * 100);
  }

  private evaluateCondition(expression: string | undefined, fallback: boolean): boolean {
    const normalized = String(expression ?? '')
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())

      .trim();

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

  private runActions(trigger: 'input' | 'change', value: unknown): void {
    if (this.isEditor()) {
      return;
    }

    const elementName = String(this.model().name ?? '').trim();

    const runtimeContext: Record<string, unknown> = {
      value,

      item: null,

      row: null,
    };

    if (elementName) {
      runtimeContext[elementName] = value;
    }

    void this.elementActionService.runActions(
      this.model(),

      this.model().events ?? [],

      trigger,

      runtimeContext,
    );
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

  private normalizeMinPanelSize(value: unknown): number {
    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      return 10;
    }

    return Math.max(1, Math.min(45, Math.floor(parsed)));
  }
}
