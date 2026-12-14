import { toTestIdToken } from '../../utils/element-test-id';
import { NgStyle } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { IOption } from '../../interfaces/element/select-input.interface';
import { SelectButtonModel } from '../../models/elements/select-button.model';
import { StateService } from '../../services/state.service';
import { DataService } from '../../services/data.service';
import { EventService } from '../../services/event.service';
import { ExpressionService } from '../../services/expression.service';
import { filterOptionsByCondition } from '../../utils/helpers/filter-options-by';
import { ElementActionService } from '../../services/element-action.service';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

@Component({
  selector: 'select-button-element',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiTranslatePipe, ElementWrapper, DynamicTextPipe, NgStyle, NvbIcon],
  templateUrl: './select-button-element.html',
  styleUrl: './select-button-element.scss',
})
export class SelectButtonElement implements OnInit, OnDestroy {
  model = input.required<SelectButtonModel>();
  dataSourceLoaded = signal<boolean>(false);
  isEditorView = signal<boolean>(StateService.isEditor());
  readonly loadingPlaceholderItems = [0, 1, 2];
  private dataVersion = signal(0);
  private dataService = inject(DataService);
  private eventService = inject(EventService);
  private expressionService = inject(ExpressionService);
  private elementActionService = inject(ElementActionService);
  visibleOptions = computed<IOption[]>(() => {
    this.dataVersion();
    return (this.model().options ?? []).filter(
      (option: IOption) => this.passesOptionFilters(option) && this.isOptionVisible(option),
    );
  });
  dataSourceLoading = computed(
    () => Boolean(this.model().dataSource) && !this.dataSourceLoaded() && !this.isEditorView(),
  );
  styleVars(): Record<string, string> {
    const color = String(this.model()?.color ?? '').trim();
    const textColor = String(this.model()?.textColor ?? '').trim();
    const tone = String(this.model()?.tone ?? 'primary')
      .trim()
      .toLowerCase();
    const style: Record<string, string> = {};
    if (color) {
      style['--nvb-select-button-color'] = color;
    }
    if (textColor) {
      style['--nvb-select-button-text-color'] = textColor;
    }
    style['--nvb-select-button-tone'] = tone || 'primary';
    return style;
  }
  rootClass(): string {
    const variant = String(this.model()?.variant ?? 'buttons')
      .trim()
      .toLowerCase();
    const size = String(this.model()?.size ?? 'normal')
      .trim()
      .toLowerCase();
    const orientation = String(this.model()?.orientation ?? 'horizontal')
      .trim()
      .toLowerCase();
    return [
      'nvb-select-button',
      variant === 'segmented' ? 'nvb-select-button--segmented' : 'nvb-select-button--buttons',
      `nvb-select-button--size-${size || 'normal'}`,
      orientation === 'vertical' ? 'nvb-select-button--vertical' : 'nvb-select-button--horizontal',
    ].join(' ');
  }
  private readonly onDataSourceLoadedHandler = (): void => {
    this.dataSourceLoaded.set(true);
    this.dataVersion.update((v) => v + 1);
  };
  private readonly onDataValueChangedHandler = (): void => {
    this.dataVersion.update((v) => v + 1);
  };
  ngOnInit(): void {
    const isAlreadyLoaded = !this.model().dataSource || !!this.model().dataSourceLoaded;
    this.dataSourceLoaded.set(isAlreadyLoaded);
    this.model().afterDataSourceLoad.add(this.onDataSourceLoadedHandler);
    this.dataService.onValueChanged.add(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.add(this.onDataValueChangedHandler);
    this.isEditorView.set(StateService.isEditor());
  }
  ngOnDestroy(): void {
    this.model().afterDataSourceLoad.remove(this.onDataSourceLoadedHandler);
    this.dataService.onValueChanged.remove(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.remove(this.onDataValueChangedHandler);
  }
  toggleOption(option: IOption): void {
    if (this.isInteractionLocked() || this.isOptionDisabled(option)) {
      return;
    }
    const nextValue = this.resolveNextValue(option);
    this.model().value = nextValue;
    this.model().setValue(nextValue, 'change');
    this.runActions('input', option, nextValue);
    this.runActions('change', option, nextValue);
  }
  onOptionFocus(option: IOption): void {
    if (this.isInteractionLocked() || this.isOptionDisabled(option)) {
      return;
    }
    this.runActions('focus', option);
  }
  onOptionBlur(option: IOption): void {
    if (this.isInteractionLocked() || this.isOptionDisabled(option)) {
      return;
    }
    this.runActions('blur', option);
  }
  resolveOptionClass(option: IOption): string {
    const tone = String(this.model()?.tone ?? 'primary')
      .trim()
      .toLowerCase();
    const classNames = [
      'nvb-select-button__option',
      `nvb-select-button__option--tone-${tone || 'primary'}`,
    ];
    classNames.push(
      String(this.model()?.variant ?? 'buttons')
        .trim()
        .toLowerCase() === 'segmented'
        ? 'nvb-select-button__option--variant-segmented'
        : 'nvb-select-button__option--variant-buttons',
    );
    classNames.push(`nvb-select-button__option--${this.resolveSize()}`);
    classNames.push(
      this.isSelected(option)
        ? 'nvb-select-button__option--selected'
        : 'nvb-select-button__option--idle',
    );
    if (this.resolveOptionIcon(option)) {
      classNames.push('nvb-select-button__option--with-icon');
    }
    if (this.isOptionDisabled(option) || this.model().disabled || this.model().readOnly) {
      classNames.push('nvb-select-button__option--disabled');
    }
    return classNames.join(' ');
  }
  resolveOptionIcon(option: IOption): string {
    if (this.isSelected(option) && this.model().showSelectedIcon) {
      return 'check';
    }
    return String(option?.['icon'] ?? '').trim();
  }
  resolveOptionBadge(option: IOption): string {
    return String(option?.['badge'] ?? '').trim();
  }
  isSelected(option: IOption): boolean {
    const currentValue = this.model().value;
    if (Array.isArray(currentValue)) {
      return currentValue.some((entry) => this.isSameValue(entry, option?.value));
    }
    return this.isSameValue(currentValue, option?.value);
  }
  resolveOptionAriaLabel(option: IOption, optionIndex: number): string {
    const label = String(option?.label ?? '').trim();
    if (label) {
      return label;
    }
    return `Option ${optionIndex + 1}`;
  }
  resolveOptionTestId(option: IOption, optionIndex: number): string {
    const elementName = toTestIdToken(
      String(this.model()?.dataPath ?? '').trim() ||
        String(this.model()?.name ?? '').trim() ||
        'select-button',
    );
    const optionValue = toTestIdToken(
      String(option?.value ?? optionIndex).trim() || String(optionIndex + 1),
    );
    return `nvb-${elementName}-select-button-${optionValue}`;
  }
  isOptionDisabled(option: IOption): boolean {
    const rawValue = option?.['disabled'];
    if (typeof rawValue === 'string') {
      const normalized = rawValue.trim().toLowerCase();
      return normalized === 'true' || normalized === '1' || normalized === 'yes';
    }
    return Boolean(rawValue);
  }
  private isOptionVisible(option: IOption): boolean {
    const rawCondition = String(option?.visibleIf ?? '').trim();
    if (!rawCondition) {
      return true;
    }
    try {
      const condition = rawCondition.replace(/{/g, '').replace(/}/g, '').trim();
      if (!condition) {
        return true;
      }
      const withContext = this.expressionService.applyContextToExpression(condition, this.model());
      const result = this.expressionService.runPropertyConditionSync(
        this.dataService.getData(),
        withContext,
      );
      return !!result;
    } catch {
      return true;
    }
  }
  private passesOptionFilters(option: IOption): boolean {
    const filterExpression =
      String(this.model().filterOptionsBy ?? '').trim() ||
      String(this.model().dataSource?.filterOptionsBy ?? '').trim();
    const filterIfEqual = String(this.model().filterIfEqual ?? '').trim();
    const filterIfNotEqual = String(this.model().filterIfNotEqual ?? '').trim();
    if (!filterExpression && !filterIfEqual && !filterIfNotEqual) {
      return true;
    }
    const context = (this.dataService.getData() ?? {}) as Record<string, unknown>;
    const filtered = filterOptionsByCondition(
      [option as Record<string, unknown>],
      filterExpression,
      context,
      {
        valuePath: 'value',
        filterIfEqual,
        filterIfNotEqual,
      },
    );
    return filtered.length > 0;
  }
  private resolveNextValue(option: IOption): unknown {
    if (this.model().multiple) {
      const current = Array.isArray(this.model().value) ? [...this.model().value] : [];
      const matchedIndex = current.findIndex((entry) => this.isSameValue(entry, option?.value));
      if (matchedIndex >= 0) {
        current.splice(matchedIndex, 1);
        return current;
      }
      current.push(option?.value);
      return current;
    }
    if (this.model().allowEmpty && this.isSelected(option)) {
      return null;
    }
    return option?.value;
  }
  private runActions(
    trigger: ElementActionTrigger,
    option?: IOption,
    overrideValue?: unknown,
  ): void {
    const currentValue = overrideValue === undefined ? this.model().value : overrideValue;
    const elementName = String(this.model().name ?? '').trim();
    const runtimeContext: Record<string, unknown> = {
      value: currentValue,
      item: option ?? null,
      row: null,
    };
    if (elementName) {
      runtimeContext[elementName] = currentValue;
    }
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      trigger,
      runtimeContext,
    );
  }
  private isInteractionLocked(): boolean {
    const model = this.model();
    if (!model) {
      return false;
    }
    if (Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }
    return this.dataSourceLoading() || Boolean(model.disabled) || Boolean(model.readOnly);
  }
  private resolveSize(): 'small' | 'normal' | 'large' {
    const size = String(this.model()?.size ?? 'normal')
      .trim()
      .toLowerCase();
    if (size === 'small' || size === 'large') {
      return size;
    }
    return 'normal';
  }
  private isSameValue(left: unknown, right: unknown): boolean {
    if (left === right) {
      return true;
    }
    if (left === null || left === undefined || right === null || right === undefined) {
      return false;
    }
    return String(left) === String(right);
  }
  private slugify(value: string): string {
    return String(value ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+/, '')
      .replace(/-+$/, '')
      .slice(0, 50);
  }
}
