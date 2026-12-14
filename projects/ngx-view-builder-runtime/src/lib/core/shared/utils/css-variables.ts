/**
 * CSS custom properties from a view definition or the host, written into a `<style>` rule.
 *
 * Names and values come from JSON that may not be the host's own, so each one is kept to
 * what a custom property can hold: a name of the `--word` shape, and a value with none of
 * the characters that would close the declaration or the rule (`;`, `{`, `}`), start a
 * comment, or escape into another construct. Anything else is dropped rather than written.
 */
const NAME = /^--[A-Za-z0-9_-]{1,100}$/;

const FORBIDDEN_IN_VALUE = /[;{}\\\r\n\u0000]|\/\*|<\/|@import|expression\(|javascript:|vbscript:/i;

const MAX_VALUE_LENGTH = 500;

export function isSafeCssVariable(name: string, value: unknown): boolean {
  if (!NAME.test(name)) {
    return false;
  }
  const text = String(value ?? '').trim();
  return text.length > 0 && text.length <= MAX_VALUE_LENGTH && !FORBIDDEN_IN_VALUE.test(text);
}

/** `--a: 1px; --b: red;` from a record, skipping every entry that is not safe to write. */
export function cssVariableDeclarations(cssVariables: Record<string, unknown>): string {
  return Object.keys(cssVariables)
    .filter((key) => isSafeCssVariable(key, cssVariables[key]))
    .map((key) => `${key}: ${String(cssVariables[key]).trim()};`)
    .join(' ');
}
