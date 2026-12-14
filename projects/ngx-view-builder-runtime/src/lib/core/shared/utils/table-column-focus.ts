import { ITableColumnConfig } from '../interfaces/element/table.interface';

export type TableColumnCollection = 'columnsConfig' | 'expandedColumnsConfig';

/**
 * What the properties panel receives when one table column is selected: the column's own
 * settings plus where it lives. The canvas header and the Columns list in the panel build
 * it the same way, so both open the same column.
 */
export type TableColumnFocusPayload<TTable = unknown> = ITableColumnConfig & {
  propertyType: 'tableColumn';

  __tableParent: TTable;

  __columnId: string;

  __columnIndex: number;

  __columnCollection: TableColumnCollection;
};

export function createTableColumnFocusPayload<TTable extends Record<string, unknown> | object>(
  table: TTable,
  column: ITableColumnConfig,
  columnIndex: number,
  collection: TableColumnCollection = 'columnsConfig',
): TableColumnFocusPayload<TTable> {
  return {
    ...column,
    propertyType: 'tableColumn',
    __tableParent: table,
    __columnId: resolveTableColumnIdentity(table, column, columnIndex, collection),
    __columnIndex: columnIndex,
    __columnCollection: collection,
  };
}

export function resolveTableColumnIdentity(
  table: unknown,
  column: ITableColumnConfig,
  columnIndex: number,
  collection: TableColumnCollection = 'columnsConfig',
): string {
  const model = (table ?? {}) as Record<string, unknown>;
  const tableIdentity =
    String(model['uuid'] ?? '').trim() ||
    String(model['name'] ?? '').trim() ||
    String(model['dataPath'] ?? '').trim() ||
    'table';
  const collectionIdentity =
    collection === 'expandedColumnsConfig' ? 'expandedColumnsConfig' : 'columnsConfig';
  const id = String(column?.id ?? '').trim();
  if (id) {
    return `${tableIdentity}|${collectionIdentity}|id:${id}`;
  }
  const key = String(column?.key ?? '').trim();
  if (key) {
    return `${tableIdentity}|${collectionIdentity}|key:${key}`;
  }
  return `${tableIdentity}|${collectionIdentity}|index:${columnIndex}`;
}
