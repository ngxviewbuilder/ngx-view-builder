import { signal } from '@angular/core';

export const DEFAULT_MOBILE_BREAKPOINT = 768;

export const DEFAULT_TABLET_BREAKPOINT = 1024;

const mobileBreakpoint = signal<number>(DEFAULT_MOBILE_BREAKPOINT);

const tabletBreakpoint = signal<number>(DEFAULT_TABLET_BREAKPOINT);

const contentWidth = signal<number | null>(null);

/**
 * Breakpoints are compared against the content container width, not the window width: a view
 * can sit in a narrow column on a wide page, and then its elements have to wrap to that column.
 * Until the width has been measured this falls back to the window media query.
 */
export function setViewportContentWidth(width: number | null): void {
  const numericWidth = Number(width);

  contentWidth.set(Number.isFinite(numericWidth) && numericWidth > 0 ? numericWidth : null);
}

export function getViewportContentWidth(): number | null {
  return contentWidth();
}

/**
 * View settings may state their own breakpoints, and an empty value falls back to the standard one.
 * The tablet breakpoint is never below the mobile one, which would make the tablet band unreachable.
 */
export function applyViewportBreakpoints(settings?: Record<string, unknown> | null): void {
  const mobile = normalizeBreakpoint(settings?.['mobileBreakpoint'], DEFAULT_MOBILE_BREAKPOINT);
  const tablet = normalizeBreakpoint(settings?.['tabletBreakpoint'], DEFAULT_TABLET_BREAKPOINT);

  mobileBreakpoint.set(mobile);
  tabletBreakpoint.set(Math.max(tablet, mobile));
}

export function getMobileBreakpoint(): number {
  return mobileBreakpoint();
}

export function getTabletBreakpoint(): number {
  return Math.max(tabletBreakpoint(), mobileBreakpoint());
}

export function isMobileWidth(width: unknown): boolean {
  const numericWidth = Number(width);

  return Number.isFinite(numericWidth) && numericWidth > 0 && numericWidth <= getMobileBreakpoint();
}

export function isTabletWidth(width: unknown): boolean {
  const numericWidth = Number(width);

  return Number.isFinite(numericWidth) && numericWidth > 0 && numericWidth <= getTabletBreakpoint();
}

export function isMobileViewport(): boolean {
  return matchesMaxWidth(getMobileBreakpoint());
}

export function isTabletViewport(): boolean {
  return matchesMaxWidth(getTabletBreakpoint());
}

export function normalizeBreakpoint(value: unknown, fallback: number): number {
  const normalized = String(value ?? '')
    .trim()
    .replace(/px$/i, '');

  if (!normalized) {
    return fallback;
  }

  const numericValue = Number(normalized);

  return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : fallback;
}

function matchesMaxWidth(breakpoint: number): boolean {
  const measuredWidth = contentWidth();

  if (typeof measuredWidth === 'number') {
    return measuredWidth <= breakpoint;
  }

  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }

  return window.matchMedia(`(max-width: ${breakpoint}px)`).matches;
}
