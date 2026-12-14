export function buildFocusKey(target: unknown): string {
  if (!target || typeof target !== 'object') {
    return String(target ?? '').trim();
  }
  const record = target as Record<string, unknown>;
  const propertyType = String(record['propertyType'] ?? '').trim();
  if (propertyType === 'tableColumn') {
    const parentRecord = asRecord(record['__tableParent']);
    const columnId = String(record['__columnId'] ?? record['__columnIndex'] ?? '').trim();
    const columnCollection = String(record['__columnCollection'] ?? '').trim();
    const parentIdentity = buildElementIdentity(parentRecord);
    if (!parentIdentity && !columnId && !columnCollection) {
      return '';
    }
    return `tableColumn:${parentIdentity}|collection:${columnCollection}|column:${columnId}`;
  }
  const elementIdentity = buildElementIdentity(record);
  if (!elementIdentity) {
    return '';
  }
  return `element:${elementIdentity}`;
}

function buildElementIdentity(target: Record<string, unknown> | null): string {
  if (!target) {
    return '';
  }
  const parentRecord = asRecord(target['parentElement']);
  const parts = [
    buildNamedPart('ownerSchema', parentRecord?.['schemaPath']),
    buildNamedPart('ownerUuid', parentRecord?.['uuid']),
    buildNamedPart('owner', parentRecord?.['name'] ?? target['parentName']),
    buildNamedPart('schema', target['schemaPath']),
    buildNamedPart('data', target['dataPath']),
    buildNamedPart('path', target['path']),
    buildNamedPart('name', target['name']),
    buildNamedPart('uuid', target['uuid']),
  ].filter((value) => value.length > 0);
  return parts.join('|');
}

function buildNamedPart(prefix: string, value: unknown): string {
  const normalized = String(value ?? '').trim();
  if (!normalized) {
    return '';
  }
  return `${prefix}:${normalized}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}
