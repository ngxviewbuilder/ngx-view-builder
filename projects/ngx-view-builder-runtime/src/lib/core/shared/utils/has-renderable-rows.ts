export function hasRenderableRows(rows: unknown): boolean {
  if (!Array.isArray(rows) || rows.length === 0) {
    return false;
  }

  return rows.some((row) => {
    const columns = Array.isArray((row as Record<string, unknown>)?.['columns'])
      ? (((row as Record<string, unknown>)['columns'] as unknown[]) ?? [])
      : [];

    return columns.some(
      (column) => String((column as Record<string, unknown>)?.['elementRef'] ?? '').trim().length > 0,
    );
  });
}
