import { Injectable, inject } from '@angular/core';
import {
  CreatorStructureService,
  DragAndDropService,
  ElementFocusService,
  EventService,
  IPage,
  pruneElementTranslations,
} from '@ngxviewbuilder/runtime';

/**
 * Duplicate and Delete asked from a selected page's own bar on the canvas. Lives with the
 * builder rather than the Pages footer, which only exists while its tab is open.
 */
@Injectable({
  providedIn: 'root',
})
export class BuilderPageActionsService {
  private eventService = inject(EventService);
  private structureService = inject(CreatorStructureService);
  private dragAndDropService = inject(DragAndDropService);
  private elementFocusService = inject(ElementFocusService);

  constructor() {
    this.eventService.onPageActionRequested.add((event) => {
      const pageName = String(event?.payload?.pageName ?? '').trim();
      if (!pageName) {
        return;
      }
      if (event.payload?.action === 'delete') {
        this.deletePage(pageName);
      } else {
        this.duplicatePage(pageName);
      }
    });
  }

  duplicatePage(pageName: string): void {
    const copyName = this.dragAndDropService.duplicatePage(pageName);
    if (!copyName) {
      return;
    }
    this.showPage(copyName);
    setTimeout(() => this.elementFocusService.setFocus(this.structureService.getElement(copyName)));
  }

  deletePage(pageName: string): void {
    const structure = this.structureService.getStructure();
    const index = structure?.pages?.findIndex((page) => page.name === pageName) ?? -1;
    if (!structure || index < 0) {
      return;
    }
    const [removed] = structure.pages.splice(index, 1);
    delete structure.elements?.[removed.name];
    this.collectRefs(removed.rows ?? []).forEach((name) => delete structure.elements?.[name]);
    pruneElementTranslations(structure.localization, structure.elements);
    this.eventService.onElementFocus.fire({ payload: null });
    this.showPage(structure.pages[Math.min(index, structure.pages.length - 1)]?.name ?? null);
  }

  private showPage(pageName: string | null): void {
    this.structureService.setBuilderActivePageName(pageName);
    this.eventService.afterPropertyChanged.fire({
      payload: { key: '__pages', value: Date.now(), elementName: null },
    });
    this.eventService.onPageFocus.fire({ payload: this.structureService.builderActivePageName() });
  }

  private collectRefs(rows: IPage['rows']): Set<string> {
    const refs = new Set<string>();
    const visit = (list: IPage['rows']): void =>
      (list ?? []).forEach((row) =>
        (row?.columns ?? []).forEach((column) => {
          if (column.elementRef) {
            refs.add(column.elementRef);
          }
          visit(column.rows ?? []);
          Object.values(column.tabRows ?? {}).forEach((tabRows) => visit(tabRows ?? []));
        }),
      );
    visit(rows);
    return refs;
  }
}
