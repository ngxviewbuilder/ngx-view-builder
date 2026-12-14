import type {
  AlignCommand,
  InlineCommand,
  RichTextCellVerticalAlign,
  RichTextMarkTag,
} from './nvb-rich-text-editor-core.types';

export const DEFAULT_FONT = '"Segoe UI", Tahoma, Geneva, Verdana, sans-serif';
export const DEFAULT_TEXT_COLOR = '#1f2937';
export const DEFAULT_FONT_CLASS = 'nvb-rt-font-system';
export const DEFAULT_SIZE_VALUE = '14';
export const DEFAULT_SIZE_CLASS = 'nvb-rt-size-14';
export const DEFAULT_LINE_HEIGHT_VALUE = '1.6';
export const COLOR_CLASS_PREFIX = 'nvb-rt-color-';
export const FONT_CLASS_PREFIX = 'nvb-rt-font-';
export const SIZE_CLASS_PREFIX = 'nvb-rt-size-';
export const ALIGN_CLASS_PREFIX = 'nvb-rt-align-';
export const LINE_HEIGHT_CLASS_PREFIX = 'nvb-rt-leading-';
export const HIGHLIGHT_CLASS_PREFIX = 'nvb-rt-bg-';
export const INDENT_CLASS_PREFIX = 'nvb-rt-indent-';
export const DEFAULT_HIGHLIGHT_COLOR = '#fff3a3';
export const MAX_INDENT_LEVEL = 8;

export const TABLE_CLASS = 'nvb-rt-table';
export const TABLE_BORDER_CLASS_PREFIX = 'nvb-rt-table-border-';
export const TABLE_CELL_VALIGN_CLASS_PREFIX = 'nvb-rt-valign-';
export const TASK_LIST_CLASS = 'nvb-rt-task-list';
export const TASK_ITEM_CLASS = 'nvb-rt-task-item';
export const TASK_ITEM_CHECKED_CLASS = 'nvb-rt-task-checked';
/** Width of the clickable checkbox strip in front of a task item, in pixels. */
export const TASK_ITEM_MARKER_WIDTH = 26;
export const MAX_HISTORY_ENTRIES = 120;
/** Keystrokes closer together than this land in one undo step. */
export const HISTORY_COALESCE_MS = 600;

export const TABLE_CELL_VALIGN_CLASS_MAP: Record<RichTextCellVerticalAlign, string> = {
  top: 'nvb-rt-valign-top',
  middle: 'nvb-rt-valign-middle',
  bottom: 'nvb-rt-valign-bottom',
};

export const DEFAULT_TABLE_ROWS = 3;
export const DEFAULT_TABLE_COLUMNS = 3;
/** Size of the hover grid the table button drops down. */
export const TABLE_PICKER_ROWS = 8;
export const TABLE_PICKER_COLUMNS = 10;

export const TABLE_CELL_BACKGROUND_SWATCHES: string[] = [
  'transparent',
  '#f8fafc',
  '#e2e8f0',
  '#cbd5f5',
  '#bfdbfe',
  '#bbf7d0',
  '#fef08a',
  '#fed7aa',
  '#fecaca',
  '#e9d5ff',
];

export const HIGHLIGHT_SWATCHES: string[] = [
  '#fff3a3',
  '#bbf7d0',
  '#bfdbfe',
  '#fecaca',
  '#e9d5ff',
  '#fed7aa',
  '#d9f99d',
  '#f5d0fe',
];

/**
 * Characters the special-character picker offers. Kept short on purpose: the picker
 * is a quick way to reach a degree sign or an arrow, not a full Unicode browser.
 */
export const SPECIAL_CHARACTERS: string[] = [
  '\u20ac', '\u00a3', '\u00a5', '\u00a2', '\u00a9', '\u00ae', '\u2122', '\u00b0',
  '\u00b1', '\u00d7', '\u00f7', '\u2260', '\u2264', '\u2265', '\u2248', '\u221e',
  '\u00b5', '\u03a9', '\u03c0', '\u2211', '\u221a', '\u222b', '\u2202', '\u0394',
  '\u00bc', '\u00bd', '\u00be', '\u2030', '\u00a7', '\u00b6', '\u2020', '\u2021',
  '\u2190', '\u2191', '\u2192', '\u2193', '\u2194', '\u21d2', '\u21d4', '\u2022',
  '\u2026', '\u2013', '\u2014', '\u00ab', '\u00bb', '\u201c', '\u201d', '\u2018',
  '\u2019', '\u00a0', '\u2713', '\u2717', '\u2605', '\u2606', '\u2665', '\u266a',
];

export const BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'LI',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'PRE',
]);

export const INLINE_TAGS = new Set([
  'STRONG',
  'EM',
  'U',
  'S',
  'MARK',
  'CODE',
  'SUB',
  'SUP',
  'A',
  'SPAN',
  'IMG',
]);

/**
 * Tags that stand on their own directly under the editor root. Anything else that
 * turns up there gets folded into a paragraph, so a table or a rule has to be named
 * here or it would be swallowed by the paragraph before it.
 */
export const ROOT_BLOCK_TAGS = new Set(['UL', 'OL', 'PRE', 'TABLE', 'HR', 'FIGURE']);

export const FONT_CLASS_MAP: Record<string, string> = {
  [DEFAULT_FONT]: DEFAULT_FONT_CLASS,
  ['"IBM Plex Sans", "Segoe UI", sans-serif']: 'nvb-rt-font-ibm-plex-sans',
  ['Georgia, "Times New Roman", serif']: 'nvb-rt-font-georgia',
  ['"Courier New", Courier, monospace']: 'nvb-rt-font-courier',
};

/** Font sizes the dropdown offers, in px - the same ladder a word processor shows. */
export const SIZE_OPTION_VALUES: string[] = [
  '8',
  '9',
  '10',
  '11',
  '12',
  '14',
  '16',
  '18',
  '20',
  '24',
  '28',
  '32',
  '36',
  '48',
  '72',
];

export const SIZE_CLASS_MAP: Record<string, string> = Object.fromEntries(
  SIZE_OPTION_VALUES.map((value) => [value, `${SIZE_CLASS_PREFIX}${value}`]),
);

/**
 * Sizes were named rather than measured before this. Content saved back then still
 * carries those class names, so they keep their stylesheet rules and resolve to the
 * px value the dropdown would show for them.
 */
export const LEGACY_SIZE_CLASS_MAP: Record<string, string> = {
  'nvb-rt-size-small': '12',
  'nvb-rt-size-normal': '14',
  'nvb-rt-size-large': '20',
  'nvb-rt-size-xlarge': '28',
};

/** Line spacing the dropdown offers, as multipliers of the font size. */
export const LINE_HEIGHT_OPTION_VALUES: string[] = [
  '1',
  '1.15',
  '1.25',
  '1.5',
  '1.6',
  '1.75',
  '2',
  '2.5',
  '3',
];

export const ALIGN_CLASS_MAP: Record<AlignCommand, string> = {
  left: 'nvb-rt-align-left',
  center: 'nvb-rt-align-center',
  right: 'nvb-rt-align-right',
  justify: 'nvb-rt-align-justify',
};

export const LINE_HEIGHT_CLASS_MAP: Record<string, string> = Object.fromEntries(
  LINE_HEIGHT_OPTION_VALUES.map((value) => [
    value,
    `${LINE_HEIGHT_CLASS_PREFIX}${value.replace('.', '-')}`,
  ]),
);

/** Same story as the sizes: the three named spacings that came before the numbers. */
export const LEGACY_LINE_HEIGHT_CLASS_MAP: Record<string, string> = {
  'nvb-rt-leading-tight': '1.25',
  'nvb-rt-leading-normal': '1.6',
  'nvb-rt-leading-relaxed': '2',
};

export const MARK_TAG_MAP: Record<InlineCommand, RichTextMarkTag> = {
  bold: 'strong',
  italic: 'em',
  underline: 'u',
  strikeThrough: 's',
};

export const RICH_TEXT_TOOLBAR_TOOLS: Array<{ value: string; label: string }> = [
  { value: 'undo', label: 'Undo' },
  { value: 'redo', label: 'Redo' },
  { value: 'heading', label: 'Heading' },
  { value: 'font', label: 'Font' },
  { value: 'size', label: 'Font size' },
  { value: 'lineHeight', label: 'Line spacing' },
  { value: 'inlineCode', label: 'Inline code' },
  { value: 'subscript', label: 'Subscript' },
  { value: 'superscript', label: 'Superscript' },
  { value: 'bold', label: 'Bold' },
  { value: 'italic', label: 'Italic' },
  { value: 'underline', label: 'Underline' },
  { value: 'strikeThrough', label: 'Strikethrough' },
  { value: 'orderedList', label: 'Ordered list' },
  { value: 'unorderedList', label: 'Unordered list' },
  { value: 'taskList', label: 'Task list' },
  { value: 'indent', label: 'Increase indent' },
  { value: 'outdent', label: 'Decrease indent' },
  { value: 'blockquote', label: 'Quote' },
  { value: 'horizontalRule', label: 'Horizontal rule' },
  { value: 'textColor', label: 'Text color' },
  { value: 'highlight', label: 'Highlight' },
  { value: 'alignLeft', label: 'Align left' },
  { value: 'alignCenter', label: 'Align center' },
  { value: 'alignRight', label: 'Align right' },
  { value: 'alignJustify', label: 'Justify' },
  { value: 'link', label: 'Link' },
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'embed', label: 'Embed' },
  { value: 'table', label: 'Table' },
  { value: 'specialCharacter', label: 'Special character' },
  { value: 'findReplace', label: 'Find and replace' },
  { value: 'sourceCode', label: 'Source code' },
  { value: 'unlink', label: 'Remove link' },
  { value: 'clearFormatting', label: 'Clear formatting' },
];

export const RICH_TEXT_TOOLBAR_ICONS = {
  bold: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M7 5h7a4 4 0 0 1 0 8H7V5Zm0 10h8a3 3 0 1 1 0 6H7v-6Zm3 2v2h4a1 1 0 1 0 0-2h-4Zm0-10v4h3a2 2 0 1 0 0-4h-3Z"/></svg>`,
  italic: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M10 5v2h2.21l-3.42 10H6v2h8v-2h-2.21l3.42-10H18V5h-8Z"/></svg>`,
  underline: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M6 3h2v7a4 4 0 1 0 8 0V3h2v7a6 6 0 1 1-12 0V3Zm-1 16h14v2H5v-2Z"/></svg>`,
  strike: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5 11h14v2H5v-2Zm7 8c-3.31 0-6-1.79-6-4h2c0 1.03 1.79 2 4 2s4-.97 4-2-1.79-2-4-2c-3.31 0-6-1.79-6-4s2.69-4 6-4 6 1.79 6 4h-2c0-1.03-1.79-2-4-2s-4 .97-4 2 1.79 2 4 2c3.31 0 6 1.79 6 4s-2.69 4-6 4Z"/></svg>`,
  textColor: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M11 4h2l5 14h-2.13l-1.2-3.5H9.33L8.13 18H6l5-14Zm-1 8.5h4L12 6.6l-2 5.9ZM5 20h14v2H5v-2Z"/></svg>`,
  alignLeft: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 5h16v2H4V5Zm0 4h10v2H4V9Zm0 4h16v2H4v-2Zm0 4h10v2H4v-2Z"/></svg>`,
  alignCenter: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 5h16v2H4V5Zm3 4h10v2H7V9Zm-3 4h16v2H4v-2Zm3 4h10v2H7v-2Z"/></svg>`,
  alignRight: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 5h16v2H4V5Zm6 4h10v2H10V9ZM4 13h16v2H4v-2Zm6 4h10v2H10v-2Z"/></svg>`,
  alignJustify: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 5h16v2H4V5Zm0 4h16v2H4V9Zm0 4h16v2H4v-2Zm0 4h16v2H4v-2Z"/></svg>`,
  lineSpacing: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M6 7V4l-3 4 3 4V9h12V7H6Zm12 10H6v-3l-3 4 3 4v-3h12v-2Zm2-9h2V6h-2v2Zm0 5h2v-2h-2v2Zm0 5h2v-2h-2v2Z"/></svg>`,
  link: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M10.59 13.41a1.996 1.996 0 0 1 0-2.82l3-3a2 2 0 1 1 2.82 2.82l-1 1 1.41 1.41 1-1a4 4 0 1 0-5.66-5.66l-3 3a4 4 0 0 0 5.66 5.66l.88-.88-1.41-1.41-.88.88a1.996 1.996 0 0 1-2.82 0ZM6.17 18.24a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-.88.88 1.41 1.41.88-.88a2 2 0 1 1 2.82 2.82l-3 3a2 2 0 0 1-2.82-2.82l1-1-1.41-1.41-1 1a4 4 0 0 0 0 5.66Z"/></svg>`,
  unlink: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="m17 7 2 2-2 2-1.41-1.41L17.17 8H14V6h3Zm-7 11H7a4 4 0 0 1 0-8h3v2H7a2 2 0 0 0 0 4h3v2Zm9.19 3.78 1.41-1.41L4.22 4 2.81 5.41 8 10.6V12H9.4l2 2H7a4 4 0 1 0 0 8h7a3.96 3.96 0 0 0 3.19-1.22ZM17 14h-2v-1.17l2-2V14Zm-3-4h-1.17l-2-2H14a4 4 0 1 1 0 8h-3v-2h3a2 2 0 1 0 0-4Z"/></svg>`,
  undo: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12.5 8A8.5 8.5 0 0 1 21 16.5h-2A6.5 6.5 0 0 0 8.3 11.54L11 14.25H4V7l2.89 2.89A8.47 8.47 0 0 1 12.5 8Z"/></svg>`,
  redo: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M11.5 8A8.47 8.47 0 0 1 17.11 9.89L20 7v7h-7l2.7-2.46A6.5 6.5 0 0 0 5 16.5H3A8.5 8.5 0 0 1 11.5 8Z"/></svg>`,
  blockquote: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5 7h6v6H7v4H5V7Zm8 0h6v6h-4v4h-2V7Z"/></svg>`,
  horizontalRule: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 11h16v2H4v-2Z"/></svg>`,
  inlineCode: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="m8.59 16.59-4.58-4.59 4.58-4.59L10 8.82 6.82 12 10 15.18l-1.41 1.41Zm6.82 0L14 15.18 17.18 12 14 8.82l1.41-1.41 4.58 4.59-4.58 4.59ZM13.06 4 9.94 20h-2.03L11.03 4h2.03Z"/></svg>`,
  subscript: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="m5.41 5 4.09 5.16L13.59 5H16l-5.29 6.6L16.3 19H13.8l-4.3-5.46L5.2 19H2.7l5.59-7.4L3 5h2.41Zm12.64 10.6c1.26 0 2.05.62 2.05 1.68 0 .47-.16.88-.48 1.25l-1.29 1.47H20V21h-4.1v-.9l1.94-2.21c.18-.2.26-.38.26-.57 0-.32-.23-.5-.63-.5-.38 0-.73.16-1.05.49l-.79-.9c.47-.54 1.16-.81 2.06-.81Z"/></svg>`,
  superscript: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="m5.41 5 4.09 5.16L13.59 5H16l-5.29 6.6L16.3 19H13.8l-4.3-5.46L5.2 19H2.7l5.59-7.4L3 5h2.41Zm12.64.4c1.26 0 2.05.62 2.05 1.68 0 .47-.16.88-.48 1.25L18.33 9.8H20V11h-4.1v-.9l1.94-2.21c.18-.2.26-.38.26-.57 0-.32-.23-.5-.63-.5-.38 0-.73.16-1.05.49l-.79-.9c.47-.54 1.16-.81 2.06-.81Z"/></svg>`,
  image: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 2v12h14V6H5Zm2 10 3-4 2.5 3 2-2.5L17 16H7Zm2-7.5A1.5 1.5 0 1 1 9 11a1.5 1.5 0 0 1 0-3Z"/></svg>`,
  video: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 5h11a2 2 0 0 1 2 2v2.4l4-2.4v10l-4-2.4V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm0 2v10h11V7H4Z"/></svg>`,
  embed: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 2v3h16V5H4Zm0 5v9h16v-9H4Zm4.4 2.2 1.3 1.3L8.1 15l1.6 1.5-1.3 1.3L5.5 15l2.9-2.8Zm7.2 0L18.5 15l-2.9 2.8-1.3-1.3L15.9 15l-1.6-1.5 1.3-1.3Z"/></svg>`,
  highlight: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 19h16v3H4v-3Zm3.9-4.3 7.8-7.8 2.4 2.4-7.8 7.8H7.9v-2.4Zm9.2-9.2 1.4-1.4a1 1 0 0 1 1.4 0l1 1a1 1 0 0 1 0 1.4l-1.4 1.4-2.4-2.4ZM5.5 13.1h2.4v2.4l-2.4 2.4v-4.8Z"/></svg>`,
  indent: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 3h18v2H3V3Zm8 4h10v2H11V7Zm0 4h10v2H11v-2Zm0 4h10v2H11v-2ZM3 19h18v2H3v-2ZM3 8l4 4-4 4V8Z"/></svg>`,
  outdent: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 3h18v2H3V3Zm8 4h10v2H11V7Zm0 4h10v2H11v-2Zm0 4h10v2H11v-2ZM3 19h18v2H3v-2ZM7 8v8l-4-4 4-4Z"/></svg>`,
  taskList: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M11 5h10v2H11V5Zm0 6h10v2H11v-2Zm0 6h10v2H11v-2ZM4.5 8.6 2.3 6.4l1.4-1.4 0.8 0.8 2.2-2.2 1.4 1.4-3.6 3.6Zm0 6L2.3 12.4l1.4-1.4 0.8 0.8 2.2-2.2 1.4 1.4-3.6 3.6Zm0 6-2.2-2.2 1.4-1.4 0.8 0.8 2.2-2.2 1.4 1.4-3.6 3.6Z"/></svg>`,
  specialCharacter: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 3a7 7 0 0 1 5.1 11.8c-1 1.1-1.6 2-1.8 2.7h3.9V21H13v-2.8c0-1.6.7-3 2.1-4.5A5 5 0 1 0 6.9 13.7C8.3 15.2 9 16.6 9 18.2V21H4.8v-3.5h3.9c-.2-.7-.8-1.6-1.8-2.7A7 7 0 0 1 12 3Z"/></svg>`,
  findReplace: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M10 3a7 7 0 0 1 5.5 11.3l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1 1 10 3Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm-1 2.2h2v2.3h2.3v2H11v2.3H9v-2.3H6.7v-2H9V7.2Z"/></svg>`,
  sourceCode: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M8.6 16.6 4 12l4.6-4.6L10 8.8 6.8 12 10 15.2l-1.4 1.4Zm6.8 0L14 15.2 17.2 12 14 8.8l1.4-1.4L20 12l-4.6 4.6Z"/></svg>`,
  table: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm1 2v3h4V5H5Zm6 0v3h3V5h-3Zm5 0v3h3V5h-3ZM5 10v3h4v-3H5Zm6 0v3h3v-3h-3Zm5 0v3h3v-3h-3ZM5 15v4h4v-4H5Zm6 0v4h3v-4h-3Zm5 0v4h3v-4h-3Z"/></svg>`,
  tableRowAbove: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 14h18v6H3v-6Zm8-12h2v3h3v2h-3v3h-2V7H8V5h3V2Z"/></svg>`,
  tableRowBelow: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 4h18v6H3V4Zm8 8h2v3h3v2h-3v3h-2v-3H8v-2h3v-3Z"/></svg>`,
  tableColumnLeft: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M14 3h6v18h-6V3ZM5 11V8h2v3h3v2H7v3H5v-3H2v-2h3Z"/></svg>`,
  tableColumnRight: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 3h6v18H4V3Zm13 8V8h2v3h3v2h-3v3h-2v-3h-3v-2h3Z"/></svg>`,
  tableDeleteRow: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 4h18v5H3V4Zm0 11h18v5H3v-5Zm5-4h8v2H8v-2Z"/></svg>`,
  tableDeleteColumn: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 3h5v18H4V3Zm11 0h5v18h-5V3Zm-4.5 8h4v2h-4v-2Z"/></svg>`,
  tableMergeCells: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm1 2v12h14V6H5Zm2.5 5h3.2L9.3 9.6l1.4-1.4L14.5 12l-3.8 3.8-1.4-1.4L10.7 13H7.5v-2Z"/></svg>`,
  tableSplitCell: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm1 2v12h14V6H5Zm6 1h2v10h-2V7Z"/></svg>`,
  tableHeaderRow: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm1 2v3h14V6H5Zm0 5v7h14v-7H5Z"/></svg>`,
  tableHeaderColumn: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm1 2v12h4V6H5Zm6 0v12h8V6h-8Z"/></svg>`,
  tableCellBackground: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M16.6 12.6 7.4 3.4 6 4.8l2 2-4.6 4.6a1 1 0 0 0 0 1.4l6.4 6.4a1 1 0 0 0 1.4 0l5.4-5.4a1 1 0 0 0 0-1.2ZM6.6 12.8 10.4 9l3.8 3.8H6.6ZM19 14s-2 2.2-2 3.5a2 2 0 1 0 4 0c0-1.3-2-3.5-2-3.5Z"/></svg>`,
  tableDelete: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 3h16a1 1 0 0 1 1 1v7h-2V9h-5v2h-2V9H9v3h3v2H9v5h3v2H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm1 2v2h2V5H5Zm4 0v2h4V5H9Zm6 0v2h4V5h-4ZM5 9v3h2V9H5Zm0 5v5h2v-5H5Zm11.2 1.4 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1-1.4 1.4-2.1-2.1-2.1 2.1-1.4-1.4 2.1-2.1-2.1-2.1 1.4-1.4 2.1 2.1Z"/></svg>`,
} as const;

/**
 * What a `richText` element shows when nobody has picked a toolbar: the tools most
 * documents actually need. Everything else is a tick away in the element's
 * `toolbarTools` property. The HTML property editor ignores this and shows the lot,
 * because that is where content gets authored rather than filled in.
 */
export const RICH_TEXT_DEFAULT_TOOLBAR_TOOLS: string[] = [
  'undo',
  'redo',
  'heading',
  'size',
  'bold',
  'italic',
  'underline',
  'strikeThrough',
  'textColor',
  'orderedList',
  'unorderedList',
  'alignLeft',
  'alignCenter',
  'alignRight',
  'link',
  'unlink',
  'image',
  'clearFormatting',
];
