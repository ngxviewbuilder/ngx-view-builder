import {
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { IPage, pruneElementTranslations } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { EventService } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { ElementFocusService } from '@ngxviewbuilder/runtime';
import { BuilderPageActionsService } from '../../services/builder-page-actions.service';
import { BuilderPluginContextService } from '../../services/builder-plugin-context.service';

@Component({
  selector: 'pages-footer-block',
  imports: [UiTranslatePipe, NvbIcon],
  templateUrl: './pages-footer-block.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './pages-footer-block.scss',
})
export class PagesFooterBlock implements OnInit, OnDestroy {
  private structureService = inject(CreatorStructureService);

  private eventService = inject(EventService);

  private builderPluginContext = inject(BuilderPluginContextService);

  private pageActions = inject(BuilderPageActionsService);

  private elementFocusService = inject(ElementFocusService);

  /** How many elements a page holds, nested ones included. */
  elementCount(page: IPage): number {
    return this.collectElementRefs(page?.rows ?? []).size;
  }

  duplicatePage(pageName: string): void {
    this.pageActions.duplicatePage(pageName);
  }

  pages = signal<IPage[]>([]);

  dragPageIndex = signal<number | null>(null);

  dropPageIndex = signal<number | null>(null);

  /** Where a dragged page would land, as a position between cards (0..pages.length). */
  insertIndex = signal<number | null>(null);

  /** The insertion line shows only for a move that changes the order. */
  showInsertLine(position: number): boolean {
    const from = this.dragPageIndex();
    return from !== null && this.insertIndex() === position && position !== from && position !== from + 1;
  }

  activePageName = signal<string | null>(null);

  builderElementDrag = signal<boolean>(false);

  flashPageName = signal<string | null>(null);

  private pendingNavigationPageIndex: number | null = null;

  private pendingNavigationTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly onAfterPropertyChangedHandler = (): void => {
    this.reloadPages();
    this.syncActivePage();
  };

  private readonly onBuilderDragStartHandler = (): void => {
    this.builderElementDrag.set(true);
  };

  private readonly onBuilderDragStopHandler = (): void => {
    this.builderElementDrag.set(false);
    this.clearPendingPageNavigation();
  };

  ngOnInit(): void {
    this.reloadPages();
    this.syncActivePage();
    this.eventService.afterPropertyChanged.add(this.onAfterPropertyChangedHandler);
    this.eventService.onDragStart.add(this.onBuilderDragStartHandler);
    this.eventService.onDragEnd.add(this.onBuilderDragStopHandler);
    this.eventService.onDrop.add(this.onBuilderDragStopHandler);
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onAfterPropertyChangedHandler);
    this.eventService.onDragStart.remove(this.onBuilderDragStartHandler);
    this.eventService.onDragEnd.remove(this.onBuilderDragStopHandler);
    this.eventService.onDrop.remove(this.onBuilderDragStopHandler);
    this.clearPendingPageNavigation();
  }

  addPage(): void {
    const structure = this.structureService.getStructure();
    if (!structure) return;
    if (!Array.isArray(structure.pages)) {
      structure.pages = [];
    }
    if (!structure.elements || typeof structure.elements !== 'object') {
      structure.elements = {};
    }
    const pageName = this.getNextPageName();
    const pageOrder = structure.pages.length + 1;
    structure.pages.push({
      name: pageName,
      rows: [],
    });
    structure.elements[pageName] = {
      name: pageName,
      label: `Page ${pageOrder}`,
      type: 'page',
      hideHeader: false,
      removeBackgraund: false,
    };
    this.reloadPages();
    this.navigateToPage(pageName);
    this.notifyStructureChanged();
  }

  deletePage(pageIndexOrName: number | string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.pages) return;
    const index =
      typeof pageIndexOrName === 'number'
        ? pageIndexOrName
        : structure.pages.findIndex((page) => page.name === String(pageIndexOrName ?? '').trim());
    if (index < 0 || index >= structure.pages.length) {
      return;
    }
    const [removedPage] = structure.pages.splice(index, 1);
    if (removedPage?.name && structure.elements?.[removedPage.name]) {
      delete structure.elements[removedPage.name];
    }
    if (removedPage?.rows?.length) {
      const elementRefs = this.collectElementRefs(removedPage.rows);
      elementRefs.forEach((elementName) => {
        if (structure.elements?.[elementName]) {
          delete structure.elements[elementName];
        }
      });
    }
    pruneElementTranslations(structure.localization, structure.elements);
    this.reloadPages();
    // Whatever was selected may have lived on that page.
    this.eventService.onElementFocus.fire({ payload: null });
    const nextPageName = structure.pages[Math.min(index, structure.pages.length - 1)]?.name ?? null;
    this.navigateToPage(nextPageName);
    this.notifyStructureChanged();
  }

  movePage(index: number, direction: -1 | 1): void {
    const structure = this.structureService.getStructure();
    if (!structure?.pages || index < 0 || index >= structure.pages.length) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= structure.pages.length) return;
    [structure.pages[index], structure.pages[targetIndex]] = [
      structure.pages[targetIndex],
      structure.pages[index],
    ];
    this.reloadPages();
    this.notifyStructureChanged();
  }

  onPageDragStart(index: number, event: DragEvent): void {
    this.dragPageIndex.set(index);
    this.dropPageIndex.set(index);
    event.dataTransfer?.setData('text/plain', String(index));
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  onPageDragOver(index: number, event: DragEvent): void {
    event.preventDefault();
    if (this.dragPageIndex() === null) {
      if (this.builderElementDrag() && this.isSinglePageBuilderMode()) {
        this.schedulePageNavigation(index);
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = 'move';
        }
      }
      return;
    }
    this.clearPendingPageNavigation();
    event.stopPropagation();
    // Left half of a card puts the page before it, right half after it.
    const card = event.currentTarget as HTMLElement | null;
    const rect = card?.getBoundingClientRect();
    const after = rect ? event.clientX > rect.left + rect.width / 2 : false;
    this.dropPageIndex.set(index);
    this.insertIndex.set(after ? index + 1 : index);
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
  }

  /** The gaps between cards accept the drop too, at the last position shown. */
  onListDragOver(event: DragEvent): void {
    if (this.dragPageIndex() === null) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
  }

  onListDrop(event: DragEvent): void {
    if (this.dragPageIndex() === null) {
      return;
    }
    event.preventDefault();
    this.commitPageMove();
  }

  onPageDragLeave(index: number, event: DragEvent): void {
    if (this.dragPageIndex() !== null) {
      return;
    }
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    if (this.pendingNavigationPageIndex === index) {
      this.clearPendingPageNavigation();
    }
  }

  onPageDrop(index: number, event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.clearPendingPageNavigation();
    this.commitPageMove();
  }

  private commitPageMove(): void {
    const from = this.dragPageIndex();
    const position = this.insertIndex();
    if (from !== null && position !== null) {
      const target = position > from ? position - 1 : position;
      if (target !== from) {
        this.reorderPages(from, target);
      }
    }
    this.onPageDragEnd();
  }

  onPageDragEnd(): void {
    this.dragPageIndex.set(null);
    this.dropPageIndex.set(null);
    this.insertIndex.set(null);
    this.clearPendingPageNavigation();
  }

  getPageLabel(page: IPage, index: number): string {
    const pageElement = this.structureService.getStructure()?.elements?.[page.name] as
      | Record<string, unknown>
      | undefined;
    const title = pageElement?.['title'];
    if (typeof title === 'string' && title.trim().length > 0) {
      return title;
    }
    const label = pageElement?.['label'];
    if (typeof label === 'string' && label.trim().length > 0) {
      return label;
    }
    if (String(page?.name ?? '').trim()) {
      return String(page.name).trim();
    }
    return `Page ${index + 1}`;
  }

  isActivePage(page: IPage): boolean {
    if (!this.isSinglePageBuilderMode()) {
      return false;
    }
    return String(this.activePageName() ?? '').trim() === String(page?.name ?? '').trim();
  }

  isFlashingPage(page: IPage): boolean {
    return String(this.flashPageName() ?? '').trim() === String(page?.name ?? '').trim();
  }

  /** Opens the page and selects it, so its settings show on the right. */
  onPageClick(page: IPage): void {
    if (this.isSinglePageBuilderMode()) {
      this.navigateToPage(page?.name ?? null);
    }
    const element = this.structureService.getElement(page?.name);
    if (element) {
      setTimeout(() => this.elementFocusService.setFocus(element));
    }
  }

  private reloadPages(): void {
    const structure = this.structureService.getStructure();
    this.pages.set([...(structure?.pages ?? [])]);
  }

  private isSinglePageBuilderMode(): boolean {
    return this.builderPluginContext.pageDisplayMode() === 'single';
  }

  private syncActivePage(): void {
    this.structureService.ensureBuilderActivePageName();
    this.activePageName.set(this.structureService.builderActivePageName());
  }

  private navigateToPage(pageName: string | null): void {
    this.structureService.setBuilderActivePageName(pageName);
    this.activePageName.set(this.structureService.builderActivePageName());
    this.eventService.onPageFocus.fire({ payload: this.activePageName() });
  }

  private schedulePageNavigation(index: number): void {
    const page = this.pages()[index];
    if (!page) {
      return;
    }
    if (this.pendingNavigationPageIndex === index) {
      return;
    }
    this.clearPendingPageNavigation();
    this.pendingNavigationPageIndex = index;
    this.pendingNavigationTimer = setTimeout(() => {
      this.triggerPageFlash(page.name);
      this.navigateToPage(page.name);
      this.pendingNavigationPageIndex = null;
      this.pendingNavigationTimer = null;
    }, 320);
  }

  private clearPendingPageNavigation(): void {
    if (this.pendingNavigationTimer) {
      clearTimeout(this.pendingNavigationTimer);
    }
    this.pendingNavigationTimer = null;
    this.pendingNavigationPageIndex = null;
  }

  private triggerPageFlash(pageName: string): void {
    this.flashPageName.set(pageName);
    setTimeout(() => {
      if (this.flashPageName() === pageName) {
        this.flashPageName.set(null);
      }
    }, 760);
  }

  private getNextPageName(): string {
    const usedNames = new Set(
      (this.structureService.getStructure()?.pages ?? []).map((p) => p.name),
    );
    let index = 1;
    while (usedNames.has(`page${index}`)) {
      index++;
    }
    return `page${index}`;
  }

  private collectElementRefs(rows: IPage['rows']): Set<string> {
    const refs = new Set<string>();
    // Called from the template on every render, so it must never throw: a row in a
    // panel's content can come without columns while a drop is being applied.
    const visitRows = (currentRows: IPage['rows'] | undefined): void => {
      (Array.isArray(currentRows) ? currentRows : []).forEach((row) => {
        (Array.isArray(row?.columns) ? row.columns : []).forEach((column) => {
          if (column?.elementRef) {
            refs.add(column.elementRef);
          }
          visitRows(column?.rows);
          const tabRows = column?.tabRows;
          if (tabRows && typeof tabRows === 'object') {
            Object.values(tabRows).forEach((nested) => visitRows(nested as IPage['rows']));
          }
        });
      });
    };
    visitRows(rows);
    return refs;
  }

  private notifyStructureChanged(): void {
    this.eventService.afterPropertyChanged.fire({
      payload: {
        key: '__pages',
        value: Date.now(),
        elementName: null,
      },
    });
  }

  private reorderPages(fromIndex: number, toIndex: number): void {
    const structure = this.structureService.getStructure();
    if (!structure?.pages) {
      return;
    }
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= structure.pages.length ||
      toIndex >= structure.pages.length
    ) {
      return;
    }
    const nextPages = [...structure.pages];
    const [movedPage] = nextPages.splice(fromIndex, 1);
    nextPages.splice(toIndex, 0, movedPage);
    structure.pages = nextPages;
    this.reloadPages();
    this.notifyStructureChanged();
  }
}
