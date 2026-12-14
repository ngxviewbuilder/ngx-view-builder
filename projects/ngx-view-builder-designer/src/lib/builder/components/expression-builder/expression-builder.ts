import { builderTestId } from '../../utils/builder-test-id';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CreatorStructureService,
  NvbIcon,
  NvbSelect,
  UiTranslatePipe,
  UiTranslationService,
} from '@ngxviewbuilder/runtime';
import {
  composeCondition,
  composeExpression,
  createDefaultState,
  createEmptyCondition,
  EXPRESSION_OPERATORS,
  getConditionIssue,
  getOperatorsForType,
  isValuelessElementType,
  mapElementTypeToFieldType,
  normalizePath,
  parseExpression,
  type ConditionIssue,
  type ExpressionFieldType,
  type ExpressionJoin,
  type ExpressionOperatorId,
  type ExpressionResultKind,
  type ExpressionResultMode,
  type IExpressionBuilderState,
  type IExpressionCondition,
  type IExpressionField,
  type IExpressionFieldOption,
  type IExpressionResult,
} from './expression-builder.model';

export interface IExpressionSummaryPart {
  text: string;
  kind: 'keyword' | 'field' | 'operator' | 'value';
}

/**
 * Visual editor for condition and value expressions, written for people who do not know the
 * expression syntax: pick a field, pick what should be true about it, type a value. It reads
 * the current expression back into rows, explains the result as a plain sentence, and shows
 * the generated code underneath so the syntax can be learned along the way.
 *
 * It only emits `expressionChange` after the person edits something, and never while it is
 * showing an expression it could not read, so opening it is always safe.
 */
@Component({
  selector: 'nvb-expression-builder',
  standalone: true,
  imports: [FormsModule, NvbIcon, NvbSelect, UiTranslatePipe],
  templateUrl: './expression-builder.html',
  styleUrl: './expression-builder.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class NvbExpressionBuilder {
  /** Test ids: `builder-nvb-expression-builder-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('nvb-expression-builder');

  /** The current expression text; edits made elsewhere are read back in. */
  expression = input<string>('');
  /** `value` expressions return one of two results instead of true or false. */
  resultKind = input<ExpressionResultKind>('condition');
  /** Paths beyond the form's own fields, such as variables or `row.*` tokens. */
  extraPaths = input<string[]>([]);
  /** What the expression controls, e.g. "Visible if", used to phrase the summary. */
  contextLabel = input<string>('');

  expressionChange = output<string>();

  private structureService = inject(CreatorStructureService);
  private translation = inject(UiTranslationService);

  state = signal<IExpressionBuilderState>(createDefaultState('condition'));
  /** True while the expression could not be read; the builder then stays hands-off. */
  unsupported = signal<boolean>(false);
  unsupportedExpression = signal<string>('');
  copyState = signal<'idle' | 'copied'>('idle');

  private lastEmitted: string | null = null;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  readonly fields = computed<IExpressionField[]>(() =>
    this.buildFields(this.structureService.getStructure()?.elements ?? {}, this.extraPaths()),
  );

  private readonly fieldMap = computed(
    () => new Map(this.fields().map((field) => [field.path, field] as const)),
  );

  readonly generatedExpression = computed(() =>
    composeExpression(this.state(), (path) => this.getFieldType(path)),
  );

  readonly incompleteCount = computed(
    () =>
      this.state().conditions.filter((condition) => this.getIssue(condition) !== null).length,
  );

  readonly summary = computed<IExpressionSummaryPart[]>(() => this.buildSummary(this.state()));

  readonly resultModes: Array<{ value: ExpressionResultMode; key: string; fallback: string }> = [
    { value: 'text', key: 'expressionBuilder.result.text', fallback: 'Text' },
    { value: 'number', key: 'expressionBuilder.result.number', fallback: 'Number' },
    { value: 'boolean', key: 'expressionBuilder.result.boolean', fallback: 'Yes / No' },
    { value: 'field', key: 'expressionBuilder.result.field', fallback: 'Value of a field' },
    { value: 'null', key: 'expressionBuilder.result.null', fallback: 'Nothing (empty)' },
    { value: 'expression', key: 'expressionBuilder.result.expression', fallback: 'Formula' },
  ];

  constructor() {
    effect(() => {
      const expression = String(this.expression() ?? '');
      const resultKind = this.resultKind();
      untracked(() => {
        if (this.lastEmitted !== null && expression.trim() === this.lastEmitted.trim()) {
          return;
        }
        this.load(expression, resultKind);
      });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Field helpers used by the template                               */
  /* ---------------------------------------------------------------- */

  getField(path: string): IExpressionField | null {
    return this.fieldMap().get(normalizePath(path)) ?? null;
  }

  getFieldType(path: string): ExpressionFieldType {
    const normalized = normalizePath(path);
    const known = this.fieldMap().get(normalized);
    if (known) {
      return known.type;
    }
    // `team.name` inside a panel: fall back to the root element's type.
    const root = normalized.split(/[.[]/)[0];
    return root && root !== normalized ? (this.fieldMap().get(root)?.type ?? 'unknown') : 'unknown';
  }

  getFieldIcon(path: string): string {
    switch (this.getFieldType(path)) {
      case 'number':
        return 'pin';
      case 'boolean':
        return 'check_box';
      case 'date':
        return 'calendar_month';
      case 'array':
        return 'format_list_bulleted';
      case 'string':
        return 'title';
      default:
        return 'data_object';
    }
  }

  getFieldTypeLabel(path: string): string {
    const type = this.getFieldType(path);
    const labels: Record<ExpressionFieldType, [string, string]> = {
      number: ['expressionBuilder.type.number', 'Number'],
      boolean: ['expressionBuilder.type.boolean', 'Yes / No'],
      date: ['expressionBuilder.type.date', 'Date'],
      array: ['expressionBuilder.type.array', 'List'],
      string: ['expressionBuilder.type.string', 'Text'],
      unknown: ['expressionBuilder.type.unknown', 'Any value'],
    };
    return this.t(...labels[type]);
  }

  getOperators(condition: IExpressionCondition): ExpressionOperatorId[] {
    const operators = getOperatorsForType(this.getFieldType(condition.field));
    return operators.includes(condition.operator)
      ? operators
      : [...operators, condition.operator];
  }

  getOperatorLabel(operator: ExpressionOperatorId, fieldPath: string): string {
    const type = this.getFieldType(fieldPath);
    if (type === 'boolean' && (operator === 'eq' || operator === 'neq')) {
      return operator === 'eq'
        ? this.t('expressionBuilder.op.is', 'is')
        : this.t('expressionBuilder.op.isNot', 'is not');
    }
    if (type === 'date') {
      const dateLabels: Partial<Record<ExpressionOperatorId, [string, string]>> = {
        eq: ['expressionBuilder.op.date.eq', 'is on'],
        neq: ['expressionBuilder.op.date.neq', 'is not on'],
        gt: ['expressionBuilder.op.date.gt', 'is after'],
        gte: ['expressionBuilder.op.date.gte', 'is on or after'],
        lt: ['expressionBuilder.op.date.lt', 'is before'],
        lte: ['expressionBuilder.op.date.lte', 'is on or before'],
      };
      const label = dateLabels[operator];
      if (label) {
        return this.t(...label);
      }
    }
    if (type === 'array') {
      if (operator === 'contains') {
        return this.t('expressionBuilder.op.array.contains', 'includes');
      }
      if (operator === 'notContains') {
        return this.t('expressionBuilder.op.array.notContains', 'does not include');
      }
    }
    const labels: Record<ExpressionOperatorId, [string, string]> = {
      eq: ['expressionBuilder.op.eq', 'is equal to'],
      neq: ['expressionBuilder.op.neq', 'is not equal to'],
      gt: ['expressionBuilder.op.gt', 'is greater than'],
      gte: ['expressionBuilder.op.gte', 'is greater than or equal to'],
      lt: ['expressionBuilder.op.lt', 'is less than'],
      lte: ['expressionBuilder.op.lte', 'is less than or equal to'],
      contains: ['expressionBuilder.op.contains', 'contains'],
      notContains: ['expressionBuilder.op.notContains', 'does not contain'],
      startsWith: ['expressionBuilder.op.startsWith', 'starts with'],
      endsWith: ['expressionBuilder.op.endsWith', 'ends with'],
      empty: ['expressionBuilder.op.empty', 'is empty'],
      notEmpty: ['expressionBuilder.op.notEmpty', 'is not empty'],
    };
    return this.t(...labels[operator]);
  }

  needsValue(condition: IExpressionCondition): boolean {
    return EXPRESSION_OPERATORS[condition.operator]?.needsValue ?? true;
  }

  /** Which control the value cell shows for this condition. */
  getValueControl(
    condition: IExpressionCondition,
  ): 'field' | 'options' | 'boolean' | 'number' | 'date' | 'text' {
    if (condition.valueSource === 'field') {
      return 'field';
    }
    const field = this.getField(condition.field);
    const type = this.getFieldType(condition.field);
    if (type === 'boolean' && condition.literalType !== 'string') {
      return 'boolean';
    }
    if (field?.options.length && ['eq', 'neq', 'contains', 'notContains'].includes(condition.operator)) {
      return 'options';
    }
    if (type === 'number' && condition.literalType !== 'string') {
      return 'number';
    }
    if (type === 'date') {
      return 'date';
    }
    return 'text';
  }

  getFieldOptions(condition: IExpressionCondition): IExpressionFieldOption[] {
    const options = this.getField(condition.field)?.options ?? [];
    const current = String(condition.value ?? '');
    if (current && !options.some((option) => option.value === current)) {
      return [...options, { value: current, label: current }];
    }
    return options;
  }

  getIssue(condition: IExpressionCondition): ConditionIssue {
    return getConditionIssue(condition, this.getFieldType(condition.field));
  }

  getIssueMessage(condition: IExpressionCondition): string {
    switch (this.getIssue(condition)) {
      case 'field':
        return this.t('expressionBuilder.issue.field', 'Choose a field.');
      case 'value':
        return condition.valueSource === 'field'
          ? this.t('expressionBuilder.issue.valueField', 'Choose the field to compare with.')
          : this.t('expressionBuilder.issue.value', 'Enter a value.');
      case 'number':
        return this.t('expressionBuilder.issue.number', 'Enter a number, e.g. 18 or 2.5.');
      default:
        return '';
    }
  }

  /* ---------------------------------------------------------------- */
  /* Editing                                                          */
  /* ---------------------------------------------------------------- */

  setJoin(join: ExpressionJoin): void {
    this.commit({ ...this.state(), join });
  }

  addCondition(): void {
    const state = this.state();
    this.commit({ ...state, conditions: [...state.conditions, createEmptyCondition()] });
  }

  removeCondition(id: string): void {
    const state = this.state();
    const conditions = state.conditions.filter((condition) => condition.id !== id);
    this.commit({
      ...state,
      conditions: conditions.length ? conditions : [createEmptyCondition()],
    });
  }

  duplicateCondition(id: string): void {
    const state = this.state();
    const index = state.conditions.findIndex((condition) => condition.id === id);
    if (index < 0) {
      return;
    }
    const copy = { ...state.conditions[index], id: createEmptyCondition().id };
    const conditions = [...state.conditions];
    conditions.splice(index + 1, 0, copy);
    this.commit({ ...state, conditions });
  }

  onFieldChange(condition: IExpressionCondition, value: string): void {
    const field = normalizePath(value);
    const type = this.getFieldType(field);
    const operators = getOperatorsForType(type);
    this.patchCondition(condition.id, {
      field,
      operator: operators.includes(condition.operator) ? condition.operator : operators[0],
      value: type === 'boolean' ? 'true' : '',
      literalType: 'auto',
    });
  }

  onOperatorChange(condition: IExpressionCondition, operator: string): void {
    this.patchCondition(condition.id, {
      operator: operator as ExpressionOperatorId,
      literalType: 'auto',
    });
  }

  onValueChange(condition: IExpressionCondition, value: string): void {
    this.patchCondition(condition.id, { value: String(value ?? '') });
  }

  onValueFieldChange(condition: IExpressionCondition, value: string): void {
    this.patchCondition(condition.id, { valueField: normalizePath(value) });
  }

  toggleValueSource(condition: IExpressionCondition): void {
    const toField = condition.valueSource === 'value';
    this.patchCondition(condition.id, {
      valueSource: toField ? 'field' : 'value',
      literalType: 'auto',
      value: !toField && this.getFieldType(condition.field) === 'boolean' ? 'true' : condition.value,
    });
  }

  setUsesResult(usesResult: boolean): void {
    this.commit({ ...this.state(), usesResult });
  }

  onResultModeChange(which: 'whenTrue' | 'whenFalse', mode: string): void {
    const nextMode = mode as ExpressionResultMode;
    const value = nextMode === 'boolean' ? (which === 'whenTrue' ? 'true' : 'false') : '';
    this.patchResult(which, { mode: nextMode, value });
  }

  onResultValueChange(which: 'whenTrue' | 'whenFalse', value: string): void {
    this.patchResult(which, { value: String(value ?? '') });
  }

  isResultIncomplete(result: IExpressionResult): boolean {
    if (result.mode === 'number') {
      return !/^-?\d+(\.\d+)?$/.test(result.value.trim());
    }
    if (result.mode === 'field' || result.mode === 'expression') {
      return !result.value.trim();
    }
    return false;
  }

  /** Throws away an expression the builder could not read and starts from an empty row. */
  startOver(): void {
    this.unsupported.set(false);
    this.unsupportedExpression.set('');
    this.state.set(createDefaultState(this.resultKind()));
  }

  async copyExpression(): Promise<void> {
    const text = this.generatedExpression();
    try {
      await navigator.clipboard?.writeText(text);
      this.copyState.set('copied');
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }
      this.copyTimer = setTimeout(() => this.copyState.set('idle'), 1600);
    } catch {
      this.copyState.set('idle');
    }
  }

  trackCondition(_: number, condition: IExpressionCondition): string {
    return condition.id;
  }

  /* ---------------------------------------------------------------- */
  /* Internals                                                        */
  /* ---------------------------------------------------------------- */

  private load(expression: string, resultKind: ExpressionResultKind): void {
    const parsed = parseExpression(expression, resultKind);
    if (parsed) {
      this.state.set(parsed);
      this.unsupported.set(false);
      this.unsupportedExpression.set('');
    } else {
      this.state.set(createDefaultState(resultKind));
      this.unsupported.set(true);
      this.unsupportedExpression.set(expression.trim());
    }
    this.lastEmitted = expression;
  }

  private patchCondition(id: string, patch: Partial<IExpressionCondition>): void {
    const state = this.state();
    this.commit({
      ...state,
      conditions: state.conditions.map((condition) =>
        condition.id === id ? { ...condition, ...patch } : condition,
      ),
    });
  }

  private patchResult(which: 'whenTrue' | 'whenFalse', patch: Partial<IExpressionResult>): void {
    const state = this.state();
    this.commit({ ...state, [which]: { ...state[which], ...patch } });
  }

  private commit(state: IExpressionBuilderState): void {
    this.state.set(state);
    const expression = composeExpression(state, (path) => this.getFieldType(path));
    this.lastEmitted = expression;
    this.expressionChange.emit(expression);
  }

  private buildFields(
    elements: Record<string, unknown>,
    extraPaths: string[],
  ): IExpressionField[] {
    const byPath = new Map<string, IExpressionField>();
    Object.entries(elements).forEach(([path, raw]) => {
      const element = (raw ?? {}) as Record<string, unknown>;
      const elementType = String(element['type'] ?? '').trim();
      if (isValuelessElementType(elementType)) {
        return;
      }
      const label = String(element['label'] ?? element['title'] ?? '').trim();
      byPath.set(path, {
        path,
        label: label && label !== path ? `${label} (${path})` : path,
        type: mapElementTypeToFieldType(elementType),
        elementType,
        options: this.readOptions(element['options']),
        isFormField: true,
      });
    });
    const elementNames = new Set(Object.keys(elements));
    extraPaths.forEach((rawPath) => {
      const path = normalizePath(rawPath);
      // Completion lists also carry sample expressions; only plain paths are fields. A page
      // or a panel has no value of its own, so its bare name is not a field either.
      if (
        !path ||
        byPath.has(path) ||
        elementNames.has(path) ||
        !/^[A-Za-z_$][\w$.[\]]*$/.test(path) ||
        path.endsWith('.')
      ) {
        return;
      }
      byPath.set(path, {
        path,
        label: this.contextFieldLabel(path),
        type: 'unknown',
        elementType: '',
        options: [],
        isFormField: false,
      });
    });
    return Array.from(byPath.values()).sort((a, b) =>
      a.isFormField === b.isFormField ? a.label.localeCompare(b.label) : a.isFormField ? -1 : 1,
    );
  }

  /**
   * Values that come from where the rule runs rather than from a field, in words: the page
   * address, data the host app passed in, the current row of a table or repeater.
   */
  private contextFieldLabel(path: string): string {
    const say = (key: string, fallback: string, rest = ''): string => {
      const head = this.translation.translate(key, fallback);
      return rest ? `${head} · ${rest}` : head;
    };
    if (path === 'value') {
      return say('expressionBuilder.context.value', "This field's value");
    }
    if (path === 'parentIndex') {
      return say('expressionBuilder.context.parentIndex', 'Position of the parent row');
    }
    if (path === 'row') {
      return say('expressionBuilder.context.row', 'Current row');
    }
    const prefixes: Array<[string, string, string]> = [
      ['__route.', 'expressionBuilder.context.route', 'Page address'],
      ['__external.', 'expressionBuilder.context.external', 'From the app'],
      ['__table.', 'expressionBuilder.context.table', 'Table'],
      ['row.', 'expressionBuilder.context.row', 'Current row'],
      ['item.', 'expressionBuilder.context.item', 'Current item'],
      ['panel.', 'expressionBuilder.context.panel', 'Current panel entry'],
    ];
    const match = prefixes.find(([prefix]) => path.startsWith(prefix));
    return match ? say(match[1], match[2], path.slice(match[0].length)) : path;
  }

  private readOptions(raw: unknown): IExpressionFieldOption[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw
      .map((option) => {
        if (option && typeof option === 'object') {
          const record = option as Record<string, unknown>;
          const value = String(record['value'] ?? '').trim();
          const label = String(record['label'] ?? '').trim();
          return value ? { value, label: label && label !== value ? `${label} (${value})` : value } : null;
        }
        const value = String(option ?? '').trim();
        return value ? { value, label: value } : null;
      })
      .filter((option): option is IExpressionFieldOption => Boolean(option));
  }

  private buildSummary(state: IExpressionBuilderState): IExpressionSummaryPart[] {
    const complete = state.conditions.filter(
      (condition) => composeCondition(condition, this.getFieldType(condition.field)) !== null,
    );
    if (!complete.length) {
      return [];
    }
    const parts: IExpressionSummaryPart[] = [
      { kind: 'keyword', text: this.t('expressionBuilder.summary.when', 'When') },
    ];
    complete.forEach((condition, index) => {
      if (index > 0) {
        parts.push({
          kind: 'keyword',
          text:
            state.join === '&&'
              ? this.t('expressionBuilder.summary.and', 'and')
              : this.t('expressionBuilder.summary.or', 'or'),
        });
      }
      parts.push({ kind: 'field', text: this.describeField(condition.field) });
      parts.push({ kind: 'operator', text: this.getOperatorLabel(condition.operator, condition.field) });
      if (this.needsValue(condition)) {
        parts.push({ kind: 'value', text: this.describeValue(condition) });
      }
    });
    if (state.usesResult) {
      parts.push({ kind: 'keyword', text: this.t('expressionBuilder.summary.then', 'the result is') });
      parts.push({ kind: 'value', text: this.describeResult(state.whenTrue) });
      parts.push({ kind: 'keyword', text: this.t('expressionBuilder.summary.otherwise', 'otherwise') });
      parts.push({ kind: 'value', text: this.describeResult(state.whenFalse) });
    }
    return parts;
  }

  private describeField(path: string): string {
    const field = this.getField(path);
    if (!field?.isFormField) {
      return path;
    }
    const label = field.label.replace(/\s\([^()]*\)$/, '');
    return label || path;
  }

  private describeValue(condition: IExpressionCondition): string {
    if (condition.valueSource === 'field') {
      return this.describeField(condition.valueField);
    }
    const control = this.getValueControl(condition);
    if (control === 'boolean') {
      return condition.value === 'false'
        ? this.t('expressionBuilder.value.no', 'No')
        : this.t('expressionBuilder.value.yes', 'Yes');
    }
    if (control === 'options') {
      const option = this.getField(condition.field)?.options.find(
        (item) => item.value === condition.value,
      );
      if (option) {
        return `“${option.label.replace(/\s\([^()]*\)$/, '')}”`;
      }
    }
    return control === 'number' ? condition.value : `“${condition.value}”`;
  }

  private describeResult(result: IExpressionResult): string {
    switch (result.mode) {
      case 'text':
        return `“${result.value}”`;
      case 'boolean':
        return result.value === 'false'
          ? this.t('expressionBuilder.value.no', 'No')
          : this.t('expressionBuilder.value.yes', 'Yes');
      case 'null':
        return this.t('expressionBuilder.result.nothing', 'nothing');
      case 'field':
        return this.describeField(result.value) || '…';
      default:
        return result.value || '…';
    }
  }

  private t(key: string, fallback: string): string {
    return this.translation.translate(key, fallback);
  }
}
