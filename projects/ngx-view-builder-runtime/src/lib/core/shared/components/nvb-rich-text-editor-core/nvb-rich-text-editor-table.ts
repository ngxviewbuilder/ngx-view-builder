import {
  TABLE_BORDER_CLASS_PREFIX,
  TABLE_CELL_VALIGN_CLASS_MAP,
  TABLE_CELL_VALIGN_CLASS_PREFIX,
  TABLE_CLASS,
} from './nvb-rich-text-editor-core.constants';
import type {
  RichTextCellVerticalAlign,
  RichTextTableBorder,
  RichTextTableColumnPosition,
  RichTextTableMatrix,
  RichTextTableRowPosition,
  IRichTextTableSlot,
} from './nvb-rich-text-editor-core.types';

/**
 * Table editing kept apart from the component: every helper here works on plain DOM
 * nodes and returns the cell the caret should land in, so the component only has to
 * decide *when* an edit happens, never how a `colspan` has to shift to keep the grid
 * rectangular.
 */

const CELL_TAGS = new Set(['TD', 'TH']);

export function createTableCellContent(): HTMLParagraphElement {
  const paragraph = document.createElement('p');
  paragraph.setAttribute('dir', 'ltr');
  paragraph.appendChild(document.createElement('br'));
  return paragraph;
}

export function createTableCell(tagName: 'td' | 'th' = 'td'): HTMLTableCellElement {
  const cell = document.createElement(tagName) as HTMLTableCellElement;
  cell.appendChild(createTableCellContent());
  return cell;
}

/**
 * Cells hold block content so alignment, lists and headings behave inside a table the
 * same way they do outside it. Markup pasted in from elsewhere rarely does, so every
 * bare run of inline nodes gets a paragraph of its own.
 */
export function ensureTableCellContent(cell: HTMLTableCellElement): void {
  const hasBlockChild = Array.from(cell.children).some((child) =>
    ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BLOCKQUOTE', 'PRE'].includes(
      child.tagName.toUpperCase(),
    ),
  );
  if (hasBlockChild) {
    return;
  }
  if (!cell.childNodes.length) {
    cell.appendChild(createTableCellContent());
    return;
  }
  const paragraph = document.createElement('p');
  paragraph.setAttribute('dir', 'ltr');
  while (cell.firstChild) {
    paragraph.appendChild(cell.firstChild);
  }
  cell.appendChild(paragraph);
}

export function createTableElement(
  rows: number,
  columns: number,
  withHeaderRow: boolean,
): HTMLTableElement {
  const rowCount = Math.max(1, Math.min(50, Math.round(rows)));
  const columnCount = Math.max(1, Math.min(20, Math.round(columns)));

  const table = document.createElement('table');
  table.classList.add(TABLE_CLASS, `${TABLE_BORDER_CLASS_PREFIX}all`);

  const colgroup = document.createElement('colgroup');
  const columnWidth = `${(100 / columnCount).toFixed(4)}%`;
  for (let index = 0; index < columnCount; index += 1) {
    const col = document.createElement('col');
    col.style.width = columnWidth;
    colgroup.appendChild(col);
  }
  table.appendChild(colgroup);

  const body = document.createElement('tbody');
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const row = document.createElement('tr');
    const cellTag = withHeaderRow && rowIndex === 0 ? 'th' : 'td';
    for (let columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
      row.appendChild(createTableCell(cellTag));
    }
    body.appendChild(row);
  }
  table.appendChild(body);
  return table;
}

export function findTableCell(node: Node | null, root: Node | null): HTMLTableCellElement | null {
  let current: Node | null = node;
  while (current && current !== root) {
    if (current instanceof HTMLTableCellElement) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
}

export function findTable(node: Node | null, root: Node | null): HTMLTableElement | null {
  let current: Node | null = node;
  while (current && current !== root) {
    if (current instanceof HTMLTableElement) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
}

export function getTableRows(table: HTMLTableElement): HTMLTableRowElement[] {
  return Array.from(table.querySelectorAll<HTMLTableRowElement>('tr')).filter(
    (row) => findTable(row.parentNode, null) === table,
  );
}

/**
 * Flattens the table into the rectangular grid the browser actually lays out: one slot
 * per (row, column), with every slot a merged cell covers pointing back at that cell.
 */
export function buildTableMatrix(table: HTMLTableElement): RichTextTableMatrix {
  const rows = getTableRows(table);
  const matrix: RichTextTableMatrix = rows.map((): IRichTextTableSlot[] => []);

  rows.forEach((row, rowIndex) => {
    let columnIndex = 0;
    Array.from(row.children).forEach((child) => {
      if (!(child instanceof HTMLTableCellElement) || !CELL_TAGS.has(child.tagName.toUpperCase())) {
        return;
      }
      while (matrix[rowIndex][columnIndex]) {
        columnIndex += 1;
      }
      const rowSpan = Math.max(1, child.rowSpan || 1);
      const columnSpan = Math.max(1, child.colSpan || 1);
      for (let spanRow = 0; spanRow < rowSpan; spanRow += 1) {
        const targetRow = rowIndex + spanRow;
        if (!matrix[targetRow]) {
          continue;
        }
        for (let spanColumn = 0; spanColumn < columnSpan; spanColumn += 1) {
          matrix[targetRow][columnIndex + spanColumn] = {
            cell: child,
            row: rowIndex,
            column: columnIndex,
            rowSpan,
            columnSpan,
            isAnchor: spanRow === 0 && spanColumn === 0,
          };
        }
      }
      columnIndex += columnSpan;
    });
  });

  const columnCount = matrix.reduce((widest, row) => Math.max(widest, row.length), 0);
  matrix.forEach((row) => {
    row.length = columnCount;
  });
  return matrix;
}

export function findSlot(
  matrix: RichTextTableMatrix,
  cell: HTMLTableCellElement,
): IRichTextTableSlot | null {
  for (const row of matrix) {
    for (const slot of row) {
      if (slot?.cell === cell && slot.isAnchor) {
        return slot;
      }
    }
  }
  return null;
}

export function getTableColumnCount(matrix: RichTextTableMatrix): number {
  return matrix.reduce((widest, row) => Math.max(widest, row.length), 0);
}

function ensureColgroup(table: HTMLTableElement, columnCount: number): HTMLElement | null {
  let colgroup = table.querySelector('colgroup');
  if (!colgroup) {
    if (columnCount <= 0) {
      return null;
    }
    colgroup = document.createElement('colgroup');
    table.insertBefore(colgroup, table.firstChild);
  }
  const columns = Array.from(colgroup.children);
  for (let index = columns.length; index < columnCount; index += 1) {
    colgroup.appendChild(document.createElement('col'));
  }
  for (let index = columns.length - 1; index >= columnCount; index -= 1) {
    columns[index].remove();
  }
  return colgroup as HTMLElement;
}

/**
 * Spreads the column widths back out to 100%. Columns added by an edit arrive without a
 * width of their own, so they first take an even share and only then is the whole row
 * rescaled - otherwise a new column would come out zero-wide.
 */
export function normalizeTableColumnWidths(table: HTMLTableElement): void {
  const columnCount = getTableColumnCount(buildTableMatrix(table));
  const colgroup = ensureColgroup(table, columnCount);
  if (!colgroup || columnCount <= 0) {
    return;
  }
  const columns = Array.from(colgroup.children) as HTMLElement[];
  const evenShare = 100 / columnCount;
  const declared = columns.map((column) => {
    const width = parseFloat(column.style.width);
    return Number.isFinite(width) && width > 0 ? width : evenShare;
  });
  const total = declared.reduce((sum, width) => sum + width, 0) || 100;
  columns.forEach((column, index) => {
    column.style.width = `${((declared[index] / total) * 100).toFixed(4)}%`;
  });
}

/** Keeps `<colgroup>` in step with a column that was just added at `index`. */
function insertColumnWidth(table: HTMLTableElement, index: number): void {
  const colgroup = table.querySelector('colgroup');
  if (!colgroup) {
    return;
  }
  const columns = Array.from(colgroup.children);
  const created = document.createElement('col');
  const reference = columns[index] ?? null;
  colgroup.insertBefore(created, reference);
}

/** Drops the `<col>` entries of columns that were just removed. */
function removeColumnWidths(table: HTMLTableElement, from: number, count: number): void {
  const colgroup = table.querySelector('colgroup');
  if (!colgroup) {
    return;
  }
  Array.from(colgroup.children)
    .slice(from, from + Math.max(1, count))
    .forEach((column) => column.remove());
}

export function readTableColumnWidths(table: HTMLTableElement): number[] {
  const columnCount = getTableColumnCount(buildTableMatrix(table));
  const colgroup = ensureColgroup(table, columnCount);
  if (!colgroup) {
    return [];
  }
  return (Array.from(colgroup.children) as HTMLElement[]).map(
    (column) => parseFloat(column.style.width) || 100 / Math.max(columnCount, 1),
  );
}

export function writeTableColumnWidths(table: HTMLTableElement, widths: number[]): void {
  const colgroup = ensureColgroup(table, widths.length);
  if (!colgroup) {
    return;
  }
  (Array.from(colgroup.children) as HTMLElement[]).forEach((column, index) => {
    column.style.width = `${Math.max(3, widths[index] ?? 0).toFixed(4)}%`;
  });
}

function insertColumnCell(reference: HTMLTableCellElement, before: boolean): HTMLTableCellElement {
  const cell = createTableCell(reference.tagName.toUpperCase() === 'TH' ? 'th' : 'td');
  cell.rowSpan = Math.max(1, reference.rowSpan || 1);
  if (before) {
    reference.parentNode?.insertBefore(cell, reference);
  } else {
    reference.parentNode?.insertBefore(cell, reference.nextSibling);
  }
  return cell;
}

export function insertTableColumn(
  table: HTMLTableElement,
  referenceCell: HTMLTableCellElement,
  position: RichTextTableColumnPosition,
): HTMLTableCellElement | null {
  const matrix = buildTableMatrix(table);
  const slot = findSlot(matrix, referenceCell);
  if (!slot) {
    return null;
  }

  const boundary = position === 'left' ? slot.column : slot.column + slot.columnSpan - 1;
  const visited = new Set<HTMLTableCellElement>();
  const created: HTMLTableCellElement[] = [];

  matrix.forEach((row) => {
    const target = row[boundary];
    if (!target || visited.has(target.cell)) {
      return;
    }
    visited.add(target.cell);
    const touchesBoundary =
      position === 'left'
        ? target.column === boundary
        : target.column + target.columnSpan - 1 === boundary;

    if (touchesBoundary) {
      created.push(insertColumnCell(target.cell, position === 'left'));
      return;
    }
    // The cell straddles the new edge, so it just grows by one column.
    target.cell.colSpan = Math.max(1, target.cell.colSpan || 1) + 1;
  });

  insertColumnWidth(table, position === 'left' ? boundary : boundary + 1);
  normalizeTableColumnWidths(table);
  return created[0] ?? null;
}

export function deleteTableColumn(
  table: HTMLTableElement,
  referenceCell: HTMLTableCellElement,
): HTMLTableCellElement | null {
  const matrix = buildTableMatrix(table);
  const slot = findSlot(matrix, referenceCell);
  const columnCount = getTableColumnCount(matrix);
  if (!slot || columnCount <= slot.columnSpan) {
    return null;
  }

  const handled = new Set<HTMLTableCellElement>();
  for (let column = slot.column; column < slot.column + slot.columnSpan; column += 1) {
    matrix.forEach((row) => {
      const target = row[column];
      if (!target || handled.has(target.cell)) {
        return;
      }
      handled.add(target.cell);
      if ((target.cell.colSpan || 1) > 1) {
        target.cell.colSpan = Math.max(1, (target.cell.colSpan || 1) - slot.columnSpan);
        return;
      }
      target.cell.remove();
    });
  }

  removeColumnWidths(table, slot.column, slot.columnSpan);
  normalizeTableColumnWidths(table);
  const nextMatrix = buildTableMatrix(table);
  const fallbackColumn = Math.min(slot.column, getTableColumnCount(nextMatrix) - 1);
  return nextMatrix[slot.row]?.[Math.max(0, fallbackColumn)]?.cell ?? null;
}

export function insertTableRow(
  table: HTMLTableElement,
  referenceCell: HTMLTableCellElement,
  position: RichTextTableRowPosition,
): HTMLTableCellElement | null {
  const matrix = buildTableMatrix(table);
  const slot = findSlot(matrix, referenceCell);
  const rows = getTableRows(table);
  if (!slot || rows.length === 0) {
    return null;
  }

  const boundary = position === 'above' ? slot.row : slot.row + slot.rowSpan - 1;
  const matrixRow = matrix[boundary] ?? [];
  const columnCount = getTableColumnCount(matrix);
  const newRow = document.createElement('tr');
  const heightened = new Set<HTMLTableCellElement>();

  let column = 0;
  while (column < columnCount) {
    const target = matrixRow[column];
    if (!target) {
      newRow.appendChild(createTableCell('td'));
      column += 1;
      continue;
    }
    const crossesBoundary =
      position === 'above'
        ? target.row < boundary
        : target.row + target.rowSpan - 1 > boundary;
    if (crossesBoundary) {
      if (!heightened.has(target.cell)) {
        heightened.add(target.cell);
        target.cell.rowSpan = Math.max(1, target.cell.rowSpan || 1) + 1;
      }
    } else {
      // A header row stays a header row: the copy below it is ordinary body content.
      const useHeader = target.cell.tagName.toUpperCase() === 'TH' && position === 'above';
      const cell = createTableCell(useHeader ? 'th' : 'td');
      cell.colSpan = target.columnSpan;
      newRow.appendChild(cell);
    }
    column += target.columnSpan;
  }

  const anchorRow = rows[boundary];
  if (!anchorRow?.parentNode) {
    return null;
  }
  if (position === 'above') {
    anchorRow.parentNode.insertBefore(newRow, anchorRow);
  } else {
    anchorRow.parentNode.insertBefore(newRow, anchorRow.nextSibling);
  }

  return (newRow.querySelector('td, th') as HTMLTableCellElement | null) ?? null;
}

export function deleteTableRow(
  table: HTMLTableElement,
  referenceCell: HTMLTableCellElement,
): HTMLTableCellElement | null {
  const matrix = buildTableMatrix(table);
  const slot = findSlot(matrix, referenceCell);
  const rows = getTableRows(table);
  if (!slot || rows.length <= slot.rowSpan) {
    return null;
  }

  for (let offset = slot.rowSpan - 1; offset >= 0; offset -= 1) {
    const rowIndex = slot.row + offset;
    const currentMatrix = buildTableMatrix(table);
    const currentRows = getTableRows(table);
    const row = currentRows[rowIndex];
    if (!row) {
      continue;
    }
    const handled = new Set<HTMLTableCellElement>();
    (currentMatrix[rowIndex] ?? []).forEach((target, columnIndex) => {
      if (!target || handled.has(target.cell)) {
        return;
      }
      handled.add(target.cell);
      if (target.row < rowIndex) {
        // Started higher up: it only loses one of the rows it covered.
        target.cell.rowSpan = Math.max(1, (target.cell.rowSpan || 1) - 1);
        return;
      }
      if ((target.cell.rowSpan || 1) > 1) {
        // Started here and reaches further down, so it has to move into the next row.
        const nextRow = currentRows[rowIndex + 1];
        if (nextRow) {
          target.cell.rowSpan = Math.max(1, (target.cell.rowSpan || 1) - 1);
          const following = (currentMatrix[rowIndex + 1] ?? [])
            .slice(columnIndex + target.columnSpan)
            .find((candidate) => candidate && candidate.row === rowIndex + 1);
          if (following) {
            nextRow.insertBefore(target.cell, following.cell);
          } else {
            nextRow.appendChild(target.cell);
          }
        }
      }
    });
    row.remove();
  }

  const nextMatrix = buildTableMatrix(table);
  const fallbackRow = Math.min(slot.row, nextMatrix.length - 1);
  return nextMatrix[Math.max(0, fallbackRow)]?.[slot.column]?.cell ?? null;
}

export function canMergeTableCell(
  table: HTMLTableElement,
  cell: HTMLTableCellElement,
  direction: 'right' | 'down',
): boolean {
  return Boolean(resolveMergeTarget(table, cell, direction));
}

function resolveMergeTarget(
  table: HTMLTableElement,
  cell: HTMLTableCellElement,
  direction: 'right' | 'down',
): IRichTextTableSlot | null {
  const matrix = buildTableMatrix(table);
  const slot = findSlot(matrix, cell);
  if (!slot) {
    return null;
  }
  if (direction === 'right') {
    const neighbour = matrix[slot.row]?.[slot.column + slot.columnSpan];
    if (!neighbour || neighbour.row !== slot.row || neighbour.rowSpan !== slot.rowSpan) {
      return null;
    }
    return neighbour;
  }
  const neighbour = matrix[slot.row + slot.rowSpan]?.[slot.column];
  if (!neighbour || neighbour.column !== slot.column || neighbour.columnSpan !== slot.columnSpan) {
    return null;
  }
  return neighbour;
}

export function mergeTableCell(
  table: HTMLTableElement,
  cell: HTMLTableCellElement,
  direction: 'right' | 'down',
): boolean {
  const neighbour = resolveMergeTarget(table, cell, direction);
  if (!neighbour) {
    return false;
  }

  const neighbourCell = neighbour.cell;
  const neighbourIsBlank = !String(neighbourCell.textContent ?? '').trim();
  if (!neighbourIsBlank) {
    Array.from(neighbourCell.childNodes).forEach((child) => cell.appendChild(child));
  }
  if (direction === 'right') {
    cell.colSpan = Math.max(1, cell.colSpan || 1) + Math.max(1, neighbourCell.colSpan || 1);
  } else {
    cell.rowSpan = Math.max(1, cell.rowSpan || 1) + Math.max(1, neighbourCell.rowSpan || 1);
  }
  const owningRow = neighbourCell.parentElement;
  neighbourCell.remove();
  if (owningRow && !owningRow.querySelector('td, th')) {
    owningRow.remove();
  }
  ensureTableCellContent(cell);
  return true;
}

export function canSplitTableCell(
  cell: HTMLTableCellElement,
  direction: 'horizontal' | 'vertical',
): boolean {
  return direction === 'horizontal'
    ? Math.max(1, cell.colSpan || 1) > 1
    : Math.max(1, cell.rowSpan || 1) > 1;
}

export function splitTableCell(
  table: HTMLTableElement,
  cell: HTMLTableCellElement,
  direction: 'horizontal' | 'vertical',
): boolean {
  if (!canSplitTableCell(cell, direction)) {
    return false;
  }
  const cellTag = cell.tagName.toUpperCase() === 'TH' ? 'th' : 'td';

  if (direction === 'horizontal') {
    const span = Math.max(1, cell.colSpan || 1);
    cell.colSpan = 1;
    let reference: HTMLTableCellElement = cell;
    for (let index = 1; index < span; index += 1) {
      const created = createTableCell(cellTag);
      created.rowSpan = Math.max(1, cell.rowSpan || 1);
      reference.parentNode?.insertBefore(created, reference.nextSibling);
      reference = created;
    }
    return true;
  }

  const matrix = buildTableMatrix(table);
  const slot = findSlot(matrix, cell);
  const rows = getTableRows(table);
  if (!slot) {
    return false;
  }
  const span = Math.max(1, cell.rowSpan || 1);
  cell.rowSpan = 1;
  for (let offset = 1; offset < span; offset += 1) {
    const row = rows[slot.row + offset];
    if (!row) {
      continue;
    }
    const created = createTableCell(cellTag);
    created.colSpan = slot.columnSpan;
    const following = (matrix[slot.row + offset] ?? [])
      .slice(slot.column + slot.columnSpan)
      .find((candidate) => candidate && candidate.row === slot.row + offset);
    if (following) {
      row.insertBefore(created, following.cell);
    } else {
      row.appendChild(created);
    }
  }
  return true;
}

function replaceCellTag(cell: HTMLTableCellElement, tagName: 'td' | 'th'): HTMLTableCellElement {
  if (cell.tagName.toLowerCase() === tagName) {
    return cell;
  }
  const replacement = document.createElement(tagName) as HTMLTableCellElement;
  Array.from(cell.attributes).forEach((attribute) => {
    replacement.setAttribute(attribute.name, attribute.value);
  });
  while (cell.firstChild) {
    replacement.appendChild(cell.firstChild);
  }
  cell.replaceWith(replacement);
  return replacement;
}

export function isTableHeaderRow(table: HTMLTableElement): boolean {
  const matrix = buildTableMatrix(table);
  const firstRow = (matrix[0] ?? []).filter(Boolean);
  return firstRow.length > 0 && firstRow.every((slot) => slot.cell.tagName.toUpperCase() === 'TH');
}

export function isTableHeaderColumn(table: HTMLTableElement): boolean {
  const matrix = buildTableMatrix(table);
  const firstColumn = matrix.map((row) => row[0]).filter(Boolean);
  return (
    firstColumn.length > 0 && firstColumn.every((slot) => slot.cell.tagName.toUpperCase() === 'TH')
  );
}

export function toggleTableHeaderRow(table: HTMLTableElement): void {
  const useHeader = !isTableHeaderRow(table);
  const matrix = buildTableMatrix(table);
  const seen = new Set<HTMLTableCellElement>();
  (matrix[0] ?? []).forEach((slot) => {
    if (!slot || seen.has(slot.cell)) {
      return;
    }
    seen.add(slot.cell);
    replaceCellTag(slot.cell, useHeader ? 'th' : 'td');
  });
}

export function toggleTableHeaderColumn(table: HTMLTableElement): void {
  const useHeader = !isTableHeaderColumn(table);
  const matrix = buildTableMatrix(table);
  const seen = new Set<HTMLTableCellElement>();
  matrix.forEach((row) => {
    const slot = row[0];
    if (!slot || seen.has(slot.cell)) {
      return;
    }
    seen.add(slot.cell);
    replaceCellTag(slot.cell, useHeader ? 'th' : 'td');
  });
}

export function resolveTableBorder(table: HTMLTableElement): RichTextTableBorder {
  const match = Array.from(table.classList).find((className) =>
    className.startsWith(TABLE_BORDER_CLASS_PREFIX),
  );
  const value = match?.slice(TABLE_BORDER_CLASS_PREFIX.length);
  return value === 'none' || value === 'outer' ? value : 'all';
}

export function setTableBorder(table: HTMLTableElement, border: RichTextTableBorder): void {
  Array.from(table.classList)
    .filter((className) => className.startsWith(TABLE_BORDER_CLASS_PREFIX))
    .forEach((className) => table.classList.remove(className));
  table.classList.add(TABLE_CLASS, `${TABLE_BORDER_CLASS_PREFIX}${border}`);
}

export function setTableCellVerticalAlign(
  cell: HTMLTableCellElement,
  align: RichTextCellVerticalAlign,
): void {
  Array.from(cell.classList)
    .filter((className) => className.startsWith(TABLE_CELL_VALIGN_CLASS_PREFIX))
    .forEach((className) => cell.classList.remove(className));
  if (align !== 'top') {
    cell.classList.add(TABLE_CELL_VALIGN_CLASS_MAP[align]);
  }
}

export function resolveTableCellVerticalAlign(
  cell: HTMLTableCellElement,
): RichTextCellVerticalAlign {
  if (cell.classList.contains(TABLE_CELL_VALIGN_CLASS_MAP.middle)) {
    return 'middle';
  }
  if (cell.classList.contains(TABLE_CELL_VALIGN_CLASS_MAP.bottom)) {
    return 'bottom';
  }
  return 'top';
}

/** Paints the caret's cell, or the whole row when `scope` says so. */
export function setTableCellBackground(cell: HTMLTableCellElement, color: string): void {
  const normalized = String(color ?? '').trim();
  if (!normalized || normalized === 'transparent') {
    cell.style.removeProperty('background-color');
    if (!cell.getAttribute('style')?.trim()) {
      cell.removeAttribute('style');
    }
    return;
  }
  cell.style.backgroundColor = normalized;
}

/** Normalises markup that arrived from a paste or from hand-written HTML. */
export function normalizeTableElement(table: HTMLTableElement): void {
  table.classList.add(TABLE_CLASS);
  if (!Array.from(table.classList).some((name) => name.startsWith(TABLE_BORDER_CLASS_PREFIX))) {
    table.classList.add(`${TABLE_BORDER_CLASS_PREFIX}all`);
  }
  table.removeAttribute('border');
  table.removeAttribute('cellpadding');
  table.removeAttribute('cellspacing');
  table.querySelectorAll<HTMLTableCellElement>('td, th').forEach((cell) => {
    ensureTableCellContent(cell);
  });
  normalizeTableColumnWidths(table);
}
