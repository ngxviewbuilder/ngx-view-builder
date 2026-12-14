import { elements as LIBRARY_ELEMENTS } from '@ngxviewbuilder/designer';
import { englishTranslate, NvbTranslate } from '../i18n/plugin-i18n';
import type {
  IViewLogicEdge,
  IViewLogicGraph,
  IViewLogicIssue,
  IViewLogicNode,
  IViewLogicRule,
  IViewLogicTrace,
  ViewLogicKind,
  ViewLogicSegment,
} from './view-logic.types';

export interface IViewLogicOptions {
  /**
   * Names the host provides at run time (runtime variables, context keys). References to
   * them are fine, so they become variable nodes instead of "not in this view" warnings.
   */
  externalNames?: string[];
  /** Element type labels for custom elements the library list does not know. */
  typeLabels?: Record<string, string>;
  /**
   * Gives the words the sentences are made of, in the builder's language. Without it the
   * sentences are English.
   */
  translate?: NvbTranslate;
}

type AnyRecord = Record<string, unknown>;

/**
 * The element keys that make an element behave differently, in reading order. Their words
 * are `logic.<key>.when`, `.always` and `.never`.
 */
const CONDITION_KEYS: Array<{ key: string; kind: ViewLogicKind; constants: boolean }> = [
  { key: 'visibleIf', kind: 'visibility', constants: true },
  { key: 'requireIf', kind: 'required', constants: true },
  { key: 'disableIf', kind: 'locked', constants: true },
  { key: 'readonlyIf', kind: 'locked', constants: true },
  { key: 'resetIf', kind: 'reset', constants: true },
  { key: 'expression', kind: 'value', constants: false },
];

/** Context names the runtime fills in itself; a reference to them is never broken. */
const CONTEXT_ROOTS = new Set(['item', 'row', 'panel', 'value', 'index', 'data', 'parent', 'this', 'true', 'false', 'null']);

/** Event triggers with words of their own (`logic.trigger.<name>`). */
const KNOWN_TRIGGERS = new Set(['click', 'submit', 'input', 'change', 'blur', 'focus', 'beforeLoad', 'onLoad', 'afterLoad', 'always']);

/** View trigger events with words of their own (`logic.event.<name>`). */
const KNOWN_EVENTS = new Set(['beforeLoad', 'onLoad', 'afterLoad', 'valueChanged', 'pageChanged', 'dialogClosed', 'validated', 'completed', 'saveRequested']);

/** Validators with a sentence of their own (`logic.validator.<type>`). */
const KNOWN_VALIDATORS = new Set(['required', 'minlength', 'maxlength', 'min', 'max', 'pattern', 'email', 'strictoptions']);

const LIBRARY_BY_TYPE = new Map(LIBRARY_ELEMENTS.map((item) => [String(item.type), item] as const));

/** Builds the logic graph of a view. Pure: the same structure always gives the same graph. */
export function analyzeViewLogic(structure: unknown, options: IViewLogicOptions = {}): IViewLogicGraph {
  return new ViewLogicBuilder(asRecord(structure), options).build();
}

/** Everything a node depends on and everything it changes, through any number of links. */
export function traceViewLogic(graph: IViewLogicGraph, nodeId: string): IViewLogicTrace | null {
  const node = graph.nodes.find((item) => item.id === nodeId);
  if (!node) {
    return null;
  }
  const walk = (forward: boolean): Array<{ id: string; depth: number }> => {
    const seen = new Map<string, number>([[nodeId, 0]]);
    const queue = [nodeId];
    while (queue.length > 0) {
      const current = queue.shift() as string;
      const depth = seen.get(current) as number;
      graph.edges.forEach((edge) => {
        const next = forward
          ? edge.from === current
            ? edge.to
            : null
          : edge.to === current
            ? edge.from
            : null;
        if (next && !seen.has(next)) {
          seen.set(next, depth + 1);
          queue.push(next);
        }
      });
    }
    seen.delete(nodeId);
    return Array.from(seen, ([id, depth]) => ({ id, depth })).sort((a, b) => a.depth - b.depth);
  };
  return { node, upstream: walk(false), downstream: walk(true) };
}

/** Turns segments back into plain text, references by their label. */
export function segmentsToText(segments: ViewLogicSegment[]): string {
  return segments
    .map((segment) => ('ref' in segment ? segment.label : segment.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Array functions whose second argument is evaluated once per entry of the first. */
const AGGREGATE_FUNCTIONS = [
  'sumArray', 'sumInArray', 'avgArray', 'avgInArray', 'minArray', 'minInArray', 'maxArray',
  'maxInArray', 'countArray', 'countInArray', 'filterArray', 'findInArray', 'existsInArray',
  'mapArray', 'joinArray', 'joinInArray', 'getFirst', 'getLast', 'firstInArray', 'lastInArray',
  'collectValuesFrom',
];

const AGGREGATE_KEYWORDS = new Set(['in', 'true', 'false', 'null', 'undefined', 'and', 'or', 'not']);

/** The top level arguments of the call whose `(` is at `open`. */
function splitCallArguments(text: string, open: number): string[] {
  const args: string[] = [];
  let depth = 0;
  let quote = '';
  let start = open + 1;
  for (let index = open; index < text.length; index++) {
    const character = text[index];
    if (quote) {
      if (character === '\\') {
        index++;
      } else if (character === quote) {
        quote = '';
      }
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '(' || character === '[' || character === '{') {
      depth++;
    } else if (character === ')' || character === ']' || character === '}') {
      depth--;
      if (depth === 0) {
        args.push(text.slice(start, index));
        return args;
      }
    } else if (character === ',' && depth === 1) {
      args.push(text.slice(start, index));
      start = index + 1;
    }
  }
  return args;
}

export function elementNodeId(path: string): string {
  return `el:${path}`;
}

class ViewLogicBuilder {
  private readonly nodes = new Map<string, IViewLogicNode>();

  private readonly rules: IViewLogicRule[] = [];

  private readonly issues: IViewLogicIssue[] = [];

  private readonly pages: Array<{ name: string; label: string }> = [];

  /** Element definitions by path, so rules can be read once every node exists. */
  private readonly definitions = new Map<string, AnyRecord>();

  /** Bare element names to the paths that carry them, for `{city}` style references. */
  private readonly pathsByName = new Map<string, string[]>();

  private readonly dataSourceNames = new Set<string>();

  private readonly variableNames = new Set<string>();

  private order = 0;

  private ruleCounter = 0;

  private readonly t: NvbTranslate;

  constructor(
    private readonly structure: AnyRecord,
    private readonly options: IViewLogicOptions,
  ) {
    this.t = options.translate ?? englishTranslate;
  }

  build(): IViewLogicGraph {
    this.collectElements();
    this.collectDataSources();
    this.collectVariables();

    this.definitions.forEach((definition, path) => this.readElementRules(path, definition));
    this.readDataSourceRules();
    this.readVariableRules();
    this.readAutomation('rules');
    this.readAutomation('triggers');

    const edges = this.buildEdges();
    this.findCycles(edges);

    return {
      nodes: Array.from(this.nodes.values()).sort((a, b) => a.order - b.order),
      rules: this.rules,
      edges,
      issues: this.issues,
      pages: this.pages,
    };
  }

  // ── Nodes ────────────────────────────────────────────────────────────────────

  private collectElements(): void {
    const elementsMap = asRecord(this.structure['elements']);
    const pages = Array.isArray(this.structure['pages']) ? (this.structure['pages'] as unknown[]) : [];

    pages.forEach((rawPage) => {
      const page = asRecord(rawPage);
      const pageName = String(page['name'] ?? '').trim();
      const pageLabel = plainText(asRecord(elementsMap[pageName])['label']) || pageName;
      this.pages.push({ name: pageName, label: pageLabel });
      this.walkLayout(page['rows'], { pageName, pageLabel, parentPath: '', parentDefinition: null });
    });

    // Elements defined but not placed anywhere (dialogs opened by events, leftovers).
    Object.entries(elementsMap).forEach(([name, raw]) => {
      const definition = asRecord(raw);
      if (String(definition['type'] ?? '') === 'page' || this.definitions.has(name)) {
        return;
      }
      this.addElement(name, definition, { pageName: '', pageLabel: '', parentPath: '' });
    });

    // Panel children never laid out, and dynamic table columns.
    Array.from(this.definitions.entries()).forEach(([path, definition]) => this.addUnplacedChildren(path, definition));
  }

  private walkLayout(
    value: unknown,
    context: { pageName: string; pageLabel: string; parentPath: string; parentDefinition: AnyRecord | null },
  ): void {
    if (Array.isArray(value)) {
      value.forEach((item) => this.walkLayout(item, context));
      return;
    }
    if (!value || typeof value !== 'object') {
      return;
    }
    const node = value as AnyRecord;
    const ref = String(node['elementRef'] ?? '').trim();
    let next = context;
    if (ref) {
      const templateChild = asRecord(asRecord(context.parentDefinition?.['template'])[ref]);
      const isTemplateChild = Object.keys(templateChild).length > 0;
      const definition = isTemplateChild ? templateChild : asRecord(asRecord(this.structure['elements'])[ref]);
      const path = isTemplateChild && context.parentPath ? `${context.parentPath}.${ref}` : ref;
      if (!this.definitions.has(path) && Object.keys(definition).length > 0) {
        this.addElement(path, definition, context);
      }
      next = { ...context, parentPath: path, parentDefinition: definition };
    }
    Object.entries(node).forEach(([key, child]) => {
      if (key !== 'elementRef' && child && typeof child === 'object') {
        this.walkLayout(child, next);
      }
    });
  }

  private addUnplacedChildren(path: string, definition: AnyRecord): void {
    const template = asRecord(definition['template']);
    Object.entries(template).forEach(([name, raw]) => {
      const childPath = `${path}.${name}`;
      if (!this.definitions.has(childPath)) {
        const parentNode = this.nodes.get(elementNodeId(path));
        this.addElement(childPath, asRecord(raw), {
          pageName: parentNode?.pageName ?? '',
          pageLabel: parentNode?.pageLabel ?? '',
          parentPath: path,
        });
        this.addUnplacedChildren(childPath, asRecord(raw));
      }
    });
    if (String(definition['type'] ?? '') === 'dynamicTable' && Array.isArray(definition['columns'])) {
      (definition['columns'] as unknown[]).forEach((rawColumn) => {
        const column = asRecord(rawColumn);
        const name = String(column['name'] ?? '').trim();
        const childPath = `${path}.${name}`;
        if (name && !this.definitions.has(childPath)) {
          const parentNode = this.nodes.get(elementNodeId(path));
          this.addElement(childPath, column, {
            pageName: parentNode?.pageName ?? '',
            pageLabel: parentNode?.pageLabel ?? '',
            parentPath: path,
          });
        }
      });
    }
  }

  private addElement(
    path: string,
    definition: AnyRecord,
    context: { pageName: string; pageLabel: string; parentPath: string },
  ): void {
    const type = String(definition['type'] ?? '').trim();
    const library = LIBRARY_BY_TYPE.get(type);
    const name = path.split('.').pop() as string;
    this.definitions.set(path, definition);
    this.pathsByName.set(name, [...(this.pathsByName.get(name) ?? []), path]);
    this.nodes.set(elementNodeId(path), {
      id: elementNodeId(path),
      kind: 'element',
      name: path,
      label: elementLabel(definition, name),
      type,
      typeLabel: this.options.typeLabels?.[type] ?? this.t(`element.${type}`, undefined, library?.label ?? humanize(type)),
      group: String(library?.groupCode ?? (type === 'dynamicTable' ? 'tables' : '')),
      pageName: context.pageName || undefined,
      pageLabel: context.pageLabel || undefined,
      parent: context.parentPath || undefined,
      context: this.describeContext(context.parentPath) || undefined,
      order: this.order++,
      required: definition['required'] === true || undefined,
      hidden: definition['hidden'] === true || undefined,
    });
  }

  /** "Column of Order lines", "Row of Contacts", "In Billing address". */
  private describeContext(parentPath: string): string {
    const parent = parentPath ? this.nodes.get(elementNodeId(parentPath)) : undefined;
    if (!parent) {
      return '';
    }
    switch (parent.type) {
      case 'dynamicTable':
        return this.t('logic.context.column', { parent: parent.label });
      case 'dynamicPanel':
        return this.t('logic.context.item', { parent: parent.label });
      default:
        return this.t('logic.context.in', { parent: parent.label });
    }
  }

  private collectDataSources(): void {
    const sources = Array.isArray(this.structure['dataSources']) ? (this.structure['dataSources'] as unknown[]) : [];
    sources.forEach((raw) => {
      const source = asRecord(raw);
      const name = String(source['name'] ?? '').trim();
      if (!name) {
        return;
      }
      this.dataSourceNames.add(name);
      this.nodes.set(`ds:${name}`, {
        id: `ds:${name}`,
        kind: 'dataSource',
        name,
        label: plainText(source['title']) || name,
        type: String(source['type'] ?? ''),
        typeLabel: this.t('logic.data.sourceType', {
          type: this.t(`logic.dataSourceType.${String(source['type'] ?? 'rest')}`, undefined, humanize(String(source['type'] ?? 'rest'))),
        }),
        order: 100000 + this.order++,
      });
    });
  }

  private collectVariables(): void {
    const settings = asRecord(this.structure['settings']);
    const variables = Array.isArray(settings['variables']) ? (settings['variables'] as unknown[]) : [];
    variables.forEach((raw) => {
      const variable = asRecord(raw);
      const name = String(variable['name'] ?? '').trim();
      if (name) {
        this.addVariable(name, plainText(variable['title']) || name, this.t('logic.variable.view'));
      }
    });
    (this.options.externalNames ?? []).forEach((name) => {
      if (name && !this.variableNames.has(name)) {
        this.addVariable(name, name, this.t('logic.variable.host'));
      }
    });
  }

  private addVariable(name: string, label: string, typeLabel: string): void {
    this.variableNames.add(name);
    this.nodes.set(`var:${name}`, {
      id: `var:${name}`,
      kind: 'variable',
      name,
      label,
      typeLabel,
      order: 200000 + this.order++,
    });
  }

  // ── Rules ────────────────────────────────────────────────────────────────────

  private readElementRules(path: string, definition: AnyRecord): void {
    const owner = elementNodeId(path);

    CONDITION_KEYS.forEach(({ key, kind, constants }) => {
      const expression = String(definition[key] ?? '').trim();
      if (!expression) {
        return;
      }
      const constant = expression.toLowerCase();
      if (constants && (constant === 'true' || constant === 'false')) {
        this.addRule({
          kind,
          owner,
          property: key,
          expression,
          segments: [{ text: this.t(`logic.${key}.${constant === 'true' ? 'always' : 'never'}`) }],
          sources: [],
          targets: [],
        });
        return;
      }
      const parsed =
        key === 'expression' ? this.parseCalculation(expression, path) : this.parseExpression(expression, path);
      this.addRule({
        kind,
        owner,
        property: key,
        expression,
        segments: [{ text: `${this.t(`logic.${key}.when`)} ` }, ...parsed.segments],
        sources: parsed.refs,
        targets: [],
      });
    });

    this.readValidators(path, owner, definition);
    this.readElementDataSource(path, owner, definition);
    this.readActions(path, owner, definition['events'], 'events');
  }

  private readValidators(path: string, owner: string, definition: AnyRecord): void {
    const validators = Array.isArray(definition['validators']) ? (definition['validators'] as unknown[]) : [];
    validators.forEach((raw, index) => {
      const validator = asRecord(raw);
      const type = String(validator['type'] ?? '').trim().toLowerCase();
      const value = String(validator['value'] ?? '').trim();
      const condition = String(validator['condition'] ?? '').trim();
      const applyIf = String(validator['applyIf'] ?? '').trim();
      const message = plainText(validator['message']);
      const segments: ViewLogicSegment[] = [];
      const refs: string[] = [];

      if (type === 'custom' && condition) {
        const parsed = this.parseExpression(condition, path);
        segments.push({ text: `${this.t('logic.validator.errorWhen')} ` }, ...parsed.segments);
        refs.push(...parsed.refs);
      } else {
        segments.push({
          text: KNOWN_VALIDATORS.has(type)
            ? this.t(`logic.validator.${type}`, { value })
            : `${humanize(type || 'rule')}${value ? ` ${value}` : ''}`,
        });
      }
      if (applyIf) {
        const parsed = this.parseExpression(applyIf, path);
        segments.push({ text: `, ${this.t('logic.validator.onlyWhen')} ` }, ...parsed.segments);
        refs.push(...parsed.refs);
      }
      if (message) {
        segments.push({ text: `. ${this.t('logic.validator.message', { message })}` });
      }
      this.addRule({
        kind: 'validation',
        owner,
        property: `validators[${index}]`,
        subtype: type || undefined,
        expression: condition || applyIf || undefined,
        segments,
        sources: refs,
        targets: [],
      });
    });
  }

  private readElementDataSource(path: string, owner: string, definition: AnyRecord): void {
    const binding = asRecord(definition['dataSource']);
    const name = String(binding['name'] ?? definition['dataSourceName'] ?? '').trim();
    if (!name) {
      return;
    }
    const dataSource = this.resolveDataSource(name, owner, 'dataSource');
    const useFor = String(binding['useFor'] ?? 'option');
    const refs: string[] = dataSource ? [dataSource] : [];
    const segments: ViewLogicSegment[] = [
      { text: `${this.t(useFor === 'value' ? 'logic.data.valueFrom' : 'logic.data.optionsFrom')} ` },
      dataSource ? { ref: dataSource, label: this.labelOf(dataSource) } : { text: name },
    ];
    const params = this.readParams(binding['params'], path);
    if (params.segments.length > 0) {
      segments.push({ text: `, ${this.t('logic.data.sending')} ` }, ...params.segments);
      refs.push(...params.refs);
    }
    (Array.isArray(binding['refreshPaths']) ? (binding['refreshPaths'] as unknown[]) : []).forEach((refreshPath) => {
      const ref = this.resolveToken(String(refreshPath ?? ''), path);
      if (ref) {
        refs.push(ref);
      }
    });
    this.addRule({
      kind: 'data',
      owner,
      property: 'dataSource',
      segments,
      sources: refs,
      targets: [],
    });
  }

  private readActions(path: string | null, owner: string, rawActions: unknown, property: string, lead?: string): void {
    const actions = Array.isArray(rawActions) ? (rawActions as unknown[]) : [];
    actions.forEach((raw, index) => {
      const action = asRecord(raw);
      const type = String(action['type'] ?? '').trim();
      const trigger = String(action['trigger'] ?? '').trim();
      const sources: string[] = [];
      const targets: string[] = [];
      const segments: ViewLogicSegment[] = [];
      let kind: ViewLogicKind = 'action';

      const leadText =
        lead ??
        (trigger
          ? KNOWN_TRIGGERS.has(trigger)
            ? this.t(`logic.trigger.${trigger}`)
            : humanize(trigger)
          : this.t('logic.trigger.whenItRuns'));
      segments.push({ text: `${leadText}: ` });

      const targetElement = (value: unknown): void => {
        const names = Array.isArray(value)
          ? (value as unknown[]).map((item) => String(item ?? ''))
          : String(value ?? '').split(',');
        names
          .map((item) => item.trim())
          .filter(Boolean)
          .forEach((name, position) => {
            const ref = this.resolveTarget(name, owner, path);
            if (position > 0) {
              segments.push({ text: ', ' });
            }
            segments.push(ref ? { ref, label: this.labelOf(ref) } : { text: name });
            if (ref) {
              targets.push(ref);
            }
          });
      };

      switch (type) {
        case 'setValue':
        case 'setElementProperty': {
          kind = 'value';
          const target = String(action['setValueTargetPath'] ?? action['targetElement'] ?? action['dataPath'] ?? '').trim();
          segments.push({
            text: `${
              type === 'setElementProperty'
                ? this.t('logic.action.changesProperty', { property: String(action['propertyKey'] ?? '') || this.t('logic.action.aProperty') })
                : this.t('logic.action.sets')
            } `,
          });
          targetElement(target);
          const valueText = String(action['setValueValue'] ?? action['valueExpression'] ?? action['value'] ?? '').trim();
          if (valueText) {
            const parsed = this.parseExpression(valueText, path);
            segments.push({ text: ` ${this.t('logic.action.to')} ` }, ...parsed.segments);
            sources.push(...parsed.refs);
          }
          break;
        }
        case 'setOptions':
          kind = 'data';
          segments.push({ text: `${this.t('logic.action.replacesOptions')} ` });
          targetElement(action['setOptionsTargetElement']);
          break;
        case 'reloadElements':
          kind = 'data';
          segments.push({ text: `${this.t('logic.action.reloads')} ` });
          targetElement(action['reloadElementNames']);
          break;
        case 'dataSource': {
          kind = 'data';
          const name = String(action['dataSourceName'] ?? '').trim();
          const dataSource = name ? this.resolveDataSource(name, owner, `${property}[${index}]`) : null;
          segments.push(
            { text: `${this.t('logic.action.calls')} ` },
            dataSource ? { ref: dataSource, label: this.labelOf(dataSource) } : { text: name || this.t('logic.action.aDataSource') },
          );
          if (dataSource) {
            targets.push(dataSource);
          }
          const params = this.readParams(action['params'], path);
          if (params.segments.length > 0) {
            segments.push({ text: ` ${this.t('logic.action.with')} ` }, ...params.segments);
            sources.push(...params.refs);
          }
          const responseTarget = String(action['responseTargetElement'] ?? action['responseTargetPath'] ?? '').trim();
          if (responseTarget) {
            segments.push({ text: ` ${this.t('logic.action.putsAnswerIn')} ` });
            targetElement(responseTarget);
          }
          break;
        }
        case 'sendMessage': {
          const name = String(action['dataSourceName'] ?? '').trim();
          const dataSource = name ? this.resolveDataSource(name, owner, `${property}[${index}]`) : null;
          segments.push(
            { text: `${this.t('logic.action.sendsMessageOver')} ` },
            dataSource ? { ref: dataSource, label: this.labelOf(dataSource) } : { text: name || this.t('logic.action.aWebsocket') },
          );
          if (dataSource) {
            targets.push(dataSource);
          }
          break;
        }
        case 'dialog':
          segments.push({
            text: `${this.t(
              String(action['dialogOperation'] ?? 'open') === 'close'
                ? 'logic.action.closesDialog'
                : String(action['dialogOperation'] ?? '') === 'toggle'
                  ? 'logic.action.togglesDialog'
                  : 'logic.action.opensDialog',
            )} `,
          });
          targetElement(action['dialogName']);
          break;
        case 'navigate':
          segments.push({
            text: this.t('logic.action.goesTo', { target: String(action['navigateTo'] ?? '').trim() || this.t('logic.action.anotherPage') }),
          });
          break;
        case 'toast':
          segments.push({
            text: this.t('logic.action.showsMessage', { message: plainText(action['toastMessage']) || plainText(action['toastTitle']) || '…' }),
          });
          break;
        case 'validate':
          segments.push({ text: this.t('logic.action.checksForm') });
          break;
        case 'submit':
          segments.push({ text: this.t('logic.action.submitsForm') });
          break;
        case 'transitionProcess':
        case 'setProcessState':
          segments.push({
            text: this.t('logic.action.movesProcess', {
              state: String(action['processState'] ?? action['processTransitionId'] ?? '').trim() || this.t('logic.action.nextState'),
            }),
          });
          break;
        default:
          segments.push({ text: type ? humanize(type).toLowerCase() : this.t('logic.action.runsAction') });
      }

      String(action['reloadDataSourceNames'] ?? '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .forEach((name) => {
          const dataSource = this.resolveDataSource(name, owner, `${property}[${index}]`);
          if (dataSource) {
            kind = kind === 'action' ? 'data' : kind;
            segments.push({ text: `, ${this.t('logic.action.reloads')} ` }, { ref: dataSource, label: this.labelOf(dataSource) });
            targets.push(dataSource);
          }
        });

      const condition = String(action['condition'] ?? '').trim();
      if (condition) {
        const parsed = this.parseExpression(condition, path);
        segments.push({ text: `, ${this.t('logic.action.onlyWhen')} ` }, ...parsed.segments);
        sources.push(...parsed.refs);
      }

      this.addRule({
        kind,
        owner,
        property: `${property}[${index}]`,
        subtype: type || undefined,
        trigger: trigger || undefined,
        expression: condition || undefined,
        segments,
        sources,
        targets,
      });
    });
  }

  private readParams(rawParams: unknown, path: string | null): { segments: ViewLogicSegment[]; refs: string[] } {
    const params = Array.isArray(rawParams) ? (rawParams as unknown[]) : [];
    const segments: ViewLogicSegment[] = [];
    const refs: string[] = [];
    params.forEach((raw) => {
      const param = asRecord(raw);
      const name = String(param['name'] ?? '').trim();
      const value = String(param['value'] ?? '').trim();
      if (!name || !value) {
        return;
      }
      if (segments.length > 0) {
        segments.push({ text: ', ' });
      }
      segments.push({ text: `${name} = ` });
      if (param['isPlainValue'] === true) {
        segments.push({ text: value });
        return;
      }
      const looksLikePath = /^[A-Za-z_$][\w$]*(\.[\w$]+)*$/.test(value);
      const parsed = this.parseExpression(looksLikePath ? `{${value}}` : value, path);
      segments.push(...parsed.segments);
      refs.push(...parsed.refs);
    });
    return { segments, refs };
  }

  private readDataSourceRules(): void {
    const sources = Array.isArray(this.structure['dataSources']) ? (this.structure['dataSources'] as unknown[]) : [];
    sources.forEach((raw) => {
      const source = asRecord(raw);
      const name = String(source['name'] ?? '').trim();
      if (!name) {
        return;
      }
      const refs = new Set<string>();
      collectStrings(source['params']).forEach((text) => {
        this.parseExpression(text, null, true).refs.forEach((ref) => refs.add(ref));
      });
      if (refs.size === 0) {
        return;
      }
      const segments: ViewLogicSegment[] = [{ text: `${this.t('logic.data.requestUses')} ` }];
      Array.from(refs).forEach((ref, index) => {
        if (index > 0) {
          segments.push({ text: ', ' });
        }
        segments.push({ ref, label: this.labelOf(ref) });
      });
      this.addRule({
        kind: 'data',
        owner: `ds:${name}`,
        property: 'params',
        segments,
        sources: Array.from(refs),
        targets: [],
      });
    });
  }

  private readVariableRules(): void {
    const settings = asRecord(this.structure['settings']);
    const variables = Array.isArray(settings['variables']) ? (settings['variables'] as unknown[]) : [];
    variables.forEach((raw) => {
      const variable = asRecord(raw);
      const name = String(variable['name'] ?? '').trim();
      if (!name) {
        return;
      }
      const owner = `var:${name}`;
      const sourceType = String(variable['sourceType'] ?? '').trim();
      const expression = String(variable['expression'] ?? '').trim();
      if (sourceType === 'expression' && expression) {
        const parsed = this.parseCalculation(expression, null);
        this.addRule({
          kind: 'value',
          owner,
          property: 'expression',
          expression,
          segments: [{ text: `${this.t('logic.variable.calculatedAs')} ` }, ...parsed.segments],
          sources: parsed.refs,
          targets: [],
        });
      } else if (sourceType === 'dataSource') {
        const dataSource = this.resolveDataSource(String(variable['source'] ?? ''), owner, 'source');
        if (dataSource) {
          this.addRule({
            kind: 'data',
            owner,
            property: 'source',
            segments: [{ text: `${this.t('logic.variable.loadedFrom')} ` }, { ref: dataSource, label: this.labelOf(dataSource) }],
            sources: [dataSource],
            targets: [],
          });
        }
      }
      const targetPath = String(variable['targetPath'] ?? '').trim();
      const target = targetPath ? this.resolveToken(targetPath, null) : null;
      if (target) {
        this.addRule({
          kind: 'value',
          owner,
          property: 'targetPath',
          segments: [{ text: `${this.t('logic.variable.writesTo')} ` }, { ref: target, label: this.labelOf(target) }],
          sources: [],
          targets: [target],
        });
      }
    });
  }

  /** View level rules and triggers: each one is a node of its own between what it reads and what it changes. */
  private readAutomation(key: 'rules' | 'triggers'): void {
    const settings = asRecord(this.structure['settings']);
    const items = Array.isArray(settings[key]) ? (settings[key] as unknown[]) : [];
    items.forEach((raw, index) => {
      const item = asRecord(raw);
      const id = String(item['id'] ?? `${key}${index + 1}`).trim();
      const kindName = key === 'rules' ? 'rule' : 'trigger';
      const nodeId = `${kindName}:${id}`;
      const title = plainText(item['title']) || humanize(id);
      this.nodes.set(nodeId, {
        id: nodeId,
        kind: kindName,
        name: id,
        label: title,
        typeLabel:
          key === 'rules'
            ? this.t('logic.automation.viewRule')
            : this.t('logic.automation.trigger', { event: this.eventWords(String(item['event'] ?? '')) }).trim(),
        order: 300000 + this.order++,
      });
      const sources: string[] = [];
      const segments: ViewLogicSegment[] = [];
      const condition = String(item['condition'] ?? '').trim();
      if (key === 'triggers') {
        segments.push({ text: this.t('logic.automation.runs', { event: this.eventWords(String(item['event'] ?? '')) }) });
      } else {
        segments.push({ text: this.t('logic.automation.applies') });
      }
      if (condition) {
        const parsed = this.parseExpression(condition, null);
        segments.push({ text: ` ${this.t('logic.automation.when')} ` }, ...parsed.segments);
        sources.push(...parsed.refs);
      }
      (Array.isArray(item['watchPaths']) ? (item['watchPaths'] as unknown[]) : []).forEach((watchPath) => {
        const ref = this.resolveToken(String(watchPath ?? ''), null);
        if (ref) {
          sources.push(ref);
        }
      });
      this.addRule({
        kind: 'action',
        owner: nodeId,
        property: 'condition',
        expression: condition || undefined,
        segments,
        sources,
        targets: [],
      });
      this.readActions(null, nodeId, item['actions'], 'actions', this.t('logic.automation.then'));
      if (key === 'rules') {
        this.readActions(null, nodeId, item['otherwiseActions'], 'otherwiseActions', this.t('logic.automation.otherwise'));
      }
    });
  }

  /** `&&`, `||`, `==`, `!=` and `!` in words. */
  private readOperators(text: string): string {
    return text
      .replace(/\s*&&\s*/g, ` ${this.t('logic.op.and')} `)
      .replace(/\s*\|\|\s*/g, ` ${this.t('logic.op.or')} `)
      .replace(/\s*!==?\s*/g, ` ${this.t('logic.op.isNot')} `)
      .replace(/\s*===?\s*/g, ` ${this.t('logic.op.is')} `)
      .replace(/!(?=\s*[({A-Za-z])/g, `${this.t('logic.op.not')} `)
      .replace(/\s+/g, ' ');
  }

  private eventWords(event: string): string {
    return KNOWN_EVENTS.has(event) ? this.t(`logic.event.${event}`) : event;
  }

  private addRule(rule: Omit<IViewLogicRule, 'id' | 'summary'>): void {
    const sources = unique(rule.sources).filter((ref) => ref !== rule.owner || rule.property !== 'expression');
    if (rule.property === 'expression' && rule.sources.includes(rule.owner)) {
      this.issues.push({
        severity: 'warning',
        code: 'selfReference',
        message: this.t('logic.issue.selfReference', { name: this.labelOf(rule.owner) }),
        nodeIds: [rule.owner],
      });
    }
    const segments = mergeText(rule.segments);
    this.rules.push({
      ...rule,
      id: `r${++this.ruleCounter}`,
      segments,
      summary: segmentsToText(segments),
      sources,
      targets: unique(rule.targets),
    });
  }

  // ── References ───────────────────────────────────────────────────────────────

  /**
   * Splits an expression into words and references. `{name}` is a reference anywhere;
   * `panel.x` and `row.x` are references inside dynamic panels and tables. Operators are
   * read back in words, so `{a} > 10 && {b} == 'Y'` becomes "A > 10 and B is 'Y'".
   */
  private parseExpression(
    expression: string,
    ownerPath: string | null,
    bracesOnly = false,
  ): { segments: ViewLogicSegment[]; refs: string[] } {
    const segments: ViewLogicSegment[] = [];
    const refs: string[] = [];
    if (!bracesOnly) {
      // The common checks read as words: isEmpty({a}) is "a is empty".
      const isNotEmpty = this.t('logic.op.isNotEmpty');
      const isEmpty = this.t('logic.op.isEmpty');
      expression = expression
        .replace(/!\s*isEmpty\(\s*(\{[^{}()]+\})\s*\)/g, (_match, ref: string) => `${ref} ${isNotEmpty}`)
        .replace(/\bisEmpty\(\s*(\{[^{}()]+\})\s*\)/g, (_match, ref: string) => `${ref} ${isEmpty}`);
    }
    const pattern = bracesOnly
      ? /\{\s*([A-Za-z_$][\w$]*(?:\.[\w$]+|\[\d+\])*)\s*\}/g
      : /\{\s*([A-Za-z_$][\w$]*(?:\.[\w$]+|\[\d+\])*)\s*\}|\b((?:panel|row)\.[A-Za-z_$][\w$]*)/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(expression)) !== null) {
      if (!bracesOnly) {
        segments.push({ text: this.readOperators(expression.slice(last, match.index)) });
      }
      const token = (match[1] ?? match[2] ?? '').trim();
      const ref = this.resolveToken(token, ownerPath);
      if (ref) {
        refs.push(ref);
        segments.push({ ref, label: this.labelOf(ref) });
      } else {
        segments.push({ text: token });
      }
      last = match.index + match[0].length;
    }
    if (!bracesOnly) {
      segments.push({ text: this.readOperators(expression.slice(last)) });
      refs.push(...this.aggregateFieldRefs(expression, ownerPath));
    }
    return { segments: mergeText(segments), refs: unique(refs) };
  }

  /**
   * `sumArray({orders}, amount)` reads `amount` in every entry of `orders`, but only
   * `{orders}` is written as a reference, so the map linked the total to the panel and
   * never to the field that actually changes it. The fields an array function's second
   * argument names are linked here as the children of its source.
   */
  private aggregateFieldRefs(expression: string, ownerPath: string | null): string[] {
    const refs: string[] = [];
    const callPattern = new RegExp(`\\b(?:${AGGREGATE_FUNCTIONS.join('|')})\\s*\\(`, 'g');
    let call: RegExpExecArray | null;
    while ((call = callPattern.exec(expression)) !== null) {
      const open = call.index + call[0].length - 1;
      const args = splitCallArguments(expression, open);
      if (args.length < 2) {
        continue;
      }
      const source = args[0].trim().match(/^\{\s*([^{}]+?)\s*\}$|^((?:panel|row)\.[A-Za-z_$][\w$]*)$/);
      const sourceToken = source ? (source[1] ?? source[2] ?? '') : '';
      const sourceRef = sourceToken ? this.resolveToken(sourceToken, ownerPath) : null;
      if (!sourceRef || !sourceRef.startsWith('el:')) {
        continue;
      }
      const container = sourceRef.slice(3);
      const selector = args[1].replace(/'[^']*'|"[^"]*"|\{[^{}]*\}/g, ' ');
      const fields = selector.match(/[A-Za-z_$][\w$]*(?:\[\])?(?:\.[A-Za-z_$][\w$]*(?:\[\])?)*(?!\s*\()/g) ?? [];
      fields.forEach((field) => {
        const segments = field.replace(/\[\]/g, '').split('.');
        if (CONTEXT_ROOTS.has(segments[0]) || AGGREGATE_KEYWORDS.has(segments[0])) {
          return;
        }
        // The longest path that names an element: `items[].amount` is the amount
        // column of the items table inside each entry.
        for (let length = segments.length; length > 0; length--) {
          const candidate = `${container}.${segments.slice(0, length).join('.')}`;
          if (this.definitions.has(candidate)) {
            refs.push(elementNodeId(candidate));
            return;
          }
        }
      });
    }
    return refs;
  }

  /**
   * A calculation of the form `cond ? a : b` reads better as "a when cond, otherwise b",
   * which is how an analyst would write it down. Anything more nested stays as written.
   */
  private parseCalculation(expression: string, ownerPath: string | null): { segments: ViewLogicSegment[]; refs: string[] } {
    const outside = expression.replace(/'[^']*'|"[^"]*"|\([^()]*\)/g, (match) => '_'.repeat(match.length));
    const question = outside.indexOf('?');
    const colon = outside.indexOf(':', question + 1);
    const single =
      question > 0 && colon > question && outside.indexOf('?', question + 1) === -1 && outside.indexOf(':', colon + 1) === -1;
    if (!single) {
      return this.parseExpression(expression, ownerPath);
    }
    const condition = this.parseExpression(expression.slice(0, question).trim(), ownerPath);
    const whenTrue = this.parseExpression(expression.slice(question + 1, colon).trim(), ownerPath);
    const whenFalse = this.parseExpression(expression.slice(colon + 1).trim(), ownerPath);
    return {
      segments: mergeText([
        ...whenTrue.segments,
        { text: ` ${this.t('logic.calc.when')} ` },
        ...condition.segments,
        { text: `, ${this.t('logic.calc.otherwise')} ` },
        ...whenFalse.segments,
      ]),
      refs: unique([...condition.refs, ...whenTrue.refs, ...whenFalse.refs]),
    };
  }

  /** Resolves a reference to a node id, or creates a "not in this view" node for it. */
  private resolveToken(rawToken: string, ownerPath: string | null): string | null {
    const token = rawToken.replace(/\[\d+\]/g, '').trim();
    if (!token) {
      return null;
    }
    const parts = token.split('.');
    const root = parts[0];

    if ((root === 'panel' || root === 'row') && parts.length > 1) {
      const container = ownerPath && ownerPath.includes('.') ? ownerPath.slice(0, ownerPath.lastIndexOf('.')) : '';
      const sibling = container ? `${container}.${parts[1]}` : '';
      if (sibling && this.definitions.has(sibling)) {
        return elementNodeId(sibling);
      }
      return null;
    }
    // The runtime reads a view variable as `{__variables.itemsData}` just as well as
    // `{itemsData}`, and a data source's last result as `{__dataSource.records}`; the
    // long form left the variable looking unused, with nothing it affects.
    if (root === '__variables' && parts.length > 1 && this.variableNames.has(parts[1])) {
      return `var:${parts[1]}`;
    }
    if (root === '__dataSource' && parts.length > 1 && this.dataSourceNames.has(parts[1])) {
      return `ds:${parts[1]}`;
    }
    if (root.startsWith('__') || root.startsWith('$') || CONTEXT_ROOTS.has(root)) {
      return null;
    }

    for (let length = parts.length; length > 0; length--) {
      const candidate = parts.slice(0, length).join('.');
      if (this.definitions.has(candidate)) {
        return elementNodeId(candidate);
      }
    }
    const byName = this.pathsByName.get(root);
    if (byName && byName.length > 0) {
      return elementNodeId(byName[0]);
    }
    if (this.variableNames.has(root)) {
      return `var:${root}`;
    }
    if (this.dataSourceNames.has(root)) {
      return `ds:${root}`;
    }
    return this.missing(root);
  }

  /** An action target is an element name; anything else is a broken link. */
  private resolveTarget(name: string, owner: string, ownerPath: string | null): string | null {
    const ref = this.resolveToken(name, ownerPath);
    if (ref?.startsWith('missing:')) {
      this.issues.push({
        severity: 'error',
        code: 'unknownTarget',
        message: this.t('logic.issue.unknownTarget', { owner: this.labelOf(owner), name }),
        nodeIds: [owner, ref],
      });
    }
    return ref;
  }

  private resolveDataSource(name: string, owner: string, property: string): string | null {
    const normalized = name.trim();
    if (!normalized) {
      return null;
    }
    if (this.dataSourceNames.has(normalized)) {
      return `ds:${normalized}`;
    }
    const missing = this.missing(normalized, 'dataSource');
    this.issues.push({
      severity: 'error',
      code: 'unknownDataSource',
      message: this.t('logic.issue.unknownDataSource', { owner: this.labelOf(owner), name: normalized, property }),
      nodeIds: [owner, missing],
    });
    return missing;
  }

  private missing(name: string, what: 'field' | 'dataSource' = 'field'): string {
    const id = `missing:${name}`;
    if (!this.nodes.has(id)) {
      this.nodes.set(id, {
        id,
        kind: 'missing',
        name,
        label: name,
        typeLabel: this.t(`logic.missing.${what}`),
        order: 400000 + this.order++,
      });
    }
    return id;
  }

  private labelOf(id: string): string {
    return this.nodes.get(id)?.label ?? id.replace(/^[a-z]+:/, '');
  }

  // ── Edges and checks ─────────────────────────────────────────────────────────

  private buildEdges(): IViewLogicEdge[] {
    const edges = new Map<string, IViewLogicEdge>();
    const add = (from: string, to: string, kind: ViewLogicKind, ruleId: string): void => {
      if (from === to) {
        return;
      }
      const id = `${from}>${to}>${kind}`;
      if (!edges.has(id)) {
        edges.set(id, { id, from, to, kind, ruleId });
      }
    };
    this.rules.forEach((rule) => {
      rule.sources.forEach((source) => add(source, rule.owner, rule.kind, rule.id));
      rule.targets.forEach((target) => add(rule.owner, target, rule.kind, rule.id));
    });
    this.rules
      .filter((rule) => rule.sources.some((ref) => ref.startsWith('missing:')))
      .forEach((rule) => {
        rule.sources
          .filter((ref) => ref.startsWith('missing:'))
          .forEach((ref) => {
            const property = rule.property;
            this.issues.push({
              severity: 'warning',
              code: 'unknownReference',
              message: this.t('logic.issue.unknownReference', { owner: this.labelOf(rule.owner), property, name: this.labelOf(ref) }),
              nodeIds: [rule.owner, ref],
              ruleId: rule.id,
            });
          });
      });
    return Array.from(edges.values());
  }

  /** Calculated values that feed each other never settle; report each loop once. */
  private findCycles(edges: IViewLogicEdge[]): void {
    // Only calculations loop: an event that sets a value runs once per event, not forever.
    const calculations = new Set(
      this.rules.filter((rule) => rule.property === 'expression').map((rule) => rule.id),
    );
    const valueEdges = edges.filter((edge) => calculations.has(edge.ruleId));
    const adjacency = new Map<string, string[]>();
    valueEdges.forEach((edge) => adjacency.set(edge.from, [...(adjacency.get(edge.from) ?? []), edge.to]));

    let index = 0;
    const indexes = new Map<string, number>();
    const lowLinks = new Map<string, number>();
    const stack: string[] = [];
    const onStack = new Set<string>();

    const connect = (node: string): void => {
      indexes.set(node, index);
      lowLinks.set(node, index);
      index++;
      stack.push(node);
      onStack.add(node);
      (adjacency.get(node) ?? []).forEach((next) => {
        if (!indexes.has(next)) {
          connect(next);
          lowLinks.set(node, Math.min(lowLinks.get(node) as number, lowLinks.get(next) as number));
        } else if (onStack.has(next)) {
          lowLinks.set(node, Math.min(lowLinks.get(node) as number, indexes.get(next) as number));
        }
      });
      if (lowLinks.get(node) === indexes.get(node)) {
        const component: string[] = [];
        let member: string;
        do {
          member = stack.pop() as string;
          onStack.delete(member);
          component.push(member);
        } while (member !== node);
        if (component.length > 1) {
          const names = component
            .map((id) => this.labelOf(id))
            .reverse()
            .join(' → ');
          this.issues.push({
            severity: 'error',
            code: 'cycle',
            message: this.t('logic.issue.cycle', { names }),
            nodeIds: component,
          });
        }
      }
    };

    Array.from(adjacency.keys()).forEach((node) => {
      if (!indexes.has(node)) {
        connect(node);
      }
    });
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function asRecord(value: unknown): AnyRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as AnyRecord) : {};
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

/** Strips markup and collapses whitespace: labels may hold rich text. */
export function plainText(value: unknown): string {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function elementLabel(definition: AnyRecord, fallback: string): string {
  for (const key of ['label', 'title', 'text', 'checkboxLabel', 'caption', 'alt']) {
    const text = plainText(definition[key]);
    if (text) {
      return text;
    }
  }
  return fallback;
}

/** `dynamicTable` → "Dynamic table". */
export function humanize(value: string): string {
  const words = String(value ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

function mergeText(segments: ViewLogicSegment[]): ViewLogicSegment[] {
  const merged: ViewLogicSegment[] = [];
  segments.forEach((segment) => {
    const previous = merged[merged.length - 1];
    if ('text' in segment && previous && 'text' in previous) {
      previous.text += segment.text;
    } else if (!('text' in segment) || segment.text) {
      merged.push({ ...segment });
    }
  });
  return merged;
}

function collectStrings(value: unknown, output: string[] = []): string[] {
  if (typeof value === 'string') {
    output.push(value);
  } else if (Array.isArray(value)) {
    value.forEach((item) => collectStrings(item, output));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => collectStrings(item, output));
  }
  return output;
}
