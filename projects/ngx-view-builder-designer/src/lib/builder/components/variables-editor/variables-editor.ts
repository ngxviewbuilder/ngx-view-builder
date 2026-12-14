import { builderTestId } from '../../utils/builder-test-id';
import {
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { get } from 'lodash-es';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import {
  IRuntimeVariableDefinition,
  RuntimeVariableSourceType,
} from '@ngxviewbuilder/runtime';
import { RuntimeVariablesService } from '@ngxviewbuilder/runtime';
import { DataService } from '@ngxviewbuilder/runtime';
import { UiTranslationService } from '@ngxviewbuilder/runtime';
import { IRuntimeRouteVariables } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderApiService } from '@ngxviewbuilder/runtime';
import { IRuntimeVariableRow } from './variables-editor.types';
import { BuilderIconButton } from '../builder-icon-button/builder-icon-button';
import { NativeCodeEditor } from '../native-code-editor/native-code-editor';

import { FloatingDialogDirective } from '../../directives/floating-dialog.directive';
@Component({
  selector: 'variables-editor',
  imports: [FloatingDialogDirective, 
    NvbSelect,
    FormsModule,
    UiTranslatePipe,
    NvbIcon,
    BuilderIconButton,
    NativeCodeEditor,
  ],
  templateUrl: './variables-editor.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './variables-editor.scss',
})
export class VariablesEditor implements OnInit, OnDestroy {
  /** Test ids: `builder-variables-editor-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('variables-editor');

  private runtimeVariablesService = inject(RuntimeVariablesService);

  private creatorStructureService = inject(CreatorStructureService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  routeVariables = signal<IRuntimeRouteVariables>(this.runtimeVariablesService.getRouteVariables());

  variableRows = signal<IRuntimeVariableRow[]>([]);

  sourceTypeOptions: Array<{ value: RuntimeVariableSourceType; key: string; fallback: string }> = [
    { value: 'route', key: 'variables.kind.route', fallback: 'Route' },
    { value: 'external', key: 'variables.kind.external', fallback: 'Host app' },
    { value: 'constant', key: 'variables.kind.constant', fallback: 'Fixed value' },
    { value: 'expression', key: 'variables.kind.expression', fallback: 'Calculation' },
    { value: 'dataSource', key: 'variables.kind.dataSource', fallback: 'Data source' },
    { value: 'manual', key: 'variables.kind.manual', fallback: 'Set by action' },
  ];

  private dataService = inject(DataService);

  private uiTranslationService = inject(UiTranslationService);

  selectedIndex = signal<number | null>(null);

  selectedRow = computed<IRuntimeVariableRow | null>(() => {
    const index = this.selectedIndex();
    return index === null ? null : (this.variableRows()[index] ?? null);
  });

  selectVariable(index: number): void {
    this.selectedIndex.set(index);
  }

  /** One line under the type picker saying what that kind of variable does. */
  typeHint(row: IRuntimeVariableRow): string {
    const hints: Record<string, [string, string]> = {
      route: ['variables.hint.route', 'Read from the page address, e.g. an order id in /orders/42.'],
      external: ['variables.hint.external', 'Passed in by the app that hosts the form.'],
      constant: ['variables.hint.constant', 'The same value every time, e.g. a default country.'],
      expression: ['variables.hint.expression', 'Worked out from fields and other variables, kept up to date.'],
      dataSource: ['variables.hint.dataSource', 'The result of a data source, loaded when the form opens.'],
      manual: ['variables.hint.manual', 'Empty until a button or event sets it.'],
    };
    const [key, fallback] = hints[row?.sourceType] ?? hints['manual'];
    return this.uiTranslationService.translate(key, fallback);
  }

  /** Short type mark for the list, read at a glance like the method in a request list. */
  typeBadge(row: IRuntimeVariableRow): string {
    switch (row.sourceType) {
      case 'route':
        return 'ROUTE';
      case 'external':
        return 'HOST';
      case 'constant':
        return 'FIXED';
      case 'expression':
        return 'f(x)';
      case 'dataSource':
        return 'DATA';
      default:
        return 'SET';
    }
  }

  /** What the variable holds right now. */
  valuePreview(row: IRuntimeVariableRow, full = false): string {
    const name = String(row?.name ?? '').trim();
    const value = name ? this.dataService.getValue(`__variables.${name}`) : undefined;
    if (value === undefined) {
      return full ? 'undefined' : '—';
    }
    let text: string;
    try {
      text = typeof value === 'string' ? JSON.stringify(value) : JSON.stringify(value);
    } catch {
      text = String(value);
    }
    text = text ?? String(value);
    return full || text.length <= 40 ? text : `${text.slice(0, 39)}…`;
  }



  dataSourceOptions = computed<Array<{ name: string; label: string }>>(() => {
    const structure = this.creatorStructureService.getStructure();
    const sources = Array.isArray(structure?.dataSources) ? structure.dataSources : [];
    return sources
      .map((source) => {
        const name = String(source?.name ?? '').trim();
        if (!name) {
          return null;
        }
        const title = String(source?.title ?? '').trim();
        const label = title && title !== name ? `${title} (${name})` : name;
        return { name, label };
      })
      .filter((source): source is { name: string; label: string } => source !== null);
  });

  ngOnInit(): void {
    this.loadRowsFromStructure();
    if (this.variableRows().length) {
      this.selectedIndex.set(0);
    }
    this.runtimeVariablesService.startSync();
    this.refresh();
    this.ngxViewBuilderApiService.onStructureChanged.add(this.onStructureChangedHandler);
  }

  ngOnDestroy(): void {
    this.ngxViewBuilderApiService.onStructureChanged.remove(this.onStructureChangedHandler);
  }

  /**
   * A view loaded, undone or replaced while this tab is open brings its own
   * variables. Without a reload the list kept the old ones, and the next edit wrote
   * them into the new view.
   */
  private readonly onStructureChangedHandler = (): void => {
    const storedRows = this.readRowsFromStructure();
    if (
      JSON.stringify(this.toDefinitions(storedRows)) ===
      JSON.stringify(this.toDefinitions(this.variableRows()))
    ) {
      return;
    }
    this.loadRowsFromStructure();
    const count = this.variableRows().length;
    const selected = this.selectedIndex();
    this.selectedIndex.set(count === 0 ? null : Math.min(selected ?? 0, count - 1));
  };

  addVariable(): void {
    const rows = [...this.variableRows(), this.createDefaultRow(this.variableRows().length)];
    this.variableRows.set(rows);
    this.persistRows(rows);
    this.selectedIndex.set(rows.length - 1);
  }

  deleteVariable(index: number): void {
    const rows = [...this.variableRows()];
    if (index < 0 || index >= rows.length) {
      return;
    }
    rows.splice(index, 1);
    this.variableRows.set(rows);
    this.persistRows(rows);
    const selected = this.selectedIndex();
    if (selected !== null) {
      this.selectedIndex.set(
        rows.length === 0 ? null : selected > index ? selected - 1 : Math.min(selected, rows.length - 1),
      );
    }
  }

  onRowChange(index: number, key: keyof IRuntimeVariableRow, value: unknown): void {
    const rows = [...this.variableRows()];
    if (index < 0 || index >= rows.length) {
      return;
    }

    const currentRow = { ...rows[index] };
    if (key === 'includeInDataJson') {
      currentRow.includeInDataJson = Boolean(value);
    } else if (key === 'refreshOnChange') {
      currentRow.refreshOnChange = Boolean(value);
    } else if (key === 'sourceType') {
      const nextType = this.normalizeSourceType(value);
      // The path or data source name of the previous type means nothing to the new
      // one: a route row switched to Data source kept `route.id` as its source.
      if (nextType !== currentRow.sourceType) {
        currentRow.source = '';
      }
      currentRow.sourceType = nextType;
    } else {
      currentRow[key] = String(value ?? '') as never;
    }

    this.applyRowDefaults(currentRow, index, false);
    rows[index] = currentRow;
    this.variableRows.set(rows);
    this.persistRows(rows, false);
  }

  normalizeRow(index: number): void {
    const rows = [...this.variableRows()];
    if (index < 0 || index >= rows.length) {
      return;
    }

    const row = { ...rows[index] };
    this.applyRowDefaults(row, index, true);
    rows[index] = row;
    this.variableRows.set(rows);
    this.persistRows(rows);
  }

  refresh(): void {
    this.runtimeVariablesService.refresh();
    this.routeVariables.set(this.runtimeVariablesService.getRouteVariables());
  }

  isSourceVisible(row: IRuntimeVariableRow): boolean {
    return row.sourceType === 'route' || row.sourceType === 'external';
  }

  isExpressionVisible(row: IRuntimeVariableRow): boolean {
    return row.sourceType === 'expression';
  }

  // --------------------------------------------------------------------------
  // Expression editor dialog
  //
  // An expression rarely fits a table cell, so the cell only reports whether one
  // is set and opens the same full-size code editor the Logic tab uses.
  // --------------------------------------------------------------------------

  expressionEditorIndex = signal<number | null>(null);

  expressionEditorDraft = signal<string>('');

  hasExpression(row: IRuntimeVariableRow): boolean {
    return String(row?.expression ?? '').trim().length > 0;
  }

  resolveExpressionSummary(row: IRuntimeVariableRow): string {
    const expression = String(row?.expression ?? '').trim();
    if (!expression) {
      return '';
    }
    return expression.length > 42 ? `${expression.slice(0, 42)}...` : expression;
  }

  openExpressionEditor(index: number): void {
    const row = this.variableRows()[index];
    if (!row) {
      return;
    }
    this.expressionEditorDraft.set(String(row.expression ?? ''));
    this.expressionEditorIndex.set(index);
  }

  closeExpressionEditor(): void {
    this.expressionEditorIndex.set(null);
    this.expressionEditorDraft.set('');
  }

  onExpressionEditorChange(value: string): void {
    this.expressionEditorDraft.set(String(value ?? ''));
  }

  saveExpressionEditor(): void {
    const index = this.expressionEditorIndex();
    if (index === null) {
      return;
    }
    this.onRowChange(index, 'expression', this.expressionEditorDraft());
    this.normalizeRow(index);
    this.closeExpressionEditor();
  }

  resolveExpressionEditorTitle(): string {
    const index = this.expressionEditorIndex();
    if (index === null) {
      return '';
    }
    const row = this.variableRows()[index];
    return String(row?.title ?? '').trim() || String(row?.name ?? '').trim();
  }

  /** Field and variable names offered as completions, same set as the Logic tab. */
  getExpressionCompletions(): string[] {
    const structure = this.creatorStructureService.getStructure();
    const elementNames = Object.keys(structure?.elements ?? {});
    const variableNames = this.variableRows()
      .map((row) => String(row?.name ?? '').trim())
      .filter((name) => name.length > 0);

    return Array.from(
      new Set([
        ...elementNames.map((name) => `{${name}}`),
        ...variableNames.map((name) => `{${name}}`),
        ...variableNames.map((name) => `{__variables.${name}}`),
        '{__route.id}',
        '{__route.params.id}',
        '{__route.queryParams.id}',
        '{__route.state}',
        '{__external.user}',
      ]),
    ).sort();
  }

  isConstantVisible(row: IRuntimeVariableRow): boolean {
    return row.sourceType === 'constant';
  }

  isDataSourceVisible(row: IRuntimeVariableRow): boolean {
    return row.sourceType === 'dataSource';
  }

  isManualVisible(row: IRuntimeVariableRow): boolean {
    return row.sourceType === 'manual';
  }


  resolveRouteSourceWarning(row: IRuntimeVariableRow): string {
    if (row.sourceType !== 'route') {
      return '';
    }
    const normalizedSource = this.normalizeWrappedPath(row.source);
    if (!normalizedSource) {
      return 'Specify the route source, e.g. route.id, route.perId or route.params.id.';
    }
    if (!this.isSupportedRouteSourcePath(normalizedSource)) {
      return 'Use route.<paramName>, route.id, route.url, route.fragment, route.params.*, route.queryParams.*, route.data.* or route.state.*.';
    }
    if (this.resolveRouteSourcePreviewValue(normalizedSource) !== undefined) {
      return '';
    }
    return `Path "${normalizedSource}" not found in the current route.`;
  }

  private loadRowsFromStructure(): void {
    const rows = this.readRowsFromStructure();
    this.variableRows.set(rows);
    this.runtimeVariablesService.setMappings(this.toDefinitions(rows), false);
  }

  private readRowsFromStructure(): IRuntimeVariableRow[] {
    const structure = this.creatorStructureService.getStructure();
    const rawRows = Array.isArray(structure?.settings?.['variables'])
      ? (structure.settings['variables'] as unknown[])
      : [];

    return rawRows.map((rawRow, index) => {
      const row = rawRow as IRuntimeVariableDefinition;
      const sourceType = this.normalizeSourceType(row?.sourceType);
      const mappedRow: IRuntimeVariableRow = {
        name: String(row?.name ?? '').trim() || this.getDefaultName(index),
        title: String(row?.title ?? '').trim() || this.getDefaultTitle(index),
        sourceType,
        source: String(row?.source ?? '').trim(),
        expression: String(row?.expression ?? '').trim(),
        constantValueText: this.stringifyEditorValue(row?.constantValue),
        fallbackValueText: this.stringifyEditorValue(row?.fallbackValue),
        includeInDataJson: Boolean(row?.includeInDataJson),
        targetPath: String(row?.targetPath ?? '').trim(),
        refreshOnChange: Boolean(row?.refreshOnChange),
        refreshPathsText: this.stringifyRefreshPaths(row?.refreshPaths),
      };

      this.applyRowDefaults(mappedRow, index, true);
      return mappedRow;
    });
  }

  private persistRows(rows: IRuntimeVariableRow[], refresh = true): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) {
      return;
    }

    if (!structure.settings) {
      structure.settings = {
        width: '1182',
        language: 'en',
      } as never;
    }

    const normalizedRows = this.toDefinitions(rows);
    structure.settings['variables'] = normalizedRows;
    this.runtimeVariablesService.setMappings(normalizedRows, refresh);
    this.ngxViewBuilderApiService.notifyStructureChanged();
  }

  private toDefinitions(rows: IRuntimeVariableRow[]): IRuntimeVariableDefinition[] {
    return rows
      .map((row, index) => {
        const name = String(row.name ?? '').trim() || this.getDefaultName(index);
        if (!name) {
          return null;
        }

        const sourceType = this.normalizeSourceType(row.sourceType);
        const definition: IRuntimeVariableDefinition = {
          name,
          title: String(row.title ?? '').trim() || this.getDefaultTitle(index),
          sourceType,
          includeInDataJson: Boolean(row.includeInDataJson),
        };

        if (sourceType === 'route') {
          definition.source = String(row.source ?? '').trim() || 'route.id';
        } else if (sourceType === 'external') {
          definition.source = String(row.source ?? '').trim() || 'external';
        } else if (sourceType === 'expression') {
          definition.expression = String(row.expression ?? '').trim() || 'route.id';
        } else if (sourceType === 'constant') {
          definition.constantValue = this.parseEditorValue(row.constantValueText);
        } else if (sourceType === 'manual') {
          definition.source = '';
        } else if (sourceType === 'dataSource') {
          definition.source = String(row.source ?? '').trim();
          definition.refreshOnChange = Boolean(row.refreshOnChange);
          const refreshPaths = this.parseRefreshPaths(row.refreshPathsText);
          if (refreshPaths.length > 0) {
            definition.refreshPaths = refreshPaths;
          }
        }

        const fallbackValue = this.parseEditorValue(row.fallbackValueText);
        if (fallbackValue !== undefined) {
          definition.fallbackValue = fallbackValue;
        }

        if (definition.includeInDataJson) {
          definition.targetPath = String(row.targetPath ?? '').trim() || name;
        }

        return definition;
      })
      .filter((definition): definition is IRuntimeVariableDefinition => definition !== null);
  }

  private applyRowDefaults(row: IRuntimeVariableRow, index: number, forceTrim: boolean): void {
    if (forceTrim) {
      row.name = String(row.name ?? '').trim();
      row.title = String(row.title ?? '').trim();
      row.source = String(row.source ?? '').trim();
      row.expression = String(row.expression ?? '').trim();
      row.constantValueText = String(row.constantValueText ?? '').trim();
      row.fallbackValueText = String(row.fallbackValueText ?? '').trim();
      row.targetPath = String(row.targetPath ?? '').trim();
      row.refreshPathsText = this.stringifyRefreshPaths(
        this.parseRefreshPaths(row.refreshPathsText),
      );
    }

    row.name = row.name || this.getDefaultName(index);
    row.title = row.title || this.getDefaultTitle(index);
    row.sourceType = this.normalizeSourceType(row.sourceType);
    row.includeInDataJson = Boolean(row.includeInDataJson);
    row.refreshOnChange = Boolean(row.refreshOnChange);

    if (row.sourceType === 'route' && !row.source) {
      row.source = 'route.id';
    }
    if (row.sourceType === 'external' && !row.source) {
      row.source = 'external';
    }
    // No default expression on purpose: an expression row starts empty and the
    // cell says so, which is what the indicator in the Value / Source column
    // reports. Seeding `route.id` here also made every new expression variable
    // silently resolve to the route id.
    if (row.sourceType === 'manual') {
      row.source = '';
      row.expression = '';
      row.refreshOnChange = false;
      row.refreshPathsText = '';
    }
    if (row.sourceType === 'dataSource') {
      row.source = row.source || (this.dataSourceOptions()[0]?.name ?? '');
    }
    if (row.includeInDataJson && !row.targetPath) {
      row.targetPath = row.name;
    }
  }

  private isSupportedRouteSourcePath(sourcePath: string): boolean {
    const normalized = this.normalizeWrappedPath(sourcePath).toLowerCase();
    return (
      normalized === 'id' ||
      normalized === 'url' ||
      normalized === 'fragment' ||
      normalized === 'route' ||
      normalized === '__route' ||
      normalized === 'route.id' ||
      normalized === 'route.url' ||
      normalized === 'route.fragment' ||
      normalized === '__route.id' ||
      normalized === '__route.url' ||
      normalized === '__route.fragment' ||
      this.isRouteParamShortcut(normalized) ||
      normalized.startsWith('route.params.') ||
      normalized.startsWith('route.queryparams.') ||
      normalized.startsWith('route.data.') ||
      normalized.startsWith('route.state.') ||
      this.isRouteParamShortcut(normalized.replace(/^__route\./, 'route.')) ||
      normalized.startsWith('__route.params.') ||
      normalized.startsWith('__route.queryparams.') ||
      normalized.startsWith('__route.data.') ||
      normalized.startsWith('__route.state.')
    );
  }

  private resolveRouteSourcePreviewValue(sourcePath: string): unknown {
    const routeVariables = this.routeVariables();
    const normalizedSourcePath = this.normalizeWrappedPath(sourcePath);
    if (!normalizedSourcePath) {
      return undefined;
    }
    const normalizedSource = normalizedSourcePath.toLowerCase();
    if (
      normalizedSource === 'id' ||
      normalizedSource === 'route.id' ||
      normalizedSource === '__route.id'
    ) {
      return routeVariables.id;
    }
    if (
      normalizedSource === 'url' ||
      normalizedSource === 'route.url' ||
      normalizedSource === '__route.url'
    ) {
      return routeVariables.url;
    }
    if (
      normalizedSource === 'fragment' ||
      normalizedSource === 'route.fragment' ||
      normalizedSource === '__route.fragment'
    ) {
      return routeVariables.fragment;
    }
    if (normalizedSource === 'route' || normalizedSource === '__route') {
      return routeVariables;
    }
    const path = normalizedSourcePath.replace(/^__route\./, '').replace(/^route\./, '');
    const nestedValue = get(routeVariables as unknown as Record<string, unknown>, path);
    if (nestedValue !== undefined) {
      return nestedValue;
    }
    if (this.isRouteParamShortcut(normalizedSource)) {
      const paramName = path;
      return routeVariables.params?.[paramName];
    }
    return undefined;
  }

  private normalizeWrappedPath(value: unknown): string {
    return String(value ?? '')
      .trim()
      .replace(/^\{+/, '')
      .replace(/\}+$/, '')
      .trim();
  }

  private isRouteParamShortcut(normalizedSource: string): boolean {
    const normalized = String(normalizedSource ?? '')
      .trim()
      .toLowerCase();
    if (!normalized.startsWith('route.') && !normalized.startsWith('__route.')) {
      return false;
    }
    const token = normalized.startsWith('__route.')
      ? normalized.slice('__route.'.length)
      : normalized.slice('route.'.length);
    if (!token || token.includes('.')) {
      return false;
    }
    return (
      token !== 'id' &&
      token !== 'url' &&
      token !== 'fragment' &&
      token !== 'params' &&
      token !== 'queryparams' &&
      token !== 'data'
    );
  }

  private normalizeSourceType(value: unknown): RuntimeVariableSourceType {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (
      normalized === 'route' ||
      normalized === 'external' ||
      normalized === 'constant' ||
      normalized === 'expression' ||
      normalized === 'manual' ||
      normalized === 'datasource'
    ) {
      return normalized === 'datasource' ? 'dataSource' : (normalized as RuntimeVariableSourceType);
    }
    return 'route';
  }

  private parseRefreshPaths(value: string): string[] {
    if (typeof value !== 'string') {
      return [];
    }
    return Array.from(
      new Set(
        value
          .split(/[\n,;]+/g)
          .map((item) =>
            String(item ?? '')
              .trim()
              .replace(/^\{+/, '')
              .replace(/\}+$/, ''),
          )
          .filter((item) => Boolean(item)),
      ),
    );
  }

  private stringifyRefreshPaths(value: string[] | null | undefined): string {
    if (!Array.isArray(value) || value.length === 0) {
      return '';
    }
    return this.parseRefreshPaths(value.join(', ')).join(', ');
  }

  private parseEditorValue(value: string): unknown {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return undefined;
    }

    try {
      return JSON.parse(normalized);
    } catch {
      return normalized;
    }
  }

  private stringifyEditorValue(value: unknown): string {
    if (value === undefined) {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value ?? '');
    }
  }

  private getDefaultName(index: number): string {
    return `variable${index + 1}`;
  }

  private getDefaultTitle(index: number): string {
    return `Variable ${index + 1}`;
  }

  private createDefaultRow(index: number): IRuntimeVariableRow {
    return {
      name: this.getDefaultName(index),
      title: this.getDefaultTitle(index),
      sourceType: 'route',
      source: 'route.id',
      expression: 'route.id',
      constantValueText: '',
      fallbackValueText: '',
      includeInDataJson: false,
      targetPath: this.getDefaultName(index),
      refreshOnChange: false,
      refreshPathsText: '',
    };
  }
}
