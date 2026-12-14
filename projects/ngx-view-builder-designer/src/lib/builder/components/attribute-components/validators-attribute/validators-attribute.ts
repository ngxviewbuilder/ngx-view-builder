import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { IValidator } from '@ngxviewbuilder/runtime';
import { StructureService } from '@ngxviewbuilder/runtime';
import { ValidatorService } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { NativeCodeEditor } from '../../native-code-editor/native-code-editor';
import { NvbExpressionBuilder } from '../../expression-builder/expression-builder';
import { parseExpression } from '../../expression-builder/expression-builder.model';

import { FloatingDialogDirective } from '../../../directives/floating-dialog.directive';
type ValidatorEditorMode = 'code' | 'builder';

interface IValidatorTypeOption {
  value: string;
  label: string;
}

@Component({
  selector: 'validators-attribute',
  imports: [FloatingDialogDirective, 
    NvbSelect,
    FormsModule,
    UiTranslatePipe,
    NvbIcon,
    NativeCodeEditor,
    NvbExpressionBuilder,
  ],
  templateUrl: './validators-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './validators-attribute.scss',
})
export class ValidatorsAttribute implements OnInit {
  /** Test ids: `builder-validators-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('validators');

  property = input.required<PropertyModel>();

  elementType = input<string>('');

  onValueChange = output<PropertyModel>();

  validators = signal<IValidator[]>([]);

  editingValidatorIndex = signal<number | null>(null);

  allElementPaths = signal<string[]>([]);

  activeEditorMode = signal<ValidatorEditorMode>('code');


  private readonly builtInValidatorTypeOptions: IValidatorTypeOption[] = [
    { value: 'required', label: 'required' },
    { value: 'minlength', label: 'minLength' },
    { value: 'maxlength', label: 'maxLength' },
    { value: 'min', label: 'min' },
    { value: 'max', label: 'max' },
    { value: 'pattern', label: 'pattern' },
    { value: 'email', label: 'email' },
    { value: 'strictoptions', label: 'strictOptions' },
    { value: 'custom', label: 'custom' },
  ];

  readonly validatorTypeOptions = computed<IValidatorTypeOption[]>(() => {
    const elementType = String(this.elementType() ?? '')
      .trim()
      .toLowerCase();
    const registered = this.validatorService
      .getRegisteredValidatorTypes()
      .filter(
        (descriptor) =>
          descriptor.appliesTo.length === 0 ||
          (!!elementType && descriptor.appliesTo.includes(elementType)),
      )
      .map((descriptor) => ({ value: descriptor.type, label: descriptor.label }));
    return [...this.builtInValidatorTypeOptions, ...registered];
  });

  private structureService = inject(StructureService);

  private validatorService = inject(ValidatorService);

  constructor() {
    effect(() => {
      this.loadValidators();
      this.loadAllElementPaths();
    });
  }

  ngOnInit(): void {
    this.loadValidators();
    this.loadAllElementPaths();
  }

  addValidator(): void {
    const next = [...this.validators(), this.createDefaultValidator()];
    this.validators.set(next);
    this.editingValidatorIndex.set(next.length - 1);
    this.emitChanges();
  }

  removeValidator(index: number): void {
    const next = [...this.validators()];
    next.splice(index, 1);
    this.validators.set(next);
    if (this.editingValidatorIndex() === index) {
      this.editingValidatorIndex.set(null);
    }
    this.emitChanges();
  }

  openValidatorEditor(index: number): void {
    if (index < 0 || index >= this.validators().length) {
      return;
    }
    this.editingValidatorIndex.set(index);
    // Start in the visual builder whenever it can show the condition.
    this.activeEditorMode.set(
      parseExpression(String(this.validators()[index]?.condition ?? ''), 'condition')
        ? 'builder'
        : 'code',
    );
  }

  closeValidatorEditor(): void {
    this.editingValidatorIndex.set(null);
  }

  isValidatorExpanded(index: number): boolean {
    return this.editingValidatorIndex() === index;
  }

  onValidatorTypeChange(validator: IValidator): void {
    const type = this.normalizeType(validator?.type);
    validator.type = type;
    if (!this.isCustomField(validator)) {
      validator.condition = '';
    }
    if (!this.hasValueField(validator)) {
      validator.value = '';
    }
    const registeredType = this.validatorService.getRegisteredValidatorType(type);
    if (registeredType?.defaultMessage && !String(validator.message ?? '').trim()) {
      validator.message = registeredType.defaultMessage;
    }
    this.emitChanges();
  }

  validatorTypeOptionsFor(validator: IValidator): IValidatorTypeOption[] {
    const options = this.validatorTypeOptions();
    const type = this.normalizeType(validator?.type);
    if (options.some((option) => option.value === type)) {
      return options;
    }
    return [...options, { value: type, label: `${type} (not registered)` }];
  }

  onValidatorChanged(): void {
    this.emitChanges();
  }

  hasValueField(validator: IValidator): boolean {
    const type = this.normalizeType(validator?.type);
    if (
      type === 'minlength' ||
      type === 'maxlength' ||
      type === 'min' ||
      type === 'max' ||
      type === 'pattern'
    ) {
      return true;
    }
    return Boolean(this.validatorService.getRegisteredValidatorType(type)?.hasValue);
  }

  isPatternField(validator: IValidator): boolean {
    return this.normalizeType(validator?.type) === 'pattern';
  }

  isCustomField(validator: IValidator): boolean {
    const type = this.normalizeType(validator?.type);
    return type === 'custom' || !this.validatorService.hasValidatorType(type);
  }

  resolveValueLabel(validator: IValidator): string {
    const type = this.normalizeType(validator?.type);
    return this.validatorService.getRegisteredValidatorType(type)?.valueLabel ?? '';
  }

  resolveValuePlaceholder(validator: IValidator): string {
    if (this.isPatternField(validator)) {
      return '^[0-9]{4}$';
    }
    const type = this.normalizeType(validator?.type);
    return this.validatorService.getRegisteredValidatorType(type)?.valuePlaceholder || '10';
  }

  resolveValidatorTypeLabel(validator: IValidator): string {
    const type = this.normalizeType(validator?.type);
    return this.validatorTypeOptions().find((option) => option.value === type)?.label ?? type;
  }

  resolveValidatorSummary(validator: IValidator): string {
    if (this.isCustomField(validator)) {
      return String(validator.condition ?? '').trim() || 'custom';
    }
    if (this.hasValueField(validator)) {
      const value = String(validator.value ?? '').trim();
      return value
        ? `${this.resolveValidatorTypeLabel(validator)}: ${value}`
        : this.resolveValidatorTypeLabel(validator);
    }
    return this.resolveValidatorTypeLabel(validator);
  }

  resolveValidatorMessage(validator: IValidator): string {
    return String(validator.message ?? '').trim() || 'No error message';
  }

  setValidatorCondition(validator: IValidator, value: string): void {
    const nextValue = String(value ?? '');
    if (String(validator.condition ?? '') === nextValue) {
      return;
    }
    validator.condition = nextValue;
    this.onValidatorChanged();
  }

  setConditionEditorMode(mode: ValidatorEditorMode): void {
    this.activeEditorMode.set(mode);
  }

  getValidatorConditionCompletions(): string[] {
    return Array.from(
      new Set([
        '{value} == null',
        '{value} == ""',
        '{value} == null || {value} == ""',
        '{value} != null && {value} != ""',
        '{row.status} == "active"',
        '{panel.index} == 0',
        ...this.allElementPaths().map((path) => `{${path}}`),
      ]),
    ).sort();
  }

  private loadValidators(): void {
    const raw = this.property().value;
    const list = this.normalizeValidators(raw);
    this.validators.set(list);
  }

  private normalizeValidators(raw: unknown): IValidator[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw.map((item) => {
      const value = item as Record<string, unknown>;
      const type = this.normalizeType(value?.['type']);
      const condition = String(value?.['condition'] ?? '').trim();
      const message = String(value?.['message'] ?? '').trim();
      const applyIf = String(value?.['applyIf'] ?? '').trim();
      const ruleValue = value?.['value'];
      const normalized = {
        type,
        condition,
        message,
        value:
          ruleValue === null || ruleValue === undefined
            ? ''
            : typeof ruleValue === 'number'
              ? ruleValue
              : String(ruleValue),
      } as IValidator;
      if (applyIf) {
        normalized.applyIf = applyIf;
      }
      return normalized;
    });
  }

  private normalizeType(raw: unknown): string {
    const normalized = String(raw ?? '')
      .trim()
      .toLowerCase();
    return normalized || 'custom';
  }

  private loadAllElementPaths(): void {
    const structureElements = Object.keys(this.structureService.getStructure()?.elements ?? {});
    const previewElements = Object.keys(
      this.structureService.getPreviewStructure()?.elements ?? {},
    );
    const runtimePaths = ['value', 'row', 'row.id', 'item', 'item.id'];
    this.allElementPaths.set(
      Array.from(new Set([...structureElements, ...previewElements, ...runtimePaths])).sort(),
    );
  }

  private emitChanges(): void {
    this.property().value = [...this.validators()];
    this.onValueChange.emit(this.property());
  }

  private createDefaultValidator(): IValidator {
    return {
      type: 'custom',
      condition: '',
      message: '',
      value: '',
    };
  }
}
