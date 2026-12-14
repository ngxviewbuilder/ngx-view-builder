import { get } from 'lodash-es';
import { ElementTypesEnum } from '../enums/element-types.enum';
import type { IColumn, IPage, IRow } from '../interfaces/structure.interface';
import type { ElementBaseModel } from '../models/structure/element-base.model';

export const NVB_TEXT_CONTEXT_KEY = '__nvbTextContext';

export interface INumberingTextContext {
  page?: INumberingContextEntry;
  question?: INumberingContextEntry;
  parentQuestion?: INumberingContextEntry;
  element?: INumberingContextEntry;
  row?: INumberingContextEntry;
  panel?: Record<string, unknown>;
  number?: number;
  index?: number;
  outlineNumber?: string;
}

export interface INumberingContextEntry {
  index: number;
  number: number;
  outlineNumber: string;
  total?: number;
  sourceIndex?: number;
  name?: string;
  label?: string;
  title?: string;
}

interface IVisiblePageEntryLike {
  page: IPage;
  sourceIndex: number;
}

interface INumberingApplyOptions {
  visiblePageEntries: IVisiblePageEntryLike[];
  getElement: (name: string) => ElementBaseModel | null | undefined;
}

interface INumberingWalkState {
  page: INumberingContextEntry;
  nextFlatQuestionNumber: number;
}

const NON_QUESTION_ELEMENT_TYPES = new Set<string>([
  ElementTypesEnum.PAGE,
  ElementTypesEnum.EMPTY_BLOCK,
  ElementTypesEnum.ROW,
  'header',
  'spacer',
  'divider',
  'emptyBlock',
]);

export function applyRuntimeNumberingContext(options: INumberingApplyOptions): void {
  const visiblePageEntries = Array.isArray(options.visiblePageEntries)
    ? options.visiblePageEntries
    : [];

  visiblePageEntries.forEach((entry, visibleIndex) => {
    const pageName = String(entry?.page?.name ?? '').trim();
    const pageModel = pageName ? options.getElement(pageName) : null;
    const pageNumber = visibleIndex + 1;
    const pageContext: INumberingContextEntry = {
      index: visibleIndex,
      number: pageNumber,
      outlineNumber: String(pageNumber),
      total: visiblePageEntries.length,
      sourceIndex: entry?.sourceIndex,
      name: pageName || undefined,
      label: getTextValue(pageModel, 'label'),
      title: getTextValue(pageModel, 'title'),
    };

    if (pageModel) {
      setRuntimeTextContext(pageModel, {
        page: pageContext,
        element: pageContext,
        index: visibleIndex,
        number: pageNumber,
        outlineNumber: pageContext.outlineNumber,
      });
    }

      walkRows(entry?.page?.rows, options.getElement, {
      page: pageContext,
      nextFlatQuestionNumber: 1,
    });
  });
}

export function applyDynamicPanelRowNumberingContext(
  rowElement: ElementBaseModel | null | undefined,
  panelElement: ElementBaseModel | null | undefined,
  rowIndex: number,
  rowCount: number,
): void {
  if (!rowElement) {
    return;
  }

  const parentContext = getRuntimeTextContext(panelElement);
  const parentQuestion = parentContext?.question ?? parentContext?.element;
  const rowNumber = rowIndex + 1;
  const parentOutline = String(parentQuestion?.outlineNumber ?? '').trim();
  const rowContext: INumberingContextEntry = {
    index: rowIndex,
    number: rowNumber,
    outlineNumber: parentOutline ? `${parentOutline}.${rowNumber}` : String(rowNumber),
    total: rowCount,
    sourceIndex: rowIndex,
    name: String(rowElement?.name ?? '').trim() || undefined,
    label: getTextValue(rowElement, 'label'),
    title: getTextValue(rowElement, 'title'),
  };

  setRuntimeTextContext(rowElement, {
    ...parentContext,
    parentQuestion,
    question: rowContext,
    element: rowContext,
    row: rowContext,
    panel: {
      ...(parentContext?.panel ?? {}),
      rowIndex,
      rowNumber,
      rowCount,
      rowOutlineNumber: rowContext.outlineNumber,
    },
    index: rowIndex,
    number: rowNumber,
    outlineNumber: rowContext.outlineNumber,
  });
}

export function resolveRuntimeTextContextValue(
  contextElement: Record<string, unknown> | null | undefined,
  token: string,
): unknown {
  const normalizedToken = String(token ?? '').trim();
  if (!normalizedToken || !contextElement) {
    return undefined;
  }
  const context = getRuntimeTextContext(contextElement);
  if (!context) {
    return undefined;
  }
  return get(context, normalizedToken);
}

export function getRuntimeTextContext(
  element: Record<string, unknown> | null | undefined,
): INumberingTextContext | undefined {
  const value = element?.[NVB_TEXT_CONTEXT_KEY];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  return value as INumberingTextContext;
}

function walkRows(
  rows: IRow[] | undefined,
  getElement: (name: string) => ElementBaseModel | null | undefined,
  state: INumberingWalkState,
  outlinePrefix = state.page.outlineNumber,
): void {
  if (!Array.isArray(rows) || rows.length === 0) {
    return;
  }

  let siblingNumber = 1;

  rows.forEach((row) => {
    row?.columns?.forEach((column: IColumn) => {
      const elementName = String(column?.elementRef ?? '').trim();
      const element = elementName ? getElement(elementName) : null;
      if (!element || Boolean(element.hidden)) {
        return;
      }

      const isQuestion = isNumberedElement(element);
      let nextPrefix = outlinePrefix;

      if (isQuestion) {
        const questionNumber = state.nextFlatQuestionNumber++;
        const outlineNumber = `${outlinePrefix}.${siblingNumber++}`;
        const questionContext: INumberingContextEntry = {
          index: questionNumber - 1,
          number: questionNumber,
          outlineNumber,
          name: elementName || undefined,
          label: getTextValue(element, 'label'),
          title: getTextValue(element, 'title'),
        };

        setRuntimeTextContext(element, {
          page: state.page,
          question: questionContext,
          element: questionContext,
          index: questionContext.index,
          number: questionContext.number,
          outlineNumber,
        });
        applyDynamicRowsFromElement(element, getElement);

        nextPrefix = outlineNumber;
      } else {
        setRuntimeTextContext(element, {
          page: state.page,
          index: state.page.index,
          number: state.page.number,
          outlineNumber: state.page.outlineNumber,
        });
        applyDynamicRowsFromElement(element, getElement);
      }

      walkRows(column?.rows, getElement, state, nextPrefix);
      Object.values(column?.tabRows ?? {}).forEach((tabRows) =>
        walkRows(tabRows, getElement, state, nextPrefix),
      );
    });
  });
}

function applyDynamicRowsFromElement(
  element: ElementBaseModel,
  getElement: (name: string) => ElementBaseModel | null | undefined,
): void {
  const type = String(element?.type ?? '').trim();
  if (type !== 'dynamicPanel' && type !== 'dynamicTable') {
    return;
  }
  const arrayPath = String(element?.dataPath ?? '').trim();
  const rows = Array.isArray(element?.value) ? element.value : [];
  const template = element?.template;
  if (!arrayPath || rows.length === 0 || !template || typeof template !== 'object') {
    return;
  }
  const templateEntries = Object.entries(template);
  rows.forEach((_row, rowIndex) => {
    templateEntries.forEach(([templateKey, templateElement]) => {
      const elementName = String(templateElement?.name ?? templateKey).trim();
      if (!elementName) {
        return;
      }
      const rowElement = getElement(`${arrayPath}[${rowIndex}].${elementName}`);
      applyDynamicPanelRowNumberingContext(rowElement, element, rowIndex, rows.length);
      if (rowElement) {
        applyDynamicRowsFromElement(rowElement, getElement);
      }
    });
  });
}

function setRuntimeTextContext(
  element: ElementBaseModel,
  context: INumberingTextContext,
): void {
  element[NVB_TEXT_CONTEXT_KEY] = context;
}

function isNumberedElement(element: ElementBaseModel): boolean {
  const type = String(element?.type ?? '').trim();
  if (!type || NON_QUESTION_ELEMENT_TYPES.has(type)) {
    return false;
  }
  return true;
}

function getTextValue(
  source: Record<string, unknown> | null | undefined,
  key: string,
): string | undefined {
  const value = String(source?.[key] ?? '').trim();
  return value || undefined;
}
