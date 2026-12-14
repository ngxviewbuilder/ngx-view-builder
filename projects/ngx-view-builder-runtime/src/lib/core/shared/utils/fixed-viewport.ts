/**
 * The rectangle a `position: fixed` child of `element` is actually laid out against.
 *
 * Every floating panel in the library measures its trigger with
 * `getBoundingClientRect()`, which returns viewport coordinates, and then hands those
 * numbers to a `position: fixed` element. That is only correct while nothing between the
 * panel and the document root establishes a containing block. `transform`, `translate`,
 * `rotate`, `scale`, `perspective`, `filter`, `backdrop-filter`, `contain` and
 * `will-change` all do, and a host application sets them for entirely ordinary reasons: a
 * centring wrapper, a route transition, a blurred modal backdrop, a paint containment hint.
 * The moment one exists the browser resolves our coordinates against that ancestor's
 * padding box instead of the viewport, and the panel lands off by the scroll offset. On a
 * long page that is hundreds of pixels, which reads as the menu opening somewhere far away.
 *
 * Returning the rectangle rather than a correction offset keeps the callers honest about
 * `bottom` anchoring too, which needs the container's own bottom edge and not just its
 * origin. With no containing block the result is the viewport, so the arithmetic at every
 * call site stays the same in the ordinary case.
 */
export interface IFixedViewport {
  left: number;

  top: number;

  right: number;

  bottom: number;

  width: number;

  height: number;
}

export function resolveFixedViewport(element: Element | null | undefined): IFixedViewport {
  if (typeof window === 'undefined') {
    return buildRect(0, 0, 0, 0);
  }
  const viewport = buildRect(0, 0, window.innerWidth ?? 0, window.innerHeight ?? 0);
  const ancestor = element ? findContainingBlockAncestor(element) : null;
  if (!ancestor) {
    return viewport;
  }
  const rect = ancestor.getBoundingClientRect();
  const style = window.getComputedStyle(ancestor);
  // A containing block is the padding box, so the ancestor's own border has to come off.
  const left = rect.left + toPixels(style.borderLeftWidth);
  const top = rect.top + toPixels(style.borderTopWidth);
  const right = rect.right - toPixels(style.borderRightWidth);
  const bottom = rect.bottom - toPixels(style.borderBottomWidth);
  return buildRect(left, top, right, bottom);
}

function buildRect(left: number, top: number, right: number, bottom: number): IFixedViewport {
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

function findContainingBlockAncestor(element: Element): HTMLElement | null {
  let node = parentOf(element);
  while (node) {
    if (establishesContainingBlock(node)) {
      return node;
    }
    node = parentOf(node);
  }
  return null;
}

/** Walks out of shadow roots as well, since the runtime renders inside one. */
function parentOf(element: Element): HTMLElement | null {
  const parent = element.parentElement;
  if (parent) {
    return parent;
  }
  const root = element.getRootNode?.();
  const host = (root as ShadowRoot | null)?.host;
  return host instanceof HTMLElement ? host : null;
}

function establishesContainingBlock(element: HTMLElement): boolean {
  const style = window.getComputedStyle(element);
  if (
    isSet(style.transform) ||
    isSet(style.perspective) ||
    isSet(style.filter) ||
    isSet((style as CSSStyleDeclaration & { backdropFilter?: string }).backdropFilter) ||
    isSet((style as CSSStyleDeclaration & { translate?: string }).translate) ||
    isSet((style as CSSStyleDeclaration & { rotate?: string }).rotate) ||
    isSet((style as CSSStyleDeclaration & { scale?: string }).scale)
  ) {
    return true;
  }
  // `container-type` is deliberately absent. A query container applies layout containment,
  // but the CSSWG carved fixed positioning out of that: `container-type: inline-size` and
  // `size` leave fixed descendants anchored to the viewport, which every engine implements.
  // Treating a container as a containing block is what made menus inside `.nvb-table-shell`
  // open in the far corner of the page.
  if (/\b(paint|layout|strict|content)\b/.test(style.contain ?? '')) {
    return true;
  }
  // A promise to change one of the properties above counts, the browser sets the
  // containing block up front rather than on the first frame that actually changes.
  return /\b(transform|translate|rotate|scale|perspective|filter|backdrop-filter|contain)\b/.test(
    style.willChange ?? '',
  );
}

function isSet(value: string | null | undefined): boolean {
  const normalized = String(value ?? '').trim();
  return normalized.length > 0 && normalized !== 'none';
}

function toPixels(value: string | null | undefined): number {
  const parsed = Number.parseFloat(String(value ?? ''));
  return Number.isFinite(parsed) ? parsed : 0;
}
