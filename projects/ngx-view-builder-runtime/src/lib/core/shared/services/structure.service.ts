import { collectElementNames, nextNumberedName } from '../utils/element-naming';
import { pruneElementTranslations, renameElementTranslations } from '../utils/localization-keys';
import { inject, Injectable, signal } from '@angular/core';
import { EventEmitter } from '../events/event-emitter';
import { StructureModel } from '../models/structure/structure.model';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { RowModel } from '../models/structure/row.model';
import { ColumnModel } from '../models/structure/column.model';
import { ModelService } from './model.service';
import { DataService } from './data.service';
import { DynamicTableColumnModel } from '../models/elements/dynamic-table-column.model';
import { IElementChangedEvent, IElementChangingEvent } from '../interfaces/event.interface';
import { EXCLUDE_FROM_DATA_JSON_KEY } from '../datasets/data-json-elements.dataset';
import { isSingleObjectContainerType, isTemplateContainerType } from '../utils/template-container';

@Injectable({
  providedIn: 'root',
})
export class StructureService {
  private readonly skippedRuntimeKeys = new Set<string>([
    'dataService',
    'modelService',
    'onElementChanging',
    'onElementChanged',
    'onOptionChanged',
    'onDataSourceChanged',
    'afterDataSourceLoad',
    'parentElement',
    'structureService',
    '_structure',
    '_previewStructure',
    'onStructureChanged',
  ]);

  onElementChanging = new EventEmitter<IElementChangingEvent>();

  onElementChanged = new EventEmitter<IElementChangedEvent>();

  modelService = inject(ModelService);

  dataService = inject(DataService);

  _structure = signal<StructureModel>(null);

  private _previewStructure = signal<StructureModel>(null);

  /**
   * Bumped on every write to `flatModelMap` - an entry added, replaced or removed, or
   * the whole map swapped - so a cache derived from the map can tell it is still current
   * without walking it. On a large form the map has thousands of entries, and walking it
   * on every value change was a large part of loading the form.
   */
  modelMapVersion = 0;

  /**
   * Bumped when repeater rows are renumbered in place because a row above them was
   * deleted. The row models keep their identity and only their `dataPath` changes, so
   * a field drawn from one has nothing else telling it that its id, `<label for>` and
   * test ids now name another row; the field wrapper reads this to redraw them.
   */
  readonly rowPathsVersion = signal(0);

  notifyRowPathsChanged(): void {
    this.rowPathsVersion.update((version) => version + 1);
  }

  private trackedModelMap: Record<string, any> = this.trackModelMap({});

  get flatModelMap(): Record<string, any> {
    return this.trackedModelMap;
  }

  set flatModelMap(value: Record<string, any>) {
    this.trackedModelMap = this.trackModelMap(value);
    this.modelMapVersion++;
  }

  private static readonly modelMapOwners = new WeakMap<object, StructureService>();

  /**
   * Reads go straight to the map (no `get` trap); only writes are seen, to count them.
   */
  private trackModelMap(map: Record<string, any>): Record<string, any> {
    if (!map || typeof map !== 'object' || StructureService.modelMapOwners.get(map) === this) {
      return map;
    }
    const tracked = new Proxy(map, {
      set: (target, key, value) => {
        const written = Reflect.set(target, key, value);
        this.modelMapVersion++;
        return written;
      },
      deleteProperty: (target, key) => {
        const deleted = Reflect.deleteProperty(target, key);
        this.modelMapVersion++;
        return deleted;
      },
      defineProperty: (target, key, descriptor) => {
        const defined = Reflect.defineProperty(target, key, descriptor);
        this.modelMapVersion++;
        return defined;
      },
    });
    StructureService.modelMapOwners.set(tracked, this);
    return tracked;
  }

  setPreviewStructure(structureModel: StructureModel): void {
    this._previewStructure.set(structureModel);
  }

  setStructure(structureModel: StructureModel): void {
    this._structure.set(structureModel);
  }

  checkNameExist(newName: string): boolean {
    const structure = this._structure();
    if (structure.elements[newName]) {
      return true;
    }
    for (const page of structure.pages) {
      if (page.name === newName) {
        return true;
      }
    }
    return false;
  }

  getNextFreeColumnName(columns: Record<string, ElementBaseModel>): string {
    const existingNumbers = Object.keys(columns)
      .map((key) => {
        const match = key.match(/^column(\d+)$/);
        return match ? parseInt(match[1], 10) : null;
      })
      .filter((num): num is number => num !== null);
    if (existingNumbers.length === 0) return 'column1';
    const max = Math.max(...existingNumbers);
    for (let i = 1; i <= max + 1; i++) {
      if (!existingNumbers.includes(i)) {
        return `column${i}`;
      }
    }
    return `column${max + 1}`;
  }

  updateName(oldName: string, newName: string): void {
    const normalizedOldName = String(oldName ?? '').trim();
    const normalizedNewName = String(newName ?? '').trim();
    if (!normalizedOldName || !normalizedNewName || normalizedOldName === normalizedNewName) {
      return;
    }
    const structure = this._structure() as StructureModel;
    if (!structure) {
      return;
    }
    if (structure.elements?.[normalizedOldName]) {
      renameElementTranslations(structure.localization, normalizedOldName, normalizedNewName);
    }
    this.renameTopLevelElement(structure, normalizedOldName, normalizedNewName);
    this.renamePageName(structure, normalizedOldName, normalizedNewName);
    structure.pages.forEach((page) => {
      this.renameElementRefsInPages(page.rows, normalizedOldName, normalizedNewName);
    });
    this.renameNestedElementMapKeys(structure, normalizedOldName, normalizedNewName);
    this.replaceNameReferencesDeep(structure, normalizedOldName, normalizedNewName, new WeakSet());
    this.renameFlatModelMapPaths(normalizedOldName, normalizedNewName);
    this.dataService.renameObjectKeyDeep(normalizedOldName, normalizedNewName);
    this._structure.set(structure);
  }

  /**
   * Whether `name` is taken where an element would be defined: among the siblings in a
   * template container (`owner`), or among root elements and pages when there is none.
   * Children of a dynamic or object panel only need a name unique inside that panel.
   */
  checkNameExistIn(owner: ElementBaseModel | null | undefined, name: string): boolean {
    const template = owner && isTemplateContainerType(owner.type) ? owner.template : null;
    if (template && typeof template === 'object') {
      return Object.prototype.hasOwnProperty.call(template, name);
    }
    return this.checkNameExist(name);
  }

  /**
   * Renames a child of a template container without touching same-named children of other
   * containers: its template key, the layout rows of this container, the expressions inside
   * its template, the models built for it and its key in the container's data.
   */
  updateNameInTemplate(owner: ElementBaseModel, oldName: string, newName: string): void {
    const from = String(oldName ?? '').trim();
    const to = String(newName ?? '').trim();
    const template = owner?.template as Record<string, ElementBaseModel> | undefined;
    if (!from || !to || from === to || !template || !template[from] || template[to]) {
      return;
    }
    const structure = this._structure() as StructureModel;
    if (!structure) {
      return;
    }

    const element = template[from];
    const renamed: Record<string, ElementBaseModel> = {};
    Object.keys(template).forEach((key) => {
      renamed[key === from ? to : key] = template[key];
    });
    Object.keys(template).forEach((key) => delete template[key]);
    Object.assign(template, renamed);
    element.name = to;

    const ownerColumn = this.findOwnerColumn(structure, owner);
    if (ownerColumn) {
      this.renameRefsInScope(ownerColumn.rows ?? [], template, from, to);
      Object.values(ownerColumn.tabRows ?? {}).forEach((rows) =>
        this.renameRefsInScope(rows as RowModel[], template, from, to),
      );
    }
    this.replaceNameReferencesDeep(template, from, to, new WeakSet());

    const ownerPath = String(owner.dataPath ?? '').trim();
    if (ownerPath && this.flatModelMap) {
      const pattern = new RegExp(
        `^(${this.escapeRegExp(ownerPath)}(?:\\[\\d+\\])?\\.)${this.escapeRegExp(from)}(?=$|[.[])`,
      );
      const next: Record<string, any> = {};
      Object.keys(this.flatModelMap).forEach((path) => {
        const model = this.flatModelMap[path] as ElementBaseModel;
        const updatedPath = path.replace(pattern, `$1${to}`);
        if (updatedPath !== path && model && typeof model.dataPath === 'string') {
          model.dataPath = model.dataPath.replace(pattern, `$1${to}`);
          if (String(model.name ?? '').trim() === from) {
            model.name = to;
          }
        }
        next[updatedPath] = model;
      });
      this.flatModelMap = next;

      const value = this.dataService.getValue(ownerPath);
      const renameKey = (row: unknown): unknown => {
        if (!row || typeof row !== 'object' || Array.isArray(row) || !(from in (row as object))) {
          return row;
        }
        const { [from]: moved, ...rest } = row as Record<string, unknown>;
        return { ...rest, [to]: moved };
      };
      if (isSingleObjectContainerType(owner.type)) {
        void this.dataService.setValue(ownerPath, renameKey(value));
      } else if (Array.isArray(value)) {
        void this.dataService.setValue(ownerPath, value.map(renameKey));
      }
    }
    this._structure.set(structure);
  }

  /** The layout column of a template container, matched by identity so equal names elsewhere do not count. */
  private findOwnerColumn(structure: StructureModel, owner: ElementBaseModel): ColumnModel | null {
    const visit = (rows: RowModel[] | undefined, scope: Record<string, ElementBaseModel>): ColumnModel | null => {
      for (const row of rows ?? []) {
        for (const column of row?.columns ?? []) {
          const element = scope?.[column.elementRef];
          if (element === owner) {
            return column;
          }
          const childScope =
            element && isTemplateContainerType(element.type) && element.template
              ? (element.template as Record<string, ElementBaseModel>)
              : scope;
          const found =
            visit(column.rows, childScope) ??
            Object.values(column.tabRows ?? {}).reduce<ColumnModel | null>(
              (hit, tabRows) => hit ?? visit(tabRows as RowModel[], childScope),
              null,
            );
          if (found) {
            return found;
          }
        }
      }
      return null;
    };
    for (const page of structure.pages ?? []) {
      const found = visit(page.rows, structure.elements as Record<string, ElementBaseModel>);
      if (found) {
        return found;
      }
    }
    return null;
  }

  /** Renames layout refs that belong to `scope`, leaving nested template containers' own rows alone. */
  private renameRefsInScope(
    rows: RowModel[],
    scope: Record<string, ElementBaseModel>,
    from: string,
    to: string,
  ): void {
    (rows ?? []).forEach((row) => {
      (row?.columns ?? []).forEach((column) => {
        if (column.elementRef === from) {
          column.elementRef = to;
        }
        const element = scope[column.elementRef];
        if (element && isTemplateContainerType(element.type)) {
          return;
        }
        this.renameRefsInScope(column.rows ?? [], scope, from, to);
        Object.values(column.tabRows ?? {}).forEach((tabRows) =>
          this.renameRefsInScope(tabRows as RowModel[], scope, from, to),
        );
      });
    });
  }

  getStructure(): StructureModel {
    return this._structure();
  }

  getPreviewStructure(): StructureModel {
    return this._previewStructure();
  }

  /** Form data filtered to top-level field elements, ready to hand to a submit/complete event. */
  buildSubmitPayload(): Record<string, unknown> {
    const rawData = this.dataService.getData();
    if (!rawData || typeof rawData !== 'object') {
      return {};
    }
    const structure = this.getPreviewStructure() ?? this.getStructure();
    if (!structure?.elements) {
      return { ...(rawData as Record<string, unknown>) };
    }
    const allowedTopLevel = new Set<string>();
    Object.values(structure.elements).forEach((element: any) => {
      if (!element || typeof element !== 'object') return;
      const elementName = String(element.name ?? '').trim();
      const elementType = String(element.type ?? '')
        .trim()
        .toLowerCase();
      if (!elementName) return;
      if (
        elementType === 'page' ||
        elementType === 'panel' ||
        elementType === 'header' ||
        elementType === 'emptyblock'
      ) {
        return;
      }
      // Opt-out per field: the element still collects and validates its value,
      // it simply does not travel with the result.
      if (element[EXCLUDE_FROM_DATA_JSON_KEY]) {
        return;
      }
      allowedTopLevel.add(elementName);
    });
    // Runtime variables flagged "include in data JSON" project their value onto a
    // top-level data path that is not an element name, so without this they were
    // computed correctly and then filtered straight back out of the payload.
    this.collectProjectedVariableKeys(structure).forEach((key) => allowedTopLevel.add(key));
    const filtered: Record<string, unknown> = {};
    Object.keys(rawData as Record<string, unknown>).forEach((key) => {
      if (!allowedTopLevel.has(key)) return;
      filtered[key] = (rawData as Record<string, unknown>)[key];
    });
    return filtered;
  }

  private collectProjectedVariableKeys(structure: { settings?: unknown } | null): Set<string> {
    const keys = new Set<string>();
    const variables = (structure?.settings as { variables?: unknown } | undefined)?.variables;
    if (!Array.isArray(variables)) {
      return keys;
    }
    variables.forEach((variable) => {
      const definition = variable as Record<string, unknown> | null;
      if (!definition || !definition['includeInDataJson']) {
        return;
      }
      const targetPath = String(definition['targetPath'] ?? '').trim();
      const variableName = String(definition['name'] ?? '').trim();
      const projectedPath = targetPath || variableName;
      if (!projectedPath) {
        return;
      }
      // A nested target path such as `meta.total` lives under its root key.
      const rootKey = projectedPath.split(/[.[]/)[0]?.trim();
      if (rootKey) {
        keys.add(rootKey);
      }
    });
    return keys;
  }

  getElement(name: string): ElementBaseModel {
    const normalizedName = String(name ?? '').trim();
    if (!normalizedName) {
      return null;
    }
    const structure = this._structure();
    if (structure?.elements?.[normalizedName]) {
      return structure.elements[normalizedName] as ElementBaseModel;
    }
    const previewStructure = this._previewStructure();
    return (previewStructure?.elements?.[normalizedName] as ElementBaseModel) ?? null;
  }

  getPreviewElement(name: string): ElementBaseModel {
    const normalizedName = String(name ?? '').trim();
    if (!normalizedName) {
      return null;
    }
    const previewStructure = this._previewStructure();
    if (previewStructure?.elements?.[normalizedName]) {
      return previewStructure.elements[normalizedName] as ElementBaseModel;
    }
    const structure = this._structure();
    return (structure?.elements?.[normalizedName] as ElementBaseModel) ?? null;
  }

  getElementColumn(name: string): DynamicTableColumnModel {
    const nameList = name.split('.') as string[];
    const dynamicTable = this._structure().elements[nameList[0]];
    return null;
  }

  getByPath<T = any>(path: string): T | undefined {
    return path.split('.').reduce((current, part) => {
      if (current === undefined || current === null) return undefined;
      const arrayMatch = part.match(/^([^\[]+)\[(\d+)\]$/);
      if (arrayMatch) {
        const key = arrayMatch[1];
        const index = parseInt(arrayMatch[2], 10);
        return current[key]?.[index];
      }
      return current[part];
    }, this._structure().elements as any);
  }

  getObjectValue(object: ElementBaseModel, key: string): unknown {
    try {
      return object[key];
    } catch (error) {
      console.error('[Structure] Object does not have key: ', key);
    } finally {
      return object[key];
    }
  }

  removeFromElement(name: string): void {
    const normalizedName = String(name ?? '').trim();
    const structure = this.structure;
    if (!structure?.elements || !normalizedName) {
      return;
    }
    const removedNames = new Set<string>();
    if (structure.elements[normalizedName]) {
      this.collectNestedElementNames(structure.elements[normalizedName], removedNames);
      this.collectLayoutDescendantElementNames(normalizedName, removedNames);
      this.expandRemovedNamesWithNestedElements(removedNames, structure.elements);
      removedNames.add(normalizedName);
      delete structure.elements[normalizedName];
    }
    Object.values(structure.elements).forEach((element) => {
      this.removeNestedElementByName(element, normalizedName, removedNames);
    });
    if (removedNames.size === 0) {
      return;
    }
    this.expandRemovedNamesWithNestedElements(removedNames, structure.elements);
    removedNames.forEach((removedName) => {
      this.removeFromPage(removedName);
    });
    removedNames.forEach((removedName) => {
      if (structure.elements[removedName]) {
        delete structure.elements[removedName];
      }
      this.removeElementRuntimeData(removedName);
    });
    this.removeFromFlatModelMap(removedNames);
    pruneElementTranslations(structure.localization, structure.elements);
  }

  removeFromPage(name: string): void {
    const normalizedName = String(name ?? '').trim();
    if (!normalizedName) {
      return;
    }
    const removeFromRows = (rows: RowModel[]): boolean => {
      if (!Array.isArray(rows) || rows.length === 0) {
        return false;
      }
      let changed = false;
      for (let i = rows.length - 1; i >= 0; i--) {
        const row = rows[i];
        const columns = Array.isArray(row?.columns) ? row.columns : [];
        for (let columnIndex = columns.length - 1; columnIndex >= 0; columnIndex -= 1) {
          const column = columns[columnIndex];
          if (String(column?.elementRef ?? '').trim() === normalizedName) {
            columns.splice(columnIndex, 1);
            changed = true;
            continue;
          }
          if (column.rows && removeFromRows(column.rows)) {
            changed = true;
          }
          const tabRows = column.tabRows;
          if (tabRows && typeof tabRows === 'object') {
            Object.values(tabRows).forEach((rowsByTab) => {
              if (Array.isArray(rowsByTab) && removeFromRows(rowsByTab as RowModel[])) {
                changed = true;
              }
            });
          }
        }
        if (columns.length === 0) {
          rows.splice(i, 1);
          changed = true;
        }
      }
      return changed;
    };
    for (const page of this.structure.pages) {
      removeFromRows(page.rows);
    }
    const elements = this.structure?.elements;
    if (!elements || typeof elements !== 'object') {
      return;
    }
    Object.values(elements).forEach((element) => {
      this.removeElementRefFromHeaderCenter(element, normalizedName);
    });
  }

  getNextElementName(type?: string): string {
    // Named after the type with a number (text1, dynamicTable2), unique across the
    // whole view including panel templates and page names.
    const reserved = collectElementNames(this.structure?.elements as Record<string, unknown>);
    (this.structure?.pages ?? []).forEach((page) => reserved.add(String(page?.name ?? '')));
    return nextNumberedName(String(type ?? '').trim() || 'element', reserved);
  }

  onStructureChanged = new EventEmitter<StructureModel>();

  set structure(obj: StructureModel) {
    this._structure.set(obj);
    this.onStructureChanged.fire(obj);
  }

  get structure() {
    return this._structure();
  }

  get previewStructure() {
    return this._previewStructure();
  }

  refreshElementReference(elementName: string): ElementBaseModel | null {
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return null;
    }
    const structure = this.getStructure();
    if (!structure?.elements) {
      return null;
    }
    return this.refreshElementReferenceInMap(
      structure.elements as Record<string, ElementBaseModel>,
      normalizedName,
    );
  }

  /**
   * Refreshes this very element, found by identity or by its schema path. Names are only
   * unique within one template container, so a lookup by name could hand back the `city`
   * of a different panel.
   */
  refreshElementReferenceFor(element: ElementBaseModel | null | undefined): ElementBaseModel | null {
    if (!element || typeof element !== 'object') {
      return null;
    }
    const structure = this.getStructure();
    if (structure?.elements) {
      const refreshed = this.refreshExactElementInMap(
        structure.elements as Record<string, ElementBaseModel>,
        element,
      );
      if (refreshed) {
        return refreshed;
      }
    }
    return this.refreshElementReference(String(element.name ?? ''));
  }

  private refreshExactElementInMap(
    elementsMap: Record<string, ElementBaseModel>,
    target: ElementBaseModel,
  ): ElementBaseModel | null {
    const targetSchemaPath = String(target.schemaPath ?? '').trim();
    for (const mapKey of Object.keys(elementsMap ?? {})) {
      const element = elementsMap[mapKey] as ElementBaseModel;
      if (!element || typeof element !== 'object') {
        continue;
      }
      const sameSchemaPath =
        targetSchemaPath !== '' && String(element.schemaPath ?? '').trim() === targetSchemaPath;
      if (element === target || sameSchemaPath) {
        const refreshed = this.cloneWithPrototype(element);
        elementsMap[mapKey] = refreshed;
        this.rebindFlatMapModelReferences(element, refreshed);
        return refreshed;
      }
      const nestedTemplate = (element as any).template;
      if (nestedTemplate && typeof nestedTemplate === 'object') {
        const refreshedNested = this.refreshExactElementInMap(
          nestedTemplate as Record<string, ElementBaseModel>,
          target,
        );
        if (refreshedNested) {
          return refreshedNested;
        }
      }
    }
    return null;
  }

  refreshElementReferenceAcrossStructures(elementName: string): ElementBaseModel | null {
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return null;
    }

    let refreshed: ElementBaseModel | null = null;

    const previewStructure = this.getPreviewStructure();
    if (previewStructure?.elements) {
      refreshed =
        this.refreshElementReferenceInMap(
          previewStructure.elements as Record<string, ElementBaseModel>,
          normalizedName,
        ) ?? refreshed;
      this._previewStructure.set(previewStructure);
    }

    const structure = this.getStructure();
    if (structure?.elements) {
      refreshed =
        this.refreshElementReferenceInMap(
          structure.elements as Record<string, ElementBaseModel>,
          normalizedName,
        ) ?? refreshed;
      this._structure.set(structure);
    }

    return refreshed;
  }

  private collectNestedElementNames(element: any, output: Set<string>): void {
    if (!element || typeof element !== 'object') {
      return;
    }
    const elementName = String(element.name ?? '').trim();
    if (elementName) {
      output.add(elementName);
    }
    this.collectHeaderCenterRefs(element, output);
    if (element.template && typeof element.template === 'object') {
      Object.values(element.template).forEach((templateElement) => {
        this.collectNestedElementNames(templateElement, output);
      });
    }
    if (Array.isArray(element.columns)) {
      element.columns.forEach((column: any) => {
        this.collectNestedElementNames(column, output);
      });
    }
  }

  private collectLayoutDescendantElementNames(rootElementName: string, output: Set<string>): void {
    const normalizedRoot = String(rootElementName ?? '').trim();
    if (!normalizedRoot) {
      return;
    }
    // Not cached: this serves structure edits, which change the layout it reads.
    const index = new Map<string, Set<string>>();
    (this.structure?.pages ?? []).forEach((page) => {
      this.collectLayoutDescendantsFromRows(page?.rows ?? [], '', new Set<string>(), index);
    });
    index.get(normalizedRoot)?.forEach((name) => output.add(name));
  }

  /**
   * Names of every element nested inside `rootElementName`'s layout slot (rows/columns/tabRows),
   * at any depth. `ElementBaseModel.parentElement` is only populated for dynamicPanel/dynamicTable
   * repeater rows, so ordinary containers (panel, dialog, tabs, accordion, splitter) built from
   * rows/columns need this page-layout-tree walk instead. Falls back to the preview structure so
   * it also works for a deployed runtime consumer, which never populates the builder-only structure.
   *
   * The answer for every element is built in one walk and kept for the current burst
   * of work. Hiding elements asks this once per hidden element, and walking the whole
   * layout each time cost seconds on a form with a thousand fields. The layout does not
   * change inside one burst, and the index is dropped before the next task.
   */
  private layoutDescendantIndex: Map<string, Set<string>> | null = null;

  getLayoutDescendantElementNames(rootElementName: string): Set<string> {
    const normalizedRoot = String(rootElementName ?? '').trim();
    if (!normalizedRoot) {
      return new Set<string>();
    }
    if (!this.layoutDescendantIndex) {
      this.layoutDescendantIndex = this.buildLayoutDescendantIndex();
      setTimeout((): void => {
        this.layoutDescendantIndex = null;
      }, 0);
    }
    return new Set(this.layoutDescendantIndex.get(normalizedRoot) ?? []);
  }

  private buildLayoutDescendantIndex(): Map<string, Set<string>> {
    const index = new Map<string, Set<string>>();
    const pages = this._structure()?.pages ?? this._previewStructure()?.pages ?? [];
    pages.forEach((page) => {
      this.collectLayoutDescendantsFromRows(page?.rows ?? [], '', new Set<string>(), index);
    });
    return index;
  }

  /**
   * Walks the layout once: every name under a column is recorded as a descendant of each
   * enclosing element ref (`ancestors`), so one pass answers every element.
   */
  private collectLayoutDescendantsFromRows(
    rows: RowModel[],
    _unused: string,
    ancestors: Set<string>,
    index: Map<string, Set<string>>,
  ): void {
    if (!Array.isArray(rows) || rows.length === 0) {
      return;
    }
    rows.forEach((row) => {
      const columns = Array.isArray(row?.columns) ? row.columns : [];
      columns.forEach((column) => {
        const ref = String(column?.elementRef ?? '').trim();
        if (ref) {
          ancestors.forEach((ancestor) => {
            let set = index.get(ancestor);
            if (!set) {
              set = new Set<string>();
              index.set(ancestor, set);
            }
            set.add(ref);
          });
        }
        const nested = ref ? new Set([...ancestors, ref]) : ancestors;
        this.collectLayoutDescendantsFromRows(column?.rows ?? [], '', nested, index);
        this.collectLayoutDescendantsFromTabRows(column?.tabRows, '', nested, index);
      });
    });
  }

  private collectLayoutDescendantsFromTabRows(
    tabRows: Record<string, RowModel[]> | undefined,
    _unused: string,
    ancestors: Set<string>,
    index: Map<string, Set<string>>,
  ): void {
    if (!tabRows || typeof tabRows !== 'object') {
      return;
    }
    Object.keys(tabRows).forEach((tabKey) => {
      this.collectLayoutDescendantsFromRows(tabRows[tabKey] ?? [], '', ancestors, index);
    });
  }

  private collectElementRefsFromRows(rows: RowModel[], output: Set<string>): void {
    if (!Array.isArray(rows) || rows.length === 0) {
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
        this.collectElementRefsFromTabRows(column?.tabRows, output);
      });
    });
  }

  private collectElementRefsFromTabRows(
    tabRows: Record<string, RowModel[]> | undefined,
    output: Set<string>,
  ): void {
    if (!tabRows || typeof tabRows !== 'object') {
      return;
    }
    Object.keys(tabRows).forEach((tabKey) => {
      this.collectElementRefsFromRows(tabRows[tabKey] ?? [], output);
    });
  }

  private expandRemovedNamesWithNestedElements(
    removedNames: Set<string>,
    elementsMap: Record<string, any>,
  ): void {
    if (!removedNames.size || !elementsMap || typeof elementsMap !== 'object') {
      return;
    }
    const queue = Array.from(removedNames);
    while (queue.length > 0) {
      const currentName = String(queue.shift() ?? '').trim();
      if (!currentName) {
        continue;
      }
      const element = elementsMap[currentName];
      if (!element) {
        continue;
      }
      const nested = new Set<string>();
      this.collectNestedElementNames(element, nested);
      nested.forEach((nestedName) => {
        if (!nestedName || removedNames.has(nestedName)) {
          return;
        }
        removedNames.add(nestedName);
        queue.push(nestedName);
      });
    }
  }

  private refreshElementReferenceInMap(
    elementsMap: Record<string, ElementBaseModel>,
    elementName: string,
  ): ElementBaseModel | null {
    if (!elementsMap || typeof elementsMap !== 'object') {
      return null;
    }
    for (const mapKey of Object.keys(elementsMap)) {
      const element = elementsMap[mapKey] as ElementBaseModel;
      if (!element || typeof element !== 'object') {
        continue;
      }
      const normalizedElementName = String(element.name ?? '').trim();
      if (normalizedElementName === elementName) {
        const refreshed = this.cloneWithPrototype(element);
        elementsMap[mapKey] = refreshed;
        this.rebindFlatMapModelReferences(element, refreshed);
        return refreshed;
      }
      const nestedTemplate = (element as any).template;
      if (nestedTemplate && typeof nestedTemplate === 'object') {
        const refreshedNested = this.refreshElementReferenceInMap(
          nestedTemplate as Record<string, ElementBaseModel>,
          elementName,
        );
        if (refreshedNested) {
          return refreshedNested;
        }
      }
    }
    return null;
  }

  /**
   * Refreshes one repeater row model in place of the name-based structure refresh.
   *
   * A row of a dynamicPanel/dynamicTable shares its name - and, for row 0, its very
   * object - with the schema entry every other row is built from, so refreshing it
   * by name would hand one row's state to all of them. Only the row's own
   * `flatModelMap` entry is replaced, which is what makes the repeater hand a new
   * object to that row's element and re-render it.
   */
  refreshRowElementReference(element: ElementBaseModel): ElementBaseModel | null {
    const dataPath = String(element?.dataPath ?? '').trim();
    if (!dataPath || !this.flatModelMap || this.flatModelMap[dataPath] !== element) {
      return null;
    }
    const refreshed = this.cloneWithPrototype(element);
    this.flatModelMap[dataPath] = refreshed;
    return refreshed;
  }

  private cloneWithPrototype<T extends object>(source: T): T {
    return Object.assign(Object.create(Object.getPrototypeOf(source)), source);
  }

  private rebindFlatMapModelReferences(
    source: ElementBaseModel,
    replacement: ElementBaseModel,
  ): void {
    if (!source || !replacement || !this.flatModelMap) {
      return;
    }
    Object.keys(this.flatModelMap).forEach((path) => {
      if (this.flatModelMap[path] === source) {
        this.flatModelMap[path] = replacement;
      }
    });
  }

  private removeNestedElementByName(
    element: any,
    name: string,
    removedNames: Set<string>,
  ): boolean {
    if (!element || typeof element !== 'object') {
      return false;
    }
    let changed = false;
    if (element.template && typeof element.template === 'object') {
      Object.keys(element.template).forEach((key) => {
        const templateElement = element.template[key];
        const templateElementName = String(templateElement?.name ?? '').trim();
        if (key === name || templateElementName === name) {
          this.collectNestedElementNames(templateElement, removedNames);
          removedNames.add(name);
          delete element.template[key];
          changed = true;
          return;
        }
        if (this.removeNestedElementByName(templateElement, name, removedNames)) {
          changed = true;
        }
      });
    }
    if (Array.isArray(element.columns)) {
      const nextColumns: any[] = [];
      element.columns.forEach((column: any) => {
        const columnName = String(column?.name ?? '').trim();
        if (columnName === name) {
          this.collectNestedElementNames(column, removedNames);
          removedNames.add(name);
          changed = true;
          return;
        }
        if (this.removeNestedElementByName(column, name, removedNames)) {
          changed = true;
        }
        nextColumns.push(column);
      });
      element.columns = nextColumns;
    }
    return changed;
  }

  private collectHeaderCenterRefs(element: unknown, output: Set<string>): void {
    if (!element || typeof element !== 'object') {
      return;
    }
    const refs = (element as Record<string, unknown>)['headerCenterElements'];
    if (!Array.isArray(refs)) {
      return;
    }
    refs.forEach((entry) => {
      const normalized = String(entry ?? '').trim();
      if (normalized) {
        output.add(normalized);
      }
    });
  }

  private removeElementRefFromHeaderCenter(element: unknown, elementName: string): boolean {
    if (!element || typeof element !== 'object') {
      return false;
    }
    const target = element as Record<string, unknown>;
    const refs = target['headerCenterElements'];
    if (!Array.isArray(refs) || refs.length === 0) {
      return false;
    }
    const filtered = refs
      .map((entry) => String(entry ?? '').trim())
      .filter((entry) => entry && entry !== elementName);
    if (filtered.length === refs.length) {
      return false;
    }
    target['headerCenterElements'] = filtered;
    return true;
  }

  private removeElementRuntimeData(elementName: string): void {
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return;
    }
    this.dataService.removeValue(normalizedName);
    this.dataService.clearValue(`__form.${normalizedName}`);
    this.dataService.clearValue(`__table.${normalizedName}`);
    this.dataService.clearValue(`__listGrid.${normalizedName}`);
    this.dataService.clearValue(`__tabs.${normalizedName}`);
    this.dataService.clearValue(`__progressFlow.${normalizedName}`);
    this.dataService.clearValue(`__dialog.${normalizedName}`);
    this.dataService.clearValue(`__table.${normalizedName}.request`);
    this.dataService.clearValue(`__listGrid.${normalizedName}.request`);
  }

  private removeFromFlatModelMap(removedNames: Set<string>): void {
    if (!removedNames.size || !this.flatModelMap) {
      return;
    }
    const names = Array.from(removedNames);
    Object.keys(this.flatModelMap).forEach((path) => {
      const model = this.flatModelMap[path];
      const modelName = String(model?.name ?? '').trim();
      const shouldRemoveByName = modelName && removedNames.has(modelName);
      const shouldRemoveByPath = names.some(
        (name) => path === name || path.endsWith(`.${name}`) || path.includes(`].${name}`),
      );
      if (shouldRemoveByName || shouldRemoveByPath) {
        delete this.flatModelMap[path];
      }
    });
    Object.values(this.flatModelMap).forEach((model: any) => {
      if (!Array.isArray(model?.dependsOn)) {
        return;
      }
      model.dependsOn = model.dependsOn.filter(
        (dep: string) => !names.some((name) => dep === name || dep.endsWith(`.${name}`)),
      );
    });
  }

  private renameTopLevelElement(structure: StructureModel, oldName: string, newName: string): void {
    if (!structure?.elements?.[oldName]) {
      return;
    }
    structure.elements[newName] = structure.elements[oldName] as any;
    (structure.elements[newName] as any).name = newName;
    delete structure.elements[oldName];
  }

  private renamePageName(structure: StructureModel, oldName: string, newName: string): void {
    structure.pages.forEach((page) => {
      if (page.name === oldName) {
        page.name = newName;
      }
    });
  }

  private renameElementRefsInPages(rows: RowModel[], oldName: string, newName: string): void {
    if (!Array.isArray(rows) || rows.length === 0) {
      return;
    }
    rows.forEach((row) => {
      const columns = Array.isArray(row?.columns) ? row.columns : [];
      columns.forEach((column) => {
        if (column.elementRef === oldName) {
          column.elementRef = newName;
        }
        if (column.rows && column.rows.length > 0) {
          this.renameElementRefsInPages(column.rows, oldName, newName);
        }
        const tabRows = column.tabRows;
        if (tabRows && typeof tabRows === 'object') {
          Object.values(tabRows).forEach((rowsByTab) => {
            if (Array.isArray(rowsByTab) && rowsByTab.length > 0) {
              this.renameElementRefsInPages(rowsByTab as RowModel[], oldName, newName);
            }
          });
        }
      });
    });
  }

  private renameNestedElementMapKeys(
    value: unknown,
    oldName: string,
    newName: string,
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
      value.forEach((item) => this.renameNestedElementMapKeys(item, oldName, newName, visited));
      return;
    }
    const target = value as Record<string, unknown>;
    Object.keys(target).forEach((key) => {
      if (this.shouldSkipTraversalKey(key)) {
        return;
      }
      const child = target[key];
      if (key === oldName && this.isElementDefinition(child, oldName) && !target[newName]) {
        target[newName] = child;
        delete target[key];
      }
    });
    Object.values(target).forEach((child) => {
      this.renameNestedElementMapKeys(child, oldName, newName, visited);
    });
  }

  private isElementDefinition(value: unknown, oldName: string): boolean {
    if (!value || typeof value !== 'object') {
      return false;
    }
    const element = value as Record<string, unknown>;
    const name = String(element['name'] ?? '').trim();
    const hasType = typeof element['type'] === 'string';
    return hasType && name === oldName;
  }

  private replaceNameReferencesDeep(
    value: unknown,
    oldName: string,
    newName: string,
    visited: WeakSet<object>,
  ): void {
    if (!value || typeof value !== 'object') {
      return;
    }
    if (visited.has(value as object)) {
      return;
    }
    visited.add(value as object);
    if (Array.isArray(value)) {
      value.forEach((item) => this.replaceNameReferencesDeep(item, oldName, newName, visited));
      return;
    }
    const target = value as Record<string, unknown>;
    Object.keys(target).forEach((key) => {
      if (this.shouldSkipTraversalKey(key)) {
        return;
      }
      const entry = target[key];
      if (typeof entry === 'function') {
        return;
      }
      if (typeof entry === 'string') {
        target[key] = this.replaceNameInString(entry, oldName, newName);
        return;
      }
      this.replaceNameReferencesDeep(entry, oldName, newName, visited);
    });
  }

  private replaceNameInString(value: string, oldName: string, newName: string): string {
    const normalized = String(value ?? '');
    if (!normalized || !normalized.includes(oldName)) {
      return normalized;
    }
    if (normalized === oldName) {
      return newName;
    }
    const escapedOldName = this.escapeRegExp(oldName);
    const tokenRegex = new RegExp(
      `(^|[.\\[{(\\s,:'"=+\\-/*%!<>|&])${escapedOldName}(?=([.\\]}\\)\\s,:'"=+\\-/*%!<>|&]|$))`,
      'g',
    );
    return normalized.replace(tokenRegex, `$1${newName}`);
  }

  private renameFlatModelMapPaths(oldName: string, newName: string): void {
    if (!this.flatModelMap) {
      return;
    }
    const current = this.flatModelMap;
    const next: Record<string, any> = {};
    Object.keys(current).forEach((path) => {
      const model = current[path] as ElementBaseModel;
      this.renameModelRuntimeReferences(model, oldName, newName);
      const updatedPath = this.replacePathSegments(path, oldName, newName);
      next[updatedPath] = model;
    });
    this.flatModelMap = next;
  }

  private renameModelRuntimeReferences(
    model: ElementBaseModel,
    oldName: string,
    newName: string,
  ): void {
    if (!model || typeof model !== 'object') {
      return;
    }
    if (String(model.name ?? '').trim() === oldName) {
      model.name = newName;
    }
    if (typeof model.dataPath === 'string') {
      model.dataPath = this.replacePathSegments(model.dataPath, oldName, newName);
    }
    if (typeof model.schemaPath === 'string') {
      model.schemaPath = this.replacePathSegments(model.schemaPath, oldName, newName);
    }
    if (typeof model.templateElementParentDataPath === 'string') {
      model.templateElementParentDataPath = this.replacePathSegments(
        model.templateElementParentDataPath,
        oldName,
        newName,
      );
    }
    if (typeof model.parentName === 'string' && model.parentName === oldName) {
      model.parentName = newName;
    }
    if (Array.isArray(model.dependsOn)) {
      model.dependsOn = model.dependsOn.map((dependencyPath) =>
        this.replacePathSegments(String(dependencyPath ?? ''), oldName, newName),
      );
    }
  }

  private replacePathSegments(path: string, oldName: string, newName: string): string {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath || !normalizedPath.includes(oldName)) {
      return normalizedPath;
    }
    if (normalizedPath === oldName) {
      return newName;
    }
    const escapedOldName = this.escapeRegExp(oldName);
    const pathRegex = new RegExp(`(^|\\.|\\])${escapedOldName}(?=(\\.|\\[|$))`, 'g');
    return normalizedPath.replace(pathRegex, `$1${newName}`);
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private shouldSkipTraversalKey(key: string): boolean {
    return this.skippedRuntimeKeys.has(key);
  }
}
