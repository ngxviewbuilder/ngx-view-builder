/** Keys whose value is the name of one data source. */
const SOURCE_NAME_KEYS = new Set([
  'dataSourceName',
  'beforeNavigateDataSourceName',
  'filterOptionsDataSourceName',
  'tableDataSourceName',
  'templateStorageDataSourceName',
  'optionsDataSourceName',
]);

/** Model plumbing that is not part of the view, and back references that would loop. */
const SKIPPED_KEYS = new Set([
  'parentElement',
  'dataService',
  'source',
  'onValueChanging',
  'onValueChanged',
  'onDataMutated',
  'onClearValue',
  'afterDataSourceLoad',
  'onDataSourceChanged',
]);

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Points everything in the view that names data source `oldName` at `newName`: an
 * element's `dataSource` binding, action and setting fields that hold a source name,
 * `dataSource` variables, the template action map, and `runDataSource("…")` or
 * `{__dataSource.…}` inside expressions and texts. Returns how many values changed.
 *
 * Renaming only the source left a table bound to a name nothing answered to any more,
 * so it emptied.
 */
export function renameDataSourceReferences(
  structure: Record<string, unknown> | null | undefined,
  oldName: string,
  newName: string,
): number {
  const from = String(oldName ?? '').trim();
  const to = String(newName ?? '').trim();
  if (!structure || !from || !to || from === to) {
    return 0;
  }
  const callPattern = new RegExp(
    `(\\b(?:runDataSource|reloadDataSource|dataSourceValue|dataSource|runSource|loadDataSource)\\s*\\(\\s*)(["'])${escapeRegExp(from)}\\2`,
    'g',
  );
  const pathPattern = new RegExp(`(__dataSource\\.)${escapeRegExp(from)}(?![\\w$])`, 'g');
  let changes = 0;
  const seen = new WeakSet<object>();

  const rewriteText = (text: string): string => {
    const next = text
      .replace(callPattern, (_match, head: string, quote: string) => `${head}${quote}${to}${quote}`)
      .replace(pathPattern, (_match, head: string) => `${head}${to}`);
    if (next !== text) {
      changes += 1;
    }
    return next;
  };

  const renameList = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map((entry) => (String(entry ?? '').trim() === from ? (changes++, to) : entry));
    }
    if (typeof value === 'string' && value.split(',').some((part) => part.trim() === from)) {
      changes += 1;
      return value
        .split(',')
        .map((part) => (part.trim() === from ? part.replace(from, to) : part))
        .join(',');
    }
    return value;
  };

  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object' || seen.has(node as object)) {
      return;
    }
    seen.add(node as object);
    if (Array.isArray(node)) {
      node.forEach((entry, index) => {
        if (typeof entry === 'string') {
          node[index] = rewriteText(entry);
        } else {
          walk(entry);
        }
      });
      return;
    }
    const record = node as Record<string, unknown>;
    Object.keys(record).forEach((key) => {
      if (SKIPPED_KEYS.has(key)) {
        return;
      }
      const value = record[key];
      if (key === 'dataSource' && value && typeof value === 'object' && !Array.isArray(value)) {
        const binding = value as Record<string, unknown>;
        if (String(binding['name'] ?? '').trim() === from) {
          binding['name'] = to;
          changes += 1;
        }
        walk(binding);
        return;
      }
      if (SOURCE_NAME_KEYS.has(key) && typeof value === 'string') {
        if (value.trim() === from) {
          record[key] = to;
          changes += 1;
        }
        return;
      }
      if (key === 'reloadDataSourceNames') {
        record[key] = renameList(value);
        return;
      }
      if (typeof value === 'string') {
        record[key] = rewriteText(value);
        return;
      }
      walk(value);
    });
  };

  walk(structure['elements']);
  walk(structure['pages']);
  walk(structure['header']);

  const settings = structure['settings'] as Record<string, unknown> | undefined;
  if (settings && typeof settings === 'object') {
    const variables = settings['variables'];
    if (Array.isArray(variables)) {
      variables.forEach((variable) => {
        const row = variable as Record<string, unknown>;
        if (row && row['sourceType'] === 'dataSource' && String(row['source'] ?? '').trim() === from) {
          row['source'] = to;
          changes += 1;
        }
        if (row && typeof row['expression'] === 'string') {
          row['expression'] = rewriteText(row['expression'] as string);
        }
      });
    }
    const actionMap = settings['templateActionMap'];
    if (actionMap && typeof actionMap === 'object') {
      Object.entries(actionMap as Record<string, unknown>).forEach(([fn, sourceName]) => {
        if (String(sourceName ?? '').trim() === from) {
          (actionMap as Record<string, unknown>)[fn] = to;
          changes += 1;
        }
      });
    }
    if (String(settings['templateStorageDataSourceName'] ?? '').trim() === from) {
      settings['templateStorageDataSourceName'] = to;
      changes += 1;
    }
  }

  const dataSources = structure['dataSources'];
  if (Array.isArray(dataSources)) {
    // A source's own url or params can read another source's last answer.
    dataSources.forEach((dataSource) => walk((dataSource as Record<string, unknown>)?.['params']));
  }
  return changes;
}
