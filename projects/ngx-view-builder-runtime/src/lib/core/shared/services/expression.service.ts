import { readOptionField } from '../utils/option-field';
import { inject, Injectable, Injector, signal } from '@angular/core';
import { isTemplateContainerType, templateRowPath } from '../utils/template-container';
import Jexl from 'jexl';
import { allowTernaryAfterCalls } from '../utils/jexl-grammar';
import { get, has, isEqual, set } from 'lodash-es';
import { firstValueFrom } from 'rxjs';
import { StructureService } from './structure.service';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { DataService } from './data.service';
import { ElementExecutionMode } from '../interfaces/structure.interface';
import { LocaleFormatService } from './locale-format.service';
import { EventService } from './event.service';
import { DataSourceService } from './data-source.service';
import { IJexlFunctionDescriptor, IJexlFunctionRegistration } from './expression.types';
import { cloneValue } from '../utils/value-utils';
import { resolveElementRowScope } from '../utils/row-scope';

export type { IJexlFunctionDescriptor, IJexlFunctionRegistration } from './expression.types';

interface IElementPropertyChange {
  propertyKey: string;

  value: unknown;
}

@Injectable({
  providedIn: 'root',
})
export class ExpressionService {
  expressionKeys: string[] = [
    'disableIf',
    'visibleIf',
    'requireIf',
    'readonlyIf',
    'resetIf',
    'expression',
  ];

  /**
   * One Jexl per service instance, not the module level default.
   *
   * `addFunction` mutates whatever instance it is called on, and the default export is a
   * single shared object. Registering the built-in functions against it meant the last
   * service constructed on the page owned them for everyone: with two runtimes, or two
   * standalone scopes, one view's expressions resolved through another view's data, and
   * the mismatched reads came back undefined - so a computed field quietly ended up empty
   * instead of wrong, which is worse to notice. Everything else about the instances was
   * already scoped; this was the one leak left.
   */
  private readonly jexl = new (Jexl as unknown as { Jexl: new () => any }).Jexl();

  private jexlFunctions = signal<IJexlFunctionDescriptor[]>([]);

  private readonly expressionWritePathCounts = new Map<string, number>();

  private readonly warnedExpressionCycles = new Set<string>();

  private readonly pendingValueChangedSkipKeys = new Set<string>();

  private readonly pendingAffectedPathEvaluations = new Set<string>();

  /** Property changes queued while one element's logic keys are being applied. */
  private readonly propertyChangeBatches = new Map<ElementBaseModel, IElementPropertyChange[]>();

  /** How many passes are running for an element; its batch flushes when the last ends. */
  private readonly propertyChangePassDepth = new Map<ElementBaseModel, number>();

  private static readonly DATA_SOURCE_REFRESH_WINDOW_MS = 800;

  private readonly dataSourceExpressionCache = new Map<string, unknown>();

  private readonly dataSourceExpressionRefreshedAt = new Map<string, number>();

  /** Caller scopes currently being evaluated, so per-item predicates can read them. */
  private readonly activeLocalContexts: Record<string, unknown>[] = [];

  private injector = inject(Injector);

  structureService = inject(StructureService);

  dataService = inject(DataService);

  localeFormatService = inject(LocaleFormatService);

  eventService = inject(EventService);

  constructor() {
    allowTernaryAfterCalls();
    this.registerDefaultFunctions();
    this.eventService.afterPropertyChanged.add(() => {
      this.propertyChangeVersion++;
    });
    this.dataService.onValueChanged.add((event) => {
      if (isEqual(event?.newValue, event?.oldValue)) {
        return;
      }
      const skipKey = this.buildValueChangeSkipKey(
        event?.dataPath,
        event?.sender as ElementBaseModel | null | undefined,
        event?.trigger,
      );
      if (skipKey && this.pendingValueChangedSkipKeys.delete(skipKey)) {
        return;
      }
      const sourceElements = this.resolveMutationSourceElements(event?.dataPath);
      if (sourceElements.length === 0) {
        const changedPath = String(event?.dataPath ?? '').trim();
        if (this.isDependableDataPath(changedPath)) {
          void this.evaluateAffectedElementsForPath(changedPath);
        }
        return;
      }
      void this.evaluateMutationSources(sourceElements, event?.trigger, event?.dataPath);
    });
    this.dataService.onDataMutated.add((event) => {
      const mutatedPath = String(event?.dataPath ?? '').trim();
      if (this.isExpressionWritePath(mutatedPath)) {
        return;
      }
      const skipKey = this.buildValueChangeSkipKey(
        event?.dataPath,
        event?.sender as ElementBaseModel | null | undefined,
        event?.trigger,
      );
      if (skipKey) {
        this.pendingValueChangedSkipKeys.add(skipKey);
      }
      if (this.isRuntimeVariablePath(mutatedPath) || this.isRuntimeStatePath(mutatedPath)) {
        void this.evaluateAffectedElementsForPath(mutatedPath);
        return;
      }
      const sourceElements = this.resolveMutationSourceElements(event?.dataPath);
      if (sourceElements.length === 0) {
        // Nothing in the structure owns this path - a runtime variable projected
        // into the data tree, or a value written by an action. It still has to
        // drive the expressions that read it, exactly like an element would.
        if (this.isDependableDataPath(mutatedPath)) {
          void this.evaluateAffectedElementsForPath(mutatedPath);
        }
        return;
      }
      void this.evaluateMutationSources(sourceElements, undefined, mutatedPath);
    });
  }

  // Sources arrive deepest-path-first (row cell before its parent array). Everything
  // they reach is evaluated in one pass, in dependency order, so an expression chain
  // like el1[0].column3 -> el2 reads already-updated values.
  private async evaluateMutationSources(
    sourceElements: ElementBaseModel[],
    trigger?: string | undefined,
    changedPath?: string,
  ): Promise<void> {
    const replacedContainer = sourceElements.find(
      (source) =>
        String(source?.dataPath ?? '').trim() === String(changedPath ?? '').trim() &&
        (isTemplateContainerType(source?.type) || source?.type === 'dynamicTable'),
    );
    if (replacedContainer) {
      // The container listens to the same event after this service and rebuilds its row
      // models there; let it, then evaluate the rows it now has. Their cells changed with
      // the whole value, but nothing names a cell as the changed path, so without this a
      // replaced array kept its old row results, or none at all.
      await Promise.resolve();
    }
    await this.evaluateCascade(
      [
        ...sourceElements.flatMap((source) => this.dependentElementsOf(source, trigger)),
        ...(replacedContainer ? this.rowExpressionElementsOf(replacedContainer, trigger) : []),
      ],
      trigger,
    );
  }

  private rowExpressionElementsOf(
    container: ElementBaseModel,
    trigger?: string | undefined,
  ): ElementBaseModel[] {
    const containerPath = String(container?.dataPath ?? '').trim();
    if (!containerPath) {
      return [];
    }
    return (Object.values(this.structureService.flatModelMap ?? {}) as ElementBaseModel[]).filter(
      (element) => {
        const path = String(element?.dataPath ?? '').trim();
        return (
          Boolean(element?.expression) &&
          (path.startsWith(`${containerPath}[`) || path.startsWith(`${containerPath}.`)) &&
          (!trigger || this.shouldEvaluateForTrigger(element, trigger, element.logicExecutionMode))
        );
      },
    );
  }

  /**
   * Parses an authored expression without running it and returns the parser's
   * message when it does not compile, `null` when it does (or is empty). An
   * expression that fails to parse evaluates to nothing at runtime, so without this
   * check `{qty} >= (` was saved and quietly never true.
   */
  findExpressionSyntaxError(expression: unknown): string | null {
    const source = String(expression ?? '').trim();
    if (!source) {
      return null;
    }
    let prepared = '';
    try {
      prepared = this.prepareExpressionForEvaluation(source, null, null, true);
      if (prepared) {
        this.jexl.compile(prepared);
      }
      return null;
    } catch (error) {
      // The parser quotes the expression it was given, which is the internal form
      // (`getVal("qty") >= (`), not what the author wrote; only the reason is kept.
      let message = String((error as Error)?.message ?? error ?? '').trim();
      if (prepared && message.endsWith(`: ${prepared}`)) {
        message = message.slice(0, -(prepared.length + 2));
      }
      return message.replace(/getVal\("((?:[^"\\]|\\.)*)"\)/g, '{$1}') || 'Invalid expression';
    }
  }

  getRegisteredFunctions(): IJexlFunctionDescriptor[] {
    return [...this.jexlFunctions()];
  }

  /**
   * Dependencies per (data path, expression) for the current burst of work. Every value
   * change asks every element whether it depends on the changed path, which re-parsed
   * the same expressions tens of thousands of times on a large form.
   */
  private readonly dependencyCache = new Map<string, string[]>();

  extractDependenciesFromExpression(
    expression: string,
    element?: ElementBaseModel | null,
  ): string[] {
    const normalizedExpression = String(expression ?? '').trim();
    if (!normalizedExpression) {
      return [];
    }
    const cacheKey = `${element ? String(element.dataPath ?? element.name ?? '') : ''}\u0001${normalizedExpression}`;
    const cached = this.dependencyCache.get(cacheKey);
    if (cached) {
      return [...cached];
    }
    const contextualExpression = element
      ? this.applyContextToExpression(normalizedExpression, element)
      : normalizedExpression;
    const dependencies = this.extractDependencyCandidates(contextualExpression);
    if (this.dependencyCache.size === 0) {
      // Kept for one burst of work only: the answer also depends on the runtime
      // variables and models that exist, which can change between bursts.
      setTimeout((): void => {
        this.dependencyCache.clear();
        this.dependencyRootIndex = null;
      }, 0);
    }
    this.dependencyCache.set(cacheKey, dependencies);
    return [...dependencies];
  }

  registerFunction(definition: IJexlFunctionRegistration): void {
    const name = String(definition?.name ?? '').trim();
    if (!name || typeof definition.handler !== 'function') {
      return;
    }
    try {
      this.jexl.addFunction(name, definition.handler);
    } catch {}
    const descriptor: IJexlFunctionDescriptor = {
      name,
      args: Array.isArray(definition.args) ? [...definition.args] : [],
      description: String(definition.description ?? '').trim(),
      example: definition.example,
      isCustom: definition.isCustom ?? false,
    };
    this.jexlFunctions.update((current) => {
      const withoutSameName = current.filter((item) => item.name !== name);
      return [...withoutSameName, descriptor].sort((a, b) => a.name.localeCompare(b.name));
    });
  }

  registerCustomFunctions(functions: IJexlFunctionRegistration[]): void {
    if (!Array.isArray(functions)) {
      return;
    }
    functions.forEach((fn) => {
      this.registerFunction({
        ...fn,
        isCustom: true,
      });
    });
  }

  async evaluateStartingElement(startElement: ElementBaseModel): Promise<void> {
    const data = this.dataService.getData();
    await this.evaluateExpressionOnly(data, startElement);
    await this.evaluateCascade(this.dependentElementsOf(startElement));
  }

  async evaluateAllExpressionsInDependencyOrder(): Promise<void> {
    const elements = Object.values(this.structureService.flatModelMap ?? {}) as ElementBaseModel[];
    await this.evaluateElementsInDependencyOrder(elements);
  }

  private dependentElementsOf(
    element: ElementBaseModel,
    trigger?: string | undefined,
  ): ElementBaseModel[] {
    return this.dependentPathsOf(element)
      .map((path) => this.structureService.flatModelMap[path] as ElementBaseModel | undefined)
      .filter(
        (dependent): dependent is ElementBaseModel =>
          Boolean(dependent) &&
          (!trigger ||
            this.shouldEvaluateForTrigger(dependent, trigger, dependent.logicExecutionMode)),
      );
  }

  /**
   * Evaluates `initial` and everything that depends on them, each element once, every
   * element after the ones it reads. Walking the graph depth first instead evaluated a
   * total over fifty sections fifty times, once per section on the way, and each of
   * those evaluations wrote the data and woke every listener; on a large form one
   * change then froze the page for seconds. Elements caught in a cycle keep the order
   * they were found in.
   */
  private async evaluateCascade(
    initial: ElementBaseModel[],
    trigger?: string | undefined,
  ): Promise<void> {
    const nodes = new Map<string, ElementBaseModel>();
    const edges = new Map<string, ElementBaseModel[]>();
    const queue = [...initial];
    while (queue.length > 0) {
      const element = queue.shift() as ElementBaseModel;
      const path = String(element?.dataPath ?? '').trim();
      if (!path || nodes.has(path)) {
        continue;
      }
      nodes.set(path, element);
      const dependents = this.dependentElementsOf(element, trigger);
      edges.set(path, dependents);
      queue.push(...dependents);
    }
    if (nodes.size === 0) {
      return;
    }

    const incoming = new Map<string, number>([...nodes.keys()].map((path) => [path, 0]));
    edges.forEach((dependents) =>
      dependents.forEach((dependent) => {
        const path = String(dependent.dataPath ?? '').trim();
        incoming.set(path, (incoming.get(path) ?? 0) + 1);
      }),
    );
    const ready = [...nodes.keys()].filter((path) => incoming.get(path) === 0);
    const order: string[] = [];
    while (ready.length > 0) {
      const path = ready.shift() as string;
      order.push(path);
      (edges.get(path) ?? []).forEach((dependent) => {
        const dependentPath = String(dependent.dataPath ?? '').trim();
        const remaining = (incoming.get(dependentPath) ?? 0) - 1;
        incoming.set(dependentPath, remaining);
        if (remaining === 0) {
          ready.push(dependentPath);
        }
      });
    }
    if (order.length < nodes.size) {
      const placed = new Set(order);
      nodes.forEach((_, path) => !placed.has(path) && order.push(path));
    }

    // One copy of the data for the pass's writes rather than one per result.
    this.dataService.beginWriteBatch();
    try {
      for (const path of order) {
        // A write can replace the data object, so read it fresh per element: an
        // expression evaluated earlier in this pass must be visible to the later ones.
        await this.evaluateAllExpressions(
          this.dataService.getData(),
          nodes.get(path) as ElementBaseModel,
        );
      }
    } finally {
      this.dataService.endWriteBatch();
    }
  }

  private async evaluateExpressionOnly(
    data: Record<string, unknown>,
    element: ElementBaseModel,
  ): Promise<void> {
    if (!element.expression) return;
    await this.evaluateAndSet(data, element, 'expression', async (result) => {
      await this.setExpressionResult(element, result);
    });
  }

  /**
   * Applies every logic key of one element in a single pass.
   *
   * The pass holds one element reference from the first key to the last, so every
   * property change it makes has to land on that same object. `notifyElementPropertyChanged`
   * would break that: it refreshes the element across all structures, which replaces
   * the object the maps point at (see `StructureService.refreshElementReferenceInMap`)
   * and leaves this pass writing into a copy nothing renders any more. With two logic
   * keys on one element - `visibleIf` plus `requireIf` - the first key's refresh threw
   * away everything the keys after it wrote, and the element only caught up on the next
   * edit. The notifications are therefore collected here and flushed once, after the
   * last key has been applied.
   */
  private async evaluateAllExpressions(
    data: Record<string, unknown>,
    element: ElementBaseModel,
  ): Promise<void> {
    // Passes for one element can nest, and they can also interleave: two value changes
    // start two passes that await in turn. They share one batch, and whichever pass ends
    // last flushes it. (Handing a batch back to an "outer" pass assumed strict nesting;
    // interleaved passes left a finished batch in the map for good, and from then on
    // every change of that element was queued into it and never announced.)
    let batch = this.propertyChangeBatches.get(element);
    if (!batch) {
      batch = [];
      this.propertyChangeBatches.set(element, batch);
    }
    this.propertyChangePassDepth.set(element, (this.propertyChangePassDepth.get(element) ?? 0) + 1);
    try {
      await this.applyElementExpressions(data, element);
    } finally {
      const depth = (this.propertyChangePassDepth.get(element) ?? 1) - 1;
      if (depth > 0) {
        this.propertyChangePassDepth.set(element, depth);
      } else {
        this.propertyChangePassDepth.delete(element);
        this.propertyChangeBatches.delete(element);
        this.flushPropertyChanges(element, batch);
      }
    }
  }

  private async applyElementExpressions(
    data: Record<string, unknown>,
    element: ElementBaseModel,
  ): Promise<void> {
    if (element.expression) {
      await this.evaluateAndSet(data, element, 'expression', async (result) => {
        await this.setExpressionResult(element, result);
      });
    }
    if (element.disableIf) {
      await this.evaluateAndSet(data, element, 'disableIf', (result) => {
        const nextDisabled = Boolean(result);
        const previousDisabled = Boolean(element.disabled);
        const previousLocked = Boolean(
          (element as Record<string, unknown>)['__pfInteractionLocked'],
        );
        const baseDisabled = this.resolveElementBaseDisabled(element);
        const inheritedDisabled = Boolean(
          (element as Record<string, unknown>)['__pfAncestorDisabled'],
        );
        (element as Record<string, unknown>)['__pfLogicDisabled'] = nextDisabled;
        element.disabled = baseDisabled || inheritedDisabled || nextDisabled;

        const baseReadonly = this.resolveElementBaseReadonly(element);
        const logicReadonly = Boolean((element as Record<string, unknown>)['__pfLogicReadOnly']);
        const inheritedReadonly = Boolean(
          (element as Record<string, unknown>)['__pfAncestorReadonly'],
        );
        (element as Record<string, unknown>)['__pfInteractionLocked'] =
          element.disabled || baseReadonly || logicReadonly || inheritedReadonly;
        this.updateChildElement(element, 'disabled', element.disabled);
        const nextLocked = Boolean((element as Record<string, unknown>)['__pfInteractionLocked']);
        if (previousDisabled !== Boolean(element.disabled) || previousLocked !== nextLocked) {
          this.notifyElementPropertyChanged(element, 'disabled', element.disabled);
        }
      });
    }
    if (element.visibleIf) {
      await this.evaluateAndSet(data, element, 'visibleIf', (result) => {
        const nextValue = !result;
        if (Boolean(element.hidden) === nextValue) {
          return;
        }
        element.hidden = nextValue;
        this.updateChildElement(element, 'hidden', nextValue);
        this.notifyElementPropertyChanged(element, 'hidden', nextValue);
        if (nextValue) {
          void this.resetValuesOnHide(element);
        }
      });
    }
    if (element.requireIf) {
      await this.evaluateAndSet(data, element, 'requireIf', (result) => {
        const nextValue = !!result;
        if (Boolean(element.required) === nextValue) {
          return;
        }
        element.required = nextValue;
        this.updateChildElement(element, 'required', nextValue);
        this.notifyElementPropertyChanged(element, 'required', nextValue);
      });
    }
    const readonlyExpressionKey = this.resolveElementExpressionKey(element, ['readonlyIf']);
    if (readonlyExpressionKey) {
      await this.evaluateAndSet(data, element, readonlyExpressionKey, (result) => {
        const nextReadonly = Boolean(result);
        const previousReadonly = Boolean(element.readOnly);
        const previousLocked = Boolean(
          (element as Record<string, unknown>)['__pfInteractionLocked'],
        );
        const baseReadonly = this.resolveElementBaseReadonly(element);
        (element as Record<string, unknown>)['__pfLogicReadOnly'] = nextReadonly;
        const inheritedReadonly = Boolean(
          (element as Record<string, unknown>)['__pfAncestorReadonly'],
        );
        element.readOnly = baseReadonly || inheritedReadonly || nextReadonly;
        const baseDisabled = this.resolveElementBaseDisabled(element);
        const logicDisabled = Boolean((element as Record<string, unknown>)['__pfLogicDisabled']);
        const inheritedDisabled = Boolean(
          (element as Record<string, unknown>)['__pfAncestorDisabled'],
        );
        (element as Record<string, unknown>)['__pfInteractionLocked'] =
          baseDisabled || logicDisabled || inheritedDisabled || element.readOnly;
        this.updateChildElement(element, 'readOnly', element.readOnly);
        const nextLocked = Boolean((element as Record<string, unknown>)['__pfInteractionLocked']);
        if (previousReadonly !== Boolean(element.readOnly) || previousLocked !== nextLocked) {
          this.notifyElementPropertyChanged(element, 'readOnly', element.readOnly);
        }
      });
    }
    if (String((element as Record<string, unknown>)['resetIf'] ?? '').trim()) {
      await this.evaluateAndSet(data, element, 'resetIf', async (result) => {
        await this.applyResetIfState(element, Boolean(result));
      });
    }
  }

  private async setExpressionResult(element: ElementBaseModel, result: unknown): Promise<void> {
    const dataPath = element.dataPath;
    if (!dataPath) return;
    const normalizedResult = this.normalizeExpressionResultForElement(element, result);
    if (normalizedResult === null || normalizedResult === undefined) {
      element.value = undefined;
      if (!this.canWriteToDataPath(dataPath)) {
        return;
      }
      await this.runExpressionWrite(dataPath, () => this.dataService.deleteValue(dataPath));
      return;
    }
    const writableResult = cloneValue(normalizedResult);
    element.value = writableResult;
    if (!this.canWriteToDataPath(dataPath)) {
      return;
    }
    await this.runExpressionWrite(dataPath, () =>
      this.dataService.setValue(dataPath, writableResult),
    );
  }

  private updateChildElement(element: ElementBaseModel, condition: string, result: boolean): void {
    if (!element?.parentElement || !element.schemaPath) return;
    // Every row of a repeater shares one schema entry - `dp.template.field` - so a
    // per-row condition written there is not that row's state, it is the state of
    // all of them, and the last row evaluated wins. Worse, a row model rebuilt
    // later spreads the template and inherits the foreign flag. The row model
    // itself already carries the result; the repeater reads it per row.
    if (this.isRepeaterRowInstance(element)) return;
    const structureElements =
      this.structureService.getStructure()?.elements ??
      this.structureService.getPreviewStructure()?.elements;
    if (!structureElements) return;
    const structureElement = get(structureElements, element.schemaPath);
    if (!structureElement) return;
    structureElement[condition] = result;
  }

  /**
   * What has to be evaluated after this element changed. A row cell with its own
   * expression also changes the value of the repeater it sits in, so whatever reads
   * the repeater, `sumArray({lines}, lt)`, depends on every `lines[i].lt` although its
   * expression only names `lines`. A person typing into the row reaches those through
   * the repeater's own change event; an expression writing the cell does not raise
   * one, so the edge is added here, for every repeater up the chain.
   */
  private dependentPathsOf(element: ElementBaseModel): string[] {
    const own = Array.isArray(element?.dependsOn) ? element.dependsOn : [];
    if (!element?.expression) {
      return own;
    }
    const paths = new Set<string>(own);
    const seen = new Set<string>();
    let current: ElementBaseModel | null | undefined = element;
    while (current && this.isRepeaterRowInstance(current)) {
      const parentPath = String(current.parentElement?.dataPath ?? '').trim();
      if (!parentPath || seen.has(parentPath)) {
        break;
      }
      seen.add(parentPath);
      const parent =
        (this.structureService.flatModelMap?.[parentPath] as ElementBaseModel | undefined) ??
        current.parentElement;
      (Array.isArray(parent?.dependsOn) ? parent.dependsOn : []).forEach((path) => paths.add(path));
      current = parent;
    }
    return paths.size === own.length ? own : [...paths];
  }

  private isRepeaterRowInstance(element: ElementBaseModel): boolean {
    const parentElement = element?.parentElement;
    const parentType = String(parentElement?.type ?? '')
      .trim()
      .toLowerCase();
    if (parentType !== 'dynamicpanel' && parentType !== 'dynamictable' && parentType !== 'objectpanel') {
      return false;
    }
    const parentPath = String(parentElement?.dataPath ?? '').trim();
    const elementPath = String(element?.dataPath ?? '').trim();
    // An object panel's one row sits directly under the panel: `address.city`.
    const rowPrefix = parentType === 'objectpanel' ? `${parentPath}.` : `${parentPath}[`;
    return Boolean(parentPath) && elementPath.startsWith(rowPrefix);
  }

  private notifyElementPropertyChanged(
    element: ElementBaseModel,
    propertyKey: string,
    value: unknown,
  ): void {
    const batch = this.propertyChangeBatches.get(element);
    if (batch) {
      batch.push({ propertyKey, value });
      return;
    }
    this.applyPropertyChangeNotification(element, [{ propertyKey, value }]);
  }

  /**
   * One refresh for the whole pass, then one event per property that actually
   * changed. Only the last write of a key survives - a nested pass can queue the
   * same key twice, and a consumer must not be told about an intermediate value
   * the element no longer has.
   */
  private flushPropertyChanges(element: ElementBaseModel, changes: IElementPropertyChange[]): void {
    if (changes.length === 0) {
      return;
    }
    const lastChangePerKey = new Map<string, unknown>();
    changes.forEach((change) => lastChangePerKey.set(change.propertyKey, change.value));
    this.applyPropertyChangeNotification(
      element,
      Array.from(lastChangePerKey, ([propertyKey, value]) => ({ propertyKey, value })),
    );
  }

  private applyPropertyChangeNotification(
    element: ElementBaseModel,
    changes: IElementPropertyChange[],
  ): void {
    const elementName = String(element?.name ?? '').trim();
    if (!elementName || changes.length === 0) {
      return;
    }
    // A refresh is by element *name*, and every row of a repeater answers to the
    // same name. Refreshing from a row would clone the shared schema entry - which
    // for row 0 is the row's own model - and rebind it under a path another row's
    // evaluation is still writing to. A row refreshes its own model instead, which
    // is equally enough for the repeater to re-render just that row.
    if (this.isRepeaterRowInstance(element)) {
      this.structureService.refreshRowElementReference(element);
    } else {
      this.structureService.refreshElementReferenceAcrossStructures(elementName);
    }
    const elementNameOrPath = String(element.dataPath ?? elementName ?? element.schemaPath ?? '');
    changes.forEach(({ propertyKey, value }) => {
      this.eventService.afterPropertyChanged.fire({
        payload: {
          elementNameOrPath,
          propertyKey,
          value,
          origin: 'logic',
        },
      });
    });
  }

  private async evaluateAndSet(
    data: Record<string, unknown>,
    element: ElementBaseModel,
    key: string,
    setter: (result: unknown) => Promise<void> | void,
  ): Promise<void> {
    const rawExpr = (element as any)[key];
    if (!rawExpr || typeof rawExpr !== 'string') return;
    if (key === 'expression' && this.hasSelfDependencyExpression(element, rawExpr)) {
      this.warnExpressionCycle(
        element,
        `Skipping self-referential expression for "${String(element?.dataPath ?? element?.name ?? '').trim()}".`,
      );
      return;
    }
    try {
      const cleanExpr = this.prepareExpressionForEvaluation(rawExpr, element);
      const result = await this.jexl.eval(
        cleanExpr,
        this.buildEvaluationContext(data, element, true),
      );
      if (
        key === 'expression' &&
        (result === null || result === undefined || this.isInvalidExpressionResult(result))
      ) {
        await setter(null);
        return;
      }
      if (key !== 'expression') {
        await setter(!!result);
        return;
      }
      await setter(result);
    } catch {
      if (key === 'expression') {
        await setter(null);
      }
    }
  }

  private resolveElementExpressionKey(
    element: ElementBaseModel,
    candidateKeys: string[],
  ): string | null {
    for (const key of candidateKeys) {
      const value = String((element as Record<string, unknown>)?.[key] ?? '').trim();
      if (value) {
        return key;
      }
    }
    return null;
  }

  /**
   * The element's own state, before any `readonlyIf` / `disableIf`. It is recorded here,
   * the first time a condition is applied: the preview recorded it lazily, after the first
   * evaluation had already switched the element off, so the condition's result became the
   * element's permanent base and the element never came back on.
   */
  private resolveElementBaseReadonly(element: ElementBaseModel): boolean {
    const record = element as Record<string, unknown>;
    if (typeof record['__pfBaseReadOnly'] !== 'boolean') {
      record['__pfBaseReadOnly'] = Boolean(element.readOnly) && !record['__pfLogicReadOnly'];
    }
    return Boolean(record['__pfBaseReadOnly']);
  }

  private resolveElementBaseDisabled(element: ElementBaseModel): boolean {
    const record = element as Record<string, unknown>;
    if (typeof record['__pfBaseDisabled'] !== 'boolean') {
      record['__pfBaseDisabled'] =
        Boolean(element.disabled) && !record['__pfLogicDisabled'] && !record['__pfAncestorDisabled'];
    }
    return Boolean(record['__pfBaseDisabled']);
  }

  private async applyResetIfState(element: ElementBaseModel, shouldReset: boolean): Promise<void> {
    const markerKey = '__pfResetIfActive';
    const currentState = Boolean((element as Record<string, unknown>)[markerKey]);
    (element as Record<string, unknown>)[markerKey] = shouldReset;
    if (!shouldReset || currentState) {
      return;
    }
    const dataPath = String(element?.dataPath ?? '').trim();
    const resetValue = this.resolveResetValue(element);
    element.value = cloneValue(resetValue);
    if (!dataPath || !this.canWriteToDataPath(dataPath)) {
      return;
    }
    const currentDataValue = this.dataService.getValue(dataPath);
    if (isEqual(currentDataValue, resetValue)) {
      return;
    }
    if (resetValue === undefined) {
      await this.dataService.deleteValue(dataPath);
      return;
    }
    await this.dataService.setValue(dataPath, cloneValue(resetValue));
  }

  /**
   * Runs every side effect tied to an element no longer being visible: clears the element's
   * own value if it opted in with `resetOnHide`, then cascades into its descendants (see
   * `resetDescendantValues`). Called when an element's own `visibleIf` hides it  which also
   * covers every descendant, since a hidden ancestor makes them all invisible too  and when
   * a dialog closes.
   */
  async resetValuesOnHide(element: ElementBaseModel): Promise<void> {
    if (!element) return;
    if ((element as Record<string, unknown>)['resetOnHide']) {
      await this.resetElementValue(element);
    }
    await this.resetDescendantValues(element);
  }

  /**
   * Clears descendant field values under a container that just became hidden (or closed, for
   * a dialog). A descendant is cleared when either the container opted every child in with
   * `resetChildrenOnHide`, or the descendant field opted itself in with `resetOnHide`  so a
   * single field can request this behavior without its enclosing panel/dialog opting in too.
   */
  async resetDescendantValues(container: ElementBaseModel): Promise<void> {
    if (!container) return;
    const resetAllDescendants = Boolean(
      (container as Record<string, unknown>)['resetChildrenOnHide'],
    );
    for (const descendant of this.collectDescendants(container)) {
      if (resetAllDescendants || (descendant as Record<string, unknown>)['resetOnHide']) {
        await this.resetElementValue(descendant);
      }
    }
  }

  /**
   * Descendants come from two disjoint sources: ordinary containers (panel, dialog, tabs,
   * accordion, splitter) place their content via the page rows/columns layout tree, which
   * `getLayoutDescendantElementNames` walks by element name; dynamicPanel/dynamicTable repeater
   * rows are instantiated at runtime instead and only carry a `parentElement` back-reference, so
   * those still need the chain walk below.
   */
  private collectDescendants(container: ElementBaseModel): ElementBaseModel[] {
    const flatModelMap = this.structureService.flatModelMap ?? {};
    const descendants: ElementBaseModel[] = [];
    const seen = new Set<ElementBaseModel>();
    const addDescendant = (candidate: ElementBaseModel | undefined | null): void => {
      if (!candidate || candidate === container || seen.has(candidate)) {
        return;
      }
      seen.add(candidate);
      descendants.push(candidate);
    };

    const containerName = String(container?.name ?? '').trim();
    if (containerName) {
      this.structureService
        .getLayoutDescendantElementNames(containerName)
        .forEach((name) => addDescendant(flatModelMap[name] as ElementBaseModel));
    }

    // Only repeater and template containers are ever a `parentElement`, so for anything
    // else the chain walk below finds nothing; skipping it matters when hundreds of fields
    // are hidden in one pass on a large form.
    if (!isTemplateContainerType(container?.type) && container?.type !== 'dynamicTable') {
      return descendants;
    }

    const candidates = Object.values(flatModelMap) as ElementBaseModel[];
    candidates.forEach((candidate) => {
      if (this.isDescendantOf(candidate, container)) {
        addDescendant(candidate);
      }
    });

    return descendants;
  }

  private isDescendantOf(element: ElementBaseModel, container: ElementBaseModel): boolean {
    let current = element?.parentElement as ElementBaseModel | undefined;
    // Guard against a malformed structure looping the parent chain back on itself.
    let depth = 0;
    while (current && depth < 100) {
      if (current === container) {
        return true;
      }
      current = current.parentElement as ElementBaseModel | undefined;
      depth += 1;
    }
    return false;
  }

  private async resetElementValue(element: ElementBaseModel): Promise<void> {
    const dataPath = String(element?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    const resetValue = this.resolveResetValue(element);
    element.value = cloneValue(resetValue);
    if (!this.canWriteToDataPath(dataPath)) {
      return;
    }
    const currentDataValue = this.dataService.getValue(dataPath);
    if (isEqual(currentDataValue, resetValue)) {
      return;
    }
    if (resetValue === undefined) {
      await this.dataService.deleteValue(dataPath);
      return;
    }
    await this.dataService.setValue(dataPath, cloneValue(resetValue));
  }

  private resolveResetValue(element: ElementBaseModel): unknown {
    const rawElement = element as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(rawElement, 'defaultValue')) {
      const rawDefaultValue = cloneValue(rawElement['defaultValue']);
      if (!this.shouldEvaluateDefaultExpression(rawDefaultValue)) {
        return rawDefaultValue;
      }
      const expression = this.normalizeDefaultExpression(String(rawDefaultValue ?? ''));
      if (!expression) {
        return rawDefaultValue;
      }
      const evaluatedValue = this.evaluateInlineExpression(expression, element);
      return evaluatedValue === undefined ? rawDefaultValue : cloneValue(evaluatedValue);
    }
    if (Array.isArray(element.value)) {
      return [];
    }
    if (typeof element.value === 'boolean') {
      return false;
    }
    return undefined;
  }

  private shouldEvaluateDefaultExpression(value: unknown): boolean {
    if (typeof value !== 'string') {
      return false;
    }
    const normalized = value.trim();
    if (!normalized) {
      return false;
    }
    if (normalized.startsWith('=')) {
      return true;
    }
    return normalized.includes('{') && normalized.includes('}');
  }

  private normalizeDefaultExpression(value: string): string {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return '';
    }
    if (normalized.startsWith('=')) {
      return normalized.slice(1).trim();
    }
    return normalized;
  }

  /**
   * `lazy` is for a context only jexl reads: it clones a data key when the expression
   * names it bare instead of cloning the whole tree up front. A context handed on to
   * other code (a data source request) stays a plain object.
   */
  private buildEvaluationContext(
    data: Record<string, unknown>,
    element?: ElementBaseModel | null,
    lazy = false,
  ): Record<string, unknown> {
    const context = lazy
      ? this.dataService.buildLazyRuntimeContext(data)
      : this.dataService.buildRuntimeContext(undefined, data);
    const selfContext = this.buildSelfExpressionContext(element);
    if (selfContext) {
      context['__self'] = selfContext;
      context['__element'] = selfContext;
    }
    const runtimeVariables = get(context, '__variables');
    if (
      !runtimeVariables ||
      typeof runtimeVariables !== 'object' ||
      Array.isArray(runtimeVariables)
    ) {
      return context;
    }
    Object.entries(runtimeVariables as Record<string, unknown>).forEach(([key, value]) => {
      const normalizedKey = String(key ?? '').trim();
      if (!normalizedKey || normalizedKey === 'route' || normalizedKey === 'external') {
        return;
      }
      if (Object.prototype.hasOwnProperty.call(context, normalizedKey)) {
        return;
      }
      context[normalizedKey] = value;
    });
    return context;
  }

  private isInvalidExpressionResult(value: unknown): boolean {
    return typeof value === 'number' && !Number.isFinite(value);
  }

  private normalizeExpressionResultForElement(element: ElementBaseModel, result: unknown): unknown {
    if (result === null || result === undefined) {
      return null;
    }
    const elementType = String(element?.type ?? '')
      .trim()
      .toLowerCase();
    if (elementType !== 'number') {
      return result;
    }
    const numericValue = this.resolveExpressionNumericValue(result, element);
    if (numericValue === null) {
      return null;
    }
    const roundedNumericValue = this.applyExpressionMaxFractionDigits(element, numericValue);
    const storageType = String((element as Record<string, unknown>)['valueStorageType'] ?? 'number')
      .trim()
      .toLowerCase();
    if (storageType !== 'string') {
      return roundedNumericValue;
    }
    return this.formatNumberForStringStorage(element, roundedNumericValue);
  }

  private resolveExpressionNumericValue(
    elementValue: unknown,
    element: ElementBaseModel,
  ): number | null {
    if (typeof elementValue === 'number') {
      return Number.isFinite(elementValue) ? elementValue : null;
    }
    if (typeof elementValue !== 'string') {
      return null;
    }
    const normalized = elementValue.trim();
    if (!normalized) {
      return null;
    }
    const preferredLocale = String(
      (element as Record<string, unknown>)['visualFormatLocale'] ?? '',
    ).trim();
    const parsed = this.localeFormatService.parseNumber(normalized, preferredLocale);
    return parsed === null ? null : parsed;
  }

  private applyExpressionMaxFractionDigits(element: ElementBaseModel, value: number): number {
    if (!Boolean((element as Record<string, unknown>)['visualFormatEnabled'])) {
      return value;
    }
    const rawMaxDigits = (element as Record<string, unknown>)['visualFormatMaxFractionDigits'];
    const parsedMaxDigits = Number(rawMaxDigits);
    if (!Number.isFinite(parsedMaxDigits)) {
      return value;
    }
    const maxDigits = Math.max(0, Math.min(20, Math.floor(parsedMaxDigits)));
    return Number(value.toFixed(maxDigits));
  }

  private formatNumberForStringStorage(element: ElementBaseModel, value: number): string {
    if (!Boolean((element as Record<string, unknown>)['visualFormatEnabled'])) {
      return this.stringifyNumber(value);
    }
    const locale = this.localeFormatService.resolveLocale(
      String((element as Record<string, unknown>)['visualFormatLocale'] ?? '').trim(),
    );
    const useGroupingRaw = (element as Record<string, unknown>)['visualFormatUseGrouping'];
    const useGrouping =
      useGroupingRaw === undefined || useGroupingRaw === null ? true : Boolean(useGroupingRaw);
    const minimumFractionDigits = this.resolveConfiguredFractionDigits(
      (element as Record<string, unknown>)['visualFormatMinFractionDigits'],
    );
    const maximumFractionDigits = this.resolveConfiguredFractionDigits(
      (element as Record<string, unknown>)['visualFormatMaxFractionDigits'],
    );
    return this.localeFormatService.formatNumber(value, {
      locale,
      useGrouping,
      minimumFractionDigits: minimumFractionDigits ?? undefined,
      maximumFractionDigits: maximumFractionDigits ?? undefined,
    });
  }

  private resolveConfiguredFractionDigits(value: unknown): number | null {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return null;
    }
    return Math.max(0, Math.min(20, Math.floor(parsed)));
  }

  private stringifyNumber(value: number): string {
    if (!Number.isFinite(value)) {
      return '';
    }
    if (Number.isInteger(value)) {
      return String(value);
    }
    const rounded = Number(value.toFixed(12));
    return String(rounded)
      .replace(/(\.\d*?)0+$/, '$1')
      .replace(/\.$/, '');
  }

  private removeBraces(str: string): string {
    return str.replace(/{/g, '').replace(/}/g, '');
  }

  private resolveExpressionPlaceholders(
    expression: string,
    localContext?: Record<string, unknown> | null,
  ): string {
    if (!expression || !expression.includes('{')) {
      return expression;
    }
    return expression.replace(/\{([^}]+)\}/g, (_match, token) => {
      const resolvedToken = String(token ?? '').trim();
      if (!resolvedToken) {
        return '""';
      }
      // A token that only exists in the caller's own scope (`row`, `item`,
      // `selectedRows` inside a table rule) has to stay a plain path - `getVal`
      // reads the global data tree and would never see it.
      if (this.isLocalScopeToken(localContext, resolvedToken)) {
        return resolvedToken;
      }
      const escapedToken = resolvedToken.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      return `getVal("${escapedToken}")`;
    });
  }

  private isLocalScopeToken(
    localContext: Record<string, unknown> | null | undefined,
    token: string,
  ): boolean {
    if (!localContext || typeof localContext !== 'object' || Array.isArray(localContext)) {
      return false;
    }
    if (!/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[\d+\])*$/.test(token)) {
      return false;
    }
    const rootKey = token.split(/[.[]/)[0];
    if (!rootKey || !Object.prototype.hasOwnProperty.call(localContext, rootKey)) {
      return false;
    }
    // An element name, a declared runtime variable or a real data key must keep
    // going through `getVal`, which knows where those live - a variable sits under
    // `__variables`, never at the root of the local context.
    if (this.structureService.flatModelMap?.[rootKey]) {
      return false;
    }
    if (this.declaredRuntimeVariableNames().has(rootKey)) {
      return false;
    }
    return !Object.prototype.hasOwnProperty.call(this.dataService.getData() ?? {}, rootKey);
  }

  async runPropertyCondition(
    data: unknown,
    condition: string,
    element?: ElementBaseModel | null,
  ): Promise<unknown> {
    const context = this.buildConditionContext(data, element);
    const prepared = this.prepareConditionExpression(condition, element, context, false);
    this.activeLocalContexts.push(context);
    try {
      return await this.jexl.eval(prepared, context as any);
    } finally {
      this.activeLocalContexts.pop();
    }
  }

  evaluateInlineExpression(
    expression: string,
    element?: ElementBaseModel | null | undefined,
  ): unknown {
    const normalizedExpression = String(expression ?? '').trim();
    if (!normalizedExpression) {
      return undefined;
    }
    const baseData = this.dataService.getData();
    const evaluationContext = this.buildEvaluationContext(baseData, element, true);
    const fallbackElement = (element ?? ({} as ElementBaseModel)) as ElementBaseModel;
    try {
      const cleanExpression = this.prepareExpressionForEvaluation(
        normalizedExpression,
        fallbackElement,
        null,
        true,
      );
      const result = this.jexl.evalSync(cleanExpression, evaluationContext as any);
      return this.isInvalidExpressionResult(result) ? undefined : result;
    } catch {
      return undefined;
    }
  }

  runPropertyConditionSync(
    data: unknown,
    condition: string,
    element?: ElementBaseModel | null,
  ): unknown {
    const context = this.buildConditionContext(data, element);
    const prepared = this.prepareConditionExpression(condition, element, context, true);
    this.activeLocalContexts.push(context);
    try {
      return this.jexl.evalSync(prepared, context as any);
    } finally {
      this.activeLocalContexts.pop();
    }
  }

  /**
   * Property conditions arrive from actions, validators, table rules, triggers and
   * the dynamic-text pipe with their own local context. They still have to accept
   * exactly the syntax the documentation shows - `isEmpty({companyCode})`,
   * `filterArray({tasks}, status == "OPEN")`, `getValue({select1})` - so they go
   * through the very same preparation as an element's own expression.
   */
  private prepareConditionExpression(
    condition: string,
    element: ElementBaseModel | null | undefined,
    localContext: Record<string, unknown> | null,
    sync: boolean,
  ): string {
    const normalizedCondition = String(condition ?? '').trim();
    if (!normalizedCondition) {
      return normalizedCondition;
    }
    try {
      return this.prepareExpressionForEvaluation(
        normalizedCondition,
        element ?? null,
        localContext,
        sync,
      );
    } catch {
      return normalizedCondition;
    }
  }

  private buildConditionContext(
    data: unknown,
    element?: ElementBaseModel | null,
  ): Record<string, unknown> {
    const baseContext =
      data && typeof data === 'object' && !Array.isArray(data)
        ? (data as Record<string, unknown>)
        : {};
    const selfContext = this.buildSelfExpressionContext(element);
    if (!selfContext) {
      return baseContext;
    }
    return {
      ...baseContext,
      __self: selfContext,
      __element: selfContext,
    };
  }

  replacePlaceholder(element: ElementBaseModel, dataPath: string): string {
    if (!dataPath) return dataPath;
    return this.applyContextToExpression(dataPath, element);
  }

  // ---------------------------------------------------------------------------
  // Expression preparation
  //
  // Jexl evaluates every argument before the function sees it, so a collection
  // predicate written the natural way - `filterArray({users}, role == "ADMIN")` -
  // would be evaluated once against the outer scope instead of once per item.
  // The predicate is therefore turned into a string literal here and evaluated
  // per item inside the handler, which is what lets it read the item's own fields
  // alongside `{el5}` and `{variable1}`.
  // ---------------------------------------------------------------------------

  /** Functions whose second argument is a per-item condition or field selector. */
  private static readonly COLLECTION_PREDICATE_FUNCTIONS = [
    'filterArray',
    'findInArray',
    'existsInArray',
    'countArray',
    'countInArray',
    'sumArray',
    'sumInArray',
    'avgArray',
    'avgInArray',
    'minArray',
    'minInArray',
    'maxArray',
    'maxInArray',
    'mapArray',
    'getFirst',
    'getLast',
    'firstInArray',
    'lastInArray',
    'joinArray',
    'joinInArray',
    'collectValuesFrom',
  ];

  /** Functions that take an element reference rather than an element's value. */
  private static readonly ELEMENT_REFERENCE_FUNCTIONS = [
    'getLabel',
    'getValue',
    'getElementProperty',
    'getProp',
    'setElementProperty',
    'setProp',
    // The writers name their target, so `setValue({variable1}, 5)` must not have
    // the token swapped for the variable's current value first.
    'setValue',
    'setVar',
    'sumValue',
    'sumVar',
    'addValue',
    'pushValue',
    'pushVar',
  ];

  private prepareExpressionForEvaluation(
    rawExpression: string,
    element?: ElementBaseModel | null,
    localContext?: Record<string, unknown> | null,
    sync = false,
  ): string {
    const withAssignment = this.rewriteAssignmentExpression(String(rawExpression ?? '').trim());
    const withElementRefs = this.rewriteElementReferenceArguments(withAssignment);
    const withPlaceholders = this.resolveExpressionPlaceholders(
      withElementRefs,
      localContext,
    ).trim();
    // `row.`/`panel.` are rewritten to the element's own row path, but only when
    // the caller has not already put a real `row`/`panel` object in scope.
    const withContext =
      element && !this.hasLocalRowScope(localContext)
        ? this.applyContextToExpression(withPlaceholders, element)
        : withPlaceholders;
    const withSyncCalls = sync ? this.rewriteAsyncFunctionsForSync(withContext) : withContext;
    return this.quoteCollectionPredicateArguments(withSyncCalls);
  }

  /**
   * Lets an expression be written as an assignment:
   *
   *   {variable1} = {row.column3} + 40      ->  setValue("variable1", ...)
   *   {variable1} += {row.column3}          ->  sumValue("variable1", ...)
   *
   * The target keeps its braces in the authored text because that is how every
   * other reference is written, but it names the target rather than reading it,
   * so it is turned into a quoted name before placeholders are substituted.
   * `==` and the other comparisons are left alone.
   */
  private rewriteAssignmentExpression(expression: string): string {
    const normalizedExpression = String(expression ?? '').trim();
    if (!normalizedExpression.startsWith('{')) {
      return normalizedExpression;
    }
    const assignmentMatch = normalizedExpression.match(
      /^\{([^}]+)\}\s*(\+=|=)(?!=)\s*([\s\S]+)$/,
    );
    if (!assignmentMatch) {
      return normalizedExpression;
    }
    const target = String(assignmentMatch[1] ?? '').trim();
    const valueExpression = String(assignmentMatch[3] ?? '').trim();
    if (!target || !valueExpression) {
      return normalizedExpression;
    }
    const functionName = assignmentMatch[2] === '+=' ? 'sumValue' : 'setValue';
    return `${functionName}(${JSON.stringify(target)}, ${valueExpression})`;
  }

  private hasLocalRowScope(localContext?: Record<string, unknown> | null): boolean {
    if (!localContext || typeof localContext !== 'object' || Array.isArray(localContext)) {
      return false;
    }
    return (
      Object.prototype.hasOwnProperty.call(localContext, 'row') ||
      Object.prototype.hasOwnProperty.call(localContext, 'panel')
    );
  }

  /**
   * `runDataSource` has to await an HTTP call, which a synchronous evaluation
   * cannot do. Instead of failing the whole expression the call is redirected to
   * the cached reader, which serves the last known payload and schedules a
   * refresh - the refreshed value lands in `__dataSource.<name>` and re-triggers
   * every expression that depends on it.
   */
  private rewriteAsyncFunctionsForSync(expression: string): string {
    if (!expression || !expression.includes('(')) {
      return expression;
    }
    return expression.replace(/\b(?:runDataSource|reloadDataSource)\s*\(/g, 'dataSourceValue(');
  }

  /**
   * `getLabel({select1})` reads as "the label of select1", so the token names the
   * element - it must not be replaced by that element's value first.
   */
  private rewriteElementReferenceArguments(expression: string): string {
    if (!expression || !expression.includes('{')) {
      return expression;
    }
    const names = ExpressionService.ELEMENT_REFERENCE_FUNCTIONS.join('|');
    return expression.replace(
      new RegExp(`\\b(${names})\\s*\\(\\s*\\{([^}]+)\\}\\s*(?=[,)])`, 'g'),
      (_match, functionName: string, token: string) =>
        `${functionName}(${JSON.stringify(String(token ?? '').trim())}`,
    );
  }

  private quoteCollectionPredicateArguments(expression: string): string {
    if (!expression || !expression.includes('(')) {
      return expression;
    }
    const names = ExpressionService.COLLECTION_PREDICATE_FUNCTIONS.join('|');
    const pattern = new RegExp(`\\b(${names})\\s*\\(`, 'g');
    let result = expression;
    let searchFrom = 0;

    for (;;) {
      pattern.lastIndex = searchFrom;
      const match = pattern.exec(result);
      if (!match) {
        return result;
      }
      const openIndex = match.index + match[0].length - 1;
      // A name inside a string literal is data, not a call - skip it, otherwise a
      // predicate that was already quoted would be rewritten a second time.
      if (this.isIndexInsideStringLiteral(result, match.index)) {
        searchFrom = match.index + 1;
        continue;
      }
      const closeIndex = this.findMatchingParenthesis(result, openIndex);
      if (closeIndex < 0) {
        return result;
      }
      const argumentsText = result.slice(openIndex + 1, closeIndex);
      const argumentParts = this.splitTopLevelArguments(argumentsText);
      const predicateText = String(argumentParts[1] ?? '').trim();
      // Scanning resumes right after this call's `(` so a nested call in the
      // argument list - `mapArray(filterArray({tasks}, status == "OPEN"), title)` -
      // gets its own predicate quoted too. Only the second argument is a
      // predicate; anything after it (a separator, a unique flag) stays a value.
      if (argumentParts.length < 2 || !predicateText || this.isQuotedLiteral(predicateText)) {
        searchFrom = openIndex + 1;
        continue;
      }
      argumentParts[1] = JSON.stringify(predicateText);
      result = `${result.slice(0, openIndex + 1)}${argumentParts.join(',')}${result.slice(closeIndex)}`;
      searchFrom = openIndex + 1;
    }
  }

  private findMatchingParenthesis(text: string, openIndex: number): number {
    let depth = 0;
    let quoteChar = '';
    for (let index = openIndex; index < text.length; index++) {
      const character = text[index];
      if (quoteChar) {
        if (character === '\\') {
          index++;
        } else if (character === quoteChar) {
          quoteChar = '';
        }
        continue;
      }
      if (character === '"' || character === "'") {
        quoteChar = character;
        continue;
      }
      if (character === '(') {
        depth++;
        continue;
      }
      if (character === ')') {
        depth--;
        if (depth === 0) {
          return index;
        }
      }
    }
    return -1;
  }

  private splitTopLevelArguments(text: string): string[] {
    const parts: string[] = [];
    let currentStart = 0;
    let cursor = 0;
    for (;;) {
      const separatorIndex = this.findTopLevelComma(text.slice(cursor));
      if (separatorIndex < 0) {
        parts.push(text.slice(currentStart));
        return parts;
      }
      const absoluteIndex = cursor + separatorIndex;
      parts.push(text.slice(currentStart, absoluteIndex));
      currentStart = absoluteIndex + 1;
      cursor = currentStart;
    }
  }

  private findTopLevelComma(text: string): number {
    let depth = 0;
    let quoteChar = '';
    for (let index = 0; index < text.length; index++) {
      const character = text[index];
      if (quoteChar) {
        if (character === '\\') {
          index++;
        } else if (character === quoteChar) {
          quoteChar = '';
        }
        continue;
      }
      if (character === '"' || character === "'") {
        quoteChar = character;
        continue;
      }
      if (character === '(' || character === '[' || character === '{') {
        depth++;
        continue;
      }
      if (character === ')' || character === ']' || character === '}') {
        depth--;
        continue;
      }
      if (character === ',' && depth === 0) {
        return index;
      }
    }
    return -1;
  }

  private isIndexInsideStringLiteral(text: string, index: number): boolean {
    let quoteChar = '';
    for (let cursor = 0; cursor < index && cursor < text.length; cursor++) {
      const character = text[cursor];
      if (quoteChar) {
        if (character === '\\') {
          cursor++;
        } else if (character === quoteChar) {
          quoteChar = '';
        }
        continue;
      }
      if (character === '"' || character === "'") {
        quoteChar = character;
      }
    }
    return quoteChar !== '';
  }

  private isQuotedLiteral(text: string): boolean {
    const normalized = String(text ?? '').trim();
    if (normalized.length < 2) {
      return false;
    }
    const first = normalized[0];
    if (first !== '"' && first !== "'") {
      return false;
    }
    return this.findMatchingQuoteIndex(normalized, first) === normalized.length - 1;
  }

  private findMatchingQuoteIndex(text: string, quoteChar: string): number {
    for (let index = 1; index < text.length; index++) {
      if (text[index] === '\\') {
        index++;
        continue;
      }
      if (text[index] === quoteChar) {
        return index;
      }
    }
    return -1;
  }

  applyContextToExpression(expression: string, element: ElementBaseModel): string {
    if (!expression) return expression;
    let resolvedExpression = expression;
    resolvedExpression = this.applyIndexContextTokens(resolvedExpression, element);
    const rowPath = this.resolveCurrentRowPath(element);
    if (rowPath) {
      resolvedExpression = resolvedExpression.replace(/\brow\./g, `${rowPath}.`);
    }
    const panelPath = this.resolveCurrentPanelPath(element) ?? rowPath;
    if (panelPath) {
      resolvedExpression = resolvedExpression.replace(/\bpanel\./g, `${panelPath}.`);
    }
    return resolvedExpression;
  }

  private resolveCurrentRowPath(element: ElementBaseModel): string | null {
    // Table cells declare their row array explicitly, so ask the shared resolver
    // first - the parent-type check below only knows dynamicTable/dynamicPanel
    // and would otherwise resolve `row.` to the table's own dataPath.
    const rowScope = resolveElementRowScope(element, (dataPath) =>
      this.dataService.getValue(dataPath),
    );
    if (rowScope) {
      return rowScope.rowPath;
    }
    const parent = element?.parentElement;
    if (!parent?.dataPath) {
      return null;
    }
    if (parent.type === 'dynamicTable' || isTemplateContainerType(parent.type)) {
      const index = this.resolveContextIndex(element, parent);
      return templateRowPath(parent.dataPath, index, parent.type);
    }
    return parent.dataPath;
  }

  private resolveCurrentPanelPath(element: ElementBaseModel): string | null {
    let current: ElementBaseModel | undefined = element;
    while (current?.parentElement) {
      const parent = current.parentElement;
      if (isTemplateContainerType(parent.type) && parent.dataPath) {
        const index = this.resolveContextIndex(current, parent);
        return templateRowPath(parent.dataPath, index, parent.type);
      }
      current = parent;
    }
    return null;
  }

  private resolveContextIndex(child: ElementBaseModel, parent: ElementBaseModel): number {
    const indexedFromPath = this.resolveContextIndexFromDataPath(child?.dataPath, parent?.dataPath);
    if (indexedFromPath !== null) {
      return indexedFromPath;
    }
    if (typeof child?.index === 'number' && Number.isFinite(child.index)) {
      return child.index;
    }
    if (typeof parent?.index === 'number' && Number.isFinite(parent.index)) {
      return parent.index;
    }
    return 0;
  }

  private resolveContextIndexFromDataPath(
    childDataPath: string | undefined,
    parentDataPath: string | undefined,
  ): number | null {
    const normalizedChildPath = String(childDataPath ?? '').trim();
    const normalizedParentPath = String(parentDataPath ?? '').trim();
    if (!normalizedChildPath || !normalizedParentPath) {
      return null;
    }
    if (!normalizedChildPath.startsWith(`${normalizedParentPath}[`)) {
      return null;
    }
    const relativePath = normalizedChildPath.slice(normalizedParentPath.length);
    const indexMatch = relativePath.match(/^\[(\d+)\]/);
    if (!indexMatch) {
      return null;
    }
    const parsedIndex = Number(indexMatch[1]);
    return Number.isFinite(parsedIndex) ? parsedIndex : null;
  }

  private resolveEventElement(
    sender: ElementBaseModel | null | undefined,
    dataPath: string | undefined,
  ): ElementBaseModel | null {
    if (sender) {
      return sender;
    }
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath) {
      return null;
    }
    return (this.structureService.flatModelMap[normalizedPath] as ElementBaseModel) ?? null;
  }

  private buildValueChangeSkipKey(
    dataPath: string | undefined,
    sender: ElementBaseModel | null | undefined,
    trigger: string | undefined,
  ): string {
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath || !sender) {
      return '';
    }
    const normalizedTrigger = String(trigger ?? '')
      .trim()
      .toLowerCase();
    if (
      normalizedTrigger !== 'input' &&
      normalizedTrigger !== 'change' &&
      normalizedTrigger !== 'blur'
    ) {
      return '';
    }
    const senderKey = String(sender?.dataPath ?? '').trim() || String(sender?.name ?? '').trim();
    if (!senderKey) {
      return '';
    }
    return `${normalizedPath}::${senderKey}::${normalizedTrigger}`;
  }

  // ---------------------------------------------------------------------------
  // Content translation
  //
  // Dynamic values (a status coming from an API, an option code) never pass
  // through the structure's translation entries, which are keyed by structure
  // path. `translate()` opens the very same per-language dictionary to raw keys,
  // so a multi-language view can render `{row.status}` as "Bug" without a
  // per-element translation being declared anywhere.
  // ---------------------------------------------------------------------------

  private translateContentValue(value: unknown, fallback?: unknown): string {
    const normalizedValue = this.stringifyTranslationKey(value);
    const normalizedFallback =
      fallback === undefined || fallback === null ? '' : this.stringifyTranslationKey(fallback);
    if (!normalizedValue) {
      return normalizedFallback;
    }
    const dictionary = this.resolveContentDictionary();
    const translated =
      dictionary[normalizedValue] ??
      dictionary[`values.${normalizedValue}`] ??
      dictionary[normalizedValue.toLowerCase()];
    const resolved = String(translated ?? '').trim();
    if (resolved) {
      return resolved;
    }
    return normalizedFallback || normalizedValue;
  }

  private stringifyTranslationKey(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'object') {
      return '';
    }
    return String(value).trim();
  }

  private resolveContentDictionary(): Record<string, string> {
    const localization = (this.structureService.getPreviewStructure()?.localization ??
      this.structureService.getStructure()?.localization) as
      | { texts?: Record<string, Record<string, string>> }
      | undefined;
    const texts = localization?.texts;
    if (!texts || typeof texts !== 'object') {
      return {};
    }
    const dictionary = texts[this.resolveActiveLanguage()];
    return dictionary && typeof dictionary === 'object' ? dictionary : {};
  }

  private resolveActiveLanguage(): string {
    const previewLanguage = String(
      this.structureService.getPreviewStructure()?.settings?.language ?? '',
    ).trim();
    if (previewLanguage) {
      return previewLanguage;
    }
    const structureLanguage = String(
      this.structureService.getStructure()?.settings?.language ?? '',
    ).trim();
    if (structureLanguage) {
      return structureLanguage;
    }
    const localization = (this.structureService.getStructure()?.localization ?? null) as {
      defaultLanguage?: string;
    } | null;
    return String(localization?.defaultLanguage ?? '').trim();
  }

  private isRuntimeVariablePath(dataPath: string): boolean {
    if (!dataPath) {
      return false;
    }
    return dataPath === '__variables' || dataPath.startsWith('__variables.');
  }

  /**
   * Runtime namespaces that only change on navigation. Everything else under `__`
   * - `__table`, `__listGrid`, `__tabs`, `__progressFlow`, `__page`, `__form`,
   * `__dialog`, `__dataSource`, and `__external`, which setRuntimeVariableContext()
   * changes at any time - is live state an expression is allowed to depend on, so a
   * change there has to re-run the expressions reading it.
   */
  private static readonly STATIC_RUNTIME_NAMESPACES = new Set(['__route']);

  private isRuntimeStatePath(dataPath: string): boolean {
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath.startsWith('__')) {
      return false;
    }
    const rootNamespace = normalizedPath.split(/[.[]/)[0];
    if (ExpressionService.STATIC_RUNTIME_NAMESPACES.has(rootNamespace)) {
      return false;
    }
    return rootNamespace !== '__self' && rootNamespace !== '__element';
  }

  /**
   * Whether a path with no element behind it is still worth tracking as an
   * expression dependency: a runtime variable, a runtime state object, or anything
   * that already exists in the data tree (a variable projected through
   * `includeInDataJson`, a value written by an action).
   */
  private isDependableDataPath(dataPath: string): boolean {
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath || normalizedPath === 'data') {
      return false;
    }
    if (this.isRuntimeVariablePath(normalizedPath)) {
      return true;
    }
    if (normalizedPath.startsWith('__')) {
      return this.isRuntimeStatePath(normalizedPath);
    }
    return this.hasPathInData(this.dataService.getData(), normalizedPath);
  }

  private async evaluateAllMappedExpressions(): Promise<void> {
    const elements = Object.values(this.structureService.flatModelMap ?? {}) as ElementBaseModel[];
    await this.evaluateElementsInDependencyOrder(elements);
  }

  private async evaluateElementsInDependencyOrder(elements: ElementBaseModel[]): Promise<void> {
    const normalizedElements = elements.filter(Boolean);
    if (normalizedElements.length === 0) {
      return;
    }
    const incomingCounts = new Map<string, number>();
    const elementMap = new Map<string, ElementBaseModel>();
    normalizedElements.forEach((element) => {
      const dataPath = String(element?.dataPath ?? '').trim();
      if (!dataPath) {
        return;
      }
      elementMap.set(dataPath, element);
      incomingCounts.set(dataPath, 0);
    });
    const dependentsByPath = new Map<string, string[]>();
    normalizedElements.forEach((element) => {
      const dependents = this.dependentPathsOf(element);
      dependentsByPath.set(String(element?.dataPath ?? '').trim(), dependents);
      dependents.forEach((dependentPath) => {
        const normalizedDependentPath = String(dependentPath ?? '').trim();
        if (!normalizedDependentPath || !incomingCounts.has(normalizedDependentPath)) {
          return;
        }
        incomingCounts.set(
          normalizedDependentPath,
          (incomingCounts.get(normalizedDependentPath) ?? 0) + 1,
        );
      });
    });

    const queue = normalizedElements.filter((element) => {
      const dataPath = String(element?.dataPath ?? '').trim();
      return dataPath && (incomingCounts.get(dataPath) ?? 0) === 0;
    });
    const evaluated = new Set<string>();

    // One copy of the data for the pass's writes rather than one per result.
    this.dataService.beginWriteBatch();
    try {
      while (queue.length > 0) {
        const current = queue.shift();
        const currentPath = String(current?.dataPath ?? '').trim();
        if (!current || !currentPath || evaluated.has(currentPath)) {
          continue;
        }
        await this.evaluateElementExpressionsOnce(current, evaluated);
        const dependents = dependentsByPath.get(currentPath) ?? [];
        dependents.forEach((dependentPath) => {
          const normalizedDependentPath = String(dependentPath ?? '').trim();
          if (!normalizedDependentPath || !incomingCounts.has(normalizedDependentPath)) {
            return;
          }
          const nextCount = Math.max(0, (incomingCounts.get(normalizedDependentPath) ?? 0) - 1);
          incomingCounts.set(normalizedDependentPath, nextCount);
          if (nextCount === 0) {
            const dependentElement = elementMap.get(normalizedDependentPath);
            if (dependentElement) {
              queue.push(dependentElement);
            }
          }
        });
      }

      for (const element of normalizedElements) {
        await this.evaluateElementExpressionsOnce(element, evaluated);
      }
    } finally {
      this.dataService.endWriteBatch();
    }
  }

  private async evaluateElementExpressionsOnce(
    element: ElementBaseModel,
    evaluated: Set<string>,
  ): Promise<void> {
    const dataPath = String(element?.dataPath ?? '').trim();
    if (!dataPath || evaluated.has(dataPath)) {
      return;
    }
    evaluated.add(dataPath);
    await this.evaluateAllExpressions(this.dataService.getData(), element);
  }

  private async evaluateAffectedElementsForPath(dataPath: string): Promise<void> {
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath) {
      return;
    }
    // These passes are started fire-and-forget from data events, so the same path
    // can be in flight twice. Two interleaved passes read the data tree at
    // different points and the older one writes last, which cleared an expression
    // result that had just been computed correctly.
    if (this.pendingAffectedPathEvaluations.has(normalizedPath)) {
      return;
    }
    const affected = this.findElementsDependingOnPath(normalizedPath);
    if (!affected) {
      return;
    }
    this.pendingAffectedPathEvaluations.add(normalizedPath);
    try {
      await this.evaluateCascade(affected);
    } finally {
      this.pendingAffectedPathEvaluations.delete(normalizedPath);
    }
  }

  /**
   * The elements whose logic reads `changedPath`, in model map order; `null` when there
   * are no models at all. Asking every element on every write made loading a large form
   * quadratic: each of thousands of default values scanned thousands of elements. Two
   * related paths always share their first segment (`a`, `a.b`, `a[0].c`), so the
   * elements are indexed by the first segment of each path they read, and only those
   * under the changed path's first segment are asked. The answer is still
   * `doesElementDependOnPath`; the index only skips elements that cannot match.
   */
  private findElementsDependingOnPath(changedPath: string): ElementBaseModel[] | null {
    const flatModelMap = (this.structureService.flatModelMap ?? {}) as Record<
      string,
      ElementBaseModel
    >;
    const index = this.resolveDependencyRootIndex(flatModelMap);
    if (index.keys.length === 0) {
      return null;
    }
    const positions = index.byRoot.get(this.firstPathSegment(changedPath)) ?? [];
    return positions
      .map((position) => index.elements[position])
      .filter((element) => this.doesElementDependOnPath(element, changedPath));
  }

  /**
   * Built from the same per-burst dependencies as `doesElementDependOnPath` and dropped
   * with them. It is checked against the live map whenever the map was written
   * (`modelMapVersion`), an element property was announced as changed, or a new
   * synchronous run began: the same keys in the same order, and per element the same
   * object or, for a model that was replaced or edited, the same first segments.
   * Anything else rebuilds it.
   */
  private dependencyRootIndex: {
    map: Record<string, ElementBaseModel>;
    mapVersion: number;
    propertyVersion: number;
    keys: string[];
    elements: ElementBaseModel[];
    signatures: unknown[][];
    roots: string[][];
    byRoot: Map<string, number[]>;
  } | null = null;

  /** Counts announced element property changes; an edited expression changes what reads what. */
  private propertyChangeVersion = 0;

  private dependencyRootIndexCheckedThisRun = false;

  private resolveDependencyRootIndex(
    flatModelMap: Record<string, ElementBaseModel>,
  ): NonNullable<ExpressionService['dependencyRootIndex']> {
    const current = this.dependencyRootIndex;
    const mapVersion = this.structureService.modelMapVersion;
    if (
      current &&
      current.map === flatModelMap &&
      current.mapVersion === mapVersion &&
      current.propertyVersion === this.propertyChangeVersion &&
      this.dependencyRootIndexCheckedThisRun
    ) {
      return current;
    }
    if (!this.dependencyRootIndexCheckedThisRun) {
      this.dependencyRootIndexCheckedThisRun = true;
      queueMicrotask(() => {
        this.dependencyRootIndexCheckedThisRun = false;
      });
    }
    const keys = Object.keys(flatModelMap);
    if (
      current &&
      current.map === flatModelMap &&
      current.keys.length === keys.length &&
      current.keys.every((key, position) => key === keys[position])
    ) {
      let valid = true;
      for (let position = 0; position < keys.length && valid; position++) {
        const element = flatModelMap[keys[position]];
        // A refreshed model is a new object with the same logic; within one burst the
        // same signature gives the same cached dependencies, so only the reference moves.
        if (!this.matchesDependencySignature(element, current.signatures[position])) {
          const roots = this.dependencyRootsOf(element);
          valid =
            roots.length === current.roots[position].length &&
            roots.every((root, at) => root === current.roots[position][at]);
          current.signatures[position] = this.dependencySignatureOf(element);
        }
        current.elements[position] = element;
      }
      if (valid) {
        current.mapVersion = mapVersion;
        current.propertyVersion = this.propertyChangeVersion;
        return current;
      }
    }
    const index: NonNullable<ExpressionService['dependencyRootIndex']> = {
      map: flatModelMap,
      mapVersion,
      propertyVersion: this.propertyChangeVersion,
      keys,
      elements: [],
      signatures: [],
      roots: [],
      byRoot: new Map(),
    };
    keys.forEach((key, position) => {
      const element = flatModelMap[key];
      const roots = this.dependencyRootsOf(element);
      index.elements.push(element);
      index.signatures.push(this.dependencySignatureOf(element));
      index.roots.push(roots);
      roots.forEach((root) => {
        const positions = index.byRoot.get(root);
        if (positions) {
          positions.push(position);
        } else {
          index.byRoot.set(root, [position]);
        }
      });
    });
    this.dependencyRootIndex = index;
    return index;
  }

  /** What the element's dependencies are derived from, the dependency cache key included. */
  private dependencySignatureOf(element: ElementBaseModel): unknown[] {
    const record = (element ?? {}) as Record<string, unknown>;
    return [record['dataPath'], record['name'], ...this.expressionKeys.map((key) => record[key])];
  }

  private matchesDependencySignature(element: ElementBaseModel, signature: unknown[]): boolean {
    const record = (element ?? {}) as Record<string, unknown>;
    const keys = this.expressionKeys;
    if (signature.length !== keys.length + 2) {
      return false;
    }
    if (record['dataPath'] !== signature[0] || record['name'] !== signature[1]) {
      return false;
    }
    for (let at = 0; at < keys.length; at++) {
      if (record[keys[at]] !== signature[at + 2]) {
        return false;
      }
    }
    return true;
  }

  /** The sorted, distinct first segments of every path the element's logic reads. */
  private dependencyRootsOf(element: ElementBaseModel): string[] {
    const roots = new Set<string>();
    this.expressionKeys.forEach((key) => {
      const expression = String((element as Record<string, unknown>)?.[key] ?? '').trim();
      if (!expression) {
        return;
      }
      this.extractDependenciesFromExpression(expression, element).forEach((dependencyPath) => {
        const normalizedDependencyPath = String(dependencyPath ?? '').trim();
        if (normalizedDependencyPath) {
          roots.add(this.firstPathSegment(normalizedDependencyPath));
        }
      });
    });
    return [...roots].sort();
  }

  private firstPathSegment(path: string): string {
    return path.split(/[.[]/)[0];
  }

  private doesElementDependOnPath(element: ElementBaseModel, changedPath: string): boolean {
    return this.expressionKeys.some((key) => {
      const expression = String((element as Record<string, unknown>)?.[key] ?? '').trim();
      if (!expression) {
        return false;
      }
      const dependencies = this.extractDependenciesFromExpression(expression, element);
      return dependencies.some((dependencyPath) =>
        this.isDependencyPathMatch(String(dependencyPath ?? '').trim(), changedPath),
      );
    });
  }

  private isDependencyPathMatch(dependencyPath: string, changedPath: string): boolean {
    const normalizedDependencyPath = String(dependencyPath ?? '').trim();
    const normalizedChangedPath = String(changedPath ?? '').trim();
    if (!normalizedDependencyPath || !normalizedChangedPath) {
      return false;
    }
    if (normalizedDependencyPath === normalizedChangedPath) {
      return true;
    }
    return (
      this.isChildDataPath(normalizedDependencyPath, normalizedChangedPath) ||
      this.isChildDataPath(normalizedChangedPath, normalizedDependencyPath)
    );
  }

  /**
   * A path descends into another when what follows the parent is a new segment - which an
   * index opens just as well as a dot. Comparing on `.` alone made `users[0].name` look
   * unrelated to `users`, so an expression reading one row of an array never re-ran when
   * the array itself arrived from its data source.
   */
  private isChildDataPath(childPath: string, parentPath: string): boolean {
    if (!childPath.startsWith(parentPath)) {
      return false;
    }
    const remainder = childPath.slice(parentPath.length);
    return remainder.startsWith('.') || remainder.startsWith('[');
  }

  private resolveMutationSourceElements(dataPath: string | undefined): ElementBaseModel[] {
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath) {
      return [];
    }
    const sourcePaths = this.buildMutationSourcePaths(normalizedPath);
    const visitedPaths = new Set<string>();
    const sourceElements: ElementBaseModel[] = [];
    sourcePaths.forEach((path) => {
      const sourceElement = this.structureService.flatModelMap[path] as
        | ElementBaseModel
        | undefined;
      if (!sourceElement?.dataPath) {
        return;
      }
      if (visitedPaths.has(sourceElement.dataPath)) {
        return;
      }
      visitedPaths.add(sourceElement.dataPath);
      if (!Array.isArray(sourceElement.dependsOn) || sourceElement.dependsOn.length === 0) {
        return;
      }
      sourceElements.push(sourceElement);
    });
    return sourceElements;
  }

  private buildMutationSourcePaths(dataPath: string): string[] {
    const paths: string[] = [];
    let currentPath = String(dataPath ?? '').trim();
    while (currentPath) {
      paths.push(currentPath);
      const nextPath = this.trimLastPathSegment(currentPath);
      if (!nextPath || nextPath === currentPath) {
        break;
      }
      currentPath = nextPath;
    }
    const runtimeAliasElementName = this.resolveRuntimeStateOwnerFromDataPath(dataPath);
    if (runtimeAliasElementName) {
      paths.push(runtimeAliasElementName);
    }
    return paths;
  }

  private trimLastPathSegment(path: string): string {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return '';
    }
    if (normalizedPath.endsWith(']')) {
      return normalizedPath.replace(/\[[^\]]+\]$/, '');
    }
    return normalizedPath.replace(/\.[^.[\]]+$/, '');
  }

  private resolveRuntimeStateOwnerFromDataPath(path: string): string {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return '';
    }
    const tabsMatch = normalizedPath.match(/^__tabs\.([A-Za-z_][A-Za-z0-9_-]*)\./);
    if (tabsMatch) {
      return String(tabsMatch[1] ?? '').trim();
    }
    const progressMatch = normalizedPath.match(/^__progressFlow\.([A-Za-z_][A-Za-z0-9_-]*)\./);
    if (progressMatch) {
      return String(progressMatch[1] ?? '').trim();
    }
    return '';
  }

  private shouldEvaluateForTrigger(
    element: ElementBaseModel,
    trigger: string | undefined,
    mode?: ElementExecutionMode,
  ): boolean {
    const normalizedTrigger = String(trigger ?? 'change')
      .trim()
      .toLowerCase();
    if (normalizedTrigger === 'programmatic' || normalizedTrigger === 'load') {
      return true;
    }
    const executionMode = this.normalizeExecutionMode(mode);
    if (executionMode === 'onInput') {
      return normalizedTrigger === 'input';
    }
    if (executionMode === 'onChange') {
      return normalizedTrigger === 'change';
    }
    if (normalizedTrigger === 'blur') {
      return true;
    }
    if (normalizedTrigger === 'change' && !this.isHighFrequencyInput(element)) {
      return true;
    }
    return false;
  }

  private normalizeExecutionMode(mode?: ElementExecutionMode): ElementExecutionMode {
    const normalized = String(mode ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'oninput') {
      return 'onInput';
    }
    if (normalized === 'onchange') {
      return 'onChange';
    }
    return 'onBlur';
  }

  private isHighFrequencyInput(element: ElementBaseModel): boolean {
    const type = String(element?.type ?? '')
      .trim()
      .toLowerCase();
    return type === 'text' || type === 'number' || type === 'textarea';
  }

  private applyIndexContextTokens(expression: string, element: ElementBaseModel): string {
    const contexts = this.resolveIndexedPathContexts(element);
    if (contexts.length === 0) {
      return expression;
    }
    let result = expression;
    const currentContext = contexts[contexts.length - 1];
    const parentContexts = contexts.slice(0, -1).reverse();
    result = result.replace(/\bparentIndex(?:\.parentIndex)*/g, (token) => {
      const level = token.split('.').length - 1;
      const context = parentContexts[level];
      return String(context?.index ?? 0);
    });
    result = result.replace(/\bpanel\.index\b/g, String(currentContext.index));
    result = result.replace(/\brow\.index\b/g, String(currentContext.index));
    contexts.forEach((context) => {
      const escapedName = this.escapeRegExp(context.name);
      const namedIndexRegex = new RegExp(`\\b${escapedName}\\.index\\b`, 'g');
      result = result.replace(namedIndexRegex, String(context.index));
    });
    return result;
  }

  private resolveIndexedPathContexts(element: ElementBaseModel): Array<{
    name: string;

    index: number;
  }> {
    const path = String(element?.dataPath ?? '').trim();
    if (!path) {
      return [];
    }
    const matches = Array.from(path.matchAll(/([^.[\]]+)\[(\d+)\]/g));
    if (matches.length === 0) {
      return [];
    }
    return matches.map((match) => ({
      name: String(match[1] ?? '').trim(),
      index: Number(match[2] ?? 0),
    }));
  }

  private canWriteToDataPath(dataPath: string): boolean {
    if (!dataPath || !dataPath.includes('[')) {
      return true;
    }
    const indexRegex = /\[(\d+)\]/g;
    let match: RegExpExecArray | null = null;
    while ((match = indexRegex.exec(dataPath)) !== null) {
      const arrayPath = dataPath.slice(0, match.index);
      const rowIndex = Number(match[1]);
      const arrayValue = this.dataService.getValue(arrayPath);
      if (!Array.isArray(arrayValue) || arrayValue.length <= rowIndex) {
        return false;
      }
    }
    return true;
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private hasSelfDependencyExpression(element: ElementBaseModel, expression: string): boolean {
    const selfTargets = new Set(
      [element?.dataPath, element?.name]
        .map((value) => String(value ?? '').trim())
        .filter((value) => value.length > 0),
    );
    if (selfTargets.size === 0) {
      return false;
    }
    return this.extractDependenciesFromExpression(expression, element).some((dependency) =>
      selfTargets.has(String(dependency ?? '').trim()),
    );
  }

  private extractDependencyCandidates(expression: string): string[] {
    const dependencies = new Set<string>();
    const normalizedExpression = String(expression ?? '').trim();
    if (!normalizedExpression) {
      return [];
    }

    const registerDependency = (candidate: string): void => {
      const normalizedCandidate = String(candidate ?? '').trim();
      if (!normalizedCandidate) {
        return;
      }
      const lookupPath = this.resolveExpressionLookupPath(normalizedCandidate);
      const directModel = this.structureService.flatModelMap[lookupPath] as
        | ElementBaseModel
        | undefined;
      if (directModel?.dataPath) {
        dependencies.add(String(directModel.dataPath).trim());
        return;
      }
      const directPathModel = this.structureService.flatModelMap[normalizedCandidate] as
        | ElementBaseModel
        | undefined;
      if (directPathModel?.dataPath) {
        dependencies.add(String(directPathModel.dataPath).trim());
        return;
      }
      const runtimeAliasElementName = this.resolveRuntimeStateAliasElementName(normalizedCandidate);
      if (runtimeAliasElementName) {
        const aliasElement = this.structureService.flatModelMap[runtimeAliasElementName] as
          | ElementBaseModel
          | undefined;
        // `{progressFlow1.selectedStep}` and `{tabs1.selectedTab}` read the element's state
        // under `__progressFlow` / `__tabs`, and that is the path that changes when a step or
        // tab is picked. Recording only the element's own path never matched it, so a
        // `disableIf` on the step kept its first result.
        const runtimeAliasPath = this.resolveRuntimeStateAliasPath(normalizedCandidate);
        if (aliasElement && runtimeAliasPath) {
          dependencies.add(runtimeAliasPath);
        }
        if (aliasElement?.dataPath) {
          dependencies.add(String(aliasElement.dataPath).trim());
          return;
        }
      }
      // Not every dependency is an element. A runtime variable - referenced either
      // as `{variable1}` or through its projected data path - is just as much a
      // source this expression has to react to, so record the plain path.
      if (this.isDependableDataPath(lookupPath)) {
        dependencies.add(lookupPath);
      }
    };

    const placeholderMatches = normalizedExpression.match(/\{([^}]+)\}/g) ?? [];
    placeholderMatches.forEach((match) => {
      const token = match.slice(1, -1).trim();
      registerDependency(token);
    });

    const getValMatches = normalizedExpression.matchAll(/getVal\(\s*["']([^"']+)["']\s*\)/g);
    for (const match of getValMatches) {
      registerDependency(String(match?.[1] ?? '').trim());
    }

    const expressionWithoutStrings = normalizedExpression
      .replace(/"(?:\\.|[^"\\])*"/g, ' ')
      .replace(/'(?:\\.|[^'\\])*'/g, ' ');
    const identifierMatches =
      expressionWithoutStrings.match(
        /\b[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*|\[\d+\])*\b/g,
      ) ?? [];
    const reservedTokens = new Set<string>([
      'true',
      'false',
      'null',
      'undefined',
      'and',
      'or',
      'not',
      'if',
      'else',
      'row',
      'panel',
      'parentPanel',
      'parentIndex',
      '__self',
      '__element',
      'data',
      ...this.getRegisteredFunctions().map((definition) => String(definition.name ?? '').trim()),
    ]);

    identifierMatches.forEach((candidate) => {
      const token = String(candidate ?? '').trim();
      if (!token || reservedTokens.has(token)) {
        return;
      }
      registerDependency(token);
    });

    return Array.from(dependencies);
  }

  private warnExpressionCycle(element: ElementBaseModel, message: string): void {
    const warningKey = `${String(element?.dataPath ?? element?.name ?? '').trim()}::${message}`;
    if (!warningKey.trim() || this.warnedExpressionCycles.has(warningKey)) {
      return;
    }
    this.warnedExpressionCycles.add(warningKey);
    console.warn(`[NgxViewBuilder][Expression] ${message}`, {
      elementName: String(element?.name ?? '').trim() || null,
      dataPath: String(element?.dataPath ?? '').trim() || null,
    });
  }

  private isExpressionWritePath(dataPath: string): boolean {
    if (!dataPath) {
      return false;
    }
    return (this.expressionWritePathCounts.get(dataPath) ?? 0) > 0;
  }

  private async runExpressionWrite(dataPath: string, action: () => Promise<void>): Promise<void> {
    this.incrementExpressionWritePath(dataPath);
    try {
      await action();
    } finally {
      this.decrementExpressionWritePath(dataPath);
    }
  }

  private incrementExpressionWritePath(dataPath: string): void {
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath) {
      return;
    }
    const currentCount = this.expressionWritePathCounts.get(normalizedPath) ?? 0;
    this.expressionWritePathCounts.set(normalizedPath, currentCount + 1);
  }

  private decrementExpressionWritePath(dataPath: string): void {
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath) {
      return;
    }
    const currentCount = this.expressionWritePathCounts.get(normalizedPath) ?? 0;
    if (currentCount <= 1) {
      this.expressionWritePathCounts.delete(normalizedPath);
      return;
    }
    this.expressionWritePathCounts.set(normalizedPath, currentCount - 1);
  }

  private resolveExpressionLookupPath(path: string): string {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return '';
    }
    const dataSnapshot = this.dataService.getData();
    if (this.hasPathInData(dataSnapshot, normalizedPath)) {
      return normalizedPath;
    }
    const runtimeAliasPath = this.resolveRuntimeStateAliasPath(normalizedPath);
    if (runtimeAliasPath && this.hasPathInData(dataSnapshot, runtimeAliasPath)) {
      return runtimeAliasPath;
    }
    if (normalizedPath.startsWith('__')) {
      return normalizedPath;
    }
    const runtimeVariablePath = `__variables.${normalizedPath}`;
    if (this.hasPathInData(dataSnapshot, runtimeVariablePath)) {
      return runtimeVariablePath;
    }
    // Variables resolve asynchronously (a data-source-backed one waits for its
    // request), so at the moment dependencies are collected `__variables` can still
    // be empty. Resolving a declared variable by name rather than by what happens to
    // be in the data tree is what makes the expression record the dependency and run
    // once the value lands - without it, an expression that reads nothing but a
    // variable is never scheduled at all.
    if (this.isDeclaredRuntimeVariableToken(normalizedPath)) {
      return runtimeVariablePath;
    }
    return normalizedPath;
  }

  /**
   * True when the token's root names a variable declared in the structure settings
   * and no element claims that name - an element always wins, since it owns both a
   * value and formatting the variable does not have.
   */
  private isDeclaredRuntimeVariableToken(token: string): boolean {
    const rootKey = String(token ?? '')
      .trim()
      .split(/[.[]/)[0];
    if (!rootKey) {
      return false;
    }
    if (this.structureService.flatModelMap?.[rootKey]) {
      return false;
    }
    return this.declaredRuntimeVariableNames().has(rootKey);
  }

  private declaredRuntimeVariableNames(): Set<string> {
    const settings =
      this.structureService.getPreviewStructure()?.settings ??
      this.structureService.getStructure()?.settings;
    const variables = (settings as { variables?: unknown } | undefined)?.variables;
    const names = new Set<string>();
    if (!Array.isArray(variables)) {
      return names;
    }
    variables.forEach((variable) => {
      const name = String((variable as { name?: unknown })?.name ?? '').trim();
      if (name) {
        names.add(name);
      }
    });
    return names;
  }

  private hasPathInData(data: Record<string, unknown>, path: string): boolean {
    if (!path) {
      return false;
    }
    if (has(data, path)) {
      return true;
    }
    return Object.prototype.hasOwnProperty.call(data, path);
  }

  private resolveRuntimeStateAliasPath(path: string): string {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return '';
    }
    const tabsMatch = normalizedPath.match(
      /^([A-Za-z_][A-Za-z0-9_-]*)\.(selectedTab|activeTab|selectedTabItem|selectedTabIndex)$/,
    );
    if (tabsMatch) {
      return `__tabs.${tabsMatch[1]}.${tabsMatch[2]}`;
    }
    const progressMatch = normalizedPath.match(
      /^([A-Za-z_][A-Za-z0-9_-]*)\.(selectedStep|activeStep|selectedStepItem|selectedStepIndex)$/,
    );
    if (progressMatch) {
      return `__progressFlow.${progressMatch[1]}.${progressMatch[2]}`;
    }
    return '';
  }

  private resolveRuntimeStateAliasElementName(path: string): string {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return '';
    }
    const match = normalizedPath.match(/^([A-Za-z_][A-Za-z0-9_-]*)\./);
    return match ? String(match[1] ?? '').trim() : '';
  }

  private registerDefaultFunctions(): void {
    this.registerFunction({
      name: 'dbg',
      args: ['value', 'label(optional)'],
      description: 'Outputs value to console and returns it, allowing you to debug expressions.',
      example: 'dbg({el2.selectedStep}, "selectedStep")',
      handler: (value: unknown, label?: unknown) => this.debugExpressionValue(value, label),
    });
    this.registerFunction({
      name: 'clog',
      args: ['value', 'label(optional)'],
      description: 'Alias for dbg function for quick console logging.',
      example: 'clog({price}, "price")',
      handler: (value: unknown, label?: unknown) => this.debugExpressionValue(value, label),
    });
    this.registerFunction({
      name: 'isEmpty',
      args: ['value'],
      description: 'True if value is empty',
      example: 'isEmpty({el1})',
      handler: (value: unknown) => {
        if (value === null || value === undefined) return true;
        if (typeof value === 'string') return value.trim().length === 0;
        if (Array.isArray(value)) return value.length === 0;
        return false;
      },
    });
    this.registerFunction({
      name: 'getVal',
      args: ['path'],
      description: 'Returns value from data by path',
      example: 'getVal("el1")',
      handler: (path: unknown) => {
        const normalizedPath = String(path ?? '').trim();
        if (!normalizedPath) {
          return undefined;
        }
        const lookupPath = this.resolveExpressionLookupPath(normalizedPath);
        if (!lookupPath) {
          return undefined;
        }
        const value = this.dataService.getValue(lookupPath);
        const model = this.structureService.flatModelMap[lookupPath] as
          | ElementBaseModel
          | undefined;
        if (value !== undefined) {
          return this.resolveExpressionValue(value, model);
        }
        // A field the user has not touched yet has no entry in the data tree, so
        // referencing it from an expression would read `undefined` and poison the
        // whole result (`{el1} + 5` -> NaN). The element still knows its own value.
        const elementValue = this.resolveElementOwnValue(normalizedPath, lookupPath);
        return this.resolveExpressionValue(elementValue.value, elementValue.model ?? model);
      },
    });
    this.registerFunction({
      name: 'translate',
      args: ['value', 'fallback(optional)'],
      description:
        'Translates a value with the structure dictionary of the active language. ' +
        'Looks up the key as given and under a "values." prefix, then falls back to the value itself.',
      example: 'translate({row.status})',
      handler: (value: unknown, fallback?: unknown) => this.translateContentValue(value, fallback),
    });
    this.registerFunction({
      name: 't',
      args: ['value', 'fallback(optional)'],
      description: 'Alias for translate function',
      example: 't({row.status}, "Unknown")',
      handler: (value: unknown, fallback?: unknown) => this.translateContentValue(value, fallback),
    });
    this.registerFunction({
      name: 'currentLanguage',
      args: [],
      description: 'Returns the language code the view is currently rendered in',
      example: 'currentLanguage() == "en"',
      handler: () => this.resolveActiveLanguage(),
    });
    this.registerFunction({
      name: 'getElementProperty',
      args: ['elementNameOrPath', 'propertyKey'],
      description: "Returns an element's property value by key (supports nested keys)",
      example: 'getElementProperty("el1", "label")',
      handler: (elementNameOrPath: unknown, propertyKey: unknown) =>
        this.getElementPropertyValue(elementNameOrPath, propertyKey),
    });
    this.registerFunction({
      name: 'getProp',
      args: ['elementNameOrPath', 'propertyKey'],
      description: 'Alias for getElementProperty function',
      example: 'getProp({el1}, "placeholder")',
      handler: (elementNameOrPath: unknown, propertyKey: unknown) =>
        this.getElementPropertyValue(elementNameOrPath, propertyKey),
    });
    this.registerFunction({
      name: 'setElementProperty',
      args: ['elementNameOrPath', 'propertyKey', 'value'],
      description: 'Sets element property value and returns true/false',
      example: 'setElementProperty({step2}, "disabled", isEmpty({el1}))',
      handler: (elementNameOrPath: unknown, propertyKey: unknown, value: unknown) =>
        this.setElementPropertyValue(elementNameOrPath, propertyKey, value),
    });
    this.registerFunction({
      name: 'setProp',
      args: ['elementNameOrPath', 'propertyKey', 'value'],
      description: 'Alias for setElementProperty function',
      example: 'setProp({el1}, "label", "New label")',
      handler: (elementNameOrPath: unknown, propertyKey: unknown, value: unknown) =>
        this.setElementPropertyValue(elementNameOrPath, propertyKey, value),
    });
    this.registerFunction({
      name: 'setValue',
      args: ['target', 'value'],
      description:
        'Writes a value into a variable or a data path and returns it. Writing the value that ' +
        'is already there changes nothing, so it is safe in a recalculated expression.',
      example: 'setValue({variable1}, sumArray({el1}, el5[].column3))',
      handler: (target: unknown, value: unknown) => this.writeExpressionValue(target, value),
    });
    this.registerFunction({
      name: 'setVar',
      args: ['name', 'value'],
      description: 'Like setValue, but the target is always read as a variable name',
      example: 'setVar({variable1}, {el2} + {el3})',
      handler: (name: unknown, value: unknown) => this.writeExpressionValue(name, value, true),
    });
    this.registerFunction({
      name: 'sumValue',
      args: ['target', 'value'],
      description:
        'Adds a number onto what the target already holds and returns the new total. Arrays are ' +
        'summed first, so a whole column can be added at once. Each call adds again, so use it ' +
        'from an action rather than from a condition that is recalculated.',
      example: 'sumValue({variable1}, {row.column3})',
      handler: (target: unknown, value: unknown) => this.accumulateExpressionValue(target, value),
    });
    this.registerFunction({
      name: 'sumVar',
      args: ['name', 'value'],
      description: 'Like sumValue, but the target is always read as a variable name',
      example: 'sumVar({variable1}, {row.column3} + 40)',
      handler: (name: unknown, value: unknown) =>
        this.accumulateExpressionValue(name, value, true),
    });
    this.registerFunction({
      name: 'addValue',
      args: ['target', 'value'],
      description: 'Alias for sumValue function',
      example: 'addValue({total}, {row.column3})',
      handler: (target: unknown, value: unknown) => this.accumulateExpressionValue(target, value),
    });
    this.registerFunction({
      name: 'pushValue',
      args: ['target', 'value'],
      description:
        'Appends to the array held by the target and returns it. An array argument is appended ' +
        'item by item, which is what collects every row of a table into one variable.',
      example: 'pushValue({variable1}, flattenArray(collectValuesFrom({el1}, el5[])))',
      handler: (target: unknown, value: unknown) => this.appendExpressionValue(target, value),
    });
    this.registerFunction({
      name: 'pushVar',
      args: ['name', 'value'],
      description: 'Like pushValue, but the target is always read as a variable name',
      example: 'pushVar({variable1}, {row})',
      handler: (name: unknown, value: unknown) => this.appendExpressionValue(name, value, true),
    });
    this.registerFunction({
      name: 'flattenArray',
      args: ['source'],
      description:
        'Flattens nested arrays into one flat array. Rows gathered out of a dynamic panel come ' +
        'back grouped per panel, and this puts them all on one level.',
      example: 'flattenArray(collectValuesFrom({el1}, el5[]))',
      handler: (source: unknown) => this.flattenUnknownValues(source),
    });
    this.registerFunction({
      name: 'runDataSource',
      args: ['sourceName', 'contextElement(optional)'],
      description:
        'Reloads the specified data source and returns its result. In synchronous places ' +
        '(conditions, rules, templates) it returns the last loaded payload and refreshes in the ' +
        'background - the fresh payload arrives through __dataSource.<name>.',
      example: 'runDataSource("loadUsers")',
      handler: (sourceName: unknown, contextElement: unknown) =>
        this.runDataSourceValue(sourceName, contextElement),
    });
    this.registerFunction({
      name: 'reloadDataSource',
      args: ['sourceName', 'contextElement(optional)'],
      description: 'Alias for runDataSource function',
      example: 'reloadDataSource("loadUsers", __self)',
      handler: (sourceName: unknown, contextElement: unknown) =>
        this.runDataSourceValue(sourceName, contextElement),
    });
    this.registerFunction({
      name: 'dataSourceValue',
      args: ['sourceName', 'contextElement(optional)'],
      description:
        'Returns the last loaded payload of a data source without waiting for the request. ' +
        'This is what runDataSource resolves to in synchronous expressions.',
      example: 'len(dataSourceValue("loadUsers")) > 0',
      handler: (sourceName: unknown, contextElement: unknown) =>
        this.readDataSourceValue(sourceName, contextElement),
    });
    this.registerFunction({
      name: 'notEmpty',
      args: ['value'],
      description: 'True if value is not empty',
      example: 'notEmpty({el1})',
      handler: (value: unknown) => {
        if (value === null || value === undefined) return false;
        if (typeof value === 'string') return value.trim().length > 0;
        if (Array.isArray(value)) return value.length > 0;
        return true;
      },
    });
    this.registerFunction({
      name: 'includesAny',
      args: ['collection', 'value'],
      description: 'True if array or text contains value',
      example: 'includesAny({el1}, "A")',
      handler: (collection: unknown, value: unknown) => {
        if (Array.isArray(collection)) {
          return collection.some((item) => String(item ?? '') === String(value ?? ''));
        }
        if (typeof collection === 'string') {
          return collection.includes(String(value ?? ''));
        }
        return false;
      },
    });
    this.registerFunction({
      name: 'contains',
      args: ['collection', 'value'],
      description: 'True if collection (array/text) contains value',
      example: 'contains({el1}, "A")',
      handler: (collection: unknown, value: unknown) => {
        if (Array.isArray(collection)) {
          return collection.some((item) => String(item ?? '') === String(value ?? ''));
        }
        if (typeof collection === 'string') {
          return collection.includes(String(value ?? ''));
        }
        return false;
      },
    });
    this.registerFunction({
      name: 'containsAny',
      args: ['collection', 'values'],
      description: 'True if collection contains at least one value from the list',
      example: 'containsAny({el1}, ["A","B"])',
      handler: (collection: unknown, values: unknown) => {
        const candidates = this.normalizeToArray(values);
        if (candidates.length === 0) {
          return false;
        }
        if (Array.isArray(collection)) {
          return candidates.some((candidate) =>
            collection.some((item) => String(item ?? '') === String(candidate ?? '')),
          );
        }
        if (typeof collection === 'string') {
          return candidates.some((candidate) => collection.includes(String(candidate ?? '')));
        }
        return false;
      },
    });
    this.registerFunction({
      name: 'containsAll',
      args: ['collection', 'values'],
      description: 'True if collection contains all values from the list',
      example: 'containsAll({el1}, ["A","B"])',
      handler: (collection: unknown, values: unknown) => {
        const candidates = this.normalizeToArray(values);
        if (candidates.length === 0) {
          return false;
        }
        if (Array.isArray(collection)) {
          return candidates.every((candidate) =>
            collection.some((item) => String(item ?? '') === String(candidate ?? '')),
          );
        }
        if (typeof collection === 'string') {
          return candidates.every((candidate) => collection.includes(String(candidate ?? '')));
        }
        return false;
      },
    });
    this.registerFunction({
      name: 'inArray',
      args: ['value', 'collection'],
      description: 'True if value is in the collection',
      example: 'inArray({el2}, {el1})',
      handler: (value: unknown, collection: unknown) => {
        if (!Array.isArray(collection)) {
          return false;
        }
        return collection.some((item) => String(item ?? '') === String(value ?? ''));
      },
    });
    this.registerFunction({
      name: 'startsWithAny',
      args: ['text', 'prefix'],
      description: 'True if text starts with prefix',
      example: 'startsWithAny({el1}, "LT")',
      handler: (text: unknown, prefix: unknown) =>
        String(text ?? '').startsWith(String(prefix ?? '')),
    });
    this.registerFunction({
      name: 'endsWithAny',
      args: ['text', 'suffix'],
      description: 'True if text ends with suffix',
      example: 'endsWithAny({el1}, "99")',
      handler: (text: unknown, suffix: unknown) =>
        String(text ?? '').endsWith(String(suffix ?? '')),
    });
    this.registerFunction({
      name: 'toNumber',
      args: ['value'],
      description: 'Converts to number (NaN -> 0)',
      example: 'toNumber({el1}) > 10',
      handler: (value: unknown) => {
        const parsed = Number(value);
        return Number.isNaN(parsed) ? 0 : parsed;
      },
    });
    this.registerFunction({
      name: 'len',
      args: ['value'],
      description: 'Returns length of text or array',
      example: 'len({el1}) >= 3',
      handler: (value: unknown) => {
        if (Array.isArray(value) || typeof value === 'string') {
          return value.length;
        }
        return 0;
      },
    });
    this.registerFunction({
      name: 'inRange',
      args: ['value', 'min', 'max'],
      description: 'True if value is between min and max',
      example: 'inRange({el1}, 1, 10)',
      handler: (value: unknown, min: unknown, max: unknown) => {
        const num = Number(value);
        const minNum = Number(min);
        const maxNum = Number(max);
        if (Number.isNaN(num) || Number.isNaN(minNum) || Number.isNaN(maxNum)) {
          return false;
        }
        return num >= minNum && num <= maxNum;
      },
    });
    this.registerFunction({
      name: 'collectValuesFrom',
      args: ['source', 'selector', 'unique(optional)'],
      description: 'Collects values from an array by selector, optionally keeping only unique ones',
      example: 'collectValuesFrom({orders}, id, true)',
      handler: (source: unknown, selector: unknown, unique: unknown) => {
        const mappedValues = this.projectCollectionValues(source, selector).filter(
          (value) => value !== undefined,
        );
        if (!unique) {
          return mappedValues;
        }
        const seen = new Set<string>();
        const uniqueValues: unknown[] = [];
        mappedValues.forEach((value) => {
          const key = JSON.stringify(value ?? null);
          if (seen.has(key)) {
            return;
          }
          seen.add(key);
          uniqueValues.push(value);
        });
        return uniqueValues;
      },
    });
    this.registerFunction({
      name: 'countArray',
      args: ['source', 'condition(optional)'],
      description:
        'Counts array items matching the condition. Without a condition it returns the length.',
      example: 'countArray({tasks}, status == "OPEN")',
      handler: (source: unknown, condition?: unknown) =>
        this.filterCollectionByPredicate(source, condition).length,
    });
    this.registerFunction({
      name: 'countInArray',
      args: ['source', 'condition(optional)'],
      description: 'Alias for countArray function',
      example: 'countInArray({tasks}, status == "OPEN")',
      handler: (source: unknown, condition?: unknown) =>
        this.filterCollectionByPredicate(source, condition).length,
    });
    this.registerFunction({
      name: 'filterArray',
      args: ['source', 'condition'],
      description: 'Returns the array items matching the condition',
      example: 'filterArray({users}, role == "ADMIN")',
      handler: (source: unknown, condition: unknown) =>
        this.filterCollectionByPredicate(source, condition),
    });
    this.registerFunction({
      name: 'findInArray',
      args: ['source', 'condition'],
      description: 'Returns the first array item matching the condition',
      example: 'findInArray({products}, id == {el5})',
      handler: (source: unknown, condition: unknown) =>
        this.filterCollectionByPredicate(source, condition)[0] ?? null,
    });
    this.registerFunction({
      name: 'existsInArray',
      args: ['source', 'condition'],
      description: 'True if at least one array item matches the condition',
      example: 'existsInArray({items}, status == "ACTIVE")',
      handler: (source: unknown, condition: unknown) =>
        this.filterCollectionByPredicate(source, condition).length > 0,
    });
    this.registerFunction({
      name: 'sumArray',
      args: ['source', 'selector(optional)'],
      description:
        'Sums a field over every array item. Without a selector it sums the values themselves.',
      example: 'sumArray({orderItems}, price)',
      handler: (source: unknown, selector: unknown) =>
        this.projectCollectionNumbers(source, selector).reduce((total, value) => total + value, 0),
    });
    this.registerFunction({
      name: 'sumInArray',
      args: ['source', 'selector(optional)'],
      description: 'Alias for sumArray function',
      example: 'sumInArray({el1}, el5[].el7[].el8)',
      handler: (source: unknown, selector: unknown) =>
        this.projectCollectionNumbers(source, selector).reduce((total, value) => total + value, 0),
    });
    this.registerFunction({
      name: 'avgArray',
      args: ['source', 'selector(optional)'],
      description: 'Averages a field over every array item',
      example: 'avgArray({orderItems}, price)',
      handler: (source: unknown, selector: unknown) => {
        const values = this.projectCollectionNumbers(source, selector);
        return values.length === 0
          ? 0
          : values.reduce((total, value) => total + value, 0) / values.length;
      },
    });
    this.registerFunction({
      name: 'avgInArray',
      args: ['source', 'selector(optional)'],
      description: 'Alias for avgArray function',
      example: 'avgInArray({el1}, el5[].el6)',
      handler: (source: unknown, selector: unknown) => {
        const values = this.projectCollectionNumbers(source, selector);
        return values.length === 0
          ? 0
          : values.reduce((total, value) => total + value, 0) / values.length;
      },
    });
    this.registerFunction({
      name: 'minArray',
      args: ['source', 'selector(optional)'],
      description: 'Finds the smallest number over every array item',
      example: 'minArray({orderItems}, price)',
      handler: (source: unknown, selector: unknown) => {
        const values = this.projectCollectionNumbers(source, selector);
        return values.length === 0 ? 0 : Math.min(...values);
      },
    });
    this.registerFunction({
      name: 'minInArray',
      args: ['source', 'selector(optional)'],
      description: 'Alias for minArray function',
      example: 'minInArray({el1}, el5[].el6)',
      handler: (source: unknown, selector: unknown) => {
        const values = this.projectCollectionNumbers(source, selector);
        return values.length === 0 ? 0 : Math.min(...values);
      },
    });
    this.registerFunction({
      name: 'maxArray',
      args: ['source', 'selector(optional)'],
      description: 'Finds the largest number over every array item',
      example: 'maxArray({orderItems}, price)',
      handler: (source: unknown, selector: unknown) => {
        const values = this.projectCollectionNumbers(source, selector);
        return values.length === 0 ? 0 : Math.max(...values);
      },
    });
    this.registerFunction({
      name: 'maxInArray',
      args: ['source', 'selector(optional)'],
      description: 'Alias for maxArray function',
      example: 'maxInArray({el1}, el5[].el6)',
      handler: (source: unknown, selector: unknown) => {
        const values = this.projectCollectionNumbers(source, selector);
        return values.length === 0 ? 0 : Math.max(...values);
      },
    });
    this.registerFunction({
      name: 'mapArray',
      args: ['source', 'selector'],
      description: 'Projects every array item through a field or expression',
      example: 'mapArray({users}, name)',
      handler: (source: unknown, selector: unknown) =>
        this.projectCollectionValues(source, selector),
    });
    this.registerFunction({
      name: 'obj',
      args: ['key', 'value', '...more key/value pairs'],
      description:
        'Builds an object from key/value pairs. Braces cannot do it: in an expression {name} reads a field',
      example: "[obj('label', 'Yes', 'value', {yesCount}), obj('label', 'No', 'value', {noCount})]",
      handler: (...pairs: unknown[]) => {
        const result: Record<string, unknown> = {};
        for (let i = 0; i + 1 < pairs.length; i += 2) {
          result[String(pairs[i])] = pairs[i + 1];
        }
        return result;
      },
    });
    this.registerFunction({
      name: 'getFirst',
      args: ['source', 'condition(optional)'],
      description: 'Returns the first array item, optionally the first one matching a condition',
      example: 'getFirst({tasks}, status == "OPEN")',
      handler: (source: unknown, condition?: unknown) =>
        this.filterCollectionByPredicate(source, condition)[0] ?? null,
    });
    this.registerFunction({
      name: 'getLast',
      args: ['source', 'condition(optional)'],
      description: 'Returns the last array item, optionally the last one matching a condition',
      example: 'getLast({tasks}, status == "OPEN")',
      handler: (source: unknown, condition?: unknown) => {
        const matches = this.filterCollectionByPredicate(source, condition);
        return matches.length > 0 ? matches[matches.length - 1] : null;
      },
    });
    this.registerFunction({
      name: 'getLabel',
      args: ['element', 'value(optional)'],
      description:
        'Returns the displayed label of a choice-based element instead of its stored value',
      example: 'getLabel({select1})',
      handler: (element: unknown, value?: unknown) =>
        this.resolveElementOptionLabel(element, value),
    });
    this.registerFunction({
      name: 'getValue',
      args: ['element'],
      description: 'Returns the stored value of an element',
      example: 'getValue({select1})',
      handler: (element: unknown) => {
        const target = this.resolveElementReference(element);
        return target ? this.resolveElementCurrentValue(target) : undefined;
      },
    });
    this.registerFunction({
      name: 'firstInArray',
      args: ['source', 'selector(optional)'],
      description: 'Returns the first value of an array, projected through the selector',
      example: 'firstInArray({el1}, el5[].el6)',
      handler: (source: unknown, selector: unknown) => {
        const values = this.projectCollectionValues(source, selector);
        return values.length > 0 ? values[0] : undefined;
      },
    });
    this.registerFunction({
      name: 'lastInArray',
      args: ['source', 'selector(optional)'],
      description: 'Returns the last value of an array, projected through the selector',
      example: 'lastInArray({el1}, el5[].el6)',
      handler: (source: unknown, selector: unknown) => {
        const values = this.projectCollectionValues(source, selector);
        return values.length > 0 ? values[values.length - 1] : undefined;
      },
    });
    this.registerFunction({
      name: 'joinArray',
      args: ['source', 'selector(optional)', 'separator(optional)'],
      description: 'Joins the projected array values into text',
      example: 'joinArray({users}, name, ", ")',
      handler: (source: unknown, selector: unknown, separator: unknown) =>
        this.projectCollectionValues(source, selector)
          .map((value) => String(value ?? ''))
          .join(String(separator ?? ',')),
    });
    this.registerFunction({
      name: 'joinInArray',
      args: ['source', 'selector(optional)', 'separator(optional)'],
      description: 'Alias for joinArray function',
      example: 'joinInArray({el1}, el5[].el6, ", ")',
      handler: (source: unknown, selector: unknown, separator: unknown) =>
        this.projectCollectionValues(source, selector)
          .map((value) => String(value ?? ''))
          .join(String(separator ?? ',')),
    });
    this.registerFunction({
      name: 'today',
      args: [],
      description: "Returns today's date in YYYY-MM-DD format",
      example: 'today()',
      handler: () => this.toLocalDateString(new Date()),
    });
    this.registerFunction({
      name: 'now',
      args: [],
      description: 'Returns current date-time in ISO format',
      example: 'now()',
      handler: () => new Date().toISOString(),
    });
    this.registerFunction({
      name: 'date',
      args: ['value', 'mode'],
      description: 'Normalizes a date (default YYYY-MM-DD, mode: iso|datetime|timestamp)',
      example: 'date({createdAt}, "iso")',
      handler: (value: unknown, mode: unknown) => {
        const date = this.resolveDateInput(value, true);
        if (!date) {
          return '';
        }
        const normalizedMode = String(mode ?? '')
          .trim()
          .toLowerCase();
        if (normalizedMode === 'iso' || normalizedMode === 'datetime') {
          return date.toISOString();
        }
        if (normalizedMode === 'timestamp') {
          return date.getTime();
        }
        return this.toLocalDateString(date);
      },
    });
    this.registerFunction({
      name: 'day',
      args: ['value'],
      description: 'Returns day of month (1-31)',
      example: 'day(today())',
      handler: (value: unknown) => {
        const date = this.resolveDateInput(value, true);
        return date ? date.getDate() : 0;
      },
    });
    this.registerFunction({
      name: 'month',
      args: ['value'],
      description: 'Returns month number (1-12)',
      example: 'month(today())',
      handler: (value: unknown) => {
        const date = this.resolveDateInput(value, true);
        return date ? date.getMonth() + 1 : 0;
      },
    });
    this.registerFunction({
      name: 'year',
      args: ['value'],
      description: 'Returns year',
      example: 'year(today())',
      handler: (value: unknown) => {
        const date = this.resolveDateInput(value, true);
        return date ? date.getFullYear() : 0;
      },
    });
    this.registerFunction({
      name: 'weekDay',
      args: ['value', 'locale', 'style'],
      description: 'Returns day of week name (long/short/narrow)',
      example: 'weekDay(today(), "lt-LT", "long")',
      handler: (value: unknown, locale: unknown, style: unknown) => {
        const date = this.resolveDateInput(value, true);
        if (!date) {
          return '';
        }
        const normalizedLocale = String(locale ?? '').trim() || 'lt-LT';
        const rawStyle = String(style ?? '')
          .trim()
          .toLowerCase();
        const weekday: 'long' | 'short' | 'narrow' =
          rawStyle === 'short' || rawStyle === 'narrow' ? rawStyle : 'long';
        try {
          return new Intl.DateTimeFormat(normalizedLocale, { weekday }).format(date);
        } catch {
          return new Intl.DateTimeFormat('lt-LT', { weekday }).format(date);
        }
      },
    });
    this.registerFunction({
      name: 'weekDayIndex',
      args: ['value'],
      description: 'Returns day of week index (Monday=1, Sunday=7)',
      example: 'weekDayIndex(today())',
      handler: (value: unknown) => {
        const date = this.resolveDateInput(value, true);
        if (!date) {
          return 0;
        }
        const jsDay = date.getDay();
        return jsDay === 0 ? 7 : jsDay;
      },
    });
    this.registerFunction({
      name: 'isWeekend',
      args: ['value'],
      description: 'True if date is a weekend',
      example: 'isWeekend(today())',
      handler: (value: unknown) => {
        const date = this.resolveDateInput(value, true);
        if (!date) {
          return false;
        }
        const dayOfWeek = date.getDay();
        return dayOfWeek === 0 || dayOfWeek === 6;
      },
    });
    this.registerFunction({
      name: 'addDays',
      args: ['value', 'days'],
      description: 'Adds days to a date and returns YYYY-MM-DD',
      example: 'addDays(today(), 7)',
      handler: (value: unknown, days: unknown) => {
        const date = this.resolveDateInput(value, true);
        if (!date) {
          return '';
        }
        const amount = this.coerceInteger(days);
        date.setDate(date.getDate() + amount);
        return this.toLocalDateString(date);
      },
    });
    this.registerFunction({
      name: 'dateDiffDays',
      args: ['from', 'to'],
      description: 'Returns day difference between two dates',
      example: 'dateDiffDays({startDate}, {endDate})',
      handler: (from: unknown, to: unknown) => {
        const fromDate = this.resolveDateInput(from, false);
        const toDate = this.resolveDateInput(to, false);
        if (!fromDate || !toDate) {
          return 0;
        }
        const fromUtc = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
        const toUtc = Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate());
        return Math.trunc((toUtc - fromUtc) / 86400000);
      },
    });
    this.registerFunction({
      name: 'startOfWeek',
      args: ['value', 'weekStartsOn'],
      description: 'Returns start of week YYYY-MM-DD (default Monday)',
      example: 'startOfWeek(today(), 1)',
      handler: (value: unknown, weekStartsOn: unknown) => {
        const date = this.resolveDateInput(value, true);
        if (!date) {
          return '';
        }
        const startDate = this.startOfWeekDate(date, weekStartsOn);
        return this.toLocalDateString(startDate);
      },
    });
    this.registerFunction({
      name: 'endOfWeek',
      args: ['value', 'weekStartsOn'],
      description: 'Returns end of week YYYY-MM-DD (default Monday)',
      example: 'endOfWeek(today(), 1)',
      handler: (value: unknown, weekStartsOn: unknown) => {
        const date = this.resolveDateInput(value, true);
        if (!date) {
          return '';
        }
        const endDate = this.endOfWeekDate(date, weekStartsOn);
        return this.toLocalDateString(endDate);
      },
    });
    this.registerGeneralFunctions();
  }

  /**
   * Plain helpers forms often need: text slicing, age, rounding and variadic
   * min / max / sum. Empty input gives null rather than throwing,
   * so a half filled form does not break the expressions that read it.
   */
  private registerGeneralFunctions(): void {
    const numbersOf = (values: unknown[]): number[] =>
      values
        .flatMap((value) => this.flattenUnknownValues(value))
        .map((value) => this.toFiniteNumber(value))
        .filter((value): value is number => value !== null);

    this.registerFunction({
      name: 'substring',
      args: ['value', 'start', 'end(optional)'],
      description: 'Part of a text from start (0 based) up to, not including, end',
      example: "substring({personCode}, 0, 1)",
      handler: (value: unknown, start: unknown, end: unknown) => {
        const text = value === null || value === undefined ? '' : String(value);
        const from = this.coerceInteger(start);
        return end === undefined || end === null ? text.substring(from) : text.substring(from, this.coerceInteger(end));
      },
    });
    this.registerFunction({
      name: 'age',
      args: ['birthDate'],
      description: 'Full years from a date until today',
      example: 'age({birthDate}) >= 18',
      handler: (value: unknown) => {
        const born = this.resolveDateInput(value, false);
        if (!born) {
          return null;
        }
        const now = new Date();
        let years = now.getFullYear() - born.getFullYear();
        if (now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())) {
          years -= 1;
        }
        return years;
      },
    });
    this.registerFunction({
      name: 'roundNumber',
      args: ['value', 'digits(optional)'],
      description: 'Rounds a number to the given number of decimals (default 0)',
      example: 'roundNumber({price} * 1.21, 2)',
      handler: (value: unknown, digits: unknown) => {
        const numeric = this.toFiniteNumber(value);
        if (numeric === null) {
          return null;
        }
        const factor = 10 ** Math.max(0, Math.min(10, this.coerceInteger(digits)));
        return Math.round((numeric + Number.EPSILON) * factor) / factor;
      },
    });
    this.registerFunction({
      name: 'min',
      args: ['...values'],
      description: 'Smallest of the numbers given (arrays are flattened)',
      example: 'min({a}, {b}, 100)',
      handler: (...values: unknown[]) => {
        const numbers = numbersOf(values);
        return numbers.length === 0 ? null : Math.min(...numbers);
      },
    });
    this.registerFunction({
      name: 'max',
      args: ['...values'],
      description: 'Largest of the numbers given (arrays are flattened)',
      example: 'max({a}, {b}, 0)',
      handler: (...values: unknown[]) => {
        const numbers = numbersOf(values);
        return numbers.length === 0 ? null : Math.max(...numbers);
      },
    });
    this.registerFunction({
      name: 'sum',
      args: ['...values'],
      description: 'Sum of the numbers given, empty ones count as 0 (arrays are flattened)',
      example: 'sum({grant}, {loan})',
      handler: (...values: unknown[]) => numbersOf(values).reduce((total, value) => total + value, 0),
    });
  }

  /**
   * Reads any configured property off an element - `label`, `placeholder`,
   * `required`, `visibleIf`, a nested `dataSource.name`. The counterpart of
   * `setElementProperty`, and the same unsafe-path guard applies so an expression
   * cannot reach into the prototype chain.
   *
   * `value` is answered from the data tree, because that is where the current
   * value lives once the user has edited the element.
   */
  private getElementPropertyValue(elementNameOrPath: unknown, propertyKey: unknown): unknown {
    const normalizedPropertyKey = String(propertyKey ?? '').trim();
    if (!normalizedPropertyKey || this.isUnsafePropertyPath(normalizedPropertyKey)) {
      return undefined;
    }
    const targetElement = this.resolveElementReference(elementNameOrPath);
    if (!targetElement) {
      return undefined;
    }
    if (normalizedPropertyKey === 'value') {
      return this.resolveElementCurrentValue(targetElement);
    }
    return get(targetElement as Record<string, unknown>, normalizedPropertyKey);
  }

  // ---------------------------------------------------------------------------
  // Writing values back
  //
  // Expressions could always read the data tree; these let them write to it, so
  // a total or a collected list can be parked in a variable without leaving the
  // expression language. Writes are skipped when the value is already there,
  // which is what keeps a recalculated expression from looping through the data
  // change it caused itself.
  // ---------------------------------------------------------------------------

  /**
   * Turns whatever names the target - a variable, an element name, a data path,
   * with or without braces - into the path the value has to be written to.
   */
  private resolveWriteTargetPath(target: unknown, preferVariable = false): string {
    let normalizedTarget = String(target ?? '').trim();
    if (!normalizedTarget) {
      return '';
    }
    const braceMatch = normalizedTarget.match(/^\{([^}]+)\}$/);
    if (braceMatch) {
      normalizedTarget = String(braceMatch[1] ?? '').trim();
    }
    if (!normalizedTarget) {
      return '';
    }
    if (normalizedTarget.startsWith('__variables.')) {
      return normalizedTarget;
    }
    if (preferVariable || this.isDeclaredRuntimeVariableToken(normalizedTarget)) {
      return `__variables.${normalizedTarget}`;
    }
    const targetModel = this.structureService.flatModelMap[normalizedTarget] as
      | ElementBaseModel
      | undefined;
    const modelDataPath = String(targetModel?.dataPath ?? '').trim();
    return modelDataPath || normalizedTarget;
  }

  private readExpressionWriteTarget(target: unknown, preferVariable = false): unknown {
    const targetPath = this.resolveWriteTargetPath(target, preferVariable);
    return targetPath ? this.dataService.getValue(targetPath) : undefined;
  }

  private writeExpressionValue(target: unknown, value: unknown, preferVariable = false): unknown {
    const targetPath = this.resolveWriteTargetPath(target, preferVariable);
    if (!targetPath) {
      return value;
    }
    const nextValue = cloneValue(value);
    if (targetPath.startsWith('__variables.')) {
      return this.writeRuntimeVariableValue(
        targetPath.slice('__variables.'.length),
        nextValue,
      );
    }
    if (isEqual(this.dataService.getValue(targetPath), nextValue)) {
      return nextValue;
    }
    void this.dataService.setValue(targetPath, nextValue);
    return nextValue;
  }

  /**
   * Variables live under one `__variables` object, so a single one is written by
   * replacing that object with a copy carrying the new entry.
   */
  private writeRuntimeVariableValue(name: string, value: unknown): unknown {
    const variableName = String(name ?? '').trim();
    if (!variableName) {
      return value;
    }
    if (isEqual(this.dataService.getValue(`__variables.${variableName}`), value)) {
      return value;
    }
    const currentVariables = this.dataService.getValue('__variables');
    const nextVariables: Record<string, unknown> =
      currentVariables && typeof currentVariables === 'object' && !Array.isArray(currentVariables)
        ? { ...(currentVariables as Record<string, unknown>) }
        : {};
    nextVariables[variableName] = value;
    void this.dataService.setValue('__variables', nextVariables);
    return value;
  }

  private accumulateExpressionValue(
    target: unknown,
    value: unknown,
    preferVariable = false,
  ): number {
    const currentTotal =
      this.toFiniteNumber(this.readExpressionWriteTarget(target, preferVariable)) ?? 0;
    const addition = this.flattenUnknownValues(value).reduce<number>((total, entry) => {
      const numeric = this.toFiniteNumber(entry);
      return numeric === null ? total : total + numeric;
    }, 0);
    const nextTotal = currentTotal + addition;
    this.writeExpressionValue(target, nextTotal, preferVariable);
    return nextTotal;
  }

  private appendExpressionValue(
    target: unknown,
    value: unknown,
    preferVariable = false,
  ): unknown[] {
    const currentValue = this.readExpressionWriteTarget(target, preferVariable);
    const nextList = Array.isArray(currentValue)
      ? [...currentValue]
      : currentValue === undefined || currentValue === null || currentValue === ''
        ? []
        : [currentValue];
    if (Array.isArray(value)) {
      value.forEach((entry) => nextList.push(entry));
    } else {
      nextList.push(value);
    }
    this.writeExpressionValue(target, nextList, preferVariable);
    return nextList;
  }

  private setElementPropertyValue(
    elementNameOrPath: unknown,
    propertyKey: unknown,
    value: unknown,
  ): boolean {
    const normalizedPropertyKey = String(propertyKey ?? '').trim();
    if (!normalizedPropertyKey) {
      return false;
    }
    if (this.isUnsafePropertyPath(normalizedPropertyKey)) {
      return false;
    }
    const targetElement = this.resolveElementReference(elementNameOrPath);
    if (!targetElement) {
      return false;
    }
    const previousValue = get(targetElement as Record<string, unknown>, normalizedPropertyKey);
    const nextValue = cloneValue(value);
    if (isEqual(previousValue, nextValue)) {
      return true;
    }
    this.structureService.onElementChanging.fire({
      schemaPath: String(
        targetElement.schemaPath ?? targetElement.dataPath ?? targetElement.name ?? '',
      ),
      key: normalizedPropertyKey,
      newValue: nextValue,
      oldValue: previousValue,
      sender: targetElement,
    });
    set(targetElement as Record<string, unknown>, normalizedPropertyKey, nextValue);
    this.structureService.onElementChanged.fire({
      schemaPath: String(
        targetElement.schemaPath ?? targetElement.dataPath ?? targetElement.name ?? '',
      ),
      key: normalizedPropertyKey,
      newValue: nextValue,
      sender: targetElement,
    });
    this.eventService.afterPropertyChanged.fire({
      payload: {
        elementNameOrPath: String(
          targetElement.dataPath ?? targetElement.name ?? targetElement.schemaPath ?? '',
        ),
        propertyKey: normalizedPropertyKey,
        value: nextValue,
        origin: 'logic',
      },
    });
    return true;
  }

  private async runDataSourceValue(
    sourceName: unknown,
    contextElementReference?: unknown,
  ): Promise<unknown> {
    const normalizedSourceName = String(sourceName ?? '').trim();
    if (!normalizedSourceName) {
      return null;
    }
    const contextElement = this.resolveElementReference(contextElementReference);
    const runtimeContext = this.buildEvaluationContext(this.dataService.getData(), contextElement);
    try {
      const result = await firstValueFrom(
        this.getDataSourceService().getData$(
          normalizedSourceName,
          true,
          contextElement ?? undefined,
          runtimeContext,
          true,
        ),
      );
      await this.publishDataSourceResult(normalizedSourceName, result);
      return result;
    } catch {
      return null;
    }
  }

  /**
   * The synchronous face of `runDataSource`. A sync evaluation cannot await an
   * HTTP call, so it answers with the last known payload and schedules a refresh.
   * The refreshed payload is written to `__dataSource.<name>`, which is a tracked
   * dependency - every expression reading it re-evaluates once the data lands.
   */
  private readDataSourceValue(sourceName: unknown, contextElementReference?: unknown): unknown {
    const normalizedSourceName = String(sourceName ?? '').trim();
    if (!normalizedSourceName) {
      return null;
    }
    this.scheduleDataSourceRefresh(normalizedSourceName, contextElementReference);
    const cached = this.dataSourceExpressionCache.get(normalizedSourceName);
    if (cached !== undefined) {
      return cached;
    }
    return this.dataService.getValue(`__dataSource.${normalizedSourceName}`) ?? null;
  }

  private scheduleDataSourceRefresh(sourceName: string, contextElementReference?: unknown): void {
    const lastRunAt = this.dataSourceExpressionRefreshedAt.get(sourceName) ?? 0;
    // Every re-evaluation would otherwise fire another request, and the request
    // itself re-triggers evaluation - the window is what breaks that loop.
    if (Date.now() - lastRunAt < ExpressionService.DATA_SOURCE_REFRESH_WINDOW_MS) {
      return;
    }
    this.dataSourceExpressionRefreshedAt.set(sourceName, Date.now());
    void this.runDataSourceValue(sourceName, contextElementReference);
  }

  private async publishDataSourceResult(sourceName: string, result: unknown): Promise<void> {
    const previous = this.dataSourceExpressionCache.get(sourceName);
    if (isEqual(previous, result)) {
      return;
    }
    this.dataSourceExpressionCache.set(sourceName, result);
    await this.dataService.setValue(`__dataSource.${sourceName}`, cloneValue(result));
  }

  /**
   * Last resort for `getVal()`: the data tree has nothing at this path, so ask the
   * element itself. Covers a field the user has not touched yet, whose value only
   * lives on the model until the first change writes it into the data tree.
   *
   * A dotted path (`someElement.someField`) is resolved against the element's own
   * value, so `{el1.total}` keeps working before `el1` reaches the data tree.
   */
  private resolveElementOwnValue(
    requestedPath: string,
    lookupPath: string,
  ): { value: unknown; model: ElementBaseModel | null } {
    const candidates = [requestedPath, lookupPath].filter(
      (candidate, index, list) => candidate && list.indexOf(candidate) === index,
    );
    for (const candidate of candidates) {
      const directElement = this.resolveElementByNameOrPath(candidate);
      if (directElement && directElement.value !== undefined) {
        return { value: directElement.value, model: directElement };
      }
      const separatorIndex = candidate.search(/[.[]/);
      if (separatorIndex <= 0) {
        continue;
      }
      const ownerElement = this.resolveElementByNameOrPath(candidate.slice(0, separatorIndex));
      if (!ownerElement || ownerElement.value === undefined || ownerElement.value === null) {
        continue;
      }
      const relativePath = candidate.slice(separatorIndex).replace(/^\./, '');
      const nestedValue = get(ownerElement.value as Record<string, unknown>, relativePath);
      if (nestedValue !== undefined) {
        return { value: nestedValue, model: null };
      }
    }
    return { value: undefined, model: null };
  }

  private resolveElementReference(reference: unknown): ElementBaseModel | null {
    if (reference && typeof reference === 'object') {
      const candidate = reference as Record<string, unknown>;
      const directIdentifier = String(
        candidate['dataPath'] ?? candidate['name'] ?? candidate['schemaPath'] ?? '',
      ).trim();
      if (directIdentifier) {
        return this.resolveElementByNameOrPath(directIdentifier);
      }
    }
    const normalizedIdentifier = String(reference ?? '').trim();
    if (!normalizedIdentifier) {
      return null;
    }
    return this.resolveElementByNameOrPath(normalizedIdentifier);
  }

  private resolveElementByNameOrPath(target: string): ElementBaseModel | null {
    const normalizedTarget = String(target ?? '').trim();
    if (!normalizedTarget) {
      return null;
    }
    const directMapElement = this.structureService.flatModelMap[normalizedTarget] as
      | ElementBaseModel
      | undefined;
    if (directMapElement) {
      return directMapElement;
    }
    const mapElements = Object.values(
      this.structureService.flatModelMap ?? {},
    ) as ElementBaseModel[];
    const foundByName = mapElements.find(
      (item) => String(item?.name ?? '').trim() === normalizedTarget,
    );
    if (foundByName) {
      return foundByName;
    }
    const structureElement = this.structureService.getStructure()?.elements?.[normalizedTarget] as
      | ElementBaseModel
      | undefined;
    if (structureElement) {
      return structureElement;
    }
    const previewElement = this.structureService.getPreviewStructure()?.elements?.[
      normalizedTarget
    ] as ElementBaseModel | undefined;
    if (previewElement) {
      return previewElement;
    }
    return null;
  }

  private getDataSourceService(): DataSourceService {
    return this.injector.get(DataSourceService);
  }

  private buildSelfExpressionContext(
    element?: ElementBaseModel | null,
  ): Record<string, unknown> | null {
    if (!element) {
      return null;
    }
    return {
      name: String(element.name ?? '').trim() || null,
      dataPath: String(element.dataPath ?? '').trim() || null,
      schemaPath: String(element.schemaPath ?? '').trim() || null,
      type: String(element.type ?? '').trim() || null,
      parentName: String(element.parentElement?.name ?? '').trim() || null,
      parentDataPath: String(element.parentElement?.dataPath ?? '').trim() || null,
    };
  }

  private splitPropertyPath(path: string): string[] {
    return String(path ?? '')
      .trim()
      .replace(/\[(\w+)\]/g, '.$1')
      .split('.')
      .map((segment) => segment.trim())
      .filter((segment) => segment.length > 0);
  }

  private isUnsafePropertyPath(path: string): boolean {
    const normalized = String(path ?? '').toLowerCase();
    if (
      normalized.includes('__proto__') ||
      normalized.includes('constructor') ||
      normalized.includes('prototype')
    ) {
      return true;
    }
    const segments = this.splitPropertyPath(path);
    return segments.some(
      (segment) => segment === '__proto__' || segment === 'constructor' || segment === 'prototype',
    );
  }

  private normalizeToArray(value: unknown): unknown[] {
    if (Array.isArray(value)) {
      return value;
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) {
        return [];
      }
      return trimmed
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    }
    if (value === null || value === undefined) {
      return [];
    }
    return [value];
  }

  private resolveExpressionValue(value: unknown, model?: ElementBaseModel): unknown {
    if (value === null || value === undefined) {
      return undefined;
    }
    if (
      String(model?.type ?? '')
        .trim()
        .toLowerCase() !== 'number'
    ) {
      return value;
    }
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : undefined;
    }
    if (typeof value !== 'string') {
      return value;
    }
    const normalized = value.trim();
    if (!normalized) {
      return undefined;
    }
    const preferredLocale = String(
      (model as Record<string, unknown>)?.['visualFormatLocale'] ?? '',
    ).trim();
    const parsed = this.localeFormatService.parseNumber(normalized, preferredLocale);
    return parsed === null ? undefined : parsed;
  }

  // ---------------------------------------------------------------------------
  // Collection helpers
  // ---------------------------------------------------------------------------

  /**
   * Evaluates a per-item predicate or selector. The item's own fields come first
   * so `status == "OPEN"` reads the row, while the surrounding data stays visible
   * so the same predicate can compare against `{el5}` or a runtime variable.
   */
  private evaluateItemExpression(item: unknown, index: number, expression: string): unknown {
    const normalizedExpression = String(expression ?? '').trim();
    if (!normalizedExpression) {
      return undefined;
    }
    const itemFields =
      item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : {};
    const localContext = this.activeLocalContexts[this.activeLocalContexts.length - 1] ?? {};
    const context: Record<string, unknown> = {
      ...(this.dataService.getData() ?? {}),
      // The caller's own scope (a table rule's `row`, a validator's `value`) has
      // to stay reachable from the predicate, otherwise a condition that reads
      // both the item and the surrounding scope cannot be written at all.
      ...localContext,
      ...itemFields,
      item,
      row: item,
      index,
    };
    if (context['value'] === undefined) {
      context['value'] = item;
    }
    try {
      // The outer call's predicate arrives as one string, so an array function
      // inside it - `sumArray({orders}, sumArray(lines, amount))` - still has its
      // own predicate unquoted. Left as is, `amount` would be read once from the
      // outer entry instead of from every line.
      return this.jexl.evalSync(this.prepareItemExpression(normalizedExpression), context as any);
    } catch {
      return undefined;
    }
  }

  private readonly preparedItemExpressions = new Map<string, string>();

  private prepareItemExpression(expression: string): string {
    let prepared = this.preparedItemExpressions.get(expression);
    if (prepared === undefined) {
      prepared = this.quoteCollectionPredicateArguments(expression);
      if (this.preparedItemExpressions.size > 500) {
        this.preparedItemExpressions.clear();
      }
      this.preparedItemExpressions.set(expression, prepared);
    }
    return prepared;
  }

  /**
   * The one condition syntax every array function accepts:
   *
   * - a predicate over the item's own fields - `status == "OPEN"`, `qty > 3 && !done`
   * - a plain field name - `isActive` - meaning "that field is truthy"
   * - a direct value - `"CLOSED"`, `42`, `true` - compared against a scalar item
   * - nothing at all, which matches every item
   */
  private matchesArrayCondition(item: unknown, index: number, condition: unknown): boolean {
    if (condition === null || condition === undefined) {
      return true;
    }
    if (typeof condition === 'boolean') {
      return this.isScalarValue(item) ? item === condition : condition;
    }
    if (typeof condition === 'number') {
      return this.valuesMatch(item, condition);
    }
    const normalizedCondition = String(condition).trim();
    if (!normalizedCondition) {
      return true;
    }
    if (this.isPredicateLikeSelector(normalizedCondition)) {
      return Boolean(this.evaluateItemExpression(item, index, normalizedCondition));
    }
    // A bare token against a plain value: it can name something in scope -
    // `existsInArray(mapArray({tasks}, title), {value})` - or simply be the value
    // to compare with, as in `existsInArray({statuses}, "CLOSED")`.
    if (this.isScalarValue(item)) {
      if (this.isFieldPath(normalizedCondition)) {
        const resolved = this.evaluateItemExpression(item, index, normalizedCondition);
        if (resolved !== undefined) {
          return this.valuesMatch(item, resolved);
        }
      }
      return this.valuesMatch(item, normalizedCondition);
    }
    if (this.isFieldPath(normalizedCondition)) {
      return Boolean(get(item as Record<string, unknown>, normalizedCondition));
    }
    return Boolean(this.evaluateItemExpression(item, index, normalizedCondition));
  }

  private filterCollectionByPredicate(source: unknown, predicate: unknown): unknown[] {
    const items = this.resolveCollectionSource(source);
    if (predicate === null || predicate === undefined) {
      return items;
    }
    if (String(predicate).trim() === '') {
      return items;
    }
    return items.filter((item, index) => this.matchesArrayCondition(item, index, predicate));
  }

  private isScalarValue(value: unknown): boolean {
    return (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      value === null ||
      value === undefined
    );
  }

  private valuesMatch(left: unknown, right: unknown): boolean {
    if (left === right) {
      return true;
    }
    if (left === null || left === undefined || right === null || right === undefined) {
      return false;
    }
    if (typeof left === 'object' || typeof right === 'object') {
      return isEqual(left, right);
    }
    return String(left) === String(right);
  }

  private isFieldPath(value: string): boolean {
    return /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[\d+\])*$/.test(value);
  }

  /**
   * The one selector syntax every array function accepts: a field path
   * (`price`, `customer.name`), a `[]` wildcard path (`lines[].amount`), or a
   * full per-item expression (`price * quantity`). An empty selector projects
   * the item itself, which is what makes `sumArray({amounts})` work on a plain
   * array of numbers.
   */
  private projectItemValue(item: unknown, selector: unknown, index: number): unknown {
    if (selector === null || selector === undefined) {
      return item;
    }
    const normalizedSelector = String(selector).trim();
    if (!normalizedSelector) {
      return item;
    }
    if (normalizedSelector.includes('[]')) {
      const wildcardValues = this.resolveWildcardSelectorValues(item, normalizedSelector);
      return wildcardValues.length === 1 ? wildcardValues[0] : wildcardValues;
    }
    if (this.isFieldPath(normalizedSelector)) {
      return item && typeof item === 'object'
        ? get(item as Record<string, unknown>, normalizedSelector)
        : undefined;
    }
    return this.evaluateItemExpression(item, index, normalizedSelector);
  }

  private projectCollectionValues(source: unknown, selector: unknown): unknown[] {
    const items = this.resolveCollectionSource(source);
    return items.map((item, index) => this.projectItemValue(item, selector, index));
  }

  private projectCollectionNumbers(source: unknown, selector: unknown): number[] {
    const numbers: number[] = [];
    this.projectCollectionValues(source, selector).forEach((value) => {
      this.flattenUnknownValues(value).forEach((flatValue) => {
        const numeric = this.toFiniteNumber(flatValue);
        if (numeric !== null) {
          numbers.push(numeric);
        }
      });
    });
    return numbers;
  }

  private isPredicateLikeSelector(selector: unknown): boolean {
    const normalizedSelector = String(selector ?? '').trim();
    if (!normalizedSelector) {
      return false;
    }
    return /(==|!=|>=|<=|>|<|&&|\|\||\s+in\s+|!|\?|\(|\+|\*|\/)/.test(normalizedSelector);
  }

  // ---------------------------------------------------------------------------
  // Element label / value access
  // ---------------------------------------------------------------------------

  /**
   * Choice-based elements store a code and display a label. Expressions,
   * conditions and translations regularly need the label, which is nowhere in the
   * data tree - only the element's own option list knows it.
   */
  private resolveElementOptionLabel(reference: unknown, explicitValue?: unknown): unknown {
    const element = this.resolveElementReference(reference);
    if (!element) {
      return explicitValue === undefined ? this.stringifyTranslationKey(reference) : explicitValue;
    }
    const currentValue =
      explicitValue === undefined ? this.resolveElementCurrentValue(element) : explicitValue;
    if (currentValue === null || currentValue === undefined || currentValue === '') {
      return '';
    }
    if (Array.isArray(currentValue)) {
      return currentValue.map((entry) => this.resolveSingleOptionLabel(element, entry));
    }
    return this.resolveSingleOptionLabel(element, currentValue);
  }

  private resolveSingleOptionLabel(element: ElementBaseModel, value: unknown): unknown {
    const options = (element as Record<string, unknown>)['options'];
    if (!Array.isArray(options)) {
      return value;
    }
    const elementRecord = element as Record<string, unknown>;
    const dataSource = elementRecord['dataSource'] as Record<string, unknown> | undefined;
    const valueKey = String(dataSource?.['optionValue'] ?? '').trim() || 'value';
    const labelKey = String(dataSource?.['optionLabel'] ?? '').trim() || 'label';
    const match = options.find((option) => {
      if (!option || typeof option !== 'object') {
        return String(option ?? '') === String(value ?? '');
      }
      return String(readOptionField(option, valueKey) ?? (option as Record<string, unknown>)['value'] ?? '') === String(value ?? '');
    });
    if (!match) {
      return value;
    }
    if (!match || typeof match !== 'object') {
      return match;
    }
    const label = readOptionField(match, labelKey) ?? (match as Record<string, unknown>)['label'];
    return label === undefined || label === null || label === '' ? value : label;
  }

  private resolveElementCurrentValue(element: ElementBaseModel): unknown {
    const dataPath = String(element?.dataPath ?? '').trim();
    if (dataPath) {
      const dataValue = this.dataService.getValue(dataPath);
      if (dataValue !== undefined) {
        return dataValue;
      }
    }
    return element?.value;
  }

  /**
   * Every array function takes its source the same way: a real array, a data path
   * (`"orderLines"`, an element name), or a single object, which is treated as a
   * one-item collection so the same expression works before a repeater has more
   * than one row.
   */
  private resolveCollectionSource(source: unknown): unknown[] {
    if (Array.isArray(source)) {
      return source;
    }
    if (source === null || source === undefined) {
      return [];
    }
    if (typeof source === 'string') {
      const path = source.trim();
      if (!path) {
        return [];
      }
      const value = this.dataService.getValue(this.resolveExpressionLookupPath(path));
      if (Array.isArray(value)) {
        return value;
      }
      return value === undefined ? [] : [value];
    }
    if (typeof source === 'object') {
      return [source];
    }
    return [];
  }

  private resolveWildcardSelectorValues(sourceItem: unknown, selector: string): unknown[] {
    const segments = selector
      .split('.')
      .map((segment) => segment.trim())
      .filter((segment) => segment.length > 0);
    if (segments.length === 0) {
      return [];
    }
    let current: unknown[] = [sourceItem];
    for (const segment of segments) {
      const wildcardMatch = segment.match(/^(.*)\[\]$/);
      if (wildcardMatch) {
        const key = String(wildcardMatch[1] ?? '').trim();
        const next: unknown[] = [];
        current.forEach((candidate) => {
          const collectionValue = key ? get(candidate as Record<string, unknown>, key) : candidate;
          if (!Array.isArray(collectionValue)) {
            return;
          }
          collectionValue.forEach((item) => {
            next.push(item);
          });
        });
        current = next;
        continue;
      }
      const next: unknown[] = [];
      current.forEach((candidate) => {
        const value = get(candidate as Record<string, unknown>, segment);
        if (value !== undefined) {
          next.push(value);
        }
      });
      current = next;
    }
    return current;
  }

  private flattenUnknownValues(value: unknown): unknown[] {
    if (!Array.isArray(value)) {
      return [value];
    }
    const flattened: unknown[] = [];
    value.forEach((entry) => {
      this.flattenUnknownValues(entry).forEach((nestedValue) => {
        flattened.push(nestedValue);
      });
    });
    return flattened;
  }

  private toFiniteNumber(value: unknown): number | null {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : null;
    }
    if (typeof value !== 'string') {
      return null;
    }
    const normalized = value.trim();
    if (!normalized) {
      return null;
    }
    const localeParsed = this.localeFormatService.parseNumber(normalized, '');
    if (localeParsed !== null && Number.isFinite(localeParsed)) {
      return localeParsed;
    }
    const parsed = Number(normalized.replace(/\s+/g, '').replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }

  private toLocalDateString(value: Date): string {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private resolveDateInput(value: unknown, fallbackToNow: boolean): Date | null {
    if (value === null || value === undefined || String(value ?? '').trim() === '') {
      return fallbackToNow ? new Date() : null;
    }
    if (value instanceof Date) {
      return Number.isFinite(value.getTime()) ? new Date(value.getTime()) : null;
    }
    if (typeof value === 'number') {
      const dateFromNumber = new Date(value);
      return Number.isFinite(dateFromNumber.getTime()) ? dateFromNumber : null;
    }
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return fallbackToNow ? new Date() : null;
    }
    const dateOnlyMatch = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      const parsedYear = Number(dateOnlyMatch[1]);
      const parsedMonth = Number(dateOnlyMatch[2]);
      const parsedDay = Number(dateOnlyMatch[3]);
      const dateOnly = new Date(parsedYear, parsedMonth - 1, parsedDay);
      return Number.isFinite(dateOnly.getTime()) ? dateOnly : null;
    }
    const dateFromString = new Date(normalized);
    if (Number.isFinite(dateFromString.getTime())) {
      return dateFromString;
    }
    const numericRaw = Number(normalized);
    if (Number.isFinite(numericRaw)) {
      const dateFromNumericString = new Date(numericRaw);
      return Number.isFinite(dateFromNumericString.getTime()) ? dateFromNumericString : null;
    }
    return null;
  }

  private coerceInteger(value: unknown): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return 0;
    }
    return Math.trunc(parsed);
  }

  private startOfWeekDate(value: Date, weekStartsOn: unknown): Date {
    const normalizedStart = this.normalizeWeekStartsOn(weekStartsOn);
    const date = new Date(value.getFullYear(), value.getMonth(), value.getDate());
    const day = date.getDay();
    const diff = (day - normalizedStart + 7) % 7;
    date.setDate(date.getDate() - diff);
    return date;
  }

  private endOfWeekDate(value: Date, weekStartsOn: unknown): Date {
    const startDate = this.startOfWeekDate(value, weekStartsOn);
    const endDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    endDate.setDate(endDate.getDate() + 6);
    return endDate;
  }

  private normalizeWeekStartsOn(weekStartsOn: unknown): number {
    const parsed = Number(weekStartsOn);
    if (!Number.isFinite(parsed)) {
      return 1;
    }
    const normalized = Math.trunc(parsed);
    if (normalized < 0 || normalized > 6) {
      return 1;
    }
    return normalized;
  }

  private debugExpressionValue(value: unknown, label?: unknown): unknown {
    const normalizedLabel = String(label ?? '').trim();
    const prefix = normalizedLabel
      ? `[NgxViewBuilder][Expr][${normalizedLabel}]`
      : '[NgxViewBuilder][Expr]';
    try {
      console.log(prefix, value);
    } catch {}
    return value;
  }
}
