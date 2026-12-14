import { inject, Injectable, signal } from '@angular/core';
import { IValidator } from '../interfaces/validator.interface';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { DataService } from './data.service';
import { ExpressionService } from './expression.service';
import { StructureService } from './structure.service';
import { ElementExecutionMode } from '../interfaces/structure.interface';
import { ValueChangeTrigger } from '../interfaces/event.interface';
import { filterOptionsByCondition } from '../utils/helpers/filter-options-by';
import { INgxViewBuilderValidationIssue } from './ngx-view-builder-api.types';
import { copyRecord } from '../utils/value-utils';
import {
  INgxViewBuilderValidatorTypeDescriptor,
  INgxViewBuilderValidatorTypeRegistration,
} from './validator.types';

export type {
  INgxViewBuilderValidatorContext,
  INgxViewBuilderValidatorTypeDescriptor,
  INgxViewBuilderValidatorTypeRegistration,
} from './validator.types';

const BUILT_IN_VALIDATOR_TYPES = new Set([
  'required',
  'minlength',
  'maxlength',
  'min',
  'max',
  'pattern',
  'email',
  'strictoptions',
  'custom',
]);

type RegisteredValidatorType = INgxViewBuilderValidatorTypeDescriptor &
  Pick<INgxViewBuilderValidatorTypeRegistration, 'isValid'>;

/** Which normally skipped elements a validation pass covers too. */
export interface IValidatorEvaluationScope {
  includeHidden?: boolean;
  includeDisabled?: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class ValidatorService {
  private validationDisplayEnabled = signal<boolean>(false);

  private validationTouchedElements = signal<Record<string, true>>({});

  /**
   * Fields that came back into view empty while errors were on for the whole form. A
   * required field that appears because of an answer elsewhere should not greet the
   * person in red: it keeps its error to itself until it is touched, its value changes
   * or the form is checked again.
   */
  private validationQuietElements = signal<Record<string, true>>({});

  /** Fields the last validation pass skipped because they or a container were hidden. */
  private readonly elementsSkippedWhileHidden = new Set<string>();

  private validationRenderVersion = signal<number>(0);

  private readonly ruleValidationErrors = new Map<string, string[]>();

  private readonly externalValidationErrors = new Map<string, string[]>();

  private readonly registeredValidatorTypes = new Map<string, RegisteredValidatorType>();

  private readonly registeredValidatorTypeDescriptors = signal<
    INgxViewBuilderValidatorTypeDescriptor[]
  >([]);

  private readonly warnedUnknownValidatorTypes = new Set<string>();

  private structureService = inject(StructureService);

  private dataService = inject(DataService);

  private expressionService = inject(ExpressionService);

  constructor() {
    this.dataService.onValueChanged.add((event) => {
      const element = this.resolveEventElement(event.sender, event.dataPath);
      const normalizedTrigger = String(event.trigger ?? 'change')
        .trim()
        .toLowerCase();
      this.releaseQuietElement(element, event.dataPath);
      if (normalizedTrigger === 'blur') {
        this.markElementValidationVisible(element, event.dataPath);
      }
      if (this.validationDisplayEnabled()) {
        this.scheduleAllValidators();
        return;
      }
      if (
        !this.shouldEvaluateForTrigger(
          event.trigger,
          element?.validationExecutionMode,
          element ?? undefined,
        )
      ) {
        return;
      }
      this.scheduleAllValidators();
    });
    // A value written by an `expression` never reaches `onValueChanged`: ExpressionService
    // calls `dataService.setValue()` directly, and only the user-interaction path
    // (onValueChanging / onClearValue) re-fires that event. Without this second
    // subscription a computed field is validated only as a side effect of some *other*
    // field being edited, against the value it held before the expression wrote, and its
    // errors stay hidden because nothing ever marks it touched - the user cannot blur a
    // field they never type into.
    this.dataService.onDataMutated.add((event) => {
      const element = this.resolveEventElement(event.sender, event.dataPath);
      if (!this.isExpressionDrivenElement(element)) {
        return;
      }
      this.markElementValidationVisible(element, event.dataPath);
      this.scheduleAllValidators();
    });
  }

  /** A field whose value the user cannot type: it is written by its own `expression`. */
  private isExpressionDrivenElement(element: ElementBaseModel | null | undefined): boolean {
    return String(element?.expression ?? '').trim().length > 0;
  }

  registerValidatorTypes(definitions: INgxViewBuilderValidatorTypeRegistration[]): void {
    if (!Array.isArray(definitions)) {
      return;
    }
    definitions.forEach((definition) => this.registerValidatorType(definition));
  }

  registerValidatorType(definition: INgxViewBuilderValidatorTypeRegistration): void {
    const type = this.normalizeValidatorType(definition?.type);
    if (!type || typeof definition?.isValid !== 'function') {
      return;
    }
    if (BUILT_IN_VALIDATOR_TYPES.has(type)) {
      console.warn(
        `[NgxViewBuilder] Validator type "${type}" is built in and cannot be replaced. Use a different type name.`,
      );
      return;
    }
    this.registeredValidatorTypes.set(type, {
      type,
      label: String(definition.label ?? '').trim() || String(definition.type ?? '').trim(),
      defaultMessage: String(definition.defaultMessage ?? '').trim(),
      hasValue: Boolean(definition.hasValue),
      valueLabel: String(definition.valueLabel ?? '').trim(),
      valuePlaceholder: String(definition.valuePlaceholder ?? '').trim(),
      appliesTo: this.normalizeValidatorAppliesTo(definition.appliesTo),
      validateEmpty: Boolean(definition.validateEmpty),
      isValid: definition.isValid,
    });
    this.warnedUnknownValidatorTypes.delete(type);
    this.publishRegisteredValidatorTypes();
  }

  getRegisteredValidatorTypes(): INgxViewBuilderValidatorTypeDescriptor[] {
    return this.registeredValidatorTypeDescriptors();
  }

  getRegisteredValidatorType(type: string): INgxViewBuilderValidatorTypeDescriptor | null {
    return this.registeredValidatorTypes.get(this.normalizeValidatorType(type)) ?? null;
  }

  isBuiltInValidatorType(type: string): boolean {
    return BUILT_IN_VALIDATOR_TYPES.has(this.normalizeValidatorType(type));
  }

  hasValidatorType(type: string): boolean {
    const normalized = this.normalizeValidatorType(type);
    return (
      BUILT_IN_VALIDATOR_TYPES.has(normalized) || this.registeredValidatorTypes.has(normalized)
    );
  }

  clearRegisteredValidatorTypes(): void {
    this.registeredValidatorTypes.clear();
    this.publishRegisteredValidatorTypes();
  }

  setValidationDisplayEnabled(enabled: boolean): void {
    const isEnabled = Boolean(enabled);
    this.validationDisplayEnabled.set(isEnabled);
    this.validationQuietElements.set({});
    if (!isEnabled) {
      this.validationTouchedElements.set({});
    }
  }

  isValidationDisplayEnabled(): boolean {
    return this.validationDisplayEnabled();
  }

  isElementValidationVisible(element: ElementBaseModel | null | undefined): boolean {
    if (!element) {
      return false;
    }
    const key = this.resolveElementValidationKey(element, element.dataPath);
    if (key && Object.hasOwn(this.validationQuietElements(), key)) {
      return false;
    }
    if (this.validationDisplayEnabled()) {
      return true;
    }
    if (!key) {
      return false;
    }
    return Boolean(this.validationTouchedElements()[key]);
  }

  /**
   * True while a field that came back into view empty holds its error back. `key` is the
   * element's data path, or its name when it has none.
   */
  isValidationQuiet(key: string | null | undefined): boolean {
    const normalized = String(key ?? '').trim();
    return normalized.length > 0 && Object.hasOwn(this.validationQuietElements(), normalized);
  }

  /**
   * Hidden itself, or inside a hidden panel or page. Containers do not copy `hidden` to
   * their children, so the view marks those with `__pfAncestorHidden`; rows of a
   * repeater reach their repeater through `parentElement`.
   */
  isElementHiddenInView(element: ElementBaseModel | null | undefined): boolean {
    let current: ElementBaseModel | null | undefined = element;
    for (let depth = 0; current && depth < 64; depth++) {
      if (current.hidden || (current as Record<string, unknown>)['__pfAncestorHidden'] === true) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  async handleElementBlur(element: ElementBaseModel | null | undefined): Promise<void> {
    if (!element) {
      return;
    }
    this.markElementValidationVisible(element, element.dataPath);
    if (this.validationDisplayEnabled()) {
      await this.evaluateAllValidators();
      return;
    }
    if (this.shouldEvaluateForTrigger('blur', element.validationExecutionMode, element)) {
      await this.evaluateAllValidators();
      return;
    }
    await this.evaluateValidators(element);
  }

  getValidationRenderVersion(): number {
    return this.validationRenderVersion();
  }

  private validationScheduled = false;

  /**
   * Validates the whole form once for a burst of value changes. Every value an
   * expression writes fires onDataMutated, and on a large form hundreds of them land in
   * a row; re-running every validator for each one froze the preview for seconds.
   */
  private scheduleAllValidators(): void {
    if (this.validationScheduled) {
      return;
    }
    this.validationScheduled = true;
    setTimeout(() => {
      this.validationScheduled = false;
      void this.evaluateAllValidators();
    }, 0);
  }

  /**
   * Hidden and disabled elements are skipped unless `scope` asks for them. Validation
   * API calls with includeHidden / includeDisabled use that; the view never does, so a
   * caller that includes them must evaluate again without `scope` afterwards.
   */
  async evaluateAllValidators(scope?: IValidatorEvaluationScope): Promise<void> {
    const elements = Object.values(this.structureService.flatModelMap ?? {});
    await Promise.all(
      elements.map((element) => this.evaluateValidators(element as ElementBaseModel, scope)),
    );
  }

  async validateForm(): Promise<boolean> {
    this.setValidationDisplayEnabled(true);
    await this.evaluateAllValidators();
    return !this.hasValidationErrors();
  }

  hasValidationErrors(): boolean {
    const elements = Object.values(this.structureService.flatModelMap ?? {});
    return elements.some((element) => {
      const model = element as ElementBaseModel;
      return Array.isArray(model?.errors) && model.errors.length > 0;
    });
  }

  getValidationIssues(): INgxViewBuilderValidationIssue[] {
    const elements = Object.values(this.structureService.flatModelMap ?? {});
    return elements
      .map((element) => element as ElementBaseModel)
      .filter((model) => Array.isArray(model?.errors) && model.errors.length > 0)
      .map((model) => ({
        elementName: String(model.name ?? ''),
        dataPath: String(model.dataPath ?? ''),
        errors: [...model.errors],
      }));
  }

  setExternalElementErrors(
    element: ElementBaseModel | null | undefined,
    errors: string | readonly string[] | null | undefined,
  ): void {
    const key = this.resolveElementValidationKey(element, element?.dataPath);

    if (!element || !key) {
      return;
    }

    const nextErrors = this.normalizeExternalErrors(errors);

    if (nextErrors.length > 0) {
      this.externalValidationErrors.set(key, nextErrors);
      this.markElementValidationVisible(element, element.dataPath);
    } else {
      this.externalValidationErrors.delete(key);
    }

    this.applyMergedElementErrors(element);
  }

  clearExternalElementErrors(element: ElementBaseModel | null | undefined): void {
    this.setExternalElementErrors(element, []);
  }

  async evaluateValidators(
    element: ElementBaseModel,
    scope?: IValidatorEvaluationScope,
  ): Promise<void> {
    if (!element) {
      return;
    }
    if (!this.isDataPathMaterialized(element?.dataPath)) {
      this.setRuleElementErrors(element, []);
      return;
    }
    const key = this.resolveElementValidationKey(element, element.dataPath);
    const hiddenInView = this.isElementHiddenInView(element);
    if ((hiddenInView && !scope?.includeHidden) || (element.disabled && !scope?.includeDisabled)) {
      if (hiddenInView && key) {
        this.elementsSkippedWhileHidden.add(key);
      }
      this.setRuleElementErrors(element, []);
      return;
    }
    const value = this.getElementValue(element);
    if (key && !hiddenInView && this.elementsSkippedWhileHidden.delete(key)) {
      this.quietElementThatAppeared(key, value);
    }
    const errors: string[] = [];
    if (element.required && this.isEmptyValue(value)) {
      errors.push(this.resolveRequiredMessage(element));
    }
    const explicitValidators = Array.isArray(element.validators) ? [...element.validators] : [];
    const validatorsToEvaluate = [
      ...this.resolveImplicitValidators(element, explicitValidators),
      ...explicitValidators,
    ];
    if (this.shouldApplyImplicitStrictOptions(element, explicitValidators)) {
      validatorsToEvaluate.unshift({ type: 'strictOptions' });
    }
    if (validatorsToEvaluate.length > 0) {
      // Built only here: the context copies the whole data, and validating a large form
      // did that for every element although most have no validator to read it.
      const context = this.createValidationContext(element, value, this.dataService.getData());
      for (const rawValidator of validatorsToEvaluate) {
        if (!rawValidator || typeof rawValidator !== 'object') {
          continue;
        }
        const validator = rawValidator as IValidator;
        const shouldApply = await this.shouldApplyValidator(validator, element, context);
        if (!shouldApply) {
          continue;
        }
        const result = await this.evaluateSingleValidator(validator, element, value, context);
        if (!result.valid) {
          errors.push(result.message);
        }
      }
    }
    this.setRuleElementErrors(element, Array.from(new Set(errors)));
  }

  private createValidationContext(
    element: ElementBaseModel,
    value: unknown,
    data: Record<string, unknown>,
  ): Record<string, unknown> {
    const elementName = String(element?.name ?? '').trim();
    const context: Record<string, unknown> = {
      ...(data ?? {}),
      value,
    };
    if (elementName) {
      context[elementName] = value;
    }
    return context;
  }

  private async shouldApplyValidator(
    validator: IValidator,
    element: ElementBaseModel,
    context: Record<string, unknown>,
  ): Promise<boolean> {
    const applyIf = String(validator?.applyIf ?? '').trim();
    if (!applyIf) {
      return true;
    }
    try {
      const result = await this.expressionService.runPropertyCondition(context, applyIf, element);
      return Boolean(result);
    } catch {
      return false;
    }
  }

  private async evaluateSingleValidator(
    validator: IValidator,
    element: ElementBaseModel,
    value: unknown,
    context: Record<string, unknown>,
  ): Promise<{
    valid: boolean;

    message: string;
  }> {
    const type = this.normalizeValidatorType(validator?.type);
    if (type === 'required') {
      const valid = !this.isEmptyValue(value);
      return this.createValidationResult(
        valid,
        String(validator.message ?? '').trim() || this.resolveRequiredMessage(element),
        element,
      );
    }
    if (type === 'minlength') {
      const minLength = this.toNumber(validator?.value);
      if (minLength === null || this.isEmptyValue(value)) {
        return { valid: true, message: '' };
      }
      const valid = String(value ?? '').length >= minLength;
      return this.createValidationResult(
        valid,
        validator.message || `Minimum length: ${minLength}.`,
        element,
      );
    }
    if (type === 'maxlength') {
      const maxLength = this.toNumber(validator?.value);
      if (maxLength === null || this.isEmptyValue(value)) {
        return { valid: true, message: '' };
      }
      const valid = String(value ?? '').length <= maxLength;
      return this.createValidationResult(
        valid,
        validator.message || `Maximum length: ${maxLength}.`,
        element,
      );
    }
    if (type === 'pattern') {
      const pattern = String(validator?.value ?? '').trim();
      if (!pattern || this.isEmptyValue(value)) {
        return { valid: true, message: '' };
      }
      try {
        const regex = new RegExp(pattern);
        const valid = regex.test(String(value ?? ''));
        return this.createValidationResult(
          valid,
          validator.message || 'Value does not match the pattern.',
          element,
        );
      } catch {
        return this.createValidationResult(
          false,
          validator.message || 'Invalid regex pattern.',
          element,
        );
      }
    }
    if (type === 'min') {
      const min = this.toNumber(validator?.value);
      const numericValue = this.toNumber(value);
      if (min === null || numericValue === null) {
        return { valid: true, message: '' };
      }
      const valid = numericValue >= min;
      return this.createValidationResult(
        valid,
        validator.message || `Value must be >= ${min}.`,
        element,
      );
    }
    if (type === 'max') {
      const max = this.toNumber(validator?.value);
      const numericValue = this.toNumber(value);
      if (max === null || numericValue === null) {
        return { valid: true, message: '' };
      }
      const valid = numericValue <= max;
      return this.createValidationResult(
        valid,
        validator.message || `Value must be <= ${max}.`,
        element,
      );
    }
    if (type === 'email') {
      if (this.isEmptyValue(value)) {
        return { valid: true, message: '' };
      }
      const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? ''));
      return this.createValidationResult(
        valid,
        validator.message || 'Invalid email format.',
        element,
      );
    }
    if (type === 'strictoptions') {
      if (this.isEmptyValue(value)) {
        return { valid: true, message: '' };
      }
      const invalidValues = this.findInvalidStrictOptionValues(element, value);
      const valid = invalidValues.length === 0;
      return this.createValidationResult(
        valid,
        validator.message ||
          (Array.isArray(value)
            ? 'Some selected values are not in the available options list.'
            : 'Value must be one of the available options.'),
        element,
      );
    }
    const registeredType = this.registeredValidatorTypes.get(type);
    if (registeredType) {
      if (!registeredType.validateEmpty && this.isEmptyValue(value)) {
        return { valid: true, message: '' };
      }
      const fallbackMessage =
        validator.message || registeredType.defaultMessage || 'Invalid value.';
      try {
        const isValid = await registeredType.isValid({
          value,
          validatorValue: validator?.value,
          validator,
          element,
          data: this.dataService.getData(),
        });
        return this.createValidationResult(Boolean(isValid), fallbackMessage, element);
      } catch (error) {
        console.error(
          `[NgxViewBuilder] Validator type "${registeredType.type}" threw an error.`,
          error,
        );
        return this.createValidationResult(false, fallbackMessage, element);
      }
    }
    const customCondition = String(validator?.condition ?? '').trim();
    if (!customCondition) {
      this.warnUnknownValidatorType(type);
      return { valid: true, message: '' };
    }
    try {
      const result = await this.expressionService.runPropertyCondition(
        context,
        customCondition,
        element,
      );
      const isError = Boolean(result);
      return this.createValidationResult(
        !isError,
        validator.message || 'Invalid value.',
        element,
      );
    } catch {
      return this.createValidationResult(
        false,
        validator.message || 'Invalid value.',
        element,
      );
    }
  }

  private getElementValue(element: ElementBaseModel): unknown {
    if (!element?.dataPath) {
      return element?.value;
    }
    const dataValue = this.dataService.getValue(element.dataPath);
    return dataValue === undefined ? element.value : dataValue;
  }

  private isEmptyValue(value: unknown): boolean {
    if (value === null || value === undefined) {
      return true;
    }
    if (typeof value === 'string') {
      return value.trim().length === 0;
    }
    if (Array.isArray(value)) {
      return value.length === 0;
    }
    if (typeof value === 'number') {
      return Number.isNaN(value);
    }
    if (typeof value === 'object') {
      return Object.keys(value as Record<string, unknown>).length === 0;
    }
    return false;
  }
  private resolveRequiredMessage(element: ElementBaseModel | null | undefined): string {
    const customMessage = String(element?.requiredMessage ?? '').trim();
    return this.resolveValidationMessagePlaceholders(
      customMessage || 'This field is required.',
      element,
    );
  }

  private createValidationResult(
    valid: boolean,
    message: string,
    element: ElementBaseModel | null | undefined,
  ): { valid: boolean; message: string } {
    return {
      valid,
      message: this.resolveValidationMessagePlaceholders(message, element),
    };
  }

  private resolveValidationMessagePlaceholders(
    message: string,
    element: ElementBaseModel | null | undefined,
  ): string {
    const normalizedMessage = String(message ?? '');
    if (!normalizedMessage.includes('{')) {
      return normalizedMessage.trim();
    }
    return normalizedMessage
      .replace(/\{([^}]+)\}/g, (_match, token: string) => {
        const value = this.resolveValidationTokenValue(token, element);
        return value ?? String(token ?? '').trim();
      })
      .trim();
  }

  private resolveValidationTokenValue(
    token: string,
    element: ElementBaseModel | null | undefined,
  ): string | null {
    const normalizedToken = String(token ?? '').trim();
    if (!normalizedToken) {
      return null;
    }
    const resolvedExpressionValue = this.expressionService.evaluateInlineExpression(
      `{${normalizedToken}}`,
      element,
    );
    const renderedExpressionValue = this.stringifyValidationMessageValue(resolvedExpressionValue);
    if (renderedExpressionValue !== null) {
      return renderedExpressionValue;
    }
    const contextualToken = element
      ? String(this.expressionService.applyContextToExpression(normalizedToken, element)).trim()
      : normalizedToken;
    const targetElement =
      this.resolveValidationMessageElement(contextualToken) ??
      this.resolveValidationMessageElement(normalizedToken);
    if (!targetElement) {
      return null;
    }
    return this.stringifyValidationMessageValue(this.getElementValue(targetElement));
  }

  private resolveValidationMessageElement(target: string): ElementBaseModel | null {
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
    return previewElement ?? null;
  }

  private stringifyValidationMessageValue(value: unknown): string | null {
    if (value === null || value === undefined) {
      return null;
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
      return String(value);
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (Array.isArray(value)) {
      return value
        .map((item) => this.stringifyValidationMessageValue(item))
        .filter((item): item is string => item !== null)
        .join(', ');
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  private setElementErrors(element: ElementBaseModel, errors: string[]): void {
    const nextErrors = Array.isArray(errors) ? [...errors] : [];
    const currentErrors = Array.isArray(element?.errors) ? element.errors : [];
    if (
      currentErrors.length === nextErrors.length &&
      currentErrors.every((error, index) => error === nextErrors[index])
    ) {
      element.errors = nextErrors;
      return;
    }
    element.errors = nextErrors;
    this.validationRenderVersion.update((value) => value + 1);
  }

  private setRuleElementErrors(element: ElementBaseModel, errors: string[]): void {
    const key = this.resolveElementValidationKey(element, element?.dataPath);

    if (!key) {
      this.setElementErrors(element, errors);
      return;
    }

    const nextErrors = this.normalizeExternalErrors(errors);

    if (nextErrors.length > 0) {
      this.ruleValidationErrors.set(key, nextErrors);
    } else {
      this.ruleValidationErrors.delete(key);
    }

    this.applyMergedElementErrors(element);
  }

  private applyMergedElementErrors(element: ElementBaseModel): void {
    const key = this.resolveElementValidationKey(element, element?.dataPath);

    if (!key) {
      this.setElementErrors(element, []);
      return;
    }

    this.setElementErrors(element, [
      ...this.getStoredErrors(this.ruleValidationErrors, key),
      ...this.getStoredErrors(this.externalValidationErrors, key),
    ]);
  }

  private getStoredErrors(source: Map<string, string[]>, key: string): string[] {
    const errors = source.get(key);
    return Array.isArray(errors) ? [...errors] : [];
  }

  private normalizeExternalErrors(
    errors: string | readonly string[] | null | undefined,
  ): string[] {
    const values = Array.isArray(errors) ? errors : errors ? [errors] : [];
    const normalized = values
      .map((error) => String(error ?? '').trim())
      .filter(Boolean);

    return Array.from(new Set(normalized));
  }

  private toNumber(value: unknown): number | null {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : null;
    }
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return null;
    }
    const directParsed = Number(normalized);
    if (Number.isFinite(directParsed)) {
      return directParsed;
    }
    const compact = normalized.replace(/\s+/g, '');
    if (!compact) {
      return null;
    }
    const commaParsed = Number(compact.replace(',', '.'));
    if (Number.isFinite(commaParsed)) {
      return commaParsed;
    }
    return this.parseGroupedNumber(compact);
  }

  private parseGroupedNumber(value: string): number | null {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return null;
    }
    const sign = normalized.startsWith('-') ? '-' : normalized.startsWith('+') ? '+' : '';
    const unsigned = sign ? normalized.slice(1) : normalized;
    if (!/^[0-9.,]+$/.test(unsigned)) {
      return null;
    }
    const lastComma = unsigned.lastIndexOf(',');
    const lastDot = unsigned.lastIndexOf('.');
    const lastSeparatorIndex = Math.max(lastComma, lastDot);
    if (lastSeparatorIndex < 0) {
      const plain = Number(`${sign}${unsigned}`);
      return Number.isFinite(plain) ? plain : null;
    }
    const integerPart = unsigned.slice(0, lastSeparatorIndex).replace(/[.,]/g, '');
    const fractionPart = unsigned.slice(lastSeparatorIndex + 1).replace(/[.,]/g, '');
    const normalizedNumber = `${sign}${integerPart || '0'}${fractionPart ? `.${fractionPart}` : ''}`;
    const parsed = Number(normalizedNumber);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private normalizeValidatorType(value: unknown): string {
    return String(value ?? 'custom')
      .trim()
      .toLowerCase();
  }

  private normalizeValidatorAppliesTo(appliesTo: string[] | undefined): string[] {
    if (!Array.isArray(appliesTo)) {
      return [];
    }
    return appliesTo
      .map((item) =>
        String(item ?? '')
          .trim()
          .toLowerCase(),
      )
      .filter((item) => item.length > 0);
  }

  private publishRegisteredValidatorTypes(): void {
    const descriptors = Array.from(this.registeredValidatorTypes.values()).map((entry) => ({
      type: entry.type,
      label: entry.label,
      defaultMessage: entry.defaultMessage,
      hasValue: entry.hasValue,
      valueLabel: entry.valueLabel,
      valuePlaceholder: entry.valuePlaceholder,
      appliesTo: [...entry.appliesTo],
      validateEmpty: entry.validateEmpty,
    }));
    descriptors.sort((a, b) => a.label.localeCompare(b.label));
    this.registeredValidatorTypeDescriptors.set(descriptors);
  }

  private warnUnknownValidatorType(type: string): void {
    const normalized = this.normalizeValidatorType(type);
    if (BUILT_IN_VALIDATOR_TYPES.has(normalized) || this.warnedUnknownValidatorTypes.has(normalized)) {
      return;
    }
    this.warnedUnknownValidatorTypes.add(normalized);
    console.warn(
      `[NgxViewBuilder] Validator type "${normalized}" is not registered in this application, so the rule is skipped. ` +
        'Register it with the API service (registerValidatorTypes) before rendering views that use it.',
    );
  }

  private resolveImplicitValidators(
    element: ElementBaseModel,
    validators: unknown[],
  ): IValidator[] {
    const implicit: IValidator[] = [];
    const explicitTypes = new Set(
      validators
        .filter((validator) => validator && typeof validator === 'object')
        .map((validator) => this.normalizeValidatorType((validator as IValidator).type)),
    );
    const type = String(element?.type ?? '')
      .trim()
      .toLowerCase();
    if (type === 'number') {
      const minValue = this.toNumber((element as Record<string, unknown>)['min']);
      if (minValue !== null && !explicitTypes.has('min')) {
        implicit.push({ type: 'min', value: minValue });
      }
      const maxValue = this.toNumber((element as Record<string, unknown>)['max']);
      if (maxValue !== null && !explicitTypes.has('max')) {
        implicit.push({ type: 'max', value: maxValue });
      }
    }
    return implicit;
  }

  private shouldApplyImplicitStrictOptions(
    element: ElementBaseModel,
    validators: unknown[],
  ): boolean {
    if (!this.supportsStrictOptions(element)) {
      return false;
    }
    if ((element as Record<string, unknown>)['strictOptions'] === false) {
      return false;
    }
    return !validators.some((validator) => {
      if (!validator || typeof validator !== 'object') {
        return false;
      }
      return this.normalizeValidatorType((validator as IValidator).type) === 'strictoptions';
    });
  }

  private supportsStrictOptions(element: ElementBaseModel): boolean {
    const type = String(element?.type ?? '')
      .trim()
      .toLowerCase();
    return (
      (type === 'select' ||
        type === 'multiselect' ||
        type === 'radio' ||
        type === 'selectbutton' ||
        type === 'checkbox') &&
      Array.isArray((element as Record<string, unknown>)['options'])
    );
  }

  private findInvalidStrictOptionValues(element: ElementBaseModel, value: unknown): unknown[] {
    const allowedValues = this.resolveStrictOptionValues(element);
    const values = Array.isArray(value) ? [...value] : [value];
    return values.filter(
      (candidate) => !allowedValues.some((allowed) => this.isSameOptionValue(allowed, candidate)),
    );
  }

  private resolveStrictOptionValues(element: ElementBaseModel): unknown[] {
    const rawOptions = Array.isArray((element as Record<string, unknown>)['options'])
      ? ([...((element as Record<string, unknown>)['options'] as unknown[])] as Record<
          string,
          unknown
        >[])
      : [];
    return this.collectStrictOptionValues(element, rawOptions);
  }

  private collectStrictOptionValues(
    element: ElementBaseModel,
    options: Record<string, unknown>[],
  ): unknown[] {
    const values: unknown[] = [];
    options.forEach((option) => {
      const groupItems = Array.isArray(option?.['items'])
        ? (option['items'] as Record<string, unknown>[])
        : null;
      if (groupItems) {
        values.push(...this.collectStrictOptionValues(element, groupItems));
        return;
      }
      if (
        !this.passesStrictOptionFilters(element, option) ||
        !this.isStrictOptionVisible(element, option)
      ) {
        return;
      }
      values.push(option['value']);
    });
    return values;
  }

  private passesStrictOptionFilters(
    element: ElementBaseModel,
    option: Record<string, unknown>,
  ): boolean {
    const dataSource = ((element as Record<string, unknown>)['dataSource'] ?? null) as Record<
      string,
      unknown
    > | null;
    const filterExpression =
      String((element as Record<string, unknown>)['filterOptionsBy'] ?? '').trim() ||
      String(dataSource?.['filterOptionsBy'] ?? '').trim();
    const filterIfEqual = String(
      (element as Record<string, unknown>)['filterIfEqual'] ?? '',
    ).trim();
    const filterIfNotEqual = String(
      (element as Record<string, unknown>)['filterIfNotEqual'] ?? '',
    ).trim();
    if (!filterExpression && !filterIfEqual && !filterIfNotEqual) {
      return true;
    }
    const context = (this.dataService.getData() ?? {}) as Record<string, unknown>;
    const filtered = filterOptionsByCondition([option], filterExpression, context, {
      valuePath: 'value',
      filterIfEqual,
      filterIfNotEqual,
    });
    return filtered.length > 0;
  }

  private isStrictOptionVisible(
    element: ElementBaseModel,
    option: Record<string, unknown>,
  ): boolean {
    const rawCondition = String(option?.['visibleIf'] ?? '').trim();
    if (!rawCondition) {
      return true;
    }
    try {
      const condition = this.expressionService.applyContextToExpression(
        rawCondition.replace(/{/g, '').replace(/}/g, '').trim(),
        element,
      );
      if (!condition) {
        return true;
      }
      return Boolean(
        this.expressionService.runPropertyConditionSync(this.dataService.getData(), condition),
      );
    } catch {
      return true;
    }
  }

  private isSameOptionValue(left: unknown, right: unknown): boolean {
    if (left === right) {
      return true;
    }
    if (left === null || left === undefined || right === null || right === undefined) {
      return false;
    }
    if (typeof left === 'object' || typeof right === 'object') {
      try {
        return JSON.stringify(left) === JSON.stringify(right);
      } catch {
        return false;
      }
    }
    return String(left) === String(right);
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

  /** A field back in view with nothing in it waits for the person before showing errors. */
  private quietElementThatAppeared(key: string, value: unknown): void {
    if (
      !this.validationDisplayEnabled() ||
      this.validationTouchedElements()[key] ||
      !this.isEmptyValue(value)
    ) {
      return;
    }
    this.validationQuietElements.update((current) => ({ ...current, [key]: true }));
  }

  private releaseQuietElement(
    element: ElementBaseModel | null | undefined,
    dataPath: string | undefined,
  ): void {
    const key = this.resolveElementValidationKey(element, dataPath);
    if (!key || !Object.hasOwn(this.validationQuietElements(), key)) {
      return;
    }
    this.validationQuietElements.update((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  private markElementValidationVisible(
    element: ElementBaseModel | null | undefined,
    dataPath: string | undefined,
  ): void {
    const key = this.resolveElementValidationKey(element, dataPath);
    if (!key) {
      return;
    }
    this.releaseQuietElement(element, dataPath);
    this.validationTouchedElements.update((current) => {
      if (current[key]) {
        return current;
      }
      // Every expression field is marked on its first write, thousands on a large form;
      // `copyRecord` keeps that copy native. Assigning `__proto__` would not add a key.
      if (key === '__proto__') {
        return { ...current, [key]: true };
      }
      const next = copyRecord(current);
      next[key] = true;
      return next;
    });
  }

  private resolveElementValidationKey(
    element: ElementBaseModel | null | undefined,
    dataPath: string | undefined,
  ): string | null {
    const normalizedPath = String(dataPath ?? element?.dataPath ?? '').trim();
    if (normalizedPath) {
      return normalizedPath;
    }
    const normalizedName = String(element?.name ?? '').trim();
    return normalizedName || null;
  }

  private shouldEvaluateForTrigger(
    trigger: ValueChangeTrigger | string | undefined,
    mode?: ElementExecutionMode,
    element?: ElementBaseModel,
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

  private isHighFrequencyInput(element?: ElementBaseModel): boolean {
    const type = String(element?.type ?? '')
      .trim()
      .toLowerCase();
    return type === 'text' || type === 'number' || type === 'textarea';
  }

  private isDataPathMaterialized(dataPath?: string): boolean {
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
}
