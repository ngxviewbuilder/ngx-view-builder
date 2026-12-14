import { NgStyle } from '@angular/common';
import { isTemplateContainerType } from '../../utils/template-container';
import {
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import { PanelModel } from '../../models/elements/panel.model';
import { ColumnModel } from '../../models/structure/column.model';
import { RowModel } from '../../models/structure/row.model';
import { DragAndDropService } from '../../services/drag-and-drop.service';
import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';
import { ElementFocusService } from '../../services/element-focus.service';
import { ElementBaseModel } from '../../models/structure/element-base.model';
import { EventService } from '../../services/event.service';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { buildFocusKey } from '../../utils/focus-key';
import { hasRenderableRows } from '../../utils/has-renderable-rows';
import { DataService } from '../../services/data.service';
import { TemplateEngineService } from '../../services/template-engine.service';
import { ElementContentBox } from '../../components/column/column';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { isMobileViewport as isMobileViewportWidth } from '../../utils/viewport-breakpoints';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../components/element-wrapper/element-identity-host';

import { createElementTestId } from '../../utils/element-test-id';
import { resolvePanelSectionLayout } from '../../utils/panel-section';
import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

@Component({
  selector: 'panel-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NvbTemplateHtmlPipe, UiTranslatePipe, DynamicTextPipe, NgStyle, NvbStyleOutlet, NvbIcon],
  templateUrl: './panel-element.html',
  styleUrl: './panel-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class PanelElement implements OnInit, OnDestroy {
  readonly templateScopeId = `nvb-panel-header-template-${Math.random().toString(36).slice(2, 11)}`;

  readonly templateScopeSelector = `[data-nvb-template-scope="${this.templateScopeId}"]`;

  model = input<PanelModel | ElementBaseModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-panel', 'panel');

  column = input<ColumnModel>();

  isMobileView = input<boolean>(false);

  isEmpty = signal<boolean>(true);

  dropOverlay = signal<boolean>(false);

  rows = input<RowModel[]>(null);

  focusedElementName = signal<string>(null);

  private renderVersion = signal<number>(0);

  hoveredElementName: string = null;
  private dragAutoScrollService = inject(DragAutoScrollService);
  private dataService = inject(DataService);
  private templateEngineService = inject(TemplateEngineService);
  private readonly onElementFocusHandler = (event: { payload?: unknown }): void => {
    this.focusedElementName.set(this.resolveFocusKey(event.payload));
  };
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
  private readonly valueChangedHandler = (): void => {
    this.bumpRenderVersion();
  };
  private readonly dataMutatedHandler = (): void => {
    this.bumpRenderVersion();
  };
  private readonly propertyChangedHandler = (): void => {
    this.bumpRenderVersion();
  };

  hasHeaderContent = computed<boolean>(() => {
    const label = String(this.model()?.label ?? '').trim();
    const description = String(this.model()?.description ?? '').trim();
    return label.length > 0 || description.length > 0 || this.normalizedHeaderTemplate() !== null;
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
    return `panel:${elementName || this.templateScopeId}:header-template-css`;
  });

  constructor(
    private elementFocusService: ElementFocusService,
    private eventService: EventService,
    private dragAndDropService: DragAndDropService,
  ) {}

  ngOnInit(): void {
    this.dropOverlay.set(this.dragAutoScrollService.isDragging());
    this.eventService.onElementFocus.add(this.onElementFocusHandler);
    this.eventService.onDragStart.add(this.onDragStartHandler);
    this.eventService.onDragEnd.add(this.onDragEndHandler);
    this.eventService.onDrop.add(this.onDropHandler);
    this.dataService.onValueChanged.add(this.valueChangedHandler);
    this.dataService.onDataMutated.add(this.dataMutatedHandler);
    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);
    this.isEmpty.set(!this.column()?.rows);
    this.bumpRenderVersion();
  }
  ngOnDestroy(): void {
    this.eventService.onElementFocus.remove(this.onElementFocusHandler);
    this.eventService.onDragStart.remove(this.onDragStartHandler);
    this.eventService.onDragEnd.remove(this.onDragEndHandler);
    this.eventService.onDrop.remove(this.onDropHandler);
    this.dataService.onValueChanged.remove(this.valueChangedHandler);
    this.dataService.onDataMutated.remove(this.dataMutatedHandler);
    this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);
  }

  onFocus(name: string): void {
    this.elementFocusService.setFocus(this.model());
    this.focusedElementName.set(this.resolveFocusKey(this.model()));
  }
  resolveFocusKey(target: unknown): string {
    return buildFocusKey(target);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    ElementContentBox.clearActiveDragOverlay();
    this.hoveredElementName = this.model().name;
  }

  onDragLeav(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.hoveredElementName = null;
  }

  onDrop(event: DragEvent): void {
    // An empty container starts from no rows: a placeholder row here would stay behind
    // without columns once the dropped row lands above it.
    this.column().rows = [];
    event.preventDefault();
    event.stopPropagation();
    const dragParent =
      isTemplateContainerType(this.model()?.parentElement?.type)
        ? this.model().parentElement
        : this.model();
    this.dragAndDropService.onRowDrop(event, dragParent, 0, this.column().rows, 'top');
    this.hoveredElementName = null;
  }

  hasContentRows(): boolean {
    this.renderVersion();

    return hasRenderableRows(this.column()?.rows);
  }

  async onHeaderTemplateClick(event: MouseEvent): Promise<void> {
    await this.templateEngineService.handleTemplateClickEvent(
      event,
      this.buildHeaderTemplateRuntimeContext(),
      this.model(),
    );
  }

  section() {
    return resolvePanelSectionLayout(this.model() as unknown as Record<string, unknown> | null);
  }

  panelStyle(): Record<string, string | null> {
    const section = this.section();
    if (section.active) {
      return section.style;
    }
    const showBorder = this.model()?.['showBorder'] !== false;
    const configuredBorderWidth = this.normalizeCssSize(this.model()?.['panelBorderWidth']);
    const borderColor = this.normalizeCssColor(this.model()?.['panelBorderColor']);
    const maxHeight = this.normalizeCssSize(this.model()?.['maxHeight']);
    const basePadding = this.normalizeCssSize(this.model()?.['panelPadding']);
    const mobilePadding = this.normalizeCssSize(this.model()?.['mobilePadding']);
    const useMobileOverride = this.isMobileView() || this.isRealMobileViewport();
    return {
      width: '100%',
      'max-height': maxHeight,
      padding: useMobileOverride ? mobilePadding || basePadding : basePadding,
      'border-radius': this.normalizeCssSize(this.model()?.['panelRadius']),
      'box-shadow': this.normalizeCssShadow(this.model()?.['panelShadow']),
      'background-color': this.normalizeCssColor(this.model()?.['panelBackgroundColor']),
      'border-width': showBorder ? configuredBorderWidth : '0',
      'border-style': showBorder ? (configuredBorderWidth ? 'solid' : null) : 'none',
      'border-color': showBorder ? borderColor : 'transparent',
    };
  }

  hasScrollableMaxHeight(): boolean {
    return Boolean(this.normalizeCssSize(this.model()?.['maxHeight']));
  }

  headerStyle(): Record<string, string | null> {
    const underlineEnabled = Boolean(this.model()?.['titleUnderline']);
    const underlineWidth = underlineEnabled
      ? this.normalizeCssSize(this.model()?.['titleUnderlineWidth'] ?? 1)
      : null;
    return {
      'border-bottom-width': underlineWidth,
      'border-bottom-style': underlineWidth ? 'solid' : null,
      'border-bottom-color': underlineEnabled
        ? this.normalizeCssColor(this.model()?.['titleUnderlineColor']) ||
          'var(--nvb-color-neutral-300)'
        : null,
      'padding-bottom': underlineWidth ? '8px' : null,
      'margin-bottom': underlineWidth ? '8px' : null,
    };
  }

  contentStyle(): Record<string, string | null> {
    return {
      'justify-content': this.normalizeJustify(this.model()?.['contentJustify']),
      'align-items': this.normalizeAlign(this.model()?.['contentAlign']),
      gap: this.normalizeCssSize(this.model()?.['contentGap']),
    };
  }

  private normalizeCssColor(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized || null;
  }

  private normalizeCssShadow(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized || null;
  }

  private normalizeJustify(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized || null;
  }

  private normalizeAlign(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized || null;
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

  private buildHeaderTemplateRuntimeContext(): Record<string, unknown> {
    const model = this.model();
    const value = model?.value ?? null;
    const item = value && typeof value === 'object' ? value : {};
    const context = {
      ...(this.dataService.getData() ?? {}),
      value,
      item,
      rows: this.column()?.rows ?? [],
      element: model,
      panel: model,
      label: model?.label ?? '',
      description: model?.description ?? '',
    } as Record<string, unknown>;
    const elementName = String(model?.name ?? '').trim();
    if (elementName) {
      context[elementName] = value;
    }
    return this.templateEngineService.applyTemplateFieldMap(
      context,
      this.resolveHeaderTemplateFieldMap(),
    );
  }

  private resolveHeaderTemplateFieldMap(): Record<string, unknown> | null {
    const source = this.model() as Record<string, unknown> | undefined;
    const fieldMap = source?.['headerTemplateFieldMap'];
    return fieldMap && typeof fieldMap === 'object' && !Array.isArray(fieldMap)
      ? (fieldMap as Record<string, unknown>)
      : null;
  }

  private resolveHeaderTemplateName(): string {
    const source = this.model() as Record<string, unknown> | undefined;
    return String(source?.['headerTemplateName'] ?? source?.['headerTemplateRef'] ?? '').trim();
  }

  private resolveHeaderTemplateMarkupFallback(): string {
    const source = this.model() as Record<string, unknown> | undefined;
    return String(
      source?.['headerTemplate'] ??
        source?.['headerTemplateHtml'] ??
        source?.['headerTemplateMarkup'] ??
        '',
    ).trim();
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
}
