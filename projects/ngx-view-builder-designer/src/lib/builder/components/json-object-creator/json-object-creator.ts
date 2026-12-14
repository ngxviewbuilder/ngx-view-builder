import { builderTestId } from '../../utils/builder-test-id';
import { CommonModule } from '@angular/common';
import {
  Component,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { UiTranslationService } from '@ngxviewbuilder/runtime';
import type {
  IJsonObjectCreatorColumn,
  IJsonObjectCreatorIssue,
  IJsonObjectCreatorNode,
  JsonObjectCreatorColumnType,
  JsonObjectCreatorContainerType,
  JsonObjectCreatorRowKind,
  JsonObjectCreatorTemplateId,
  JsonObjectCreatorValueType,
  JsonObjectCreatorViewMode,
} from './json-object-creator.types';

import { FloatingDialogDirective } from '../../directives/floating-dialog.directive';

/**
 * Builds JSON without typing JSON. Two views share one tree of nodes:
 *
 * - a table for the most common case, a list of flat records (dropdown options, rows of
 *   demo data), edited like a spreadsheet and fillable by pasting from Excel;
 * - a tree for anything else, one compact line per field, with nested groups and lists.
 *
 * A live preview shows the JSON that will be applied, and every problem is reported next
 * to the field that causes it.
 */
@Component({
  selector: 'nvb-json-object-creator',
  standalone: true,
  imports: [FloatingDialogDirective, CommonModule, FormsModule, UiTranslatePipe, NvbIcon, NvbSelect],
  templateUrl: './json-object-creator.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './json-object-creator.scss',
})
export class NvbJsonObjectCreator {
  /** Test ids: `builder-nvb-json-object-creator-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('nvb-json-object-creator');

  open = input<boolean>(false);
  title = input<string>('');
  initialJson = input<string>('');
  initialRootType = input<JsonObjectCreatorContainerType>('object');
  bindingPaths = input<string[]>([]);
  cancelLabel = input<string>('');
  saveLabel = input<string>('');

  closed = output<void>();
  saved = output<string>();

  rootType = signal<JsonObjectCreatorContainerType>('object');
  nodes = signal<IJsonObjectCreatorNode[]>([]);
  viewMode = signal<JsonObjectCreatorViewMode>('tree');
  showPreview = signal<boolean>(true);
  error = signal<string>('');
  loadWarning = signal<string>('');
  pasteOpen = signal<boolean>(false);
  pasteText = signal<string>('');
  pasteError = signal<string>('');
  copyState = signal<'idle' | 'copied' | 'failed'>('idle');

  readonly rowKindOptions: Array<{
    value: JsonObjectCreatorRowKind;
    key: string;
    fallback: string;
  }> = [
    { value: 'string', key: 'objectCreator.kind.string', fallback: 'Text' },
    { value: 'number', key: 'objectCreator.kind.number', fallback: 'Number' },
    { value: 'boolean', key: 'objectCreator.kind.boolean', fallback: 'Yes / No' },
    { value: 'binding', key: 'objectCreator.kind.binding', fallback: 'Form field value' },
    { value: 'object', key: 'objectCreator.kind.object', fallback: 'Group of fields { }' },
    { value: 'array', key: 'objectCreator.kind.array', fallback: 'List [ ]' },
    { value: 'null', key: 'objectCreator.kind.null', fallback: 'Empty (null)' },
  ];

  readonly columnTypeOptions: Array<{
    value: JsonObjectCreatorColumnType;
    key: string;
    fallback: string;
  }> = [
    { value: 'string', key: 'objectCreator.kind.string', fallback: 'Text' },
    { value: 'number', key: 'objectCreator.kind.number', fallback: 'Number' },
    { value: 'boolean', key: 'objectCreator.kind.boolean', fallback: 'Yes / No' },
  ];

  readonly templates: Array<{
    id: JsonObjectCreatorTemplateId;
    rootType: JsonObjectCreatorContainerType;
    icon: string;
    key: string;
    fallback: string;
    hintKey: string;
    hintFallback: string;
  }> = [
    {
      id: 'options',
      rootType: 'array',
      icon: 'dropdown',
      key: 'objectCreator.template.options',
      fallback: 'Dropdown options',
      hintKey: 'objectCreator.template.options.hint',
      hintFallback: 'A value and a label for each choice',
    },
    {
      id: 'records',
      rootType: 'array',
      icon: 'table_view',
      key: 'objectCreator.template.records',
      fallback: 'Table of records',
      hintKey: 'objectCreator.template.records.hint',
      hintFallback: 'Rows with the same columns, like a spreadsheet',
    },
    {
      id: 'texts',
      rootType: 'array',
      icon: 'format_list_bulleted',
      key: 'objectCreator.template.texts',
      fallback: 'Simple list',
      hintKey: 'objectCreator.template.texts.hint',
      hintFallback: 'Just words or numbers, one per line',
    },
    {
      id: 'object',
      rootType: 'object',
      icon: 'data_object',
      key: 'objectCreator.template.object',
      fallback: 'One record',
      hintKey: 'objectCreator.template.object.hint',
      hintFallback: 'Named fields, such as a request body',
    },
  ];

  previewJson = computed(() => {
    try {
      const value = this.buildRootValue(this.nodes(), false);
      return JSON.stringify(value, null, 2);
    } catch {
      return this.rootType() === 'array' ? '[]' : '{}';
    }
  });

  /**
   * Problems found per node, keyed by node id, recomputed as the tree is edited, so each
   * one can be shown next to the field that caused it.
   */
  nodeIssues = computed<Map<string, IJsonObjectCreatorIssue>>(() => {
    const issues = new Map<string, IJsonObjectCreatorIssue>();
    this.collectNodeIssues(this.nodes(), this.rootType(), issues);
    return issues;
  });

  issueCount = computed<number>(() => this.nodeIssues().size);

  fieldCount = computed<number>(() => this.countNodes(this.nodes()));

  /** A list of flat records can be shown as a table; anything else needs the tree. */
  canUseTable = computed<boolean>(() => this.isTabular(this.rootType(), this.nodes()));

  effectiveViewMode = computed<JsonObjectCreatorViewMode>(() =>
    this.viewMode() === 'table' && this.canUseTable() ? 'table' : 'tree',
  );

  tableColumns = computed<IJsonObjectCreatorColumn[]>(() => this.collectColumns(this.nodes()));

  private uiTranslationService = inject(UiTranslationService);

  private copyResetHandle: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    let wasOpen = false;
    effect(() => {
      const isOpen = this.open();
      const initialJson = this.initialJson();
      const initialRootType = this.initialRootType();
      if (isOpen && !wasOpen) {
        this.initializeEditor(initialJson, initialRootType);
      }
      if (!isOpen && wasOpen) {
        this.error.set('');
        this.loadWarning.set('');
        this.closePaste();
      }
      wasOpen = isOpen;
    });
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (!this.open()) {
      return;
    }
    if (this.pasteOpen()) {
      this.closePaste();
      return;
    }
    this.close();
  }

  /** Ctrl/Cmd+Enter applies, the shortcut people expect from an editor dialog. */
  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open() || event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) {
      return;
    }
    event.preventDefault();
    if (this.pasteOpen()) {
      this.applyPaste('replace');
      return;
    }
    this.save();
  }

  /* ---------------------------------------------------------------- */
  /* Shape, view and templates                                        */
  /* ---------------------------------------------------------------- */

  setRootType(value: string): void {
    const next: JsonObjectCreatorContainerType = value === 'array' ? 'array' : 'object';
    if (next === this.rootType()) {
      return;
    }
    this.rootType.set(next);
    if (next === 'array' && this.isTabular(next, this.nodes())) {
      this.viewMode.set('table');
    }
    this.error.set('');
  }

  setViewMode(mode: JsonObjectCreatorViewMode): void {
    this.viewMode.set(mode);
  }

  applyTemplate(id: JsonObjectCreatorTemplateId): void {
    switch (id) {
      case 'options':
        this.rootType.set('array');
        this.nodes.set([
          this.createRecord([
            ['value', 'string', ''],
            ['label', 'string', ''],
          ]),
        ]);
        this.viewMode.set('table');
        break;
      case 'records':
        this.rootType.set('array');
        this.nodes.set([
          this.createRecord([
            ['id', 'number', '1'],
            ['name', 'string', ''],
            ['active', 'boolean', 'true'],
          ]),
        ]);
        this.viewMode.set('table');
        break;
      case 'texts':
        this.rootType.set('array');
        this.nodes.set([this.createNode()]);
        this.viewMode.set('tree');
        break;
      default:
        this.rootType.set('object');
        this.nodes.set([this.createNode()]);
        this.viewMode.set('tree');
        break;
    }
    this.error.set('');
  }

  togglePreview(): void {
    this.showPreview.update((value) => !value);
  }

  /* ---------------------------------------------------------------- */
  /* Tree editing                                                     */
  /* ---------------------------------------------------------------- */

  addRootNode(): void {
    this.nodes.set([...this.nodes(), this.createSiblingFor(this.nodes(), this.rootType())]);
    this.error.set('');
  }

  addChildNode(parentId: string): void {
    const node = this.findNodeById(this.nodes(), parentId);
    if (!node) {
      return;
    }
    if (!this.isContainerType(node.valueType)) {
      node.valueType = 'object';
    }
    node.valueSource = 'literal';
    node.collapsed = false;
    node.children = [...node.children, this.createSiblingFor(node.children, node.valueType)];
    this.touchNodes();
    this.error.set('');
  }

  removeNode(nodeId: string): void {
    this.nodes.set(this.removeNodeRecursive(this.nodes(), nodeId));
    this.error.set('');
  }

  duplicateNode(nodeId: string): void {
    if (!this.duplicateNodeRecursive(this.nodes(), nodeId)) {
      return;
    }
    this.touchNodes();
    this.error.set('');
  }

  moveNode(nodeId: string, direction: -1 | 1): void {
    if (!this.moveNodeRecursive(this.nodes(), nodeId, direction)) {
      return;
    }
    this.touchNodes();
    this.error.set('');
  }

  getRowKind(node: IJsonObjectCreatorNode): JsonObjectCreatorRowKind {
    return node.valueSource === 'binding' ? 'binding' : node.valueType;
  }

  setRowKind(node: IJsonObjectCreatorNode, value: string): void {
    const kind = value as JsonObjectCreatorRowKind;
    if (kind === 'binding') {
      node.valueSource = 'binding';
      node.valueType = 'string';
    } else {
      node.valueSource = 'literal';
      node.valueType = this.normalizeValueType(kind);
      if (node.valueType === 'null') {
        node.literalValue = '';
      }
      if (node.valueType === 'number' && !Number.isFinite(Number(node.literalValue))) {
        node.literalValue = '';
      }
      if (this.isContainerType(node.valueType) && node.children.length === 0) {
        node.children = [this.createNode()];
        node.collapsed = false;
      }
    }
    this.touchNodes();
    this.error.set('');
  }

  onBindingPathChange(node: IJsonObjectCreatorNode, value: string): void {
    node.bindingPath = this.normalizeBindingPath(value);
    this.touchNodes();
    this.error.set('');
  }

  onNodeChange(): void {
    this.touchNodes();
    this.error.set('');
  }

  getBooleanValue(node: IJsonObjectCreatorNode): string {
    return node.booleanValue ? 'true' : 'false';
  }

  setBooleanValue(node: IJsonObjectCreatorNode, value: string | boolean): void {
    node.booleanValue = value === true || value === 'true';
    this.onNodeChange();
  }

  toggleNodeCollapse(node: IJsonObjectCreatorNode): void {
    if (!this.isLiteralContainer(node)) {
      return;
    }
    node.collapsed = !node.collapsed;
    this.touchNodes();
  }

  shouldShowChildren(node: IJsonObjectCreatorNode): boolean {
    return this.isLiteralContainer(node) && !node.collapsed;
  }

  isLiteralContainerNode(node: IJsonObjectCreatorNode): boolean {
    return this.isLiteralContainer(node);
  }

  isObjectParent(parentType: unknown): boolean {
    return parentType === 'object';
  }

  getAddButtonLabel(parentType: unknown): string {
    return parentType === 'object'
      ? this.t('objectCreator.addField', 'Add field')
      : this.t('objectCreator.addItem', 'Add item');
  }

  getAddChildLabel(node: IJsonObjectCreatorNode): string {
    const name = String(node.key ?? '').trim();
    if (node.valueType === 'array') {
      return name
        ? this.t('objectCreator.addItemTo', 'Add item to {name}').replace('{name}', name)
        : this.t('objectCreator.addItem', 'Add item');
    }
    return name
      ? this.t('objectCreator.addFieldTo', 'Add field to {name}').replace('{name}', name)
      : this.t('objectCreator.addField', 'Add field');
  }

  getChildrenSummary(node: IJsonObjectCreatorNode): string {
    const count = node.children.length;
    const isArray = node.valueType === 'array';
    if (count === 0) {
      return isArray
        ? this.t('objectCreator.emptyList', 'Empty list')
        : this.t('objectCreator.emptyGroup', 'No fields yet');
    }
    if (count === 1) {
      return isArray
        ? this.t('objectCreator.oneItem', '1 item')
        : this.t('objectCreator.oneField', '1 field');
    }
    const template = isArray
      ? this.t('objectCreator.itemCount', '{count} items')
      : this.t('objectCreator.fieldCount', '{count} fields');
    return template.replace('{count}', String(count));
  }

  getNodeIssue(node: IJsonObjectCreatorNode): IJsonObjectCreatorIssue | null {
    return this.nodeIssues().get(node.id) ?? null;
  }

  getNodeIssueFor(node: IJsonObjectCreatorNode, field: string): string {
    const issue = this.getNodeIssue(node);
    return issue && issue.field === field ? issue.message : '';
  }

  /** Path of the row in the JSON being built, e.g. `user.tags[0]`. */
  getNodePath(
    parentPath: string,
    node: IJsonObjectCreatorNode,
    index: number,
    parentType: unknown,
  ): string {
    if (this.isObjectParent(parentType)) {
      const key = String(node.key ?? '').trim() || '?';
      return parentPath ? `${parentPath}.${key}` : key;
    }
    return `${parentPath}[${index}]`;
  }

  /* ---------------------------------------------------------------- */
  /* Table editing                                                    */
  /* ---------------------------------------------------------------- */

  getCell(row: IJsonObjectCreatorNode, key: string): IJsonObjectCreatorNode | null {
    return row.children.find((child) => String(child.key ?? '').trim() === key) ?? null;
  }

  getCellText(row: IJsonObjectCreatorNode, key: string): string {
    return this.getCell(row, key)?.literalValue ?? '';
  }

  getCellBoolean(row: IJsonObjectCreatorNode, key: string): boolean {
    return Boolean(this.getCell(row, key)?.booleanValue);
  }

  getCellIssue(row: IJsonObjectCreatorNode, key: string): string {
    const cell = this.getCell(row, key);
    return cell ? this.getNodeIssueFor(cell, 'value') : '';
  }

  setCellValue(row: IJsonObjectCreatorNode, column: IJsonObjectCreatorColumn, value: unknown): void {
    let cell = this.getCell(row, column.key);
    if (!cell) {
      cell = { ...this.createNode(), key: column.key, valueType: column.type };
      row.children = [...row.children, cell];
    }
    if (column.type === 'boolean') {
      cell.booleanValue = value === true || value === 'true';
    } else {
      cell.literalValue = String(value ?? '');
    }
    this.onNodeChange();
  }

  /** Renames a column on commit (blur or Enter); a clash puts the old name back. */
  renameColumn(oldKey: string, input: HTMLInputElement): void {
    const nextKey = String(input?.value ?? '').trim();
    if (!nextKey || nextKey === oldKey) {
      input.value = oldKey;
      return;
    }
    if (this.tableColumns().some((column) => column.key === nextKey)) {
      input.value = oldKey;
      this.error.set(
        this.t('objectCreator.issue.columnDuplicate', 'There is already a column named "{name}".')
          .replace('{name}', nextKey),
      );
      return;
    }
    this.nodes().forEach((row) => {
      const cell = this.getCell(row, oldKey);
      if (cell) {
        cell.key = nextKey;
      }
    });
    this.onNodeChange();
  }

  setColumnType(key: string, value: string): void {
    const type = (['string', 'number', 'boolean'].includes(value)
      ? value
      : 'string') as JsonObjectCreatorColumnType;
    this.nodes().forEach((row) => {
      const cell = this.getCell(row, key);
      if (!cell) {
        return;
      }
      if (type === 'boolean' && cell.valueType !== 'boolean') {
        cell.booleanValue = ['true', 'yes', 'taip', '1'].includes(
          String(cell.literalValue ?? '').trim().toLowerCase(),
        );
      }
      if (type !== 'boolean' && cell.valueType === 'boolean') {
        cell.literalValue = type === 'number' ? (cell.booleanValue ? '1' : '0') : String(cell.booleanValue);
      }
      cell.valueType = type;
    });
    this.onNodeChange();
  }

  addColumn(): void {
    const used = new Set(this.tableColumns().map((column) => column.key));
    let index = used.size + 1;
    while (used.has(`column${index}`)) {
      index += 1;
    }
    const key = `column${index}`;
    const rows = this.nodes().length ? this.nodes() : [this.createRecord([])];
    rows.forEach((row) => {
      row.children = [...row.children, { ...this.createNode(), key }];
    });
    this.nodes.set([...rows]);
    this.error.set('');
  }

  removeColumn(key: string): void {
    this.nodes().forEach((row) => {
      row.children = row.children.filter((child) => String(child.key ?? '').trim() !== key);
    });
    this.onNodeChange();
  }

  addTableRow(): void {
    const columns = this.tableColumns();
    this.nodes.set([
      ...this.nodes(),
      this.createRecord(
        columns.map((column) => [column.key, column.type, column.type === 'boolean' ? 'false' : '']),
      ),
    ]);
    this.error.set('');
  }

  /* ---------------------------------------------------------------- */
  /* Paste from a spreadsheet                                         */
  /* ---------------------------------------------------------------- */

  openPaste(): void {
    this.pasteText.set('');
    this.pasteError.set('');
    this.pasteOpen.set(true);
  }

  closePaste(): void {
    this.pasteOpen.set(false);
    this.pasteError.set('');
  }

  /**
   * Turns rows copied from Excel or Google Sheets (tab separated) or a CSV into records.
   * The first line names the columns; a column whose values are all numbers becomes a
   * number column, all true/false a yes/no column.
   */
  applyPaste(mode: 'replace' | 'append'): void {
    const lines = String(this.pasteText() ?? '')
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);
    if (lines.length < 2) {
      this.pasteError.set(
        this.t(
          'objectCreator.paste.tooShort',
          'Paste at least two lines: the column names, then one or more rows.',
        ),
      );
      return;
    }
    const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
    const headerCells = this.splitDelimitedLine(lines[0], delimiter);
    const used = new Set<string>();
    const headers = headerCells.map((cell, index) => {
      let name = cell.trim() || `column${index + 1}`;
      while (used.has(name)) {
        name = `${name}_${index + 1}`;
      }
      used.add(name);
      return name;
    });
    const rows = lines.slice(1).map((line) => this.splitDelimitedLine(line, delimiter));
    const types = headers.map((_, columnIndex) => {
      const values = rows.map((row) => String(row[columnIndex] ?? '').trim()).filter(Boolean);
      if (values.length && values.every((value) => /^-?\d+([.,]\d+)?$/.test(value))) {
        return 'number' as const;
      }
      if (values.length && values.every((value) => /^(true|false)$/i.test(value))) {
        return 'boolean' as const;
      }
      return 'string' as const;
    });
    const records = rows.map((row) =>
      this.createRecord(
        headers.map((header, columnIndex) => {
          const raw = String(row[columnIndex] ?? '').trim();
          const type = types[columnIndex];
          const value =
            type === 'number' ? raw.replace(',', '.') : type === 'boolean' ? raw.toLowerCase() : raw;
          return [header, type, value] as [string, JsonObjectCreatorColumnType, string];
        }),
      ),
    );
    this.rootType.set('array');
    this.nodes.set(mode === 'append' ? [...this.nodes(), ...records] : records);
    this.viewMode.set('table');
    this.closePaste();
    this.error.set('');
  }

  /* ---------------------------------------------------------------- */
  /* Dialog                                                           */
  /* ---------------------------------------------------------------- */

  close(): void {
    this.closed.emit();
  }

  save(): void {
    if (this.issueCount() > 0) {
      this.error.set(
        this.t(
          'objectCreator.issue.fixFirst',
          'Some fields still need attention. They are marked in the list.',
        ),
      );
      return;
    }
    try {
      const value = this.buildRootValue(this.nodes(), true);
      this.saved.emit(JSON.stringify(value, null, 2));
      this.close();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Failed to generate valid JSON.');
    }
  }

  async copyPreview(): Promise<void> {
    const json = this.previewJson();
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard) {
        throw new Error('Clipboard is unavailable.');
      }
      await navigator.clipboard.writeText(json);
      this.setCopyState('copied');
    } catch {
      this.setCopyState('failed');
    }
  }

  /* ---------------------------------------------------------------- */
  /* Internals                                                        */
  /* ---------------------------------------------------------------- */

  private t(key: string, fallback: string): string {
    return this.uiTranslationService.translate(key, fallback);
  }

  private setCopyState(state: 'copied' | 'failed'): void {
    this.copyState.set(state);
    if (this.copyResetHandle) {
      clearTimeout(this.copyResetHandle);
    }
    this.copyResetHandle = setTimeout(() => {
      this.copyState.set('idle');
      this.copyResetHandle = null;
    }, 1800);
  }

  private isTabular(
    rootType: JsonObjectCreatorContainerType,
    nodes: IJsonObjectCreatorNode[],
  ): boolean {
    if (rootType !== 'array') {
      return false;
    }
    const columnTypes = new Map<string, JsonObjectCreatorValueType>();
    return nodes.every(
      (node) =>
        node.valueSource === 'literal' &&
        node.valueType === 'object' &&
        node.children.every((child) => {
          const key = String(child.key ?? '').trim();
          if (
            !key ||
            child.valueSource !== 'literal' ||
            !['string', 'number', 'boolean'].includes(child.valueType)
          ) {
            return false;
          }
          const known = columnTypes.get(key);
          if (known && known !== child.valueType) {
            return false;
          }
          columnTypes.set(key, child.valueType);
          return true;
        }),
    );
  }

  private collectColumns(nodes: IJsonObjectCreatorNode[]): IJsonObjectCreatorColumn[] {
    const columns: IJsonObjectCreatorColumn[] = [];
    const seen = new Set<string>();
    nodes.forEach((row) =>
      row.children.forEach((child) => {
        const key = String(child.key ?? '').trim();
        if (!key || seen.has(key)) {
          return;
        }
        seen.add(key);
        columns.push({
          key,
          type: (['number', 'boolean'].includes(child.valueType)
            ? child.valueType
            : 'string') as JsonObjectCreatorColumnType,
        });
      }),
    );
    return columns;
  }

  private createRecord(
    fields: Array<[string, JsonObjectCreatorColumnType, string]>,
  ): IJsonObjectCreatorNode {
    return {
      ...this.createNode(),
      valueType: 'object',
      children: fields.map(([key, type, value]) => ({
        ...this.createNode(),
        key,
        valueType: type,
        literalValue: type === 'boolean' ? '' : value,
        booleanValue: type === 'boolean' && value === 'true',
      })),
    };
  }

  /**
   * A new list item copies the shape of the item above it with empty values, so a list of
   * records only needs its fields defined once.
   */
  private createSiblingFor(
    siblings: IJsonObjectCreatorNode[],
    parentType: JsonObjectCreatorValueType,
  ): IJsonObjectCreatorNode {
    const last = siblings[siblings.length - 1];
    if (parentType !== 'array' || !last) {
      return this.createNode();
    }
    return this.cloneShape(last);
  }

  private cloneShape(node: IJsonObjectCreatorNode): IJsonObjectCreatorNode {
    return {
      ...node,
      id: this.createId(),
      literalValue: '',
      booleanValue: false,
      bindingPath: '',
      collapsed: false,
      children: node.children.map((child) => this.cloneShape(child)),
    };
  }

  private cloneDeep(node: IJsonObjectCreatorNode): IJsonObjectCreatorNode {
    return {
      ...node,
      id: this.createId(),
      children: node.children.map((child) => this.cloneDeep(child)),
    };
  }

  private duplicateNodeRecursive(nodes: IJsonObjectCreatorNode[], nodeId: string): boolean {
    const index = nodes.findIndex((node) => node.id === nodeId);
    if (index >= 0) {
      const copy = this.cloneDeep(nodes[index]);
      if (String(copy.key ?? '').trim()) {
        const used = new Set(nodes.map((node) => String(node.key ?? '').trim()));
        let suffix = 2;
        while (used.has(`${copy.key}${suffix}`)) {
          suffix += 1;
        }
        copy.key = `${copy.key}${suffix}`;
      }
      nodes.splice(index + 1, 0, copy);
      return true;
    }
    return nodes.some((node) => this.duplicateNodeRecursive(node.children, nodeId));
  }

  private splitDelimitedLine(line: string, delimiter: string): string[] {
    if (delimiter === '\t') {
      return line.split('\t');
    }
    const cells: string[] = [];
    let current = '';
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      if (char === '"') {
        if (quoted && line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (char === delimiter && !quoted) {
        cells.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    cells.push(current);
    return cells;
  }

  private collectNodeIssues(
    nodes: IJsonObjectCreatorNode[],
    parentType: JsonObjectCreatorContainerType,
    issues: Map<string, IJsonObjectCreatorIssue>,
  ): void {
    const usedKeys = new Set<string>();
    nodes.forEach((node) => {
      if (parentType === 'object') {
        const key = String(node.key ?? '').trim();
        if (!key) {
          if (this.nodeHasMeaningfulContent(node, 'object')) {
            issues.set(node.id, {
              field: 'key',
              message: this.t('objectCreator.issue.keyRequired', 'Give this field a name.'),
            });
          }
        } else if (usedKeys.has(key)) {
          issues.set(node.id, {
            field: 'key',
            message: this.t(
              'objectCreator.issue.keyDuplicate',
              'Another field here already has this name.',
            ),
          });
        } else {
          usedKeys.add(key);
        }
      }

      if (!issues.has(node.id)) {
        if (node.valueSource === 'binding') {
          if (!this.normalizeBindingPath(node.bindingPath)) {
            issues.set(node.id, {
              field: 'binding',
              message: this.t(
                'objectCreator.issue.bindingRequired',
                'Choose the form field or variable to take the value from.',
              ),
            });
          }
        } else if (node.valueType === 'number') {
          const rawValue = String(node.literalValue ?? '').trim();
          if (rawValue && !Number.isFinite(Number(rawValue))) {
            issues.set(node.id, {
              field: 'value',
              message: this.t('objectCreator.issue.numberInvalid', 'Use digits only, e.g. 12 or 4.5.'),
            });
          } else if (!rawValue && parentType === 'object' && String(node.key ?? '').trim()) {
            issues.set(node.id, {
              field: 'value',
              message: this.t('objectCreator.issue.numberRequired', 'Enter a number.'),
            });
          }
        }
      }

      if (this.isLiteralContainer(node)) {
        this.collectNodeIssues(node.children, node.valueType as JsonObjectCreatorContainerType, issues);
      }
    });
  }

  private countNodes(nodes: IJsonObjectCreatorNode[]): number {
    return nodes.reduce((total, node) => total + 1 + this.countNodes(node.children), 0);
  }

  private moveNodeRecursive(
    nodes: IJsonObjectCreatorNode[],
    nodeId: string,
    direction: -1 | 1,
  ): boolean {
    const index = nodes.findIndex((node) => node.id === nodeId);
    if (index >= 0) {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= nodes.length) {
        return false;
      }
      const [node] = nodes.splice(index, 1);
      nodes.splice(targetIndex, 0, node);
      return true;
    }
    return nodes.some((node) => this.moveNodeRecursive(node.children, nodeId, direction));
  }

  private initializeEditor(
    initialJson: string,
    fallbackRootType: JsonObjectCreatorContainerType,
  ): void {
    this.error.set('');
    this.loadWarning.set('');
    this.closePaste();
    const normalized = String(initialJson ?? '').trim();
    const defaultRootType: JsonObjectCreatorContainerType =
      fallbackRootType === 'array' ? 'array' : 'object';
    this.rootType.set(defaultRootType);
    this.nodes.set([]);
    if (normalized) {
      try {
        const parsed = JSON.parse(normalized);
        if (Array.isArray(parsed)) {
          this.rootType.set('array');
          this.nodes.set(parsed.map((item) => this.createNodeFromValue(item)));
        } else if (this.isPlainObject(parsed)) {
          this.rootType.set('object');
          this.nodes.set(this.createNodesFromObject(parsed as Record<string, unknown>));
        } else {
          this.loadWarning.set(
            this.t(
              'objectCreator.load.notContainer',
              'The current value is not a list or an object, so the builder starts empty. Applying replaces it.',
            ),
          );
        }
      } catch {
        this.loadWarning.set(
          this.t(
            'objectCreator.load.invalid',
            'The current text is not valid JSON, so the builder starts empty. Applying replaces it.',
          ),
        );
      }
    }
    this.viewMode.set(
      this.nodes().length > 0 && this.isTabular(this.rootType(), this.nodes()) ? 'table' : 'tree',
    );
  }

  private createNodesFromObject(value: Record<string, unknown>): IJsonObjectCreatorNode[] {
    return Object.entries(value).map(([key, currentValue]) =>
      this.createNodeFromValue(currentValue, key),
    );
  }

  private createNodeFromValue(value: unknown, key = ''): IJsonObjectCreatorNode {
    const base = { ...this.createNode(), key };
    if (Array.isArray(value)) {
      return {
        ...base,
        valueType: 'array',
        children: value.map((item) => this.createNodeFromValue(item)),
      };
    }
    if (this.isPlainObject(value)) {
      return {
        ...base,
        valueType: 'object',
        children: this.createNodesFromObject(value as Record<string, unknown>),
      };
    }
    if (typeof value === 'string' && this.isBindingToken(value)) {
      return { ...base, valueSource: 'binding', bindingPath: this.normalizeBindingPath(value) };
    }
    if (typeof value === 'number') {
      return { ...base, valueType: 'number', literalValue: String(value) };
    }
    if (typeof value === 'boolean') {
      return { ...base, valueType: 'boolean', booleanValue: value };
    }
    if (value === null) {
      return { ...base, valueType: 'null' };
    }
    return {
      ...base,
      literalValue: typeof value === 'string' ? value : String(value ?? ''),
    };
  }

  private buildRootValue(
    nodes: IJsonObjectCreatorNode[],
    strict: boolean,
  ): Record<string, unknown> | unknown[] {
    return this.rootType() === 'array'
      ? this.buildArrayValue(nodes, strict, '$')
      : this.buildObjectValue(nodes, strict, '$');
  }

  private buildObjectValue(
    nodes: IJsonObjectCreatorNode[],
    strict: boolean,
    path: string,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    const usedKeys = new Set<string>();
    nodes.forEach((node, index) => {
      const key = String(node.key ?? '').trim();
      if (!key) {
        if (strict && this.nodeHasMeaningfulContent(node, 'object')) {
          throw new Error(`Field #${index + 1} at path "${path}" must have a property name.`);
        }
        return;
      }
      if (usedKeys.has(key) && strict) {
        throw new Error(`Duplicate property name: ${key}`);
      }
      usedKeys.add(key);
      result[key] = this.buildNodeValue(node, strict, `${path}.${key}`);
    });
    return result;
  }

  private buildArrayValue(
    nodes: IJsonObjectCreatorNode[],
    strict: boolean,
    path: string,
  ): unknown[] {
    const result: unknown[] = [];
    nodes.forEach((node, index) => {
      if (!this.nodeHasMeaningfulContent(node, 'array')) {
        return;
      }
      result.push(this.buildNodeValue(node, strict, `${path}[${index}]`));
    });
    return result;
  }

  private buildNodeValue(node: IJsonObjectCreatorNode, strict: boolean, path: string): unknown {
    if (node.valueSource === 'binding') {
      const bindingPath = this.normalizeBindingPath(node.bindingPath);
      if (!bindingPath) {
        if (strict) {
          throw new Error(`Field "${path}" must have a selected data path.`);
        }
        return '';
      }
      return this.wrapBindingPath(bindingPath);
    }
    if (node.valueType === 'object') {
      return this.buildObjectValue(node.children, strict, path);
    }
    if (node.valueType === 'array') {
      return this.buildArrayValue(node.children, strict, path);
    }
    if (node.valueType === 'number') {
      return this.parseNumberValue(node.literalValue, strict, path);
    }
    if (node.valueType === 'boolean') {
      return Boolean(node.booleanValue);
    }
    if (node.valueType === 'null') {
      return null;
    }
    return String(node.literalValue ?? '');
  }

  private parseNumberValue(rawValue: string, strict: boolean, path: string): number {
    const trimmed = String(rawValue ?? '').trim();
    if (!trimmed) {
      if (strict) {
        throw new Error(`Field "${path}" must have a numeric value.`);
      }
      return 0;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
    if (strict) {
      throw new Error(`Field "${path}" must have a valid number.`);
    }
    return 0;
  }

  /**
   * Whether a row should end up in the JSON. Empty list items are skipped so a half filled
   * list does not produce blank entries; a named field always counts.
   */
  private nodeHasMeaningfulContent(
    node: IJsonObjectCreatorNode,
    _parentType: JsonObjectCreatorContainerType,
  ): boolean {
    if (String(node.key ?? '').trim()) {
      return true;
    }
    if (node.valueSource === 'binding') {
      return Boolean(this.normalizeBindingPath(node.bindingPath));
    }
    if (node.valueType === 'object' || node.valueType === 'array') {
      return node.children.some((child) =>
        this.nodeHasMeaningfulContent(child, node.valueType === 'object' ? 'object' : 'array'),
      );
    }
    if (node.valueType === 'string' || node.valueType === 'number') {
      return String(node.literalValue ?? '').trim().length > 0;
    }
    return node.valueType === 'boolean' || node.valueType === 'null';
  }

  private findNodeById(
    nodes: IJsonObjectCreatorNode[],
    nodeId: string,
  ): IJsonObjectCreatorNode | null {
    for (const node of nodes) {
      if (node.id === nodeId) {
        return node;
      }
      const nested = this.findNodeById(node.children, nodeId);
      if (nested) {
        return nested;
      }
    }
    return null;
  }

  private removeNodeRecursive(
    nodes: IJsonObjectCreatorNode[],
    nodeId: string,
  ): IJsonObjectCreatorNode[] {
    return nodes
      .filter((node) => node.id !== nodeId)
      .map((node) => ({
        ...node,
        children: this.removeNodeRecursive(node.children, nodeId),
      }));
  }

  private touchNodes(): void {
    this.nodes.set([...this.nodes()]);
  }

  private createNode(): IJsonObjectCreatorNode {
    return {
      id: this.createId(),
      key: '',
      valueType: 'string',
      valueSource: 'literal',
      literalValue: '',
      booleanValue: false,
      bindingPath: '',
      collapsed: false,
      children: [],
    };
  }

  private createId(): string {
    return `json-node-${Math.random().toString(36).slice(2, 11)}`;
  }

  private isPlainObject(value: unknown): boolean {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  private isContainerType(value: unknown): value is JsonObjectCreatorContainerType {
    return value === 'object' || value === 'array';
  }

  private isLiteralContainer(node: IJsonObjectCreatorNode): boolean {
    return node.valueSource === 'literal' && this.isContainerType(node.valueType);
  }

  private normalizeValueType(value: unknown): JsonObjectCreatorValueType {
    switch (value) {
      case 'number':
      case 'boolean':
      case 'null':
      case 'object':
      case 'array':
        return value;
      default:
        return 'string';
    }
  }

  private normalizeBindingPath(value: unknown): string {
    return String(value ?? '')
      .trim()
      .replace(/^\{+/, '')
      .replace(/\}+$/, '')
      .trim();
  }

  private wrapBindingPath(path: string): string {
    return `{${this.normalizeBindingPath(path)}}`;
  }

  private isBindingToken(value: string): boolean {
    return /^\{[^{}]+\}$/.test(String(value ?? '').trim());
  }
}
