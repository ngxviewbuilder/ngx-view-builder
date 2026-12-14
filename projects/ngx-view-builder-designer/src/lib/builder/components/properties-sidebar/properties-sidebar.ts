import { BuilderViewportService } from '../../services/builder-viewport.service';
import { builderTestId } from '../../utils/builder-test-id';
import {
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { PropertyPanelRegistryService } from '@ngxviewbuilder/runtime';
import { EventService, LocalizationService } from '@ngxviewbuilder/runtime';
import { isTemplateContainerType } from '@ngxviewbuilder/runtime';
import { isGeneratedElementName, toElementCodeName } from '@ngxviewbuilder/runtime';
import { PropertiesService } from '../../services/properties.service';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { FileUploadModel } from '@ngxviewbuilder/runtime';
import { ElementBaseModel } from '@ngxviewbuilder/runtime';
import {
  ITextAttributeValueChangeEvent,
  TextAttribute,
} from '../attribute-components/text-attribute/text-attribute';
import { CheckboxAttribute } from '../attribute-components/checkbox-attribute/checkbox-attribute';
import { ChecklistAttribute } from '../attribute-components/checklist-attribute/checklist-attribute';
import { RICH_TEXT_DEFAULT_TOOLBAR_TOOLS } from '@ngxviewbuilder/runtime';
import { ExpressionService } from '@ngxviewbuilder/runtime';
import { IPropertyCategory } from '../../interfaces/property-category.interface';
import { propertyCategories } from '../../datasets/property-categories';
import { IPropertySection } from '../../interfaces/property-section.interface';
import { JsonPipe, NgClass } from '@angular/common';
import { TextAreaAttribute } from '../attribute-components/text-area-attribute/text-area-attribute';
import { SelectAttribute } from '../attribute-components/select-attribute/select-attribute';
import { ColumnsAttribute } from '../attribute-components/columns-attribute/columns-attribute';
import { NumberAttribute } from '../attribute-components/number-attribute/number-attribute';
import { OptionAttribute } from '../attribute-components/option-attribute/option-attribute';
import { ProgressFlowItemsAttribute } from '../attribute-components/progress-flow-items-attribute/progress-flow-items-attribute';
import { NavMenuItemsAttribute } from '../attribute-components/nav-menu-items-attribute/nav-menu-items-attribute';
import { SourceMapperAttribute } from '../attribute-components/source-mapper-attribute/source-mapper-attribute';
import { SizeAttribute } from '../attribute-components/size-attribute/size-attribute';
import { PaddingAttribute } from '../attribute-components/padding-attribute/padding-attribute';
import { ColorAttribute } from '../attribute-components/color-attribute/color-attribute';
import { IconAttribute } from '../attribute-components/icon-attribute/icon-attribute';
import { EventActionsAttribute } from '../attribute-components/event-actions-attribute/event-actions-attribute';
import { TableColumnsAttribute } from '../attribute-components/table-columns-attribute/table-columns-attribute';
import { SourceNameAttribute } from '../attribute-components/source-name-attribute/source-name-attribute';
import { TableStatusRulesAttribute } from '../attribute-components/table-status-rules-attribute/table-status-rules-attribute';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { ValidatorsAttribute } from '../attribute-components/validators-attribute/validators-attribute';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import {
  ITemplateFieldMapChangeEvent,
  TemplateNameAttribute,
} from '../attribute-components/template-name-attribute/template-name-attribute';
import { ModelService } from '@ngxviewbuilder/runtime';
import { ElementTypesEnum } from '@ngxviewbuilder/runtime';
import { HtmlCodeAttribute } from '../attribute-components/html-code-attribute/html-code-attribute';
import { FileAttribute } from '../attribute-components/file-attribute/file-attribute';
import { SelectButtonOptionsAttribute } from '../attribute-components/select-button-options-attribute/select-button-options-attribute';
import { TableRequestParamsAttribute } from '../attribute-components/table-request-params-attribute/table-request-params-attribute';
import { VariantRulesAttribute } from '../attribute-components/variant-rules-attribute/variant-rules-attribute';
import {
  ILogicAttributeValueChangeEvent,
  LogicAttribute,
} from '../attribute-components/logic-attribute/logic-attribute';
import { dynamicTableColumnProperties } from '../../datasets/properties/dynamic-table-column.property';
import {
  resolveTableColumnElementProperties,
  TABLE_COLUMN_ELEMENT_LABEL_KEY,
} from '../../datasets/properties/table-column-element.property';
import { TableCellElementRegistryService } from '@ngxviewbuilder/runtime';
import { EN_UI_DICTIONARY } from '@ngxviewbuilder/runtime';
import { PropertyValueNormalizerService } from '../../services/property-value-normalizer.service';
import { buildFocusKey } from '@ngxviewbuilder/runtime';
import { cloneValue } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { TooltipComponent } from '@ngxviewbuilder/runtime';
import { TemplateEngineService } from '@ngxviewbuilder/runtime';
import { UiTranslationService } from '@ngxviewbuilder/runtime';
import {
  DEFAULT_PROPERTY_SECTION_BY_CATEGORY,
  PROPERTY_SECTIONS,
} from '../../datasets/property-sections';
import { elements as builderElements } from '@ngxviewbuilder/runtime';
import { BuilderSearchInput } from '../builder-search-input/builder-search-input';
import { CustomPropertyAttribute } from '../attribute-components/custom-property-attribute/custom-property-attribute';
import { firstValueFrom, isObservable } from 'rxjs';

interface IResolvedPropertySection extends IPropertySection {
  propertyKeys: string[];
  sourceName: string;
}

interface IPropertySearchMatch {
  key: string;
  label: string;
  categoryName: string;
  categoryLabel: string;
  sectionName: string;
  sectionLabel: string;
}

const PROPERTY_DOC_ID_START = 1001;
const LOGIC_EXPRESSIONS_PROPERTY_KEY = '__logicExpressions';

@Component({
  selector: 'properties-sidebar',
  imports: [
    TextAttribute,
    CheckboxAttribute,
    ChecklistAttribute,
    NgClass,
    TextAreaAttribute,
    SelectAttribute,
    ColumnsAttribute,
    NumberAttribute,
    OptionAttribute,
    ProgressFlowItemsAttribute,
    NavMenuItemsAttribute,
    JsonPipe,
    SourceMapperAttribute,
    SizeAttribute,
    PaddingAttribute,
    ColorAttribute,
    IconAttribute,
    EventActionsAttribute,
    TableColumnsAttribute,
    SourceNameAttribute,
    TableStatusRulesAttribute,
    ValidatorsAttribute,
    TemplateNameAttribute,
    HtmlCodeAttribute,
    FileAttribute,
    SelectButtonOptionsAttribute,
    TableRequestParamsAttribute,
    VariantRulesAttribute,
    LogicAttribute,
    UiTranslatePipe,
    NvbIcon,
    TooltipComponent,
    BuilderSearchInput,
    CustomPropertyAttribute,
    NgComponentOutlet,
  ],
  templateUrl: './properties-sidebar.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './properties-sidebar.scss',
})
export class PropertiesSidebar implements OnInit, OnDestroy {
  /** Test ids: `builder-properties-sidebar-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('properties-sidebar');

  properties = signal<Record<string, PropertyModel>>({});
  propertyKeys = signal<string[]>([]);
  propertyCategories = signal<IPropertyCategory[]>([]);
  propertySections = signal<Record<string, IResolvedPropertySection[]>>({});
  propertySearchTerm = signal<string>('');
  logicExpressionKeys = signal<string[]>([]);

  /**
   * Property keys of the focused table column that belong to its hosted cell
   * element rather than to the column itself. Rebuilt on every getProperties().
   */
  private tableColumnElementPropertyKeys = new Set<string>();
  highlightedPropertyKey = signal<string | null>(null);
  element = signal<any>(undefined);
  selectedCategory = signal<string>(null);
  propertyRenderVersion = signal<number>(0);
  propertyHintVisible = signal<boolean>(false);
  propertyHintText = signal<string | null>(null);
  propertyHintMetaText = signal<string | null>(null);
  propertyHintTop = signal<number | null>(null);
  propertyHintLeft = signal<number | null>(null);
  private eventService = inject(EventService);
  /** Touch layout: the empty-state tips talk about taps, not double-clicks and keys. */
  readonly viewport = inject(BuilderViewportService);
  private hostElement = inject(ElementRef<HTMLElement>);
  private propertiesService = inject(PropertiesService);
  private expressionService = inject(ExpressionService);
  private structureService = inject(CreatorStructureService);
  private localizationService = inject(LocalizationService);
  private modelService = inject(ModelService);
  private valueNormalizer = inject(PropertyValueNormalizerService);
  private templateEngineService = inject(TemplateEngineService);
  private uiTranslationService = inject(UiTranslationService);
  private tableCellElementRegistry = inject(TableCellElementRegistryService);
  private propertyPanelRegistry = inject(PropertyPanelRegistryService);

  /** Sections plugins add for the selected element, after the built-in categories. */
  readonly pluginPanels = computed(() => {
    const element = this.element() as Record<string, unknown> | null | undefined;
    if (!element || String(element['propertyType'] ?? '') === 'tableColumn') {
      return [];
    }
    return this.propertyPanelRegistry.panelsFor(String(element['type'] ?? ''));
  });
  private readonly switchableInputTypes = new Set<string>([
    ElementTypesEnum.TEXT,
    ElementTypesEnum.NUMBER,
    ElementTypesEnum.SLIDER,
    ElementTypesEnum.TEXTAREA,
    ElementTypesEnum.SELECT,
    ElementTypesEnum.AUTOCOMPLETE,
    ElementTypesEnum.MULTI_SELECT,
    ElementTypesEnum.RADIO,
    ElementTypesEnum.SELECT_BUTTON,
    ElementTypesEnum.CHECKBOX,
    ElementTypesEnum.SINGLE_CHECKBOX,
    ElementTypesEnum.TOGGLE_SWITCH,
    ElementTypesEnum.DATEPICKER,
  ]);
  private readonly propertyDocIdMap = this.buildPropertyDocIdMap();
  private propertyHintShowTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private propertyHintHideTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private propertyHighlightTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private readonly onElementFocusHandler = (event: { payload?: unknown }): void => {
    if (this.reannouncingFocus && event?.payload === this.element()) {
      // Our own echo after a rename: the canvas needs it, this panel is already right.
      return;
    }
    if (!event?.payload) {
      // Nothing selected any more (the element or its page was deleted): show the empty
      // panel instead of the properties of something that is gone.
      this.element.set(undefined);
      return;
    }
    const focusedElement = this.resolveIncomingFocusedElement(event.payload as ElementBaseModel);
    const propertyType =
      String((focusedElement as any)?.propertyType ?? '').trim() ||
      String((focusedElement as any)?.type ?? '').trim();
    if (!propertyType) {
      return;
    }
    this.element.set(focusedElement);
    this.getProperties(propertyType);
    this.propertyRenderVersion.update((value) => value + 1);
  };
  private readonly onAfterPropertyChangedHandler = (): void => {
    this.reloadFocusedElementProperties();
  };
  ngOnInit(): void {
    this.eventService.onElementFocus.add(this.onElementFocusHandler);
    this.eventService.afterPropertyChanged.add(this.onAfterPropertyChangedHandler);
    const selectedCategory = localStorage.getItem('selectedCategory');
    if (selectedCategory) {
      this.selectedCategory.set(selectedCategory);
    } else {
      this.selectedCategory.set('general');
    }
  }
  ngOnDestroy(): void {
    this.eventService.onElementFocus.remove(this.onElementFocusHandler);
    this.eventService.afterPropertyChanged.remove(this.onAfterPropertyChangedHandler);
    this.clearPropertyHintShowTimeout();
    this.clearPropertyHintHideTimeout();
    this.clearPropertyHighlightTimeout();
  }
  /** The name a plugin panel keys its data by: dynamic and object panel children by their path. */
  resolvePluginPanelElementName(): string {
    const element = this.element() as Record<string, unknown> | null | undefined;
    // `billing.template.city` is addressed as `billing.city`, the same path the AI API uses.
    const schemaPath = String(element?.['schemaPath'] ?? '').trim();
    return schemaPath
      ? schemaPath.replace(/\.template\./g, '.')
      : String(element?.['name'] ?? '').trim();
  }
  selectCategory(categoryName: string) {
    localStorage.setItem('selectedCategory', categoryName);
    this.selectedCategory.set(categoryName);
  }
  onPropertySearchInput(event: Event): void {
    const target = event?.target as HTMLInputElement | null;
    this.propertySearchTerm.set(String(target?.value ?? ''));
    this.syncSelectedCategoryWithVisibleProperties();
  }
  clearPropertySearch(): void {
    this.propertySearchTerm.set('');
  }
  getPropertySearchMatches(): IPropertySearchMatch[] {
    const normalizedTerm = this.normalizeSearchTerm(this.propertySearchTerm());
    if (!normalizedTerm) {
      return [];
    }

    const matches: IPropertySearchMatch[] = [];
    const properties = this.properties();
    const categoriesMap = propertyCategories;

    this.propertyKeys().forEach((key) => {
      const property = properties[key];
      if (
        !property ||
        property.hidden ||
        !this.matchesPropertySearch(key, property, normalizedTerm)
      ) {
        return;
      }
      const categoryName = String(property.category ?? 'general').trim() || 'general';
      const sectionName = this.resolveSectionName(property);
      matches.push({
        key,
        label: this.resolvePropertySearchLabel(key, property),
        categoryName,
        categoryLabel:
          String(categoriesMap[categoryName]?.label ?? categoryName).trim() || categoryName,
        sectionName,
        sectionLabel:
          String(PROPERTY_SECTIONS[sectionName]?.label ?? sectionName).trim() || sectionName,
      });
    });

    return matches.slice(0, 24);
  }
  navigateToProperty(match: IPropertySearchMatch): void {
    const categoryName = String(match?.categoryName ?? '').trim();
    const propertyKey = String(match?.key ?? '').trim();
    if (!categoryName || !propertyKey) {
      return;
    }

    this.selectCategory(categoryName);
    this.highlightedPropertyKey.set(propertyKey);
    this.propertyRenderVersion.update((value) => value + 1);
    this.focusPropertyRow(propertyKey);
    this.clearPropertyHighlightTimeout();
    this.propertyHighlightTimeoutId = setTimeout(() => {
      this.highlightedPropertyKey.set(null);
      this.propertyHighlightTimeoutId = null;
    }, 2200);
  }
  resolveFocusedElementOwnerFocusKey(): string {
    return buildFocusKey(this.element());
  }

  getFocusedElementDisplayLabel(): string {
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    if (!focusedElement) {
      return this.uiTranslationService.translate('properties.nothingSelected', 'Nothing selected');
    }

    const propertyType = String(focusedElement['propertyType'] ?? '').trim();
    if (propertyType === 'tableColumn') {
      const columnType =
        String(focusedElement['type'] ?? '').trim() === 'element'
          ? String(focusedElement['elementType'] ?? '').trim() || 'element'
          : String(focusedElement['type'] ?? '').trim();
      const fallback =
        this.resolveElementDefinitionLabel(columnType) ||
        this.uiTranslationService.translate('dynamicTable.column', 'Table column');
      return this.uiTranslationService.translate(`dynamicTable.col.${columnType}`, fallback);
    }

    const elementType = String(focusedElement['type'] ?? '').trim();
    if (elementType) {
      const fallback =
        this.resolveElementDefinitionLabel(elementType) ||
        String(focusedElement['label'] ?? focusedElement['name'] ?? elementType).trim() ||
        elementType;
      return this.uiTranslationService.translate(`element.${elementType}`, fallback);
    }

    return (
      String(focusedElement['label'] ?? focusedElement['name'] ?? '').trim() ||
      this.uiTranslationService.translate('properties.noSelection', 'Select element')
    );
  }

  getFocusedElementMetaLabel(): string {
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    return String(focusedElement?.['name'] ?? '').trim();
  }

  private getProperties(type: string): void {
    this.propertyKeys.set([]);
    const resolvedType = String(type ?? '').trim();
    const resolvedElementType = resolvedType === 'tableColumn' ? '' : resolvedType;
    const baseProperties = this.propertiesService.getProperties(type) ?? {};
    const resolvedProperties = this.resolveFocusedElementProperties(baseProperties);
    const newProperties: Record<string, PropertyModel> = {};
    Object.keys(resolvedProperties).forEach((key) => {
      const baseProp = resolvedProperties[key];
      newProperties[key] = {
        ...baseProp,
        // The cell element picker is filled from the registry, so custom element
        // types registered by the host appear next to the built-in ones.
        choices:
          key === 'elementType' && resolvedType === 'tableColumn'
            ? this.tableCellElementRegistry
                .getTypes()
                .map((entry) => ({ label: entry.label, value: entry.type }))
            : baseProp.choices,
        value:
          key === 'type' && resolvedElementType
            ? resolvedElementType
            : this.getPropertyValue(key, baseProp.type),
      };
    });
    const logicExpressionKeys = this.resolveLogicExpressionKeys(newProperties);
    logicExpressionKeys.forEach((key) => {
      newProperties[key] = {
        ...newProperties[key],
        hidden: true,
      };
    });
    this.logicExpressionKeys.set(logicExpressionKeys);
    if (logicExpressionKeys.length) {
      newProperties[LOGIC_EXPRESSIONS_PROPERTY_KEY] = new PropertyModel({
        type: 'logicExpressions',
        label: 'Expressions',
        category: 'logic',
        section: 'logicValue',
        order: 525,
      });
    }
    const orderedPropertyKeys = this.sortPropertyKeys(Object.keys(newProperties), newProperties);
    this.properties.set(newProperties);
    this.propertyKeys.set(orderedPropertyKeys);
    this.propertySections.set(this.buildPropertySections(orderedPropertyKeys, newProperties));
    const categories: IPropertyCategory[] = [];
    Object.values(newProperties).forEach((prop) => {
      const category = prop.category;
      if (!categories.some((c) => c.name === category)) {
        categories.push(
          propertyCategories[category] ?? {
            name: category,
            label: category,
            icon: 'category',
            order: 1000,
          },
        );
      }
    });
    this.propertyCategories.set(this.sortPropertyCategories(categories));
    if (!categories.some((category) => category.name === this.selectedCategory())) {
      const fallbackCategory = categories[0]?.name ?? 'general';
      this.selectedCategory.set(fallbackCategory);
      localStorage.setItem('selectedCategory', fallbackCategory);
    }
    this.setConditions();
  }
  getSectionsForCategory(categoryName: string): IResolvedPropertySection[] {
    return this.propertySections()[String(categoryName ?? '').trim()] ?? [];
  }
  categoryHasVisibleProperties(categoryName: string): boolean {
    return this.getVisibleSectionsForCategory(categoryName).length > 0;
  }
  hasVisibleProperties(propertyKeys: string[]): boolean {
    const normalizedTerm = this.normalizeSearchTerm(this.propertySearchTerm());
    return (propertyKeys ?? []).some((key) => {
      const property = this.properties()[key];
      return (
        Boolean(property) &&
        !property.hidden &&
        (!normalizedTerm || this.matchesPropertySearch(key, property, normalizedTerm))
      );
    });
  }
  private getPropertyValue(key: string, type: string): any {
    if (this.isTableColumnElementPropertyKey(key)) {
      return this.getTableColumnElementPropertyValue(key, type);
    }
    const elementValue = this.element()[key];
    if (key === 'defaultValue') {
      return this.serializeDefaultValue(elementValue);
    }
    if (key === 'toolbarTools') {
      // Unset means the basic toolbar, so that is what the checkboxes show.
      return Array.isArray(elementValue)
        ? [...elementValue]
        : [...RICH_TEXT_DEFAULT_TOOLBAR_TOOLS];
    }
    if (key === 'storageMode' && this.element()?.['type'] === 'fileUpload') {
      return FileUploadModel.resolveStorageMode(
        elementValue,
        this.element()?.['uploadDataSourceName'],
      );
    }
        if (key === 'valueStorageType') {
      const normalizedStorageType = String(elementValue ?? '')
        .trim()
        .toLowerCase();
      return normalizedStorageType === 'string' ? 'string' : 'number';
    }
    if (key === 'visualFormatUseGrouping') {
      return elementValue === undefined || elementValue === null ? true : Boolean(elementValue);
    }
    if (key === 'totalUseGrouping') {
      if (elementValue !== undefined && elementValue !== null) {
        return Boolean(elementValue);
      }
      const visualFormatEnabled = Boolean(this.element()?.['visualFormatEnabled']);
      if (!visualFormatEnabled) {
        return false;
      }
      const visualGrouping = this.element()?.['visualFormatUseGrouping'];
      return visualGrouping === undefined || visualGrouping === null
        ? true
        : Boolean(visualGrouping);
    }
    if (
      key === 'format' &&
      type === 'select' &&
      (elementValue === undefined || elementValue === null)
    ) {
      const elementType = String(this.element()?.['type'] ?? '').trim();
      return elementType === 'timePicker' ? 'locale' : '';
    }
    if (key === 'inheritParentState') {
      const explicitInherit = this.element()?.['inheritParentState'];
      if (explicitInherit !== undefined && explicitInherit !== null) {
        return Boolean(explicitInherit);
      }
      return !Boolean(this.element()?.['ignoreParentState']);
    }
    if (key === 'readOnly') {
      return (
        Boolean(elementValue) ||
        String(this.element()?.['status'] ?? '')
          .trim()
          .toLowerCase() === 'readonly'
      );
    }
    if (type === 'checkbox') {
      return elementValue === undefined ? false : elementValue;
    }
    if (
      type === 'options' ||
      type === 'selectButtonOptions' ||
      type === 'tableRequestParams' ||
      type === 'eventActions' ||
      type === 'tableColumns' ||
      type === 'tableStatusRules'
    ) {
      return this.normalizeArrayPropertyValue(elementValue);
    }
    return elementValue ?? null;
  }
  setPropertyValue(property: PropertyModel, key: string): void {
    const focusedElement = this.element();
    if (!focusedElement) {
      return;
    }
    const changeResult = this.applyPropertyChange(focusedElement, property, key);
    if (!changeResult.shouldEmit) {
      return;
    }

    this.clearReferencedTemplateNameForFocusedElement(key, changeResult.changedValue);
    this.emitPropertyChangedEvent(key, changeResult.changedValue);
    if (key === 'label') {
      this.scheduleNameFromLabel();
    }
  }

  private reannouncingFocus = false;

  /**
   * The canvas marks the selection by a key built from the name, so after a rename the
   * box no longer looked selected. Announce the same element again once the canvas has
   * redrawn, without rebuilding this panel (that would drop focus from the field typed in).
   */
  private reannounceFocus(): void {
    const name = String(this.element()?.name ?? '');
    setTimeout(() => {
      // The panel may hold a refreshed reference by now, so match by name.
      const current = this.element();
      if (!current || String(current.name ?? '') !== name) {
        return;
      }
      this.reannouncingFocus = true;
      try {
        this.eventService.onElementFocus.fire({ payload: current });
      } finally {
        this.reannouncingFocus = false;
      }
    });
  }

  /** Names this session derived from a label; they keep following it until edited by hand. */
  private labelDerivedNames = new Set<string>();

  private labelRenameTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * While an element still has its generated code name (text3), typing a label renames it
   * to match: "First name" gives firstName. Once someone types a name of their own, it is
   * left alone. Waits for a pause in typing so references are not rewritten per keystroke.
   */
  private scheduleNameFromLabel(): void {
    const element = this.element() as ElementBaseModel | null | undefined;
    if (!element || (element as any).propertyType === 'tableColumn') {
      return;
    }
    const name = String(element.name ?? '').trim();
    const type = String(element.type ?? '').trim();
    if (!name || type === 'page') {
      return;
    }
    if (!isGeneratedElementName(name, type) && !this.labelDerivedNames.has(name)) {
      return;
    }
    if (this.labelRenameTimer) {
      clearTimeout(this.labelRenameTimer);
    }
    this.labelRenameTimer = setTimeout(() => {
      this.labelRenameTimer = null;
      if (this.element() !== element || String(element.name ?? '').trim() !== name) {
        return;
      }
      const base = toElementCodeName(String(element.label ?? ''));
      const nameProperty = this.properties()['name'];
      if (!base || base === name || !nameProperty) {
        return;
      }
      const parent = element.parentElement;
      const owner =
        parent && isTemplateContainerType(parent.type) && parent.template?.[name] ? parent : null;
      let candidate = base;
      for (let index = 2; this.structureService.checkNameExistIn(owner, candidate); index += 1) {
        candidate = `${base}${index}`;
      }
      nameProperty.value = candidate;
      this.setPropertyValue(nameProperty, 'name');
      if (nameProperty.error) {
        return;
      }
      this.labelDerivedNames.delete(name);
      this.labelDerivedNames.add(candidate);
      this.propertyRenderVersion.update((value) => value + 1);
    }, 600);
  }

  private clearReferencedTemplateNameForFocusedElement(key: string, changedValue: unknown): void {
    if (String(changedValue ?? '').trim().length > 0) {
      return;
    }
    const templateNameKey = this.resolveTemplateNameKeyFromFallback(key);
    if (!templateNameKey) {
      return;
    }
    const nameProperty = this.properties()[templateNameKey];
    if (!nameProperty || nameProperty.type !== 'templateName') {
      return;
    }
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    if (!focusedElement || !String(focusedElement[templateNameKey] ?? '').trim()) {
      return;
    }
    nameProperty.value = '';
    nameProperty.error = null;
    const fieldMapKey = this.resolveTemplateFieldMapKey(templateNameKey);
    if (String(focusedElement['propertyType'] ?? '').trim() === 'tableColumn') {
      this.updateTableColumnProperty(focusedElement, templateNameKey, '');
      this.updateTableColumnProperty(this.element() as Record<string, unknown>, fieldMapKey, {});
      return;
    }
    focusedElement[templateNameKey] = '';
    this.syncElementPropertyToStructure(
      focusedElement as unknown as ElementBaseModel,
      templateNameKey,
      '',
    );
    focusedElement[fieldMapKey] = {};
    this.syncElementPropertyToStructure(
      focusedElement as unknown as ElementBaseModel,
      fieldMapKey,
      {},
    );
  }

  private resolveTemplateNameKeyFromFallback(key: string): string | null {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return null;
    }
    if (normalizedKey === 'template') {
      return 'templateName';
    }
    if (normalizedKey.endsWith('Template')) {
      return `${normalizedKey}Name`;
    }
    return null;
  }

  getTemplateFieldMap(propertyKey: string): Record<string, string> {
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    if (!focusedElement) {
      return {};
    }
    return this.normalizeTemplateFieldMap(
      focusedElement[this.resolveTemplateFieldMapKey(propertyKey)],
    );
  }

  setTemplateFieldMapValue(change: ITemplateFieldMapChangeEvent): void {
    const focusedElement = this.element();
    if (!focusedElement) {
      return;
    }
    const fieldMapKey =
      String(change?.fieldMapKey ?? '').trim() ||
      this.resolveTemplateFieldMapKey(change?.propertyKey ?? '');
    const nextFieldMap = this.normalizeTemplateFieldMap(change?.value);

    if (focusedElement?.propertyType === 'tableColumn') {
      this.updateTableColumnProperty(focusedElement, fieldMapKey, nextFieldMap);
      this.emitPropertyChangedEvent(fieldMapKey, nextFieldMap);
      return;
    }

    focusedElement[fieldMapKey] = nextFieldMap;
    this.syncElementPropertyToStructure(focusedElement, fieldMapKey, nextFieldMap);
    this.refreshFocusedElementReference(String(focusedElement?.name ?? ''));
    this.emitPropertyChangedEvent(fieldMapKey, nextFieldMap);
  }

  setTextPropertyValue(change: ITextAttributeValueChangeEvent, key: string): void {
    const property = change?.property;
    if (!property) {
      return;
    }

    const ownerFocusKey = String(change?.ownerFocusKey ?? '').trim();
    const currentFocusKey = buildFocusKey(this.element());
    const ownerElement =
      change?.ownerElement && typeof change.ownerElement === 'object'
        ? (change.ownerElement as ElementBaseModel)
        : null;

    if (
      key === 'name' &&
      ownerElement &&
      ownerFocusKey &&
      currentFocusKey &&
      ownerFocusKey !== currentFocusKey
    ) {
      this.setDetachedElementNamePropertyValue(ownerElement, property, key);
      return;
    }

    this.setPropertyValue(property, key);
  }

  setLogicPropertyValue(change: ILogicAttributeValueChangeEvent): void {
    const key = String(change?.key ?? '').trim();
    const property = change?.property;
    if (!key || !property) {
      return;
    }
    this.setPropertyValue(property, key);
  }

  private applyPropertyChange(
    focusedElement: any,
    property: PropertyModel,
    key: string,
  ): { shouldEmit: boolean; changedValue: unknown } {
    if (focusedElement?.propertyType === 'tableColumn') {
      if (this.isTableColumnElementPropertyKey(key)) {
        this.updateTableColumnElementProperty(focusedElement, key, property.value);
      } else {
        this.updateTableColumnProperty(focusedElement, key, property.value);
      }
      if (key === 'type' || key === 'elementType') {
        this.resetTableColumnHostedElement(key, property.value);
      }
      this.applyDependentPropertyDefaults(key, property);
      this.syncReferencedTemplateFallbackForFocusedElement(key);
      property.error = null;
      this.runPropertyConditions(property);
      // Switching the column to/from `element`, or picking another cell element,
      // changes which properties the column exposes - rebuild the whole sheet.
      if (key === 'type' || key === 'elementType') {
        this.getProperties('tableColumn');
      }
      return { shouldEmit: true, changedValue: property.value };
    }

    if (key === 'type') {
      return this.applyElementTypeChange(property);
    }

    if (key === 'name') {
      return this.applyElementNameChange(key, property);
    }

    if (key === 'inheritParentState') {
      return this.applyInheritParentStateChange(property);
    }

    if (key === 'readOnly') {
      return this.applyReadOnlyPropertyChange(property);
    }

    return this.applyDefaultPropertyChange(property, key);
  }

  private applyElementTypeChange(property: PropertyModel): {
    shouldEmit: boolean;
    changedValue: unknown;
  } {
    const nextType = String(property.value ?? '').trim();
    if (nextType === String(this.element()?.type ?? '').trim()) {
      property.error = null;
      return { shouldEmit: false, changedValue: property.value };
    }

    const convertedElement = this.convertFocusedElementType(nextType);
    if (!convertedElement) {
      property.error = 'Failed to change element type.';
      return { shouldEmit: false, changedValue: property.value };
    }

    property.error = null;
    property.value = convertedElement.type;
    this.refreshFocusedElementReference(String(convertedElement.name ?? ''));
    this.getProperties(String(convertedElement.type ?? '').trim());

    return { shouldEmit: true, changedValue: convertedElement.type };
  }

  private applyElementNameChange(
    key: string,
    property: PropertyModel,
  ): { shouldEmit: boolean; changedValue: unknown } {
    const currentName = String(this.element()?.[key] ?? '').trim();
    const nextName = String(property.value ?? '').trim();

    if (!nextName) {
      property.error = 'Name (code) cannot be empty';
      property.value = currentName;
      return { shouldEmit: false, changedValue: currentName };
    }

    if (nextName === currentName) {
      property.error = null;
      property.value = currentName;
      return { shouldEmit: false, changedValue: property.value };
    }

    // Inside a dynamic or object panel a name only has to be unique among its siblings.
    const parent = this.element()?.parentElement;
    const owner =
      parent && isTemplateContainerType(parent.type) && parent.template?.[currentName] ? parent : null;
    const nameExists = this.structureService.checkNameExistIn(owner, nextName);
    if (nameExists) {
      property.error = owner ? 'Another element in this panel already uses this name' : 'Element name is already in use';
      return { shouldEmit: false, changedValue: property.value };
    }

    if (owner) {
      this.structureService.updateNameInTemplate(owner, currentName, nextName);
    } else {
      this.structureService.updateName(this.element()?.name, nextName);
    }
    this.element()[key] = nextName;
    this.refreshFocusedElementReference(nextName);
    property.value = nextName;
    property.error = null;
    this.reannounceFocus();

    return { shouldEmit: true, changedValue: nextName };
  }

  private setDetachedElementNamePropertyValue(
    targetElement: ElementBaseModel,
    property: PropertyModel,
    key: string,
  ): void {
    if (
      !targetElement ||
      String((targetElement as any)?.propertyType ?? '').trim() === 'tableColumn'
    ) {
      this.setPropertyValue(property, key);
      return;
    }

    const currentName = String(targetElement?.[key] ?? '').trim();
    const nextName = String(property.value ?? '').trim();

    if (!nextName) {
      property.error = 'Name (code) cannot be empty';
      property.value = currentName;
      return;
    }

    if (nextName === currentName) {
      property.error = null;
      property.value = currentName;
      return;
    }

    if (this.structureService.checkNameExist(nextName)) {
      property.error = 'Element name is already in use';
      return;
    }

    this.structureService.updateName(currentName, nextName);
    targetElement[key] = nextName;
    property.value = nextName;
    property.error = null;
    this.eventService.afterPropertyChanged.fire({
      payload: {
        key,
        value: nextName,
        elementName: nextName,
      },
    });
  }

  private applyDefaultPropertyChange(
    property: PropertyModel,
    key: string,
  ): { shouldEmit: boolean; changedValue: unknown } {
    const nextValue =
      key === 'defaultValue' ? this.parseDefaultValueInput(property.value) : property.value;
    this.remapListTranslations(key, this.element()[key], nextValue);
    this.element()[key] = nextValue;
    this.syncElementPropertyToStructure(this.element(), key, nextValue);
    this.applyDependentPropertyDefaults(key, property);
    this.syncReferencedTemplateFallbackForFocusedElement(key);
    this.refreshFocusedElementReference(String(this.element()?.name ?? ''));
    property.error = null;
    if (key === 'defaultValue') {
      property.value = this.serializeDefaultValue(nextValue);
    }
    this.runPropertyConditions(property);

    return { shouldEmit: true, changedValue: nextValue };
  }

  /**
   * Translations of a list (columns, options, tabs, steps...) are keyed by index. When the
   * list is reordered or an item removed, they follow their item instead of staying on
   * whatever landed at the old index.
   */
  private remapListTranslations(key: string, previous: unknown, next: unknown): void {
    if (!Array.isArray(previous) || !Array.isArray(next) || previous === next) {
      return;
    }
    const element = this.element() as Record<string, unknown> | null | undefined;
    const elementName = String(element?.['name'] ?? '').trim();
    const structure = this.structureService.getStructure();
    if (!elementName || element?.['propertyType'] === 'tableColumn' || !structure?.elements?.[elementName]) {
      return;
    }
    this.localizationService.remapListTranslations(
      structure,
      `elements.${elementName}.${key}`,
      previous,
      next,
    );
  }

  private applyDependentPropertyDefaults(key: string, property: PropertyModel): void {
    if (key !== 'visualFormatEnabled' || !Boolean(property.value)) {
      return;
    }
    const dependentKey = 'visualFormatUseGrouping';
    const dependentProperty = this.properties()[dependentKey];
    if (!dependentProperty || this.focusedElementHasProperty(dependentKey)) {
      return;
    }

    dependentProperty.value = true;
    this.setFocusedElementPropertyValue(dependentKey, true);
  }

  private resetHiddenDependentProperty(key: string, property: PropertyModel): void {
    this.deleteFocusedElementProperty(key);
    property.value = this.getPropertyValue(key, property.type);
    property.expresionValue = null;
    property.error = null;
  }

  private focusedElementHasProperty(key: string): boolean {
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    return Boolean(focusedElement && Object.prototype.hasOwnProperty.call(focusedElement, key));
  }

  private setFocusedElementPropertyValue(key: string, value: unknown): void {
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    if (!focusedElement) {
      return;
    }
    if (focusedElement['propertyType'] === 'tableColumn') {
      if (this.isTableColumnElementPropertyKey(key)) {
        this.updateTableColumnElementProperty(focusedElement, key, value);
      } else {
        this.updateTableColumnProperty(focusedElement, key, value);
      }
      return;
    }
    focusedElement[key] = value;
    this.syncElementPropertyToStructure(focusedElement as unknown as ElementBaseModel, key, value);
  }

  private deleteFocusedElementProperty(key: string): void {
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    if (!focusedElement) {
      return;
    }
    if (focusedElement['propertyType'] === 'tableColumn') {
      if (this.isTableColumnElementPropertyKey(key)) {
        this.deleteTableColumnElementProperty(focusedElement, key);
        return;
      }
      this.deleteTableColumnProperty(focusedElement, key);
      return;
    }
    delete focusedElement[key];
    this.deleteElementPropertyFromStructure(focusedElement as unknown as ElementBaseModel, key);
  }

  private applyInheritParentStateChange(property: PropertyModel): {
    shouldEmit: boolean;
    changedValue: unknown;
  } {
    const nextValue = Boolean(property.value);
    const element = this.element();
    element['inheritParentState'] = nextValue;
    delete element['ignoreParentState'];
    this.syncElementPropertyToStructure(element, 'inheritParentState', nextValue);
    this.deleteElementPropertyFromStructure(element, 'ignoreParentState');
    this.refreshFocusedElementReference(String(element?.name ?? ''));
    property.error = null;
    property.value = nextValue;
    this.runPropertyConditions(property);

    // A DynamicPanel/DynamicTable row's cascaded disabled/readOnly state is only recomputed
    // when its owning container resyncs its rows. Toggling this flag alone doesn't change any
    // data value, so nothing would otherwise trigger that resync for already-existing rows.
    this.structureService.onElementChanging.fire({
      sender: element,
      schemaPath: element?.schemaPath ?? '',
      key: 'inheritParentState',
      newValue: nextValue,
      oldValue: !nextValue,
    });

    return { shouldEmit: true, changedValue: nextValue };
  }

  private applyReadOnlyPropertyChange(property: PropertyModel): {
    shouldEmit: boolean;
    changedValue: unknown;
  } {
    const nextValue = Boolean(property.value);
    this.element()['readOnly'] = nextValue;
    if (String(this.element()?.['status'] ?? '').trim()) {
      delete this.element()['status'];
      this.deleteElementPropertyFromStructure(this.element(), 'status');
    }
    this.syncElementPropertyToStructure(this.element(), 'readOnly', nextValue);
    this.syncReferencedTemplateFallbackForFocusedElement('readOnly');
    this.refreshFocusedElementReference(String(this.element()?.name ?? ''));
    property.error = null;
    property.value = nextValue;
    this.runPropertyConditions(property);

    return { shouldEmit: true, changedValue: nextValue };
  }

  private emitPropertyChangedEvent(key: string, changedValue: unknown): void {
    this.eventService.afterPropertyChanged.fire({
      payload: {
        key,
        value: changedValue,
        elementName:
          this.element()?.propertyType === 'tableColumn'
            ? this.element()?.__tableParent?.name
            : this.element()?.name,
      },
    });
  }
  setConditions(): void {
    const evaluations: Promise<unknown>[] = [];
    Object.entries(this.properties()).forEach(([key, property]) => {
      if (this.isGroupedLogicPropertyKey(key)) {
        property.hidden = true;
        return;
      }
      if (property?.hiddenIf) {
        evaluations.push(
          this.expressionService
            .runPropertyCondition(this.properties(), property.hiddenIf)
            .then((result) => {
              property.hidden = Boolean(result);
            })
            .catch(() => {
              property.hidden = false;
            }),
        );
      } else {
        property.hidden = false;
      }
      if (property?.loadChoices) {
        evaluations.push(this.resolveLoadChoices(key, property));
      }
    });
    void Promise.allSettled(evaluations).then(() => {
      this.syncSelectedCategoryWithVisibleProperties();
      this.propertyRenderVersion.update((v) => v + 1);
    });
  }
  runPropertyConditions(property: PropertyModel): void {
    if (property?.applyConditions && this.properties()) {
      const evaluations: Promise<unknown>[] = [];
      property?.applyConditions.forEach((attribute) => {
        if (this.properties()[attribute]?.hiddenIf) {
          if (this.isGroupedLogicPropertyKey(attribute)) {
            const targetProperty = this.properties()[attribute];
            if (targetProperty) {
              targetProperty.hidden = true;
            }
            return;
          }
          evaluations.push(
            this.expressionService
              .runPropertyCondition(this.properties(), this.properties()[attribute].hiddenIf)
              .then((result) => {
                const targetProperty = this.properties()[attribute];
                if (targetProperty) {
                  const isHidden = Boolean(result);
                  targetProperty.hidden = isHidden;
                  if (isHidden) {
                    this.resetHiddenDependentProperty(attribute, targetProperty);
                  }
                }
              })
              .catch(() => {
                const targetProperty = this.properties()[attribute];
                if (targetProperty) {
                  targetProperty.hidden = false;
                }
              }),
          );
        }
        if (this.properties()[attribute]?.expression) {
          evaluations.push(
            this.expressionService
              .runPropertyCondition(this.properties(), this.properties()[attribute].expression)
              .then((result) => {
                const targetProperty = this.properties()[attribute];
                if (targetProperty) {
                  targetProperty.expresionValue = (result as PropertyModel).value;
                }
              })
              .catch(() => {
                const targetProperty = this.properties()[attribute];
                if (targetProperty) {
                  targetProperty.expresionValue = null;
                }
              }),
          );
        }
        if (this.properties()[attribute]?.loadChoices) {
          evaluations.push(this.resolveLoadChoices(attribute, this.properties()[attribute]));
        }
      });
      void Promise.allSettled(evaluations).then(() => {
        this.syncSelectedCategoryWithVisibleProperties();
        this.propertyRenderVersion.update((v) => v + 1);
      });
    }
  }

  private resolveLoadChoices(key: string, property: PropertyModel): Promise<unknown> {
    const result = property.loadChoices(this.properties());
    const asPromise = isObservable(result) ? firstValueFrom(result) : result;
    return asPromise
      .then((choices) => {
        property.choices = choices;
        this.normalizeDynamicChoiceValue(key, property);
      })
      .catch(() => {});
  }

  private normalizeDynamicChoiceValue(key: string, property: PropertyModel): void {
    if (key !== 'format' || !Array.isArray(property.choices) || property.choices.length === 0) {
      return;
    }

    const value = String(property.value ?? '');
    const hasValue = property.choices.some((choice) => String(choice.value ?? '') === value);

    if (hasValue) {
      return;
    }

    const fallbackValue = String(property.choices[0]?.value ?? '');
    property.value = fallbackValue;

    if (fallbackValue) {
      this.setFocusedElementPropertyValue(key, fallbackValue);
    } else {
      this.deleteFocusedElementProperty(key);
    }
  }
  private normalizeArrayPropertyValue(value: unknown): unknown[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return [...value];
  }
  getPropertyDocId(key: string): string {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return String(PROPERTY_DOC_ID_START);
    }
    return this.propertyDocIdMap[normalizedKey] ?? this.buildFallbackPropertyDocId(normalizedKey);
  }
  getPropertyDocAnchor(key: string): string {
    const docId = this.getPropertyDocId(key);
    return docId ? `property-${docId}` : 'property-reference';
  }
  getPropertyHint(key: string, type: string): string | null {
    const property = this.properties()[String(key ?? '').trim()];
    const explicitHint = String(property?.hint ?? '').trim();
    if (explicitHint) {
      return explicitHint;
    }
    const mappedHint = this.uiTranslationService.getPropertyHint(key);
    if (mappedHint) {
      return mappedHint;
    }
    const typeHint = this.uiTranslationService.getPropertyTypeHint(type);
    const fallback = this.buildAutoPropertyHint(key, property, typeHint);
    return fallback || null;
  }
  getPropertyHintMetaText(key: string): string {
    return `ID: ${this.getPropertyDocId(key)}`;
  }
  setPropertyHintVisible(
    visible: boolean,
    hint?: string | null,
    event?: Event,
    propertyKey?: string,
  ): void {
    const normalizedHint = String(hint ?? '').trim();
    if (!visible || !normalizedHint) {
      this.schedulePropertyHintHide();
      return;
    }
    this.clearPropertyHintShowTimeout();
    this.clearPropertyHintHideTimeout();
    const target = event?.currentTarget as HTMLElement | null;
    let top: number | null = null;
    let left: number | null = null;
    if (target) {
      const rect = target.getBoundingClientRect();
      top = Math.round(rect.top);
      left = Math.round(rect.left + rect.width / 2);
    }
    this.propertyHintShowTimeoutId = setTimeout(() => {
      this.propertyHintShowTimeoutId = null;
      if (top !== null) {
        this.propertyHintTop.set(top);
      }
      if (left !== null) {
        this.propertyHintLeft.set(left);
      }
      this.propertyHintText.set(normalizedHint);
      this.propertyHintMetaText.set(propertyKey ? this.getPropertyHintMetaText(propertyKey) : null);
      this.propertyHintVisible.set(true);
    }, 1000);
  }
  keepPropertyHintVisible(): void {
    this.clearPropertyHintHideTimeout();
  }
  hidePropertyHint(): void {
    this.clearPropertyHintShowTimeout();
    this.clearPropertyHintHideTimeout();
    this.propertyHintVisible.set(false);
    this.propertyHintMetaText.set(null);
  }
  private buildAutoPropertyHint(
    key: string,
    property: PropertyModel | null | undefined,
    typeHint: string,
  ): string {
    const normalizedKey = String(key ?? '').trim();
    const label = String(property?.label ?? normalizedKey)
      .trim()
      .replace(/\s+/g, ' ');
    if (!normalizedKey && !label) {
      return '';
    }
    const sectionName = this.resolveSectionName(property);
    const sectionLabel = this.uiTranslationService
      .translate(
        `propertySection.${sectionName}`,
        String(PROPERTY_SECTIONS[sectionName]?.label ?? ''),
      )
      .trim()
      .replace(/\s+/g, ' ');
    const parts: string[] = [
      `${label || normalizedKey} setting. The value is stored in the element JSON field “${normalizedKey || label}”.`,
    ];
    if (typeHint) {
      parts.push(typeHint);
    }
    if (sectionLabel) {
      parts.push(`You will usually find this field in the “${sectionLabel}” section.`);
    }
    if (property?.hiddenIf) {
      parts.push(
        'This field may appear only when a related feature is enabled or a condition is met.',
      );
    }
    if (Array.isArray(property?.applyConditions) && property.applyConditions.length > 0) {
      parts.push(
        'After changing this value, the builder recalculates related property fields immediately.',
      );
    }
    return parts.join(' ').trim();
  }

  private buildPropertyDocIdMap(): Record<string, string> {
    const hintKeyPrefix = 'property.';
    const hintKeySuffix = '.hint';
    return Object.keys(EN_UI_DICTIONARY)
      .filter((key) => key.startsWith(hintKeyPrefix) && key.endsWith(hintKeySuffix))
      .map((key) => key.slice(hintKeyPrefix.length, key.length - hintKeySuffix.length))
      .sort((left, right) => left.localeCompare(right))
      .reduce<Record<string, string>>((acc, key, index) => {
        acc[key] = String(PROPERTY_DOC_ID_START + index);
        return acc;
      }, {});
  }
  private buildFallbackPropertyDocId(key: string): string {
    const normalizedKey = String(key ?? '').trim();
    let hash = 0;
    for (let index = 0; index < normalizedKey.length; index += 1) {
      hash = (hash * 31 + normalizedKey.charCodeAt(index)) % 1000;
    }
    return String(9000 + hash);
  }
  private schedulePropertyHintHide(): void {
    this.clearPropertyHintShowTimeout();
    this.clearPropertyHintHideTimeout();
    this.propertyHintHideTimeoutId = setTimeout(() => {
      this.propertyHintVisible.set(false);
      this.propertyHintMetaText.set(null);
    }, 180);
  }
  private clearPropertyHintHideTimeout(): void {
    if (this.propertyHintHideTimeoutId !== null) {
      clearTimeout(this.propertyHintHideTimeoutId);
      this.propertyHintHideTimeoutId = null;
    }
  }
  private clearPropertyHintShowTimeout(): void {
    if (this.propertyHintShowTimeoutId !== null) {
      clearTimeout(this.propertyHintShowTimeoutId);
      this.propertyHintShowTimeoutId = null;
    }
  }
  private updateTableColumnProperty(focusedColumn: any, key: string, value: unknown): void {
    focusedColumn[key] = value;
    const parentTable = focusedColumn.__tableParent as any;
    const columnCollection =
      String(focusedColumn.__columnCollection ?? '').trim() === 'expandedColumnsConfig'
        ? 'expandedColumnsConfig'
        : 'columnsConfig';
    const sourceColumns = parentTable?.[columnCollection];
    if (!parentTable || !Array.isArray(sourceColumns)) {
      return;
    }
    const targetId = String(focusedColumn.__columnId ?? '').trim();
    const fallbackIndex = Number.isInteger(focusedColumn.__columnIndex)
      ? focusedColumn.__columnIndex
      : -1;
    const nextColumns = [...sourceColumns];
    const matchedIndex = nextColumns.findIndex(
      (column, index) =>
        this.resolveTableColumnIdentity(parentTable, column, index, columnCollection) === targetId,
    );
    const columnIndex =
      matchedIndex >= 0 && matchedIndex < nextColumns.length
        ? matchedIndex
        : fallbackIndex >= 0 && fallbackIndex < nextColumns.length
          ? fallbackIndex
          : -1;
    if (columnIndex < 0) {
      return;
    }
    const nextColumn = {
      ...nextColumns[columnIndex],
      [key]: value,
    };
    nextColumns[columnIndex] = nextColumn;
    parentTable[columnCollection] = nextColumns;
    this.element.set({
      ...focusedColumn,
      ...nextColumn,
      propertyType: 'tableColumn',
      __tableParent: parentTable,
      __columnIndex: columnIndex,
      __columnCollection: columnCollection,
      __columnId: this.resolveTableColumnIdentity(
        parentTable,
        nextColumn,
        columnIndex,
        columnCollection,
      ),
    });
  }
  private deleteTableColumnProperty(focusedColumn: any, key: string): void {
    delete focusedColumn[key];
    const parentTable = focusedColumn.__tableParent as any;
    const columnCollection =
      String(focusedColumn.__columnCollection ?? '').trim() === 'expandedColumnsConfig'
        ? 'expandedColumnsConfig'
        : 'columnsConfig';
    const sourceColumns = parentTable?.[columnCollection];
    if (!parentTable || !Array.isArray(sourceColumns)) {
      return;
    }
    const targetId = String(focusedColumn.__columnId ?? '').trim();
    const fallbackIndex = Number.isInteger(focusedColumn.__columnIndex)
      ? focusedColumn.__columnIndex
      : -1;
    const nextColumns = [...sourceColumns];
    const matchedIndex = nextColumns.findIndex(
      (column, index) =>
        this.resolveTableColumnIdentity(parentTable, column, index, columnCollection) === targetId,
    );
    const columnIndex =
      matchedIndex >= 0 && matchedIndex < nextColumns.length
        ? matchedIndex
        : fallbackIndex >= 0 && fallbackIndex < nextColumns.length
          ? fallbackIndex
          : -1;
    if (columnIndex < 0) {
      return;
    }
    const nextColumn = {
      ...nextColumns[columnIndex],
    };
    delete nextColumn[key];
    nextColumns[columnIndex] = nextColumn;
    parentTable[columnCollection] = nextColumns;
    this.element.set({
      ...focusedColumn,
      ...nextColumn,
      propertyType: 'tableColumn',
      __tableParent: parentTable,
      __columnIndex: columnIndex,
      __columnCollection: columnCollection,
      __columnId: this.resolveTableColumnIdentity(
        parentTable,
        nextColumn,
        columnIndex,
        columnCollection,
      ),
    });
  }
  private resolveTableColumnIdentity(
    parentTable: any,
    column: any,
    index: number,
    collection: 'columnsConfig' | 'expandedColumnsConfig',
  ): string {
    const tableIdentity =
      String(parentTable?.uuid ?? '').trim() ||
      String(parentTable?.name ?? '').trim() ||
      String(parentTable?.dataPath ?? '').trim() ||
      'table';
    const id = String(column?.id ?? '').trim();
    if (id) {
      return `${tableIdentity}|${collection}|id:${id}`;
    }
    const key = String(column?.key ?? '').trim();
    if (key) {
      return `${tableIdentity}|${collection}|key:${key}`;
    }
    return `${tableIdentity}|${collection}|index:${index}`;
  }
  private convertFocusedElementType(nextType: string): ElementBaseModel | null {
    const currentElement = this.element() as ElementBaseModel | null;
    if (!currentElement || (currentElement as any).propertyType === 'tableColumn') {
      return null;
    }
    const currentType = String(currentElement.type ?? '').trim();
    const normalizedNextType = String(nextType ?? '').trim();
    if (!currentType || !normalizedNextType) {
      return null;
    }
    if (
      !this.switchableInputTypes.has(currentType) ||
      !this.switchableInputTypes.has(normalizedNextType)
    ) {
      return null;
    }
    const conversionPayload = this.buildTypeConversionPayload(currentElement, normalizedNextType);
    const convertedElement = this.modelService.createModel(
      normalizedNextType,
      conversionPayload,
    ) as ElementBaseModel;
    const target = currentElement as Record<string, unknown>;
    const runtimeSnapshot = this.captureElementRuntimeSnapshot(currentElement);
    Object.keys(target).forEach((propertyKey) => {
      delete target[propertyKey];
    });
    Object.assign(target, convertedElement as Record<string, unknown>, runtimeSnapshot, {
      name: String(runtimeSnapshot['name'] ?? convertedElement.name ?? '').trim(),
      type: normalizedNextType,
    });
    Object.setPrototypeOf(target, Object.getPrototypeOf(convertedElement));
    this.element.set(currentElement);
    return currentElement;
  }
  private buildTypeConversionPayload(
    element: ElementBaseModel,
    nextType: string,
  ): Record<string, unknown> {
    const nextProperties = this.propertiesService.getProperties(nextType) ?? {};
    const dynamicTableColumnKeys = this.isDynamicTableColumnElement(element)
      ? Object.keys(dynamicTableColumnProperties)
      : [];
    const current = element as Record<string, unknown>;
    const sharedKeys = [
      'name',
      'label',
      'description',
      'labelTooltip',
      'placeholder',
      'required',
      'requiredMessage',
      'disabled',
      'readOnly',
      'validators',
      'status',
      'ignoreParentState',
      'hidden',
      'visibleIf',
      'disableIf',
      'requireIf',
      'readonlyIf',
      'resetIf',
      'expression',
      'logicExecutionMode',
      'validationExecutionMode',
      'defaultValue',
      'dataSource',
      'events',
      'width',
      'tabletWidth',
      'mobileWidth',
      'valueStorageType',
      'visualFormatEnabled',
      'visualFormatLocale',
      'visualFormatUseGrouping',
      'visualFormatMinFractionDigits',
      'visualFormatMaxFractionDigits',
      'totalFractionDigits',
      'totalUseGrouping',
      'totalLocale',
    ];
    const allowedKeys = new Set<string>([
      ...Object.keys(nextProperties),
      ...dynamicTableColumnKeys,
      ...sharedKeys,
      'name',
      'type',
      'value',
    ]);
    const payload: Record<string, unknown> = {};
    allowedKeys.forEach((propertyKey) => {
      if (!Object.prototype.hasOwnProperty.call(current, propertyKey)) {
        return;
      }
      payload[propertyKey] = cloneValue(current[propertyKey]);
    });
    payload['name'] = String(current['name'] ?? '').trim();
    payload['type'] = nextType;
    payload['value'] = this.valueNormalizer.normalizeForElementType(current['value'], nextType);
    if (!String(payload['label'] ?? '').trim()) {
      payload['label'] = String(payload['name'] ?? '').trim();
    }
    if (this.isOptionBasedInputType(nextType)) {
      const options = Array.isArray(current['options']) ? cloneValue(current['options']) : [];
      payload['options'] =
        Array.isArray(options) && options.length > 0
          ? options
          : [
              { label: 'Option 1', value: '1' },
              { label: 'Option 2', value: '2' },
            ];
    }
    return payload;
  }
  private isOptionBasedInputType(type: string): boolean {
    return (
      type === ElementTypesEnum.SELECT ||
      type === ElementTypesEnum.AUTOCOMPLETE ||
      type === ElementTypesEnum.MULTI_SELECT ||
      type === ElementTypesEnum.RADIO ||
      type === ElementTypesEnum.SELECT_BUTTON ||
      type === ElementTypesEnum.CHECKBOX
    );
  }
  private resolveFocusedElementProperties(
    baseProperties: Record<string, PropertyModel>,
  ): Record<string, PropertyModel> {
    const hostedElementProperties = this.resolveTableColumnHostedElementProperties(baseProperties);
    if (hostedElementProperties) {
      return hostedElementProperties;
    }
    if (!this.isDynamicTableColumnElement(this.element())) {
      return baseProperties;
    }
    const merged: Record<string, PropertyModel> = {
      ...baseProperties,
      ...dynamicTableColumnProperties,
    };
    // DynamicTable cells always fully mirror the table's own disabled/readOnly state - there's
    // no per-column opt-out, so don't offer the checkbox at all for a column's properties.
    delete merged['inheritParentState'];
    delete merged['ignoreParentState'];
    return merged;
  }
  /**
   * A table column whose type is `element` hosts a real builder element in every
   * cell. Merge that element's own property sheet (options, dataSource, events,
   * validators, ...) into the column's properties so it is configured exactly
   * like a dynamicTable column, while the column keeps owning label/width/align.
   *
   * Returns null when the focused element is not such a column.
   */
  private resolveTableColumnHostedElementProperties(
    baseProperties: Record<string, PropertyModel>,
  ): Record<string, PropertyModel> | null {
    this.tableColumnElementPropertyKeys = new Set<string>();
    const hostedElementType = this.resolveFocusedTableColumnElementType();
    if (!hostedElementType) {
      return null;
    }
    const elementProperties = this.propertiesService.getProperties(hostedElementType) ?? {};
    const hostedProperties = resolveTableColumnElementProperties(baseProperties, elementProperties);
    this.tableColumnElementPropertyKeys = new Set<string>(Object.keys(hostedProperties));
    return { ...baseProperties, ...hostedProperties };
  }

  private resolveFocusedTableColumnElementType(): string {
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    if (!focusedElement) {
      return '';
    }
    if (String(focusedElement['propertyType'] ?? '').trim() !== 'tableColumn') {
      return '';
    }
    if (String(focusedElement['type'] ?? '').trim() !== 'element') {
      return '';
    }
    return String(focusedElement['elementType'] ?? '').trim();
  }

  /** Config object backing the hosted cell element of the focused table column. */
  private resolveFocusedTableColumnElementConfig(): Record<string, unknown> {
    const hostedConfig = (this.element() as Record<string, unknown> | null)?.['element'];
    if (!hostedConfig || typeof hostedConfig !== 'object' || Array.isArray(hostedConfig)) {
      return {};
    }
    return hostedConfig as Record<string, unknown>;
  }

  private getTableColumnElementPropertyValue(key: string, type: string): any {
    const elementValue =
      this.resolveFocusedTableColumnElementConfig()[this.resolveTableColumnElementPropertyKey(key)];
    if (type === 'checkbox') {
      return elementValue === undefined ? false : elementValue;
    }
    if (
      type === 'options' ||
      type === 'selectButtonOptions' ||
      type === 'eventActions' ||
      type === 'validators' ||
      type === 'checklist'
    ) {
      return this.normalizeArrayPropertyValue(elementValue);
    }
    return elementValue ?? null;
  }

  private isTableColumnElementPropertyKey(key: string): boolean {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return false;
    }
    if (normalizedKey === TABLE_COLUMN_ELEMENT_LABEL_KEY) {
      return Boolean(this.resolveFocusedTableColumnElementType());
    }
    return this.tableColumnElementPropertyKeys.has(normalizedKey);
  }

  /**
   * `elementLabel` is the column-side alias for the hosted element's own `label`,
   * which stays reserved for the column header text.
   */
  private resolveTableColumnElementPropertyKey(key: string): string {
    return key === TABLE_COLUMN_ELEMENT_LABEL_KEY ? 'label' : key;
  }

  private updateTableColumnElementProperty(
    focusedColumn: Record<string, unknown>,
    key: string,
    value: unknown,
  ): void {
    const nextElementConfig = {
      ...this.resolveFocusedTableColumnElementConfig(),
      [this.resolveTableColumnElementPropertyKey(key)]: cloneValue(value),
    };
    this.updateTableColumnProperty(focusedColumn, 'element', nextElementConfig);
  }

  /**
   * Picking another cell element starts that element from scratch: the previous
   * element's configuration (its options, dataSource, events, validators, ...)
   * has no meaning for the new one, and silently keeping it produced columns
   * carrying settings that no longer show up anywhere in the sheet.
   * Leaving `element` mode clears the hosted element entirely.
   */
  private resetTableColumnHostedElement(changedKey: string, changedValue: unknown): void {
    const focusedColumn = this.element() as Record<string, unknown> | null;
    if (!focusedColumn) {
      return;
    }
    if (changedKey === 'type' && String(changedValue ?? '').trim() !== 'element') {
      this.updateTableColumnProperty(focusedColumn, 'element', {});
      this.updateTableColumnProperty(this.element() as Record<string, unknown>, 'elementType', '');
      return;
    }
    this.updateTableColumnProperty(focusedColumn, 'element', {});
  }

  private deleteTableColumnElementProperty(
    focusedColumn: Record<string, unknown>,
    key: string,
  ): void {
    const nextElementConfig = { ...this.resolveFocusedTableColumnElementConfig() };
    delete nextElementConfig[this.resolveTableColumnElementPropertyKey(key)];
    this.updateTableColumnProperty(focusedColumn, 'element', nextElementConfig);
  }

  private isDynamicTableColumnElement(element: ElementBaseModel | null | undefined): boolean {
    if (!element || String((element as any)?.propertyType ?? '').trim() === 'tableColumn') {
      return false;
    }
    const parentElement = (element as any)?.parentElement as Record<string, unknown> | undefined;
    const parentType = String(parentElement?.['type'] ?? '').trim();
    if (parentType !== ElementTypesEnum.DYNAMIC_TABLE) {
      return false;
    }
    const parentColumns = Array.isArray(parentElement?.['columns'])
      ? (parentElement?.['columns'] as unknown[])
      : [];
    return parentColumns.some((column) => column === element);
  }
  private captureElementRuntimeSnapshot(element: ElementBaseModel): Record<string, unknown> {
    const source = element as Record<string, unknown>;
    const runtimeKeys = [
      'dataService',
      'parentElement',
      'parentName',
      'parentType',
      'parentPath',
      'isTemplateElement',
      'templateElementParentDataPath',
      'index',
      'uuid',
      'dataPath',
      'schemaPath',
      'dependsOn',
      'errors',
      'propertyType',
      '__tableParent',
      '__columnIndex',
      '__columnId',
      '__columnCollection',
    ];
    const runtimeSnapshot: Record<string, unknown> = {
      name: source['name'],
    };
    runtimeKeys.forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(source, key)) {
        runtimeSnapshot[key] = source[key];
      }
    });
    return runtimeSnapshot;
  }
  private resolveTemplateFieldMapKey(propertyKey: string): string {
    const normalizedKey = String(propertyKey ?? '').trim();
    if (!normalizedKey) {
      return 'templateFieldMap';
    }
    if (normalizedKey.endsWith('TemplateName')) {
      return `${normalizedKey.slice(0, -4)}FieldMap`;
    }
    if (normalizedKey.endsWith('Name')) {
      return `${normalizedKey.slice(0, -4)}FieldMap`;
    }
    return `${normalizedKey}FieldMap`;
  }
  private normalizeTemplateFieldMap(value: unknown): Record<string, string> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }
    return Object.entries(value as Record<string, unknown>).reduce<Record<string, string>>(
      (acc, [slot, path]) => {
        const normalizedSlot = String(slot ?? '').trim();
        const normalizedPath = String(path ?? '').trim();
        if (normalizedSlot && normalizedPath) {
          acc[normalizedSlot] = normalizedPath;
        }
        return acc;
      },
      {},
    );
  }
  private parseDefaultValueInput(value: unknown): unknown {
    if (typeof value !== 'string') {
      return value;
    }
    const normalized = value.trim();
    if (!normalized) {
      return undefined;
    }
    try {
      return JSON.parse(normalized);
    } catch {
      return value;
    }
  }
  private serializeDefaultValue(value: unknown): string {
    if (value === undefined) {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value ?? '');
    }
  }
  private refreshFocusedElementReference(elementName: string): void {
    // The focused element itself: another panel may hold a child with the same name.
    const current = this.element();
    const refreshed =
      current && String(current.name ?? '').trim() === elementName
        ? this.structureService.refreshElementReferenceFor(current)
        : this.structureService.refreshElementReference(elementName);
    if (refreshed) {
      this.element.set(refreshed);
    }
  }
  private resolveIncomingFocusedElement(
    focusedElement: ElementBaseModel | null | undefined,
  ): ElementBaseModel | null {
    if (!focusedElement) {
      return null;
    }
    const propertyType = String((focusedElement as any)?.propertyType ?? '').trim();
    if (propertyType === 'tableColumn') {
      return focusedElement;
    }
    const refreshed = this.structureService.refreshElementReferenceFor(focusedElement);
    return refreshed ?? focusedElement;
  }
  private reloadFocusedElementProperties(): void {
    const focusedElement = this.element() as ElementBaseModel | null;
    if (!focusedElement) {
      return;
    }
    const propertyType = String((focusedElement as any)?.propertyType ?? '').trim();
    if (propertyType === 'tableColumn') {
      this.getProperties(propertyType);
      return;
    }
    const refreshed = this.structureService.refreshElementReferenceFor(focusedElement);
    if (refreshed) {
      this.element.set(refreshed);
    }
    const nextPropertyType =
      String((this.element() as any)?.propertyType ?? '').trim() ||
      String((this.element() as any)?.type ?? '').trim();
    if (!nextPropertyType) {
      return;
    }
    this.getProperties(nextPropertyType);
  }
  private syncElementPropertyToStructure(
    element: ElementBaseModel | null | undefined,
    key: string,
    value: unknown,
  ): void {
    const elementName = String(element?.name ?? '').trim();
    if (!elementName || !key) {
      return;
    }
    const structure = this.structureService.getStructure();
    const rootElement = structure?.elements?.[elementName] as Record<string, unknown> | undefined;
    if (!rootElement || rootElement === (element as unknown as Record<string, unknown>)) {
      return;
    }
    rootElement[key] = cloneValue(value);
  }
  private deleteElementPropertyFromStructure(
    element: ElementBaseModel | null | undefined,
    key: string,
  ): void {
    const elementName = String(element?.name ?? '').trim();
    if (!elementName || !key) {
      return;
    }
    const structure = this.structureService.getStructure();
    const rootElement = structure?.elements?.[elementName] as Record<string, unknown> | undefined;
    if (rootElement) {
      delete rootElement[key];
    }
  }
  private syncReferencedTemplateFallbackForFocusedElement(key: string): void {
    const fallbackKey = this.resolveReferencedTemplateFallbackKey(key);
    if (!fallbackKey) {
      return;
    }
    const focusedElement = this.element() as Record<string, unknown> | null | undefined;
    if (!focusedElement) {
      return;
    }
    const templateName = String(focusedElement[key] ?? '').trim();
    if (!templateName) {
      return;
    }
    const structure =
      this.structureService.getStructure() ?? this.structureService.getPreviewStructure();
    this.templateEngineService.ensureStructureHasTemplate(templateName, structure);
    const templateMarkup = this.templateEngineService.resolveTemplateContentByName(
      templateName,
      '',
      structure,
    );
    if (!String(templateMarkup ?? '').trim()) {
      return;
    }
    if (String(focusedElement['propertyType'] ?? '').trim() === 'tableColumn') {
      this.updateTableColumnProperty(focusedElement, fallbackKey, templateMarkup);
    } else {
      focusedElement[fallbackKey] = templateMarkup;
      this.syncElementPropertyToStructure(
        focusedElement as unknown as ElementBaseModel,
        fallbackKey,
        templateMarkup,
      );
      this.updateRenderedPropertyValue(fallbackKey, templateMarkup);
    }
  }
  private resolveReferencedTemplateFallbackKey(key: string): string | null {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return null;
    }
    if (normalizedKey === 'templateName') {
      return 'template';
    }
    if (normalizedKey.endsWith('TemplateName')) {
      return normalizedKey.slice(0, -4);
    }
    return null;
  }
  private updateRenderedPropertyValue(key: string, value: unknown): void {
    const property = this.properties()[key];
    if (property) {
      property.value = cloneValue(value);
    }
  }
  private resolveLogicExpressionKeys(properties: Record<string, PropertyModel>): string[] {
    return Object.keys(properties)
      .filter((key) => this.isLogicExpressionProperty(key, properties[key]))
      .sort(
        (left, right) =>
          this.getPropertyOrder(properties[left]) - this.getPropertyOrder(properties[right]),
      );
  }
  private isLogicExpressionProperty(
    key: string,
    property: PropertyModel | null | undefined,
  ): boolean {
    if (!property || key === LOGIC_EXPRESSIONS_PROPERTY_KEY) {
      return false;
    }
    const category = String(property.category ?? '').trim();
    const type = String(property.type ?? '').trim();
    if (category !== 'logic' || type !== 'text') {
      return false;
    }
    return true;
  }
  private isGroupedLogicPropertyKey(key: string): boolean {
    return this.logicExpressionKeys().includes(String(key ?? '').trim());
  }
  private sortPropertyKeys(keys: string[], properties: Record<string, PropertyModel>): string[] {
    return [...keys].sort((leftKey, rightKey) => {
      const left = properties[leftKey];
      const right = properties[rightKey];
      const categoryDiff =
        this.getCategoryOrder(String(left?.category ?? '')) -
        this.getCategoryOrder(String(right?.category ?? ''));
      if (categoryDiff !== 0) {
        return categoryDiff;
      }

      // Section before order: a section is rendered from a consecutive run of
      // properties (see buildPropertySections), so sorting by section first is what
      // guarantees each section appears exactly once instead of being split into
      // several identically titled groups whenever the order numbers interleave.
      // It also keeps the section sequence identical across every element.
      const sectionDiff =
        this.getSectionOrder(this.resolveSectionName(left)) -
        this.getSectionOrder(this.resolveSectionName(right));
      if (sectionDiff !== 0) {
        return sectionDiff;
      }

      const orderDiff = this.getPropertyOrder(left) - this.getPropertyOrder(right);
      if (orderDiff !== 0) {
        return orderDiff;
      }

      return leftKey.localeCompare(rightKey);
    });
  }
  private buildPropertySections(
    orderedPropertyKeys: string[],
    properties: Record<string, PropertyModel>,
  ): Record<string, IResolvedPropertySection[]> {
    const output: Record<string, IResolvedPropertySection[]> = {};

    orderedPropertyKeys.forEach((key) => {
      const property = properties[key];
      const categoryName = String(property?.category ?? 'general').trim() || 'general';
      const sectionName = this.resolveSectionName(property);
      const sectionMeta = PROPERTY_SECTIONS[sectionName] ?? PROPERTY_SECTIONS['advanced'];
      const categorySections = output[categoryName] ?? [];
      const previousSection = categorySections[categorySections.length - 1];
      const currentSection =
        previousSection?.sourceName === sectionMeta.name
          ? previousSection
          : {
              ...sectionMeta,
              name: `${sectionMeta.name}-${categorySections.length}`,
              sourceName: sectionMeta.name,
              propertyKeys: [],
            };

      currentSection.propertyKeys.push(key);
      if (currentSection !== previousSection) {
        categorySections.push(currentSection);
      }
      output[categoryName] = categorySections;
    });

    return output;
  }
  private sortPropertyCategories(categories: IPropertyCategory[]): IPropertyCategory[] {
    return [...categories].sort((left, right) => {
      const orderDiff = this.getCategoryOrder(left?.name) - this.getCategoryOrder(right?.name);
      if (orderDiff !== 0) {
        return orderDiff;
      }
      return String(left?.label ?? '').localeCompare(String(right?.label ?? ''));
    });
  }
  private getCategoryOrder(categoryName: string): number {
    return propertyCategories[String(categoryName ?? '').trim()]?.order ?? Number.MAX_SAFE_INTEGER;
  }
  private getSectionOrder(sectionName: string): number {
    return PROPERTY_SECTIONS[String(sectionName ?? '').trim()]?.order ?? Number.MAX_SAFE_INTEGER;
  }
  private getPropertyOrder(property: PropertyModel | null | undefined): number {
    const value = Number(property?.order);
    return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER;
  }
  private resolveSectionName(property: PropertyModel | null | undefined): string {
    const explicitSection = String(property?.section ?? '').trim();
    if (explicitSection && PROPERTY_SECTIONS[explicitSection]) {
      return explicitSection;
    }

    const categoryName = String(property?.category ?? '').trim();
    const fallbackSection = DEFAULT_PROPERTY_SECTION_BY_CATEGORY[categoryName] ?? 'advanced';
    return PROPERTY_SECTIONS[fallbackSection] ? fallbackSection : 'advanced';
  }
  private getVisibleSectionsForCategory(categoryName: string): IResolvedPropertySection[] {
    return this.getSectionsForCategory(categoryName).filter((section) =>
      this.hasVisibleProperties(section.propertyKeys),
    );
  }
  syncSelectedCategoryWithVisibleProperties(): void {
    const categories = this.propertyCategories();
    if (categories.length === 0) {
      return;
    }

    const currentCategory = String(this.selectedCategory() ?? '').trim();
    if (currentCategory && this.categoryHasVisibleProperties(currentCategory)) {
      return;
    }
    if (
      !this.propertySearchTerm().trim() &&
      this.pluginPanels().some((panel) => `plugin:${panel.id}` === currentCategory)
    ) {
      return;
    }

    const fallbackCategory =
      categories.find((category) => this.categoryHasVisibleProperties(category.name))?.name ??
      categories[0]?.name ??
      'general';

    this.selectedCategory.set(fallbackCategory);
    localStorage.setItem('selectedCategory', fallbackCategory);
  }

  private normalizeSearchTerm(value: unknown): string {
    return String(value ?? '')
      .trim()
      .toLowerCase();
  }

  private matchesPropertySearch(
    key: string,
    property: PropertyModel | null | undefined,
    normalizedTerm = this.normalizeSearchTerm(this.propertySearchTerm()),
  ): boolean {
    if (!normalizedTerm) {
      return true;
    }
    const haystack = [
      key,
      this.resolvePropertySearchLabel(key, property),
      this.resolvePropertyHintText(key, property),
      property?.category,
      this.resolveSectionName(property),
    ]
      .map((item) => this.normalizeSearchTerm(item))
      .filter(Boolean)
      .join(' ');
    return haystack.includes(normalizedTerm);
  }

  private resolvePropertySearchLabel(
    key: string,
    property: PropertyModel | null | undefined,
  ): string {
    const fallback = String(property?.label ?? key).trim() || key;
    return this.uiTranslationService.translate(`property.${key}`, fallback);
  }

  private resolvePropertyHintText(key: string, property: PropertyModel | null | undefined): string {
    return String(this.getPropertyHint(key, property?.type ?? '') ?? '').trim();
  }

  private resolveElementDefinitionLabel(type: string): string | null {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType) {
      return null;
    }
    return (
      String(
        builderElements.find((elementDefinition) => elementDefinition.type === normalizedType)
          ?.label ?? '',
      ).trim() || null
    );
  }

  private focusPropertyRow(propertyKey: string): void {
    setTimeout(() => {
      const root = this.hostElement.nativeElement;
      const row = root.querySelector(
        `[data-testid="property-row-${propertyKey}"]`,
      ) as HTMLElement | null;
      if (!row) {
        return;
      }
      row.scrollIntoView({
        block: 'center',
        inline: 'nearest',
        behavior: 'smooth',
      });
      row.focus({ preventScroll: true });
      const focusTarget =
        (row.querySelector(
          'input:not([type="hidden"]), textarea, select, button:not(.nvb-properties-sidebar__hint), [tabindex]:not([tabindex="-1"])',
        ) as HTMLElement | null) ?? row;
      focusTarget.focus({ preventScroll: true });
    }, 0);
  }

  private clearPropertyHighlightTimeout(): void {
    if (this.propertyHighlightTimeoutId === null) {
      return;
    }
    clearTimeout(this.propertyHighlightTimeoutId);
    this.propertyHighlightTimeoutId = null;
  }
}
