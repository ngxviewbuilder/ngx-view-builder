import { ElementPlacementService } from '@ngxviewbuilder/runtime';
import {
  AfterViewInit,
  computed,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  Type,
  untracked,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { PageElement } from '@ngxviewbuilder/runtime';
import { AiBuildRevealService } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderMcpBridgeService } from '../../services/ngx-view-builder-mcp-bridge.service';
import { IPage } from '@ngxviewbuilder/runtime';
import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { ContentHeader } from '../content-header/content-header';
import { ElementContentBox } from '@ngxviewbuilder/runtime';
import { ElementContentRow } from '@ngxviewbuilder/runtime';
import { ElementTypesEnum } from '@ngxviewbuilder/runtime';
import { ComponentRegistryService } from '@ngxviewbuilder/runtime';
import { SettingsModel } from '@ngxviewbuilder/runtime';
import { HeaderModel } from '@ngxviewbuilder/runtime';
import { PanelElement } from '@ngxviewbuilder/runtime';
import { DynamicPanel } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { EmptyBlockElement } from '@ngxviewbuilder/runtime';
import { TabsElement } from '@ngxviewbuilder/runtime';
import { DialogElement } from '@ngxviewbuilder/runtime';
import { AccordionElement } from '@ngxviewbuilder/runtime';
import { ProgressFlowElement } from '@ngxviewbuilder/runtime';
import { SplitterElement } from '@ngxviewbuilder/runtime';
import { EventService } from '@ngxviewbuilder/runtime';
import { DragAutoScrollService } from '@ngxviewbuilder/runtime';
import { BuilderPluginContextService } from '../../services/builder-plugin-context.service';
import { DragAndDropService } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { resolveCssSizeSetting } from '@ngxviewbuilder/runtime';
import { ElementsService, ElementFocusService, NvbIcon, UiTranslationService } from '@ngxviewbuilder/runtime';
import { ensureFirstPage } from '../../utils/first-page';

/** What the start screen offers besides a blank page, in the order a form usually grows. */
const QUICK_START: { type: string; hintKey: string; hint: string }[] = [
  { type: 'text', hintKey: 'builder.start.textHint', hint: 'A first field to fill in' },
  { type: 'panel', hintKey: 'builder.start.panelHint', hint: 'A titled section to group fields' },
  { type: 'dynamicTable', hintKey: 'builder.start.tableHint', hint: 'Rows of data people can edit' },
  { type: 'pageTitle', hintKey: 'builder.start.titleHint', hint: 'A heading for a simple page' },
];

@Component({
  selector: 'editor-content',
  imports: [
    PageElement,
    NgTemplateOutlet,
    NgComponentOutlet,
    ContentHeader,
    ElementContentBox,
    ElementContentRow,
    PanelElement,
    DynamicPanel,
    EmptyBlockElement,
    TabsElement,
    AccordionElement,
    ProgressFlowElement,
    SplitterElement,
    DialogElement,
    UiTranslatePipe,
    NvbIcon,
  ],
  templateUrl: './editor-content.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './editor-content.scss',
})
export class EditorContent implements OnInit, AfterViewInit, OnDestroy {
  canvasZoom = input<number>(1);

  pages = signal<IPage[]>([]);

  settings = signal<SettingsModel | null>(null);

  headerModel = signal<HeaderModel | null>(null);

  displayedPages = computed<IPage[]>(() => {
    const allPages = this.pages();
    const builderDisplayMode = this.builderPluginContext.pageDisplayMode();
    if (builderDisplayMode !== 'single') {
      return allPages;
    }
    const activePageName = String(
      this.creatorStructureService.builderActivePageName() ?? '',
    ).trim();
    const activePage = allPages.find((page) => page.name === activePageName) ?? allPages[0] ?? null;
    return activePage ? [activePage] : [];
  });

  creatorStructureService = inject(CreatorStructureService);

  componentRegistryService = inject(ComponentRegistryService);

  private eventService = inject(EventService);

  dragAutoScrollService = inject(DragAutoScrollService);
  private dragAndDropService = inject(DragAndDropService);
  private builderPluginContext = inject(BuilderPluginContextService);

  emptyFormDropActive = signal<boolean>(false);

  private elementsService = inject(ElementsService);
  private elementFocusService = inject(ElementFocusService);
  private uiTranslationService = inject(UiTranslationService);
  private mcpBridge = inject(NgxViewBuilderMcpBridgeService);
  private aiBuildReveal = inject(AiBuildRevealService);

  /**
   * What the paired AI is doing, said on the canvas: reading, checking, then building
   * with a running count while its elements come in. Hidden when it is idle.
   */
  readonly aiStatus = computed<{ text: string; progress: { done: number; total: number } | null } | null>(() => {
    const progress = this.aiBuildReveal.progress();
    const busy = this.mcpBridge.aiBusy();
    if (!progress && !busy) {
      return null;
    }
    // The client making the calls, not whichever paired first: with two AI clients on one
    // tab, the other one's name would be a lie.
    const name = aiClientDisplayName(
      this.mcpBridge.aiCaller()?.name ?? this.mcpBridge.pairedClients()[0]?.name,
    );
    const say = (key: string, fallback: string): string =>
      this.uiTranslationService.translate(key, fallback).replace('{name}', name);
    if (progress) {
      return { text: say('builder.ai.status.building', '{name} is building'), progress };
    }
    switch (this.mcpBridge.aiActivity()) {
      case 'reading':
        return { text: say('builder.ai.status.reading', '{name} is reading the view'), progress: null };
      case 'checking':
        return { text: say('builder.ai.status.checking', '{name} is checking changes'), progress: null };
      case 'building':
        return { text: say('builder.ai.status.applying', '{name} is applying changes'), progress: null };
      default:
        return { text: say('builder.ai.status.working', '{name} is working'), progress: null };
    }
  });

  quickStartItems = computed(() => {
    const allowedTypes = this.builderPluginContext.allowedElementTypes();
    return QUICK_START.filter(
      (item) =>
        Boolean(this.elementsService.getElementByType(item.type)) &&
        (!allowedTypes || allowedTypes.has(item.type)),
    ).map((item) => {
      const definition = this.elementsService.getElementByType(item.type);
      return {
        type: item.type,
        label: this.uiTranslationService.translate(
          `element.${item.type}`,
          String(definition?.label ?? item.type),
        ),
        hint: this.uiTranslationService.translate(item.hintKey, item.hint),
        icon: this.elementsService.getElementIcon(item.type, 'widgets'),
        iconSvg: this.elementsService.getElementIconSvg(item.type, 'widgets'),
      };
    });
  });

  startBlankPage(): void {
    const page = this.createFirstPage();
    const pageElement = this.getElement(page.name);
    setTimeout(() => this.elementFocusService.setFocus(pageElement));
  }

  startWith(type: string): void {
    const page = this.createFirstPage();
    const inserted = this.dragAndDropService.insertElement(
      { type } as never,
      { rows: page.rows, parentElement: this.getElement(page.name) },
    );
    if (inserted) {
      setTimeout(() => this.elementFocusService.setFocus(inserted));
    }
  }

  private createFirstPage() {
    const page = ensureFirstPage(this.creatorStructureService.getStructure());
    this.creatorStructureService.setBuilderActivePageName(page.name);
    this.eventService.afterPropertyChanged.fire({
      payload: { key: '__pages', value: Date.now(), elementName: null },
    });
    this.eventService.onPageFocus.fire({ payload: page.name });
    return page;
  }

  @ViewChild('scrollWrapper')
  scrollWrapper?: ElementRef<HTMLElement>;

  private readonly onAfterPropertyChangedHandler = (): void => {
    this.refreshDisplayStructure();
  };

  private readonly placement = inject(ElementPlacementService);

  private readonly onDropHandler = (event?: { payload?: { name?: string } | null }): void => {
    this.refreshDisplayStructure();
    this.placement.mark(event?.payload?.name);
  };

  constructor() {
    // A whole new structure (setStructure, a model loaded after start, undo) arrives
    // without a drop or property event, so the canvas follows the structure itself.
    effect(() => {
      this.creatorStructureService.structure;
      untracked(() => this.refreshDisplayStructure());
    });
  }

  private readonly onPageFocusHandler = (): void => {
    const scrollContainer = this.scrollWrapper?.nativeElement;
    if (!scrollContainer) {
      return;
    }
    scrollContainer.scrollTop = 0;
  };

  ngOnInit(): void {
    this.refreshDisplayStructure();
    this.eventService.afterPropertyChanged.add(this.onAfterPropertyChangedHandler);
    this.eventService.onDrop.add(this.onDropHandler);
    this.eventService.onPageFocus.add(this.onPageFocusHandler);
  }

  ngAfterViewInit(): void {
    this.dragAutoScrollService.registerContainer(this.scrollWrapper?.nativeElement ?? null);
  }

  ngOnDestroy(): void {
    this.dragAutoScrollService.unregisterContainer(this.scrollWrapper?.nativeElement ?? null);
    this.eventService.afterPropertyChanged.remove(this.onAfterPropertyChangedHandler);
    this.eventService.onDrop.remove(this.onDropHandler);
    this.eventService.onPageFocus.remove(this.onPageFocusHandler);
  }

  getElement(name: string): any {
    return this.creatorStructureService.getElement(name);
  }

  getColumnElementTrackKey(column: { elementRef?: string } | null | undefined): string {
    const elementRef = String(column?.elementRef ?? '').trim();
    if (!elementRef) {
      return '';
    }
    const elementType = String(
      this.creatorStructureService.structure?.elements?.[elementRef]?.type ?? '',
    ).trim();
    return `${elementRef}:${elementType}`;
  }

  getElementComponent(type: ElementTypesEnum): Type<any> {
    return this.componentRegistryService.getElementComponent(type);
  }

  resolveContentWidth(): string {
    return resolveCssSizeSetting(this.settings()?.width, this.settings()?.widthUnit, '800px').css;
  }

  resolveElementSpacing(): string {
    return this.normalizeCssSize(this.settings()?.['elementSpacing'], '10px') ?? '10px';
  }

  canvasZoomStyle(): string {
    return String(Number(this.canvasZoom()) || 1);
  }

  hasVisibleHeader(): boolean {
    const model = this.headerModel();
    if (!model) {
      return false;
    }
    return (
      this.resolveHeaderVisibility(model.showLogo, model.logo) ||
      this.resolveHeaderVisibility(model.showTitle, model.label) ||
      this.resolveHeaderVisibility(model.showDescription, model.description)
    );
  }

  isDialogMode(): boolean {
    return false;
  }

  dialogWidthStyle(): string {
    return resolveCssSizeSetting(
      this.settings()?.['dialogWidth'],
      this.settings()?.['dialogWidthUnit'],
      '720px',
    ).css;
  }

  dialogMaxWidthStyle(): string {
    return this.normalizeCssSize(this.settings()?.['dialogMaxWidth'], '96%') ?? '96%';
  }

  dialogMaxHeightStyle(): string {
    return this.normalizeCssSize(this.settings()?.['dialogMaxHeight'], '90vh') ?? '90vh';
  }

  dialogPaddingStyle(): string {
    return this.normalizeCssSize(this.settings()?.['dialogPadding'], '16px') ?? '16px';
  }

  private normalizeCssSize(value: unknown, fallback: string | null = null): string | null {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return fallback;
    }
    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      return `${normalized}px`;
    }
    return normalized;
  }

  private refreshDisplayStructure(): void {
    const sourceStructure = this.creatorStructureService.structure;
    if (!sourceStructure) {
      this.pages.set([]);
      this.settings.set(null);
      this.headerModel.set(null);
      this.creatorStructureService.ensureBuilderActivePageName();
      return;
    }

    this.pages.set([...(sourceStructure.pages ?? [])] as unknown as IPage[]);
    this.settings.set((sourceStructure.settings ?? null) as SettingsModel | null);
    this.headerModel.set((sourceStructure.header ?? null) as HeaderModel | null);
    this.creatorStructureService.ensureBuilderActivePageName();
  }

  onScrollWrapperDragOver(event: DragEvent): void {
    this.dragAutoScrollService.onContainerDragOver(event);
  }

  onScrollWrapperDragLeave(event: DragEvent): void {
    this.dragAutoScrollService.onContainerDragLeave(event);
  }

  onScrollWrapperDrop(): void {
    this.dragAutoScrollService.onContainerDrop();
  }

  onEmptyFormDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.emptyFormDropActive.set(true);
    this.dragAutoScrollService.onContainerDragOver(event);
  }

  onEmptyFormDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    this.emptyFormDropActive.set(false);
    this.dragAutoScrollService.onContainerDragLeave(event);
  }

  onEmptyFormDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.emptyFormDropActive.set(false);
    const transferData = this.dragAndDropService.getTransferData(event);
    if (!transferData) {
      this.dragAutoScrollService.onContainerDrop();
      return;
    }
    const page = this.ensureInitialPage();
    const pageElement = this.getElement(page.name);
    if (!pageElement) {
      this.dragAutoScrollService.onContainerDrop();
      return;
    }
    this.creatorStructureService.setBuilderActivePageName(page.name);
    this.dragAndDropService.onRowDrop(event, pageElement, 0, page.rows, 'top');
    this.eventService.afterPropertyChanged.fire({
      payload: {
        key: '__pages',
        value: Date.now(),
        elementName: null,
      },
    });
    this.eventService.onPageFocus.fire({ payload: page.name });
    this.dragAutoScrollService.onContainerDrop();
  }

  onAutoScrollControlDragOver(direction: 'up' | 'down', event: DragEvent): void {
    this.dragAutoScrollService.onControlDragOver(direction, event);
  }

  onAutoScrollControlDragLeave(direction: 'up' | 'down', event: DragEvent): void {
    this.dragAutoScrollService.onControlDragLeave(direction, event);
  }

  private ensureInitialPage(): IPage {
    return ensureFirstPage(this.creatorStructureService.getStructure());
  }

  private resolveHeaderVisibility(flag: unknown, value: unknown): boolean {
    if (typeof flag === 'boolean') {
      return flag;
    }
    return String(value ?? '').trim().length > 0;
  }
}

/** MCP clients introduce themselves by id ("claude-ai"); people know them by name. */
function aiClientDisplayName(clientName: string | null | undefined): string {
  const raw = String(clientName ?? '').trim();
  const id = raw.toLowerCase();
  if (!id || id === 'ai client') {
    return 'AI';
  }
  if (id.includes('claude-code') || id === 'claude code') {
    return 'Claude Code';
  }
  if (id.includes('claude')) {
    return 'Claude';
  }
  // Codex arrives through OpenAI's connector as "openai-mcp (Codex)".
  if (id.includes('codex')) {
    return 'Codex';
  }
  if (id.includes('chatgpt') || id.includes('openai')) {
    return 'ChatGPT';
  }
  if (id.includes('cursor')) {
    return 'Cursor';
  }
  if (id.includes('copilot') || id.includes('vscode')) {
    return 'Copilot';
  }
  return raw.length > 24 ? 'AI' : raw;
}
