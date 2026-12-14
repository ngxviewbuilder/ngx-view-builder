import { Injectable } from '@angular/core';
import {
  IBaseElement,
  IColumn,
  IRow,
  ISettings,
  IStructure,
} from '../interfaces/structure.interface';
import { INgxViewBuilderFragmentDefinition } from '../interfaces/ngx-view-builder-platform.interface';
import { cloneValue } from '../utils/value-utils';

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderFragmentService {
  private registeredFragments = new Map<string, INgxViewBuilderFragmentDefinition>();

  registerFragments(fragments: INgxViewBuilderFragmentDefinition[] | null | undefined): void {
    if (!Array.isArray(fragments) || fragments.length === 0) {
      return;
    }
    fragments.forEach((fragment) => {
      const name = String(fragment?.name ?? '').trim();
      if (!name || !Array.isArray(fragment.rows)) {
        return;
      }
      this.registeredFragments.set(name, cloneValue(fragment));
    });
  }

  resolveStructure(structure: IStructure): IStructure {
    const cloned = cloneValue(structure);
    const fragmentRegistry = this.buildFragmentRegistry(cloned);
    const expandedElements = cloned.elements ?? {};

    cloned.pages = this.resolveRows(
      cloned.pages ?? [],
      fragmentRegistry,
      expandedElements,
      cloned,
    );
    if (fragmentRegistry.size > 0) {
      cloned.settings = {
        ...(cloned.settings ?? {}),
        fragments: Array.from(fragmentRegistry.values()).map((fragment) => cloneValue(fragment)),
      } as ISettings;
    }
    cloned.elements = expandedElements;
    return cloned;
  }

  private buildFragmentRegistry(structure: IStructure): Map<string, INgxViewBuilderFragmentDefinition> {
    const fragmentRegistry = new Map<string, INgxViewBuilderFragmentDefinition>();
    this.registeredFragments.forEach((value, key) => {
      fragmentRegistry.set(key, cloneValue(value));
    });
    (structure.settings?.fragments ?? []).forEach((fragment) => {
      const name = String(fragment?.name ?? '').trim();
      if (!name || !Array.isArray(fragment.rows)) {
        return;
      }
      fragmentRegistry.set(name, cloneValue(fragment));
    });
    return fragmentRegistry;
  }

  private resolveRows(
    pages: Array<{ name: string; rows: IRow[] }>,
    fragments: Map<string, INgxViewBuilderFragmentDefinition>,
    elements: Record<string, IBaseElement>,
    structure: IStructure,
  ): Array<{ name: string; rows: IRow[] }> {
    return pages.map((page, pageIndex) => ({
      ...page,
      rows: this.resolveRowCollection(
        page.rows ?? [],
        fragments,
        elements,
        `page${pageIndex}`,
        structure,
      ),
    }));
  }

  private resolveRowCollection(
    rows: IRow[],
    fragments: Map<string, INgxViewBuilderFragmentDefinition>,
    elements: Record<string, IBaseElement>,
    scopeKey: string,
    structure: IStructure,
  ): IRow[] {
    return rows.map((row, rowIndex) => ({
      ...row,
      columns: (row.columns ?? []).map((column, columnIndex) =>
        this.resolveColumn(
          column,
          fragments,
          elements,
          `${scopeKey}.row${rowIndex}.col${columnIndex}`,
          structure,
        ),
      ),
    }));
  }

  private resolveColumn(
    column: IColumn,
    fragments: Map<string, INgxViewBuilderFragmentDefinition>,
    elements: Record<string, IBaseElement>,
    scopeKey: string,
    structure: IStructure,
  ): IColumn {
    const nextColumn: IColumn = cloneValue(column);
    if (Array.isArray(nextColumn.rows) && nextColumn.rows.length > 0) {
      nextColumn.rows = this.resolveRowCollection(
        nextColumn.rows,
        fragments,
        elements,
        `${scopeKey}.rows`,
        structure,
      );
    }
    if (nextColumn.tabRows && typeof nextColumn.tabRows === 'object') {
      const nextTabRows: Record<string, IRow[]> = {};
      Object.keys(nextColumn.tabRows).forEach((key) => {
        nextTabRows[key] = this.resolveRowCollection(
          nextColumn.tabRows?.[key] ?? [],
          fragments,
          elements,
          `${scopeKey}.tab.${key}`,
          structure,
        );
      });
      nextColumn.tabRows = nextTabRows;
    }

    const fragmentName = String(nextColumn.fragmentRef ?? '').trim();
    if (!fragmentName) {
      return nextColumn;
    }
    const fragment = fragments.get(fragmentName);
    if (!fragment) {
      return nextColumn;
    }
    const bindings = nextColumn.fragmentBindings ?? {};
    const aliasMap = this.materializeFragmentElements(fragment, elements, scopeKey, bindings);
    const fragmentRows = this.rewriteFragmentRows(fragment.rows ?? [], aliasMap, bindings);
    const resolvedFragmentRows = this.resolveRowCollection(
      fragmentRows,
      fragments,
      elements,
      `${scopeKey}.fragment.${fragmentName}`,
      structure,
    );
    nextColumn.rows =
      nextColumn.fragmentMode === 'append'
        ? [...(nextColumn.rows ?? []), ...resolvedFragmentRows]
        : resolvedFragmentRows;
    delete nextColumn.fragmentRef;
    delete nextColumn.fragmentBindings;
    delete nextColumn.fragmentMode;
    return nextColumn;
  }

  private materializeFragmentElements(
    fragment: INgxViewBuilderFragmentDefinition,
    elements: Record<string, IBaseElement>,
    scopeKey: string,
    bindings: Record<string, string>,
  ): Record<string, string> {
    const sourceElements = fragment.elements ?? {};
    const aliasMap: Record<string, string> = {};
    Object.keys(sourceElements).forEach((name) => {
      const element = sourceElements[name];
      const normalizedName = String(name ?? '').trim();
      if (!normalizedName || !element || typeof element !== 'object') {
        return;
      }
      const generatedName = `${normalizedName}__${this.slugify(scopeKey)}`;
      aliasMap[normalizedName] = generatedName;
      elements[generatedName] = this.applyFragmentBindings(
        cloneValue({
          ...element,
          name: generatedName,
        }),
        bindings,
      ) as IBaseElement;
    });
    return aliasMap;
  }

  private rewriteFragmentRows(
    rows: unknown[],
    aliasMap: Record<string, string>,
    bindings: Record<string, string>,
  ): IRow[] {
    const boundRows = this.applyFragmentBindings(cloneValue(rows), bindings) as IRow[];
    return boundRows.map((row: IRow) => ({
      ...row,
      columns: (row.columns ?? []).map((column) => this.rewriteFragmentColumn(column, aliasMap)),
    }));
  }

  private rewriteFragmentColumn(column: IColumn, aliasMap: Record<string, string>): IColumn {
    const nextColumn = cloneValue(column);
    const normalizedRef = String(nextColumn.elementRef ?? '').trim();
    if (normalizedRef && aliasMap[normalizedRef]) {
      nextColumn.elementRef = aliasMap[normalizedRef];
    }
    if (Array.isArray(nextColumn.rows) && nextColumn.rows.length > 0) {
      nextColumn.rows = nextColumn.rows.map((row) => ({
        ...row,
        columns: (row.columns ?? []).map((nestedColumn) =>
          this.rewriteFragmentColumn(nestedColumn, aliasMap),
        ),
      }));
    }
    if (nextColumn.tabRows && typeof nextColumn.tabRows === 'object') {
      const nextTabRows: Record<string, IRow[]> = {};
      Object.keys(nextColumn.tabRows).forEach((key) => {
        nextTabRows[key] = (nextColumn.tabRows?.[key] ?? []).map((row) => ({
          ...row,
          columns: (row.columns ?? []).map((nestedColumn) =>
            this.rewriteFragmentColumn(nestedColumn, aliasMap),
          ),
        }));
      });
      nextColumn.tabRows = nextTabRows;
    }
    return nextColumn;
  }

  private applyFragmentBindings<T>(value: T, bindings: Record<string, string>): T {
    if (!bindings || Object.keys(bindings).length === 0) {
      return value;
    }
    return this.deepMap(value, (input) => {
      if (typeof input !== 'string') {
        return input;
      }
      return input.replace(/\{\{\s*fragment\.([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, key: string) => {
        return String(bindings[key] ?? '');
      });
    });
  }

  private deepMap<T>(value: T, mapper: (value: unknown) => unknown): T {
    if (Array.isArray(value)) {
      return value.map((item) => this.deepMap(item, mapper)) as T;
    }
    if (!value || typeof value !== 'object') {
      return mapper(value) as T;
    }
    const output: Record<string, unknown> = {};
    Object.keys(value as Record<string, unknown>).forEach((key) => {
      output[key] = this.deepMap((value as Record<string, unknown>)[key], mapper);
    });
    return output as T;
  }

  private slugify(value: string): string {
    return String(value ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
  }
}
