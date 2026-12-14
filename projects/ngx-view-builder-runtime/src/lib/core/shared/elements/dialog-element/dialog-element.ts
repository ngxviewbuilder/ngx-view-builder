import { NgClass, NgStyle, NgTemplateOutlet } from '@angular/common';
import { isTemplateContainerType } from '../../utils/template-container';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  TemplateRef,
  computed,
  inject,
  input,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { DragAndDropService } from '../../services/drag-and-drop.service';

import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';

import { StateService } from '../../services/state.service';


import { ColumnModel } from '../../models/structure/column.model';

import { DialogModel } from '../../models/elements/dialog.model';

import { DataService } from '../../services/data.service';

import { ExpressionService } from '../../services/expression.service';

import { EventService } from '../../services/event.service';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { ElementActionService } from '../../services/element-action.service';

import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';

import { PanelElement } from '../panel-element/panel-element';
import { hasRenderableRows } from '../../utils/has-renderable-rows';
import { TemplateEngineService } from '../../services/template-engine.service';
import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import { DialogMode } from '../../models/elements/dialog.types';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../components/element-wrapper/element-identity-host';

import { createElementTestId } from '../../utils/element-test-id';
import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

@Component({
  selector: 'dialog-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [NvbTemplateHtmlPipe, 
    NgClass,
    NgStyle,
    NgTemplateOutlet,
    DynamicTextPipe,
    UiTranslatePipe,
    PanelElement,
    NvbStyleOutlet,
  ],

  templateUrl: './dialog-element.html',

  styleUrl: './dialog-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class DialogElement implements OnInit, OnDestroy {
  readonly templateScopeId = `nvb-dialog-header-template-${Math.random().toString(36).slice(2, 11)}`;

  readonly templateScopeSelector = `[data-nvb-template-scope="${this.templateScopeId}"]`;

  model = input.required<DialogModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-dialog', 'dialog');

  column = input<ColumnModel>();

  rowsTemplate = input<TemplateRef<unknown> | null>(null);

  templateContext = input<Record<string, unknown> | null>(null);

  isMobileView = input<boolean>(false);

  isEditor = signal<boolean>(true);

  isOpen = signal<boolean>(true);

  isClosing = signal<boolean>(false);

  currentMode = signal<DialogMode>('modal');

  dropOverlay = signal<boolean>(false);

  hoveredElementName: string | null = null;

  triggerText = computed(() => {
    const configured = String(this.model()?.triggerText ?? '').trim();

    if (configured) {
      return configured;
    }

    const title = String(this.model()?.label ?? '').trim();

    if (title) {
      return title;
    }

    return '';
  });

  triggerIcon = computed(() => String(this.model()?.triggerIcon ?? '').trim());

  private renderVersion = signal<number>(0);

  hasHeaderContent = computed<boolean>(() => {
    const label = String(this.model()?.label ?? '').trim();
    const description = String(this.model()?.description ?? '').trim();
    return (
      label.length > 0 ||
      description.length > 0 ||
      this.normalizedHeaderTemplate() !== null ||
      Boolean(this.model()?.showCloseButton)
    );
  });

  readonly normalizedHeaderTemplate = computed<string | null>(() => {
    this.renderVersion();
    return this.normalizeTemplate(
      this.templateEngineService.resolveTemplateContentByName(
        this.resolveHeaderTemplateName(),
        this.resolveHeaderTemplateMarkupFallback(),
      ),
    );
  });

  readonly renderedHeaderTemplate = computed<{ html: string; cssText: string }>(() => {
    this.renderVersion();
    const template = this.normalizedHeaderTemplate();
    if (!template) {
      return {
        html: '',
        cssText: '',
      };
    }
    return this.templateEngineService.renderTemplateWithCss(
      template,
      this.buildHeaderTemplateRuntimeContext(),
    );
  });

  readonly headerTemplateHtml = computed<string>(() => this.renderedHeaderTemplate().html);

  readonly headerTemplateCss = computed<string>(() => {
    const template = this.normalizedHeaderTemplate();
    if (!template) {
      return '';
    }
    return this.templateEngineService.resolveTemplateCss(template, this.templateScopeSelector);
  });

  readonly styleOutletKey = computed<string>(() => {
    const elementName = String(this.model()?.name ?? '').trim();
    return `dialog:${elementName || this.templateScopeId}:header-template-css`;
  });

  hasTriggerIcon = computed(() => this.triggerIcon().length > 0);

  triggerIconPosition = computed<'left' | 'right'>(() => {
    const position = String(this.model()?.triggerIconPosition ?? 'left')
      .trim()

      .toLowerCase();

    return position === 'right' ? 'right' : 'left';
  });

  isTriggerIconOnly = computed(() => {
    if (Boolean(this.model()?.triggerIconOnly) && this.hasTriggerIcon()) {
      return true;
    }

    const configuredText = String(this.model()?.triggerText ?? '').trim();

    return (
      this.hasTriggerIcon() &&
      configuredText.length === 0 &&
      !String(this.model()?.label ?? '').trim()
    );
  });

  showTriggerText = computed(() => !this.isTriggerIconOnly());

  triggerButtonClass = computed(() => {
    const variant = String(this.model()?.triggerVariant ?? 'solid')
      .trim()

      .toLowerCase();

    const classNames = ['nvb-dialog-trigger__button'];

    if (variant === 'outline') {
      classNames.push('nvb-dialog-trigger__button--outline');
    } else if (variant === 'text') {
      classNames.push('nvb-dialog-trigger__button--text');
    } else {
      classNames.push('nvb-dialog-trigger__button--solid');
    }

    if (this.hasTriggerIcon()) {
      classNames.push('nvb-dialog-trigger__button--with-icon');
    }

    classNames.push(
      this.triggerIconPosition() === 'right'
        ? 'nvb-dialog-trigger__button--icon-right'
        : 'nvb-dialog-trigger__button--icon-left',
    );

    if (this.isTriggerIconOnly()) {
      classNames.push('nvb-dialog-trigger__button--icon-only');
    }

    return classNames.join(' ');
  });

  triggerButtonStyle = computed(() => {
    const color = String(this.model()?.triggerColor ?? '').trim();

    const textColor = String(this.model()?.triggerTextColor ?? '').trim();

    const width = this.resolveTriggerWidth();

    const styleVars: Record<string, string> = {};

    if (color) {
      styleVars['--nvb-dialog-trigger-color'] = color;
    }

    if (textColor) {
      styleVars['--nvb-dialog-trigger-text-color'] = textColor;
    }

    if (width) {
      styleVars['width'] = width;

      styleVars['max-width'] = '100%';
    }

    return styleVars;
  });

  triggerContainerClass = computed(() => {
    const align = String(this.model()?.triggerAlign ?? 'left')
      .trim()

      .toLowerCase();

    const classNames = ['nvb-dialog-trigger-container'];

    if (align === 'center') {
      classNames.push('nvb-dialog-trigger-container--center');
    } else if (align === 'right') {
      classNames.push('nvb-dialog-trigger-container--right');
    } else {
      classNames.push('nvb-dialog-trigger-container--left');
    }
    return classNames.join(' ');
  });

  shouldRenderTriggerButton = computed(
    () => this.isEditor() || this.model()?.showTriggerButton !== false,
  );

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private dragAndDropService = inject(DragAndDropService);
  private dragAutoScrollService = inject(DragAutoScrollService);

  private expressionService = inject(ExpressionService);

  private elementActionService = inject(ElementActionService);
  private templateEngineService = inject(TemplateEngineService);
  private hostElement = inject(ElementRef<HTMLElement>);
  private lastTriggerElement: HTMLElement | null = null;
  private closeAnimationTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private readonly closeAnimationDurationMs = 180;
  private readonly onDragStartHandler = (): void => {
    this.dropOverlay.set(true);
  };
  private readonly onDragEndHandler = (): void => {
    this.dropOverlay.set(false);
  };
  private readonly onDropHandler = (): void => {
    this.dropOverlay.set(false);
    this.bumpRenderVersion();
  };
  private readonly onDataValueChangedHandler = (): void => {
    if (!this.isEditor()) {
      this.syncOpenStateFromData();
    }
    this.bumpRenderVersion();
  };
  private readonly onDataMutationHandler = (): void => {
    if (!this.isEditor()) {
      this.syncOpenStateFromData();
    }
    this.bumpRenderVersion();
  };
  private readonly onPropertyChangedHandler = (): void => {
    this.bumpRenderVersion();
  };

  ngOnInit(): void {
    this.isEditor.set(StateService.isEditor());

    this.dropOverlay.set(this.dragAutoScrollService.isDragging());

    if (this.isEditor()) {
      this.isOpen.set(true);
    } else {
      this.initializeRuntimeState();
    }

    this.eventService.onDragStart.add(this.onDragStartHandler);
    this.eventService.onDragEnd.add(this.onDragEndHandler);
    this.eventService.onDrop.add(this.onDropHandler);
    this.dataService.onValueChanged.add(this.onDataValueChangedHandler);
    this.dataService.onDataMutated.add(this.onDataMutationHandler);
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
    this.bumpRenderVersion();
  }

  ngOnDestroy(): void {
    this.eventService.onDragStart.remove(this.onDragStartHandler);
    this.eventService.onDragEnd.remove(this.onDragEndHandler);
    this.eventService.onDrop.remove(this.onDropHandler);
    this.dataService.onValueChanged.remove(this.onDataValueChangedHandler);
    this.dataService.onDataMutated.remove(this.onDataMutationHandler);
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
    if (this.closeAnimationTimeoutId !== null) {
      clearTimeout(this.closeAnimationTimeoutId);
      this.closeAnimationTimeoutId = null;
    }
    if (this.isEditor()) {
      return;
    }
    this.isOpen.set(false);

    void this.dataService.setValue(this.resolveOpenPath(), false);
    void this.syncDialogStatePath(false);
    void this.resetValuesOnDialogClosed();
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (this.isEditor() || !this.isOpen()) {
      return;
    }

    this.close('blur');
  }

  onBackdropClick(): void {
    if (this.isInteractionLocked()) {
      return;
    }

    if (this.isEditor()) {
      return;
    }

    if (!this.model()?.closeOnBackdrop) {
      return;
    }

    this.close('change');
  }

  onCloseClick(event: MouseEvent): void {
    if (this.isInteractionLocked()) {
      return;
    }

    if (this.isEditor()) {
      return;
    }

    event.preventDefault();

    event.stopPropagation();

    this.close('change');
  }

  onToggleFullscreenClick(event: MouseEvent): void {
    if (this.isInteractionLocked() || this.isEditor()) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    this.currentMode.update((mode) => (mode === 'fullscreen' ? 'modal' : 'fullscreen'));
  }

  onOpenClick(event: MouseEvent): void {
    if (this.isInteractionLocked()) {
      return;
    }

    event.preventDefault();

    event.stopPropagation();

    this.lastTriggerElement = event.currentTarget as HTMLElement;

    this.clearCloseAnimation();
    this.isOpen.set(true);
    this.resetDialogMode();

    void this.dataService.setValue(this.resolveOpenPath(), true);
    void this.syncDialogStatePath(true);

    void this.runDialogActions('click', true);

    queueMicrotask(() => this.focusFirstDialogControl());
  }

  onEditorTriggerPreviewClick(event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();
  }

  async onHeaderTemplateClick(event: MouseEvent): Promise<void> {
    await this.templateEngineService.handleTemplateClickEvent(
      event,
      this.buildHeaderTemplateRuntimeContext(),
      this.model(),
    );
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();

    event.stopPropagation();

    this.hoveredElementName = this.model().name;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();

    event.stopPropagation();

    this.hoveredElementName = null;
  }

  onDrop(event: DragEvent): void {
    if (!this.isEditor() && this.isInteractionLocked()) {
      return;
    }

    const targetColumn = this.column();

    if (!targetColumn) {
      return;
    }

    // An empty container starts from no rows: a placeholder row here would stay behind
    // without columns once the dropped row lands above it.
    targetColumn.rows = [];

    event.preventDefault();

    event.stopPropagation();

    const dragParent =
      isTemplateContainerType(this.model()?.parentElement?.type)
        ? this.model().parentElement
        : this.model();

    this.dragAndDropService.onRowDrop(event, dragParent, 0, targetColumn.rows, 'top');

    this.hoveredElementName = null;
  }

  shouldRenderRuntimeDialog(): boolean {
    if (this.isEditor()) {
      return true;
    }

    return this.isOpen() || this.isClosing();
  }

  shellClass(): Record<string, boolean> {
    const mode = this.currentMode();

    return {
      'nvb-dialog--modal': mode === 'modal',

      'nvb-dialog--fullscreen': mode === 'fullscreen',

      'nvb-dialog--closing': this.isClosing(),
    };
  }

  dialogStyle(): Record<string, string | null> {
    const mode = this.currentMode();

    const width = this.normalizeSize(this.model()?.dialogWidth) ?? '720px';

    const maxWidth = this.normalizeSize(this.model()?.dialogMaxWidth) ?? '94vw';

    const height = this.normalizeSize(this.model()?.dialogHeight);

    return {
      width: mode === 'fullscreen' ? '100vw' : width,

      'max-width': mode === 'fullscreen' ? '100vw' : maxWidth,

      height: mode === 'fullscreen' ? '100vh' : height,
    };
  }

  dialogTitleDomId(): string {
    return this.buildDialogDomId('title');
  }

  dialogDescriptionDomId(): string {
    return this.buildDialogDomId('description');
  }

  dialogTitleId(): string | null {
    return String(this.model()?.label ?? '').trim() ? this.dialogTitleDomId() : null;
  }

  dialogDescriptionId(): string | null {
    return String(this.model()?.description ?? '').trim() ? this.dialogDescriptionDomId() : null;
  }

  dialogFallbackLabel(): string {
    return this.triggerText() || String(this.model()?.name ?? '').trim() || 'Dialog';
  }

  hasContentRows(): boolean {
    this.renderVersion();

    return hasRenderableRows(this.column()?.rows);
  }

  buildRowsTemplateContext(): Record<string, unknown> {
    const baseContext: Record<string, unknown> = {
      rows: this.column()?.rows ?? [],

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

  private initializeRuntimeState(): void {
    const openPath = this.resolveOpenPath();

    const initialOpen = Boolean(this.model()?.initiallyOpen);

    this.resetDialogMode();
    this.isOpen.set(initialOpen);

    void this.dataService.setValue(openPath, initialOpen);
    void this.syncDialogStatePath(initialOpen);
    if (!initialOpen) {
      void this.resetValuesOnDialogClosed();
    }

    this.applyOpenIfCondition();
  }

  private syncOpenStateFromData(): void {
    const openPath = this.resolveOpenPath();

    const valueFromData = this.dataService.getValue(openPath);

    if (typeof valueFromData === 'boolean') {
      if (valueFromData && !this.isOpen()) {
        this.resetDialogMode();
      }
      this.isOpen.set(valueFromData);
      void this.syncDialogStatePath(valueFromData);
      // Skip when an animated close (see `close()`) is already in flight: it writes this same
      // open path, which re-enters here through the value-changed listener, and would otherwise
      // fire the reset immediately instead of waiting for the close animation to finish.
      if (!valueFromData && !this.isClosing()) {
        void this.resetValuesOnDialogClosed();
      }
    }

    this.applyOpenIfCondition();
  }

  private applyOpenIfCondition(): void {
    const condition = String(this.model()?.openIf ?? '').trim();

    if (!condition) {
      return;
    }

    try {
      const normalized = this.expressionService.applyContextToExpression(
        condition.replace(/{/g, '').replace(/}/g, '').trim(),

        this.model(),
      );

      const shouldOpen = Boolean(
        this.expressionService.runPropertyConditionSync(this.dataService.getData(), normalized),
      );

      this.isOpen.set(shouldOpen);

      void this.dataService.setValue(this.resolveOpenPath(), shouldOpen);
      void this.syncDialogStatePath(shouldOpen);
      // See the matching guard in `syncOpenStateFromData`: an animated close already owns the
      // reset once it finishes, so do not race ahead of it here.
      if (!shouldOpen && !this.isClosing()) {
        void this.resetValuesOnDialogClosed();
      }
    } catch {}
  }

  private close(trigger: 'change' | 'blur'): void {
    if (this.isInteractionLocked()) {
      return;
    }

    this.isOpen.set(false);
    this.resetDialogMode();
    this.beginCloseAnimation();

    void this.dataService.setValue(this.resolveOpenPath(), false);
    void this.syncDialogStatePath(false);

    void this.runDialogActions(trigger, false);

    this.restoreTriggerFocus();
  }

  private beginCloseAnimation(): void {
    if (this.isEditor()) {
      void this.resetValuesOnDialogClosed();
      return;
    }

    this.clearCloseAnimation();
    this.isClosing.set(true);
    this.closeAnimationTimeoutId = setTimeout(() => {
      this.isClosing.set(false);
      this.closeAnimationTimeoutId = null;
      // Wait until the dialog has actually faded out before wiping opted-in fields, so the
      // reset never flashes on screen while the closing animation is still playing.
      void this.resetValuesOnDialogClosed();
    }, this.closeAnimationDurationMs);
  }

  private clearCloseAnimation(): void {
    if (this.closeAnimationTimeoutId !== null) {
      clearTimeout(this.closeAnimationTimeoutId);
      this.closeAnimationTimeoutId = null;
    }
    this.isClosing.set(false);
  }

  private focusFirstDialogControl(): void {
    if (this.isEditor() || !this.isOpen()) {
      return;
    }

    const dialogWindow = (this.hostElement.nativeElement as HTMLElement).querySelector(
      '.nvb-dialog__window',
    ) as HTMLElement | null;

    if (!dialogWindow) {
      return;
    }

    const focusable = dialogWindow.querySelector(
      [
        'button:not([disabled])',
        '[href]',
        'input:not([disabled])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])',
      ].join(','),
    ) as HTMLElement | null;

    (focusable ?? dialogWindow).focus({ preventScroll: true });
  }

  private restoreTriggerFocus(): void {
    const trigger = this.lastTriggerElement;

    this.lastTriggerElement = null;

    if (!trigger || typeof trigger.focus !== 'function') {
      return;
    }

    queueMicrotask(() => trigger.focus({ preventScroll: true }));
  }

  private buildDialogDomId(suffix: string): string {
    const rawName =
      String(this.model()?.name ?? this.templateScopeId).trim() || this.templateScopeId;
    const safeName = rawName
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return `nvb-dialog-${safeName || this.templateScopeId}-${suffix}`;
  }

  private resolveOpenPath(): string {
    const configuredPath = String(this.model()?.openDataPath ?? '').trim();

    if (configuredPath) {
      return configuredPath;
    }

    const name = String(this.model()?.name ?? 'dialog').trim() || 'dialog';

    return `__dialog.${name}.open`;
  }

  private resolveStatePath(): string {
    const configuredPath = String(this.model()?.stateDataPath ?? '').trim();
    if (configuredPath) {
      return configuredPath;
    }
    const name = String(this.model()?.name ?? 'dialog').trim() || 'dialog';
    return `__dialog.${name}.state`;
  }

  private async syncDialogStatePath(isOpen: boolean): Promise<void> {
    await this.dataService.setValue(this.resolveStatePath(), isOpen ? 'open' : 'closed');
  }

  /**
   * Descendants opted in with `resetChildrenOnHide`/`resetOnHide`: reopening starts from
   * defaults, not last input. Callers that animate the close (see `close()`) must wait until
   * the dialog has actually faded out before calling this  otherwise the fields visibly go
   * blank while the dialog is still on screen mid-animation.
   */
  private async resetValuesOnDialogClosed(): Promise<void> {
    await this.expressionService.resetValuesOnHide(this.model());
  }

  private normalizeSize(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    if (!normalized) {
      return null;
    }

    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      return `${normalized}px`;
    }

    return normalized;
  }

  private resolveTriggerWidth(): string | null {
    const mobileWidth = this.normalizeSize(this.model()?.triggerMobileWidth);

    const baseWidth = this.normalizeSize(this.model()?.triggerWidth);

    return this.isMobileView() || this.isRealMobileViewport()
      ? mobileWidth || baseWidth
      : baseWidth;
  }

  private isRealMobileViewport(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }

    return window.innerWidth <= 767;
  }

  private async runDialogActions(trigger: ElementActionTrigger, value: boolean): Promise<void> {
    const runtimeContext: Record<string, unknown> = {
      value,

      item: null,

      row: null,
    };

    const elementName = String(this.model().name ?? '').trim();

    if (elementName) {
      runtimeContext[elementName] = value;
    }

    await this.elementActionService.runActions(
      this.model(),

      this.model().events ?? [],

      trigger,

      runtimeContext,
    );
  }

  isInteractionLocked(): boolean {
    const model = this.model();

    if (!model) {
      return false;
    }

    if (Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }

    return Boolean(model.disabled) || Boolean(model.readOnly);
  }

  private buildHeaderTemplateRuntimeContext(): Record<string, unknown> {
    const model = this.model();
    const value = model?.value ?? null;
    const context = {
      ...(this.dataService.getData() ?? {}),
      value,
      rows: this.column()?.rows ?? [],
      element: model,
      dialog: model,
      label: model?.label ?? '',
      description: model?.description ?? '',
    } as Record<string, unknown>;

    const elementName = String(model?.name ?? '').trim();
    if (elementName) {
      context[elementName] = value;
    }

    return context;
  }

  private resolveHeaderTemplateName(): string {
    return String(this.model()?.headerTemplateName ?? '').trim();
  }

  private resolveHeaderTemplateMarkupFallback(): string {
    return String(this.model()?.headerTemplate ?? '').trim();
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
    if (lowered === 'null' || lowered === 'undefined') {
      return null;
    }

    return normalized;
  }

  private bumpRenderVersion(): void {
    this.renderVersion.update((value) => value + 1);
  }

  private resetDialogMode(): void {
    const configuredMode = String(this.model()?.dialogMode ?? 'modal')
      .trim()
      .toLowerCase();
    this.currentMode.set(configuredMode === 'fullscreen' ? 'fullscreen' : 'modal');
  }
}
