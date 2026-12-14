import { PropertyModel } from '@ngxviewbuilder/runtime';

export interface IPropertyOrganizationRule {
  category?: string;
  section?: string;
  order?: number;
  hiddenIf?: string;
  appendApplyConditions?: string[];
}

export const ELEMENT_PROPERTY_ORGANIZATION: Record<
  string,
  Record<string, IPropertyOrganizationRule>
> = {
  button: {
    iconPosition: {
      hiddenIf: '!icon || !icon.value || (iconOnly && iconOnly.value)',
    },
    iconOnly: {
      hiddenIf: '!icon || !icon.value',
    },
  },
  dialog: {
    showTriggerButton: {
      appendApplyConditions: [
        'triggerText',
        'triggerIcon',
        'triggerIconPosition',
        'triggerIconOnly',
        'triggerAlign',
        'triggerVariant',
        'triggerColor',
        'triggerTextColor',
        'triggerWidth',
        'triggerMobileWidth',
      ],
    },
    triggerText: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
    triggerIcon: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
    triggerIconPosition: {
      hiddenIf:
        '!showTriggerButton || !showTriggerButton.value || !triggerIcon || !triggerIcon.value',
    },
    triggerIconOnly: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
    triggerAlign: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
    triggerVariant: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
    triggerColor: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
    triggerTextColor: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
    triggerWidth: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
    triggerMobileWidth: {
      hiddenIf: '!showTriggerButton || !showTriggerButton.value',
    },
  },
  listGrid: {
    minCardWidth: {
      hiddenIf: "!layout || layout.value == 'list'",
    },
    paginator: {
      appendApplyConditions: [
        'pageSize',
        'showRecordCount',
        'infinityScroll',
        'paginatorVariant',
        'paginatorStyle',
        'paginatorMaxButtons',
        'showPageSizeSelector',
        'pageSizeOptions',
      ],
    },
    sortField: {
      section: 'search',
    },
    orderDirection: {
      section: 'search',
    },
  },

  table: {
    showHeaderControls: {
      appendApplyConditions: [
        'showQuickSearch',
        'showDetailedSearch',
        'showExport',
        'quickSearchPlaceholder',
        'quickSearchParamName',
        'quickSearchCondition',
        'quickSearchCaseMode',
        'detailedSearchCaseMode',
        'searchDebounceMs',
        'headerTemplate',
        'headerCenterElementsPosition',
        'exportFileName',
        'exportAllPageSize',
        'exportUseColumnPicker',
        'flatHeaderSurface',
        'enableSavedFilters',
      ],
    },
    enableSelection: {
      appendApplyConditions: [
        'selectionKey',
        'autoSelectCondition',
        'selectionItemTemplate',
        'selectionActions',
        'selectionActionsLabel',
        'selectAllLabel',
        'selectLabel',
        'selectRowLabel',
      ],
    },
    expandableRows: {
      appendApplyConditions: [
        'rowClickOpensDetails',
        'showExpandChevron',
        'alwaysShowExpandChevron',
        'expandedDisplayMode',
        'expandedItemsPath',
        'expandedDataSourceName',
        'expandedDataSourceItemsPath',
        'expandedTemplate',
        'expandedEmptyMessage',
        'detailsPanelTitle',
        'expandedColumnsConfig',
        'expandedRowActions',
        'expandLabel',
        'collapseLabel',
      ],
    },
    paginator: {
      appendApplyConditions: [
        'pageSize',
        'paginatorVariant',
        'paginatorAlign',
        'paginatorMaxButtons',
        'prevLabel',
        'nextLabel',
        'flatFooterSurface',
      ],
    },
    rowActions: {
      appendApplyConditions: ['rowActionsDisplayMode', 'rowActionVisibilityPath', 'actionsLabel'],
    },
    expandedDataSourceName: {
      appendApplyConditions: ['expandedDataSourceItemsPath'],
    },
    enableSavedFilters: {
      appendApplyConditions: [
        'savedFiltersDataSourceName',
        'savedFiltersItemsPath',
        'saveFilterDataSourceName',
        'deleteFilterDataSourceName',
        'savedFilterIdKey',
        'savedFilterNameKey',
        'savedFilterDescriptionKey',
        'savedFilterCodeKey',
        'savedFilterPayloadKey',
      ],
    },
  },
};

export function applyPropertyOrganization(
  type: string,
  properties: Record<string, PropertyModel>,
): Record<string, PropertyModel> {
  const normalizedType = String(type ?? '').trim();
  const elementRules = ELEMENT_PROPERTY_ORGANIZATION[normalizedType] ?? {};
  const nextProperties: Record<string, PropertyModel> = {};

  Object.keys(properties).forEach((key) => {
    const property = properties[key];
    const elementRule = elementRules[key] ?? {};
    const applyConditions = mergeApplyConditions(
      property?.applyConditions,
      elementRule.appendApplyConditions,
    );

    nextProperties[key] = new PropertyModel({
      ...property,
      category: elementRule.category ?? property?.category,
      section: elementRule.section ?? property?.section,
      order: elementRule.order ?? property?.order,
      hiddenIf: elementRule.hiddenIf ?? property?.hiddenIf,
      applyConditions,
    });
  });

  return normalizePropertyOrder(nextProperties);
}

function normalizePropertyOrder(
  properties: Record<string, PropertyModel>,
): Record<string, PropertyModel> {
  const nextProperties: Record<string, PropertyModel> = {};
  const nextCategoryOrder = new Map<string, number>();
  const childOrderCount = new Map<string, number>();

  Object.keys(properties).forEach((key) => {
    const property = properties[key];
    const category = normalizeCategory(property?.category);
    const explicitOrder = toFiniteNumber(property?.order);
    const order =
      explicitOrder ??
      resolveChildOrder(key, category, nextProperties, childOrderCount) ??
      resolveNextCategoryOrder(category, nextCategoryOrder);

    nextProperties[key] = new PropertyModel({
      ...property,
      order,
    });
    bumpNextCategoryOrder(category, order, nextCategoryOrder);
  });

  return nextProperties;
}

function resolveChildOrder(
  key: string,
  category: string,
  previousProperties: Record<string, PropertyModel>,
  childOrderCount: Map<string, number>,
): number | null {
  const parentKey = Object.keys(previousProperties)
    .reverse()
    .find((candidateKey) => {
      const candidate = previousProperties[candidateKey];
      return (
        normalizeCategory(candidate?.category) === category &&
        Array.isArray(candidate?.applyConditions) &&
        candidate.applyConditions.includes(key)
      );
    });

  if (!parentKey) {
    return null;
  }

  const parentOrder = toFiniteNumber(previousProperties[parentKey]?.order);
  if (parentOrder === null) {
    return null;
  }

  const count = (childOrderCount.get(parentKey) ?? 0) + 1;
  childOrderCount.set(parentKey, count);
  return parentOrder + count;
}

function resolveNextCategoryOrder(
  category: string,
  nextCategoryOrder: Map<string, number>,
): number {
  const order = nextCategoryOrder.get(category) ?? 100;
  nextCategoryOrder.set(category, order + 100);
  return order;
}

function bumpNextCategoryOrder(
  category: string,
  order: number,
  nextCategoryOrder: Map<string, number>,
): void {
  const nextOrder = Math.floor(order / 100) * 100 + 100;
  nextCategoryOrder.set(category, Math.max(nextCategoryOrder.get(category) ?? 100, nextOrder));
}

function normalizeCategory(category: unknown): string {
  return String(category ?? 'general').trim() || 'general';
}

function toFiniteNumber(value: unknown): number | null {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function mergeApplyConditions(...conditionSets: Array<string[] | undefined>): string[] | undefined {
  const values = new Set<string>();

  conditionSets.forEach((items) => {
    if (!Array.isArray(items)) {
      return;
    }
    items.forEach((item) => {
      const normalized = String(item ?? '').trim();
      if (normalized) {
        values.add(normalized);
      }
    });
  });

  return values.size > 0 ? Array.from(values) : undefined;
}
