import type { IOpenApiOperation } from './openapi.types';

type Json = Record<string, unknown>;

/**
 * The data paths the view's fields write to: top-level names, and `panel.child` for the
 * children of an object panel. A request body field with the same path is bound to it.
 */
export function collectViewDataPaths(structure: unknown): Set<string> {
  const paths = new Set<string>();
  const walk = (elements: unknown, prefix: string): void => {
    if (!elements || typeof elements !== 'object') {
      return;
    }
    Object.values(elements as Record<string, unknown>).forEach((raw) => {
      const element = raw as Json | null;
      const name = String(element?.['name'] ?? '').trim();
      if (!element || !name || element['type'] === 'page') {
        return;
      }
      const path = prefix ? `${prefix}.${name}` : name;
      paths.add(path);
      if (element['type'] === 'objectPanel') {
        walk(element['template'], path);
      }
    });
  };
  walk((structure as Json | null)?.['elements'], '');
  return paths;
}

/** Every word has to appear in the method, path, summary, operationId or a tag. */
export function matchesOperation(operation: IOpenApiOperation, words: string[]): boolean {
  if (!words.length) {
    return true;
  }
  const haystack = [
    operation.method,
    operation.path,
    operation.summary,
    operation.operationId,
    ...operation.tags,
  ]
    .join(' ')
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}
