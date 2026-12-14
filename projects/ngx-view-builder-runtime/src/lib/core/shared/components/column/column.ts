import {
  Component,
  ElementRef,
  HostBinding,
  HostListener,
  effect,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { NgClass } from '@angular/common';

import { ElementFocusService } from '../../services/element-focus.service';
import { ElementHoverService } from '../../services/element-hover.service';

import { EventService } from '../../services/event.service';

import { DragAndDropService } from '../../services/drag-and-drop.service';

import { StructureService } from '../../services/structure.service';

import { ElementsService } from '../../services/elements.service';

import { IconSvgService } from '../../services/icon-svg.service';
import { ElementBaseModel } from '../../models/structure/element-base.model';
import { ColumnModel } from '../../models/structure/column.model';
import { RowModel } from '../../models/structure/row.model';
import { BaseModel } from '../../models/abstract/base';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { UiTranslationService } from '../../services/ui-translation.service';
import { NvbIcon } from '../nvb-icon/nvb-icon';
import { DropIndicatorService } from '../../services/drop-indicator.service';
import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';
import { AiBuildRevealService } from '../../services/ai-build-reveal.service';
import { ElementPlacementService } from '../../services/element-placement.service';
import {
  describeDragEvent,
  describeMouseEvent,
  isDragDebugEnabled,
  logDragDebug,
  logDragDebugThrottled,
} from '../../utils/drag-debug';
import { buildFocusKey } from '../../utils/focus-key';
import {
  isRelativeResponsiveWidth,
  resolveResponsiveDisplayWidth,
  resolveResponsiveWidth,
} from '../../utils/responsive-width';
import {
  isMobileViewport as isMobileViewportWidth,
  isTabletViewport as isTabletViewportWidth,
} from '../../utils/viewport-breakpoints';

@Component({
  selector: 'column',
  imports: [NgClass, UiTranslatePipe, NvbIcon],
  templateUrl: './column.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './column.scss',
})
export class ElementContentBox implements OnInit, OnDestroy {
  private readonly elementHoverService = inject(ElementHoverService);

  private readonly uiTranslationService = inject(UiTranslationService);

  readonly dropIndicator = inject(DropIndicatorService);

  private readonly aiBuildReveal = inject(AiBuildRevealService);

  /** Where this element is in an AI build being played onto the canvas. */
  private aiRevealState(): 'pending' | 'revealing' | null {
    return this.aiBuildReveal.stateOf(this.model()?.name);
  }

  @HostBinding('class.nvb-ai-pending')
  get aiPending(): boolean {
    return this.aiRevealState() === 'pending';
  }

  @HostBinding('class.nvb-ai-revealing')
  get aiRevealing(): boolean {
    return this.aiRevealState() === 'revealing';
  }

  private readonly placement = inject(ElementPlacementService);

  /** Just dropped or moved here on the canvas: shown for a moment so it is easy to find. */
  @HostBinding('class.nvb-placed')
  get placed(): boolean {
    return this.placement.isPlaced(this.model()?.name);
  }

  /** The canvas follows the build: an element coming in below the fold is scrolled to. */
  private readonly followAiReveal = effect(() => {
    if (this.aiRevealState() !== 'revealing') {
      return;
    }
    const host = this.hostElementRef?.nativeElement;
    if (!host?.isConnected || typeof host.scrollIntoView !== 'function') {
      return;
    }
    // 'nearest' does nothing while the element is already in view of every scroller.
    host.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  /** Null until the host is in the document; then whether it sits on the builder canvas. */
  private inBuilderCanvas: boolean | null = null;

  readonly dragDebugEnabled = isDragDebugEnabled();
  private dragEffectTimeoutId: number | null = null;

  private static activeContextMenuOwner: ElementContentBox | null = null;

  private static activeDragOverlayOwner: ElementContentBox | null = null;

  private static pendingDragOverlayOwner: ElementContentBox | null = null;

  /** When a column last gave up the drop line; a neighbour taking over soon after skips the delay. */
  private static lastDragOverlayReleaseAt = 0;

  private readonly dragOverlayActivationDelayMs = 120;

  private dragOverlayActivationTimeoutId: number | null = null;

  private pendingDragOverlayPosition: 'left' | 'right' | null = null;

  private readonly contextMenuWidth = 188;

  private readonly contextMenuHeight = 310;

  notOverlayElements: string[] = [
    'dynamicTable',

    'table',

    'panel',

    'objectPanel',

    'dynamicPanel',

    'emptyBlock',

    'splitter',

    'tabs',

    'tabsPro',

    'accordion',

    'progressFlow',

    'dialog',
  ];

  removeBoxStylesOn: string[] = [
    'panel',

    'objectPanel',

    'dynamicPanel',

    'emptyBlock',

    'splitter',

    'tabs',

    'tabsPro',

    'accordion',

    'progressFlow',

    'dialog',
  ];

  private readonly edgeOnlySideDropOverlayOn: string[] = [
    'dynamicTable',

    'table',

    'panel',

    'objectPanel',

    'dynamicPanel',

    'emptyBlock',

    'splitter',

    'tabs',

    'tabsPro',

    'accordion',

    'progressFlow',

    'dialog',
  ];

  private readonly sideDropEdgeMaxWidthPx = 56;

  private readonly sideDropEdgeMinWidthPx = 28;

  private readonly sideDropEdgeWidthRatio = 0.035;

  model = input<ElementBaseModel>(null);

  index = input<number>(null);

  columns = input<ColumnModel[]>(null);

  setOverlay = signal<boolean>(false);

  removeBoxStyles = signal<boolean>(false);

  focusedElementName = signal<string>(null);

  hoveredElementKey = this.elementHoverService.hoveredElementKey;

  parentElement = input<ElementBaseModel>(null);

  builderLayerDepth = input<number>(1);

  dropOverlay: boolean = false;

  hoveredLeftElementName = signal<string>(null);

  hoveredRightElementName = signal<string>(null);

  effectElement: boolean = false;

  contextMenuVisible = signal<boolean>(false);

  contextMenuPosition = signal<{ x: number; y: number }>({
    x: 0,

    y: 0,
  });

  contextMenuModel = signal<ElementBaseModel | null>(null);

  groupedAncestorLocked = signal<boolean>(false);

  constructor(
    private hostElementRef: ElementRef<HTMLElement>,
    private elementFocusService: ElementFocusService,
    private eventService: EventService,
    private dragAndDropService: DragAndDropService,
    private dragAutoScrollService: DragAutoScrollService,
    private structureService: StructureService,
    private elementsService: ElementsService,
    private iconSvgService: IconSvgService,
  ) {}

  @HostBinding('style.flex')
  get hostFlex(): string | null {
    if (this.isFitContentBox()) {
      return '0 0 auto';
    }
    const width = this.getNormalizedWidth();
    if (this.isVerticalParentLayout()) {
      return '0 0 auto';
    }
    if (!width) {
      return '1 1 0';
    }
    return this.isRelativeWidth(width) ? `0 0 ${width}` : `0 1 ${width}`;
  }

  @HostBinding('style.width')
  get hostWidth(): string | null {
    if (this.isFitContentBox()) {
      return 'fit-content';
    }
    const width = this.getNormalizedWidth();
    if (width) {
      return resolveResponsiveDisplayWidth(width);
    }
    return this.isVerticalParentLayout() ? '100%' : null;
  }

  @HostBinding('style.max-width')
  get hostMaxWidth(): string | null {
    if (this.isFitContentBox()) {
      return '100%';
    }
    const width = this.getNormalizedWidth();
    return width ?? (this.isVerticalParentLayout() ? '100%' : null);
  }

  @HostBinding('style.min-width')
  get hostMinWidth(): string | null {
    return '0';
  }

  @HostBinding('style.--nvb-builder-z-column-overlay')
  get hostBuilderColumnOverlayZIndex(): string {
    return this.getBuilderLayerValue(18);
  }

  @HostBinding('style.--nvb-builder-z-row-gutter')
  get hostBuilderRowGutterZIndex(): string {
    return this.getBuilderLayerValue(60);
  }

  @HostBinding('style.--nvb-builder-z-inner-drop-overlay')
  get hostBuilderInnerDropOverlayZIndex(): string {
    return this.getBuilderLayerValue(50);
  }

  @HostBinding('style.--nvb-builder-z-interaction-surface')
  get hostBuilderInteractionSurfaceZIndex(): string {
    return this.getBuilderLayerValue(2000);
  }

  @HostBinding('style.--nvb-builder-z-context-menu')
  get hostBuilderContextMenuZIndex(): string {
    return this.getBuilderLayerValue(250);
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    // Trigger Angular change detection so responsive width bindings re-evaluate on viewport change.
  }
  private readonly onDragStartHandler = (event: { payload?: unknown }): void => {
    this.releaseDragOverlayOwner();
    const draggedElementName = String((event?.payload as BaseModel)?.name ?? '').trim();
    const currentElementName = String(this.model()?.name ?? '').trim();
    this.dropOverlay =
      !draggedElementName || !currentElementName || draggedElementName !== currentElementName;
    if (!this.dropOverlay) {
      this.hoveredLeftElementName.set(null);
      this.hoveredRightElementName.set(null);
      logDragDebug('column', 'dragstart-source-overlay-suppressed', {
        elementName: currentElementName,
      });
    }
  };
  private readonly onDragEndHandler = (): void => {
    this.dropOverlay = false;
    this.releaseDragOverlayOwner();
    this.clearPendingDragOverlayActivation();
    this.clearDragEffectVisual();
  };
  private readonly onElementFocusHandler = (event: { payload?: unknown }): void => {
    this.focusedElementName.set(this.resolveFocusKey(event.payload));
  };
  private readonly onElementContextMenuRequestedHandler = (event: { payload?: unknown }): void => {
    const payload = event?.payload as
      | {
          ownerName?: string;
          model?: ElementBaseModel;
          clientX?: number;
          clientY?: number;
        }
      | null
      | undefined;
    if (!payload || typeof payload !== 'object') {
      return;
    }
    const ownerName = String(payload.ownerName ?? '').trim();
    const currentName = String(this.model()?.name ?? '').trim();
    if (!ownerName || !currentName || ownerName !== currentName) {
      return;
    }
    const targetModel = payload.model;
    if (!targetModel) {
      return;
    }
    if (this.isGroupedLockedForModel(targetModel)) {
      return;
    }
    this.onFocus(targetModel);
    this.contextMenuModel.set(targetModel);
    this.openContextMenu(Number(payload.clientX ?? 0), Number(payload.clientY ?? 0));
  };
  private readonly onDropHandler = (): void => {
    this.dropOverlay = false;
    this.releaseDragOverlayOwner();
    this.clearPendingDragOverlayActivation();
    this.clearDragEffectVisual();
    this.updateGroupedAncestorLockState();
  };
  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  private readonly onAfterPropertyChangedHandler = (): void => {
    this.updateGroupedAncestorLockState();
    // Width, flex and the hidden marker are host bindings and template reads of a model
    // that is mutated in place, so a property write has to ask for a check explicitly.
    this.changeDetectorRef.markForCheck();
  };

  ngOnInit(): void {
    this.dropOverlay = this.dragAutoScrollService.isDragging();
    this.eventService.onDragStart.add(this.onDragStartHandler);
    this.eventService.onDragEnd.add(this.onDragEndHandler);
    this.eventService.onElementFocus.add(this.onElementFocusHandler);
    this.eventService.onElementContextMenuRequested.add(this.onElementContextMenuRequestedHandler);
    this.eventService.onDrop.add(this.onDropHandler);
    this.eventService.afterPropertyChanged.add(this.onAfterPropertyChangedHandler);
    if (!this.notOverlayElements.includes(this.model().type) && !this.allowsBuilderInteractions()) {
      this.setOverlay.set(true);
    }
    if (this.removeBoxStylesOn.includes(this.model().type)) {
      this.removeBoxStyles.set(true);
    }

    this.updateGroupedAncestorLockState();
  }

  ngOnDestroy(): void {
    this.eventService.onDragStart.remove(this.onDragStartHandler);
    this.eventService.onDragEnd.remove(this.onDragEndHandler);
    this.eventService.onElementFocus.remove(this.onElementFocusHandler);
    this.eventService.onElementContextMenuRequested.remove(
      this.onElementContextMenuRequestedHandler,
    );
    this.eventService.onDrop.remove(this.onDropHandler);
    this.eventService.afterPropertyChanged.remove(this.onAfterPropertyChangedHandler);
    this.releaseDragOverlayOwner();
    this.clearPendingDragOverlayActivation();
    this.clearDragEffectVisual();
    this.closeContextMenu();
    this.elementHoverService.clearHover(this.model());
  }

  onElementDragStart(event: DragEvent): void {
    if (this.allowsBuilderInteractions()) {
      event.preventDefault();
      return;
    }
    if (this.isGroupedLockActive()) {
      event.preventDefault();
      event.stopPropagation();
      logDragDebug('column', 'dragstart-blocked', {
        elementName: String(this.model()?.name ?? '').trim(),
        ...describeDragEvent(event),
      });
      return;
    }
    event.stopPropagation();
    this.closeContextMenu();
    this.scheduleDragEffectVisual();
    const icon = this.elementsService.getElementIcon(this.model().type, 'help');
    const iconSvg = this.elementsService.getElementIconSvg(this.model().type, 'help');

    const elementDefinition = this.elementsService.getElementByType(this.model().type);

    const previewLabel =
      String(elementDefinition?.label ?? '').trim() ||
      String(this.model()?.label ?? '').trim() ||
      String(this.model()?.name ?? '').trim() ||
      'Element';
    const [preview, width] = this.createPreviewItem(previewLabel, icon, iconSvg);
    const dataTransfer = event.dataTransfer;
    if (!dataTransfer) {
      this.effectElement = false;
      preview.remove();
      logDragDebug('column', 'dragstart-missing-datatransfer', {
        elementName: String(this.model()?.name ?? '').trim(),
        ...describeDragEvent(event),
      });
      return;
    }
    const payload = JSON.stringify({
      name: this.model().name,
    });
    dataTransfer.effectAllowed = 'move';
    dataTransfer.setDragImage(preview, width, 0);
    dataTransfer.setData('application/json', payload);
    dataTransfer.setData('text/plain', payload);
    dataTransfer.setData('text', payload);
    setTimeout(() => preview.remove(), 0);
    logDragDebug('column', 'dragstart', {
      elementName: String(this.model()?.name ?? '').trim(),
      elementType: String(this.model()?.type ?? '').trim(),
      payload,
      ...describeDragEvent(event),
    });
    this.eventService.onDragStart.fire({ payload: this.model() });
  }

  onElementDragEnd(event: DragEvent): void {
    if (this.allowsBuilderInteractions()) {
      this.clearDragEffectVisual();
      return;
    }
    if (this.isGroupedLockActive()) {
      this.clearDragEffectVisual();
      logDragDebug('column', 'dragend-grouped-lock', {
        elementName: String(this.model()?.name ?? '').trim(),
        ...describeDragEvent(event),
      });
      return;
    }
    event.stopPropagation();
    this.clearDragEffectVisual();
    logDragDebug('column', 'dragend', {
      elementName: String(this.model()?.name ?? '').trim(),
      ...describeDragEvent(event),
    });
    this.eventService.onDragEnd.fire({ payload: this.model() });
  }

  onFocus(model: any): void {
    if (this.isGroupedLockedForModel(model as ElementBaseModel)) {
      return;
    }
    this.closeContextMenu();
    this.elementFocusService.setFocus(model);
    this.focusedElementName.set(this.resolveFocusKey(model));
  }
  resolveFocusKey(target: unknown): string {
    return buildFocusKey(target);
  }

  onContextMenu(event: MouseEvent): void {
    if (this.isGroupedLockActive()) {
      event.preventDefault();

      event.stopPropagation();

      return;
    }

    event.preventDefault();

    event.stopPropagation();

    const model = this.model();

    if (!model) {
      return;
    }
    if (
      ElementContentBox.activeContextMenuOwner &&
      ElementContentBox.activeContextMenuOwner !== this
    ) {
      ElementContentBox.activeContextMenuOwner.closeContextMenu();
    }
    this.contextMenuModel.set(model);
    this.onFocus(model);
    this.openContextMenu(event.clientX, event.clientY);
  }

  onContextMenuAction(
    action: 'required' | 'disabled' | 'readOnly' | 'hidden' | 'copy' | 'duplicate' | 'delete',
  ): void {
    const model = this.contextMenuModel() ?? this.model();
    if (this.isGroupedLockedForModel(model as ElementBaseModel)) {
      this.closeContextMenu();
      return;
    }

    if (!model) {
      this.closeContextMenu();

      return;
    }
    if (action === 'delete') {
      this.onFocus(model);
      this.structureService.removeFromElement(model.name);
      this.structureService.removeFromPage(model.name);
      this.eventService.onElementFocus.fire({ payload: null });
      this.eventService.onDrop.fire({ payload: null });
      this.closeContextMenu();
      return;
    }
    if (action === 'duplicate') {
      this.closeContextMenu();
      this.duplicateModel(model);
      return;
    }
    if (action === 'copy') {
      this.onFocus(model);
      this.eventService.onSidebarSaveFocusedCopyRequested.fire({ payload: null });
      this.closeContextMenu();
      return;
    }
    if (action === 'readOnly') {
      const nextValue = !this.isContextMenuStateActive('readOnly');
      model.readOnly = nextValue;
      if (String(model?.['status'] ?? '').trim()) {
        delete model['status'];
      }
    } else {
      model[action] = !Boolean(model[action]);
    }

    this.eventService.afterPropertyChanged.fire({
      payload: {
        key: action,

        value: model[action],

        elementName: model.name,
      },
    });

    this.closeContextMenu();
  }

  /**
   * The selection tag and quick actions belong to the builder canvas only. The same box
   * also wraps rows inside runtime panels, where they must never show.
   */
  isBuilderCanvas(): boolean {
    if (this.inBuilderCanvas !== null) {
      return this.inBuilderCanvas;
    }
    const host = this.hostElementRef.nativeElement;
    if (!host.isConnected) {
      return false;
    }
    this.inBuilderCanvas = Boolean(host.closest('[data-testid="builder-canvas"]'));
    return this.inBuilderCanvas;
  }

  elementTypeLabel(): string {
    const type = String(this.model()?.type ?? '').trim();
    const definition = this.elementsService.getElementByType(type);
    return this.uiTranslationService.translate(
      `element.${type}`,
      String(definition?.label ?? '').trim() || type,
    );
  }

  /** The container one level up, when it is something the user can select. */
  selectableParent(): ElementBaseModel | null {
    const parent = this.parentElement();
    if (!parent || String(parent.type ?? '').trim() === 'page') {
      return null;
    }
    return parent;
  }

  onChromeMouseDown(event: MouseEvent): void {
    // Keeps the box from taking the press as a focus or the start of a drag.
    event.stopPropagation();
  }

  onChromeSelectParent(event: MouseEvent): void {
    event.stopPropagation();
    const parent = this.selectableParent();
    if (parent) {
      this.elementFocusService.setFocus(parent);
    }
  }

  onChromeDuplicate(event: MouseEvent): void {
    event.stopPropagation();
    this.duplicateModel(this.model());
  }

  onChromeDelete(event: MouseEvent): void {
    event.stopPropagation();
    const model = this.model();
    if (!model) {
      return;
    }
    this.elementHoverService.clearHover(model);
    this.structureService.removeFromElement(model.name);
    this.structureService.removeFromPage(model.name);
    this.eventService.onElementFocus.fire({ payload: null });
    this.eventService.onDrop.fire({ payload: null });
  }

  private duplicateModel(model: ElementBaseModel | null): void {
    if (!model || this.isGroupedLockedForModel(model)) {
      return;
    }
    const copy = this.dragAndDropService.duplicateElement(model.name);
    if (copy) {
      // The copy's box only exists after the canvas re-renders, and a box picks up the
      // selection from the focus event, so select it once that has happened.
      setTimeout(() => this.elementFocusService.setFocus(copy));
    }
  }

  isContextMenuStateActive(action: 'required' | 'disabled' | 'readOnly' | 'hidden'): boolean {
    const model = this.contextMenuModel() ?? this.model();

    if (action === 'readOnly') {
      return (
        Boolean(model?.readOnly) ||
        String(model?.['status'] ?? '')
          .trim()
          .toLowerCase() === 'readonly'
      );
    }

    return Boolean(model?.[action]);
  }

  @HostListener('document:mousedown')
  onDocumentMouseDown(): void {
    this.closeContextMenu();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeContextMenu();
  }

  onDragOverLeft(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      return;
    }
    event.preventDefault();
    logDragDebugThrottled('column', 'dragover-left', {
      elementName: String(this.model()?.name ?? '').trim(),
      ...describeDragEvent(event),
    });
    this.activateDragOverlay('left');
  }

  onDragLeavLeft(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      return;
    }

    event.preventDefault();

    this.releaseDragOverlayOwner();
  }

  onDropLeft(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      event.preventDefault();

      return;
    }
    event.preventDefault();
    logDragDebug('column', 'drop-left', {
      elementName: String(this.model()?.name ?? '').trim(),
      ...describeDragEvent(event),
    });
    this.dragAndDropService.onColumnDrop(
      event,
      this.parentElement(),
      this.index(),
      this.columns(),
      'left',
    );
    this.releaseDragOverlayOwner();
  }

  onDragOverRight(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      return;
    }
    event.preventDefault();
    logDragDebugThrottled('column', 'dragover-right', {
      elementName: String(this.model()?.name ?? '').trim(),
      ...describeDragEvent(event),
    });
    this.activateDragOverlay('right');
  }

  onDragLeavRight(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      return;
    }

    event.preventDefault();

    this.hoveredRightElementName.set(null);
  }

  onDropRight(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      event.preventDefault();

      return;
    }
    event.preventDefault();
    logDragDebug('column', 'drop-right', {
      elementName: String(this.model()?.name ?? '').trim(),
      ...describeDragEvent(event),
    });
    this.dragAndDropService.onColumnDrop(
      event,

      this.parentElement(),

      this.index(),

      this.columns(),

      'right',
    );

    this.releaseDragOverlayOwner();
  }

  onOverlayDragOver(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const position = this.resolveOverlayDropPosition(event);
    logDragDebugThrottled('column.overlay', 'dragover', {
      elementName: String(this.model()?.name ?? '').trim(),
      position,
      ...describeDragEvent(event),
    });
    this.scheduleDragOverlayActivation(position);
  }

  onOverlayDragLeave(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      return;
    }
    event.stopPropagation();
    if (this.isSideDropEdgeOnly()) {
      this.clearPendingDragOverlayActivation();
      this.releaseDragOverlayOwner();
      return;
    }
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    this.clearPendingDragOverlayActivation();
    this.releaseDragOverlayOwner();
  }

  onOverlayDrop(event: DragEvent): void {
    if (this.isGroupedLockActive()) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const position = this.resolveOverlayDropPosition(event);
    logDragDebug('column.overlay', 'drop', {
      elementName: String(this.model()?.name ?? '').trim(),
      position,
      ...describeDragEvent(event),
    });
    this.clearPendingDragOverlayActivation();
    this.dragAndDropService.onColumnDrop(
      event,
      this.parentElement(),
      this.index(),
      this.columns(),
      position,
    );
    this.releaseDragOverlayOwner();
  }

  onBoxDragOver(event: DragEvent): void {
    if (!this.shouldHandleOwnBoxDragEvent(event) || this.isGroupedLockActive()) {
      return;
    }
    if (!this.shouldHandleSideDropFromBox(event)) {
      this.clearSideDropOverlayWhenOutsideEdge();
      return;
    }
    event.preventDefault();
    const position = this.resolveOverlayDropPosition(event);
    logDragDebugThrottled('column.box', 'dragover', {
      elementName: String(this.model()?.name ?? '').trim(),
      position,
      ...describeDragEvent(event),
    });
    this.scheduleDragOverlayActivation(position);
  }

  onBoxDragLeave(event: DragEvent): void {
    if (!this.shouldHandleOwnBoxDragEvent(event) || this.isGroupedLockActive()) {
      return;
    }
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Element | null;
    // Into the gap around the box: the host takes over the same side, so keep the line.
    if (relatedTarget === this.hostElementRef.nativeElement) {
      return;
    }
    if (
      currentTarget &&
      relatedTarget &&
      currentTarget.contains(relatedTarget) &&
      this.isOwnColumnEventTarget(relatedTarget)
    ) {
      return;
    }
    this.clearPendingDragOverlayActivation();
    this.releaseDragOverlayOwner();
  }

  onBoxDrop(event: DragEvent): void {
    if (!this.shouldHandleOwnBoxDragEvent(event) || this.isGroupedLockActive()) {
      return;
    }
    if (!this.shouldHandleSideDropFromBox(event)) {
      this.clearSideDropOverlayWhenOutsideEdge();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const position = this.resolveOverlayDropPosition(event);
    logDragDebug('column.box', 'drop', {
      elementName: String(this.model()?.name ?? '').trim(),
      position,
      ...describeDragEvent(event),
    });
    this.clearPendingDragOverlayActivation();
    this.dragAndDropService.onColumnDrop(
      event,
      this.parentElement(),
      this.index(),
      this.columns(),
      position,
    );
    this.releaseDragOverlayOwner();
  }

  /**
   * The gap between two fields is this column's padding, which no drop zone covered: the
   * line vanished while crossing it and the container outline blinked. The gap now counts
   * as the near side of the field it belongs to.
   */
  // A drop target has to accept `dragenter` as well, or the browser never sends the gap
  // its `dragover` events and the pointer is treated as over nothing at all.
  @HostListener('dragenter', ['$event'])
  @HostListener('dragover', ['$event'])
  onHostDragOver(event: DragEvent): void {
    const position = this.resolveGapDropPosition(event);
    if (!position) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.scheduleDragOverlayActivation(position);
  }

  @HostListener('dragleave', ['$event'])
  onHostDragLeave(event: DragEvent): void {
    if (event.target !== this.hostElementRef.nativeElement) {
      return;
    }
    const relatedTarget = event.relatedTarget as Node | null;
    if (relatedTarget && this.hostElementRef.nativeElement.contains(relatedTarget)) {
      return;
    }
    this.clearPendingDragOverlayActivation();
    this.releaseDragOverlayOwner();
  }

  @HostListener('drop', ['$event'])
  onHostDrop(event: DragEvent): void {
    const position = this.resolveGapDropPosition(event);
    if (!position) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.clearPendingDragOverlayActivation();
    this.dragAndDropService.onColumnDrop(
      event,
      this.parentElement(),
      this.index(),
      this.columns(),
      position,
    );
    this.releaseDragOverlayOwner();
  }

  /** Left or right when the pointer is in the side padding next to the box, else null. */
  private resolveGapDropPosition(event: DragEvent): 'left' | 'right' | null {
    const host = this.hostElementRef.nativeElement;
    if (event.target !== host || !this.dropOverlay || this.isGroupedLockActive()) {
      return null;
    }
    const box = host.querySelector(':scope > .nvb-box') as HTMLElement | null;
    const rect = box?.getBoundingClientRect();
    if (!rect || event.clientY < rect.top || event.clientY > rect.bottom) {
      return null;
    }
    if (event.clientX <= rect.left) {
      return 'left';
    }
    return event.clientX >= rect.right ? 'right' : null;
  }

  onBoxMouseDown(event: MouseEvent): void {
    if (this.setOverlay() && !this.isGroupedLockActive()) {
      this.onFocus(this.model());
    }
    if (!this.dragDebugEnabled) {
      return;
    }
    logDragDebug('column', 'mousedown', {
      elementName: String(this.model()?.name ?? '').trim(),
      ...describeMouseEvent(event),
    });
  }

  onBoxMouseOver(event: MouseEvent): void {
    if (!this.isOwnColumnEventTarget(event.target)) {
      return;
    }
    this.elementHoverService.setHover(this.model());
  }

  onBoxMouseLeave(event: MouseEvent): void {
    if (!this.isOwnColumnEventTarget(event.currentTarget)) {
      return;
    }
    this.elementHoverService.clearHover(this.model());
  }

  onOverlayMouseDown(event: MouseEvent): void {
    event.stopPropagation();
    if (this.setOverlay() && !this.isGroupedLockActive()) {
      this.onFocus(this.model());
    }
    if (!this.dragDebugEnabled) {
      return;
    }
    logDragDebug('column.overlay', 'mousedown', {
      elementName: String(this.model()?.name ?? '').trim(),
      ...describeMouseEvent(event),
    });
  }

  onBoxFocusIn(event: FocusEvent): void {
    if (!this.setOverlay() || this.isGroupedLockActive()) {
      return;
    }

    const currentTarget = event.currentTarget as HTMLElement | null;
    const target = event.target as HTMLElement | null;

    if (!currentTarget || !target || target === currentTarget) {
      return;
    }

    if (target.closest('.nvb-box-context-menu')) {
      return;
    }

    target.blur?.();
    currentTarget.focus({ preventScroll: true });
    event.stopPropagation();
  }

  private scheduleDragEffectVisual(): void {
    this.clearDragEffectVisual();
    if (typeof window === 'undefined') {
      this.effectElement = true;
      return;
    }
    this.dragEffectTimeoutId = window.setTimeout(() => {
      this.effectElement = true;
      this.dragEffectTimeoutId = null;
    }, 0);
  }

  private clearDragEffectVisual(): void {
    if (typeof window !== 'undefined' && this.dragEffectTimeoutId !== null) {
      window.clearTimeout(this.dragEffectTimeoutId);
      this.dragEffectTimeoutId = null;
    }
    this.effectElement = false;
  }

  private activateDragOverlay(position: 'left' | 'right'): void {
    const previousOwner = ElementContentBox.activeDragOverlayOwner;
    if (previousOwner && previousOwner !== this) {
      previousOwner.clearDragOverlayState();
    }
    ElementContentBox.activeDragOverlayOwner = this;
    this.dropIndicator.setTarget(this, this.parentElement());
    if (position === 'right') {
      this.hoveredRightElementName.set(this.model().uuid);
      this.hoveredLeftElementName.set(null);
      return;
    }
    this.hoveredLeftElementName.set(this.model().uuid);
    this.hoveredRightElementName.set(null);
  }

  private releaseDragOverlayOwner(): void {
    if (ElementContentBox.activeDragOverlayOwner !== this) {
      return;
    }
    this.clearDragOverlayState();
    ElementContentBox.activeDragOverlayOwner = null;
    ElementContentBox.lastDragOverlayReleaseAt = Date.now();
  }

  private scheduleDragOverlayActivation(position: 'left' | 'right'): void {
    // The delay keeps a quick pass over a field from flashing a line. Moving on from one
    // field to the next is not a pass: waiting there left the gap blank and made the
    // container outline blink, so the line moves over at once.
    const justReleased = Date.now() - ElementContentBox.lastDragOverlayReleaseAt < 250;
    if (
      ElementContentBox.activeDragOverlayOwner === this ||
      (ElementContentBox.activeDragOverlayOwner && ElementContentBox.activeDragOverlayOwner !== this) ||
      justReleased
    ) {
      this.clearPendingDragOverlayActivation();
      this.activateDragOverlay(position);
      return;
    }
    if (
      this.dragOverlayActivationTimeoutId !== null &&
      this.pendingDragOverlayPosition === position
    ) {
      return;
    }
    this.clearPendingDragOverlayActivation();
    if (
      ElementContentBox.pendingDragOverlayOwner &&
      ElementContentBox.pendingDragOverlayOwner !== this
    ) {
      ElementContentBox.pendingDragOverlayOwner.clearPendingDragOverlayActivation();
    }
    ElementContentBox.pendingDragOverlayOwner = this;
    this.pendingDragOverlayPosition = position;
    if (typeof window === 'undefined') {
      ElementContentBox.pendingDragOverlayOwner = null;
      this.pendingDragOverlayPosition = null;
      this.activateDragOverlay(position);
      return;
    }
    this.dragOverlayActivationTimeoutId = window.setTimeout(() => {
      this.dragOverlayActivationTimeoutId = null;
      this.pendingDragOverlayPosition = null;
      if (ElementContentBox.pendingDragOverlayOwner === this) {
        ElementContentBox.pendingDragOverlayOwner = null;
      }
      this.activateDragOverlay(position);
    }, this.dragOverlayActivationDelayMs);
  }

  private clearPendingDragOverlayActivation(): void {
    if (ElementContentBox.pendingDragOverlayOwner === this) {
      ElementContentBox.pendingDragOverlayOwner = null;
    }
    this.pendingDragOverlayPosition = null;
    if (typeof window === 'undefined' || this.dragOverlayActivationTimeoutId === null) {
      this.dragOverlayActivationTimeoutId = null;
      return;
    }
    window.clearTimeout(this.dragOverlayActivationTimeoutId);
    this.dragOverlayActivationTimeoutId = null;
  }

  private clearDragOverlayState(): void {
    this.hoveredLeftElementName.set(null);
    this.hoveredRightElementName.set(null);
    this.dropIndicator.clearTarget(this);
  }

  /** This box is the container the current drag would drop into. */
  isDropTarget(): boolean {
    const key = this.dropIndicator.targetKey();
    return Boolean(key) && key === this.resolveFocusKey(this.model());
  }

  static clearActiveDragOverlay(): void {
    if (ElementContentBox.pendingDragOverlayOwner) {
      ElementContentBox.pendingDragOverlayOwner.clearPendingDragOverlayActivation();
    }
    const owner = ElementContentBox.activeDragOverlayOwner;
    if (!owner) {
      return;
    }
    owner.clearPendingDragOverlayActivation();
    owner.clearDragOverlayState();
    ElementContentBox.activeDragOverlayOwner = null;
  }

  private createPreviewItem(label: string, icon: string, iconSvg?: string): [HTMLElement, number] {
    const backgroundColor = this.resolveThemeColor('--nvb-color-neutral-050', '#f8fafc');

    const borderColor = this.resolveThemeColor('--nvb-color-neutral-300', '#cbd5e1');

    const textColor = this.resolveThemeColor('--nvb-color-neutral-700', '#334155');

    const itemContainer = document.createElement('span');

    itemContainer.style.cssText = `

    border-radius: 8px;

    border: 1px solid ${borderColor};

    font-size: 13px;

    line-height: 1.25;

    color: ${textColor};

    padding: 5px 8px;

    display: flex;

    align-items: center;

    justify-content: left;

    flex-direction: row;

    gap: 6px;

    cursor: grab;

    background-color: ${backgroundColor};

    opacity: 1;

    width: max-content;

    max-width: 360px;

    white-space: nowrap;

    position: fixed;

    left: -9999px; 

    top: -9999px;

  `;

    const itemIcon = document.createElement('span');

    itemIcon.className = 'nvb-icon-svg';

    itemIcon.style.display = 'inline-flex';

    itemIcon.style.width = '18px';

    itemIcon.style.height = '18px';

    itemIcon.style.color = 'inherit';

    itemIcon.style.flex = '0 0 auto';

    const previewIconSvg = String(iconSvg ?? '').trim() || this.iconSvgService.getSvg(icon);

    if (previewIconSvg) {
      const itemIconContent = document.createElement('span');

      itemIconContent.className = 'nvb-icon-svg__content';

      itemIconContent.insertAdjacentHTML('afterbegin', previewIconSvg);

      itemIcon.appendChild(itemIconContent);
    } else {
      itemIcon.textContent = icon;
    }

    const labelSpan = document.createElement('span');

    labelSpan.style.overflow = 'hidden';

    labelSpan.style.textOverflow = 'ellipsis';

    labelSpan.textContent = String(label ?? '').trim() || 'Element';

    itemContainer.append(itemIcon, labelSpan);

    document.body.appendChild(itemContainer);

    const rect = itemContainer.getBoundingClientRect();
    return [itemContainer, rect.width / 2];
  }

  resolveDeleteActionLabel(): string {
    return 'Delete';
  }

  private resolveThemeColor(variableName: string, fallback: string): string {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return fallback;
    }

    const root =
      (document.querySelector('.nvb-root') as HTMLElement | null) ?? document.documentElement;

    const value = window.getComputedStyle(root).getPropertyValue(variableName).trim();

    return value || fallback;
  }

  allowsBuilderInteractions(): boolean {
    return Boolean(this.model()?.allowBuilderInteractions);
  }

  showColumnDropOverlay(): boolean {
    return this.dropOverlay;
  }

  isSideDropEdgeOnly(): boolean {
    const elementType = String(this.model()?.type ?? '').trim();
    return this.edgeOnlySideDropOverlayOn.includes(elementType);
  }

  private shouldHandleSideDropFromBox(event: DragEvent): boolean {
    if (!this.dropOverlay) {
      return false;
    }
    if (!this.isSideDropEdgeOnly()) {
      return true;
    }
    return this.isPointerInsideSideDropEdge(event);
  }

  private isPointerInsideSideDropEdge(event: DragEvent): boolean {
    const currentTarget = event.currentTarget as HTMLElement | null;
    if (!currentTarget) {
      return false;
    }
    const rect = currentTarget.getBoundingClientRect();
    if (!rect.width) {
      return false;
    }
    const relativeX = event.clientX - rect.left;
    const edgeWidth = Math.min(
      this.sideDropEdgeMaxWidthPx,
      Math.max(this.sideDropEdgeMinWidthPx, rect.width * this.sideDropEdgeWidthRatio),
    );
    return relativeX <= edgeWidth || relativeX >= rect.width - edgeWidth;
  }

  private clearSideDropOverlayWhenOutsideEdge(): void {
    if (!this.isSideDropEdgeOnly()) {
      return;
    }
    this.clearPendingDragOverlayActivation();
    this.releaseDragOverlayOwner();
  }

  private resolveOverlayDropPosition(event: DragEvent): 'left' | 'right' {
    const currentTarget = event.currentTarget as HTMLElement | null;
    if (!currentTarget) {
      return 'left';
    }
    const rect = currentTarget.getBoundingClientRect();
    const relativeX = event.clientX - rect.left;
    return relativeX >= rect.width / 2 ? 'right' : 'left';
  }

  private shouldHandleOwnBoxDragEvent(event: DragEvent): boolean {
    return this.isOwnColumnEventTarget(event.target);
  }

  private isOwnColumnEventTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) {
      return false;
    }
    return target.closest('column') === this.hostElementRef.nativeElement;
  }

  isFitContentBox(): boolean {
    return Boolean(this.model()?.fitContent);
  }

  private getNormalizedWidth(): string | null {
    return resolveResponsiveWidth(
      this.model()?.width,
      this.model()?.['tabletWidth'],
      this.model()?.['mobileWidth'],
      {
        isMobile: this.isMobileViewport(),
        isTablet: this.isTabletViewport(),
      },
    );
  }

  private isVerticalParentLayout(): boolean {
    return (
      String(this.parentElement()?.['contentDisplay'] ?? '')
        .trim()
        .toLowerCase() !== 'grid' &&
      String(this.parentElement()?.['flexDirection'] ?? '')
        .trim()
        .toLowerCase() === 'column'
    );
  }
  private isRelativeWidth(value: string): boolean {
    return isRelativeResponsiveWidth(value);
  }

  private isMobileViewport(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return isMobileViewportWidth();
  }

  private isTabletViewport(): boolean {
    if (this.isMobileViewport()) {
      return false;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return isTabletViewportWidth();
  }

  private getBuilderLayerBase(): number {
    const depth = Number(this.builderLayerDepth());
    const normalizedDepth = Number.isFinite(depth) && depth > 0 ? Math.floor(depth) : 1;
    return normalizedDepth * 100;
  }

  private getBuilderLayerValue(offset: number): string {
    return String(this.getBuilderLayerBase() + offset);
  }

  private openContextMenu(clientX: number, clientY: number): void {
    this.contextMenuPosition.set(this.resolveContextMenuPosition(clientX, clientY));

    this.contextMenuVisible.set(true);

    ElementContentBox.activeContextMenuOwner = this;
  }

  private closeContextMenu(): void {
    this.contextMenuVisible.set(false);

    this.contextMenuModel.set(null);

    if (ElementContentBox.activeContextMenuOwner === this) {
      ElementContentBox.activeContextMenuOwner = null;
    }
  }

  private resolveContextMenuPosition(clientX: number, clientY: number): { x: number; y: number } {
    if (typeof window === 'undefined') {
      return {
        x: clientX,

        y: clientY,
      };
    }

    const margin = 8;

    const maxX = Math.max(margin, window.innerWidth - this.contextMenuWidth - margin);

    const maxY = Math.max(margin, window.innerHeight - this.contextMenuHeight - margin);

    return {
      x: Math.min(Math.max(clientX, margin), maxX),

      y: Math.min(Math.max(clientY, margin), maxY),
    };
  }

  isGroupedLockActive(): boolean {
    return false;
  }

  private updateGroupedAncestorLockState(): void {
    this.groupedAncestorLocked.set(false);
  }

  private isGroupedLockedForModel(model: ElementBaseModel | null | undefined): boolean {
    return false;
  }
}
