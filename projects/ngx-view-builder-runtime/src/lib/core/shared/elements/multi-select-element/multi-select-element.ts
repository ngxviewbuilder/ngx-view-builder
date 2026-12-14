import { toTestIdToken } from '../../utils/element-test-id';
import {
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';

import { CommonModule, DOCUMENT } from '@angular/common';

import { FormsModule } from '@angular/forms';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { resolveFixedViewport } from '../../utils/fixed-viewport';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { MultiSelectInputModel } from '../../models/elements/multi-select-input.model';

import { DynamicTableModel } from '../../models/elements/dynamic-table.model';

import { StateService } from '../../services/state.service';

import { DataService } from '../../services/data.service';

import { EventService } from '../../services/event.service';

import { ExpressionService } from '../../services/expression.service';

import { IOption } from '../../interfaces/element/select-input.interface';

import { filterOptionsByCondition } from '../../utils/helpers/filter-options-by';

import { ElementActionService } from '../../services/element-action.service';

import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';

import { TemplateEngineService } from '../../services/template-engine.service';

import { DropdownCoordinatorService } from '../../services/dropdown-coordinator.service';

import { MarkupSecurityService } from '../../services/markup-security.service';

import { ValidatorService } from '../../services/validator.service';

import { Subscription } from 'rxjs';

import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { UiTranslationService } from '../../services/ui-translation.service';

import { createElementTestId } from '../../utils/element-test-id';
interface IMultiSelectTemplateOption extends Record<string, unknown> {
  label: string;

  value: unknown;

  groupLabel?: string;
}

import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

@Component({
  selector: 'multi-select-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  standalone: true,

  imports: [NvbTemplateHtmlPipe, 
    CommonModule,
    FormsModule,
    ElementWrapper,
    DynamicTextPipe,
    NvbStyleOutlet,
    UiTranslatePipe,
  ],

  templateUrl: './multi-select-element.html',

  styleUrl: './multi-select-element.scss',
})
export class MultiSelectElement implements OnInit, OnDestroy {
  readonly dropdownTemplateScopeId = `nvb-multi-select-template-${Math.random().toString(36).slice(2, 11)}`;
  readonly dropdownOptionsId = `nvb-multi-select-options-${Math.random().toString(36).slice(2, 11)}`;

  readonly dropdownTemplateScopeSelector = `[data-nvb-template-scope="${this.dropdownTemplateScopeId}"]`;

  model = input.required<MultiSelectInputModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-multi-select', 'multi-select');

  @ViewChild('dropdownContainer')
  dropdownContainer!: ElementRef;

  @ViewChild('selectButton')
  selectButton!: ElementRef;

  @ViewChild('dropdownPanel')
  dropdownPanel?: ElementRef<HTMLElement>;

  isOpen = signal(false);

  searchTerm = signal('');

  selectedValues = signal<unknown[]>([]);

  dataSourceLoaded = signal(false);

  isEditorView = signal(StateService.isEditor());

  dropdownPosition = signal<'bottom' | 'top'>('bottom');

  dropdownMaxHeight = signal(300);

  dropdownLeft = signal(0);

  dropdownTop = signal(0);

  dropdownMinWidth = signal(0);

  useCompactStyle = signal<boolean>(false);

  private dataVersion = signal(0);

  private documentRef = inject(DOCUMENT);

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private expressionService = inject(ExpressionService);

  private elementActionService = inject(ElementActionService);

  private templateEngineService = inject(TemplateEngineService);

  private markupSecurityService = inject(MarkupSecurityService);

  private validatorService = inject(ValidatorService);

  private dropdownCoordinatorService = inject(DropdownCoordinatorService);

  private uiTranslationService = inject(UiTranslationService);

  private dropdownId = `multi-select-${Math.random().toString(36).slice(2, 11)}`;

  private dropdownCoordinatorSubscription: Subscription | null = null;
  private readonly defaultDropdownHeight = 300;
  private readonly minDropdownHeight = 96;
  private readonly dropdownVerticalGap = 4;
  private readonly dropdownBoundaryPadding = 8;
  private dropdownLayoutFrame: number | null = null;

  private normalizedOptionTemplate = computed(() =>
    this.normalizeOptionTemplate(
      this.templateEngineService.resolveTemplateContentByName(
        String(this.model().optionTemplateName ?? '').trim(),

        String(this.model().optionTemplate ?? '').trim(),
      ),
    ),
  );

  private visibleOptions = computed(() => {
    this.dataVersion();

    return this.filterOptionsByVisibility(this.model().options || []);
  });

  usesGroupedOptions = computed(() => this.hasGroupedOptions(this.model().options || []));

  filteredOptions = computed(() => {
    const options = this.visibleOptions();

    const term = this.searchTerm().toLowerCase();

    if (!term) return options;

    if (this.usesGroupedOptions()) {
      return options

        .map((group: any) => ({
          ...group,

          items: group.items.filter((item: any) => item.label.toLowerCase().includes(term)),
        }))

        .filter((group: any) => group.items.length > 0);
    }

    return options.filter((option: any) => option.label.toLowerCase().includes(term));
  });

  hasCustomTemplate = computed(() => this.normalizedOptionTemplate() !== null);

  private customDropdownState = computed<{ html: string | null; error: string | null }>(() => {
    if (!this.hasCustomTemplate()) {
      return { html: null, error: null };
    }

    const template = this.normalizedOptionTemplate();

    if (!template) {
      return { html: null, error: null };
    }

    const options = this.flattenCurrentOptions();

    if (options.length === 0) {
      return {
        html: `<div class="nvb-no-results">${this.uiTranslationService.translate(
          'multiSelect.empty',
          'No results found',
        )}</div>`,
        error: null,
      };
    }

    try {
      const collectionTemplate = this.shouldRenderCollectionTemplate(template);

      let html = collectionTemplate
        ? this.renderCollectionTemplate(template, options, this.selectedValues())
        : this.renderTemplate(template, options, this.selectedValues());

      if (
        collectionTemplate &&
        (this.isMarkupEffectivelyEmpty(html) || !this.hasSelectableOptionMarkup(html))
      ) {
        html = this.renderTemplate(template, options, this.selectedValues());
      }

      html = this.sanitizeCustomDropdownHtml(html);

      html = this.hydrateSelectableOptionMarkup(html, options, this.selectedValues());

      if (
        this.isMarkupEffectivelyEmpty(html) ||
        !this.hasSelectableOptionMarkup(html) ||
        !this.hasMeaningfulOptionContent(html)
      ) {
        html = this.renderDefaultDropdownHtml(options, this.selectedValues());
      }

      return { html, error: null };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : this.uiTranslationService.translate(
              'multiSelect.templateError',
              'Template render error',
            );

      return {
        html: `<div class="nvb-no-results">${this.templateEngineService.escapeHtml(message)}</div>`,

        error: message,
      };
    }
  });

  templateError = computed<string | null>(() => this.customDropdownState().error);

  customDropdownHtml = computed<string | null>(() => this.customDropdownState().html);

  customDropdownCss = computed<string>(() => {
    const template = this.normalizedOptionTemplate();

    if (!template) {
      return '';
    }

    return this.templateEngineService.resolveTemplateCss(
      template,

      this.dropdownTemplateScopeSelector,
    );
  });

  hasValue = computed(() => this.selectedValues().length > 0);

  displayValue = computed(() => {
    const selected = this.selectedValues();

    if (selected.length === 0) {
      return this.uiTranslationService.translate('multiSelect.placeholder', 'Select...');
    }

    const allOptions = this.flattenAllOptions();

    const selectedLabels = allOptions

      .filter((option) => selected.some((value) => this.isSameValue(value, option.value)))

      .map((option) => option.label);

    if (selectedLabels.length <= 2) {
      return selectedLabels.join(', ');
    }

    const rest = selectedLabels.length - 2;
    return `${selectedLabels.slice(0, 2).join(', ')} +${rest}`;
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
    if (this.model().dataSource) {
      this.model().afterDataSourceLoad.add(this.onDataSourceLoadedHandler);
    }
    this.dataService.onValueChanged.add(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.add(this.onDataValueChangedHandler);
    this.isEditorView.set(StateService.isEditor());

    if (Array.isArray(this.model().value)) {
      this.selectedValues.set([...this.model().value]);
    }

    if (this.model()?.parentElement && this.model()?.parentElement instanceof DynamicTableModel) {
      this.useCompactStyle.set(this.model()?.parentElement['useCompactStyle']);
    }

    this.dropdownCoordinatorSubscription =
      this.dropdownCoordinatorService.activeDropdownId$.subscribe((activeId) => {
        if (!this.isOpen()) {
          return;
        }

        if (activeId === this.dropdownId) {
          return;
        }

        this.closeDropdown();
      });
  }

  ngOnDestroy(): void {
    this.model().afterDataSourceLoad.remove(this.onDataSourceLoadedHandler);
    this.dataService.onValueChanged.remove(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.remove(this.onDataValueChangedHandler);
    this.dropdownCoordinatorSubscription?.unsubscribe();
    this.dropdownCoordinatorSubscription = null;
    this.cancelScheduledDropdownCalculation();
    this.dropdownCoordinatorService.requestClose(this.dropdownId);
  }

  toggleDropdown(): void {
    if (this.isInteractionLocked()) {
      this.closeDropdown();

      return;
    }

    const opening = !this.isOpen();

    if (opening) {
      this.openDropdown();

      return;
    }

    this.closeDropdown();
  }

  clearSelection(event: Event): void {
    event.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    this.selectedValues.set([]);

    this.searchTerm.set('');

    this.model().setValue([], 'change');

    void this.validatorService.handleElementBlur(this.model());

    this.runActions('change', []);
  }

  clearSearch(event: Event): void {
    event.stopPropagation();

    this.searchTerm.set('');
    this.scheduleDropdownPositionCalculation();
  }

  onSearchInput(event: Event): void {
    if (this.isInteractionLocked()) {
      return;
    }

    const value = (event.target as HTMLInputElement).value;

    this.searchTerm.set(value);
    this.scheduleDropdownPositionCalculation();
  }

  toggleOption(value: unknown, event?: Event): void {
    event?.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    const current = [...this.selectedValues()];

    const index = current.findIndex((item) => this.isSameValue(item, value));

    if (index >= 0) {
      current.splice(index, 1);
    } else {
      current.push(value);
    }

    this.selectedValues.set(current);

    this.model().setValue(current, 'change');

    this.runActions('change', current);
  }

  toggleGroup(group: Record<string, unknown>, event?: Event): void {
    event?.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    const groupValues = this.resolveGroupValues(group);

    if (groupValues.length === 0) {
      return;
    }

    const current = [...this.selectedValues()];
    const allSelected = groupValues.every((value) =>
      current.some((selected) => this.isSameValue(selected, value)),
    );
    const next = allSelected
      ? current.filter(
          (selected) => !groupValues.some((groupValue) => this.isSameValue(groupValue, selected)),
        )
      : this.mergeSelectedGroupValues(current, groupValues);

    this.selectedValues.set(next);
    this.model().setValue(next, 'change');
    this.runActions('change', next);
  }

  isSelected(value: unknown): boolean {
    return this.selectedValues().some((item) => this.isSameValue(item, value));
  }

  isGroupSelected(group: Record<string, unknown>): boolean {
    const groupValues = this.resolveGroupValues(group);
    return (
      groupValues.length > 0 &&
      groupValues.every((value) =>
        this.selectedValues().some((item) => this.isSameValue(item, value)),
      )
    );
  }

  isGroupPartiallySelected(group: Record<string, unknown>): boolean {
    const groupValues = this.resolveGroupValues(group);
    if (groupValues.length === 0) {
      return false;
    }
    const selectedCount = groupValues.filter((value) =>
      this.selectedValues().some((item) => this.isSameValue(item, value)),
    ).length;
    return selectedCount > 0 && selectedCount < groupValues.length;
  }

  resolveOptionTestId(value: unknown, optionIndex: number, groupLabel?: string): string {
    const elementName = toTestIdToken(
      String(this.model()?.dataPath ?? '').trim() ||
        String(this.model()?.name ?? '').trim() ||
        'multi-select',
    );

    const optionValue = toTestIdToken(
      String(value ?? optionIndex).trim() || String(optionIndex + 1),
    );

    const groupToken = toTestIdToken(String(groupLabel ?? '').trim());

    return groupToken
      ? `nvb-${elementName}-option-${groupToken}-${optionValue}`
      : `nvb-${elementName}-option-${optionValue}`;
  }

  resolveOptionAriaLabel(label: string, value: unknown): string {
    const normalizedLabel = String(label ?? '').trim();

    if (normalizedLabel) {
      return normalizedLabel;
    }

    return String(
      value ?? this.uiTranslationService.translate('multiSelect.optionFallback', 'Option'),
    );
  }

  calculateDropdownPosition(): void {
    if (!this.selectButton) {
      this.dropdownPosition.set('bottom');
      this.dropdownMaxHeight.set(this.defaultDropdownHeight);
      this.dropdownLeft.set(0);
      this.dropdownTop.set(0);
      this.dropdownMinWidth.set(0);
      return;
    }
    const buttonElement = this.selectButton.nativeElement as HTMLElement;
    const buttonRect = buttonElement.getBoundingClientRect();
    const viewportWidth = Math.max(
      this.documentRef.documentElement?.clientWidth ?? 0,
      window.innerWidth ?? 0,
    );
    const viewportHeight = Math.max(
      this.documentRef.documentElement?.clientHeight ?? 0,
      window.innerHeight ?? 0,
    );
    const dropdownWidth = Math.max(Math.round(buttonRect.width), 84);
    const minLeft = this.dropdownBoundaryPadding;
    const maxLeft = Math.max(minLeft, viewportWidth - dropdownWidth - this.dropdownBoundaryPadding);
    const left = Math.min(Math.max(buttonRect.left, minLeft), maxLeft);
    const spaceBelow = Math.max(
      0,
      viewportHeight - buttonRect.bottom - this.dropdownBoundaryPadding - this.dropdownVerticalGap,
    );
    const spaceAbove = Math.max(
      0,
      buttonRect.top - this.dropdownBoundaryPadding - this.dropdownVerticalGap,
    );
    const shouldOpenTop =
      spaceBelow < Math.min(this.defaultDropdownHeight, 220) && spaceAbove > spaceBelow;
    const availableSpace = shouldOpenTop ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(
      this.defaultDropdownHeight,
      Math.max(this.minDropdownHeight, availableSpace),
    );
    // The fit arithmetic above stays in viewport coordinates. Only what the fixed panel
    // receives is rebased, so a transform on any host ancestor cannot displace it.
    const fixedViewport = resolveFixedViewport(buttonElement);
    this.dropdownPosition.set(shouldOpenTop ? 'top' : 'bottom');
    this.dropdownMaxHeight.set(maxHeight);
    this.dropdownLeft.set(left - fixedViewport.left);
    this.dropdownTop.set(
      (shouldOpenTop ? buttonRect.top : buttonRect.bottom + this.dropdownVerticalGap) -
        fixedViewport.top,
    );
    this.dropdownMinWidth.set(dropdownWidth);
  }

  onTriggerFocus(): void {
    if (this.isInteractionLocked()) {
      return;
    }

    this.runActions('focus');
  }

  onTriggerBlur(): void {
    if (this.isInteractionLocked()) {
      return;
    }

    if (this.isOpen()) {
      return;
    }

    void this.validatorService.handleElementBlur(this.model());

    this.runActions('blur');
  }

  onTriggerKeydown(event: KeyboardEvent): void {
    if (this.isInteractionLocked()) {
      return;
    }

    switch (event.key) {
      case 'Enter':
      case ' ':
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (!this.isOpen()) {
          this.openDropdown();
        }
        return;
      case 'Escape':
        if (!this.isOpen()) {
          return;
        }
        event.preventDefault();
        this.closeDropdown(true);
        return;
      default:
        return;
    }
  }

  onCustomOptionsClick(event: MouseEvent): void {
    if (this.isInteractionLocked()) {
      return;
    }

    const target = event.target as HTMLElement | null;

    const optionNode = target?.closest('[data-option-index], [data-value]') as HTMLElement | null;

    if (!optionNode) return;

    const resolvedByIndex = this.resolveOptionValueFromIndex(
      optionNode.getAttribute('data-option-index'),
    );

    if (resolvedByIndex.found) {
      this.toggleOption(resolvedByIndex.value, event);

      return;
    }

    const resolvedByDomOrder = this.resolveOptionValueFromDomOrder(optionNode);

    if (resolvedByDomOrder.found) {
      this.toggleOption(resolvedByDomOrder.value, event);

      return;
    }

    const rawValue = optionNode.getAttribute('data-value');

    if (rawValue === null) return;

    const resolved = this.resolveOptionValue(rawValue);

    this.toggleOption(resolved, event);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.isOpen()) {
      return;
    }

    const container = this.dropdownContainer?.nativeElement as HTMLElement | undefined;

    if (!container) {
      return;
    }

    const target = event.target as Node | null;

    const composedPath = typeof event.composedPath === 'function' ? event.composedPath() : [];

    const clickedInside =
      (target ? container.contains(target) : false) || composedPath.includes(container);

    if (!clickedInside) {
      this.closeDropdown(true);
    }
  }

  private openDropdown(): void {
    this.calculateDropdownPosition();

    this.dropdownCoordinatorService.requestClose();

    this.dropdownCoordinatorService.requestOpen(this.dropdownId);

    this.isOpen.set(true);
    this.scheduleDropdownPositionCalculation();
  }

  private closeDropdown(triggerBlur = false): void {
    this.isOpen.set(false);

    this.searchTerm.set('');
    this.cancelScheduledDropdownCalculation();

    this.dropdownCoordinatorService.requestClose(this.dropdownId);

    if (triggerBlur) {
      void this.validatorService.handleElementBlur(this.model());

      this.runActions('blur');
    }
  }

  private runActions(trigger: ElementActionTrigger, value?: unknown): void {
    const resolvedValue = value !== undefined ? value : this.selectedValues();

    const elementName = String(this.model().name ?? '').trim();

    const runtimeContext: Record<string, unknown> = {
      value: resolvedValue,

      item: null,

      row: null,
    };

    if (elementName) {
      runtimeContext[elementName] = resolvedValue;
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
    if (this.dataSourceLoading()) {
      return true;
    }
    return Boolean(model.disabled) || Boolean(model.readOnly);
  }

  @HostListener('document:scroll')
  onDocumentScroll(): void {
    if (!this.isOpen()) {
      return;
    }
    this.calculateDropdownPosition();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (!this.isOpen()) {
      return;
    }
    this.calculateDropdownPosition();
  }

  private flattenCurrentOptions(): IMultiSelectTemplateOption[] {
    const options = this.filteredOptions();

    if (this.usesGroupedOptions()) {
      const result: IMultiSelectTemplateOption[] = [];

      options.forEach((group: any) => {
        (group?.items ?? []).forEach((item: any) => {
          result.push({
            ...(item ?? {}),

            label: String(item?.label ?? ''),

            value: item?.value,

            groupLabel: String(group?.label ?? '').trim() || undefined,
          });
        });
      });

      return result;
    }

    return (options ?? []).map((option: any) => ({
      ...(option ?? {}),

      label: String(option?.label ?? ''),

      value: option?.value,
    }));
  }

  /**
   * The search box earns its place on a long list only: ten options or fewer read faster
   * without one. "Show search" turned off hides it on any list.
   */
  showSearchBox(): boolean {
    return this.model()?.showSearch !== false && this.flattenAllOptions().length > 10;
  }

  private flattenAllOptions(): IMultiSelectTemplateOption[] {
    const options = this.filterOptionsByVisibility(this.model().options ?? []);

    if (this.usesGroupedOptions()) {
      const result: IMultiSelectTemplateOption[] = [];

      options.forEach((group: any) => {
        (group?.items ?? []).forEach((item: any) => {
          result.push({
            ...(item ?? {}),

            label: String(item?.label ?? ''),

            value: item?.value,

            groupLabel: String(group?.label ?? '').trim() || undefined,
          });
        });
      });

      return result;
    }

    return options.map((option: any) => ({
      ...(option ?? {}),

      label: String(option?.label ?? ''),

      value: option?.value,
    }));
  }

  private renderTemplate(
    template: string,

    options: IMultiSelectTemplateOption[],

    selectedValues: unknown[],
  ): string {
    const lower = template.toLowerCase();

    if (lower.includes('<script') || lower.includes('onerror=') || lower.includes('onload=')) {
      throw new Error(
        this.uiTranslationService.translate(
          'multiSelect.templateUnsupportedHtml',
          'Template contains unsupported HTML.',
        ),
      );
    }

    return options

      .map((option, index) => this.renderOptionTemplate(template, option, index, selectedValues))

      .join('');
  }

  private renderCollectionTemplate(
    template: string,

    options: IMultiSelectTemplateOption[],

    selectedValues: unknown[],
  ): string {
    const resolvedItems = options.map((option) => {
      const aliasedOption = this.applyOptionTemplateAliases(option);

      return {
        ...aliasedOption,

        selected: selectedValues.some((value) => this.isSameValue(value, aliasedOption.value)),

        checked: selectedValues.some((value) => this.isSameValue(value, aliasedOption.value)),
      };
    });

    return this.templateEngineService.renderTemplate(
      template,

      this.buildTemplateContext(resolvedItems, selectedValues, {
        selectedItems: resolvedItems.filter((option) =>
          selectedValues.some((value) => this.isSameValue(value, option.value)),
        ),
      }),
    );
  }

  private renderOptionTemplate(
    template: string,

    option: IMultiSelectTemplateOption,

    index: number,

    selectedValues: unknown[],
  ): string {
    const aliasedOption = this.applyOptionTemplateAliases(option);

    const valueAsString = String(option.value ?? '');

    const isSelected = selectedValues.some((value) => this.isSameValue(value, option.value));

    const rendered = this.templateEngineService.renderTemplate(
      template,

      this.buildTemplateContext(this.flattenCurrentOptions(), selectedValues, {
        ...(aliasedOption ?? {}),

        option: aliasedOption,

        item: aliasedOption,

        row: aliasedOption,

        label: aliasedOption.label,

        value: aliasedOption.value,

        index,

        groupLabel: aliasedOption.groupLabel ?? null,

        selected: isSelected,

        checked: isSelected,

        selectedClass: isSelected ? 'selected' : '',

        selectedValues,
      }),
    );

    const renderedMarkup = this.isMarkupEffectivelyEmpty(rendered)
      ? this.templateEngineService.escapeHtml(String(aliasedOption.label ?? ''))
      : rendered;

    if (/data-value\s*=/.test(rendered)) {
      return rendered;
    }

    return `<div class="nvb-multi-select-template-option${isSelected ? ' nvb-multi-select-template-option--selected' : ''}" data-option-index="${index}" data-value="${this.escapeAttribute(valueAsString)}"><input type="checkbox" class="nvb-control__checkbox-input nvb-option-checkbox" ${isSelected ? 'checked' : ''} tabindex="-1" aria-hidden="true" /><div class="nvb-option__content">${renderedMarkup}</div></div>`;
  }

  private buildTemplateContext(
    options: IMultiSelectTemplateOption[],

    selectedValues: unknown[],

    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    const resolvedOptions = options.map((option) => this.applyOptionTemplateAliases(option));

    const context = {
      ...(this.dataService.getData() ?? {}),

      model: this.model(),

      element: this.model(),

      field: this.model(),

      items: resolvedOptions,

      options: resolvedOptions,

      filteredOptions: resolvedOptions,

      selectedValues,

      value: selectedValues,

      ...overrides,
    } as Record<string, unknown>;
    return this.templateEngineService.applyTemplateFieldMap(
      context,
      this.resolveOptionTemplateFieldMap(),
    );
  }

  private resolveOptionTemplateFieldMap(): Record<string, unknown> | null {
    const source = this.model() as unknown as Record<string, unknown>;
    const fieldMap = source['optionTemplateFieldMap'];
    return fieldMap && typeof fieldMap === 'object' && !Array.isArray(fieldMap)
      ? (fieldMap as Record<string, unknown>)
      : null;
  }

  private applyOptionTemplateAliases(
    option: IMultiSelectTemplateOption,
  ): IMultiSelectTemplateOption & Record<string, unknown> {
    const source = (option ?? {}) as Record<string, unknown>;

    const label = source['label'];

    const value = source['value'];

    return {
      ...source,

      label: String(label ?? ''),

      value,

      display: source['display'] ?? label ?? '',

      key: source['key'] ?? value,

      text: source['text'] ?? label ?? '',

      title: source['title'] ?? label ?? '',
    } as IMultiSelectTemplateOption & Record<string, unknown>;
  }

  private renderDefaultDropdownHtml(
    options: IMultiSelectTemplateOption[],

    selectedValues: unknown[],
  ): string {
    return options

      .map((option, index) => {
        const isSelected = selectedValues.some((value) => this.isSameValue(value, option.value));

        const classes = isSelected
          ? 'nvb-multi-select-fallback-option nvb-multi-select-fallback-option--selected'
          : 'nvb-multi-select-fallback-option';

        return `<div class="${classes}" data-option-index="${index}" data-value="${this.escapeAttribute(String(option.value ?? ''))}"><input type="checkbox" class="nvb-control__checkbox-input nvb-option-checkbox" ${isSelected ? 'checked' : ''} tabindex="-1" aria-hidden="true" /><div class="nvb-option__content">${this.templateEngineService.escapeHtml(option.label)}</div></div>`;
      })

      .join('');
  }

  private isMarkupEffectivelyEmpty(html: string): boolean {
    const normalized = String(html ?? '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')

      .replace(/<!--[\s\S]*?-->/g, '')

      .trim();

    return normalized.length === 0;
  }

  private sanitizeCustomDropdownHtml(html: string): string {
    return this.markupSecurityService.sanitizeHtml(String(html ?? ''));
  }

  private hasSelectableOptionMarkup(html: string): boolean {
    return /data-value\s*=/.test(String(html ?? ''));
  }

  private hydrateSelectableOptionMarkup(
    html: string,

    options: IMultiSelectTemplateOption[],

    selectedValues: unknown[],
  ): string {
    const normalized = String(html ?? '').trim();

    if (!normalized || this.hasSelectableOptionMarkup(normalized)) {
      return normalized;
    }

    const documentRef = this.documentRef as Document | null;

    if (!documentRef || typeof documentRef.createElement !== 'function') {
      return normalized;
    }

    const host = documentRef.createElement('div');

    host.innerHTML = normalized;

    const nodes = this.resolveTemplateOptionNodes(host, options.length);

    if (!nodes || nodes.length !== options.length) {
      return normalized;
    }

    nodes.forEach((node, index) => {
      const option = options[index];

      const isSelected = selectedValues.some((value) => this.isSameValue(value, option?.value));

      node.setAttribute('data-option-index', String(index));

      node.setAttribute('data-value', String(option?.value ?? ''));

      node.classList.add('nvb-multi-select-template-option');

      if (isSelected) {
        node.classList.add('nvb-multi-select-template-option--selected');
      }
    });

    return host.innerHTML;
  }

  private resolveTemplateOptionNodes(
    host: HTMLElement,
    expectedCount: number,
  ): HTMLElement[] | null {
    const directChildren = Array.from(host.children) as HTMLElement[];

    if (directChildren.length === expectedCount) {
      return directChildren;
    }

    if (directChildren.length === 1) {
      const nestedChildren = Array.from(directChildren[0].children) as HTMLElement[];

      if (nestedChildren.length === expectedCount) {
        return nestedChildren;
      }
    }

    return null;
  }

  private hasMeaningfulOptionContent(html: string): boolean {
    const normalized = String(html ?? '').trim();

    if (!normalized) {
      return false;
    }

    const documentRef = this.documentRef as Document | null;

    if (!documentRef || typeof documentRef.createElement !== 'function') {
      const textOnly = normalized

        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')

        .replace(/<[^>]+>/g, '')

        .replace(/\s+/g, '')

        .trim();

      return textOnly.length > 0;
    }

    const host = documentRef.createElement('div');

    host.innerHTML = normalized;

    const optionNodes = Array.from(host.querySelectorAll('[data-value]'));

    if (optionNodes.length === 0) {
      return false;
    }

    return optionNodes.some((node) => {
      const text = String(node.textContent ?? '')
        .replace(/\s+/g, ' ')

        .trim();

      if (text.length > 0) {
        return true;
      }

      return Boolean(node.querySelector('img,svg,video,canvas,nvb-icon,.nvb-icon-svg,[data-icon]'));
    });
  }

  private resolveOptionValue(rawValue: string): unknown {
    const allOptions = this.flattenAllOptions();

    const matched = allOptions.find((option) => String(option.value ?? '') === rawValue);

    return matched ? matched.value : rawValue;
  }

  private resolveOptionValueFromIndex(rawIndex: string | null): { found: boolean; value: unknown } {
    const normalizedIndex = Number.parseInt(String(rawIndex ?? ''), 10);

    if (!Number.isInteger(normalizedIndex) || normalizedIndex < 0) {
      return { found: false, value: null };
    }

    const options = this.flattenCurrentOptions();

    if (normalizedIndex >= options.length) {
      return { found: false, value: null };
    }

    return {
      found: true,

      value: options[normalizedIndex]?.value,
    };
  }

  private resolveOptionValueFromDomOrder(optionNode: HTMLElement): {
    found: boolean;
    value: unknown;
  } {
    const host = optionNode.closest('.nvb-options-container__custom');

    if (!host) {
      return { found: false, value: null };
    }

    const optionNodes = Array.from(
      host.querySelectorAll('[data-option-index], [data-value]'),
    ) as HTMLElement[];

    const normalizedNodes = optionNodes.filter((node) => {
      const parentSelectable = node.parentElement?.closest('[data-option-index], [data-value]');

      return !parentSelectable;
    });

    const matchIndex = normalizedNodes.indexOf(optionNode);

    if (matchIndex < 0) {
      return { found: false, value: null };
    }

    return this.resolveOptionValueFromIndex(String(matchIndex));
  }

  private escapeAttribute(value: string): string {
    return value

      .replaceAll('&', '&amp;')

      .replaceAll('"', '&quot;')

      .replaceAll('<', '&lt;')

      .replaceAll('>', '&gt;');
  }

  private normalizeOptionTemplate(rawTemplate: unknown): string | null {
    if (typeof rawTemplate !== 'string') {
      return null;
    }

    const normalized = rawTemplate.trim();

    if (!normalized) {
      return null;
    }

    const lower = normalized.toLowerCase();

    if (lower === 'null' || lower === 'undefined') {
      return null;
    }

    return normalized;
  }

  private shouldRenderCollectionTemplate(template: string): boolean {
    const normalized = String(template ?? '');

    return (
      /@for\s*\(/.test(normalized) ||
      /@(?:if|let|switch)\s*\([^)]*\b(?:items|options|filteredOptions|selectedItem|selectedItems)\b[^)]*\)/.test(
        normalized,
      ) ||
      /(?:\{\{|\{)\s*[^{}]*\b(?:items|options|filteredOptions|selectedItem|selectedItems)\b[^{}]*\s*(?:\}\}|\})/.test(
        normalized,
      )
    );
  }

  private isSameValue(left: unknown, right: unknown): boolean {
    return String(left ?? '') === String(right ?? '');
  }

  private filterOptionsByVisibility(options: any[]): any[] {
    if (!Array.isArray(options)) {
      return [];
    }

    if (this.hasGroupedOptions(options)) {
      return options

        .map((group: any) => {
          const groupVisible = this.isOptionVisible(group);

          if (!groupVisible) {
            return null;
          }

          const groupItems = Array.isArray(group?.items) ? group.items : [];

          const visibleItems = groupItems.filter(
            (item: IOption) => this.passesOptionFilters(item) && this.isOptionVisible(item),
          );

          if (visibleItems.length === 0) {
            return null;
          }

          return {
            ...group,

            items: visibleItems,
          };
        })

        .filter((group): group is any => group !== null);
    }

    return options.filter(
      (option) => this.passesOptionFilters(option) && this.isOptionVisible(option),
    );
  }

  private hasGroupedOptions(options: unknown[]): boolean {
    return (
      Array.isArray(options) &&
      options.some((option) => Array.isArray((option as Record<string, unknown> | null)?.['items']))
    );
  }

  private resolveGroupValues(group: Record<string, unknown>): unknown[] {
    const groupItems = Array.isArray(group?.['items'])
      ? (group['items'] as Record<string, unknown>[])
      : [];
    return groupItems
      .map((item) => item?.['value'])
      .filter((value, index, values) => {
        return values.findIndex((candidate) => this.isSameValue(candidate, value)) === index;
      });
  }

  private mergeSelectedGroupValues(current: unknown[], groupValues: unknown[]): unknown[] {
    const next = [...current];
    groupValues.forEach((groupValue) => {
      if (!next.some((selected) => this.isSameValue(selected, groupValue))) {
        next.push(groupValue);
      }
    });
    return next;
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

  private isOptionVisible(option: IOption): boolean {
    const rawCondition = String(option?.visibleIf ?? '').trim();

    if (!rawCondition) {
      return true;
    }

    try {
      const condition = this.normalizeOptionCondition(rawCondition);

      const result = this.expressionService.runPropertyConditionSync(
        this.dataService.getData(),

        condition,
      );

      return !!result;
    } catch {
      return true;
    }
  }

  private normalizeOptionCondition(condition: string): string {
    const withoutBraces = condition.replace(/{/g, '').replace(/}/g, '').trim();

    if (!withoutBraces) {
      return '';
    }

    return this.expressionService.applyContextToExpression(withoutBraces, this.model());
  }

  private slugify(value: string): string {
    return String(value ?? '')
      .toLowerCase()

      .replace(/[^a-z0-9]+/g, '-')

      .replace(/^-+/, '')

      .replace(/-+$/, '')

      .slice(0, 50);
  }

  private scheduleDropdownPositionCalculation(): void {
    this.cancelScheduledDropdownCalculation();

    if (!this.isOpen()) {
      return;
    }

    this.dropdownLayoutFrame = window.requestAnimationFrame(() => {
      this.dropdownLayoutFrame = null;
      this.calculateDropdownPosition();
    });
  }

  private cancelScheduledDropdownCalculation(): void {
    if (this.dropdownLayoutFrame === null) {
      return;
    }

    window.cancelAnimationFrame(this.dropdownLayoutFrame);
    this.dropdownLayoutFrame = null;
  }
}
