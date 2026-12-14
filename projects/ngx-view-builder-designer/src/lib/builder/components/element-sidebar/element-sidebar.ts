import {
  Component,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { DraggableItem } from '../draggable-item/draggable-item';
import { ElementsService } from '@ngxviewbuilder/runtime';
import { IElementRef } from '@ngxviewbuilder/runtime';
import { SidebarTabsEnum } from '../../enums/sidebar-tabs.enum';
import { EventService } from '@ngxviewbuilder/runtime';
import { IBaseElement } from '@ngxviewbuilder/runtime';
import { IEvent } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { RowModel } from '@ngxviewbuilder/runtime';
import { ColumnModel } from '@ngxviewbuilder/runtime';
import { IconSvgService } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { UiTranslationService } from '@ngxviewbuilder/runtime';
import { createUuid } from '@ngxviewbuilder/runtime';
import { describeDragEvent, logDragDebug } from '@ngxviewbuilder/runtime';
import { cloneValue } from '@ngxviewbuilder/runtime';
import { DragAndDropService } from '@ngxviewbuilder/runtime';
import { ElementFocusService } from '@ngxviewbuilder/runtime';
import { collectElementNames, nextCopyName } from '@ngxviewbuilder/runtime';
import type { ITemplateDropTransfer } from '@ngxviewbuilder/runtime';
import { BuilderViewportService } from '../../services/builder-viewport.service';
import { BuilderPluginContextService } from '../../services/builder-plugin-context.service';
import { ensureFirstPage } from '../../utils/first-page';
import { BuilderSearchInput } from '../builder-search-input/builder-search-input';
import {
  ELEMENT_SIDEBAR_RUNTIME_SKIP_KEYS,
  SIDEBAR_COPIES_KEY,
  SIDEBAR_OPEN_NODES_KEY,
} from './element-sidebar.constants';
import { IStoredSidebarItem, TreeNode } from './element-sidebar.types';

/** Containers that take a new element as their last child when one is clicked in the library. */
const APPEND_INSIDE_TYPES = new Set<string>(['panel', 'emptyBlock', 'dynamicPanel', 'objectPanel']);

interface IAvailableElementSearchItem extends IElementRef {
  groupCode: string;
  groupLabel: string;
}

@Component({
  selector: 'element-sidebar',
  standalone: true,
  imports: [DraggableItem, NvbIcon, UiTranslatePipe, BuilderSearchInput],
  templateUrl: './element-sidebar.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './element-sidebar.scss',
})
export class ElementSidebar implements OnInit, OnDestroy {
  sidebarTabsEnum = SidebarTabsEnum;

  private elementsService = inject(ElementsService);

  private eventService = inject(EventService);

  private creatorStructureService = inject(CreatorStructureService);

  private iconSvgService = inject(IconSvgService);
  private uiTranslationService = inject(UiTranslationService);
  private dragAndDropService = inject(DragAndDropService);
  private elementFocusService = inject(ElementFocusService);
  /** Compact layout: nothing to drag onto, so a tap adds the element. */
  readonly viewport = inject(BuilderViewportService);
  private hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  builderPluginContext = inject(BuilderPluginContextService);

  private focusedElement: IBaseElement | null = null;

  private readonly runtimeSkipKeys = ELEMENT_SIDEBAR_RUNTIME_SKIP_KEYS;

  elementTreeRoots: TreeNode[] = [];

  copies: IStoredSidebarItem[] = [];

  elementSearchTerm = '';

  openNodes: Set<string> = new Set();

  private readonly onElementFocusHandler = (event: IEvent): void => {
    const payload = event?.payload as IBaseElement | null;
    if (!payload || typeof payload !== 'object') {
      this.focusedElement = null;
      return;
    }
    if (!String(payload.type ?? '').trim() || !String(payload.name ?? '').trim()) {
      this.focusedElement = null;
      return;
    }
    this.focusedElement = payload;
  };

  private readonly onElementRegistryChangedHandler = (): void => {
    this.rebuildElementTrees();
  };

  private readonly onSidebarSaveFocusedCopyRequestedHandler = (): void => {
    this.saveFocusedAsCopy();
  };

  private readonly onUiLanguageChangedHandler = (): void => {
    this.rebuildElementTrees();
  };
  private readonly pluginContextEffect = effect(() => {
    this.builderPluginContext.pluginTab();
    this.builderPluginContext.showCopiesLibrary();
    this.rebuildElementTrees();
  });

  ngOnInit(): void {
    const saved = localStorage.getItem(SIDEBAR_OPEN_NODES_KEY);
    if (saved) {
      try {
        const parsed: string[] = JSON.parse(saved);
        this.openNodes = new Set(parsed);
      } catch (error) {
        console.warn('[Sidebar] Failed to read sidebar state from localStorage.', error);
        this.setDefaultOpenNodes();
      }
    } else {
      this.setDefaultOpenNodes();
    }
    this.rebuildElementTrees();
    this.normalizeOpenRootNodes();
    this.copies = this.loadStoredItems(SIDEBAR_COPIES_KEY);
    this.eventService.onElementFocus.add(this.onElementFocusHandler);
    this.eventService.onDrop.add(this.onLibraryDropHandler);
    this.eventService.onSidebarSaveFocusedCopyRequested.add(
      this.onSidebarSaveFocusedCopyRequestedHandler,
    );
    this.eventService.onSidebarGroupsSetRequested.add(this.onLibraryItemsSetRequestedHandler);
    this.eventService.onSidebarTemplatesSetRequested.add(this.onLibraryItemsSetRequestedHandler);
    this.eventService.onSidebarGroupDeleteRequested.add(this.onLibraryItemDeleteRequestedHandler);
    this.elementsService.onRegistryChanged.add(this.onElementRegistryChangedHandler);
    this.uiTranslationService.onLanguageChanged.add(this.onUiLanguageChangedHandler);
  }

  ngOnDestroy(): void {
    this.saveOpenNodes();
    this.eventService.onElementFocus.remove(this.onElementFocusHandler);
    this.eventService.onDrop.remove(this.onLibraryDropHandler);
    this.eventService.onSidebarSaveFocusedCopyRequested.remove(
      this.onSidebarSaveFocusedCopyRequestedHandler,
    );
    this.eventService.onSidebarGroupsSetRequested.remove(this.onLibraryItemsSetRequestedHandler);
    this.eventService.onSidebarTemplatesSetRequested.remove(this.onLibraryItemsSetRequestedHandler);
    this.eventService.onSidebarGroupDeleteRequested.remove(
      this.onLibraryItemDeleteRequestedHandler,
    );
    this.elementsService.onRegistryChanged.remove(this.onElementRegistryChangedHandler);
    this.uiTranslationService.onLanguageChanged.remove(this.onUiLanguageChangedHandler);
  }

  onElementSearchInput(event: Event): void {
    const target = event?.target as HTMLInputElement | null;
    this.elementSearchTerm = String(target?.value ?? '');
  }

  clearElementSearch(): void {
    this.elementSearchTerm = '';
  }

  getFilteredCopies(): IStoredSidebarItem[] {
    return this.filterLibraryItems(this.copies, this.elementSearchTerm);
  }

  hasElementSearchTerm(): boolean {
    return Boolean(this.elementSearchTerm.trim());
  }

  getFilteredAvailableElements(): IAvailableElementSearchItem[] {
    const normalizedTerm = this.normalizeSearchTerm(this.elementSearchTerm);
    if (!normalizedTerm) {
      return [];
    }
    const allowedGroups = this.builderPluginContext.allowedGroupCodes();
    const allowedTypes = this.builderPluginContext.allowedElementTypes();
    return (this.elementsService.getElementGroups() ?? [])
      .filter((group) => {
        const code = String(group.code ?? '').trim();
        return !allowedGroups || allowedGroups.has(code);
      })
      .flatMap((group) => {
        const groupCode = String(group.code ?? '').trim();
        const groupLabel = this.translateGroupLabel(groupCode, String(group.label ?? '').trim());
        return this.elementsService
          .getElementsByGroup(groupCode)
          .filter((element) => {
            const type = String(element.type ?? '').trim();
            return (
              type &&
              (!allowedTypes || allowedTypes.has(type)) &&
              !Boolean((element as Record<string, unknown>)['hiddenInPicker'])
            );
          })
          .map((element) => ({
            ...element,
            label: this.translateElementLabel(
              String(element.type ?? '').trim(),
              String(element.label ?? '').trim(),
            ),
            groupCode,
            groupLabel,
          }))
          .filter((element) => {
            const label = this.normalizeSearchTerm(element.label);
            const type = this.normalizeSearchTerm(element.type);
            const groupText = this.normalizeSearchTerm(element.groupLabel);
            return (
              label.includes(normalizedTerm) ||
              type.includes(normalizedTerm) ||
              groupText.includes(normalizedTerm)
            );
          });
      })
      .slice(0, 48);
  }

  toggleNode(code: string): void {
    const normalizedCode = String(code ?? '').trim();
    if (!normalizedCode) {
      return;
    }

    if (this.openNodes.has(normalizedCode)) {
      this.openNodes.delete(normalizedCode);
    } else {
      if (this.isRootNodeCode(normalizedCode)) {
        this.getRootNodeCodes().forEach((rootCode) => this.openNodes.delete(rootCode));
      }
      this.openNodes.add(normalizedCode);
    }
    this.saveOpenNodes();
  }

  isOpen(code: string): boolean {
    return this.openNodes.has(code);
  }

  canStoreFocusedElement(): boolean {
    return Boolean(this.focusedElement);
  }

  canStoreFocusedAsCopy(): boolean {
    return Boolean(this.focusedElement);
  }

  saveFocusedAsCopy(): void {
    this.saveFocusedElementToLibrary();
  }

  addCopiedPage(item: IStoredSidebarItem): void {
    if (
      !item ||
      String(item.type ?? '')
        .trim()
        .toLowerCase() !== 'page'
    ) {
      return;
    }
    const structure = this.creatorStructureService.getStructure();
    if (!structure) {
      return;
    }
    if (!Array.isArray(structure.pages)) {
      structure.pages = [];
    }
    if (!structure.elements || typeof structure.elements !== 'object') {
      structure.elements = {};
    }
    const rootOldName = String(item.element?.name ?? '').trim();
    if (!rootOldName) {
      return;
    }
    const hasSegmentElements =
      item.segmentElements &&
      typeof item.segmentElements === 'object' &&
      Object.keys(item.segmentElements).length > 0;
    const segmentMap = this.clonePlainValue(
      hasSegmentElements ? item.segmentElements : { [rootOldName]: item.element },
    ) as Record<string, Partial<IBaseElement>>;
    if (!segmentMap[rootOldName]) {
      segmentMap[rootOldName] = this.clonePlainValue(item.element);
    }
    const oldNames = Object.keys(segmentMap);
    if (oldNames.length === 0) {
      return;
    }
    const reservedNames = collectElementNames(structure.elements as Record<string, unknown>);
    (structure.pages ?? []).forEach((page) => reservedNames.add(String(page?.name ?? '').trim()));
    const renameMap: Record<string, string> = {};
    oldNames.forEach((oldName) => {
      renameMap[oldName] = nextCopyName(oldName, reservedNames);
    });
    const remappedElements: Record<string, IBaseElement> = {};
    oldNames.forEach((oldName) => {
      const rawElement = this.clonePlainValue(segmentMap[oldName]) as Record<string, unknown>;
      this.replaceNameReferencesDeep(rawElement, renameMap);
      rawElement['name'] = renameMap[oldName];
      const type = String(rawElement['type'] ?? '').trim();
      if (!type) {
        return;
      }
      const oldLabel = String(rawElement['label'] ?? '').trim();
      if (!oldLabel || oldLabel === oldName) {
        rawElement['label'] = renameMap[oldName];
      }
      remappedElements[renameMap[oldName]] = rawElement as IBaseElement;
    });
    const rootNewName = renameMap[rootOldName];
    const remappedRoot = remappedElements[rootNewName];
    if (!rootNewName || !remappedRoot) {
      return;
    }
    if (
      String(remappedRoot.type ?? '')
        .trim()
        .toLowerCase() !== 'page'
    ) {
      return;
    }
    const sourceRows = Array.isArray(item.segmentRows) ? item.segmentRows : [];
    const remappedRows = this.remapRowsElementRefs(
      this.clonePlainValue(sourceRows as RowModel[]),
      renameMap,
    );
    structure.pages.push({
      name: rootNewName,
      rows: remappedRows,
    });
    structure.elements = {
      ...structure.elements,
      ...remappedElements,
    };
    this.eventService.afterPropertyChanged.fire({
      payload: {
        key: '__pages',
        value: Date.now(),
        elementName: null,
      },
    });
  }

  /**
   * Click or Enter on a library tile: the element goes after the selected one, inside it
   * when it is a container, or at the end of the page on screen when nothing is selected.
   */
  addElement(elementRef: IElementRef | ITemplateDropTransfer): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure || !elementRef) {
      return;
    }
    const focused = this.focusedElement;
    const focusedName = String(focused?.name ?? '').trim();
    const focusedType = String(focused?.type ?? '').trim();
    let inserted: IBaseElement | null = null;
    if (focusedName && focusedType !== 'page') {
      inserted = this.dragAndDropService.insertElement(
        elementRef,
        APPEND_INSIDE_TYPES.has(focusedType) ? { insideName: focusedName } : { afterName: focusedName },
      );
    }
    if (!inserted) {
      const pages = structure.pages ?? [];
      const activeName = String(this.creatorStructureService.builderActivePageName() ?? '').trim();
      let page =
        (focusedType === 'page' && pages.find((entry) => entry.name === focusedName)) ||
        pages.find((entry) => entry.name === activeName) ||
        pages[0];
      if (!page) {
        // An empty view: the click starts its first page, the same as a drop would.
        page = ensureFirstPage(structure);
        this.creatorStructureService.setBuilderActivePageName(page.name);
        this.eventService.afterPropertyChanged.fire({
          payload: { key: '__pages', value: Date.now(), elementName: null },
        });
        this.eventService.onPageFocus.fire({ payload: page.name });
      }
      if (!Array.isArray(page.rows)) {
        page.rows = [];
      }
      inserted = this.dragAndDropService.insertElement(elementRef, {
        rows: page.rows,
        parentElement: this.creatorStructureService.getElement(page.name),
      });
    }
    if (inserted) {
      this.selectAndReveal(inserted);
    }
  }

  /** Click on a saved copy: same placement as a library element, pages excepted. */
  addLibraryItem(item: IStoredSidebarItem): void {
    if (String(item?.type ?? '').trim().toLowerCase() === 'page') {
      this.addCopiedPage(item);
      return;
    }
    this.addElement({
      templateElement: item.element,
      segmentRows: item.segmentRows,
      segmentTabRows: item.segmentTabRows,
      segmentElements: item.segmentElements,
      source: 'copy',
    });
  }

  onTileKeydown(event: KeyboardEvent, elementRef: IElementRef): void {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    event.preventDefault();
    this.addElement(elementRef);
  }

  /** Selects a just-added element once the canvas has drawn it, and scrolls it into view. */
  private selectAndReveal(element: IBaseElement): void {
    setTimeout(() => {
      this.elementFocusService.setFocus(element);
      // The designer may live in a shadow root, so search from the root this sidebar is in.
      const root = this.hostRef.nativeElement.getRootNode() as Document | ShadowRoot;
      const box = root.querySelector?.(
        `[data-testid="builder-column-${CSS.escape(String(element.name))}"]`,
      );
      box?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  deleteCopy(id: string): void {
    this.copies = this.copies.filter((item) => item.id !== id);
    this.persistItems(SIDEBAR_COPIES_KEY, this.copies);
    // Tells the host (sidebarGroupDeleted), which owns the real storage.
    this.eventService.onSidebarGroupDeleted.fire({ payload: { code: id } });
  }

  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  /** api.loadSidebarGroups / saveSidebarGroup: the host hands library items in. */
  private readonly onLibraryItemsSetRequestedHandler = (event: {
    payload?: { templates?: unknown[]; replace?: boolean };
  }): void => {
    const incoming = (event?.payload?.templates ?? [])
      .map((item) => this.normalizeStoredItem(item))
      .filter((item): item is IStoredSidebarItem => item !== null);
    const incomingIds = new Set(incoming.map((item) => item.id));
    this.copies = event?.payload?.replace
      ? incoming
      : [...incoming, ...this.copies.filter((item) => !incomingIds.has(item.id))];
    this.persistItems(SIDEBAR_COPIES_KEY, this.copies);
    // Called from host code, outside any event the (zoneless) app would check after.
    this.changeDetectorRef.markForCheck();
  };

  /** api.deleteSidebarGroup: the host already knows, so no event goes back out. */
  private readonly onLibraryItemDeleteRequestedHandler = (event: {
    payload?: { code?: string };
  }): void => {
    const code = String(event?.payload?.code ?? '').trim();
    if (!code) {
      return;
    }
    this.copies = this.copies.filter((item) => item.id !== code);
    this.persistItems(SIDEBAR_COPIES_KEY, this.copies);
    this.changeDetectorRef.markForCheck();
  };

  /** Set while a tile from this sidebar is being dragged, until its drop or drag end. */
  private libraryDragActive = false;

  /**
   * An element dragged in from the library is selected once it lands, exactly like one
   * added with a double click, so its label can be typed right away.
   */
  private readonly onLibraryDropHandler = (event: { payload?: unknown }): void => {
    if (!this.libraryDragActive) {
      return;
    }
    this.libraryDragActive = false;
    const dropped = event?.payload as IBaseElement | null | undefined;
    if (dropped && typeof dropped === 'object' && dropped.name && dropped.type !== 'page') {
      this.selectAndReveal(dropped);
    }
  };

  onDragStart(event: DragEvent, elementRef: IElementRef): void {
    this.libraryDragActive = true;
    const elementDefinition = this.elementsService.getElementByType(elementRef?.type);
    const previewLabel =
      String(elementDefinition?.label ?? '').trim() ||
      String(elementRef?.label ?? '').trim() ||
      String(elementRef?.type ?? '').trim() ||
      'Element';
    const [preview, width] = this.createPreviewItem(
      previewLabel,
      elementRef.icon,
      elementRef.iconSvg,
    );
    const payload = JSON.stringify(elementRef);
    event.dataTransfer?.setDragImage(preview, width, 0);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'copyMove';
      event.dataTransfer.setData('application/json', payload);
      event.dataTransfer.setData('text/plain', payload);
      event.dataTransfer.setData('text', payload);
    }
    setTimeout(() => preview.remove(), 0);
    logDragDebug('sidebar', 'dragstart', {
      elementType: String(elementRef?.type ?? '').trim(),
      payload,
      ...describeDragEvent(event),
    });
    this.eventService.onDragStart.fire({ payload: elementRef });
  }

  onLibraryDragStart(event: DragEvent, item: IStoredSidebarItem): void {
    this.libraryDragActive = true;
    if (
      String(item?.type ?? '')
        .trim()
        .toLowerCase() === 'page'
    ) {
      event.preventDefault();
      return;
    }
    const elementDefinition = this.elementsService.getElementByType(item?.type);
    const previewLabel =
      String(item?.label ?? '').trim() ||
      String(elementDefinition?.label ?? '').trim() ||
      String(item?.type ?? '').trim() ||
      'Element';
    const [preview, width] = this.createPreviewItem(previewLabel, item.icon, item.iconSvg);
    const payload = JSON.stringify({
      templateElement: item.element,
      segmentRows: item.segmentRows,
      segmentTabRows: item.segmentTabRows,
      segmentElements: item.segmentElements,
      source: 'copy',
    });
    event.dataTransfer?.setDragImage(preview, width, 0);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'copyMove';
      event.dataTransfer.setData('application/json', payload);
      event.dataTransfer.setData('text/plain', payload);
    }
    setTimeout(() => preview.remove(), 0);
    this.eventService.onDragStart.fire({ payload: item.element });
  }

  onDragEnd(): void {
    // dragend follows the drop, so a drag that ended outside the canvas cannot leave the
    // flag behind for a later move of an element already on the canvas.
    setTimeout(() => (this.libraryDragActive = false));
    this.eventService.onDragEnd.fire({ payload: null });
  }

  private setDefaultOpenNodes(): void {
    this.openNodes = new Set([SidebarTabsEnum.ELEMENTS]);
  }

  private normalizeOpenRootNodes(): void {
    const rootCodes = this.getRootNodeCodes();
    const openRootCodes = Array.from(rootCodes).filter((rootCode) => this.openNodes.has(rootCode));
    if (openRootCodes.length <= 1) {
      return;
    }
    const preferredRoot = openRootCodes.includes(SidebarTabsEnum.ELEMENTS)
      ? SidebarTabsEnum.ELEMENTS
      : openRootCodes[0];
    openRootCodes.forEach((rootCode) => {
      if (rootCode !== preferredRoot) {
        this.openNodes.delete(rootCode);
      }
    });
    this.saveOpenNodes();
  }

  private isRootNodeCode(code: string): boolean {
    return this.getRootNodeCodes().has(String(code ?? '').trim());
  }

  private getRootNodeCodes(): Set<string> {
    const rootCodes = new Set<string>(
      this.elementTreeRoots.map((root) => String(root?.code ?? '').trim()).filter(Boolean),
    );
    if (this.builderPluginContext.showCopiesLibrary()) {
      rootCodes.add(SidebarTabsEnum.COPIES);
    }
    return rootCodes;
  }

  private saveOpenNodes(): void {
    try {
      const array = Array.from(this.openNodes);
      localStorage.setItem(SIDEBAR_OPEN_NODES_KEY, JSON.stringify(array));
    } catch (error) {
      console.warn('[Sidebar] Failed to save sidebar state to localStorage.', error);
    }
  }

  private saveFocusedElementToLibrary(): void {
    if (!this.focusedElement) {
      return;
    }
    const snapshot = this.createSerializableSnapshot(this.focusedElement);
    const type = String(snapshot?.type ?? '').trim();
    const name = String(snapshot?.name ?? '').trim();
    if (!type || !name) {
      return;
    }
    const segmentSnapshot = this.createLayoutSegmentSnapshot(name, snapshot);
    const label = this.resolveLibraryItemLabel(snapshot);
    const icon = this.resolveIconByType(type);
    const iconSvg = this.resolveIconSvgByType(type);
    const item: IStoredSidebarItem = {
      id: createUuid(),
      label,
      type,
      icon,
      iconSvg,
      element: snapshot,
      segmentRows: segmentSnapshot.rows,
      segmentTabRows: segmentSnapshot.tabRows,
      segmentElements: segmentSnapshot.elements,
      createdAt: new Date().toISOString(),
    };
    this.copies = [item, ...this.copies];
    this.persistItems(SIDEBAR_COPIES_KEY, this.copies);
    // Tells the host (sidebarGroupSaved), which owns the real storage.
    this.eventService.onSidebarTemplateSaved.fire({ payload: item });
  }

  private createLayoutSegmentSnapshot(
    rootElementName: string,
    rootSnapshot: Partial<IBaseElement>,
  ): {
    rows: RowModel[];

    tabRows?: Record<string, RowModel[]>;

    elements: Record<string, Partial<IBaseElement>>;
  } {
    const structure = this.creatorStructureService.getStructure();
    const pages = structure?.pages ?? [];
    if (
      String(rootSnapshot?.type ?? '')
        .trim()
        .toLowerCase() === 'page'
    ) {
      const rootPage = pages.find(
        (page) => String(page?.name ?? '').trim() === String(rootElementName ?? '').trim(),
      );
      const rows = this.clonePlainValue(Array.isArray(rootPage?.rows) ? rootPage.rows : []);
      const referencedNames = new Set<string>([rootElementName]);
      this.collectElementRefsFromRows(rows, referencedNames);
      const elementSnapshots: Record<string, Partial<IBaseElement>> = {};
      referencedNames.forEach((name) => {
        if (name === rootElementName) {
          elementSnapshots[name] = this.clonePlainValue(rootSnapshot);
          return;
        }
        const element = structure?.elements?.[name];
        if (!element) {
          return;
        }
        elementSnapshots[name] = this.createSerializableSnapshot(element);
      });
      return {
        rows,
        elements: elementSnapshots,
      };
    }
    const rootColumn = this.findColumnByElementRefInRows(
      pages.flatMap((page) => page?.rows ?? []),
      rootElementName,
    );
    const rows = this.clonePlainValue(Array.isArray(rootColumn?.rows) ? rootColumn.rows : []);
    const tabRows =
      rootColumn?.tabRows && typeof rootColumn.tabRows === 'object'
        ? this.clonePlainValue(rootColumn.tabRows)
        : undefined;
    const referencedNames = new Set<string>([rootElementName]);
    this.collectElementRefsFromRows(rows, referencedNames);
    if (tabRows) {
      Object.keys(tabRows).forEach((tabKey) => {
        this.collectElementRefsFromRows(tabRows[tabKey] ?? [], referencedNames);
      });
    }
    const elementSnapshots: Record<string, Partial<IBaseElement>> = {};
    referencedNames.forEach((name) => {
      if (name === rootElementName) {
        elementSnapshots[name] = this.clonePlainValue(rootSnapshot);
        return;
      }
      const element = structure?.elements?.[name];
      if (!element) {
        return;
      }
      elementSnapshots[name] = this.createSerializableSnapshot(element);
    });
    return {
      rows,
      tabRows,
      elements: elementSnapshots,
    };
  }

  private findColumnByElementRefInRows(rows: RowModel[], elementRef: string): ColumnModel | null {
    if (!Array.isArray(rows) || !elementRef) {
      return null;
    }
    for (const row of rows) {
      const columns = Array.isArray(row?.columns) ? row.columns : [];
      for (const column of columns) {
        if (String(column?.elementRef ?? '').trim() === elementRef) {
          return column as ColumnModel;
        }
        const inRows = this.findColumnByElementRefInRows(column?.rows ?? [], elementRef);
        if (inRows) {
          return inRows;
        }
        const tabRows = column?.tabRows;
        if (tabRows && typeof tabRows === 'object') {
          for (const tabKey of Object.keys(tabRows)) {
            const inTabRows = this.findColumnByElementRefInRows(tabRows[tabKey] ?? [], elementRef);
            if (inTabRows) {
              return inTabRows;
            }
          }
        }
      }
    }
    return null;
  }

  private collectElementRefsFromRows(rows: RowModel[], output: Set<string>): void {
    if (!Array.isArray(rows)) {
      return;
    }
    rows.forEach((row) => {
      const columns = Array.isArray(row?.columns) ? row.columns : [];
      columns.forEach((column) => {
        const elementRef = String(column?.elementRef ?? '').trim();
        if (elementRef) {
          output.add(elementRef);
        }
        this.collectElementRefsFromRows(column?.rows ?? [], output);
        const tabRows = column?.tabRows;
        if (tabRows && typeof tabRows === 'object') {
          Object.keys(tabRows).forEach((tabKey) => {
            this.collectElementRefsFromRows(tabRows[tabKey] ?? [], output);
          });
        }
      });
    });
  }

  private remapRowsElementRefs(rows: RowModel[], renameMap: Record<string, string>): RowModel[] {
    return (rows ?? []).map((row) => {
      const clonedRow = row as RowModel;
      const columns = Array.isArray(clonedRow.columns) ? clonedRow.columns : [];
      clonedRow.columns = columns.map((column) => {
        const clonedColumn = column as ColumnModel;
        const currentRef = String(clonedColumn.elementRef ?? '').trim();
        if (currentRef && renameMap[currentRef]) {
          clonedColumn.elementRef = renameMap[currentRef];
        }
        clonedColumn.rows = this.remapRowsElementRefs(clonedColumn.rows ?? [], renameMap);
        const tabRows = clonedColumn.tabRows;
        if (tabRows && typeof tabRows === 'object') {
          clonedColumn.tabRows = Object.keys(tabRows).reduce(
            (accumulator: Record<string, RowModel[]>, tabKey: string) => {
              accumulator[tabKey] = this.remapRowsElementRefs(tabRows[tabKey] ?? [], renameMap);
              return accumulator;
            },
            {},
          );
        } else {
          clonedColumn.tabRows = undefined;
        }
        return clonedColumn;
      });
      return clonedRow;
    });
  }

  private replaceNameReferencesDeep(
    value: unknown,
    renameMap: Record<string, string>,
    visited: WeakSet<object> = new WeakSet(),
  ): void {
    if (!value || typeof value !== 'object') {
      return;
    }
    if (visited.has(value as object)) {
      return;
    }
    visited.add(value as object);
    if (Array.isArray(value)) {
      value.forEach((item) => this.replaceNameReferencesDeep(item, renameMap, visited));
      return;
    }
    const target = value as Record<string, unknown>;
    Object.keys(target).forEach((key) => {
      const entry = target[key];
      if (typeof entry === 'function') {
        return;
      }
      if (typeof entry === 'string') {
        target[key] = this.replaceNamesInString(entry, renameMap);
        return;
      }
      this.replaceNameReferencesDeep(entry, renameMap, visited);
    });
  }

  private replaceNamesInString(value: string, renameMap: Record<string, string>): string {
    return Object.keys(renameMap).reduce(
      (current, oldName) => {
        const newName = renameMap[oldName];
        if (!oldName || !newName || oldName === newName) {
          return current;
        }
        if (current === oldName) {
          return newName;
        }
        const escapedOldName = this.escapeRegExp(oldName);
        const tokenRegex = new RegExp(
          `(^|[.\\[{(\\s,:'"=+\\-/*%!<>|&])${escapedOldName}(?=([.\\]}\\)\\s,:'"=+\\-/*%!<>|&]|$))`,
          'g',
        );
        return current.replace(tokenRegex, `$1${newName}`);
      },
      String(value ?? ''),
    );
  }

  private resolveLibraryItemLabel(element: Partial<IBaseElement>): string {
    const label = String(element?.label ?? '').trim();
    if (label) {
      return label;
    }
    const name = String(element?.name ?? '').trim();
    if (name) {
      return name;
    }
    return String(element?.type ?? 'Elementas').trim() || 'Elementas';
  }

  private filterLibraryItems(
    items: IStoredSidebarItem[],
    searchTerm: string,
  ): IStoredSidebarItem[] {
    const normalizedTerm = this.normalizeSearchTerm(searchTerm);
    if (!normalizedTerm) {
      return items;
    }
    return (items ?? []).filter((item) => {
      const label = this.normalizeSearchTerm(item?.label);
      const type = this.normalizeSearchTerm(item?.type);
      return label.includes(normalizedTerm) || type.includes(normalizedTerm);
    });
  }

  private normalizeSearchTerm(value: unknown): string {
    return String(value ?? '')
      .trim()
      .toLowerCase();
  }

  private rebuildElementTrees(): void {
    this.elementTreeRoots = this.buildTreeRoots(
      this.elementsService.getElementGroups(),
      'elements',
      this.uiTranslationService.translate('sidebar.elements', 'Elements'),
      'widgets',
    );
    this.normalizeOpenRootNodes();
  }

  private buildTreeRoots(
    groups: Array<{
      code: string;

      label: string;
    }>,
    rootCode: string,
    rootLabel: string,
    rootIcon: string,
  ): TreeNode[] {
    const allowedGroups = this.builderPluginContext.allowedGroupCodes();
    const allowedTypes = this.builderPluginContext.allowedElementTypes();
    const children = (groups ?? [])
      .filter((group) => {
        const code = String(group.code ?? '').trim();
        return !allowedGroups || allowedGroups.has(code);
      })
      .map((group) => ({
        code: String(group.code ?? '').trim(),
        label: this.translateGroupLabel(
          String(group.code ?? '').trim(),
          String(group.label ?? '').trim(),
        ),
        elements: this.elementsService
          .getElementsByGroup(String(group.code ?? '').trim())
          .filter((element) => {
            const type = String(element.type ?? '').trim();
            return !allowedTypes || allowedTypes.has(type);
          })
          .filter(
            (element) =>
              Boolean(String(element.type ?? '').trim()) &&
              !Boolean((element as Record<string, unknown>)['hiddenInPicker']),
          )
          .map((element) => ({
            ...element,
            label: this.translateElementLabel(
              String(element.type ?? '').trim(),
              String(element.label ?? '').trim(),
            ),
          })),
      }))
      .filter(
        (group) =>
          group.code && group.label && Array.isArray(group.elements) && group.elements.length > 0,
      );
    if (children.length === 0) {
      return [];
    }
    return [
      {
        code: rootCode,
        label: rootLabel,
        icon: rootIcon,
        iconSvg: this.iconSvgService.getSvg(rootIcon),
        children,
      },
    ];
  }

  private resolveIconByType(type: string): string {
    return this.elementsService.getElementIcon(type, 'widgets');
  }

  private resolveIconSvgByType(type: string): string {
    return this.elementsService.getElementIconSvg(type, 'widgets');
  }

  private translateGroupLabel(code: string, fallback: string): string {
    return this.uiTranslationService.translate(`group.${code}`, fallback);
  }

  private translateElementLabel(type: string, fallback: string): string {
    return this.uiTranslationService.translate(`element.${type}`, fallback);
  }

  private loadStoredItems(storageKey: string): IStoredSidebarItem[] {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed
        .map((item) => this.normalizeStoredItem(item))
        .filter((item): item is IStoredSidebarItem => item !== null);
    } catch {
      return [];
    }
  }

  private persistItems(storageKey: string, items: IStoredSidebarItem[]): void {
    localStorage.setItem(storageKey, JSON.stringify(items));
  }

  private normalizeStoredItem(value: unknown): IStoredSidebarItem | null {
    if (!value || typeof value !== 'object') {
      return null;
    }
    const raw = value as Record<string, unknown>;
    const id = String(raw['id'] ?? '').trim();
    const type = String(raw['type'] ?? '').trim();
    const label = String(raw['label'] ?? '').trim();
    const icon = String(raw['icon'] ?? '').trim();
    const iconSvg = String(raw['iconSvg'] ?? '').trim();
    const createdAt = String(raw['createdAt'] ?? '').trim();
    const element = raw['element'];
    const segmentRows = raw['segmentRows'];
    const segmentTabRows = raw['segmentTabRows'];
    const segmentElements = raw['segmentElements'];
    if (!id || !type || !label || !element || typeof element !== 'object') {
      return null;
    }
    // Items the host stored itself may come back without the icon fields.
    const resolvedIcon = icon || this.resolveIconByType(type);
    return {
      id,
      type,
      label,
      icon: resolvedIcon,
      iconSvg: iconSvg || this.iconSvgService.getSvg(resolvedIcon),
      element: element as Partial<IBaseElement>,
      segmentRows: Array.isArray(segmentRows) ? (segmentRows as RowModel[]) : undefined,
      segmentTabRows:
        segmentTabRows && typeof segmentTabRows === 'object'
          ? (segmentTabRows as Record<string, RowModel[]>)
          : undefined,
      segmentElements:
        segmentElements && typeof segmentElements === 'object'
          ? (segmentElements as Record<string, Partial<IBaseElement>>)
          : undefined,
      createdAt,
    };
  }

  private createSerializableSnapshot(element: IBaseElement): Partial<IBaseElement> {
    const visited = new WeakSet<object>();
    const clone = (value: unknown): unknown => {
      if (value === null || value === undefined) {
        return value;
      }
      if (typeof value === 'function') {
        return undefined;
      }
      if (Array.isArray(value)) {
        return value.map((item) => clone(item)).filter((item) => item !== undefined);
      }
      if (typeof value !== 'object') {
        return value;
      }
      if (visited.has(value as object)) {
        return undefined;
      }
      visited.add(value as object);
      const source = value as Record<string, unknown>;
      const output: Record<string, unknown> = {};
      Object.keys(source).forEach((key) => {
        if (this.runtimeSkipKeys.has(key)) {
          return;
        }
        const next = clone(source[key]);
        if (next !== undefined) {
          output[key] = next;
        }
      });
      return output;
    };
    return (clone(element) as Partial<IBaseElement>) ?? {};
  }

  private clonePlainValue<T>(value: T): T {
    return cloneValue(value);
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private createPreviewItem(label: string, icon: string, iconSvg?: string): [HTMLElement, number] {
    const backgroundColor = this.resolveThemeColor('--nvb-color-neutral-050', '#f8fafc');
    const borderColor = this.resolveThemeColor('--nvb-color-neutral-300', '#cbd5e1');
    const textColor = this.resolveThemeColor('--nvb-color-neutral-700', '#334155');
    const container = document.createElement('span');
    container.style.cssText = `
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      background: ${backgroundColor};
      border: 1px solid ${borderColor};
      border-radius: 8px;
      color: ${textColor};
      font-size: 12px;
      line-height: 1.25;
      cursor: grab;
      max-width: 360px;
      white-space: nowrap;
      position: fixed;
      left: -9999px;
      top: -9999px;
    `;
    const iconEl = document.createElement('span');
    iconEl.className = 'nvb-icon-svg';
    iconEl.style.display = 'inline-flex';
    iconEl.style.width = '18px';
    iconEl.style.height = '18px';
    iconEl.style.color = 'inherit';
    iconEl.style.flex = '0 0 auto';
    const previewIconSvg = String(iconSvg ?? '').trim() || this.iconSvgService.getSvg(icon);
    if (previewIconSvg) {
      const iconContentEl = document.createElement('span');
      iconContentEl.className = 'nvb-icon-svg__content';
      iconContentEl.insertAdjacentHTML('afterbegin', previewIconSvg);
      iconEl.appendChild(iconContentEl);
    } else {
      iconEl.textContent = icon;
    }
    const labelEl = document.createElement('span');
    labelEl.style.overflow = 'hidden';
    labelEl.style.textOverflow = 'ellipsis';
    labelEl.textContent = String(label ?? '').trim() || 'Element';
    container.append(iconEl, labelEl);
    document.body.appendChild(container);
    const rect = container.getBoundingClientRect();
    return [container, rect.width / 2];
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
}
