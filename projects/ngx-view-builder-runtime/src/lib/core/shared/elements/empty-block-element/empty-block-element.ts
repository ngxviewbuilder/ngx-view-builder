import { NgStyle, NgTemplateOutlet } from '@angular/common';
import { isTemplateContainerType } from '../../utils/template-container';
import {
  Component,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  TemplateRef,
  ChangeDetectionStrategy,
} from '@angular/core';

import { DragAndDropService } from '../../services/drag-and-drop.service';

import { ElementFocusService } from '../../services/element-focus.service';

import { ColumnModel } from '../../models/structure/column.model';

import {
  EmptyBlockFormStatus,
  EmptyBlockModel,
  EmptyBlockType,
} from '../../models/elements/empty-block.model';

import { RowModel } from '../../models/structure/row.model';

import { EventService } from '../../services/event.service';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { StateService } from '../../services/state.service';

import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';

import { DataService } from '../../services/data.service';

import { IValueChangedEvent } from '../../interfaces/event.interface';

import { ElementBaseModel } from '../../models/structure/element-base.model';

import { StructureService } from '../../services/structure.service';

import { ValidatorService } from '../../services/validator.service';

import { buildFocusKey } from '../../utils/focus-key';
import { hasRenderableRows } from '../../utils/has-renderable-rows';
import { isMobileViewport as isMobileViewportWidth } from '../../utils/viewport-breakpoints';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../components/element-wrapper/element-identity-host';

import { createElementTestId } from '../../utils/element-test-id';
const EDITOR_MIN_PADDING = '8px';

@Component({
  selector: 'empty-block-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [NgStyle, NgTemplateOutlet, UiTranslatePipe],

  templateUrl: './empty-block-element.html',

  styleUrl: './empty-block-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class EmptyBlockElement implements OnInit, OnDestroy {
  model = input.required<EmptyBlockModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-empty-block', 'empty-block');

  column = input<ColumnModel>();

  isMobileView = input<boolean>(false);

  rowsTemplate = input<TemplateRef<unknown> | null>(null);

  templateContext = input<Record<string, unknown> | null>(null);

  rows = input<RowModel[]>(null);

  isEditor = signal<boolean>(false);

  dropOverlay = signal<boolean>(false);

  focusedElementName = signal<string>(null);

  hoveredElementName: string | null = null;

  private contentVersion = signal<number>(0);

  private formRefreshToken = 0;

  private elementFocusHandler: ((event: unknown) => void) | null = null;

  private dragStartHandler: ((event: unknown) => void) | null = null;

  private dragEndHandler: ((event: unknown) => void) | null = null;

  private dropHandler: ((event: unknown) => void) | null = null;

  private dataChangedHandler: ((event: IValueChangedEvent) => void) | null = null;

  private propertyChangedHandler: ((event: unknown) => void) | null = null;

  private dataService = inject(DataService);

  private structureService = inject(StructureService);

  private dragAutoScrollService = inject(DragAutoScrollService);

  private validatorService = inject(ValidatorService);

  constructor(
    private elementFocusService: ElementFocusService,

    private eventService: EventService,

    private dragAndDropService: DragAndDropService,
  ) {}

  ngOnInit(): void {
    this.isEditor.set(StateService.isEditor());

    this.dropOverlay.set(this.dragAutoScrollService.isDragging());

    this.elementFocusHandler = (event: any) => {
      this.focusedElementName.set(this.resolveFocusKey(event?.payload));
    };

    this.eventService.onElementFocus.add(this.elementFocusHandler);

    this.dragStartHandler = () => {
      this.dropOverlay.set(true);
    };

    this.eventService.onDragStart.add(this.dragStartHandler);

    this.dragEndHandler = () => {
      this.dropOverlay.set(false);
    };

    this.eventService.onDragEnd.add(this.dragEndHandler);

    this.dropHandler = () => {
      this.dropOverlay.set(false);
      this.bumpContentVersion();

      void this.refreshFormStatus();
    };

    this.eventService.onDrop.add(this.dropHandler);

    this.dataChangedHandler = (event: IValueChangedEvent) => {
      if (!this.isFormBlock()) {
        return;
      }

      if (!this.isChangedPathWithinBlock(event)) {
        return;
      }

      void this.refreshFormStatus();
    };

    this.dataService.onValueChanged.add(this.dataChangedHandler);

    this.propertyChangedHandler = () => {
      void this.refreshFormStatus();
    };

    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);

    void this.refreshFormStatus();
  }

  ngOnDestroy(): void {
    if (this.elementFocusHandler) {
      this.eventService.onElementFocus.remove(this.elementFocusHandler);

      this.elementFocusHandler = null;
    }

    if (this.dragStartHandler) {
      this.eventService.onDragStart.remove(this.dragStartHandler);

      this.dragStartHandler = null;
    }

    if (this.dragEndHandler) {
      this.eventService.onDragEnd.remove(this.dragEndHandler);

      this.dragEndHandler = null;
    }

    if (this.dropHandler) {
      this.eventService.onDrop.remove(this.dropHandler);

      this.dropHandler = null;
    }

    if (this.dataChangedHandler) {
      this.dataService.onValueChanged.remove(this.dataChangedHandler);

      this.dataChangedHandler = null;
    }

    if (this.propertyChangedHandler) {
      this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);

      this.propertyChangedHandler = null;
    }
  }

  onFocus(): void {
    if (!this.isEditor()) {
      return;
    }

    this.elementFocusService.setFocus(this.model());

    this.focusedElementName.set(this.resolveFocusKey(this.model()));
  }

  resolveFocusKey(target: unknown): string {
    return buildFocusKey(target);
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
    event.preventDefault();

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

    const parent =
      isTemplateContainerType(this.model()?.parentElement?.type) ? this.model().parentElement : null;

    const targetRow = this.column().rows[0];

    this.dragAndDropService.onColumnDrop(event, parent, -1, targetRow.columns, 'right');

    this.hoveredElementName = null;

    this.bumpContentVersion();

    void this.refreshFormStatus();
  }

  blockStyle(): Record<string, string | null> {
    const model = this.model();
    const borderWidth = this.normalizeCssSize(model?.['panelBorderWidth']);
    const borderColor = this.normalizeCssColor(model?.['panelBorderColor']);
    const maxHeight = this.normalizeCssSize(model?.['maxHeight']);
    const background = this.buildBackgroundStyles(model);
    const basePadding = this.normalizeCssSize(model?.['panelPadding']);
    const mobilePadding = this.normalizeCssSize(model?.['mobilePadding']);
    const useMobileOverride = this.isMobileView() || this.isRealMobileViewport();
    const configuredPadding = useMobileOverride ? mobilePadding || basePadding : basePadding;
    const resolvedPadding = this.isEditor()
      ? this.applyEditorMinPadding(configuredPadding)
      : configuredPadding;

    return {
      width: model?.fitContent ? 'fit-content' : '100%',
      'max-width': '100%',
      height: this.normalizeCssSize(model?.['height']),
      'min-height': this.normalizeCssSize(model?.['minHeight']),
      'max-height': maxHeight,
      overflow: this.normalizeOverflow(model?.['overflow']),
      padding: resolvedPadding,
      margin: null,
      'border-radius': this.normalizeCssSize(model?.['panelRadius']),
      'box-shadow': this.normalizeCssShadow(model?.['panelShadow']),
      'background-color': this.normalizeCssColor(model?.['panelBackgroundColor']),
      'background-image': background.image,
      'background-position': background.position,
      'background-size': background.size,
      'background-repeat': background.repeat,
      'background-blend-mode': background.blendMode,
      opacity: this.normalizeOpacity(model?.['opacity']),
      'backdrop-filter': this.normalizeCssTemplate(model?.['backdropFilter']),
      'border-width': borderWidth,
      'border-style': borderWidth ? this.normalizeBorderStyle(model?.['panelBorderStyle']) : null,
      'border-color': borderColor,
      display: this.normalizeDisplay(model?.['contentDisplay']),
      'flex-direction':
        model?.['contentDisplay'] === 'flex'
          ? this.normalizeFlexDirection(model?.['flexDirection'])
          : null,
      'flex-wrap':
        model?.['contentDisplay'] === 'flex'
          ? this.normalizeFlexWrap(model?.['contentWrap'])
          : null,
      'justify-content': this.normalizeJustify(model?.['contentJustify']),
      'align-items': this.normalizeAlign(model?.['contentAlign']),
      'align-content': this.normalizeAlign(model?.['contentAlignContent']),
      gap: this.normalizeCssSize(model?.['contentGap']),
      'row-gap': this.normalizeCssSize(model?.['contentRowGap']),
      'column-gap': this.normalizeCssSize(model?.['contentColumnGap']),
      'grid-template-columns':
        model?.['contentDisplay'] === 'grid'
          ? this.normalizeCssTemplate(model?.['gridTemplateColumns'])
          : null,
      'grid-template-rows':
        model?.['contentDisplay'] === 'grid'
          ? this.normalizeCssTemplate(model?.['gridTemplateRows'])
          : null,
      'grid-auto-rows':
        model?.['contentDisplay'] === 'grid'
          ? this.normalizeCssTemplate(model?.['gridAutoRows'])
          : null,
    };
  }

  hasScrollableMaxHeight(): boolean {
    return Boolean(this.normalizeCssSize(this.model()?.['maxHeight']));
  }

  hasRows(): boolean {
    this.contentVersion();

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

  isFormBlock(): boolean {
    return this.resolveBlockType() === 'form';
  }

  private resolveBlockType(): EmptyBlockType {
    return String(this.model()?.blockType ?? '')
      .trim()

      .toLowerCase() === 'form'
      ? 'form'
      : 'layout';
  }

  private async refreshFormStatus(): Promise<void> {
    if (!this.isFormBlock()) {
      this.applyFormStatus('valid', 0);

      this.clearFormDataState();

      return;
    }

    const refreshToken = ++this.formRefreshToken;

    const childElements = this.collectFormChildElements();

    await Promise.all(
      childElements.map((element) => this.validatorService.evaluateValidators(element)),
    );

    if (refreshToken !== this.formRefreshToken) {
      return;
    }

    const relevantElements = childElements.filter(
      (element) =>
        !element.hidden && !element.disabled && !Boolean(element['__pfInteractionLocked']),
    );

    const totalErrors = relevantElements.reduce(
      (sum, element) => sum + (Array.isArray(element.errors) ? element.errors.length : 0),

      0,
    );

    const status: EmptyBlockFormStatus = totalErrors > 0 ? 'invalid' : 'valid';

    this.applyFormStatus(status, totalErrors);

    this.syncFormDataState(status, totalErrors, relevantElements.length);
  }

  private applyFormStatus(status: EmptyBlockFormStatus, errorsCount: number): void {
    this.model().formStatus = status;

    this.model().formErrorsCount = errorsCount;

    this.model().formIsValid = status === 'valid';
  }

  private syncFormDataState(
    status: EmptyBlockFormStatus,

    errorsCount: number,

    fieldsCount: number,
  ): void {
    const blockName = String(this.model()?.name ?? '').trim();

    if (!blockName) {
      return;
    }

    const basePath = `__form.${blockName}`;

    void this.dataService.setValue(`${basePath}.status`, status);

    void this.dataService.setValue(`${basePath}.isValid`, status === 'valid');

    void this.dataService.setValue(`${basePath}.errorsCount`, errorsCount);

    void this.dataService.setValue(`${basePath}.fieldsCount`, fieldsCount);
  }

  private clearFormDataState(): void {
    const blockName = String(this.model()?.name ?? '').trim();

    if (!blockName) {
      return;
    }

    void this.dataService.deleteValue(`__form.${blockName}`);
  }

  private collectFormChildElements(): ElementBaseModel[] {
    const allElements = Object.values(this.structureService.flatModelMap ?? {});

    const uniqueElements = new Set<ElementBaseModel>();

    allElements.forEach((entry) => {
      const element = entry as ElementBaseModel;

      if (!element || element === this.model()) {
        return;
      }

      if (!String(element.dataPath ?? '').trim()) {
        return;
      }

      if (!this.isElementWithinBlock(element)) {
        return;
      }

      uniqueElements.add(element);
    });

    return Array.from(uniqueElements.values());
  }

  private isChangedPathWithinBlock(event: IValueChangedEvent): boolean {
    if (!event) {
      return false;
    }

    if (this.isElementWithinBlock(event.sender as ElementBaseModel)) {
      return true;
    }

    const changedPath = String(event.dataPath ?? '').trim();

    if (!changedPath) {
      return false;
    }

    return this.collectFormChildElements().some((element) => {
      const dataPath = String(element?.dataPath ?? '').trim();

      if (!dataPath) {
        return false;
      }

      return (
        changedPath === dataPath ||
        changedPath.startsWith(`${dataPath}.`) ||
        changedPath.startsWith(`${dataPath}[`)
      );
    });
  }

  private isElementWithinBlock(candidate: ElementBaseModel | null | undefined): boolean {
    if (!candidate || !this.model()) {
      return false;
    }

    if (candidate === this.model()) {
      return true;
    }

    let currentParent = candidate.parentElement as ElementBaseModel | undefined;

    while (currentParent) {
      if (currentParent === this.model()) {
        return true;
      }

      currentParent = currentParent.parentElement as ElementBaseModel | undefined;
    }

    return false;
  }

  /**
   * On the canvas the block always keeps at least 8px of padding, so the drag and drop zone
   * has room. Preview and runtime use only what the properties state.
   */
  private applyEditorMinPadding(value: string | null): string {
    const normalized = String(value ?? '').trim();

    if (!normalized) {
      return EDITOR_MIN_PADDING;
    }

    if (normalized.includes('(')) {
      return normalized;
    }

    return normalized
      .split(/\s+/)
      .map((token) => {
        const sizeToken = /^-?\d+(\.\d+)?$/.test(token) ? `${token}px` : token;

        return `max(${EDITOR_MIN_PADDING}, ${sizeToken})`;
      })
      .join(' ');
  }

  private normalizeDisplay(value: unknown): string {
    const normalized = String(value ?? '').trim();

    return normalized === 'grid' ? 'grid' : 'flex';
  }

  private normalizeFlexDirection(value: unknown): string {
    const normalized = String(value ?? '').trim();

    return normalized === 'row' ? 'row' : 'column';
  }

  private normalizeFlexWrap(value: unknown): string {
    const normalized = String(value ?? '').trim();

    return ['wrap', 'wrap-reverse', 'nowrap'].includes(normalized) ? normalized : 'nowrap';
  }

  private normalizeJustify(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeAlign(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeCssTemplate(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeCssColor(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeCssShadow(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeOverflow(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return ['visible', 'auto', 'hidden', 'scroll', 'clip'].includes(normalized) ? normalized : null;
  }

  private normalizeBorderStyle(value: unknown): string {
    const normalized = String(value ?? '').trim();

    return ['solid', 'dashed', 'dotted', 'double'].includes(normalized) ? normalized : 'solid';
  }

  private normalizeOpacity(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    if (!normalized) {
      return null;
    }

    const numericValue = Number(normalized);

    if (!Number.isFinite(numericValue)) {
      return normalized;
    }

    return String(Math.max(0, Math.min(1, numericValue)));
  }

  private buildBackgroundStyles(model: EmptyBlockModel): {
    image: string | null;
    position: string | null;
    size: string | null;
    repeat: string | null;
    blendMode: string | null;
  } {
    const imageSource = this.normalizeBackgroundImageSource(model?.['backgroundImage']);

    if (!imageSource) {
      return {
        image: null,
        position: null,
        size: null,
        repeat: null,
        blendMode: null,
      };
    }

    const overlayColor = this.normalizeCssColor(model?.['backgroundOverlayColor']);
    const position = this.normalizeCssTemplate(model?.['backgroundPosition']) ?? 'center center';
    const size = this.normalizeCssTemplate(model?.['backgroundSize']) ?? 'cover';
    const repeat = this.normalizeCssTemplate(model?.['backgroundRepeat']) ?? 'no-repeat';
    const blendMode = this.normalizeCssTemplate(model?.['backgroundBlendMode']);

    if (!overlayColor) {
      return {
        image: imageSource,
        position,
        size,
        repeat,
        blendMode,
      };
    }

    return {
      image: `linear-gradient(${overlayColor}, ${overlayColor}), ${imageSource}`,
      position: `0 0, ${position}`,
      size: `auto, ${size}`,
      repeat: `repeat, ${repeat}`,
      blendMode,
    };
  }

  private normalizeBackgroundImageSource(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    if (!normalized) {
      return null;
    }

    if (/^url\(/i.test(normalized)) {
      return normalized;
    }

    const escapedValue = normalized.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

    return `url("${escapedValue}")`;
  }

  private normalizeCssSize(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    if (!normalized) {
      return null;
    }

    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      return `${normalized}px`;
    }

    return normalized;
  }

  private isRealMobileViewport(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }

    return isMobileViewportWidth();
  }

  private bumpContentVersion(): void {
    this.contentVersion.update((value) => value + 1);
  }
}
