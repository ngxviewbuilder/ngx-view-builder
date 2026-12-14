import { ILocalization } from '../interfaces/structure.interface';

/** `elements.orders.columnsConfig[0].label` -> `orders`. */
function elementNameOfKey(key: string): string {
  const match = /^elements\.([^.[\]]+)[.[]/.exec(key);
  return match ? match[1] : '';
}

/**
 * Drops the translations of elements the view no longer has. Content translation keys
 * start with the element's name, so deleting an element left its rows behind in every
 * language and the translations table kept listing them.
 */
export function pruneElementTranslations(
  localization: ILocalization | null | undefined,
  elements: Record<string, unknown> | null | undefined,
): boolean {
  const texts = localization?.texts;
  if (!texts || typeof texts !== 'object' || !elements) {
    return false;
  }
  let changed = false;
  Object.values(texts).forEach((dictionary) => {
    if (!dictionary || typeof dictionary !== 'object') {
      return;
    }
    Object.keys(dictionary).forEach((key) => {
      const name = elementNameOfKey(key);
      if (name && !Object.prototype.hasOwnProperty.call(elements, name)) {
        delete dictionary[key];
        changed = true;
      }
    });
  });
  return changed;
}

/** Moves an element's translations to its new name when it is renamed. */
export function renameElementTranslations(
  localization: ILocalization | null | undefined,
  oldName: string,
  newName: string,
): boolean {
  const texts = localization?.texts;
  if (!texts || typeof texts !== 'object' || !oldName || !newName || oldName === newName) {
    return false;
  }
  let changed = false;
  Object.values(texts).forEach((dictionary) => {
    if (!dictionary || typeof dictionary !== 'object') {
      return;
    }
    Object.keys(dictionary).forEach((key) => {
      if (elementNameOfKey(key) !== oldName) {
        return;
      }
      const renamedKey = `elements.${newName}${key.slice(`elements.${oldName}`.length)}`;
      dictionary[renamedKey] = dictionary[key];
      delete dictionary[key];
      changed = true;
    });
  });
  return changed;
}
