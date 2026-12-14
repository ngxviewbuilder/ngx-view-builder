/**
 * Element names (the "code" a view refers to in expressions and data paths). New elements
 * are named after their type and a number, like `textInput1`, instead of
 * a bare `el7` that says nothing about what it is.
 */

/** "First name" -> "firstName", "Vardas ir pavardė" -> "vardasIrPavarde"; '' when nothing usable. */
export function toElementCodeName(text: string): string {
  const words = String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) {
    return '';
  }
  const name = words
    .map((word, index) => {
      // Keep inner capitals of camelCase input ("dataSource"), lower the rest.
      const lowered = /[a-z]/.test(word) ? word : word.toLowerCase();
      return index === 0
        ? lowered.charAt(0).toLowerCase() + lowered.slice(1)
        : lowered.charAt(0).toUpperCase() + lowered.slice(1);
    })
    .join('');
  // Names are identifiers in expressions, so they cannot start with a digit.
  return /^[0-9]/.test(name) ? `field${name.charAt(0).toUpperCase()}${name.slice(1)}` : name;
}

/** Every element name in the view, including those inside panel templates. */
export function collectElementNames(elements: Record<string, unknown> | null | undefined): Set<string> {
  const names = new Set<string>();
  const walk = (map: Record<string, unknown> | null | undefined): void => {
    Object.entries(map ?? {}).forEach(([key, element]) => {
      names.add(key);
      const template = (element as { template?: unknown } | null)?.template;
      if (template && typeof template === 'object') {
        walk(template as Record<string, unknown>);
      }
    });
  };
  walk(elements);
  return names;
}

/** `base` + the lowest free number from `start`: text1, text2, ... Adds the result to `reserved`. */
export function nextNumberedName(base: string, reserved: Set<string>, start = 1): string {
  const stem = String(base ?? '').trim() || 'element';
  let index = start;
  while (reserved.has(`${stem}${index}`)) {
    index += 1;
  }
  const name = `${stem}${index}`;
  reserved.add(name);
  return name;
}

/** A free name for a copy of `original`: email -> email2, text1 -> text2. */
export function nextCopyName(original: string, reserved: Set<string>): string {
  const stem = String(original ?? '').trim().replace(/\d+$/, '') || 'element';
  return nextNumberedName(stem, reserved, reserved.has(stem) || stem === original ? 2 : 1);
}

/** Whether `name` still looks generated for `type` (text3), or is a legacy `el7`. */
export function isGeneratedElementName(name: string, type: string): boolean {
  const normalized = String(name ?? '').trim();
  const stem = String(type ?? '').trim();
  return /^el\d+$/.test(normalized) || (Boolean(stem) && new RegExp(`^${stem}\\d+$`).test(normalized));
}

/**
 * Element types that show their own content (a caption, a title, a picture, a chart) and
 * have no use for the field label row the wrapper draws above an element. Added without a
 * label (from the library or by an AI client), they get none, instead of their type or
 * technical name in bold above them.
 */
export const NO_LABEL_ELEMENT_TYPES = new Set([
  'avatar',
  'badge',
  'breadcrumbs',
  'button',
  'chart',
  'customHtml',
  'divider',
  'emptyBlock',
  'htmlSnippet',
  'icon',
  'iframe',
  'image',
  'messageCard',
  'navMenu',
  'pageTitle',
  'progressBar',
  'richTextViewer',
  'spacer',
  'statsCard',
  'toast',
  'video',
]);
