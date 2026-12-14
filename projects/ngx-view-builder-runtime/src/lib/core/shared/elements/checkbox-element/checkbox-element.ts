import { toTestIdToken } from '../../utils/element-test-id';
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
import { CheckboxInputModel } from '../../models/elements/checkbox-input.model';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { IOption } from '../../interfaces/element/select-input.interface';

import { StateService } from '../../services/state.service';

import { DataService } from '../../services/data.service';

import { EventService } from '../../services/event.service';

import { ExpressionService } from '../../services/expression.service';

import { filterOptionsByCondition } from '../../utils/helpers/filter-options-by';

import { ElementActionService } from '../../services/element-action.service';

import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

@Component({
  selector: 'checkbox-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [UiTranslatePipe, ElementWrapper],

  templateUrl: './checkbox-element.html',

  styleUrl: './checkbox-element.scss',
})
export class CheckboxElement implements OnInit, OnDestroy {
  model = input.required<CheckboxInputModel>();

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

  selectOption(option: IOption): void {
    if (this.isInteractionLocked()) {
      return;
    }

    const currentValues = Array.isArray(this.model().value) ? [...this.model().value] : [];

    const optionIndex = currentValues.findIndex((value) => value === option.value);

    if (optionIndex >= 0) {
      currentValues.splice(optionIndex, 1);
    } else {
      currentValues.push(option.value);
    }

    this.model().setValue(currentValues as any[], 'change');

    this.runActions('input', option);

    this.runActions('change', option);
  }

  onOptionFocus(option: IOption): void {
    if (this.isInteractionLocked()) {
      return;
    }

    this.runActions('focus', option);
  }

  onOptionBlur(option: IOption): void {
    if (this.isInteractionLocked()) {
      return;
    }

    this.runActions('blur', option);
  }

  valueChecked(option: IOption): boolean {
    return Array.isArray(this.model().value) && this.model().value.includes(option.value);
  }

  resolveOptionInputId(option: IOption, optionIndex: number): string {
    const elementName = this.slugify(
      String(this.model()?.dataPath ?? '').trim() ||
        String(this.model()?.name ?? '').trim() ||
        'checkbox',
    );

    const optionValue = this.slugify(
      String(option?.value ?? optionIndex).trim() || String(optionIndex + 1),
    );

    return `${elementName}-option-${optionValue}`;
  }

  resolveOptionTestId(option: IOption, optionIndex: number): string {
    const elementName = toTestIdToken(
      String(this.model()?.dataPath ?? '').trim() ||
        String(this.model()?.name ?? '').trim() ||
        'checkbox',
    );

    const optionValue = toTestIdToken(
      String(option?.value ?? optionIndex).trim() || String(optionIndex + 1),
    );

    return `nvb-${elementName}-checkbox-${optionValue}`;
  }

  resolveOptionAriaLabel(option: IOption, optionIndex: number): string {
    const label = String(option?.label ?? '').trim();

    if (label) {
      return label;
    }

    return `Option ${optionIndex + 1}`;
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

  private runActions(trigger: ElementActionTrigger, option?: IOption): void {
    const currentValue = Array.isArray(this.model().value) ? [...this.model().value] : [];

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

  private slugify(value: string): string {
    return String(value ?? '')
      .toLowerCase()

      .replace(/[^a-z0-9]+/g, '-')

      .replace(/^-+/, '')

      .replace(/-+$/, '')

      .slice(0, 50);
  }
}
