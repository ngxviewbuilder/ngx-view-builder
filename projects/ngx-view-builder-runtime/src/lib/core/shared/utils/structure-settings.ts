import {
  ISettings,
  NgxViewBuilderAlign,
  NgxViewBuilderChromePosition,
  NgxViewBuilderInteractionStatus,
  NgxViewBuilderPageNavigationMode,
  NgxViewBuilderRenderMode,
} from '../interfaces/structure.interface';

export const MANAGED_STRUCTURE_SETTING_KEYS = new Set<string>([
  'width',
  'widthUnit',
  'language',
  'locale',
  'elementSpacing',
  'contentPadding',
  'removeContentPadding',
  'tabletBreakpoint',
  'mobileBreakpoint',
  'builderPageDisplayMode',
  'renderMode',
  'status',
  'showToc',
  'pageNavigationMode',
  'allowStepWithoutValidation',
  'pageNavigationPosition',
  'stepperPosition',
  'actionButtonsPosition',
  'showValidateButton',
  'showSubmitButton',
  'showValidationIssuesModal',
  'dialogWidth',
  'dialogWidthUnit',
  'dialogTitle',
  'dialogDescription',
  'dialogFontSize',
  'dialogMaxWidth',
  'dialogMaxHeight',
  'dialogPadding',
  'dialogShowCloseButton',
  'dialogDraggable',
  'dialogCloseEvents',
  'dialogFooterActions',
  'dialogFooterActionsAlign',
]);

export type NgxViewBuilderSizeUnit = 'px' | '%';

export interface IResolvedCssSizeSetting {
  value: string;
  unit: NgxViewBuilderSizeUnit;
  css: string;
}

export interface IResolvedStructureSettings {
  width: string;
  widthUnit: NgxViewBuilderSizeUnit;
  language: string;
  locale: string;
  elementSpacing: string;
  contentPadding: string;
  removeContentPadding: boolean;
  tabletBreakpoint: string;
  mobileBreakpoint: string;
  renderMode: NgxViewBuilderRenderMode;
  status: NgxViewBuilderInteractionStatus;
  showToc: boolean;
  pageNavigationMode: NgxViewBuilderPageNavigationMode;
  allowStepWithoutValidation: boolean;
  pageNavigationPosition: NgxViewBuilderChromePosition;
  stepperPosition: NgxViewBuilderChromePosition;
  actionButtonsPosition: NgxViewBuilderChromePosition;
  showValidateButton: boolean;
  showSubmitButton: boolean;
  showValidationIssuesModal: boolean;
  dialogWidth: string;
  dialogWidthUnit: NgxViewBuilderSizeUnit;
  dialogTitle: string;
  dialogDescription: string;
  dialogFontSize: string;
  dialogMaxWidth: string;
  dialogMaxHeight: string;
  dialogPadding: string;
  dialogShowCloseButton: boolean;
  dialogDraggable: boolean;
  dialogCloseEvents: unknown[];
  dialogFooterActions: unknown[];
  dialogFooterActionsAlign: NgxViewBuilderAlign;
}

export function resolveStructureSettings(
  settings?: Partial<ISettings> | null,
): IResolvedStructureSettings {
  const source = settings ?? {};
  const language = normalizeNonEmptyString(source.language, 'en');
  const width = resolveCssSizeSetting(source.width, source.widthUnit, '1182px');
  const dialogWidth = resolveCssSizeSetting(source.dialogWidth, source.dialogWidthUnit, '720px');

  return {
    width: width.css,
    widthUnit: width.unit,
    language,
    locale: normalizeString(source.locale),
    elementSpacing: normalizeString(source.elementSpacing),
    contentPadding: normalizeString(source.contentPadding),
    removeContentPadding: Boolean(source.removeContentPadding),
    tabletBreakpoint: normalizeString(source.tabletBreakpoint),
    mobileBreakpoint: normalizeString(source.mobileBreakpoint),
    renderMode: normalizeRenderMode(source.renderMode),
    status: normalizeInteractionStatus(source.status),
    showToc: Boolean(source.showToc),
    pageNavigationMode: normalizePageNavigationMode(source.pageNavigationMode),
    allowStepWithoutValidation: Boolean(source.allowStepWithoutValidation),
    pageNavigationPosition: normalizeControlPosition(source.pageNavigationPosition),
    stepperPosition: normalizeControlPosition(source.stepperPosition),
    actionButtonsPosition: normalizeControlPosition(source.actionButtonsPosition),
    showValidateButton:
      source.showValidateButton === undefined ? true : Boolean(source.showValidateButton),
    showSubmitButton:
      source.showSubmitButton === undefined ? true : Boolean(source.showSubmitButton),
    showValidationIssuesModal:
      source.showValidationIssuesModal === undefined
        ? false
        : Boolean(source.showValidationIssuesModal),
    dialogWidth: dialogWidth.css,
    dialogWidthUnit: dialogWidth.unit,
    dialogTitle: normalizeString(source.dialogTitle),
    dialogDescription: normalizeString(source.dialogDescription),
    dialogFontSize: normalizeNonEmptyString(source.dialogFontSize, '14px'),
    dialogMaxWidth: normalizeNonEmptyString(source.dialogMaxWidth, '96%'),
    dialogMaxHeight: normalizeNonEmptyString(source.dialogMaxHeight, '90vh'),
    dialogPadding: normalizeNonEmptyString(source.dialogPadding, '16px'),
    dialogShowCloseButton:
      source.dialogShowCloseButton === undefined ? true : Boolean(source.dialogShowCloseButton),
    dialogDraggable: Boolean(source.dialogDraggable),
    dialogCloseEvents: Array.isArray(source.dialogCloseEvents) ? [...source.dialogCloseEvents] : [],
    dialogFooterActions: Array.isArray(source.dialogFooterActions)
      ? [...source.dialogFooterActions]
      : [],
    dialogFooterActionsAlign: normalizeAlign(source.dialogFooterActionsAlign),
  };
}

export function pruneStructureSettings(settings?: Partial<ISettings> | null): ISettings {
  const source = settings ?? {};
  const resolved = resolveStructureSettings(source);
  const pruned: Record<string, unknown> = {};

  Object.keys(source).forEach((key) => {
    if (!MANAGED_STRUCTURE_SETTING_KEYS.has(key)) {
      pruned[key] = (source as Record<string, unknown>)[key];
    }
  });

  pruned['width'] = resolved.width;
  pruned['widthUnit'] = resolved.widthUnit;
  pruned['language'] = resolved.language;

  if (resolved.locale) {
    pruned['locale'] = resolved.locale;
  }
  if (resolved.elementSpacing) {
    pruned['elementSpacing'] = resolved.elementSpacing;
  }
  // Zero is a meaningful value, so this checks for an empty string rather than for truthiness.
  if (resolved.contentPadding !== '') {
    pruned['contentPadding'] = resolved.contentPadding;
  }
  if (resolved.removeContentPadding) {
    pruned['removeContentPadding'] = true;
  }
  if (resolved.tabletBreakpoint) {
    pruned['tabletBreakpoint'] = resolved.tabletBreakpoint;
  }
  if (resolved.mobileBreakpoint) {
    pruned['mobileBreakpoint'] = resolved.mobileBreakpoint;
  }
  if (resolved.renderMode !== 'page') {
    pruned['renderMode'] = resolved.renderMode;
  }
  if (resolved.status !== 'default') {
    pruned['status'] = resolved.status;
  }
  if (resolved.showToc) {
    pruned['showToc'] = true;
  }
  if (resolved.pageNavigationMode !== 'default') {
    pruned['pageNavigationMode'] = resolved.pageNavigationMode;
  }
  if (resolved.allowStepWithoutValidation) {
    pruned['allowStepWithoutValidation'] = true;
  }
  if (resolved.pageNavigationPosition !== 'top') {
    pruned['pageNavigationPosition'] = resolved.pageNavigationPosition;
  }
  if (resolved.stepperPosition !== 'top') {
    pruned['stepperPosition'] = resolved.stepperPosition;
  }
  if (resolved.actionButtonsPosition !== 'top') {
    pruned['actionButtonsPosition'] = resolved.actionButtonsPosition;
  }
  if (!resolved.showValidateButton) {
    pruned['showValidateButton'] = false;
  }
  if (!resolved.showSubmitButton) {
    pruned['showSubmitButton'] = false;
  }
  if (resolved.showValidationIssuesModal) {
    pruned['showValidationIssuesModal'] = true;
  }

  if (resolved.renderMode === 'dialog') {
    if (resolved.dialogWidth !== '720px') {
      pruned['dialogWidth'] = resolved.dialogWidth;
    }
    if (resolved.dialogWidthUnit !== 'px') {
      pruned['dialogWidthUnit'] = resolved.dialogWidthUnit;
    }
    if (resolved.dialogTitle) {
      pruned['dialogTitle'] = resolved.dialogTitle;
    }
    if (resolved.dialogDescription) {
      pruned['dialogDescription'] = resolved.dialogDescription;
    }
    if (resolved.dialogFontSize !== '14px') {
      pruned['dialogFontSize'] = resolved.dialogFontSize;
    }
    if (resolved.dialogMaxWidth !== '96%') {
      pruned['dialogMaxWidth'] = resolved.dialogMaxWidth;
    }
    if (resolved.dialogMaxHeight !== '90vh') {
      pruned['dialogMaxHeight'] = resolved.dialogMaxHeight;
    }
    if (resolved.dialogPadding !== '16px') {
      pruned['dialogPadding'] = resolved.dialogPadding;
    }
    if (!resolved.dialogShowCloseButton) {
      pruned['dialogShowCloseButton'] = false;
    }
    if (resolved.dialogDraggable) {
      pruned['dialogDraggable'] = true;
    }
    if (resolved.dialogCloseEvents.length > 0) {
      pruned['dialogCloseEvents'] = resolved.dialogCloseEvents;
    }
    if (resolved.dialogFooterActions.length > 0) {
      pruned['dialogFooterActions'] = resolved.dialogFooterActions;
    }
    if (resolved.dialogFooterActionsAlign !== 'right') {
      pruned['dialogFooterActionsAlign'] = resolved.dialogFooterActionsAlign;
    }
  }

  return pruned as ISettings;
}

export function normalizeCssSizeUnit(
  value: unknown,
  fallback: NgxViewBuilderSizeUnit = 'px',
): NgxViewBuilderSizeUnit {
  const normalized = normalizeString(value).toLowerCase();
  if (normalized === '%') {
    return '%';
  }
  if (normalized === 'px') {
    return 'px';
  }
  return fallback;
}

export function resolveCssSizeSetting(
  value: unknown,
  unit: unknown,
  fallbackCss: string,
): IResolvedCssSizeSetting {
  const fallbackParts = parseCssSize(fallbackCss) ?? {
    value: normalizeNonEmptyString(fallbackCss, '0'),
    unit: 'px' as NgxViewBuilderSizeUnit,
  };
  const requestedUnit = normalizeCssSizeUnit(unit, fallbackParts.unit);
  const normalized = normalizeString(value);

  if (!normalized) {
    return {
      value: fallbackParts.value,
      unit: fallbackParts.unit,
      css: composeCssSize(fallbackParts.value, fallbackParts.unit),
    };
  }

  const parsed = parseCssSize(normalized);
  if (!parsed) {
    return {
      value: normalized,
      unit: requestedUnit,
      css: normalized,
    };
  }

  const resolvedUnit = parsed.unit ?? requestedUnit;
  return {
    value: parsed.value,
    unit: resolvedUnit,
    css: composeCssSize(parsed.value, resolvedUnit),
  };
}

export function composeCssSize(value: unknown, unit: unknown): string {
  const normalized = normalizeString(value);
  if (!normalized) {
    return '';
  }

  const parsed = parseCssSize(normalized);
  if (!parsed) {
    return normalized;
  }

  return `${parsed.value}${parsed.unit ?? normalizeCssSizeUnit(unit)}`;
}

function normalizeString(value: unknown): string {
  return String(value ?? '').trim();
}

function normalizeNonEmptyString(value: unknown, fallback: string): string {
  const normalized = normalizeString(value);
  return normalized || fallback;
}

function normalizeRenderMode(value: unknown): NgxViewBuilderRenderMode {
  const normalized = normalizeString(value).toLowerCase();
  return normalized === 'dialog' || normalized === 'canvas' ? normalized : 'page';
}

function normalizeInteractionStatus(value: unknown): NgxViewBuilderInteractionStatus {
  return normalizeString(value).toLowerCase() === 'readonly' ? 'readonly' : 'default';
}

function normalizePageNavigationMode(value: unknown): NgxViewBuilderPageNavigationMode {
  return normalizeString(value).toLowerCase() === 'stepper' ? 'stepper' : 'default';
}

function normalizeControlPosition(value: unknown): NgxViewBuilderChromePosition {
  const normalized = normalizeString(value).toLowerCase();
  if (normalized === 'bottom' || normalized === 'both' || normalized === 'none') {
    return normalized;
  }
  return 'top';
}

function normalizeAlign(value: unknown): NgxViewBuilderAlign {
  const normalized = normalizeString(value).toLowerCase();
  if (normalized === 'left' || normalized === 'center') {
    return normalized;
  }
  return 'right';
}

function parseCssSize(value: unknown): { value: string; unit?: NgxViewBuilderSizeUnit } | null {
  const normalized = normalizeString(value);
  const match = normalized.match(/^(-?\d+(?:\.\d+)?)\s*(px|%)?$/i);
  if (!match) {
    return null;
  }

  return {
    value: match[1],
    unit: match[2]?.toLowerCase() as NgxViewBuilderSizeUnit | undefined,
  };
}
