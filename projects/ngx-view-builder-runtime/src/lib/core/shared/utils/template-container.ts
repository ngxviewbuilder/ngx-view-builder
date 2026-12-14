/**
 * Elements that own their children in a `template` instead of the root `elements` map.
 *
 * A `dynamicPanel` repeats its template once per item of an array. An `objectPanel` renders
 * it exactly once and answers into one object. Both keep child names local to the template,
 * so two panels can each hold a `city` field.
 */
export const TEMPLATE_CONTAINER_TYPES: ReadonlySet<string> = new Set<string>([
  'dynamicPanel',
  'objectPanel',
]);

/** Template containers whose value is a single object rather than an array of rows. */
export const SINGLE_OBJECT_CONTAINER_TYPES: ReadonlySet<string> = new Set<string>(['objectPanel']);

export function isTemplateContainerType(type: unknown): boolean {
  return TEMPLATE_CONTAINER_TYPES.has(String(type ?? '').trim());
}

export function isSingleObjectContainerType(type: unknown): boolean {
  return SINGLE_OBJECT_CONTAINER_TYPES.has(String(type ?? '').trim());
}

/**
 * Where one instance of a container's template lives in the data: `items[2]` for the third
 * row of a dynamic panel, the container's own path for an object panel.
 */
export function templateRowPath(containerPath: string, rowIndex: number, containerType: unknown): string {
  return isSingleObjectContainerType(containerType) ? containerPath : `${containerPath}[${rowIndex}]`;
}

/** The empty value of a template container: `[]` for a repeater, `{}` for an object. */
export function emptyTemplateContainerValue(containerType: unknown): unknown[] | Record<string, unknown> {
  return isSingleObjectContainerType(containerType) ? {} : [];
}

/**
 * The row a changed path points into when it is a value inside one row of a repeater:
 * `lines[3].lt` under `lines` gives 3. The repeater itself, a whole row (`lines[3]`) or
 * anything outside it gives null, since those can add or replace rows.
 */
export function rowIndexOfCellPath(changedPath: string, containerPath: string): number | null {
  const prefix = `${containerPath}[`;
  if (!containerPath || !changedPath.startsWith(prefix)) {
    return null;
  }
  const match = /^(\d+)\]\./.exec(changedPath.slice(prefix.length));
  return match ? Number(match[1]) : null;
}
