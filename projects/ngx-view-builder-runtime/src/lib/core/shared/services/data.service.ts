import { Injectable, inject, signal } from '@angular/core';
import { DynamicTableModel } from '../models/elements/dynamic-table.model';
import { get, has, isEqual, set, unset } from 'lodash-es';
import { EventEmitter } from '../events/event-emitter';
import {
  IValueChangedEvent,
  IValueChangingEvent,
  IValueClearEvent,
  IValueMutationEvent,
  ValueChangeTrigger,
} from '../interfaces/event.interface';
import { cloneRecord, cloneValue, copyRecord, isPlainRecord } from '../utils/value-utils';
import { UiTranslationService } from './ui-translation.service';

@Injectable({
  providedIn: 'root',
})
export class DataService {
  /**
   * Read for `__language`, never written here. `UiTranslationService` is the one
   * place the active language lives - `api.setLanguage()`, the `language` input
   * and `settings.language` all end up there - and it depends on nothing, so
   * reading it from here cannot cycle.
   */
  private uiTranslationService = inject(UiTranslationService);

  /**
   * Never equal to itself: inside a write batch the same object is written more than
   * once, and each write still has to reach whatever reads the data reactively.
   */
  private _data = signal<Record<string, any>>({}, { equal: () => false });

  /**
   * Loading a large form writes thousands of values in one go - every default, every
   * expression result - and each write used to copy the whole data tree, thousands of
   * keys, so the load grew with the square of the form. Inside a batch the first write
   * copies the tree and the following writes go into that copy. An object handed out by
   * `getData()` before the first write of a batch is never changed by it; one handed out
   * during a batch is the batch's copy and sees its later writes until the batch ends or
   * the task does, whichever comes first. After that every write copies again.
   */
  private writeBatchDepth = 0;

  private batchCopy: Record<string, any> | null = null;

  private batchCopyTimer: ReturnType<typeof setTimeout> | null = null;

  private dirtyState = signal<boolean>(false);

  private baselineSnapshot = '{}';

  /**
   * The baseline and the dirty flag are both a serialization of the whole data tree.
   * Taken on every write, that made loading a form with a few thousand fields
   * quadratic: each default value and each expression result serialized everything
   * again. They are now marked stale on a write and computed once the burst of writes
   * is over; `isDirty()` still answers exactly at any moment.
   */
  private baselineStale = false;

  private dirtyStale = false;

  private dirtyFlushTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Right after data is loaded, default values, expressions and load events still write
   * into it. Those writes are part of the loaded state, not edits, so until the view has
   * been quiet for a moment (or a person types) they move the baseline instead of making
   * the form dirty.
   */
  private settlingInitialValues = false;

  private settlingTimer: ReturnType<typeof setTimeout> | null = null;

  private settlingDeadline = 0;

  onValueChanging = new EventEmitter<IValueChangingEvent>();

  onValueChanged = new EventEmitter<IValueChangedEvent>();

  onDataMutated = new EventEmitter<IValueMutationEvent>();

  onClearValue = new EventEmitter<IValueClearEvent>();

  constructor() {
    this.onValueChanging.add((event) => {
      if (this.isSenderInteractionLocked(event.sender)) {
        return;
      }
      const currentValue = this.getValue(event.dataPath);
      if (isEqual(currentValue, event.newValue)) {
        return;
      }
      this.setValue(event.dataPath, event.newValue, {
        sender: event.sender,
        trigger: event.trigger ?? 'change',
        oldValue: event.oldValue,
      }).then(() => {
        this.onValueChanged.fire({
          sender: event.sender,
          dataPath: event.dataPath,
          newValue: event.newValue,
          oldValue: event.oldValue,
          trigger: event.trigger,
        });
      });
    });
    this.onClearValue.add((event) => {
      if (this.isSenderInteractionLocked(event.sender)) {
        return;
      }
      this.clearValue(event.dataPath);
      this.onValueChanged.fire({
        sender: event.sender,
        dataPath: event.dataPath,
        newValue: undefined,
        oldValue: event.oldValue,
        trigger: event.trigger ?? 'change',
      });
    });
  }

  async deleteValue(path: string): Promise<void> {
    const normalizedPath = this.normalizeDataAliasPath(path);
    if (!normalizedPath || !has(this._data(), normalizedPath)) {
      return;
    }
    const oldValue = this.getValue(normalizedPath);
    this._data.update((prev) => {
      const next = this.writableData(prev);
      unset(next, normalizedPath);
      return next;
    });
    this.onDataMutated.fire({
      dataPath: normalizedPath,
      newValue: undefined,
      oldValue,
      trigger: 'programmatic',
    });
    this.recomputeDirtyState();
  }

  /** Opens a write batch; batches nest, and every `beginWriteBatch` needs its `endWriteBatch`. */
  beginWriteBatch(): void {
    this.writeBatchDepth++;
  }

  endWriteBatch(): void {
    this.writeBatchDepth = Math.max(0, this.writeBatchDepth - 1);
    if (this.writeBatchDepth === 0) {
      this.releaseBatchCopy();
    }
  }

  /** The data object a write may change: the batch's own copy, or a fresh copy of `current`. */
  private writableData(current: Record<string, any>): Record<string, any> {
    if (this.writeBatchDepth > 0 && current === this.batchCopy) {
      return current;
    }
    const next = copyRecord(current);
    if (this.writeBatchDepth > 0) {
      this.batchCopy = next;
      this.batchCopyTimer ??= setTimeout(() => this.releaseBatchCopy(), 0);
    }
    return next;
  }

  private releaseBatchCopy(): void {
    if (this.batchCopyTimer) {
      clearTimeout(this.batchCopyTimer);
      this.batchCopyTimer = null;
    }
    this.batchCopy = null;
  }

  getData(): Record<string, unknown> {
    return this._data();
  }

  getRawData(): Record<string, unknown> {
    return this._data();
  }

  buildRuntimeContext(
    additionalContext?: Record<string, unknown> | null,
    baseData?: Record<string, unknown> | null,
  ): Record<string, unknown> {
    const dataSnapshot = cloneRecord<Record<string, any>>(baseData ?? this._data());
    const runtimeContext: Record<string, unknown> = {
      ...dataSnapshot,
      data: dataSnapshot,
      // The active language, for the many places that need to name it rather
      // than translate with it - a ref-code endpoint keyed by language, say:
      // `/api/common/ref-codes/{__language}/{panel.el2}`. Reserved `__` keys are
      // set after the data spread so a field called `__language` cannot shadow it.
      __language: this.getActiveLanguage(),
    };

    this.applyTabsRuntimeAliases(runtimeContext, dataSnapshot);
    this.applyProgressFlowRuntimeAliases(runtimeContext, dataSnapshot);

    // Every expression evaluation builds a context, so a second copy of a few thousand
    // keys only to add nothing showed up in the profile of a large form.
    return additionalContext ? Object.assign(runtimeContext, additionalContext) : runtimeContext;
  }

  /**
   * The same context as `buildRuntimeContext(undefined, baseData)`, for an expression
   * evaluation: every read answers what that context would hold, but a data key is
   * cloned only when the expression reads it. Expressions read fields through
   * `getVal`, not through the context, so cloning the whole tree for each of thousands
   * of evaluations was most of the time it took to load a large form, and it went
   * almost entirely unread.
   */
  buildLazyRuntimeContext(baseData?: Record<string, unknown> | null): Record<string, unknown> {
    const source: Record<string, unknown> = isPlainRecord(baseData ?? this._data())
      ? ((baseData ?? this._data()) as Record<string, unknown>)
      : {};
    const hasOwn = (record: object, key: string): boolean =>
      Object.prototype.hasOwnProperty.call(record, key);
    // Written keys win over the data, as the reserved keys and aliases set after the
    // data spread do in `buildRuntimeContext`.
    const written: Record<string, unknown> = Object.create(null);
    const removed = new Set<string>();
    const cloned = new Map<string, unknown>();
    let wholeData: Record<string, unknown> | undefined;
    const isPresent = (key: string): boolean =>
      !removed.has(key) && (hasOwn(written, key) || key === 'data' || hasOwn(source, key));
    const read = (key: string): unknown => {
      if (hasOwn(written, key)) {
        return written[key];
      }
      if (key === 'data') {
        wholeData ??= cloneRecord<Record<string, unknown>>(source);
        return wholeData;
      }
      if (!cloned.has(key)) {
        cloned.set(key, cloneValue(source[key]));
      }
      return cloned.get(key);
    };
    const context = new Proxy({} as Record<string, unknown>, {
      get: (target, key) =>
        typeof key === 'string' && isPresent(key) ? read(key) : Reflect.get(target, key),
      set: (target, key, value) => {
        if (typeof key !== 'string') {
          return Reflect.set(target, key, value);
        }
        removed.delete(key);
        written[key] = value;
        return true;
      },
      has: (target, key) => (typeof key === 'string' && isPresent(key)) || Reflect.has(target, key),
      deleteProperty: (target, key) => {
        if (typeof key !== 'string') {
          return Reflect.deleteProperty(target, key);
        }
        delete written[key];
        removed.add(key);
        return true;
      },
      ownKeys: (target) => [
        ...new Set([
          ...Object.keys(source).filter((key) => !removed.has(key)),
          ...(removed.has('data') ? [] : ['data']),
          ...Object.keys(written),
          ...Reflect.ownKeys(target),
        ]),
      ],
      getOwnPropertyDescriptor: (target, key) =>
        typeof key === 'string' && isPresent(key)
          ? { value: read(key), writable: true, enumerable: true, configurable: true }
          : Reflect.getOwnPropertyDescriptor(target, key),
    });
    context['__language'] = this.getActiveLanguage();
    // The aliases only read the two runtime state objects of the snapshot.
    const aliasSnapshot: Record<string, unknown> = {
      __tabs: cloneValue(source['__tabs']),
      __progressFlow: cloneValue(source['__progressFlow']),
    };
    this.applyTabsRuntimeAliases(context, aliasSnapshot);
    this.applyProgressFlowRuntimeAliases(context, aliasSnapshot);
    return context;
  }

  /** The language the view is rendered in, as `api.getLanguage()` reports it. */
  getActiveLanguage(): string {
    return String(this.uiTranslationService.getLanguage() ?? '').trim();
  }

  setData(data: Record<string, unknown>): void {
    const nextData = cloneRecord<Record<string, any>>(data);
    this._data.set(nextData);
    this.captureBaselineFromCurrent();
    this.startInitialSettling();
  }

  private startInitialSettling(): void {
    this.settlingInitialValues = true;
    this.settlingDeadline = Date.now() + 3000;
    this.restartSettlingTimer();
  }

  private restartSettlingTimer(): void {
    if (this.settlingTimer) {
      clearTimeout(this.settlingTimer);
    }
    const delay = Math.max(0, Math.min(150, this.settlingDeadline - Date.now()));
    this.settlingTimer = setTimeout(() => this.endInitialSettling(), delay);
  }

  private endInitialSettling(): void {
    if (this.settlingTimer) {
      clearTimeout(this.settlingTimer);
      this.settlingTimer = null;
    }
    // The baseline is the data as settling left it, so it is taken before anything
    // written after settling can end up in it.
    this.flushStaleBaseline();
    this.settlingInitialValues = false;
  }

  private flushStaleBaseline(): void {
    if (this.baselineStale) {
      this.baselineStale = false;
      this.baselineSnapshot = this.createComparableSnapshot(this._data());
    }
  }

  async setValue(
    path: string,
    value: unknown,
    options?: {
      sender?: unknown;

      trigger?: ValueChangeTrigger;

      oldValue?: unknown;
    },
  ): Promise<void> {
    const normalizedPath = this.normalizeDataAliasPath(path);
    if (!normalizedPath) {
      return Promise.resolve();
    }
    const currentValue = this.getValue(normalizedPath);
    if (isEqual(currentValue, value)) {
      return Promise.resolve();
    }
    const oldValue = options?.oldValue !== undefined ? options.oldValue : currentValue;
    const endsSettling =
      Boolean(options?.trigger) && options?.trigger !== 'programmatic' && options?.trigger !== 'load';
    if (endsSettling && this.settlingInitialValues) {
      // A person's edit ends settling below; the baseline must not contain it.
      this.flushStaleBaseline();
    }
    this._data.update((prev) => {
      const newData = this.writableData(prev);
      set(newData, normalizedPath, value);
      return newData;
    });
    this.onDataMutated.fire({
      dataPath: normalizedPath,
      newValue: value,
      oldValue,
      sender: (options?.sender as any) ?? null,
      trigger: options?.trigger ?? 'programmatic',
    });
    if (endsSettling) {
      this.endInitialSettling();
    }
    this.recomputeDirtyState();
    return Promise.resolve();
  }

  clearValue(path: string): void {
    const normalizedPath = this.normalizeDataAliasPath(path);
    if (!normalizedPath || !has(this._data(), normalizedPath)) {
      return;
    }
    const oldValue = this.getValue(normalizedPath);
    this._data.update((prev) => {
      const newData = this.writableData(prev);
      unset(newData, normalizedPath);
      return newData;
    });
    this.onDataMutated.fire({
      dataPath: normalizedPath,
      newValue: undefined,
      oldValue,
      trigger: 'programmatic',
    });
    this.recomputeDirtyState();
  }

  setElementValue(value: Record<string, unknown>): Promise<boolean> {
    return new Promise((resolve) => {
      this._data.update((prev) => {
        const newValue = {
          ...prev,
          ...value,
        };
        queueMicrotask(() => resolve(true));
        return newValue;
      });
      this.recomputeDirtyState();
    });
  }

  renameObjectKeyDeep(oldKey: string, newKey: string): void {
    const source = this._data();
    const renamed = this.renameObjectKeyDeepInternal(source, oldKey, newKey);
    if (!renamed || typeof renamed !== 'object') {
      return;
    }
    this._data.set({ ...(renamed as Record<string, unknown>) });
    this.recomputeDirtyState();
  }

  updateNestedTableValue(
    parentName: string,
    rowIndex: number,
    columnKey: string,
    value: any,
  ): void {
    this._data.update((prev) => {
      const currentArray: any[] = (prev[parentName] as any[]) || [];
      if (rowIndex === -1) {
        const updatedArray = currentArray.map((row) => ({
          ...row,
          [columnKey]: value,
        }));
        return {
          ...prev,
          [parentName]: updatedArray,
        };
      }
      const newArray = [...currentArray];
      while (newArray.length <= rowIndex) {
        newArray.push({});
      }
      newArray[rowIndex] = {
        ...newArray[rowIndex],
        [columnKey]: value,
      };
      return {
        ...prev,
        [parentName]: newArray,
      };
    });
    this.recomputeDirtyState();
  }

  getValue(dataPath: string): unknown {
    const normalizedPath = String(dataPath ?? '').trim();
    if (!normalizedPath) {
      return undefined;
    }
    if (normalizedPath === 'data') {
      return cloneRecord<Record<string, any>>(this._data());
    }
    // Answered here rather than stored in the data, so it cannot be submitted
    // with the form, overwritten by `setData`, or fall out of step with
    // `api.setLanguage()`. Resolving it in `getValue` is what puts it within
    // reach of everything that reads a path - a data-source url or param
    // (`/api/common/ref-codes/{__language}/{panel.el2}`), an expression, a
    // dynamic-text token - through the one lookup they all share.
    if (normalizedPath === '__language') {
      return this.getActiveLanguage();
    }
    const lookupPath = this.normalizeDataAliasPath(normalizedPath);
    if (!lookupPath) {
      return undefined;
    }
    const data = this._data();
    const nestedValue = get(data, lookupPath);
    if (nestedValue !== undefined) {
      return nestedValue;
    }
    if (Object.prototype.hasOwnProperty.call(data, lookupPath)) {
      return data[lookupPath];
    }
    return undefined;
  }

  getColumnValue(parentName: string, columnName: string, index: number): unknown {
    return this._data()[parentName][index][columnName] ?? null;
  }

  removeValue(name: string): void {
    this._data.update((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
    this.recomputeDirtyState();
  }

  isDirty(): boolean {
    const dirty = this.dirtyState();
    if (!this.dirtyStale || this.settlingInitialValues) {
      return dirty;
    }
    // Writes since the last flush: answer from the data as it is now. The signal itself
    // is written by the flush, never here, since this can run in a reactive context.
    return this.createComparableSnapshot(this._data()) !== this.baselineSnapshot;
  }

  markPristine(): void {
    this.endInitialSettling();
    this.captureBaselineFromCurrent();
  }

  private captureBaselineFromCurrent(): void {
    this.baselineStale = false;
    this.dirtyStale = false;
    this.baselineSnapshot = this.createComparableSnapshot(this._data());
    this.dirtyState.set(false);
  }

  private recomputeDirtyState(): void {
    if (this.settlingInitialValues) {
      this.baselineStale = true;
      this.dirtyState.set(false);
      this.restartSettlingTimer();
      return;
    }
    this.dirtyStale = true;
    if (!this.dirtyFlushTimer) {
      this.dirtyFlushTimer = setTimeout(() => this.flushDirtyState(), 0);
    }
  }

  private flushDirtyState(): void {
    this.dirtyFlushTimer = null;
    if (!this.dirtyStale) {
      return;
    }
    this.dirtyStale = false;
    if (this.settlingInitialValues) {
      return;
    }
    const snapshot = this.createComparableSnapshot(this._data());
    this.dirtyState.set(snapshot !== this.baselineSnapshot);
  }

  private createComparableSnapshot(value: unknown): string {
    const normalized = this.normalizeValueForDirty(value);
    return JSON.stringify(normalized);
  }

  private normalizeValueForDirty(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.normalizeValueForDirty(item));
    }
    if (value && typeof value === 'object') {
      const objectValue = value as Record<string, unknown>;
      const normalizedObject: Record<string, unknown> = {};
      Object.keys(objectValue)
        .filter((key) => !key.startsWith('__'))
        .sort((left, right) => left.localeCompare(right))
        .forEach((key) => {
          normalizedObject[key] = this.normalizeValueForDirty(objectValue[key]);
        });
      return normalizedObject;
    }
    return value;
  }

  private isSenderInteractionLocked(sender: unknown): boolean {
    if (!sender || typeof sender !== 'object') {
      return false;
    }
    const model = sender as Record<string, unknown>;
    if (Boolean(model['__pfInteractionLocked'])) {
      return true;
    }
    return Boolean(model['readOnly']) || Boolean(model['disabled']);
  }

  private renameObjectKeyDeepInternal(value: unknown, oldKey: string, newKey: string): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.renameObjectKeyDeepInternal(item, oldKey, newKey));
    }
    if (value && typeof value === 'object') {
      const source = value as Record<string, unknown>;
      const result: Record<string, unknown> = {};
      Object.keys(source).forEach((key) => {
        const targetKey = key === oldKey ? newKey : key;
        result[targetKey] = this.renameObjectKeyDeepInternal(source[key], oldKey, newKey);
      });
      return result;
    }
    return value;
  }

  private normalizeDataAliasPath(path: string): string {
    const normalized = String(path ?? '').trim();
    if (!normalized || normalized === 'data') {
      return '';
    }
    if (normalized.startsWith('data.')) {
      return normalized.slice('data.'.length);
    }
    if (normalized.startsWith('data[')) {
      return normalized.slice('data'.length);
    }
    return normalized;
  }

  private applyTabsRuntimeAliases(
    runtimeContext: Record<string, unknown>,
    dataSnapshot: Record<string, unknown>,
  ): void {
    const tabsState = get(dataSnapshot, '__tabs');
    if (!tabsState || typeof tabsState !== 'object' || Array.isArray(tabsState)) {
      return;
    }

    Object.entries(tabsState as Record<string, unknown>).forEach(([elementName, state]) => {
      if (!state || typeof state !== 'object' || Array.isArray(state)) {
        return;
      }

      const stateRecord = state as Record<string, unknown>;
      const rootValue = runtimeContext[elementName];
      const aliasTarget =
        rootValue && typeof rootValue === 'object' && !Array.isArray(rootValue)
          ? { ...(rootValue as Record<string, unknown>) }
          : {};

      aliasTarget['selectedTab'] = stateRecord['selectedTab'] ?? stateRecord['active'];
      aliasTarget['activeTab'] = stateRecord['activeTab'] ?? stateRecord['active'];
      aliasTarget['selectedTabItem'] = stateRecord['selectedTabItem'] ?? null;
      aliasTarget['selectedTabIndex'] = stateRecord['selectedTabIndex'] ?? -1;

      if (
        runtimeContext[elementName] === undefined ||
        (rootValue && typeof rootValue === 'object' && !Array.isArray(rootValue))
      ) {
        runtimeContext[elementName] = aliasTarget;
      }
    });
  }

  private applyProgressFlowRuntimeAliases(
    runtimeContext: Record<string, unknown>,
    dataSnapshot: Record<string, unknown>,
  ): void {
    const progressState = get(dataSnapshot, '__progressFlow');
    if (!progressState || typeof progressState !== 'object' || Array.isArray(progressState)) {
      return;
    }

    Object.entries(progressState as Record<string, unknown>).forEach(([elementName, state]) => {
      if (!state || typeof state !== 'object' || Array.isArray(state)) {
        return;
      }

      const stateRecord = state as Record<string, unknown>;
      const rootValue = runtimeContext[elementName];
      const aliasTarget =
        rootValue && typeof rootValue === 'object' && !Array.isArray(rootValue)
          ? { ...(rootValue as Record<string, unknown>) }
          : {};

      aliasTarget['selectedStep'] = stateRecord['selectedStep'] ?? stateRecord['active'];
      aliasTarget['activeStep'] = stateRecord['activeStep'] ?? stateRecord['active'];
      aliasTarget['selectedStepItem'] = stateRecord['selectedStepItem'] ?? null;
      aliasTarget['selectedStepIndex'] =
        stateRecord['selectedStepIndex'] ?? stateRecord['activeIndex'] ?? -1;

      if (
        runtimeContext[elementName] === undefined ||
        (rootValue && typeof rootValue === 'object' && !Array.isArray(rootValue))
      ) {
        runtimeContext[elementName] = aliasTarget;
      }
    });
  }
}
