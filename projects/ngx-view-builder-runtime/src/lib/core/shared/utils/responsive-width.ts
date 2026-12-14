export interface IResponsiveViewportState {
  isMobile?: boolean;
  isTablet?: boolean;
}

export interface IResponsiveColumnStyleOptions extends IResponsiveViewportState {
  width?: unknown;
  tabletWidth?: unknown;
  mobileWidth?: unknown;
  isVerticalFlexLayout?: boolean;
  fillWhenUnset?: boolean;
  fitContent?: boolean;
}

export function normalizeResponsiveCssSize(value: unknown): string | null {
  const normalized = String(value ?? '').trim();
  if (!normalized) {
    return null;
  }
  if (/^-?\d+(\.\d+)?$/.test(normalized)) {
    return `${normalized}px`;
  }
  return normalized;
}

export function isRelativeResponsiveWidth(value: string | null): boolean {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (!normalized) {
    return false;
  }
  return (
    normalized.endsWith('%') ||
    normalized.startsWith('calc(') ||
    normalized.startsWith('min(') ||
    normalized.startsWith('max(') ||
    normalized.startsWith('clamp(')
  );
}

export function resolveResponsiveWidth(
  baseWidth: unknown,
  tabletWidth: unknown,
  mobileWidth: unknown,
  viewport: IResponsiveViewportState,
): string | null {
  const normalizedBaseWidth = normalizeResponsiveCssSize(baseWidth);
  const normalizedTabletWidth = normalizeResponsiveCssSize(tabletWidth);
  const normalizedMobileWidth = normalizeResponsiveCssSize(mobileWidth);

  if (viewport.isMobile) {
    return normalizedMobileWidth || normalizedTabletWidth || normalizedBaseWidth;
  }
  if (viewport.isTablet) {
    return normalizedTabletWidth || normalizedBaseWidth;
  }
  return normalizedBaseWidth;
}

export function resolveResponsiveDisplayWidth(width: string | null): string | null {
  if (!width) {
    return null;
  }
  if (isRelativeResponsiveWidth(width)) {
    return width;
  }
  return `min(${width}, 100%)`;
}

export function buildResponsiveColumnStyle(
  options: IResponsiveColumnStyleOptions,
): Record<string, string | null> {
  const isVerticalFlexLayout = Boolean(options.isVerticalFlexLayout);
  const fitContent = Boolean(options.fitContent);
  const width = resolveResponsiveWidth(
    options.width,
    options.tabletWidth,
    options.mobileWidth,
    options,
  );

  if (!width) {
    if (fitContent && !isVerticalFlexLayout) {
      return {
        width: 'fit-content',
        flex: '0 0 auto',
        'max-width': '100%',
        'min-width': '0',
      };
    }

    return {
      width: isVerticalFlexLayout ? '100%' : null,
      flex: isVerticalFlexLayout ? '0 0 auto' : options.fillWhenUnset === false ? null : '1 1 0',
      'max-width': null,
      'min-width': '0',
    };
  }

  const relativeWidth = isRelativeResponsiveWidth(width);
  return {
    width: resolveResponsiveDisplayWidth(width),
    flex: isVerticalFlexLayout ? '0 0 auto' : relativeWidth ? `0 0 ${width}` : `0 1 ${width}`,
    'max-width': width,
    'min-width': '0',
  };
}
