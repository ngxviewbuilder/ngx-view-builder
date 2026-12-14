export type AlignCommand = 'left' | 'center' | 'right' | 'justify';

export type InlineCommand = 'bold' | 'italic' | 'underline' | 'strikeThrough';

/** A line-spacing multiplier as it appears in the dropdown, e.g. `'1.5'`. */
export type LineHeightOption = string;

export interface IRichTextSelectOption {
  value: string;
  key: string;
  fallback: string;
}

/** A dropdown entry whose label is the value itself - font sizes, line spacing. */
export interface IRichTextNumericOption {
  value: string;
  label: string;
}

export type RichTextMarkTag = 'strong' | 'em' | 'u' | 's' | 'mark' | 'code' | 'sub' | 'sup';

export type RichTextStyleKind = 'font' | 'size' | 'color' | 'highlight';

/** Where a new row or column goes, relative to the cell holding the caret. */
export type RichTextTableRowPosition = 'above' | 'below';

export type RichTextTableColumnPosition = 'left' | 'right';

/** How a table paints its grid lines. */
export type RichTextTableBorder = 'all' | 'outer' | 'none';

export type RichTextCellVerticalAlign = 'top' | 'middle' | 'bottom';

export type RichTextMediaKind = 'image' | 'video' | 'embed';

/** Which half of the image dialog is open: a file picker or a plain URL field. */
export type RichTextMediaSource = 'upload' | 'url';

/**
 * One cell of the rectangular grid a table really is. `anchor` is the `<td>`/`<th>`
 * that owns the slot, and `isAnchor` marks the single slot where that cell starts -
 * every other slot it covers through `colspan`/`rowspan` points back at the same
 * element, which is what makes row and column edits land in the right place.
 */
export interface IRichTextTableSlot {
  cell: HTMLTableCellElement;
  row: number;
  column: number;
  rowSpan: number;
  columnSpan: number;
  isAnchor: boolean;
}

/** A table flattened into slots, row by row. */
export type RichTextTableMatrix = IRichTextTableSlot[][];

/** One undo step: the markup plus where the caret sat inside it. */
export interface IRichTextHistoryEntry {
  html: string;
  startPath: number[];
  startOffset: number;
  endPath: number[];
  endOffset: number;
}
