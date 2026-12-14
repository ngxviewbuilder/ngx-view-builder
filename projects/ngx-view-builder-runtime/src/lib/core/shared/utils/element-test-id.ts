import { Signal } from '@angular/core';

/**
 * One test id token: `orders[2].sku` -> `orders-2-sku`, `Main street` -> `Main-street`.
 * Case is kept (names are camelCase and people copy them into tests), every other run of
 * characters becomes one dash, and nothing is cut short, so two long option values never
 * end up with the same id.
 */
export function toTestIdToken(value: unknown): string {
  const raw = String(value ?? '').trim();
  const token = raw.replace(/[^A-Za-z0-9_]+/g, '-').replace(/^-+|-+$/g, '');
  if (token || !raw) {
    return token;
  }
  // A value made only of symbols ("%", "+", "€") would otherwise collapse to nothing and
  // share the fallback id with an empty value; it is spelled out instead.
  return Array.from(raw)
    .map((char) => SYMBOL_NAMES[char] ?? `u${char.codePointAt(0)?.toString(16)}`)
    .join('-');
}

const SYMBOL_NAMES: Record<string, string> = {
  '%': 'percent',
  '+': 'plus',
  '-': 'minus',
  '*': 'star',
  '/': 'slash',
  '#': 'hash',
  '@': 'at',
  '&': 'and',
  '=': 'equals',
  '<': 'lt',
  '>': 'gt',
  '€': 'eur',
  '$': 'usd',
  '£': 'gbp',
  '?': 'question',
  '!': 'exclamation',
  '.': 'dot',
  ',': 'comma',
  ' ': 'space',
};

/** The part of an element model a test id is built from. */
export interface IElementTestIdModel {
  name?: string | null;

  dataPath?: string | null;
}

/**
 * The id builder every element template uses: `<prefix>-<part>-<instance>[-<segment>…]`,
 * e.g. `nvb-select-trigger-country`.
 *
 * The instance token is the model's `dataPath`, falling back to its `name`, both written
 * as one dash-joined token (`orders[2].sku` -> `orders-2-sku`). That is what
 * makes two elements of the same type in one view addressable apart - `dataPath` first,
 * because inside a repeater row it already carries the row, so a control in row 2 does not
 * answer to the locator for row 1. Without it a second `select` on a page renders a second
 * `select-element-trigger`, and Playwright fails the whole run on a strict mode violation
 * rather than picking one.
 *
 * Expose it on the component, so the template never concatenates ids by hand:
 *
 * ```ts
 * protected readonly tid = createElementTestId(this.model, 'nvb-select', 'select');
 * ```
 * ```html
 * <button [attr.data-testid]="tid('trigger')">
 * ```
 *
 * `segments` are for repeated parts inside one element - an option row, a day cell - and
 * empty ones drop out, so `tid('option', value)` on an unnamed option stays stable.
 */
export function createElementTestId(
  model: Signal<IElementTestIdModel | null | undefined>,
  prefix: string,
  fallback: string,
): (part: string, ...segments: Array<string | number | null | undefined>) => string {
  // Read on every call rather than memoized: a repeater row's model keeps its
  // identity when a row above it is deleted, only its dataPath is rewritten.
  const instance = (): string => {
    const current = model();

    return (
      toTestIdToken(current?.dataPath) || toTestIdToken(current?.name) || fallback
    );
  };

  return (part: string, ...segments: Array<string | number | null | undefined>): string => {
    const tail = segments
      .map((segment) => toTestIdToken(segment))
      .filter((segment) => segment.length > 0);

    return [`${prefix}-${part}`, instance(), ...tail].join('-');
  };
}
