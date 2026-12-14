import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  input,
  inject,
  computed,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ElementSidebar } from '../element-sidebar/element-sidebar';
import { StructureTree } from '../structure-tree/structure-tree';
import { BuilderSelectionService } from '../../services/builder-selection.service';
import { BuilderPageActionsService } from '../../services/builder-page-actions.service';
import { EditorContent } from '../editor-content/editor-content';
import { PropertiesSidebar } from '../properties-sidebar/properties-sidebar';
import { FooterBlock } from '../footer-block/footer-block';
import { CodeEditorFooter } from '../code-editor-footer/code-editor-footer';
import { IStructure, DragAndDropService, ElementFocusService, EventService } from '@ngxviewbuilder/runtime';
import { NgTemplateOutlet } from '@angular/common';
import { BuilderViewportService } from '../../services/builder-viewport.service';
import { CreatorRendererService } from '../../services/creator-renderer.service';
import { StructureService } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { BuilderPluginContextService } from '../../services/builder-plugin-context.service';
import { CodeEditorDockService } from '../../services/code-editor-dock.service';

import { NvbIcon } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

import { FloatingDialogDirective } from '../../directives/floating-dialog.directive';
type CreatorSheet = 'add' | 'layers' | 'properties' | 'pages';

interface CreatorPhoneBarItem {
  kind: CreatorSheet;
  icon: string;
  label: string;
  fallback: string;
}

@Component({
  selector: 'creator',
  imports: [FloatingDialogDirective,
    NgTemplateOutlet,
    NvbIcon,
    UiTranslatePipe,
    ElementSidebar,
    StructureTree,
    EditorContent,
    PropertiesSidebar,
    FooterBlock,
    CodeEditorFooter,
  ],
  providers: [{ provide: StructureService, useExisting: CreatorStructureService }],
  host: {
    '[class.nvb-creator--compact]': 'compact()',
    '(document:keydown.escape)': 'onEscape($event)',
  },
  templateUrl: './creator.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './creator.scss',
})
export class Creator implements AfterViewInit, OnDestroy {
  jsonStructure = input<IStructure>(null);
  builderPluginContext = inject(BuilderPluginContextService);
  codeEditorDockService = inject(CodeEditorDockService);
  // Created with the builder so it has seen every selection by the time Layers opens.
  private builderSelection = inject(BuilderSelectionService);
  private builderPageActions = inject(BuilderPageActionsService);

  footerCollapsed = signal<boolean>(false);

  private readonly viewport = inject(BuilderViewportService);

  private readonly dragAndDropService = inject(DragAndDropService);

  private readonly eventService = inject(EventService);

  private readonly elementFocusService = inject(ElementFocusService);

  private readonly creatorStructure = inject(CreatorStructureService);

  /**
   * Compact layout (phones, tablets held upright): the canvas fills the screen and each
   * panel opens as a sheet from the bar at the bottom, one at a time.
   */
  readonly compact = this.viewport.compact;

  readonly sheet = signal<CreatorSheet | null>(null);

  readonly leftSheetOpen = computed(() => this.sheet() === 'add' || this.sheet() === 'layers');

  readonly phoneBarItems = computed<CreatorPhoneBarItem[]>(() => {
    const items: CreatorPhoneBarItem[] = [
      { kind: 'add', icon: 'add', label: 'sidebar.tab.add', fallback: 'Add' },
      { kind: 'layers', icon: 'account_tree', label: 'sidebar.tab.layers', fallback: 'Layers' },
      { kind: 'properties', icon: 'tune', label: 'sidebar.properties', fallback: 'Properties' },
    ];
    if (this.builderPluginContext.showFooter()) {
      items.push({ kind: 'pages', icon: 'description', label: 'footer.pages', fallback: 'Pages' });
    }
    return items;
  });

  readonly selectedName = this.builderSelection.focusedName;

  private readonly selectedElement = computed(() => {
    const name = this.selectedName();
    return name ? this.creatorStructure.getElement(name) : null;
  });

  /** The selected element's label when it has a plain one, its name otherwise. */
  readonly selectedLabel = computed(() => {
    const label = this.selectedElement()?.label;
    return typeof label === 'string' && label.trim() ? label.trim() : this.selectedName();
  });

  readonly selectedIsPage = computed(() => this.selectedElement()?.type === 'page');

  toggleSheet(kind: CreatorSheet): void {
    if (this.sheet() === kind) {
      this.closeSheet();
      return;
    }
    if (kind === 'add' || kind === 'layers') {
      this.leftTab.set(kind);
    }
    this.sheet.set(kind);
    setTimeout(() => this.queryRoot()?.querySelector<HTMLElement>(`[data-testid="creator-sheet-close-${kind}"]`)?.focus());
  }

  closeSheet(): void {
    const closed = this.sheet();
    if (!closed) {
      return;
    }
    this.sheet.set(null);
    // Focus goes back to the bar button that opened the sheet.
    setTimeout(() => this.queryRoot()?.querySelector<HTMLElement>(`[data-testid="creator-phone-bar-${closed}"]`)?.focus());
  }

  onEscape(event: Event): void {
    if (this.sheet() && !this.codeEditorDockService.session()) {
      event.preventDefault();
      this.closeSheet();
    }
  }

  onFooterCollapsedChange(collapsed: boolean): void {
    if (this.compact()) {
      if (collapsed) {
        this.closeSheet();
      }
      return;
    }
    this.setFooterCollapsed(collapsed);
  }

  /** Moves the selected element one step and keeps it in view. */
  moveSelected(direction: -1 | 1): void {
    const name = this.selectedName();
    if (!name || !this.dragAndDropService.moveElementBy(name, direction)) {
      return;
    }
    // The canvas draws the moved element anew: select it again so its outline comes back.
    setTimeout(() => {
      this.elementFocusService.setFocus(this.creatorStructure.getElement(name));
      this.queryRoot()
        ?.querySelector(`[data-testid="builder-column-${CSS.escape(name)}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  // A sheet follows the finger down from its header and closes past a short distance.
  private sheetDrag: { startY: number; sheet: HTMLElement; offset: number } | null = null;

  onSheetDragStart(event: PointerEvent): void {
    if ((event.target as HTMLElement)?.closest('button') || event.button !== 0) {
      return;
    }
    const sheet = (event.currentTarget as HTMLElement).parentElement;
    if (!sheet) {
      return;
    }
    this.sheetDrag = { startY: event.clientY, sheet, offset: 0 };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    sheet.classList.add('nvb-creator__sheet--dragging');
  }

  onSheetDragMove(event: PointerEvent): void {
    if (!this.sheetDrag) {
      return;
    }
    this.sheetDrag.offset = Math.max(0, event.clientY - this.sheetDrag.startY);
    this.sheetDrag.sheet.style.transform = `translateY(${this.sheetDrag.offset}px)`;
  }

  onSheetDragEnd(event: PointerEvent): void {
    const drag = this.sheetDrag;
    if (!drag) {
      return;
    }
    this.sheetDrag = null;
    (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
    drag.sheet.classList.remove('nvb-creator__sheet--dragging');
    drag.sheet.style.transform = '';
    if (drag.offset > Math.min(120, drag.sheet.offsetHeight / 4)) {
      this.closeSheet();
    }
  }

  /** A drag that started in the Add or Layers sheet, still in the air. */
  readonly draggingFromSheet = signal(false);

  /**
   * A finger dragging an element out of the Add or Layers sheet needs to see the canvas
   * to drop it, so the sheet gets out of the way. Changing the DOM inside dragstart
   * cancels the drag in Chrome, hence the timeout; the source stays out of `inert`
   * until the drag ends so the browser keeps it.
   */
  onSheetItemDragStart(): void {
    if (!this.compact() || !this.leftSheetOpen()) {
      return;
    }
    this.draggingFromSheet.set(true);
    setTimeout(() => this.sheet.set(null));
  }

  // Something added from the Add sheet lands on the canvas: show it.
  private readonly onDropHandler = (): void => {
    if (this.compact() && this.sheet() === 'add') {
      this.sheet.set(null);
    }
  };

  private queryRoot(): Document | ShadowRoot | null {
    return this.hostElement.nativeElement.getRootNode() as Document | ShadowRoot;
  }

  leftSidebarCollapsed = signal<boolean>(false);

  /** Left sidebar shows the element library ("add") or the outline of the view ("layers"). */
  leftTab = signal<'add' | 'layers'>(Creator.readLeftTab());

  setLeftTab(tab: 'add' | 'layers'): void {
    this.leftTab.set(tab);
    try {
      localStorage.setItem(Creator.LEFT_TAB_KEY, tab);
    } catch {
      // Storage blocked: the choice simply is not remembered.
    }
  }

  private static readonly LEFT_TAB_KEY = 'nvb_left_sidebar_tab';

  private static readLeftTab(): 'add' | 'layers' {
    try {
      return localStorage.getItem(Creator.LEFT_TAB_KEY) === 'layers' ? 'layers' : 'add';
    } catch {
      return 'add';
    }
  }

  rightSidebarCollapsed = signal<boolean>(false);

  @ViewChild('leftSidebar')
  leftSidebar!: ElementRef<HTMLElement>;

  @ViewChild('rightSidebar')
  rightSidebar!: ElementRef<HTMLElement>;

  @ViewChild('footer')
  footer!: ElementRef<HTMLElement>;

  private hostElement = inject(ElementRef<HTMLElement>);

  private leftWidth = 280;

  private rightWidth = 280;

  private footerHeight = 200;

  private readonly minLeftSidebarWidth = 215;

  private readonly minRightSidebarWidth = 220;

  private readonly minFooterHeight = 140;

  /** Width left for a docked sidebar: the footer bar and nothing else. */
  private readonly collapsedSidebarWidth = 41;

  private readonly minContentWidth = 320;

  private readonly minContentHeight = 220;

  private isDragging = false;

  private currentHandle: 'left' | 'right' | 'footer' | null = null;

  private resizeObserver: ResizeObserver | null = null;

  private onWindowResize = () => this.applyDimensions();

  ngAfterViewInit() {
    const savedLeft = localStorage.getItem('editor-left-width');
    const savedRight = localStorage.getItem('editor-right-width');
    const savedFooter = localStorage.getItem('editor-footer-height');
    if (savedLeft) this.leftWidth = parseInt(savedLeft);
    if (savedRight) this.rightWidth = parseInt(savedRight);
    if (savedFooter) this.footerHeight = parseInt(savedFooter);
    this.footerCollapsed.set(localStorage.getItem('editor-footer-collapsed') === 'true');
    this.leftSidebarCollapsed.set(localStorage.getItem('editor-left-collapsed') === 'true');
    this.rightSidebarCollapsed.set(localStorage.getItem('editor-right-collapsed') === 'true');
    this.applyDimensions();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.applyDimensions();
      });
      this.resizeObserver.observe(this.hostElement.nativeElement);
    }
    window.addEventListener('resize', this.onWindowResize);
    this.eventService.onDrop.add(this.onDropHandler);
  }

  ngOnDestroy() {
    this.stopDrag();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onWindowResize);
    this.eventService.onDrop.remove(this.onDropHandler);
  }

  setFooterCollapsed(collapsed: boolean): void {
    this.footerCollapsed.set(collapsed);
    localStorage.setItem('editor-footer-collapsed', String(collapsed));
  }

  setLeftSidebarCollapsed(collapsed: boolean): void {
    this.leftSidebarCollapsed.set(collapsed);
    localStorage.setItem('editor-left-collapsed', String(collapsed));
    this.applyDimensions();
  }

  setRightSidebarCollapsed(collapsed: boolean): void {
    this.rightSidebarCollapsed.set(collapsed);
    localStorage.setItem('editor-right-collapsed', String(collapsed));
    this.applyDimensions();
  }

  onMouseDown(handle: 'left' | 'right' | 'footer', event: MouseEvent) {
    event.preventDefault();
    this.isDragging = true;
    this.currentHandle = handle;
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('mouseup', this.onMouseUp);
  }

  private onMouseMove = (event: MouseEvent) => {
    if (!this.isDragging || !this.currentHandle) return;
    const hostRect = this.hostElement.nativeElement.getBoundingClientRect();
    if (!hostRect.width || !hostRect.height) {
      return;
    }
    if (this.currentHandle === 'left') {
      const maxLeft = Math.max(
        this.minLeftSidebarWidth,
        hostRect.width - this.effectiveRightWidth() - this.minContentWidth,
      );
      this.leftWidth = this.clamp(event.clientX - hostRect.left, this.minLeftSidebarWidth, maxLeft);
      this.leftSidebar.nativeElement.style.width = `${this.leftWidth}px`;
    } else if (this.currentHandle === 'right') {
      const maxRight = Math.max(
        this.minRightSidebarWidth,
        hostRect.width - this.effectiveLeftWidth() - this.minContentWidth,
      );
      this.rightWidth = this.clamp(hostRect.right - event.clientX, this.minRightSidebarWidth, maxRight);
      this.rightSidebar.nativeElement.style.width = `${this.rightWidth}px`;
    } else if (this.currentHandle === 'footer') {
      const maxFooter = Math.max(this.minFooterHeight, hostRect.height - this.minContentHeight);
      this.footerHeight = this.clamp(
        hostRect.bottom - event.clientY,
        this.minFooterHeight,
        maxFooter,
      );
      this.footer.nativeElement.style.height = `${this.footerHeight}px`;
    }
  };

  private onMouseUp = () => {
    this.stopDrag();
    localStorage.setItem('editor-left-width', this.leftWidth.toString());
    localStorage.setItem('editor-right-width', this.rightWidth.toString());
    localStorage.setItem('editor-footer-height', this.footerHeight.toString());
  };

  private stopDrag() {
    this.isDragging = false;
    this.currentHandle = null;
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mouseup', this.onMouseUp);
  }

  private applyDimensions() {
    const hostRect = this.hostElement.nativeElement.getBoundingClientRect();
    if (hostRect.width > 0) {
      const maxLeft = Math.max(
        this.minLeftSidebarWidth,
        hostRect.width - this.effectiveRightWidth() - this.minContentWidth,
      );
      this.leftWidth = this.clamp(this.leftWidth, this.minLeftSidebarWidth, maxLeft);
      const maxRight = Math.max(
        this.minRightSidebarWidth,
        hostRect.width - this.effectiveLeftWidth() - this.minContentWidth,
      );
      this.rightWidth = this.clamp(this.rightWidth, this.minRightSidebarWidth, maxRight);
    }
    if (hostRect.height > 0) {
      const maxFooter = Math.max(this.minFooterHeight, hostRect.height - this.minContentHeight);
      this.footerHeight = this.clamp(this.footerHeight, this.minFooterHeight, maxFooter);
    }
    if (this.leftSidebar) {
      this.leftSidebar.nativeElement.style.width = `${this.leftWidth}px`;
    }
    if (this.rightSidebar) {
      this.rightSidebar.nativeElement.style.width = `${this.rightWidth}px`;
    }
    if (this.footer) {
      this.footer.nativeElement.style.height = `${this.footerHeight}px`;
    }
  }

  /**
   * A docked sidebar only takes its rail, so the canvas is measured against 41px
   * and not against the width the sidebar will get back when reopened.
   */
  private effectiveLeftWidth(): number {
    return this.leftSidebarCollapsed() ? this.collapsedSidebarWidth : this.leftWidth;
  }

  private effectiveRightWidth(): number {
    return this.rightSidebarCollapsed() ? this.collapsedSidebarWidth : this.rightWidth;
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }
}
