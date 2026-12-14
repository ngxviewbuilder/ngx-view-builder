import { toTestIdToken } from '../../utils/element-test-id';
import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  OnDestroy,
  Output,
  ViewChild,
  ViewEncapsulation,
  effect,
  inject,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NvbIcon } from '../nvb-icon/nvb-icon';
import { NvbSelect } from '../nvb-select/nvb-select';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { UiTranslationService } from '../../services/ui-translation.service';
import { MarkupSecurityService } from '../../services/markup-security.service';
import {
  ALIGN_CLASS_MAP,
  ALIGN_CLASS_PREFIX,
  BLOCK_TAGS,
  COLOR_CLASS_PREFIX,
  DEFAULT_FONT,
  DEFAULT_FONT_CLASS,
  DEFAULT_HIGHLIGHT_COLOR,
  DEFAULT_LINE_HEIGHT_VALUE,
  DEFAULT_SIZE_CLASS,
  DEFAULT_SIZE_VALUE,
  DEFAULT_TABLE_COLUMNS,
  DEFAULT_TABLE_ROWS,
  DEFAULT_TEXT_COLOR,
  FONT_CLASS_MAP,
  FONT_CLASS_PREFIX,
  HIGHLIGHT_CLASS_PREFIX,
  HIGHLIGHT_SWATCHES,
  HISTORY_COALESCE_MS,
  INDENT_CLASS_PREFIX,
  INLINE_TAGS,
  LEGACY_LINE_HEIGHT_CLASS_MAP,
  LEGACY_SIZE_CLASS_MAP,
  LINE_HEIGHT_CLASS_MAP,
  LINE_HEIGHT_CLASS_PREFIX,
  LINE_HEIGHT_OPTION_VALUES,
  MARK_TAG_MAP,
  MAX_HISTORY_ENTRIES,
  MAX_INDENT_LEVEL,
  RICH_TEXT_TOOLBAR_ICONS,
  RICH_TEXT_TOOLBAR_TOOLS,
  ROOT_BLOCK_TAGS,
  SIZE_CLASS_MAP,
  SIZE_CLASS_PREFIX,
  SIZE_OPTION_VALUES,
  SPECIAL_CHARACTERS,
  TABLE_CELL_BACKGROUND_SWATCHES,
  TABLE_PICKER_COLUMNS,
  TABLE_PICKER_ROWS,
  TASK_ITEM_CHECKED_CLASS,
  TASK_ITEM_CLASS,
  TASK_ITEM_MARKER_WIDTH,
  TASK_LIST_CLASS,
} from './nvb-rich-text-editor-core.constants';
import {
  buildTableMatrix,
  canMergeTableCell,
  canSplitTableCell,
  createTableElement,
  deleteTableColumn,
  deleteTableRow,
  ensureTableCellContent,
  findSlot,
  findTable,
  findTableCell,
  getTableColumnCount,
  insertTableColumn,
  insertTableRow,
  isTableHeaderColumn,
  isTableHeaderRow,
  mergeTableCell,
  normalizeTableElement,
  readTableColumnWidths,
  resolveTableBorder,
  resolveTableCellVerticalAlign,
  setTableBorder,
  setTableCellBackground,
  setTableCellVerticalAlign,
  splitTableCell,
  toggleTableHeaderColumn,
  toggleTableHeaderRow,
  writeTableColumnWidths,
} from './nvb-rich-text-editor-table';
import type {
  AlignCommand,
  InlineCommand,
  IRichTextHistoryEntry,
  IRichTextNumericOption,
  IRichTextSelectOption,
  LineHeightOption,
  RichTextCellVerticalAlign,
  RichTextMarkTag,
  RichTextMediaKind,
  RichTextMediaSource,
  RichTextStyleKind,
  RichTextTableBorder,
  RichTextTableColumnPosition,
  RichTextTableRowPosition,
} from './nvb-rich-text-editor-core.types';

/** Tags a paste is allowed to bring in; everything else is unwrapped, not dropped. */
const PASTE_ALLOWED_TAGS = new Set([
  'a', 'b', 'blockquote', 'br', 'caption', 'code', 'col', 'colgroup', 'div', 'em', 'font',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'mark', 'ol', 'p', 'pre', 's',
  'small', 'span', 'strike', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th',
  'thead', 'tr', 'u', 'ul',
]);

/** Declarations worth keeping off a paste; the rest is editor styling, not content. */
const PASTE_ALLOWED_STYLES = new Set([
  'background-color',
  'color',
  'font-style',
  'font-weight',
  'text-align',
  'text-decoration',
  'vertical-align',
  'width',
]);

@Component({
  selector: 'nvb-rich-text-editor-core',
  imports: [NvbSelect, NvbIcon, UiTranslatePipe],
  templateUrl: './nvb-rich-text-editor-core.html',
  styleUrl: './nvb-rich-text-editor-core.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  encapsulation: ViewEncapsulation.None,
})
export class NvbRichTextEditorCore implements AfterViewInit, OnDestroy {
  private readonly linkMarkerAttribute = 'data-nvb-rich-text-link-marker';

  html = input<string>('');
  htmlCss = input<string>('');
  readOnly = input<boolean>(false);
  showToolbar = input<boolean>(true);
  emitOnInput = input<boolean>(true);
  placeholder = input<string>('Write content...');
  minimalViewer = input<boolean>(false);
  showWordCount = input<boolean>(false);
  enabledTools = input<string[] | null>(null);

  /** Base of the toolbar's test ids, the rich text element's own id when it has one. */
  testId = input<string>('');

  tid(part: string, ...segments: Array<string | number | null | undefined>): string {
    const tail = segments.map((segment) => toTestIdToken(segment)).filter(Boolean);
    return [this.testId() || 'nvb-rich-text', part, ...tail].join('-');
  }

  isToolEnabled(tool: string): boolean {
    const tools = this.enabledTools();
    if (!Array.isArray(tools)) {
      return true;
    }
    return tools.includes(tool);
  }

  hasAnyTool(...tools: string[]): boolean {
    return tools.some((tool) => this.isToolEnabled(tool));
  }

  hasAnyToolbarTool(): boolean {
    return RICH_TEXT_TOOLBAR_TOOLS.some((tool) => this.isToolEnabled(tool.value));
  }

  @Output() htmlChange = new EventEmitter<string>();
  @Output() htmlCssChange = new EventEmitter<string>();
  @Output() editorFocus = new EventEmitter<void>();
  @Output() editorBlur = new EventEmitter<string>();

  @ViewChild('rootRef', { static: true }) rootRef!: ElementRef<HTMLElement>;
  @ViewChild('editableRef', { static: true }) editableRef!: ElementRef<HTMLDivElement>;
  @ViewChild('toolbarRef') toolbarRef?: ElementRef<HTMLDivElement>;
  @ViewChild('imageInputRef') imageInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('linkPopupRef') linkPopupRef?: ElementRef<HTMLDivElement>;
  @ViewChild('linkButtonRef') linkButtonRef?: ElementRef<HTMLButtonElement>;
  @ViewChild('linkUrlInputRef') linkUrlInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('mediaUrlInputRef') mediaUrlInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('findInputRef') findInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('sourceTextareaRef') sourceTextareaRef?: ElementRef<HTMLTextAreaElement>;

  readonly headingOptions: IRichTextSelectOption[] = [
    { value: 'P', key: 'richText.headingParagraph', fallback: 'P' },
    { value: 'H1', key: 'richText.headingH1', fallback: 'H1' },
    { value: 'H2', key: 'richText.headingH2', fallback: 'H2' },
    { value: 'H3', key: 'richText.headingH3', fallback: 'H3' },
    { value: 'H4', key: 'richText.headingH4', fallback: 'H4' },
  ];
  readonly fontOptions: IRichTextSelectOption[] = [
    { value: DEFAULT_FONT, key: 'richText.fontSystem', fallback: 'System UI' },
    {
      value: '"IBM Plex Sans", "Segoe UI", sans-serif',
      key: 'richText.fontIbmPlexSans',
      fallback: 'IBM Plex Sans',
    },
    {
      value: 'Georgia, "Times New Roman", serif',
      key: 'richText.fontGeorgia',
      fallback: 'Georgia',
    },
    {
      value: '"Courier New", Courier, monospace',
      key: 'richText.fontCourier',
      fallback: 'Courier New',
    },
  ];
  readonly sizeOptions: IRichTextNumericOption[] = SIZE_OPTION_VALUES.map((value) => ({
    value,
    label: value,
  }));
  readonly lineHeightOptions: IRichTextNumericOption[] = LINE_HEIGHT_OPTION_VALUES.map(
    (value) => ({ value, label: value }),
  );
  heading = 'P';
  font = DEFAULT_FONT;
  size = DEFAULT_SIZE_VALUE;
  lineHeight: LineHeightOption = DEFAULT_LINE_HEIGHT_VALUE;
  textColor = DEFAULT_TEXT_COLOR;
  isBold = false;
  isItalic = false;
  isUnderline = false;
  isStrike = false;
  isInlineCode = false;
  isSubscript = false;
  isSuperscript = false;
  isBlockquote = false;
  align: AlignCommand = 'left';
  selectedMediaNode: HTMLElement | null = null;
  mediaOverlayTop = 0;
  mediaOverlayLeft = 0;
  mediaOverlayWidth = 0;
  mediaOverlayBottom = 0;
  mediaSizePercent = 35;
  mediaResizeHandleLeft = 0;
  mediaResizeHandleTop = 0;
  showLinkPopup = false;
  linkUrl = '';
  linkPopupTop = 0;
  linkPopupLeft = 0;

  highlightColor = DEFAULT_HIGHLIGHT_COLOR;
  isHighlighted = false;
  indentLevel = 0;
  isTaskList = false;

  readonly highlightSwatches = HIGHLIGHT_SWATCHES;
  readonly tableCellBackgroundSwatches = TABLE_CELL_BACKGROUND_SWATCHES;
  readonly specialCharacters = SPECIAL_CHARACTERS;
  readonly tablePickerRowRange = Array.from({ length: TABLE_PICKER_ROWS }, (_value, index) => index);
  readonly tablePickerColumnRange = Array.from(
    { length: TABLE_PICKER_COLUMNS },
    (_value, index) => index,
  );

  showHighlightPopup = false;
  showTablePicker = false;
  showSpecialCharacterPopup = false;
  showFindPopup = false;
  showMediaPopup = false;
  showTableCellColorPopup = false;
  popupTop = 0;
  popupLeft = 0;

  tablePickerRows = 0;
  tablePickerColumns = 0;
  tablePickerWithHeader = true;

  mediaKind: RichTextMediaKind = 'image';
  mediaSource: RichTextMediaSource = 'upload';
  mediaUrl = '';
  mediaAlt = '';

  findQuery = '';
  replaceValue = '';
  findMatchCase = false;
  findStatus = '';

  isSourceMode = false;
  sourceDraft = '';

  readonly wordCount = signal(0);
  readonly characterCount = signal(0);

  activeTable: HTMLTableElement | null = null;
  activeTableCell: HTMLTableCellElement | null = null;
  tableOverlayTop = 0;
  tableOverlayLeft = 0;
  tableBorder: RichTextTableBorder = 'all';
  tableCellVerticalAlign: RichTextCellVerticalAlign = 'top';
  hasTableHeaderRow = false;
  hasTableHeaderColumn = false;
  canMergeRight = false;
  canMergeDown = false;
  canSplitHorizontally = false;
  canSplitVertically = false;
  tableColumnHandles: Array<{ index: number; left: number; top: number; height: number }> = [];

  readonly boldIconSvg = RICH_TEXT_TOOLBAR_ICONS.bold;
  readonly italicIconSvg = RICH_TEXT_TOOLBAR_ICONS.italic;
  readonly underlineIconSvg = RICH_TEXT_TOOLBAR_ICONS.underline;
  readonly strikeIconSvg = RICH_TEXT_TOOLBAR_ICONS.strike;
  readonly textColorIconSvg = RICH_TEXT_TOOLBAR_ICONS.textColor;
  readonly alignLeftIconSvg = RICH_TEXT_TOOLBAR_ICONS.alignLeft;
  readonly alignCenterIconSvg = RICH_TEXT_TOOLBAR_ICONS.alignCenter;
  readonly alignRightIconSvg = RICH_TEXT_TOOLBAR_ICONS.alignRight;
  readonly alignJustifyIconSvg = RICH_TEXT_TOOLBAR_ICONS.alignJustify;
  readonly lineSpacingIconSvg = RICH_TEXT_TOOLBAR_ICONS.lineSpacing;
  readonly linkIconSvg = RICH_TEXT_TOOLBAR_ICONS.link;
  readonly unlinkIconSvg = RICH_TEXT_TOOLBAR_ICONS.unlink;
  readonly blockquoteIconSvg = RICH_TEXT_TOOLBAR_ICONS.blockquote;
  readonly horizontalRuleIconSvg = RICH_TEXT_TOOLBAR_ICONS.horizontalRule;
  readonly inlineCodeIconSvg = RICH_TEXT_TOOLBAR_ICONS.inlineCode;
  readonly subscriptIconSvg = RICH_TEXT_TOOLBAR_ICONS.subscript;
  readonly superscriptIconSvg = RICH_TEXT_TOOLBAR_ICONS.superscript;
  readonly imageIconSvg = RICH_TEXT_TOOLBAR_ICONS.image;
  readonly videoIconSvg = RICH_TEXT_TOOLBAR_ICONS.video;
  readonly embedIconSvg = RICH_TEXT_TOOLBAR_ICONS.embed;
  readonly highlightIconSvg = RICH_TEXT_TOOLBAR_ICONS.highlight;
  readonly indentIconSvg = RICH_TEXT_TOOLBAR_ICONS.indent;
  readonly outdentIconSvg = RICH_TEXT_TOOLBAR_ICONS.outdent;
  readonly taskListIconSvg = RICH_TEXT_TOOLBAR_ICONS.taskList;
  readonly specialCharacterIconSvg = RICH_TEXT_TOOLBAR_ICONS.specialCharacter;
  readonly findReplaceIconSvg = RICH_TEXT_TOOLBAR_ICONS.findReplace;
  readonly sourceCodeIconSvg = RICH_TEXT_TOOLBAR_ICONS.sourceCode;
  readonly tableIconSvg = RICH_TEXT_TOOLBAR_ICONS.table;
  readonly tableRowAboveIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableRowAbove;
  readonly tableRowBelowIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableRowBelow;
  readonly tableColumnLeftIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableColumnLeft;
  readonly tableColumnRightIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableColumnRight;
  readonly tableDeleteRowIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableDeleteRow;
  readonly tableDeleteColumnIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableDeleteColumn;
  readonly tableMergeCellsIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableMergeCells;
  readonly tableSplitCellIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableSplitCell;
  readonly tableHeaderRowIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableHeaderRow;
  readonly tableHeaderColumnIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableHeaderColumn;
  readonly tableCellBackgroundIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableCellBackground;
  readonly tableDeleteIconSvg = RICH_TEXT_TOOLBAR_ICONS.tableDelete;
  readonly undoIconSvg = RICH_TEXT_TOOLBAR_ICONS.undo;
  readonly redoIconSvg = RICH_TEXT_TOOLBAR_ICONS.redo;

  private savedRange: Range | null = null;
  private linkSelectionRange: Range | null = null;
  private skipFocusSelectionSync = false;
  private hasViewInitialized = false;
  private colorClassMap = new Map<string, string>();
  private readonly uiTranslationService = inject(UiTranslationService);
  private readonly markupSecurityService = inject(MarkupSecurityService);
  private isMediaResizeDragging = false;
  private mediaResizeStartX = 0;
  private mediaResizeStartPercent = 35;
  private draggingMediaNode: HTMLElement | null = null;
  private pendingMediaDropRange: Range | null = null;
  showMediaDropCaret = false;
  mediaDropCaretLeft = 0;
  mediaDropCaretTop = 0;
  mediaDropCaretHeight = 0;

  private highlightClassMap = new Map<string, string>();
  private historyStack: IRichTextHistoryEntry[] = [];
  private historyIndex = -1;
  private historyTimer: ReturnType<typeof setTimeout> | null = null;
  private isRestoringHistory = false;
  private lastHistoryStamp = 0;
  private isTableColumnResizing = false;
  private tableResizeColumnIndex = -1;
  private tableResizeStartX = 0;
  private tableResizeStartWidths: number[] = [];
  private tableResizeTableWidth = 1;
  private findMatchIndex = -1;

  constructor() {
    effect(() => {
      this.readOnly();
      queueMicrotask(() => {
        this.applyReadonlyState();
      });
    });

    effect(() => {
      const nextHtml = this.html();
      if (!this.hasViewInitialized) {
        return;
      }
      queueMicrotask(() => {
        this.syncIncomingHtml(nextHtml);
      });
    });

    effect(() => {
      const nextCss = this.htmlCss();
      if (!this.hasViewInitialized) {
        return;
      }
      queueMicrotask(() => {
        this.syncIncomingCss(nextCss);
      });
    });
  }

  ngAfterViewInit(): void {
    this.hasViewInitialized = true;
    this.syncIncomingCss(this.htmlCss());
    this.syncIncomingHtml(this.html());
    this.applyReadonlyState();

    this.resetHistory();
    this.updateCounts();

    queueMicrotask(() => {
      this.captureSelection();
      this.refreshToolbarState();
    });
  }

  ngOnDestroy(): void {
    this.removeLinkSelectionMarkers();
    this.clearHistoryTimer();
  }

  onToolbarControlMouseDown(event: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.captureSelectionFromWindow();
    this.persistLinkSelectionMarkers();
  }

  onEditorFocus(): void {
    if (this.readOnly() || this.skipFocusSelectionSync) {
      return;
    }
    this.captureSelection();
    this.refreshToolbarState();
    this.editorFocus.emit();
  }

  onEditorInput(): void {
    if (this.readOnly()) {
      return;
    }
    this.normalizeEditorRootBlocks();
    this.enforceLtrContext();
    this.syncSelectedMediaState();
    this.syncActiveTableState();
    this.captureSelection();
    this.refreshToolbarState();
    this.scheduleHistorySnapshot();
    if (this.emitOnInput()) {
      this.emitCurrentHtml();
    }
  }

  onEditorClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest?.('a') as HTMLAnchorElement | null;

    if (this.toggleTaskItemFromClick(event)) {
      return;
    }

    if (this.readOnly()) {
      this.clearSelectedMedia();
      if (!anchor?.href) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      window.open(anchor.href, '_blank', 'noopener,noreferrer');
      return;
    }

    const mediaNode = this.findSelectableMediaNode(target);
    if (mediaNode) {
      event.preventDefault();
      event.stopPropagation();
      this.selectMediaNode(mediaNode);
      return;
    }

    if (!anchor?.href) {
      this.clearSelectedMedia();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    window.open(anchor.href, '_blank', 'noopener,noreferrer');
  }

  onEditorBlur(): void {
    if (this.showLinkPopup || this.readOnly()) {
      return;
    }
    const html = this.getCleanHtml();
    this.editorBlur.emit(html);
  }

  onEditorCursorChange(): void {
    if (this.readOnly()) {
      return;
    }
    if (!this.selectedMediaNode) {
      this.clearSelectedMedia();
    }
    this.captureSelection();
    this.refreshToolbarState();
    this.syncActiveTableState();
  }

  onEditorScroll(): void {
    this.syncSelectedMediaState();
    this.syncActiveTableState();
  }

  onEditorDragStart(event: DragEvent): void {
    if (this.readOnly()) {
      return;
    }
    const target = event.target as HTMLElement | null;
    const mediaNode = this.findSelectableMediaNode(target);
    const editor = this.editableRef?.nativeElement;
    if (!mediaNode || !editor?.contains(mediaNode)) {
      return;
    }

    this.selectMediaNode(mediaNode);
    this.draggingMediaNode = mediaNode;
    mediaNode.classList.add('nvb-rt-media-dragging');

    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', 'nvb-rich-text-media');
      try {
        event.dataTransfer.setDragImage(
          mediaNode,
          Math.min(Math.max(mediaNode.clientWidth / 2, 16), 60),
          Math.min(Math.max(mediaNode.clientHeight / 2, 16), 60),
        );
      } catch {
        // Some browsers may reject custom drag images for certain nodes.
      }
    }
  }

  onEditorDragOver(event: DragEvent): void {
    this.handleMediaDragOver(event);
  }

  onEditorDrop(event: DragEvent): void {
    this.handleMediaDrop(event);
  }

  onEditorDragEnd(): void {
    this.draggingMediaNode?.classList.remove('nvb-rt-media-dragging');
    this.draggingMediaNode = null;
    this.pendingMediaDropRange = null;
    this.clearMediaDropCaret();
  }

  onEditorKeyDown(event: KeyboardEvent): void {
    if (this.readOnly()) {
      event.preventDefault();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        this.undo();
        return;
      }
      if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        this.redo();
        return;
      }
      if (key === 'f') {
        event.preventDefault();
        this.openFindPopup();
        return;
      }
    }

    if (event.key === 'Tab') {
      // Inside a table Tab walks the cells, the way every spreadsheet-shaped editor
      // behaves; elsewhere it changes the indent of the current block.
      if (this.moveToAdjacentTableCell(event.shiftKey)) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      if (event.shiftKey) {
        this.outdent();
      } else {
        this.indent();
      }
      return;
    }

    if (event.key === 'Enter') {
      // Inside a code block Enter ALWAYS inserts a new line in the same block: blank
      // lines are ordinary code, so they must not break out of it. The way out is
      // Ctrl/Cmd+Enter, or the paragraphs before and after the block.
      const workingRange = this.resolveWorkingRange();
      const codeBlock = workingRange ? this.findClosestPre(workingRange.startContainer) : null;
      if (workingRange && codeBlock) {
        event.preventDefault();
        const code = this.resolveCodeContentElement(codeBlock);

        if (event.ctrlKey || event.metaKey) {
          this.exitCodeBlock(codeBlock);
          return;
        }

        const text = String(code.textContent ?? '');
        const start = this.codeTextOffset(
          code,
          workingRange.startContainer,
          workingRange.startOffset,
        );
        const end = this.codeTextOffset(code, workingRange.endContainer, workingRange.endOffset);

        // Perrasome visa teksta, o ne iterpiame mazga: taip <code> lieka su vienu
        // tekstiniu mazgu ir zymeklio pozicija isliks tiksli sekanciam Enter.
        this.runWithRange(() => {
          code.textContent = `${text.slice(0, start)}\n${text.slice(end)}`;
          return this.codeCaretRange(code, start + 1);
        });
        return;
      }
      // Enter at the end of an empty task item leaves the list instead of adding one
      // more empty checkbox, which is what every task list does.
      if (this.exitEmptyTaskItem()) {
        event.preventDefault();
        return;
      }
      this.align = 'left';
    }
  }

  private resolveCodeContentElement(pre: HTMLElement): HTMLElement {
    return (pre.querySelector('code') as HTMLElement | null) ?? pre;
  }

  /** Zymeklio pozicija kodo bloko tekste (simboliais nuo pradzios). */
  private codeTextOffset(code: HTMLElement, container: Node, offset: number): number {
    const probe = document.createRange();
    probe.selectNodeContents(code);
    try {
      probe.setEnd(container, offset);
    } catch {
      return String(code.textContent ?? '').length;
    }
    return probe.toString().length;
  }

  private codeCaretRange(code: HTMLElement, offset: number): Range {
    const cursor = document.createRange();
    const textNode = code.firstChild;
    if (textNode instanceof Text) {
      cursor.setStart(textNode, Math.max(0, Math.min(offset, textNode.length)));
    } else {
      cursor.selectNodeContents(code);
    }
    cursor.collapse(true);
    return cursor;
  }

  /** Perkelia zymekli i pastraipa po kodo bloku. Paties kodo neliecia. */
  private exitCodeBlock(pre: HTMLElement): void {
    this.runWithRange(() => {
      const nextSibling = pre.nextElementSibling;
      const paragraph =
        nextSibling instanceof HTMLParagraphElement && !String(nextSibling.textContent ?? '').trim()
          ? nextSibling
          : this.createEmptyParagraph();
      if (paragraph !== nextSibling) {
        pre.insertAdjacentElement('afterend', paragraph);
      }

      const cursor = document.createRange();
      cursor.setStart(paragraph, 0);
      cursor.collapse(true);
      return cursor;
    });
  }

  private createEmptyParagraph(): HTMLParagraphElement {
    const paragraph = document.createElement('p');
    paragraph.setAttribute('dir', 'ltr');
    paragraph.appendChild(document.createElement('br'));
    return paragraph;
  }

  /**
   * Multi-line code is pasted as ONE <pre><code> block:
   * - when it was copied from an IDE or terminal (HTML flavor with a monospace font), or
   * - when the caret already sits in a code block, where it arrives as plain text.
   * Ordinary multi-line text that is not code is left to the browser default.
   */
  onEditorPaste(event: ClipboardEvent): void {
    if (this.readOnly()) {
      event.preventDefault();
      return;
    }

    const clipboard = event.clipboardData;
    const text = clipboard?.getData('text/plain') ?? '';
    if (!text) {
      return;
    }
    const normalizedText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    const workingRange = this.resolveWorkingRange();
    const targetPre = workingRange ? this.findClosestPre(workingRange.startContainer) : null;

    if (targetPre) {
      event.preventDefault();
      this.runWithRange((range) => {
        range.deleteContents();
        const textNode = document.createTextNode(normalizedText);
        range.insertNode(textNode);
        const cursor = document.createRange();
        cursor.setStartAfter(textNode);
        cursor.collapse(true);
        return cursor;
      });
      return;
    }

    const html = clipboard?.getData('text/html') ?? '';

    if (normalizedText.includes('\n')) {
      const monospaceSource =
        /font-family\s*:[^;"']*(mono|consolas|courier|menlo|cascadia|fira\s*code|jetbrains|source\s*code)/i.test(
          html,
        );
      if (monospaceSource) {
        event.preventDefault();
        this.runWithRange((range) => this.insertCodeBlockAtRange(range, normalizedText));
        return;
      }
    }

    // Rich markup goes through a scrub of its own before it ever reaches the live DOM,
    // so a table copied out of Word or Excel keeps its shape without dragging in
    // `mso-` styling, inline handlers or a stray <script>.
    if (html.trim()) {
      const fragment = this.buildPasteFragment(html);
      if (fragment && fragment.childNodes.length > 0) {
        event.preventDefault();
        this.runWithRange((range) => this.insertPasteFragment(range, fragment));
        return;
      }
    }
  }

  private buildPasteFragment(html: string): DocumentFragment | null {
    const parsed = new DOMParser().parseFromString(String(html ?? ''), 'text/html');
    const body = parsed.body;
    if (!body) {
      return null;
    }
    body
      .querySelectorAll(
        'script,style,link,meta,base,object,embed,form,input,select,textarea,button,noscript,svg,math,title',
      )
      .forEach((node) => node.remove());
    Array.from(body.querySelectorAll('*')).forEach((element) => {
      if (element.isConnected) {
        this.scrubPastedElement(element);
      }
    });
    Array.from(body.querySelectorAll('table')).forEach((table) => {
      if (table instanceof HTMLTableElement) {
        normalizeTableElement(table);
      }
    });

    const fragment = document.createDocumentFragment();
    while (body.firstChild) {
      fragment.appendChild(body.firstChild);
    }
    return fragment;
  }

  private scrubPastedElement(element: Element): void {
    const tagName = String(element.tagName ?? '')
      .trim()
      .toLowerCase();
    if (!tagName || !PASTE_ALLOWED_TAGS.has(tagName)) {
      this.unwrapElement(element);
      return;
    }

    Array.from(element.attributes).forEach((attribute) => {
      const name = String(attribute.name ?? '')
        .trim()
        .toLowerCase();
      if (name === 'colspan' || name === 'rowspan' || name === 'dir' || name === 'lang') {
        return;
      }
      if (name === 'alt' || name === 'width' || name === 'height') {
        return;
      }
      if (name === 'href' && tagName === 'a') {
        if (!/^(https?:|mailto:|tel:|#|\/)/i.test(attribute.value.trim())) {
          element.removeAttribute(attribute.name);
        }
        return;
      }
      if (name === 'src' && (tagName === 'img' || tagName === 'video')) {
        if (!/^(https?:|data:image\/)/i.test(attribute.value.trim())) {
          element.remove();
        }
        return;
      }
      if (name === 'class') {
        // Only the editor's own hooks survive; foreign class names carry no styles here.
        const kept = attribute.value
          .split(/\s+/)
          .filter((className) => className.startsWith('nvb-rt-'))
          .join(' ');
        if (kept) {
          element.setAttribute('class', kept);
        } else {
          element.removeAttribute('class');
        }
        return;
      }
      if (name === 'style') {
        const kept = this.scrubPastedStyle(attribute.value);
        if (kept) {
          element.setAttribute('style', kept);
        } else {
          element.removeAttribute('style');
        }
        return;
      }
      element.removeAttribute(attribute.name);
    });
  }

  private scrubPastedStyle(styleValue: string): string {
    return String(styleValue ?? '')
      .split(';')
      .map((declaration) => declaration.trim())
      .filter(Boolean)
      .map((declaration) => {
        const separator = declaration.indexOf(':');
        if (separator <= 0) {
          return null;
        }
        const property = declaration.slice(0, separator).trim().toLowerCase();
        const value = declaration.slice(separator + 1).trim();
        if (!PASTE_ALLOWED_STYLES.has(property) || !value) {
          return null;
        }
        if (/(expression|url\s*\(|javascript:|vbscript:)/i.test(value)) {
          return null;
        }
        return `${property}: ${value}`;
      })
      .filter((declaration): declaration is string => Boolean(declaration))
      .join('; ');
  }

  /**
   * Inline-only markup lands at the caret. Anything carrying blocks (a table, a list)
   * is dropped in after the current top-level node instead, because a table nested
   * inside the paragraph it was pasted into is not markup a browser can lay out.
   */
  private insertPasteFragment(range: Range, fragment: DocumentFragment): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }
    const nodes = Array.from(fragment.childNodes);
    const hasBlocks = nodes.some(
      (node) =>
        node instanceof HTMLElement &&
        (BLOCK_TAGS.has(node.tagName.toUpperCase()) ||
          ROOT_BLOCK_TAGS.has(node.tagName.toUpperCase())),
    );

    if (!hasBlocks) {
      const workingRange = range.cloneRange();
      workingRange.deleteContents();
      return this.insertNodeRange(workingRange, fragment);
    }

    const host = this.resolveRootLevelNode(range.startContainer);
    if (host) {
      let reference: ChildNode = host;
      nodes.forEach((node) => {
        reference.after(node);
        reference = node as ChildNode;
      });
      if (host instanceof HTMLParagraphElement && !String(host.textContent ?? '').trim()) {
        host.remove();
      }
    } else {
      nodes.forEach((node) => editor.appendChild(node));
    }

    const lastNode = nodes[nodes.length - 1];
    if (!lastNode) {
      return null;
    }
    const cursor = document.createRange();
    cursor.selectNodeContents(lastNode);
    cursor.collapse(false);
    return cursor;
  }

  private insertCodeBlockAtRange(range: Range, text: string): Range | null {
    range.deleteContents();

    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = text;
    pre.appendChild(code);

    const block = this.findClosestBlock(range.startContainer);
    if (block && block.tagName !== 'LI') {
      block.insertAdjacentElement('afterend', pre);
      if (!String(block.textContent ?? '').trim()) {
        block.remove();
      }
    } else {
      range.insertNode(pre);
    }

    const cursor = document.createRange();
    cursor.selectNodeContents(code);
    cursor.collapse(false);
    return cursor;
  }

  onHeadingChange(event: Event): void {
    if (this.readOnly()) {
      return;
    }
    const value = (event.target as HTMLSelectElement).value || 'P';
    this.heading = value;
    this.runWithRange((range) => this.applyHeadingToRange(range, value));
  }

  onFontChange(event: Event): void {
    if (this.readOnly()) {
      return;
    }
    const value = (event.target as HTMLSelectElement).value || DEFAULT_FONT;
    this.font = value;
    this.runWithRange((range) =>
      this.applyTextStyleToRange(range, 'font', this.resolveFontClass(value)),
    );
  }

  onSizeChange(event: Event): void {
    if (this.readOnly()) {
      return;
    }
    const value = (event.target as HTMLSelectElement).value || '3';
    this.size = value;
    this.runWithRange((range) =>
      this.applyTextStyleToRange(range, 'size', this.resolveSizeClass(value)),
    );
  }

  onLineHeightChange(event: Event): void {
    if (this.readOnly()) {
      return;
    }
    const value = (event.target as HTMLSelectElement).value || DEFAULT_LINE_HEIGHT_VALUE;
    this.setLineHeight(value);
  }

  setLineHeight(lineHeight: LineHeightOption, event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.lineHeight = lineHeight;
    this.runWithRange((range) => this.applyLineHeightToRange(range, lineHeight));
  }

  onTextColorChange(event: Event): void {
    if (this.readOnly()) {
      return;
    }
    const value = (event.target as HTMLInputElement).value || DEFAULT_TEXT_COLOR;
    this.textColor = value;
    this.runWithRange((range) =>
      this.applyTextStyleToRange(range, 'color', this.ensureColorClass(value)),
    );
  }

  toggleInline(command: InlineCommand, event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.runWithRange((range) => this.toggleInlineMark(range, MARK_TAG_MAP[command]));
  }

  toggleTag(tagName: 'mark' | 'code' | 'sub' | 'sup', event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    if (tagName === 'code') {
      this.runWithRange((range) => this.toggleCodeAtRange(range));
      return;
    }
    this.runWithRange((range) => this.toggleInlineMark(range, tagName));
  }

  setAlignment(command: AlignCommand, event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.align = command;
    this.runWithRange((range) => this.applyAlignmentToRange(range, command));
  }

  toggleBlockquote(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.runWithRange((range) => this.toggleBlockquoteAtRange(range));
  }

  insertHorizontalRule(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.runWithRange((range) => this.insertHorizontalRuleAtRange(range));
  }

  openImagePicker(event: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    this.prepareToolbarCommand(event);
    this.imageInputRef?.nativeElement.click();
  }

  onImageFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) {
      return;
    }

    const alt = String(this.mediaAlt ?? '').trim();
    const targetRange = this.resolveStoredLinkRange() ?? this.linkSelectionRange;
    this.closeMediaPopup();

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '').trim();
      if (!result) {
        return;
      }
      this.runWithRange((range) => this.insertImageAtRange(range, result, alt), targetRange);
      if (input) {
        input.value = '';
      }
    };
    reader.readAsDataURL(file);
  }

  setSelectedMediaAlignment(command: AlignCommand, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.selectedMediaNode) {
      return;
    }
    this.updateMediaAlignment(this.selectedMediaNode, command);
    this.syncSelectedMediaState();
    this.captureSelection();
    this.emitCurrentHtml();
  }

  onSelectedMediaSizeInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement | null)?.value ?? 35);
    this.updateSelectedMediaSize(value);
  }

  decreaseSelectedMediaSize(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.updateSelectedMediaSize(this.mediaSizePercent - 5);
  }

  increaseSelectedMediaSize(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.updateSelectedMediaSize(this.mediaSizePercent + 5);
  }

  startMediaResizeDrag(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.selectedMediaNode) {
      return;
    }
    this.isMediaResizeDragging = true;
    this.mediaResizeStartX = event.clientX;
    this.mediaResizeStartPercent = this.mediaSizePercent;
  }

  openLinkPopup(event: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    this.linkSelectionRange = this.resolveStoredLinkRange();
    const existingHref =
      this.findClosestAnchor(this.linkSelectionRange?.commonAncestorContainer ?? null)?.href || '';
    this.linkUrl = existingHref === 'https://' ? '' : existingHref;

    this.positionLinkPopup();
    this.showLinkPopup = true;

    queueMicrotask(() => {
      this.linkUrlInputRef?.nativeElement?.focus();
      this.linkUrlInputRef?.nativeElement?.select();
    });
  }

  private positionLinkPopup(): void {
    const rootEl = this.rootRef?.nativeElement;
    if (!rootEl) {
      this.linkPopupTop = 40;
      this.linkPopupLeft = 8;
      return;
    }
    const sel = window.getSelection();
    const selRange = sel?.rangeCount ? sel.getRangeAt(0) : null;
    if (!selRange) {
      this.linkPopupTop = 40;
      this.linkPopupLeft = 8;
      return;
    }
    const selRect = selRange.getBoundingClientRect();
    const rootRect = rootEl.getBoundingClientRect();
    this.linkPopupTop = Math.max(4, selRect.bottom - rootRect.top + 4);
    this.linkPopupLeft = Math.max(4, Math.min(selRect.left - rootRect.left, rootRect.width - 352));
  }

  private normalizeLinkUrl(rawUrl: string): string | null {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      return null;
    }
    return /^(https?:|mailto:|tel:)/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  }

  closeLinkPopup(event?: MouseEvent): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const markerRange = this.restoreLinkSelectionFromMarkers();
    if (markerRange) {
      this.savedRange = markerRange.cloneRange();
    }
    this.showLinkPopup = false;
    this.linkUrl = '';
    this.linkSelectionRange = null;
    this.focusEditor();
    this.restoreSelection();
  }

  applyLink(event: Event): void {
    if (this.readOnly()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const rawUrl = this.linkUrl.trim();
    if (!rawUrl) {
      this.closeLinkPopup();
      return;
    }

    const normalizedUrl = /^(https?:|mailto:|tel:)/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    this.showLinkPopup = false;
    this.linkUrl = '';
    this.linkSelectionRange = null;

    this.focusEditor(true);
    const cursorRange =
      this.insertLinkFromMarkers(normalizedUrl) ??
      (() => {
        const targetRange = this.resolveStoredLinkRange();
        if (!targetRange || !this.isRangeInsideEditor(targetRange)) {
          return null;
        }
        return this.insertLinkAtRange(targetRange, normalizedUrl);
      })();
    this.removeLinkSelectionMarkers();
    if (!cursorRange) {
      return;
    }
    this.enforceLtrContext();
    this.decorateLinks();

    this.savedRange = cursorRange.cloneRange();
    this.applySelectionRange(cursorRange);

    this.refreshToolbarState();
    this.emitCurrentHtml();
  }

  applyLinkFromKeyboard(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.applyLink(event);
  }

  onLinkUrlInput(event: Event): void {
    this.linkUrl = (event.target as HTMLInputElement).value;
  }

  unlinkSelection(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }

    const targetRange = this.resolveStoredLinkRange();
    if (!targetRange || !this.isRangeInsideEditor(targetRange)) {
      return;
    }

    const cursorRange = this.removeLinkFromRange(targetRange);
    this.enforceLtrContext();
    this.decorateLinks();
    if (cursorRange) {
      this.savedRange = cursorRange.cloneRange();
      this.applySelectionRange(cursorRange);
    }
    this.refreshToolbarState();
    this.emitCurrentHtml();
  }

  clearFormatting(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.runWithRange((range) => this.clearFormattingRange(range));
  }

  canUndo(): boolean {
    return this.historyIndex > 0 || this.historyTimer !== null;
  }

  canRedo(): boolean {
    return this.historyIndex >= 0 && this.historyIndex < this.historyStack.length - 1;
  }

  /**
   * Undo runs off a history of our own rather than `document.execCommand`: every
   * formatting command here rewrites the DOM from script, and the browser's native
   * undo stack never sees those edits.
   */
  undo(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      event.preventDefault();
      event.stopPropagation();
      this.captureSelectionFromWindow();
    }
    this.flushHistory();
    this.recordHistory();
    if (this.historyIndex <= 0) {
      return;
    }
    this.historyIndex -= 1;
    this.applyHistoryEntry(this.historyStack[this.historyIndex]);
  }

  redo(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      event.preventDefault();
      event.stopPropagation();
      this.captureSelectionFromWindow();
    }
    this.flushHistory();
    if (this.historyIndex < 0 || this.historyIndex >= this.historyStack.length - 1) {
      return;
    }
    this.historyIndex += 1;
    this.applyHistoryEntry(this.historyStack[this.historyIndex]);
  }

  insertOrderedList(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.toggleList('ol');
  }

  insertUnorderedList(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.toggleList('ul');
  }

  private runCommand(command: string): void {
    if (command === 'undo' || command === 'redo') {
      document.execCommand?.(command, false);
    }
  }

  prepareToolbarCommand(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.captureSelectionFromWindow();
    this.persistLinkSelectionMarkers();
  }

  private persistLinkSelectionMarkers(): void {
    this.removeLinkSelectionMarkers();
    if (!this.savedRange || !this.isRangeInsideEditor(this.savedRange)) {
      return;
    }

    const workingRange = this.savedRange.cloneRange();
    const endMarker = this.createLinkSelectionMarker('end');
    const startMarker = this.createLinkSelectionMarker('start');

    const endRange = workingRange.cloneRange();
    endRange.collapse(false);
    endRange.insertNode(endMarker);

    const startRange = workingRange.cloneRange();
    startRange.collapse(true);
    startRange.insertNode(startMarker);
  }

  private restoreLinkSelectionFromMarkers(): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }

    const startMarker = editor.querySelector<HTMLElement>(`[${this.linkMarkerAttribute}="start"]`);
    const endMarker = editor.querySelector<HTMLElement>(`[${this.linkMarkerAttribute}="end"]`);
    if (!startMarker && !endMarker) {
      return null;
    }

    const range = document.createRange();
    if (startMarker) {
      range.setStartAfter(startMarker);
    } else if (endMarker?.parentNode) {
      range.setStartBefore(endMarker);
    }

    if (endMarker) {
      range.setEndBefore(endMarker);
    } else {
      range.collapse(true);
    }

    this.removeLinkSelectionMarkers();
    return range;
  }

  private insertLinkFromMarkers(url: string): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }

    const startMarker = editor.querySelector<HTMLElement>(`[${this.linkMarkerAttribute}="start"]`);
    const endMarker = editor.querySelector<HTMLElement>(`[${this.linkMarkerAttribute}="end"]`);
    if (!startMarker && !endMarker) {
      return null;
    }

    const range = document.createRange();
    if (startMarker) {
      range.setStartAfter(startMarker);
    } else if (endMarker?.parentNode) {
      range.setStartBefore(endMarker);
    } else {
      return null;
    }

    if (endMarker) {
      range.setEndBefore(endMarker);
    } else {
      range.collapse(true);
    }

    if (!this.isRangeInsideEditor(range)) {
      return null;
    }

    return this.insertLinkAtRange(range, url);
  }

  private resolveStoredLinkRange(): Range | null {
    const markerRange = this.restoreLinkSelectionFromMarkers();
    if (markerRange && this.isRangeInsideEditor(markerRange)) {
      return markerRange;
    }
    if (this.linkSelectionRange && this.isRangeInsideEditor(this.linkSelectionRange)) {
      return this.linkSelectionRange.cloneRange();
    }
    if (this.savedRange && this.isRangeInsideEditor(this.savedRange)) {
      return this.savedRange.cloneRange();
    }
    const liveRange = this.getSelectionRangeForEditor();
    if (liveRange && this.isRangeInsideEditor(liveRange)) {
      return liveRange.cloneRange();
    }
    return null;
  }

  private getSelectionRangeForEditor(): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }

    const root = editor.getRootNode();
    if (root instanceof ShadowRoot) {
      const shadowSelection = this.getShadowRootSelection(root);
      if (shadowSelection?.rangeCount) {
        const shadowRange = shadowSelection.getRangeAt(0);
        if (this.isRangeInsideEditor(shadowRange)) {
          return shadowRange.cloneRange();
        }
      }

      const composedRange = this.getComposedSelectionRange(root);
      if (composedRange && this.isRangeInsideEditor(composedRange)) {
        return composedRange;
      }
    }

    const selection = window.getSelection();
    if (selection?.rangeCount) {
      const liveRange = selection.getRangeAt(0);
      if (this.isRangeInsideEditor(liveRange)) {
        return liveRange.cloneRange();
      }
    }

    return null;
  }

  private getShadowRootSelection(root: ShadowRoot): Selection | null {
    const shadowRootWithSelection = root as ShadowRoot & {
      getSelection?: () => Selection | null;
    };
    try {
      return shadowRootWithSelection.getSelection?.() ?? null;
    } catch {
      return null;
    }
  }

  private getComposedSelectionRange(root: ShadowRoot): Range | null {
    const selection = window.getSelection() as
      | (Selection & {
          getComposedRanges?: (
            options?: { shadowRoots?: ShadowRoot[] } | ShadowRoot,
          ) => StaticRange[];
        })
      | null;
    if (!selection || typeof selection.getComposedRanges !== 'function') {
      return null;
    }

    let composedRanges: StaticRange[] = [];
    try {
      composedRanges = selection.getComposedRanges({ shadowRoots: [root] });
    } catch {
      try {
        composedRanges = selection.getComposedRanges(root);
      } catch {
        composedRanges = [];
      }
    }

    const composedRange = composedRanges[0];
    if (!composedRange) {
      return null;
    }

    return this.createRangeFromAbstractRange(composedRange);
  }

  private createRangeFromAbstractRange(rangeLike: {
    startContainer: Node;
    startOffset: number;
    endContainer: Node;
    endOffset: number;
  }): Range | null {
    try {
      const range = document.createRange();
      range.setStart(rangeLike.startContainer, rangeLike.startOffset);
      range.setEnd(rangeLike.endContainer, rangeLike.endOffset);
      return range;
    } catch {
      return null;
    }
  }

  private getWritableSelection(): Selection | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }

    const root = editor.getRootNode();
    if (root instanceof ShadowRoot) {
      const shadowSelection = this.getShadowRootSelection(root);
      if (shadowSelection) {
        return shadowSelection;
      }
    }

    return window.getSelection();
  }

  private removeLinkSelectionMarkers(): void {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return;
    }
    editor
      .querySelectorAll<HTMLElement>(`[${this.linkMarkerAttribute}]`)
      .forEach((marker) => marker.remove());
  }

  private createLinkSelectionMarker(kind: 'start' | 'end'): HTMLSpanElement {
    const marker = document.createElement('span');
    marker.setAttribute(this.linkMarkerAttribute, kind);
    marker.setAttribute('aria-hidden', 'true');
    marker.setAttribute('contenteditable', 'false');
    marker.style.display = 'none';
    marker.textContent = '\u200b';
    return marker;
  }

  private captureSelectionFromWindow(): void {
    const range = this.getSelectionRangeForEditor();
    if (!range || !this.isRangeInsideEditor(range)) {
      return;
    }
    this.savedRange = range.cloneRange();
  }

  private syncIncomingCss(value: string | null | undefined): void {
    this.colorClassMap.clear();
    this.highlightClassMap.clear();
    const cssText = String(value ?? '');
    const ruleRegex = /\.([a-z0-9_-]+)\s*\{\s*(color|background-color)\s*:\s*([^;]+);?\s*\}/gi;
    let match: RegExpExecArray | null = ruleRegex.exec(cssText);
    while (match) {
      const className = String(match[1] ?? '').trim();
      const property = String(match[2] ?? '').trim().toLowerCase();
      const color = String(match[3] ?? '').trim();
      if (color && property === 'color' && className.startsWith(COLOR_CLASS_PREFIX)) {
        this.colorClassMap.set(className, color);
      }
      if (color && property === 'background-color' && className.startsWith(HIGHLIGHT_CLASS_PREFIX)) {
        this.highlightClassMap.set(className, color);
      }
      match = ruleRegex.exec(cssText);
    }
  }

  private emitCurrentHtmlCss(): void {
    const colorRules = Array.from(this.colorClassMap.entries()).map(
      ([className, color]) => `.${className} { color: ${color}; }`,
    );
    const highlightRules = Array.from(this.highlightClassMap.entries()).map(
      ([className, color]) => `.${className} { background-color: ${color}; }`,
    );
    this.htmlCssChange.emit([...colorRules, ...highlightRules].join('\n'));
  }

  private resolveWorkingRange(preferredRange?: Range | null): Range | null {
    if (preferredRange && this.isRangeInsideEditor(preferredRange)) {
      return preferredRange.cloneRange();
    }
    const markerRange = this.restoreLinkSelectionFromMarkers();
    if (markerRange && this.isRangeInsideEditor(markerRange)) {
      this.savedRange = markerRange.cloneRange();
      return markerRange;
    }
    if (this.savedRange && this.isRangeInsideEditor(this.savedRange)) {
      return this.savedRange.cloneRange();
    }
    const liveRange = this.getSelectionRangeForEditor();
    if (!liveRange) {
      return null;
    }
    if (!this.isRangeInsideEditor(liveRange)) {
      return null;
    }
    return liveRange.cloneRange();
  }

  private runWithRange(
    mutator: (range: Range) => Range | null | void,
    preferredRange?: Range | null,
  ): void {
    if (this.readOnly()) {
      return;
    }

    this.flushHistory();
    this.normalizeEditorRootBlocks();
    // An untouched editor has no selection of its own, so a command fired straight
    // after loading (inserting an image into empty content, say) used to do nothing.
    const workingRange = this.resolveWorkingRange(preferredRange) ?? this.ensureEditableRange();
    if (!workingRange) {
      return;
    }

    const resultRange = mutator(workingRange.cloneRange());
    this.enforceLtrContext();

    const finalRange =
      (resultRange && this.isRangeInsideEditor(resultRange) ? resultRange : null) ??
      this.resolveWorkingRange();

    if (finalRange && this.isRangeInsideEditor(finalRange)) {
      this.savedRange = finalRange.cloneRange();
      // The editor keeps focus after a toolbar command, so typing carries straight on
      // from the caret. It also stops the round trip through the host from resetting
      // the content underneath the caret, which `syncIncomingHtml` only skips while the
      // editor holds focus.
      this.focusEditor(true);
      this.applySelectionRange(finalRange);
    }

    this.refreshToolbarState();
    this.syncActiveTableState();
    this.updateCounts();
    this.emitCurrentHtml();
    this.emitCurrentHtmlCss();
    this.recordHistory();
  }

  private resolveFontClass(value: string): string {
    return FONT_CLASS_MAP[value] ?? DEFAULT_FONT_CLASS;
  }

  private resolveSizeClass(value: string): string {
    return SIZE_CLASS_MAP[value] ?? DEFAULT_SIZE_CLASS;
  }

  private resolveLineHeightClass(value: string): string {
    return LINE_HEIGHT_CLASS_MAP[value] ?? LINE_HEIGHT_CLASS_MAP[DEFAULT_LINE_HEIGHT_VALUE];
  }

  private ensureColorClass(color: string): string {
    const normalizedColor = String(color ?? '')
      .trim()
      .toLowerCase();
    if (!normalizedColor) {
      return `${COLOR_CLASS_PREFIX}default`;
    }
    const slug = normalizedColor.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '');
    const className = `${COLOR_CLASS_PREFIX}${slug || 'value'}`;
    this.colorClassMap.set(className, normalizedColor);
    return className;
  }

  /**
   * What the code button does:
   * - caret or selection already in a <pre> block -> unwraps it back into paragraphs;
   * - selection spanning several blocks, or a block with <br> lines -> ONE <pre><code>;
   * - otherwise -> the ordinary inline <code> toggle.
   */
  private toggleCodeAtRange(range: Range): Range | null {
    const existingPre =
      this.findClosestPre(range.startContainer) ?? this.findClosestPre(range.endContainer);
    if (existingPre) {
      return this.unwrapCodeBlock(existingPre);
    }

    const blocks = this.collectBlocksInRange(range).filter(
      (block) => !(block instanceof HTMLPreElement),
    );

    if (blocks.length > 1 || (blocks.length === 1 && this.rangeSpansMultipleLines(range))) {
      return this.wrapBlocksAsCodeBlock(blocks);
    }

    return this.toggleInlineMark(range, 'code');
  }

  /**
   * Whether the selection covers more than one line. This reads the selected content
   * itself (<br>, blocks, real newlines) rather than counting blocks, because otherwise
   * multi-line code inside one block would become a separate inline <code> per line.
   */
  private rangeSpansMultipleLines(range: Range): boolean {
    if (range.collapsed) {
      return false;
    }
    const fragment = range.cloneContents();
    if (fragment.querySelector('br')) {
      return true;
    }
    if (String(fragment.textContent ?? '').includes('\n')) {
      return true;
    }
    return Array.from(fragment.children).some(
      (child) => child instanceof HTMLElement && this.isTopLevelBlock(child),
    );
  }

  private wrapBlocksAsCodeBlock(blocks: HTMLElement[]): Range | null {
    if (blocks.length === 0) {
      return null;
    }

    const lines: string[] = [];
    blocks.forEach((block) => lines.push(...this.blockTextLines(block)));

    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = lines.join('\n');
    pre.appendChild(code);

    // When the first block is an <li>, the <pre> goes before the whole list, not inside it
    const firstBlock = blocks[0];
    const anchor =
      firstBlock.tagName === 'LI' ? (firstBlock.closest('ul,ol') ?? firstBlock) : firstBlock;
    anchor.parentNode?.insertBefore(pre, anchor);

    const emptiedLists = new Set<HTMLElement>();
    blocks.forEach((block) => {
      const parent = block.parentElement;
      block.remove();
      if (
        parent &&
        (parent.tagName === 'UL' || parent.tagName === 'OL') &&
        parent.childElementCount === 0
      ) {
        emptiedLists.add(parent);
      }
    });
    emptiedLists.forEach((list) => list.remove());

    const cursor = document.createRange();
    cursor.selectNodeContents(code);
    cursor.collapse(false);
    return cursor;
  }

  private unwrapCodeBlock(pre: HTMLElement): Range | null {
    const lines = String(pre.textContent ?? '').split('\n');
    let firstParagraph: HTMLElement | null = null;
    let lastParagraph: HTMLElement | null = null;

    lines.forEach((line) => {
      const paragraph = document.createElement('p');
      if (line) {
        paragraph.textContent = line;
      } else {
        paragraph.appendChild(document.createElement('br'));
      }
      pre.parentNode?.insertBefore(paragraph, pre);
      firstParagraph = firstParagraph ?? paragraph;
      lastParagraph = paragraph;
    });
    pre.remove();

    if (!firstParagraph || !lastParagraph) {
      return null;
    }
    return this.createSelectionRange(firstParagraph, lastParagraph);
  }

  /** Bloko tekstas eilutemis  <br> laikomas eilutes pabaiga. */
  private blockTextLines(block: HTMLElement): string[] {
    const lines: string[] = [];
    let current = '';
    const walk = (node: Node): void => {
      if (node instanceof HTMLBRElement) {
        lines.push(current);
        current = '';
        return;
      }
      if (node instanceof Text) {
        current += node.textContent ?? '';
        return;
      }
      node.childNodes.forEach(walk);
    };
    block.childNodes.forEach(walk);
    lines.push(current);
    return lines;
  }

  private findClosestPre(node: Node | null): HTMLElement | null {
    const editor = this.editableRef?.nativeElement;
    let current: Node | null = node;
    while (current && current !== editor) {
      if (current instanceof HTMLElement && current.tagName === 'PRE') {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  private toggleInlineMark(range: Range, tagName: RichTextMarkTag): Range | null {
    if (range.collapsed) {
      return this.removeInlineMarkAtCaret(range, tagName) ?? range;
    }

    if (this.isRangeFullyMarked(range, tagName)) {
      const command = this.getNativeInlineCommand(tagName);
      if (command) {
        const nativeRange = this.executeNativeCommandOnRange(command, range);
        if (nativeRange) {
          return nativeRange;
        }
      }
      const fragment = range.extractContents();
      this.unwrapMatchingElementsInNode(fragment, (element) =>
        this.matchesMarkTag(element, tagName),
      );
      return this.insertNodeRange(range, fragment);
    }

    const fragment = range.extractContents();
    const prepared = this.wrapFragmentWithInlineFormatter(fragment, () =>
      document.createElement(tagName),
    );
    return this.insertNodeRange(range, prepared);
  }

  private applyTextStyleToRange(
    range: Range,
    kind: RichTextStyleKind,
    className: string | null,
  ): Range | null {
    if (range.collapsed) {
      if (!className) {
        return range;
      }
      // A dropdown sets a value, it never toggles one off - and it can fire twice for a
      // single pick, so choosing the same size again has to be a no-op rather than an
      // undo of the pick before it.
      const currentStyle = this.findClosestStyledSpan(range.startContainer, kind);
      if (currentStyle && this.isPendingStyleRun(currentStyle)) {
        this.replaceStyleClass(currentStyle, kind, className);
        return this.caretInsidePendingRun(currentStyle);
      }
      if (currentStyle?.classList.contains(className)) {
        return range;
      }
      return this.startStyledRunAtCaret(range, className);
    }

    const fragment = range.extractContents();
    const shouldStripOnly = Boolean(className && this.isRangeFullyStyled(range, kind, className));
    this.removeStyleKindFromNode(fragment, kind);
    const prepared =
      className && !shouldStripOnly
        ? this.wrapFragmentWithInlineFormatter(fragment, () => {
            const span = document.createElement('span');
            span.classList.add(className!);
            return span;
          })
        : fragment;
    return this.insertNodeRange(range, prepared);
  }

  /**
   * Picking a size, font or colour with nothing selected has to style whatever gets
   * typed next. An empty span holding a zero-width space gives the caret somewhere to
   * sit that already carries the class; both the space and the span disappear from the
   * saved markup if nothing is typed into them.
   */
  private startStyledRunAtCaret(range: Range, className: string): Range | null {
    const span = document.createElement('span');
    span.classList.add(className);
    const anchor = document.createTextNode('\u200b');
    span.appendChild(anchor);

    const workingRange = range.cloneRange();
    workingRange.insertNode(span);

    const cursor = document.createRange();
    cursor.setStart(anchor, anchor.length);
    cursor.collapse(true);
    return cursor;
  }

  /** An empty run put there by a previous pick, still waiting for something typed. */
  private isPendingStyleRun(span: HTMLElement): boolean {
    return !String(span.textContent ?? '').replace(/\u200b/g, '');
  }

  private replaceStyleClass(
    span: HTMLElement,
    kind: RichTextStyleKind,
    className: string,
  ): void {
    const prefixes = this.getStylePrefixes(kind);
    Array.from(span.classList)
      .filter((entry) => prefixes.some((prefix) => entry.startsWith(prefix)))
      .forEach((entry) => span.classList.remove(entry));
    span.classList.add(className);
  }

  private caretInsidePendingRun(span: HTMLElement): Range {
    const cursor = document.createRange();
    const anchor = span.firstChild;
    if (anchor instanceof Text) {
      cursor.setStart(anchor, anchor.length);
    } else {
      cursor.selectNodeContents(span);
    }
    cursor.collapse(true);
    return cursor;
  }

  private clearFormattingRange(range: Range): Range | null {
    if (range.collapsed) {
      return range;
    }

    const nativeRange = this.executeNativeCommandOnRange('removeFormat', range);
    if (nativeRange) {
      return nativeRange;
    }

    const fragment = range.extractContents();
    this.unwrapMatchingElementsInNode(fragment, (element) => {
      const tagName = element.tagName.toUpperCase();
      if (tagName === 'A') {
        return false;
      }
      if (tagName === 'STRONG' || tagName === 'B' || tagName === 'EM' || tagName === 'I') {
        return true;
      }
      if (tagName === 'U' || tagName === 'S' || tagName === 'STRIKE') {
        return true;
      }
      if (tagName === 'MARK' || tagName === 'CODE' || tagName === 'SUB' || tagName === 'SUP') {
        return true;
      }
      if (tagName === 'SPAN') {
        return Array.from(element.classList).some(
          (className) =>
            className.startsWith(FONT_CLASS_PREFIX) ||
            className.startsWith(SIZE_CLASS_PREFIX) ||
            className.startsWith(COLOR_CLASS_PREFIX) ||
            className.startsWith(HIGHLIGHT_CLASS_PREFIX),
        );
      }
      return false;
    });
    return this.insertNodeRange(range, fragment);
  }

  private applyHeadingToRange(range: Range, tagName: string): Range | null {
    const startBlock = this.findClosestBlock(range.startContainer);
    const endBlock = this.findClosestBlock(range.endContainer);
    if (startBlock && endBlock && startBlock === endBlock && !range.collapsed) {
      return this.replaceSelectionWithinSingleBlock(startBlock, range, tagName.toLowerCase());
    }

    const blocks = this.collectBlocksInRange(range);
    if (blocks.length === 0) {
      return range;
    }

    const firstBlock = this.replaceBlockTag(blocks[0], tagName.toLowerCase());
    let lastBlock = firstBlock;
    blocks.slice(1).forEach((block) => {
      lastBlock = this.replaceBlockTag(block, tagName.toLowerCase());
    });
    return this.createSelectionRange(firstBlock, lastBlock);
  }

  private applyAlignmentToRange(range: Range, align: AlignCommand): Range | null {
    const blocks = this.collectBlocksInRange(range);
    if (blocks.length === 0) {
      return range;
    }

    blocks.forEach((block) => {
      Array.from(block.classList)
        .filter((className) => className.startsWith(ALIGN_CLASS_PREFIX))
        .forEach((className) => block.classList.remove(className));
      if (align !== 'left') {
        block.classList.add(ALIGN_CLASS_MAP[align]);
      }
    });

    return range.cloneRange();
  }

  private applyLineHeightToRange(range: Range, lineHeight: LineHeightOption): Range | null {
    const blocks = this.collectBlocksInRange(range);
    if (blocks.length === 0) {
      return range;
    }

    const className = this.resolveLineHeightClass(lineHeight);
    blocks.forEach((block) => {
      Array.from(block.classList)
        .filter((entry) => entry.startsWith(LINE_HEIGHT_CLASS_PREFIX))
        .forEach((entry) => block.classList.remove(entry));
      block.classList.add(className);
    });

    return range.cloneRange();
  }

  private toggleBlockquoteAtRange(range: Range): Range | null {
    const blocks = this.collectBlocksInRange(range);
    if (blocks.length === 0) {
      return range;
    }

    const allQuoted = blocks.every((block) => block.tagName.toUpperCase() === 'BLOCKQUOTE');
    const replacementTag = allQuoted ? 'p' : 'blockquote';
    const firstBlock = this.replaceBlockTag(blocks[0], replacementTag);
    let lastBlock = firstBlock;
    blocks.slice(1).forEach((block) => {
      lastBlock = this.replaceBlockTag(block, replacementTag);
    });

    return this.createSelectionRange(firstBlock, lastBlock);
  }

  private insertHorizontalRuleAtRange(range: Range): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return range;
    }

    const currentBlock = this.findClosestBlock(range.startContainer);
    const hr = document.createElement('hr');
    const paragraph = document.createElement('p');
    paragraph.setAttribute('dir', 'ltr');
    paragraph.appendChild(document.createElement('br'));

    if (currentBlock?.parentNode) {
      currentBlock.insertAdjacentElement('afterend', hr);
      hr.insertAdjacentElement('afterend', paragraph);
    } else {
      editor.appendChild(hr);
      editor.appendChild(paragraph);
    }

    const cursorRange = document.createRange();
    cursorRange.selectNodeContents(paragraph);
    cursorRange.collapse(true);
    return cursorRange;
  }

  private toggleListAtRange(range: Range, type: 'ol' | 'ul'): Range | null {
    const blocks = this.collectBlocksInRange(range);
    if (blocks.length === 0) {
      return range;
    }

    const parentList = blocks[0].parentElement;
    const allSameList =
      parentList instanceof HTMLOListElement || parentList instanceof HTMLUListElement
        ? blocks.every((block) => block.parentElement === parentList && block.tagName === 'LI')
        : false;

    if (allSameList && parentList.tagName.toLowerCase() === type) {
      const listItems = blocks.filter(
        (block): block is HTMLLIElement => block instanceof HTMLLIElement,
      );
      const replacementBlocks = listItems.map((item) => this.replaceListItemWithParagraph(item));
      if (parentList.childElementCount === 0) {
        parentList.remove();
      }
      return this.createSelectionRange(
        replacementBlocks[0],
        replacementBlocks[replacementBlocks.length - 1],
      );
    }

    const list = document.createElement(type);
    const firstBlock = blocks[0];
    firstBlock.parentNode?.insertBefore(list, firstBlock);

    blocks.forEach((block) => {
      if (block instanceof HTMLLIElement) {
        list.appendChild(block);
        return;
      }

      const item = document.createElement('li');
      while (block.firstChild) {
        item.appendChild(block.firstChild);
      }
      block.remove();
      list.appendChild(item);
    });

    return this.createSelectionRange(list.firstChild ?? list, list.lastChild ?? list);
  }

  private selectionInsideSingleTag(range: Range, tagName: string): boolean {
    const startMatch = this.findClosestMarkTag(range.startContainer, tagName);
    const endMatch = this.findClosestMarkTag(range.endContainer, tagName);
    return Boolean(startMatch && startMatch === endMatch);
  }

  private isFragmentFullyMarked(fragment: DocumentFragment, tagName: RichTextMarkTag): boolean {
    const textNodes = this.collectTextNodes(fragment);
    if (textNodes.length === 0) {
      return false;
    }
    return textNodes.every((node) =>
      Boolean(this.findClosestMarkTagWithin(node, tagName, fragment)),
    );
  }

  private isRangeFullyMarked(range: Range, tagName: RichTextMarkTag): boolean {
    const textNodes = this.collectLiveTextNodesInRange(range);
    if (textNodes.length === 0) {
      return false;
    }
    return textNodes.every((node) => Boolean(this.findClosestMarkTag(node, tagName)));
  }

  private findClosestMarkTagWithin(
    node: Node | null,
    tagName: RichTextMarkTag,
    boundary: Node,
  ): HTMLElement | null {
    let current: Node | null = node;
    while (current && current !== boundary) {
      if (current instanceof HTMLElement && this.matchesMarkTag(current, tagName)) {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  private isFragmentFullyStyled(
    fragment: DocumentFragment,
    kind: RichTextStyleKind,
    className: string,
  ): boolean {
    const textNodes = this.collectTextNodes(fragment);
    if (textNodes.length === 0) {
      return false;
    }
    return textNodes.every((node) =>
      this.findClosestStyledSpanWithin(node, kind, fragment)?.classList.contains(className),
    );
  }

  private isRangeFullyStyled(range: Range, kind: RichTextStyleKind, className: string): boolean {
    const textNodes = this.collectLiveTextNodesInRange(range);
    if (textNodes.length === 0) {
      return false;
    }
    return textNodes.every((node) =>
      this.findClosestStyledSpan(node, kind)?.classList.contains(className),
    );
  }

  private findClosestStyledSpanWithin(
    node: Node | null,
    kind: RichTextStyleKind,
    boundary: Node,
  ): HTMLSpanElement | null {
    const prefixes = this.getStylePrefixes(kind);
    let current: Node | null = node;
    while (current && current !== boundary) {
      if (
        current instanceof HTMLSpanElement &&
        Array.from(current.classList).some((className) =>
          prefixes.some((prefix) => className.startsWith(prefix)),
        )
      ) {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  private findClosestMarkTag(node: Node | null, tagName: string): HTMLElement | null {
    const editor = this.editableRef?.nativeElement;
    const acceptedTags =
      tagName === 'strong'
        ? ['STRONG', 'B']
        : tagName === 'em'
          ? ['EM', 'I']
          : tagName === 's'
            ? ['S', 'STRIKE']
            : [tagName.toUpperCase()];

    let current: Node | null = node;
    while (current && current !== editor) {
      if (current instanceof HTMLElement && acceptedTags.includes(current.tagName.toUpperCase())) {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  private matchesMarkTag(element: Element, tagName: string): boolean {
    const normalizedTag = tagName.toUpperCase();
    if (normalizedTag === 'STRONG') {
      return element.tagName === 'STRONG' || element.tagName === 'B';
    }
    if (normalizedTag === 'EM') {
      return element.tagName === 'EM' || element.tagName === 'I';
    }
    if (normalizedTag === 'S') {
      return element.tagName === 'S' || element.tagName === 'STRIKE';
    }
    return element.tagName === normalizedTag;
  }

  private wrapFragmentWithInlineFormatter(
    fragment: DocumentFragment,
    createWrapper: () => HTMLElement,
  ): Node {
    if (!this.fragmentContainsBlockNodes(fragment)) {
      const wrapper = createWrapper();
      wrapper.appendChild(fragment);
      return wrapper;
    }

    const textNodes = this.collectTextNodes(fragment);
    textNodes.forEach((textNode) => {
      const wrapper = createWrapper();
      textNode.parentNode?.insertBefore(wrapper, textNode);
      wrapper.appendChild(textNode);
    });

    return fragment;
  }

  private fragmentContainsBlockNodes(root: Node): boolean {
    return this.collectElements(root).some((element) =>
      BLOCK_TAGS.has(element.tagName.toUpperCase()),
    );
  }

  private collectTextNodes(root: Node): Text[] {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        String(node.textContent ?? '')
          .replace(/\u200b/g, '')
          .trim()
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT,
    });

    const nodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      if (current instanceof Text) {
        nodes.push(current);
      }
      current = walker.nextNode();
    }
    return nodes;
  }

  private collectLiveTextNodesInRange(range: Range): Text[] {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return [];
    }

    const traversalRoot =
      range.commonAncestorContainer instanceof Text
        ? range.commonAncestorContainer.parentNode
        : range.commonAncestorContainer;
    if (!traversalRoot) {
      return [];
    }

    const walker = document.createTreeWalker(traversalRoot, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        if (!(node instanceof Text)) {
          return NodeFilter.FILTER_REJECT;
        }
        const normalized = String(node.textContent ?? '')
          .replace(/\u200b/g, '')
          .trim();
        if (!normalized) {
          return NodeFilter.FILTER_REJECT;
        }
        if (!editor.contains(node)) {
          return NodeFilter.FILTER_REJECT;
        }
        try {
          return range.intersectsNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        } catch {
          return NodeFilter.FILTER_REJECT;
        }
      },
    });

    const nodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      if (current instanceof Text) {
        nodes.push(current);
      }
      current = walker.nextNode();
    }
    return nodes;
  }

  private unwrapMatchingElementsInNode(root: Node, predicate: (element: Element) => boolean): void {
    const matches = this.collectElements(root).filter(predicate);
    matches.forEach((element) => this.unwrapElement(element));
  }

  private removeStyleKindFromNode(root: Node, kind: RichTextStyleKind): void {
    const prefixes = this.getStylePrefixes(kind);

    this.collectElements(root)
      .filter((element) => element instanceof HTMLSpanElement)
      .forEach((element) => {
        prefixes.forEach((prefix) => {
          Array.from(element.classList)
            .filter((className) => className.startsWith(prefix))
            .forEach((className) => element.classList.remove(className));
        });

        if (
          element instanceof HTMLSpanElement &&
          element.classList.length === 0 &&
          !element.getAttribute('style')
        ) {
          this.unwrapElement(element);
        }
      });
  }

  private collectBlocksInRange(range: Range): HTMLElement[] {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return [];
    }

    const blockSet = new Set<HTMLElement>();
    const startBlock = this.findClosestBlock(range.startContainer);
    const endBlock = this.findClosestBlock(range.endContainer);
    if (startBlock) {
      blockSet.add(startBlock);
    }
    if (endBlock) {
      blockSet.add(endBlock);
    }

    this.collectElements(editor).forEach((element) => {
      if (!(element instanceof HTMLElement) || !BLOCK_TAGS.has(element.tagName.toUpperCase())) {
        return;
      }
      try {
        if (range.intersectsNode(element)) {
          blockSet.add(element);
        }
      } catch {
        // ignore intersects errors
      }
    });

    const blocks = Array.from(blockSet).filter((block) => block !== editor);
    if (blocks.length > 0) {
      // The set is seeded with the start/end blocks, so insertion order puts the last
      // selected block second. Every caller rebuilds content from this list, so it has
      // to come back in document order or the blocks come out shuffled.
      return blocks.sort((left, right) =>
        left === right ||
        left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
      );
    }

    const firstChildBlock = Array.from(editor.children).find(
      (child): child is HTMLElement =>
        child instanceof HTMLElement && BLOCK_TAGS.has(child.tagName.toUpperCase()),
    );
    return firstChildBlock ? [firstChildBlock] : [];
  }

  private findClosestBlock(node: Node | null): HTMLElement | null {
    const editor = this.editableRef?.nativeElement;
    let current: Node | null = node;
    while (current && current !== editor) {
      if (current instanceof HTMLElement && BLOCK_TAGS.has(current.tagName.toUpperCase())) {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  private replaceBlockTag(block: HTMLElement, tagName: string): HTMLElement {
    if (block.tagName.toLowerCase() === tagName.toLowerCase()) {
      return block;
    }

    const replacement = document.createElement(tagName);
    Array.from(block.attributes).forEach((attribute) => {
      replacement.setAttribute(attribute.name, attribute.value);
    });

    while (block.firstChild) {
      replacement.appendChild(block.firstChild);
    }

    block.replaceWith(replacement);
    return replacement;
  }

  private replaceListItemWithParagraph(item: HTMLLIElement): HTMLElement {
    const paragraph = document.createElement('p');
    while (item.firstChild) {
      paragraph.appendChild(item.firstChild);
    }
    const parentList = item.parentElement;
    if (parentList?.parentNode) {
      parentList.parentNode.insertBefore(paragraph, parentList);
    } else {
      item.replaceWith(paragraph);
    }
    item.remove();
    return paragraph;
  }

  private insertNodeRange(range: Range, node: Node): Range | null {
    const firstNode = node instanceof DocumentFragment ? node.firstChild : node;
    const lastNode = node instanceof DocumentFragment ? node.lastChild : node;
    if (!firstNode || !lastNode) {
      return null;
    }

    range.insertNode(node);
    return this.createSelectionRange(firstNode, lastNode);
  }

  private createSelectionRange(startNode: Node, endNode: Node): Range | null {
    if (!startNode.parentNode || !endNode.parentNode) {
      return null;
    }

    const range = document.createRange();
    try {
      if (
        startNode === endNode &&
        startNode instanceof HTMLElement &&
        INLINE_TAGS.has(startNode.tagName.toUpperCase())
      ) {
        range.selectNodeContents(startNode);
      } else {
        range.setStartBefore(startNode);
        range.setEndAfter(endNode);
      }
      return range;
    } catch {
      try {
        range.setStartAfter(endNode);
        range.collapse(true);
        return range;
      } catch {
        return null;
      }
    }
  }

  private collectElements(root: Node): Element[] {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    const elements: Element[] = [];
    let current = walker.nextNode();
    while (current) {
      if (current instanceof Element) {
        elements.push(current);
      }
      current = walker.nextNode();
    }
    return elements;
  }

  private unwrapElement(element: Element): Node | null {
    const parent = element.parentNode;
    if (!parent) {
      return null;
    }

    let lastMovedNode: Node | null = null;
    while (element.firstChild) {
      const child = element.firstChild;
      parent.insertBefore(child, element);
      lastMovedNode = child;
    }

    parent.removeChild(element);
    return lastMovedNode ?? parent;
  }

  private findClosestClass(node: Node | null, prefix: string): string | null {
    const editor = this.editableRef?.nativeElement;
    let current: Node | null = node;
    while (current && current !== editor) {
      if (current instanceof HTMLElement) {
        const match = Array.from(current.classList).find((className) =>
          className.startsWith(prefix),
        );
        if (match) {
          return match;
        }
      }
      current = current.parentNode;
    }
    return null;
  }

  private resolveAlignment(block: HTMLElement | null): AlignCommand {
    if (!block) {
      return 'left';
    }
    if (block.classList.contains(ALIGN_CLASS_MAP.justify)) {
      return 'justify';
    }
    if (block.classList.contains(ALIGN_CLASS_MAP.center)) {
      return 'center';
    }
    if (block.classList.contains(ALIGN_CLASS_MAP.right)) {
      return 'right';
    }
    return 'left';
  }

  private resolveLineHeight(block: HTMLElement | null): LineHeightOption {
    const className = this.findClosestClass(block, LINE_HEIGHT_CLASS_PREFIX);
    if (!className) {
      return DEFAULT_LINE_HEIGHT_VALUE;
    }
    return (
      Object.entries(LINE_HEIGHT_CLASS_MAP).find(
        ([, mappedClassName]) => mappedClassName === className,
      )?.[0] ??
      LEGACY_LINE_HEIGHT_CLASS_MAP[className] ??
      DEFAULT_LINE_HEIGHT_VALUE
    );
  }

  private resolveFontValue(className: string | null): string {
    if (!className) {
      return DEFAULT_FONT;
    }
    return (
      Object.entries(FONT_CLASS_MAP).find(
        ([, mappedClassName]) => mappedClassName === className,
      )?.[0] ?? DEFAULT_FONT
    );
  }

  private resolveSizeValue(className: string | null): string {
    if (!className) {
      return DEFAULT_SIZE_VALUE;
    }
    return (
      Object.entries(SIZE_CLASS_MAP).find(
        ([, mappedClassName]) => mappedClassName === className,
      )?.[0] ??
      LEGACY_SIZE_CLASS_MAP[className] ??
      DEFAULT_SIZE_VALUE
    );
  }

  private getStylePrefixes(kind: RichTextStyleKind): string[] {
    if (kind === 'font') {
      return [FONT_CLASS_PREFIX];
    }
    if (kind === 'size') {
      return [SIZE_CLASS_PREFIX];
    }
    if (kind === 'highlight') {
      return [HIGHLIGHT_CLASS_PREFIX];
    }
    return [COLOR_CLASS_PREFIX];
  }

  private removeInlineMarkAtCaret(range: Range, tagName: RichTextMarkTag): Range | null {
    const mark = this.findClosestMarkTag(range.startContainer, tagName);
    if (!mark) {
      return null;
    }
    return this.unwrapElementAtCaret(mark, range);
  }

  private removeStyleKindAtCaret(range: Range, kind: RichTextStyleKind): Range | null {
    const styleSpan = this.findClosestStyledSpan(range.startContainer, kind);
    if (!styleSpan) {
      return null;
    }
    return this.unwrapElementAtCaret(styleSpan, range);
  }

  private findClosestStyledSpan(
    node: Node | null,
    kind: RichTextStyleKind,
  ): HTMLSpanElement | null {
    const editor = this.editableRef?.nativeElement;
    const prefixes = this.getStylePrefixes(kind);
    let current: Node | null = node;
    while (current && current !== editor) {
      if (
        current instanceof HTMLSpanElement &&
        Array.from(current.classList).some((className) =>
          prefixes.some((prefix) => className.startsWith(prefix)),
        )
      ) {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  private getNativeInlineCommand(tagName: RichTextMarkTag): string | null {
    if (tagName === 'strong') {
      return 'bold';
    }
    if (tagName === 'em') {
      return 'italic';
    }
    if (tagName === 'u') {
      return 'underline';
    }
    if (tagName === 's') {
      return 'strikeThrough';
    }
    if (tagName === 'sub') {
      return 'subscript';
    }
    if (tagName === 'sup') {
      return 'superscript';
    }
    return null;
  }

  private executeNativeCommandOnRange(command: string, range: Range): Range | null {
    this.focusEditor(true);
    this.applySelectionRange(range.cloneRange());
    try {
      document.execCommand?.(command, false);
    } catch {
      return null;
    }

    const resultingRange = this.getSelectionRangeForEditor();
    return resultingRange && this.isRangeInsideEditor(resultingRange)
      ? resultingRange.cloneRange()
      : range.cloneRange();
  }

  private unwrapElementAtCaret(element: Element, range: Range): Range | null {
    const marker = document.createTextNode('\u200b');
    const workingRange = range.cloneRange();
    workingRange.insertNode(marker);
    this.unwrapElement(element);
    const cursorRange = document.createRange();
    cursorRange.setStartBefore(marker);
    cursorRange.collapse(true);
    marker.parentNode?.removeChild(marker);
    return cursorRange;
  }

  private replaceSelectionWithinSingleBlock(
    block: HTMLElement,
    range: Range,
    headingTagName: string,
  ): Range | null {
    if (!block.parentNode) {
      return null;
    }

    const beforeRange = document.createRange();
    beforeRange.selectNodeContents(block);
    beforeRange.setEnd(range.startContainer, range.startOffset);

    const selectedRange = range.cloneRange();

    const afterRange = document.createRange();
    afterRange.selectNodeContents(block);
    afterRange.setStart(range.endContainer, range.endOffset);

    const beforeFragment = beforeRange.cloneContents();
    const selectedFragment = selectedRange.cloneContents();
    const afterFragment = afterRange.cloneContents();

    const parent = block.parentNode;
    const beforeBlock = this.hasMeaningfulContent(beforeFragment)
      ? this.createBlockCloneWithContent(block, beforeFragment)
      : null;
    const headingBlock = this.createBlockElementWithContent(
      headingTagName,
      selectedFragment,
      block,
    );
    const afterBlock = this.hasMeaningfulContent(afterFragment)
      ? this.createBlockCloneWithContent(block, afterFragment)
      : null;

    if (beforeBlock) {
      parent.insertBefore(beforeBlock, block);
    }
    parent.insertBefore(headingBlock, block);
    if (afterBlock) {
      parent.insertBefore(afterBlock, block);
    }
    block.remove();

    return this.createSelectionRange(headingBlock, headingBlock);
  }

  private createBlockCloneWithContent(source: HTMLElement, content: DocumentFragment): HTMLElement {
    const clone = document.createElement(source.tagName.toLowerCase());
    Array.from(source.attributes).forEach((attribute) => {
      clone.setAttribute(attribute.name, attribute.value);
    });
    clone.appendChild(content);
    return clone;
  }

  private createBlockElementWithContent(
    tagName: string,
    content: DocumentFragment,
    sourceBlock?: HTMLElement,
  ): HTMLElement {
    const block = document.createElement(tagName);
    if (sourceBlock) {
      Array.from(sourceBlock.classList)
        .filter(
          (cls) => cls.startsWith(ALIGN_CLASS_PREFIX) || cls.startsWith(LINE_HEIGHT_CLASS_PREFIX),
        )
        .forEach((cls) => block.classList.add(cls));
    }
    block.appendChild(content);
    return block;
  }

  private hasMeaningfulContent(fragment: DocumentFragment): boolean {
    const text = String(fragment.textContent ?? '')
      .replace(/\u200b/g, '')
      .trim();
    if (text) {
      return true;
    }
    return Array.from(fragment.childNodes).some((node) => {
      if (node instanceof HTMLBRElement) {
        return false;
      }
      return node instanceof Element;
    });
  }

  private runWithSelection(action: () => void): void {
    if (this.readOnly()) {
      return;
    }
    this.flushHistory();
    this.focusEditor(true);
    this.restoreSelection();
    action();
    this.enforceLtrContext();
    this.captureSelection();
    this.refreshToolbarState();
    this.syncActiveTableState();
    this.updateCounts();
    this.emitCurrentHtml();
    this.recordHistory();
  }

  private focusEditor(preserveSelection = false): void {
    if (!this.editableRef?.nativeElement) {
      return;
    }
    if (preserveSelection) {
      this.skipFocusSelectionSync = true;
    }
    this.editableRef.nativeElement.focus();
    if (preserveSelection) {
      queueMicrotask(() => {
        this.skipFocusSelectionSync = false;
      });
    }
  }

  private captureSelection(): void {
    this.captureSelectionFromWindow();
  }

  private restoreSelection(): void {
    if (!this.savedRange || !this.isRangeInsideEditor(this.savedRange)) {
      return;
    }
    this.applySelectionRange(this.savedRange);
  }

  private applySelectionRange(range: Range): void {
    const selection = this.getWritableSelection();
    if (!selection) {
      return;
    }
    try {
      selection.removeAllRanges();
      selection.addRange(range);
    } catch {
      this.savedRange = null;
    }
  }

  private isRangeInsideEditor(range: Range): boolean {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return false;
    }
    return editor.contains(range.startContainer) && editor.contains(range.endContainer);
  }

  private findSelectableMediaNode(target: HTMLElement | null): HTMLElement | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor || !target) {
      return null;
    }

    const wrapper = target.closest('.nvb-rt-media-node');
    if (wrapper instanceof HTMLElement && editor.contains(wrapper)) {
      return wrapper;
    }

    if (this.isMediaContentElement(target) && editor.contains(target)) {
      return this.ensureMediaWrapped(target);
    }

    return null;
  }

  private ensureMediaWrapped(media: HTMLElement): HTMLElement {
    const existing = media.closest('.nvb-rt-media-node');
    if (existing instanceof HTMLElement) {
      return existing;
    }

    const wrapper = this.createMediaWrapper('center');
    media.replaceWith(wrapper);
    wrapper.appendChild(media);
    return wrapper;
  }

  private isMediaContentElement(
    node: HTMLElement | null,
  ): node is HTMLImageElement | HTMLVideoElement | HTMLIFrameElement {
    return Boolean(node && ['IMG', 'VIDEO', 'IFRAME'].includes(node.tagName.toUpperCase()));
  }

  private getMediaContentElement(wrapper: HTMLElement | null): HTMLElement | null {
    if (!wrapper) {
      return null;
    }
    if (this.isMediaContentElement(wrapper)) {
      return wrapper;
    }
    return wrapper.querySelector('img, video, iframe');
  }

  private selectMediaNode(wrapper: HTMLElement): void {
    if (this.readOnly() || this.minimalViewer()) {
      this.clearSelectedMedia();
      return;
    }
    this.selectedMediaNode?.classList.remove('nvb-rt-media-selected');
    this.selectedMediaNode = wrapper;
    this.selectedMediaNode.classList.add('nvb-rt-media-selected');
    this.mediaSizePercent = this.resolveMediaWidthPercent(wrapper);
    this.syncSelectedMediaState();
  }

  private clearSelectedMedia(): void {
    this.selectedMediaNode?.classList.remove('nvb-rt-media-selected');
    this.selectedMediaNode = null;
    this.mediaOverlayTop = 0;
    this.mediaOverlayLeft = 0;
    this.mediaOverlayWidth = 0;
    this.mediaOverlayBottom = 0;
    this.mediaResizeHandleLeft = 0;
    this.mediaResizeHandleTop = 0;
  }

  private updateMediaDropCaret(range: Range): void {
    const root = this.rootRef?.nativeElement;
    const editor = this.editableRef?.nativeElement;
    if (!root || !editor || !editor.contains(range.startContainer)) {
      this.clearMediaDropCaret();
      return;
    }

    const rect = this.resolveDropCaretRect(range);
    if (!rect) {
      this.clearMediaDropCaret();
      return;
    }

    const rootRect = root.getBoundingClientRect();
    this.mediaDropCaretLeft = rect.left - rootRect.left;
    this.mediaDropCaretTop = rect.top - rootRect.top;
    this.mediaDropCaretHeight = Math.max(rect.height, 18);
    this.showMediaDropCaret = true;
  }

  private clearMediaDropCaret(): void {
    this.showMediaDropCaret = false;
    this.mediaDropCaretLeft = 0;
    this.mediaDropCaretTop = 0;
    this.mediaDropCaretHeight = 0;
  }

  private resolveDropCaretRect(range: Range): { left: number; top: number; height: number } | null {
    const directRect = range.getBoundingClientRect();
    if (directRect.height > 0) {
      return {
        left: directRect.left,
        top: directRect.top,
        height: directRect.height,
      };
    }

    const startContainer = range.startContainer;
    const startOffset = range.startOffset;

    if (startContainer.nodeType === Node.TEXT_NODE) {
      const textNode = startContainer as Text;
      const length = textNode.data.length;
      if (length > 0) {
        const probe = textNode.ownerDocument.createRange();
        if (startOffset < length) {
          probe.setStart(textNode, startOffset);
          probe.setEnd(textNode, Math.min(startOffset + 1, length));
          const rect = probe.getBoundingClientRect();
          if (rect.height > 0) {
            return { left: rect.left, top: rect.top, height: rect.height };
          }
        }
        if (startOffset > 0) {
          probe.setStart(textNode, Math.max(0, startOffset - 1));
          probe.setEnd(textNode, startOffset);
          const rect = probe.getBoundingClientRect();
          if (rect.height > 0) {
            return { left: rect.right, top: rect.top, height: rect.height };
          }
        }
      }
    }

    if (startContainer instanceof Element) {
      const childAfter = startContainer.childNodes[startOffset] ?? null;
      const childBefore =
        startOffset > 0 ? (startContainer.childNodes[startOffset - 1] ?? null) : null;
      if (childAfter instanceof Element) {
        const rect = childAfter.getBoundingClientRect();
        if (rect.height > 0) {
          return { left: rect.left, top: rect.top, height: rect.height };
        }
      }
      if (childBefore instanceof Element) {
        const rect = childBefore.getBoundingClientRect();
        if (rect.height > 0) {
          return { left: rect.right, top: rect.top, height: rect.height };
        }
      }
      const rect = startContainer.getBoundingClientRect();
      if (rect.height > 0) {
        return { left: rect.left, top: rect.top, height: rect.height };
      }
    }

    return null;
  }

  private syncSelectedMediaState(): void {
    const root = this.rootRef?.nativeElement;
    const editor = this.editableRef?.nativeElement;
    const selected = this.selectedMediaNode;
    if (!root || !editor || !selected || !editor.contains(selected)) {
      this.clearSelectedMedia();
      return;
    }

    const media = this.getMediaContentElement(selected) ?? selected;
    const rootRect = root.getBoundingClientRect();
    const mediaRect = media.getBoundingClientRect();
    this.mediaOverlayLeft = mediaRect.left - rootRect.left;
    this.mediaOverlayTop = mediaRect.top - rootRect.top;
    this.mediaOverlayWidth = mediaRect.width;
    this.mediaOverlayBottom = rootRect.bottom - mediaRect.bottom;
    this.mediaResizeHandleLeft = mediaRect.right - rootRect.left - 10;
    this.mediaResizeHandleTop = mediaRect.bottom - rootRect.top - 10;
    this.mediaSizePercent = this.resolveMediaWidthPercent(selected);
  }

  private isSelectionInsideEditor(selection: Selection | null): boolean {
    if (!selection || selection.rangeCount === 0) {
      return false;
    }
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return false;
    }
    const range = selection.getRangeAt(0);
    return editor.contains(range.startContainer) && editor.contains(range.endContainer);
  }

  private applyTextAlignFallback(command: AlignCommand): void {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return;
    }
    const editor = this.editableRef.nativeElement;
    let node: Node | null = selection.anchorNode;
    while (node && node !== editor) {
      if (
        node instanceof HTMLElement &&
        /^(P|DIV|LI|H1|H2|H3|H4|BLOCKQUOTE)$/i.test(node.tagName)
      ) {
        node.style.textAlign = command;
        return;
      }
      node = node.parentNode;
    }
    editor.style.textAlign = command;
  }

  private insertLinkAtRange(range: Range, url: string): Range | null {
    const workingRange = range.cloneRange();
    const startAnchor = this.findClosestAnchor(workingRange.startContainer);
    const endAnchor = this.findClosestAnchor(workingRange.endContainer);

    if (startAnchor && startAnchor === endAnchor) {
      this.applyAnchorAttributes(startAnchor, url);
      return this.createCursorRangeAfter(startAnchor);
    }

    const link = document.createElement('a');
    this.applyAnchorAttributes(link, url);

    if (workingRange.collapsed) {
      link.textContent = url;
      workingRange.insertNode(link);
    } else {
      try {
        workingRange.surroundContents(link);
      } catch {
        const fragment = workingRange.extractContents();
        link.appendChild(fragment);
        workingRange.insertNode(link);
      }
    }

    return this.createCursorRangeAfter(link);
  }

  private insertImageAtRange(range: Range, src: string, alt = ''): Range | null {
    const image = document.createElement('img');
    image.src = src;
    image.alt = alt;
    image.loading = 'lazy';
    image.width = 240;
    image.classList.add('nvb-rt-image');
    const wrapper = this.createMediaWrapper('center');
    wrapper.appendChild(image);

    const workingRange = range.cloneRange();
    if (!workingRange.collapsed) {
      workingRange.deleteContents();
    }
    workingRange.insertNode(wrapper);
    this.selectMediaNode(wrapper);
    return this.createCursorRangeAfter(wrapper);
  }

  private createMediaWrapper(alignment: AlignCommand = 'center'): HTMLSpanElement {
    const wrapper = document.createElement('span');
    wrapper.classList.add('nvb-rt-media-node');
    wrapper.setAttribute('contenteditable', 'false');
    wrapper.draggable = true;
    this.updateMediaAlignment(wrapper, alignment);
    return wrapper;
  }

  private updateMediaAlignment(wrapper: HTMLElement, alignment: AlignCommand): void {
    wrapper.classList.remove(
      'nvb-rt-media-left',
      'nvb-rt-media-center',
      'nvb-rt-media-right',
      'nvb-rt-media-justify',
    );
    wrapper.classList.add(`nvb-rt-media-${alignment}`);
    if (alignment === 'justify') {
      this.setMediaWidth(wrapper, 100);
    }
  }

  private updateSelectedMediaSize(nextPercent: number): void {
    if (!this.selectedMediaNode) {
      return;
    }
    const clamped = Math.max(20, Math.min(100, Math.round(nextPercent / 5) * 5));
    this.mediaSizePercent = clamped;
    this.setMediaWidth(this.selectedMediaNode, clamped);
    this.syncSelectedMediaState();
    this.emitCurrentHtml();
  }

  private setMediaWidth(wrapper: HTMLElement, percent: number): void {
    const media = this.getMediaContentElement(wrapper);
    const editor = this.editableRef?.nativeElement;
    if (!media || !editor) {
      return;
    }
    const effectivePercent = Math.max(20, Math.min(100, percent));
    if (wrapper.classList.contains('nvb-rt-media-justify')) {
      media.setAttribute('width', String(editor.clientWidth || 640));
      return;
    }
    const targetWidth = Math.max(
      120,
      Math.round((editor.clientWidth || 640) * (effectivePercent / 100)),
    );
    media.setAttribute('width', String(targetWidth));
  }

  private resolveMediaWidthPercent(wrapper: HTMLElement): number {
    const media = this.getMediaContentElement(wrapper);
    const editor = this.editableRef?.nativeElement;
    if (!media || !editor) {
      return 35;
    }
    if (wrapper.classList.contains('nvb-rt-media-justify')) {
      return 100;
    }
    const width = Number(media.getAttribute('width') ?? 0) || media.clientWidth || 240;
    const editorWidth = editor.clientWidth || 640;
    return Math.max(20, Math.min(100, Math.round((width / editorWidth) * 100)));
  }

  private insertLink(url: string): void {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return;
    }

    const range = selection.getRangeAt(0);
    const startAnchor = this.findClosestAnchor(range.startContainer);
    const endAnchor = this.findClosestAnchor(range.endContainer);

    if (startAnchor && startAnchor === endAnchor) {
      this.applyAnchorAttributes(startAnchor, url);
      const cursorRange = document.createRange();
      cursorRange.setStartAfter(startAnchor);
      cursorRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(cursorRange);
      return;
    }

    const link = document.createElement('a');
    this.applyAnchorAttributes(link, url);

    if (range.collapsed) {
      link.textContent = url;
      range.deleteContents();
      range.insertNode(link);
    } else {
      try {
        range.surroundContents(link);
      } catch {
        const fragment = range.extractContents();
        link.appendChild(fragment);
        range.insertNode(link);
      }
    }

    const cursorRange = document.createRange();
    cursorRange.setStartAfter(link);
    cursorRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(cursorRange);
  }

  private captureSelectionAsCursorRange(): Range | null {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return null;
    }

    const range = selection.getRangeAt(0).cloneRange();
    if (!this.isRangeInsideEditor(range)) {
      return null;
    }

    range.collapse(false);
    return range;
  }

  private createCursorRangeAfter(node: Node): Range {
    const cursorRange = document.createRange();
    cursorRange.setStartAfter(node);
    cursorRange.collapse(true);
    return cursorRange;
  }

  private applyAnchorAttributes(anchor: HTMLAnchorElement, url: string): void {
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.classList.add('nvb-rt-link');
    anchor.style.removeProperty('color');
    anchor.style.removeProperty('text-decoration');
    anchor.style.removeProperty('cursor');
  }

  private findClosestAnchor(node: Node | null): HTMLAnchorElement | null {
    const editor = this.editableRef?.nativeElement;
    let current: Node | null = node;
    while (current && current !== editor) {
      if (current instanceof HTMLAnchorElement) {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  private removeLinkFromRange(range: Range): Range | null {
    const anchors = this.collectAnchorsInRange(range);
    if (anchors.length === 0) {
      const closestAnchor = this.findClosestAnchor(range.commonAncestorContainer);
      if (closestAnchor) {
        const preservedNode = this.unwrapAnchor(closestAnchor);
        if (preservedNode?.parentNode) {
          return this.createCursorRangeAfter(preservedNode);
        }
      }
      return null;
    }

    let lastPreservedNode: Node | null = null;
    anchors.forEach((anchor) => {
      const preservedNode = this.unwrapAnchor(anchor);
      if (preservedNode) {
        lastPreservedNode = preservedNode;
      }
    });

    if (lastPreservedNode?.parentNode) {
      return this.createCursorRangeAfter(lastPreservedNode);
    }

    return null;
  }

  private collectAnchorsInRange(range: Range): HTMLAnchorElement[] {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return [];
    }

    const anchors = new Set<HTMLAnchorElement>();
    const startAnchor = this.findClosestAnchor(range.startContainer);
    const endAnchor = this.findClosestAnchor(range.endContainer);
    if (startAnchor) {
      anchors.add(startAnchor);
    }
    if (endAnchor) {
      anchors.add(endAnchor);
    }

    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_ELEMENT, {
      acceptNode: (node) => {
        if (!(node instanceof HTMLAnchorElement)) {
          return NodeFilter.FILTER_SKIP;
        }
        try {
          return range.intersectsNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        } catch {
          return NodeFilter.FILTER_SKIP;
        }
      },
    });

    let current = walker.nextNode();
    while (current) {
      if (current instanceof HTMLAnchorElement) {
        anchors.add(current);
      }
      current = walker.nextNode();
    }

    return Array.from(anchors);
  }

  private unwrapAnchor(anchor: HTMLAnchorElement): Node | null {
    const parent = anchor.parentNode;
    if (!parent) {
      return null;
    }

    let lastMovedNode: Node | null = null;
    while (anchor.firstChild) {
      const child = anchor.firstChild;
      parent.insertBefore(child, anchor);
      lastMovedNode = child;
    }

    parent.removeChild(anchor);
    return lastMovedNode ?? parent;
  }

  private toggleList(type: 'ol' | 'ul'): void {
    this.runWithRange((range) => this.toggleListAtRange(range, type));
  }

  private applyListFallback(type: 'ol' | 'ul'): void {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return;
    }

    const range = selection.getRangeAt(0);
    const selectedText = String(range.toString() ?? '')
      .replace(/\u200b/g, '')
      .trim();
    if (!selectedText) {
      return;
    }

    const list = document.createElement(type);
    const lines = selectedText
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter(Boolean);

    (lines.length > 0 ? lines : [selectedText]).forEach((line) => {
      const item = document.createElement('li');
      item.textContent = line;
      list.appendChild(item);
    });

    range.deleteContents();
    range.insertNode(list);

    const cursorRange = document.createRange();
    cursorRange.selectNodeContents(list);
    cursorRange.collapse(false);
    selection.removeAllRanges();
    selection.addRange(cursorRange);
  }

  private isSelectionInsideTag(tagName: string): boolean {
    const selection = window.getSelection();
    if (!selection || !this.isSelectionInsideEditor(selection)) {
      return false;
    }

    let node: Node | null = selection.anchorNode;
    const editor = this.editableRef.nativeElement;
    while (node && node !== editor) {
      if (node instanceof HTMLElement && node.tagName.toLowerCase() === tagName.toLowerCase()) {
        return true;
      }
      node = node.parentNode;
    }
    return false;
  }

  private refreshToolbarState(): void {
    const contextRange = this.resolveWorkingRange();
    const contextNode = contextRange?.startContainer ?? this.editableRef?.nativeElement ?? null;

    this.isBold = Boolean(this.findClosestMarkTag(contextNode, 'strong'));
    this.isItalic = Boolean(this.findClosestMarkTag(contextNode, 'em'));
    this.isUnderline = Boolean(this.findClosestMarkTag(contextNode, 'u'));
    this.isStrike = Boolean(this.findClosestMarkTag(contextNode, 's'));
    this.isInlineCode =
      Boolean(this.findClosestMarkTag(contextNode, 'code')) ||
      Boolean(this.findClosestPre(contextNode));
    this.isSubscript = Boolean(this.findClosestMarkTag(contextNode, 'sub'));
    this.isSuperscript = Boolean(this.findClosestMarkTag(contextNode, 'sup'));

    const block = this.findClosestBlock(contextNode);
    this.isBlockquote = block?.tagName.toUpperCase() === 'BLOCKQUOTE';
    this.align = this.resolveAlignment(block);
    this.lineHeight = this.resolveLineHeight(block);

    const headingTag = String(block?.tagName ?? 'P').toUpperCase();
    this.heading = ['H1', 'H2', 'H3', 'H4'].includes(headingTag) ? headingTag : 'P';

    const fontClass = this.findClosestClass(contextNode, FONT_CLASS_PREFIX);
    this.font = this.resolveFontValue(fontClass);

    const sizeClass = this.findClosestClass(contextNode, SIZE_CLASS_PREFIX);
    this.size = this.resolveSizeValue(sizeClass);

    const colorClass = this.findClosestClass(contextNode, COLOR_CLASS_PREFIX);
    this.textColor = colorClass
      ? (this.colorClassMap.get(colorClass) ?? DEFAULT_TEXT_COLOR)
      : DEFAULT_TEXT_COLOR;

    const highlightClass = this.findClosestClass(contextNode, HIGHLIGHT_CLASS_PREFIX);
    this.isHighlighted = Boolean(highlightClass);
    if (highlightClass) {
      this.highlightColor = this.highlightClassMap.get(highlightClass) ?? this.highlightColor;
    }

    this.indentLevel = this.resolveIndentLevel(block);
    this.isTaskList = Boolean(
      block?.tagName.toUpperCase() === 'LI' && block.classList.contains(TASK_ITEM_CLASS),
    );
  }

  private enforceLtrContext(): void {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return;
    }

    this.normalizeEditorRootBlocks();
    editor.setAttribute('dir', 'ltr');
    editor
      .querySelectorAll<HTMLElement>('p, h1, h2, h3, h4, h5, h6, div, ul, ol, li, blockquote')
      .forEach((el) => {
        el.setAttribute('dir', 'ltr');
      });

    this.decorateLists();
    this.decorateLinks();
  }

  private decorateLinks(): void {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return;
    }
    editor.querySelectorAll<HTMLAnchorElement>('a').forEach((anchor) => {
      const href = anchor.getAttribute('href');
      if (!href) {
        return;
      }
      this.applyAnchorAttributes(anchor, href);
    });
  }

  private decorateLists(): void {
    // List rendering is handled by CSS classes/selectors.
  }

  private emitCurrentHtml(): void {
    this.htmlChange.emit(this.getCleanHtml());
  }

  private normalizeInitialHtml(value: string | null | undefined): string {
    const normalized = String(value ?? '').trim();
    return normalized ? normalized : '<p><br></p>';
  }

  private syncIncomingHtml(value: string | null | undefined): void {
    const editor = this.editableRef?.nativeElement;
    if (!editor || this.isEditorFocused()) {
      return;
    }

    // The wrapper hands over scrubbed markup already; the core can be used on its own.
    const normalized = this.normalizeInitialHtml(
      this.markupSecurityService.sanitizeRichTextHtml(String(value ?? '')),
    );
    if (editor.innerHTML !== normalized) {
      editor.innerHTML = normalized;
      this.normalizeTables();
      this.normalizeEditorRootBlocks();
      this.enforceLtrContext();
      this.refreshToolbarState();
      this.updateCounts();
      this.resetHistory();
    }
  }

  private normalizeEditorRootBlocks(): void {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return;
    }

    const topLevelNodes = Array.from(editor.childNodes);
    let currentParagraph: HTMLParagraphElement | null = null;

    const ensureParagraph = (referenceNode: Node | null): HTMLParagraphElement => {
      if (currentParagraph) {
        this.prepareBlockForInlineAppend(currentParagraph);
        return currentParagraph;
      }
      const mergeTarget = referenceNode
        ? this.findMergeTargetForStrayInlineNode(editor, referenceNode)
        : null;
      if (mergeTarget instanceof HTMLParagraphElement) {
        this.prepareBlockForInlineAppend(mergeTarget);
        currentParagraph = mergeTarget;
        return currentParagraph;
      }
      currentParagraph = document.createElement('p');
      currentParagraph.setAttribute('dir', 'ltr');
      if (referenceNode) {
        editor.insertBefore(currentParagraph, referenceNode);
      } else {
        editor.appendChild(currentParagraph);
      }
      return currentParagraph;
    };

    topLevelNodes.forEach((node) => {
      if (node.parentNode !== editor) {
        return;
      }

      if (node instanceof HTMLElement && this.isTopLevelBlock(node)) {
        currentParagraph = this.canMergeStrayContentIntoBlock(node)
          ? (node as HTMLParagraphElement)
          : null;
        return;
      }

      if (node instanceof Text) {
        const content = String(node.textContent ?? '');
        if (!content.trim()) {
          if (currentParagraph) {
            currentParagraph.appendChild(node);
          } else {
            node.remove();
          }
          return;
        }
        ensureParagraph(node).appendChild(node);
        return;
      }

      if (node instanceof HTMLBRElement || node instanceof HTMLElement) {
        ensureParagraph(node).appendChild(node);
        return;
      }

      node.parentNode?.removeChild(node);
    });

    if (!editor.childNodes.length) {
      editor.appendChild(this.createEmptyParagraph());
      return;
    }

    // A code block, table or rule at either edge leaves nowhere to put the caret
    // without a paragraph before or after it, so plain text could not be written there.
    if (this.needsSurroundingParagraph(editor.firstElementChild)) {
      editor.insertBefore(this.createEmptyParagraph(), editor.firstElementChild);
    }
    if (this.needsSurroundingParagraph(editor.lastElementChild)) {
      editor.appendChild(this.createEmptyParagraph());
    }
  }

  private isTopLevelBlock(element: HTMLElement): boolean {
    const tagName = element.tagName.toUpperCase();
    return BLOCK_TAGS.has(tagName) || ROOT_BLOCK_TAGS.has(tagName);
  }

  private canMergeStrayContentIntoBlock(element: HTMLElement): boolean {
    const tagName = element.tagName.toUpperCase();
    return (
      tagName === 'P' || tagName === 'DIV' || tagName === 'BLOCKQUOTE' || /^H[1-6]$/.test(tagName)
    );
  }

  private findMergeTargetForStrayInlineNode(
    editor: HTMLElement,
    referenceNode: Node,
  ): HTMLElement | null {
    let sibling: ChildNode | null = referenceNode.previousSibling;
    while (sibling) {
      if (
        sibling instanceof HTMLElement &&
        this.isTopLevelBlock(sibling) &&
        this.canMergeStrayContentIntoBlock(sibling)
      ) {
        return sibling;
      }
      if (sibling instanceof Text && String(sibling.textContent ?? '').trim()) {
        return null;
      }
      sibling = sibling.previousSibling;
    }
    return null;
  }

  private prepareBlockForInlineAppend(block: HTMLElement): void {
    const meaningfulText = String(block.textContent ?? '')
      .replace(/\u200b/g, '')
      .trim();
    const onlyBreakChildren =
      !meaningfulText &&
      Array.from(block.childNodes).every(
        (child) =>
          child instanceof HTMLBRElement ||
          (child instanceof Text && !String(child.textContent ?? '').trim()),
      );

    if (!onlyBreakChildren) {
      return;
    }

    while (block.firstChild) {
      block.removeChild(block.firstChild);
    }
  }

  private getCleanHtml(): string {
    const html = this.editableRef?.nativeElement?.innerHTML || '';
    if (!html.trim()) {
      return '';
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    doc.querySelectorAll('script, style').forEach((element) => element.remove());
    doc.querySelectorAll(`[${this.linkMarkerAttribute}]`).forEach((element) => element.remove());

    doc.querySelectorAll<HTMLElement>('font').forEach((fontEl) => {
      const span = doc.createElement('span');
      const size = fontEl.getAttribute('size');
      const color = fontEl.getAttribute('color');
      const face = fontEl.getAttribute('face');

      if (size) {
        const sizeMap: Record<string, string> = {
          '1': '10px',
          '2': '12px',
          '3': '14px',
          '4': '16px',
          '5': '20px',
          '6': '28px',
          '7': '36px',
        };
        if (sizeMap[size]) {
          span.style.fontSize = sizeMap[size];
        }
      }

      if (color) {
        span.style.color = color;
      }

      if (face) {
        span.style.fontFamily = face;
      }

      while (fontEl.firstChild) {
        span.appendChild(fontEl.firstChild);
      }

      fontEl.replaceWith(span);
    });

    doc.querySelectorAll<HTMLElement>('*').forEach((element) => {
      element.removeAttribute('contenteditable');
      element.removeAttribute('aria-readonly');
      element.removeAttribute('data-placeholder');
      element.removeAttribute('data-nvb-rich-text-scope');
      // Selection rings and drag state belong to the editing session, not the content.
      element.classList.remove(
        'nvb-rt-media-selected',
        'nvb-rt-media-dragging',
        'nvb-rt-table-active',
        'nvb-rt-find-match',
      );
      if (element.classList.length === 0) {
        element.removeAttribute('class');
      }
      if (element.tagName.toLowerCase() !== 'a') {
        element.removeAttribute('target');
        element.removeAttribute('rel');
      }
    });

    doc.querySelectorAll<HTMLAnchorElement>('a').forEach((anchor) => {
      const textContent = String(anchor.textContent ?? '')
        .replace(/\u200b/g, '')
        .trim();
      if (!textContent && anchor.childElementCount === 0) {
        anchor.remove();
        return;
      }
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    });

    // A style span the caret never typed into carries nothing but the zero-width space.
    doc.querySelectorAll<HTMLElement>('span').forEach((span) => {
      const text = String(span.textContent ?? '').replace(/\u200b/g, '');
      if (!text && span.childElementCount === 0) {
        span.remove();
      }
    });

    let cleanHtml = doc.body.innerHTML.trim();
    cleanHtml = cleanHtml.replace(/\u200b/g, '');
    cleanHtml = cleanHtml.replace(/<p><br><\/p>/gi, '<br>');
    cleanHtml = cleanHtml.replace(/<p>([\s&nbsp;]*)<\/p>/gi, '<br>');
    cleanHtml = cleanHtml.replace(/<span style=\"\"><\/span>/gi, '');
    cleanHtml = cleanHtml.replace(/<span><\/span>/gi, '');

    return cleanHtml;
  }

  private applyReadonlyState(): void {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return;
    }

    const readonly = this.readOnly();
    editor.contentEditable = readonly ? 'false' : 'true';
    editor.setAttribute('aria-readonly', readonly ? 'true' : 'false');
    editor.spellcheck = !readonly;
    editor.querySelectorAll<HTMLElement>('.nvb-rt-media-node').forEach((node) => {
      node.draggable = !readonly;
    });

    if (readonly) {
      this.showLinkPopup = false;
      this.closeAuxiliaryPopups();
      this.clearSelectedMedia();
      this.clearActiveTable();
    }
  }

  /**
   * The designer runs inside a shadow root, where `document.activeElement` reports the
   * shadow host and never the editable itself. Reading through each root instead is
   * what stops `syncIncomingHtml` from resetting the content out from under the caret
   * on every keystroke.
   */
  private isEditorFocused(): boolean {
    const root = this.rootRef?.nativeElement;
    const editor = this.editableRef?.nativeElement;
    if (!root || !editor) {
      return false;
    }
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    if (!active) {
      return false;
    }
    // Anywhere in the editor shell counts, toolbar included: a dropdown hands focus back
    // to its own trigger, and content must not be reset from the host mid-command.
    return active === editor || root.contains(active);
  }

  private updateLinkPopupPosition(): void {
    const root = this.rootRef?.nativeElement;
    const button = this.linkButtonRef?.nativeElement;
    if (!root || !button) {
      return;
    }

    const rootRect = root.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const popupWidth = 340;
    const gutter = 12;

    let left = buttonRect.left - rootRect.left;
    if (left + popupWidth > rootRect.width - gutter) {
      left = Math.max(gutter, rootRect.width - popupWidth - gutter);
    }

    this.linkPopupLeft = left;
    this.linkPopupTop = buttonRect.bottom - rootRect.top + 8;
  }

  // ---------------------------------------------------------------------------
  // Caret fallbacks
  // ---------------------------------------------------------------------------

  /**
   * Where a command lands when nothing was ever selected: the end of the last block,
   * a fresh paragraph being appended first when the content ends on something a caret
   * cannot sit in, such as a table or a rule.
   */
  private ensureEditableRange(): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }
    this.normalizeEditorRootBlocks();
    let target = editor.lastElementChild;
    if (!(target instanceof HTMLElement) || !this.canMergeStrayContentIntoBlock(target)) {
      const paragraph = this.createEmptyParagraph();
      editor.appendChild(paragraph);
      target = paragraph;
    }
    const range = document.createRange();
    range.selectNodeContents(target);
    range.collapse(false);
    this.savedRange = range.cloneRange();
    return range;
  }

  private needsSurroundingParagraph(element: Element | null): boolean {
    if (!(element instanceof HTMLElement)) {
      return false;
    }
    const tagName = element.tagName.toUpperCase();
    return tagName === 'PRE' || tagName === 'TABLE' || tagName === 'HR';
  }

  /** The direct child of the editor that contains `node`. */
  private resolveRootLevelNode(node: Node | null): HTMLElement | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }
    let current: Node | null = node;
    while (current && current.parentNode && current.parentNode !== editor) {
      current = current.parentNode;
    }
    return current instanceof HTMLElement && current.parentNode === editor ? current : null;
  }

  // ---------------------------------------------------------------------------
  // Undo / redo history
  // ---------------------------------------------------------------------------

  private clearHistoryTimer(): void {
    if (this.historyTimer !== null) {
      clearTimeout(this.historyTimer);
      this.historyTimer = null;
    }
  }

  private resetHistory(): void {
    this.clearHistoryTimer();
    const entry = this.captureHistoryEntry();
    this.historyStack = entry ? [entry] : [];
    this.historyIndex = entry ? 0 : -1;
    this.lastHistoryStamp = 0;
  }

  private captureHistoryEntry(): IRichTextHistoryEntry | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }
    const range =
      this.savedRange && this.isRangeInsideEditor(this.savedRange) ? this.savedRange : null;
    return {
      html: editor.innerHTML,
      startPath: range ? this.buildNodePath(range.startContainer) : [],
      startOffset: range ? range.startOffset : -1,
      endPath: range ? this.buildNodePath(range.endContainer) : [],
      endOffset: range ? range.endOffset : -1,
    };
  }

  /**
   * Adds the current markup as an undo step. Typing passes `coalesce`, so a burst of
   * keystrokes collapses into one step instead of one step per character.
   */
  private recordHistory(coalesce = false): void {
    if (this.isRestoringHistory || this.readOnly()) {
      return;
    }
    const entry = this.captureHistoryEntry();
    if (!entry) {
      return;
    }
    const current = this.historyIndex >= 0 ? this.historyStack[this.historyIndex] : null;
    if (current && current.html === entry.html) {
      this.historyStack[this.historyIndex] = entry;
      return;
    }
    const now = Date.now();
    if (current && coalesce && now - this.lastHistoryStamp < HISTORY_COALESCE_MS) {
      this.historyStack[this.historyIndex] = entry;
      this.lastHistoryStamp = now;
      return;
    }
    this.historyStack = this.historyStack.slice(0, this.historyIndex + 1);
    this.historyStack.push(entry);
    if (this.historyStack.length > MAX_HISTORY_ENTRIES) {
      this.historyStack.shift();
    }
    this.historyIndex = this.historyStack.length - 1;
    this.lastHistoryStamp = now;
  }

  private scheduleHistorySnapshot(): void {
    if (this.isRestoringHistory || this.readOnly()) {
      return;
    }
    this.clearHistoryTimer();
    this.historyTimer = setTimeout(() => {
      this.historyTimer = null;
      this.recordHistory(true);
      this.updateCounts();
    }, 300);
  }

  private flushHistory(): void {
    if (this.historyTimer === null) {
      return;
    }
    this.clearHistoryTimer();
    this.recordHistory(true);
  }

  private applyHistoryEntry(entry: IRichTextHistoryEntry | undefined): void {
    const editor = this.editableRef?.nativeElement;
    if (!editor || !entry) {
      return;
    }
    this.isRestoringHistory = true;
    try {
      this.clearSelectedMedia();
      this.clearActiveTable();
      this.closeAuxiliaryPopups();
      editor.innerHTML = entry.html;
      this.enforceLtrContext();
      const range = this.resolveHistoryRange(entry);
      this.focusEditor(true);
      if (range) {
        this.savedRange = range.cloneRange();
        this.applySelectionRange(range);
      }
      this.refreshToolbarState();
      this.syncActiveTableState();
      this.updateCounts();
      this.emitCurrentHtml();
      this.emitCurrentHtmlCss();
    } finally {
      this.isRestoringHistory = false;
    }
  }

  private resolveHistoryRange(entry: IRichTextHistoryEntry): Range | null {
    if (entry.startOffset < 0) {
      return this.ensureEditableRange();
    }
    const startNode = this.resolveNodeFromPath(entry.startPath);
    const endNode = this.resolveNodeFromPath(entry.endPath);
    if (!startNode || !endNode) {
      return this.ensureEditableRange();
    }
    const range = document.createRange();
    try {
      range.setStart(startNode, Math.min(entry.startOffset, this.maxOffsetOf(startNode)));
      range.setEnd(endNode, Math.min(entry.endOffset, this.maxOffsetOf(endNode)));
    } catch {
      return this.ensureEditableRange();
    }
    return this.isRangeInsideEditor(range) ? range : this.ensureEditableRange();
  }

  private maxOffsetOf(node: Node): number {
    return node instanceof Text ? node.length : node.childNodes.length;
  }

  private buildNodePath(node: Node | null): number[] {
    const editor = this.editableRef?.nativeElement;
    if (!editor || !node || !editor.contains(node)) {
      return [];
    }
    const path: number[] = [];
    let current: Node | null = node;
    while (current && current !== editor) {
      const parent: Node | null = current.parentNode;
      if (!parent) {
        return [];
      }
      path.unshift(Array.prototype.indexOf.call(parent.childNodes, current));
      current = parent;
    }
    return path;
  }

  private resolveNodeFromPath(path: number[]): Node | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }
    let current: Node = editor;
    for (const index of path) {
      const next: Node | undefined = current.childNodes[index];
      if (!next) {
        return null;
      }
      current = next;
    }
    return current;
  }

  // ---------------------------------------------------------------------------
  // Word and character count
  // ---------------------------------------------------------------------------

  /**
   * `innerText` rather than `textContent`, because the latter runs the cells of a table
   * and every paragraph together into one unbroken string and the word count comes out
   * as 1. It costs a layout pass, which is why typing only reaches this once the
   * keystrokes settle.
   */
  private updateCounts(): void {
    const editor = this.editableRef?.nativeElement;
    const text = String(editor?.innerText ?? editor?.textContent ?? '').replace(/\u200b/g, '');
    this.characterCount.set(text.replace(/\s+/g, ' ').trim().length);
    this.wordCount.set(text.split(/\s+/).filter((word) => word.length > 0).length);
  }

  // ---------------------------------------------------------------------------
  // Popups
  // ---------------------------------------------------------------------------

  closeAuxiliaryPopups(): void {
    this.showHighlightPopup = false;
    this.showTablePicker = false;
    this.showSpecialCharacterPopup = false;
    this.showMediaPopup = false;
    this.showTableCellColorPopup = false;
    this.showFindPopup = false;
  }

  /**
   * Popups are placed in viewport coordinates and rendered `position: fixed`: the editor
   * shell clips its own overflow, and a panel as tall as the table picker is taller than
   * a short editor, so anchoring it inside the shell would cut it in half.
   */
  private positionPopupFromButton(event: MouseEvent): void {
    const button = (event.currentTarget ?? event.target) as HTMLElement | null;
    if (!button) {
      return;
    }
    const buttonRect = button.getBoundingClientRect();
    this.popupLeft = Math.max(4, Math.min(buttonRect.left, window.innerWidth - 284));
    this.popupTop = buttonRect.bottom + 6;
    this.keepPopupOnScreen();
  }

  /** Flips a panel above its button when it would hang off the bottom of the window. */
  private keepPopupOnScreen(): void {
    const root = this.rootRef?.nativeElement;
    if (!root) {
      return;
    }
    queueMicrotask(() => {
      const popup = root.querySelector<HTMLElement>('.nvb-rich-text-editor__popup');
      if (!popup) {
        return;
      }
      const height = popup.getBoundingClientRect().height;
      const overflow = this.popupTop + height + 8 - window.innerHeight;
      if (overflow > 0) {
        this.popupTop = Math.max(8, this.popupTop - height - 40);
      }
    });
  }

  /**
   * Toolbar popups all open the same way: hold on to the selection the command will
   * need, close whatever else was open, then place the panel under the button.
   */
  private preparePopup(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.captureSelectionFromWindow();
    this.closeAuxiliaryPopups();
    this.showLinkPopup = false;
    this.positionPopupFromButton(event);
  }

  // ---------------------------------------------------------------------------
  // Highlight colour
  // ---------------------------------------------------------------------------

  openHighlightPopup(event: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    const wasOpen = this.showHighlightPopup;
    this.preparePopup(event);
    this.showHighlightPopup = !wasOpen;
  }

  applyHighlight(color: string, event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    this.showHighlightPopup = false;
    const normalized = String(color ?? '').trim();
    if (!normalized) {
      return;
    }
    this.highlightColor = normalized;
    this.runWithRange((range) =>
      this.applyTextStyleToRange(range, 'highlight', this.ensureHighlightClass(normalized)),
    );
  }

  clearHighlight(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    this.showHighlightPopup = false;
    this.runWithRange((range) => this.applyTextStyleToRange(range, 'highlight', null));
  }

  onHighlightColorInput(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.applyHighlight(value);
  }

  private ensureHighlightClass(color: string): string {
    const normalizedColor = String(color ?? '')
      .trim()
      .toLowerCase();
    if (!normalizedColor) {
      return `${HIGHLIGHT_CLASS_PREFIX}default`;
    }
    const slug = normalizedColor.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '');
    const className = `${HIGHLIGHT_CLASS_PREFIX}${slug || 'value'}`;
    this.highlightClassMap.set(className, normalizedColor);
    return className;
  }

  // ---------------------------------------------------------------------------
  // Indent
  // ---------------------------------------------------------------------------

  indent(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.runWithRange((range) => this.shiftIndentAtRange(range, 1));
  }

  outdent(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.runWithRange((range) => this.shiftIndentAtRange(range, -1));
  }

  /**
   * Inside a list, indenting nests the item under the one above it - the same move a
   * word processor makes. Anywhere else it steps a margin class up or down.
   */
  private shiftIndentAtRange(range: Range, delta: number): Range | null {
    const blocks = this.collectBlocksInRange(range);
    if (blocks.length === 0) {
      return range;
    }

    const listItems = blocks.filter(
      (block): block is HTMLLIElement => block instanceof HTMLLIElement,
    );
    if (listItems.length === blocks.length && listItems.length > 0) {
      const moved = listItems
        .map((item) => (delta > 0 ? this.nestListItem(item) : this.unnestListItem(item)))
        .filter(Boolean);
      if (moved.length > 0) {
        return this.createSelectionRange(listItems[0], listItems[listItems.length - 1]);
      }
      return range.cloneRange();
    }

    blocks.forEach((block) => {
      const level = this.resolveIndentLevel(block);
      const next = Math.max(0, Math.min(MAX_INDENT_LEVEL, level + delta));
      Array.from(block.classList)
        .filter((className) => className.startsWith(INDENT_CLASS_PREFIX))
        .forEach((className) => block.classList.remove(className));
      if (next > 0) {
        block.classList.add(`${INDENT_CLASS_PREFIX}${next}`);
      }
    });
    return range.cloneRange();
  }

  private resolveIndentLevel(block: HTMLElement | null): number {
    if (!block) {
      return 0;
    }
    const className = Array.from(block.classList).find((entry) =>
      entry.startsWith(INDENT_CLASS_PREFIX),
    );
    const level = Number(className?.slice(INDENT_CLASS_PREFIX.length) ?? 0);
    return Number.isFinite(level) ? Math.max(0, Math.min(MAX_INDENT_LEVEL, level)) : 0;
  }

  private nestListItem(item: HTMLLIElement): boolean {
    const previous = item.previousElementSibling;
    const parentList = item.parentElement;
    if (!(previous instanceof HTMLLIElement) || !parentList) {
      return false;
    }
    const existingSublist = Array.from(previous.children).find(
      (child) => child instanceof HTMLUListElement || child instanceof HTMLOListElement,
    );
    const sublist = existingSublist ?? document.createElement(parentList.tagName.toLowerCase());
    if (!existingSublist) {
      if (parentList instanceof HTMLUListElement && parentList.classList.contains(TASK_LIST_CLASS)) {
        sublist.classList.add(TASK_LIST_CLASS);
      }
      previous.appendChild(sublist);
    }
    sublist.appendChild(item);
    return true;
  }

  private unnestListItem(item: HTMLLIElement): boolean {
    const parentList = item.parentElement;
    const owningItem = parentList?.parentElement;
    if (!parentList || !(owningItem instanceof HTMLLIElement) || !owningItem.parentElement) {
      return false;
    }
    owningItem.parentElement.insertBefore(item, owningItem.nextSibling);
    if (!parentList.querySelector('li')) {
      parentList.remove();
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // Task list
  // ---------------------------------------------------------------------------

  toggleTaskList(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      this.prepareToolbarCommand(event);
    }
    this.runWithRange((range) => this.toggleTaskListAtRange(range));
  }

  private toggleTaskListAtRange(range: Range): Range | null {
    const blocks = this.collectBlocksInRange(range);
    if (blocks.length === 0) {
      return range;
    }
    const alreadyTasks = blocks.every(
      (block) => block instanceof HTMLLIElement && block.classList.contains(TASK_ITEM_CLASS),
    );

    if (alreadyTasks) {
      const paragraphs = blocks.map((block) =>
        this.replaceListItemWithParagraph(block as HTMLLIElement),
      );
      return this.createSelectionRange(paragraphs[0], paragraphs[paragraphs.length - 1]);
    }

    const listRange = this.toggleListAtRange(range, 'ul') ?? range;
    const refreshed = this.collectBlocksInRange(listRange);
    const items = refreshed.filter((block): block is HTMLLIElement => block instanceof HTMLLIElement);
    items.forEach((item) => {
      item.classList.add(TASK_ITEM_CLASS);
      item.parentElement?.classList.add(TASK_LIST_CLASS);
    });
    return listRange;
  }

  /** Clicking the checkbox in front of a task item ticks it, the text stays editable. */
  private toggleTaskItemFromClick(event: MouseEvent): boolean {
    if (this.minimalViewer()) {
      return false;
    }
    const target = event.target as HTMLElement | null;
    const item = target?.closest?.(`.${TASK_ITEM_CLASS}`);
    if (!(item instanceof HTMLLIElement)) {
      return false;
    }
    const itemRect = item.getBoundingClientRect();
    if (event.clientX - itemRect.left > TASK_ITEM_MARKER_WIDTH) {
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    if (this.readOnly()) {
      return true;
    }
    this.flushHistory();
    item.classList.toggle(TASK_ITEM_CHECKED_CLASS);
    this.emitCurrentHtml();
    this.recordHistory();
    return true;
  }

  private exitEmptyTaskItem(): boolean {
    const range = this.resolveWorkingRange();
    const block = this.findClosestBlock(range?.startContainer ?? null);
    if (
      !(block instanceof HTMLLIElement) ||
      !block.classList.contains(TASK_ITEM_CLASS) ||
      String(block.textContent ?? '').trim()
    ) {
      return false;
    }
    this.runWithRange(() => {
      const paragraph = this.replaceListItemWithParagraph(block);
      const cursor = document.createRange();
      cursor.selectNodeContents(paragraph);
      cursor.collapse(true);
      return cursor;
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // Image, video and embed
  // ---------------------------------------------------------------------------

  openMediaPopup(kind: RichTextMediaKind, event: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    const wasOpen = this.showMediaPopup && this.mediaKind === kind;
    this.preparePopup(event);
    this.linkSelectionRange = this.resolveStoredLinkRange();
    this.mediaKind = kind;
    this.mediaSource = kind === 'image' ? 'upload' : 'url';
    this.mediaUrl = '';
    this.mediaAlt = '';
    this.showMediaPopup = !wasOpen;
    if (this.showMediaPopup && this.mediaSource === 'url') {
      queueMicrotask(() => this.mediaUrlInputRef?.nativeElement?.focus());
    }
  }

  closeMediaPopup(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.showMediaPopup = false;
    this.mediaUrl = '';
    this.mediaAlt = '';
  }

  setMediaSource(source: RichTextMediaSource, event?: MouseEvent): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.mediaSource = source;
    if (source === 'upload') {
      this.imageInputRef?.nativeElement.click();
      return;
    }
    queueMicrotask(() => this.mediaUrlInputRef?.nativeElement?.focus());
  }

  onMediaUrlInput(event: Event): void {
    this.mediaUrl = (event.target as HTMLInputElement | null)?.value ?? '';
  }

  onMediaAltInput(event: Event): void {
    this.mediaAlt = (event.target as HTMLInputElement | null)?.value ?? '';
  }

  applyMediaFromPopup(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    const rawUrl = String(this.mediaUrl ?? '').trim();
    if (!rawUrl) {
      this.closeMediaPopup();
      return;
    }
    const kind = this.mediaKind;
    const alt = String(this.mediaAlt ?? '').trim();
    const targetRange = this.resolveStoredLinkRange() ?? this.linkSelectionRange;
    this.closeMediaPopup();
    // Inline data only for a picture: a video or an embed takes a web address.
    const allowsData = kind === 'image' && /^data:image\/(png|jpe?g|gif|webp|avif|bmp)[;,]/i.test(rawUrl);
    const normalizedUrl = /^https?:/i.test(rawUrl) || allowsData ? rawUrl : `https://${rawUrl.replace(/^[a-z][\w+.-]*:\/*/i, '')}`;

    this.runWithRange((range) => {
      if (kind === 'image') {
        return this.insertImageAtRange(range, normalizedUrl, alt);
      }
      if (kind === 'video') {
        return this.insertVideoAtRange(range, normalizedUrl);
      }
      return this.insertEmbedAtRange(range, normalizedUrl);
    }, targetRange);
  }

  private insertVideoAtRange(range: Range, src: string): Range | null {
    const embedUrl = this.resolveEmbedUrl(src);
    if (embedUrl) {
      return this.insertEmbedAtRange(range, src);
    }
    const video = document.createElement('video');
    video.src = src;
    video.controls = true;
    video.setAttribute('preload', 'metadata');
    video.classList.add('nvb-rt-video');
    return this.insertMediaNodeAtRange(range, video);
  }

  private insertEmbedAtRange(range: Range, src: string): Range | null {
    const frame = document.createElement('iframe');
    frame.src = this.resolveEmbedUrl(src) ?? src;
    frame.setAttribute('loading', 'lazy');
    frame.setAttribute('allowfullscreen', 'true');
    frame.setAttribute('frameborder', '0');
    frame.classList.add('nvb-rt-embed');
    return this.insertMediaNodeAtRange(range, frame);
  }

  /** Turns a watch page address into the embeddable one; other URLs pass through. */
  private resolveEmbedUrl(src: string): string | null {
    const value = String(src ?? '').trim();
    const youtube = value.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i,
    );
    if (youtube?.[1]) {
      return `https://www.youtube.com/embed/${youtube[1]}`;
    }
    const vimeo = value.match(/vimeo\.com\/(?:video\/)?(\d{5,})/i);
    if (vimeo?.[1]) {
      return `https://player.vimeo.com/video/${vimeo[1]}`;
    }
    return null;
  }

  private insertMediaNodeAtRange(range: Range, media: HTMLElement): Range | null {
    media.setAttribute('width', '480');
    const wrapper = this.createMediaWrapper('center');
    wrapper.appendChild(media);

    const workingRange = range.cloneRange();
    if (!workingRange.collapsed) {
      workingRange.deleteContents();
    }
    workingRange.insertNode(wrapper);
    this.selectMediaNode(wrapper);
    return this.createCursorRangeAfter(wrapper);
  }

  // ---------------------------------------------------------------------------
  // Special characters
  // ---------------------------------------------------------------------------

  openSpecialCharacterPopup(event: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    const wasOpen = this.showSpecialCharacterPopup;
    this.preparePopup(event);
    this.showSpecialCharacterPopup = !wasOpen;
  }

  insertSpecialCharacter(character: string, event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    this.showSpecialCharacterPopup = false;
    const value = String(character ?? '');
    if (!value) {
      return;
    }
    this.runWithRange((range) => {
      range.deleteContents();
      const textNode = document.createTextNode(value);
      range.insertNode(textNode);
      const cursor = document.createRange();
      cursor.setStartAfter(textNode);
      cursor.collapse(true);
      return cursor;
    });
  }

  // ---------------------------------------------------------------------------
  // Find and replace
  // ---------------------------------------------------------------------------

  openFindPopup(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    if (event) {
      const wasOpen = this.showFindPopup;
      this.preparePopup(event);
      this.showFindPopup = !wasOpen;
    } else {
      this.closeAuxiliaryPopups();
      const editorRect = this.editableRef?.nativeElement?.getBoundingClientRect();
      this.popupLeft = Math.max(4, Math.min(editorRect?.left ?? 8, window.innerWidth - 284));
      this.popupTop = (editorRect?.top ?? 8) + 8;
      this.showFindPopup = true;
      this.keepPopupOnScreen();
    }
    this.findStatus = '';
    this.findMatchIndex = -1;
    if (this.showFindPopup) {
      queueMicrotask(() => this.findInputRef?.nativeElement?.focus());
    }
  }

  closeFindPopup(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.showFindPopup = false;
    this.findStatus = '';
    this.findMatchIndex = -1;
  }

  onFindQueryInput(event: Event): void {
    this.findQuery = (event.target as HTMLInputElement | null)?.value ?? '';
    this.findMatchIndex = -1;
    this.findStatus = '';
  }

  onReplaceValueInput(event: Event): void {
    this.replaceValue = (event.target as HTMLInputElement | null)?.value ?? '';
  }

  toggleFindMatchCase(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.findMatchCase = !this.findMatchCase;
    this.findMatchIndex = -1;
  }

  findNext(event?: Event, backwards = false): void {
    event?.preventDefault();
    event?.stopPropagation();
    const matches = this.collectFindMatches();
    if (matches.length === 0) {
      this.findStatus = this.uiTranslationService.translate('richText.findNoMatches', 'No matches');
      this.findMatchIndex = -1;
      return;
    }
    const step = backwards ? -1 : 1;
    this.findMatchIndex =
      (this.findMatchIndex + step + matches.length * 2) % matches.length;
    this.selectFindMatch(matches[this.findMatchIndex]);
    this.findStatus = `${this.findMatchIndex + 1} / ${matches.length}`;
  }

  findPrevious(event?: Event): void {
    this.findNext(event, true);
  }

  replaceCurrent(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.readOnly()) {
      return;
    }
    const matches = this.collectFindMatches();
    if (matches.length === 0) {
      this.findStatus = this.uiTranslationService.translate('richText.findNoMatches', 'No matches');
      return;
    }
    const index = this.findMatchIndex >= 0 ? this.findMatchIndex % matches.length : 0;
    this.flushHistory();
    this.applyReplacement(matches[index]);
    this.findMatchIndex = index - 1;
    this.afterFindMutation();
    this.findNext();
  }

  replaceAll(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.readOnly()) {
      return;
    }
    const matches = this.collectFindMatches();
    if (matches.length === 0) {
      this.findStatus = this.uiTranslationService.translate('richText.findNoMatches', 'No matches');
      return;
    }
    this.flushHistory();
    // Back to front, so replacing one match never shifts the offsets of the next.
    matches
      .slice()
      .reverse()
      .forEach((match) => this.applyReplacement(match));
    this.findMatchIndex = -1;
    this.afterFindMutation();
    this.findStatus = `${matches.length}`;
  }

  private afterFindMutation(): void {
    this.enforceLtrContext();
    this.refreshToolbarState();
    this.updateCounts();
    this.emitCurrentHtml();
    this.recordHistory();
  }

  private collectFindMatches(): Array<{ node: Text; start: number; end: number }> {
    const editor = this.editableRef?.nativeElement;
    const needle = String(this.findQuery ?? '');
    if (!editor || !needle) {
      return [];
    }
    const matches: Array<{ node: Text; start: number; end: number }> = [];
    this.collectTextNodes(editor).forEach((node) => {
      const haystack = this.findMatchCase ? node.data : node.data.toLowerCase();
      const probe = this.findMatchCase ? needle : needle.toLowerCase();
      let from = haystack.indexOf(probe);
      while (from !== -1) {
        matches.push({ node, start: from, end: from + probe.length });
        from = haystack.indexOf(probe, from + probe.length);
      }
    });
    return matches;
  }

  private selectFindMatch(match: { node: Text; start: number; end: number }): void {
    const range = document.createRange();
    try {
      range.setStart(match.node, match.start);
      range.setEnd(match.node, match.end);
    } catch {
      return;
    }
    this.savedRange = range.cloneRange();
    this.focusEditor(true);
    this.applySelectionRange(range);
    (match.node.parentElement ?? null)?.scrollIntoView?.({ block: 'nearest' });
  }

  private applyReplacement(match: { node: Text; start: number; end: number }): void {
    const value = String(this.replaceValue ?? '');
    const data = match.node.data;
    match.node.data = `${data.slice(0, match.start)}${value}${data.slice(match.end)}`;
  }

  // ---------------------------------------------------------------------------
  // Source view
  // ---------------------------------------------------------------------------

  toggleSourceMode(event?: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    if (this.isSourceMode) {
      this.applySourceDraft();
      return;
    }
    this.closeAuxiliaryPopups();
    this.clearSelectedMedia();
    this.clearActiveTable();
    this.sourceDraft = this.getCleanHtml();
    this.isSourceMode = true;
    queueMicrotask(() => this.sourceTextareaRef?.nativeElement?.focus());
  }

  onSourceInput(event: Event): void {
    this.sourceDraft = (event.target as HTMLTextAreaElement | null)?.value ?? '';
  }

  private applySourceDraft(): void {
    const editor = this.editableRef?.nativeElement;
    this.isSourceMode = false;
    if (!editor) {
      return;
    }
    this.flushHistory();
    // Typed or pasted markup goes through the same scrub as everything else before it
    // touches the live editor, where an inline handler would otherwise run at once.
    editor.innerHTML = this.normalizeInitialHtml(
      this.markupSecurityService.sanitizeRichTextHtml(this.sourceDraft),
    );
    this.normalizeTables();
    this.normalizeEditorRootBlocks();
    this.enforceLtrContext();
    this.savedRange = null;
    this.refreshToolbarState();
    this.updateCounts();
    this.emitCurrentHtml();
    this.emitCurrentHtmlCss();
    this.recordHistory();
  }

  // ---------------------------------------------------------------------------
  // Tables
  // ---------------------------------------------------------------------------

  openTablePicker(event: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    const wasOpen = this.showTablePicker;
    this.preparePopup(event);
    this.tablePickerRows = 0;
    this.tablePickerColumns = 0;
    this.showTablePicker = !wasOpen;
  }

  onTablePickerHover(row: number, column: number): void {
    this.tablePickerRows = row + 1;
    this.tablePickerColumns = column + 1;
  }

  onTablePickerLeave(): void {
    this.tablePickerRows = 0;
    this.tablePickerColumns = 0;
  }

  toggleTablePickerHeader(event?: MouseEvent): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.tablePickerWithHeader = !this.tablePickerWithHeader;
  }

  confirmTablePicker(row: number, column: number, event?: MouseEvent): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.showTablePicker = false;
    this.insertTable(row + 1, column + 1);
  }

  insertTable(rows = DEFAULT_TABLE_ROWS, columns = DEFAULT_TABLE_COLUMNS): void {
    if (this.readOnly()) {
      return;
    }
    const withHeader = this.tablePickerWithHeader;
    this.runWithRange((range) => this.insertTableAtRange(range, rows, columns, withHeader));
  }

  private insertTableAtRange(
    range: Range,
    rows: number,
    columns: number,
    withHeader: boolean,
  ): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }
    const table = createTableElement(rows, columns, withHeader);
    const trailingParagraph = this.createEmptyParagraph();
    const host = this.resolveRootLevelNode(range.startContainer);

    if (host) {
      host.insertAdjacentElement('afterend', table);
      table.insertAdjacentElement('afterend', trailingParagraph);
      const hostIsBlankParagraph =
        host instanceof HTMLParagraphElement && !String(host.textContent ?? '').trim();
      if (hostIsBlankParagraph) {
        host.remove();
      }
    } else {
      editor.appendChild(table);
      editor.appendChild(trailingParagraph);
    }

    const firstCell = table.querySelector<HTMLTableCellElement>('td, th');
    if (!firstCell) {
      return null;
    }
    ensureTableCellContent(firstCell);
    const cursor = document.createRange();
    cursor.selectNodeContents(firstCell.firstElementChild ?? firstCell);
    cursor.collapse(true);
    return cursor;
  }

  private runTableCommand(
    action: (table: HTMLTableElement, cell: HTMLTableCellElement) => HTMLTableCellElement | null | void,
    event?: MouseEvent,
  ): void {
    if (this.readOnly()) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    const editor = this.editableRef?.nativeElement;
    const table = this.activeTable;
    const cell = this.activeTableCell;
    if (!editor || !table || !cell || !editor.contains(cell)) {
      return;
    }
    this.flushHistory();
    // Where the caret sat, in grid coordinates. Swapping a row between td and th
    // replaces the cell elements outright, so the element reference alone is not
    // enough to put the caret back.
    const slotBefore = findSlot(buildTableMatrix(table), cell);
    const result = action(table, cell) ?? null;
    const caretCell =
      (result && editor.contains(result) ? result : null) ??
      (editor.contains(cell) ? cell : null) ??
      this.resolveCellAtSlot(table, slotBefore?.row ?? 0, slotBefore?.column ?? 0);

    this.normalizeEditorRootBlocks();
    this.enforceLtrContext();
    if (caretCell) {
      this.placeCaretInCell(caretCell);
    } else {
      const fallback = this.ensureEditableRange();
      if (fallback) {
        this.focusEditor(true);
        this.applySelectionRange(fallback);
      }
    }
    this.refreshToolbarState();
    this.syncActiveTableState();
    this.updateCounts();
    this.emitCurrentHtml();
    this.recordHistory();
  }

  addTableRow(position: RichTextTableRowPosition, event?: MouseEvent): void {
    this.runTableCommand((table, cell) => insertTableRow(table, cell, position), event);
  }

  addTableColumn(position: RichTextTableColumnPosition, event?: MouseEvent): void {
    this.runTableCommand((table, cell) => insertTableColumn(table, cell, position), event);
  }

  removeTableRow(event?: MouseEvent): void {
    this.runTableCommand((table, cell) => deleteTableRow(table, cell), event);
  }

  removeTableColumn(event?: MouseEvent): void {
    this.runTableCommand((table, cell) => deleteTableColumn(table, cell), event);
  }

  removeTable(event?: MouseEvent): void {
    this.runTableCommand((table) => {
      table.remove();
      return null;
    }, event);
  }

  mergeCells(direction: 'right' | 'down', event?: MouseEvent): void {
    this.runTableCommand((table, cell) => {
      mergeTableCell(table, cell, direction);
      return cell;
    }, event);
  }

  splitCell(direction: 'horizontal' | 'vertical', event?: MouseEvent): void {
    this.runTableCommand((table, cell) => {
      splitTableCell(table, cell, direction);
      return cell;
    }, event);
  }

  toggleHeaderRow(event?: MouseEvent): void {
    this.runTableCommand((table) => {
      toggleTableHeaderRow(table);
      return null;
    }, event);
  }

  /** The cell now occupying a grid position, once an edit has reshuffled the table. */
  private resolveCellAtSlot(
    table: HTMLTableElement,
    row: number,
    column: number,
  ): HTMLTableCellElement | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor || !editor.contains(table)) {
      return null;
    }
    const matrix = buildTableMatrix(table);
    const safeRow = Math.max(0, Math.min(row, matrix.length - 1));
    const safeColumn = Math.max(0, Math.min(column, getTableColumnCount(matrix) - 1));
    return matrix[safeRow]?.[safeColumn]?.cell ?? null;
  }

  toggleHeaderColumn(event?: MouseEvent): void {
    this.runTableCommand((table) => {
      toggleTableHeaderColumn(table);
      return null;
    }, event);
  }

  setTableBorderStyle(border: RichTextTableBorder, event?: MouseEvent): void {
    this.runTableCommand((table, cell) => {
      setTableBorder(table, border);
      return cell;
    }, event);
  }

  setCellVerticalAlign(align: RichTextCellVerticalAlign, event?: MouseEvent): void {
    this.runTableCommand((_table, cell) => {
      setTableCellVerticalAlign(cell, align);
      return cell;
    }, event);
  }

  openTableCellColorPopup(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.showTableCellColorPopup = !this.showTableCellColorPopup;
  }

  applyTableCellColor(color: string, event?: MouseEvent): void {
    this.showTableCellColorPopup = false;
    this.runTableCommand((_table, cell) => {
      setTableCellBackground(cell, color);
      return cell;
    }, event);
  }

  private placeCaretInCell(cell: HTMLTableCellElement): void {
    ensureTableCellContent(cell);
    const target = cell.firstElementChild ?? cell;
    const range = document.createRange();
    range.selectNodeContents(target);
    range.collapse(true);
    this.savedRange = range.cloneRange();
    this.focusEditor(true);
    this.applySelectionRange(range);
  }

  /** Tab inside a table walks to the next (or previous) cell. */
  private moveToAdjacentTableCell(backwards: boolean): boolean {
    const editor = this.editableRef?.nativeElement;
    const range = this.resolveWorkingRange();
    const cell = findTableCell(range?.startContainer ?? null, editor ?? null);
    const table = cell ? findTable(cell, editor ?? null) : null;
    if (!editor || !cell || !table) {
      return false;
    }
    const cells = Array.from(table.querySelectorAll<HTMLTableCellElement>('td, th')).filter(
      (candidate) => findTable(candidate, editor) === table,
    );
    const index = cells.indexOf(cell);
    if (index === -1) {
      return false;
    }
    const nextIndex = index + (backwards ? -1 : 1);
    if (nextIndex < 0) {
      return true;
    }
    if (nextIndex >= cells.length) {
      // Tab off the last cell adds a row, so a table can be filled without the mouse.
      this.activeTable = table;
      this.activeTableCell = cell;
      this.addTableRow('below');
      return true;
    }
    this.placeCaretInCell(cells[nextIndex]);
    this.refreshToolbarState();
    this.syncActiveTableState();
    return true;
  }

  private clearActiveTable(): void {
    this.activeTable?.classList.remove('nvb-rt-table-active');
    this.activeTable = null;
    this.activeTableCell = null;
    this.tableColumnHandles = [];
    this.showTableCellColorPopup = false;
  }

  private syncActiveTableState(): void {
    const editor = this.editableRef?.nativeElement;
    const root = this.rootRef?.nativeElement;
    if (!editor || !root || this.readOnly() || this.isSourceMode) {
      this.clearActiveTable();
      return;
    }

    const range = this.savedRange && this.isRangeInsideEditor(this.savedRange) ? this.savedRange : null;
    const cell = findTableCell(range?.startContainer ?? null, editor);
    const table = cell ? findTable(cell, editor) : null;
    if (!cell || !table) {
      this.clearActiveTable();
      return;
    }

    if (this.activeTable && this.activeTable !== table) {
      this.activeTable.classList.remove('nvb-rt-table-active');
    }
    this.activeTable = table;
    this.activeTableCell = cell;
    table.classList.add('nvb-rt-table-active');

    const rootRect = root.getBoundingClientRect();
    const tableRect = table.getBoundingClientRect();
    const editableRect = editor.getBoundingClientRect();
    this.tableOverlayLeft = Math.max(4, Math.min(tableRect.left, window.innerWidth - 300));
    // Above the table, unless the table starts at the very top of the editor - there the
    // strip would cover the first row, so it goes underneath the table instead.
    const above = tableRect.top - 38;
    this.tableOverlayTop = above >= editableRect.top ? above : tableRect.bottom + 6;

    this.tableBorder = resolveTableBorder(table);
    this.tableCellVerticalAlign = resolveTableCellVerticalAlign(cell);
    this.hasTableHeaderRow = isTableHeaderRow(table);
    this.hasTableHeaderColumn = isTableHeaderColumn(table);
    this.canMergeRight = canMergeTableCell(table, cell, 'right');
    this.canMergeDown = canMergeTableCell(table, cell, 'down');
    this.canSplitHorizontally = canSplitTableCell(cell, 'horizontal');
    this.canSplitVertically = canSplitTableCell(cell, 'vertical');
    this.tableColumnHandles = this.buildTableColumnHandles(table, rootRect, tableRect);
  }

  private buildTableColumnHandles(
    table: HTMLTableElement,
    rootRect: DOMRect,
    tableRect: DOMRect,
  ): Array<{ index: number; left: number; top: number; height: number }> {
    const matrix = buildTableMatrix(table);
    const columnCount = getTableColumnCount(matrix);
    if (columnCount < 2) {
      return [];
    }
    const firstRow = matrix[0] ?? [];
    const handles: Array<{ index: number; left: number; top: number; height: number }> = [];
    let cursor = 0;
    for (let index = 0; index < columnCount - 1; index += 1) {
      const slot = firstRow[index];
      if (!slot) {
        continue;
      }
      const cellRect = slot.cell.getBoundingClientRect();
      cursor = cellRect.right;
      if (slot.column + slot.columnSpan - 1 !== index) {
        continue;
      }
      handles.push({
        index,
        left: cursor - rootRect.left - 2,
        top: tableRect.top - rootRect.top,
        height: tableRect.height,
      });
    }
    return handles;
  }

  startTableColumnResize(index: number, event: MouseEvent): void {
    if (this.readOnly() || !this.activeTable) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.flushHistory();
    this.isTableColumnResizing = true;
    this.tableResizeColumnIndex = index;
    this.tableResizeStartX = event.clientX;
    this.tableResizeStartWidths = readTableColumnWidths(this.activeTable);
    this.tableResizeTableWidth = Math.max(1, this.activeTable.getBoundingClientRect().width);
  }

  private updateTableColumnResize(event: MouseEvent): void {
    const table = this.activeTable;
    const index = this.tableResizeColumnIndex;
    if (!table || index < 0 || index >= this.tableResizeStartWidths.length - 1) {
      return;
    }
    const deltaPercent =
      ((event.clientX - this.tableResizeStartX) / this.tableResizeTableWidth) * 100;
    const widths = this.tableResizeStartWidths.slice();
    const pairTotal = widths[index] + widths[index + 1];
    const next = Math.max(5, Math.min(pairTotal - 5, widths[index] + deltaPercent));
    widths[index] = next;
    widths[index + 1] = pairTotal - next;
    writeTableColumnWidths(table, widths);
    this.syncActiveTableState();
  }

  /** Brings tables that arrived from markup or a paste in line with what the editor draws. */
  private normalizeTables(): void {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return;
    }
    editor.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
      normalizeTableElement(table);
    });
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.syncSelectedMediaState();
    this.syncActiveTableState();
  }

  @HostListener('document:mousemove', ['$event'])
  onDocumentMouseMove(event: MouseEvent): void {
    if (this.isTableColumnResizing) {
      this.updateTableColumnResize(event);
      return;
    }
    if (!this.isMediaResizeDragging || !this.selectedMediaNode) {
      return;
    }

    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return;
    }

    const deltaX = event.clientX - this.mediaResizeStartX;
    const editorWidth = Math.max(editor.clientWidth || 1, 1);
    const deltaPercent = (deltaX / editorWidth) * 100;
    this.updateSelectedMediaSize(this.mediaResizeStartPercent + deltaPercent);
  }

  @HostListener('document:mouseup')
  onDocumentMouseUp(): void {
    this.isMediaResizeDragging = false;
    if (this.isTableColumnResizing) {
      this.isTableColumnResizing = false;
      this.tableResizeColumnIndex = -1;
      this.syncActiveTableState();
      this.emitCurrentHtml();
      this.recordHistory();
    }
  }

  @HostListener('document:dragover', ['$event'])
  onDocumentDragOver(event: DragEvent): void {
    if (
      !this.draggingMediaNode ||
      this.readOnly() ||
      !this.isPointInsideEditor(event.clientX, event.clientY)
    ) {
      return;
    }
    this.handleMediaDragOver(event);
  }

  @HostListener('document:drop', ['$event'])
  onDocumentDrop(event: DragEvent): void {
    if (
      !this.draggingMediaNode ||
      this.readOnly() ||
      !this.isPointInsideEditor(event.clientX, event.clientY)
    ) {
      return;
    }
    this.handleMediaDrop(event);
  }

  private handleMediaDragOver(event: DragEvent): void {
    if (!this.draggingMediaNode || this.readOnly()) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    const dropRange = this.resolveMediaDropRange(event, this.draggingMediaNode);
    if (
      !dropRange ||
      !this.editableRef?.nativeElement.contains(dropRange.startContainer) ||
      this.draggingMediaNode.contains(dropRange.startContainer)
    ) {
      this.pendingMediaDropRange = null;
      this.clearMediaDropCaret();
      return;
    }
    this.pendingMediaDropRange = dropRange.cloneRange();
    this.updateMediaDropCaret(dropRange);
  }

  private handleMediaDrop(event: DragEvent): void {
    const draggingNode = this.draggingMediaNode;
    const editor = this.editableRef?.nativeElement;
    if (!draggingNode || !editor || this.readOnly()) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    let dropRange =
      this.pendingMediaDropRange?.cloneRange() ?? this.resolveMediaDropRange(event, draggingNode);
    if (!dropRange || !editor.contains(dropRange.startContainer)) {
      this.onEditorDragEnd();
      return;
    }
    if (draggingNode.contains(dropRange.startContainer)) {
      this.onEditorDragEnd();
      return;
    }

    dropRange = dropRange.cloneRange();
    dropRange.collapse(true);
    draggingNode.remove();
    dropRange.insertNode(draggingNode);

    this.selectMediaNode(draggingNode);
    const nextRange = this.createCursorRangeAfter(draggingNode) ?? dropRange;
    this.enforceLtrContext();
    this.savedRange = nextRange.cloneRange();
    this.applySelectionRange(nextRange);
    this.refreshToolbarState();
    this.emitCurrentHtml();
    this.onEditorDragEnd();
  }

  private resolveMediaDropRange(event: DragEvent, draggingNode: HTMLElement): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }

    const target =
      this.resolvePointTarget(event.clientX, event.clientY) ?? (event.target as HTMLElement | null);
    const targetMedia = this.findSelectableMediaNode(target);
    if (targetMedia && targetMedia !== draggingNode) {
      const range = editor.ownerDocument.createRange();
      const rect = targetMedia.getBoundingClientRect();
      const before =
        event.clientY < rect.top + rect.height / 2 || event.clientX < rect.left + rect.width / 2;
      if (before) {
        range.setStartBefore(targetMedia);
      } else {
        range.setStartAfter(targetMedia);
      }
      range.collapse(true);
      return range;
    }

    const directRange = this.createDropRangeFromPoint(event.clientX, event.clientY);
    if (
      directRange &&
      editor.contains(directRange.startContainer) &&
      !draggingNode.contains(directRange.startContainer)
    ) {
      return directRange;
    }

    const targetBlock =
      (target ? this.findClosestBlock(target) : null) ??
      this.resolveNearestBlockFromPoint(event.clientX, event.clientY);
    if (targetBlock) {
      const textRange = this.resolveTextDropRange(targetBlock, event.clientX, event.clientY);
      if (textRange) {
        return textRange;
      }

      const blockRange = editor.ownerDocument.createRange();
      const rect = targetBlock.getBoundingClientRect();
      if (event.clientY < rect.top + rect.height / 2) {
        blockRange.setStartBefore(targetBlock);
      } else {
        blockRange.setStartAfter(targetBlock);
      }
      blockRange.collapse(true);
      return blockRange;
    }

    return this.resolveEdgeDropRange(event.clientX, event.clientY);
  }

  private createDropRangeFromPoint(clientX: number, clientY: number): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }
    const doc = editor.ownerDocument as Document & {
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node; offset: number } | null;
    };

    if (typeof doc.caretRangeFromPoint === 'function') {
      return doc.caretRangeFromPoint(clientX, clientY);
    }

    if (typeof doc.caretPositionFromPoint === 'function') {
      const caret = doc.caretPositionFromPoint(clientX, clientY);
      if (!caret) {
        return null;
      }
      const range = doc.createRange();
      range.setStart(caret.offsetNode, caret.offset);
      range.collapse(true);
      return range;
    }

    return null;
  }

  private resolvePointTarget(clientX: number, clientY: number): HTMLElement | null {
    const editor = this.editableRef?.nativeElement;
    const documentRef = this.rootRef?.nativeElement.ownerDocument;
    if (!editor || !documentRef) {
      return null;
    }

    const target = documentRef.elementFromPoint(clientX, clientY);
    if (target instanceof HTMLElement && editor.contains(target)) {
      return target;
    }

    return null;
  }

  private isPointInsideEditor(clientX: number, clientY: number): boolean {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return false;
    }
    const rect = editor.getBoundingClientRect();
    return (
      clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
    );
  }

  private resolveNearestBlockFromPoint(clientX: number, clientY: number): HTMLElement | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }

    const blocks = Array.from(editor.children).filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement && BLOCK_TAGS.has(child.tagName.toUpperCase()),
    );
    if (blocks.length === 0) {
      return null;
    }

    let bestBlock: HTMLElement | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    blocks.forEach((block) => {
      const rect = block.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const distance = Math.abs(centerY - clientY) * 3 + Math.abs(centerX - clientX);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestBlock = block;
      }
    });
    return bestBlock;
  }

  private resolveTextDropRange(block: HTMLElement, clientX: number, clientY: number): Range | null {
    const documentRef = block.ownerDocument;
    const walker = documentRef.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const textNode = node as Text;
        const normalized = String(textNode.data ?? '').replace(/\u200b/g, '');
        if (!normalized.length) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let bestNode: Text | null = null;
    let bestOffset = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    let current = walker.nextNode();

    while (current) {
      const textNode = current as Text;
      const text = textNode.data ?? '';
      for (let offset = 0; offset <= text.length; offset += 1) {
        const metric = this.measureTextBoundary(textNode, offset);
        if (!metric) {
          continue;
        }
        const verticalPenalty =
          clientY >= metric.top - 4 && clientY <= metric.bottom + 4
            ? 0
            : Math.abs(metric.centerY - clientY) * 4;
        const score = verticalPenalty + Math.abs(metric.x - clientX);
        if (score < bestScore) {
          bestScore = score;
          bestNode = textNode;
          bestOffset = offset;
        }
      }
      current = walker.nextNode();
    }

    if (bestNode) {
      const range = documentRef.createRange();
      range.setStart(bestNode, bestOffset);
      range.collapse(true);
      return range;
    }

    const range = documentRef.createRange();
    range.selectNodeContents(block);
    range.collapse(
      clientY <= block.getBoundingClientRect().top + block.getBoundingClientRect().height / 2,
    );
    return range;
  }

  private measureTextBoundary(
    textNode: Text,
    offset: number,
  ): { x: number; top: number; bottom: number; centerY: number } | null {
    const documentRef = textNode.ownerDocument;
    const length = textNode.data.length;
    if (length === 0) {
      return null;
    }

    const probe = documentRef.createRange();
    if (offset < length) {
      probe.setStart(textNode, offset);
      probe.setEnd(textNode, Math.min(offset + 1, length));
      const rect = probe.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          x: rect.left,
          top: rect.top,
          bottom: rect.bottom,
          centerY: rect.top + rect.height / 2,
        };
      }
    }

    if (offset > 0) {
      probe.setStart(textNode, Math.max(0, offset - 1));
      probe.setEnd(textNode, offset);
      const rect = probe.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          x: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          centerY: rect.top + rect.height / 2,
        };
      }
    }

    return null;
  }

  private resolveEdgeDropRange(clientX: number, clientY: number): Range | null {
    const editor = this.editableRef?.nativeElement;
    if (!editor) {
      return null;
    }

    const meaningfulChildren = Array.from(editor.childNodes).filter((node) => {
      if (node instanceof Text) {
        return String(node.textContent ?? '').trim().length > 0;
      }
      return true;
    });

    const range = editor.ownerDocument.createRange();
    if (meaningfulChildren.length === 0) {
      range.selectNodeContents(editor);
      range.collapse(true);
      return range;
    }

    const firstChild = meaningfulChildren[0]!;
    const lastChild = meaningfulChildren[meaningfulChildren.length - 1]!;
    const firstRect = firstChild instanceof Element ? firstChild.getBoundingClientRect() : null;
    const lastRect = lastChild instanceof Element ? lastChild.getBoundingClientRect() : null;

    if (
      firstRect &&
      (clientY < firstRect.top || (clientY <= firstRect.bottom && clientX <= firstRect.left))
    ) {
      range.setStartBefore(firstChild);
      range.collapse(true);
      return range;
    }

    if (
      lastRect &&
      (clientY > lastRect.bottom || (clientY >= lastRect.top && clientX >= lastRect.right))
    ) {
      range.setStartAfter(lastChild);
      range.collapse(true);
      return range;
    }

    range.selectNodeContents(editor);
    range.collapse(false);
    return range;
  }

  @HostListener('document:selectionchange')
  onDocumentSelectionChange(): void {
    if (this.showLinkPopup) {
      return;
    }
    this.captureSelectionFromWindow();
  }

  @HostListener('document:mousedown', ['$event'])
  onDocumentMouseDown(event: MouseEvent): void {
    const target = event.target as Node | null;
    const toolbar = this.toolbarRef?.nativeElement;
    const popup = this.linkPopupRef?.nativeElement;
    const editor = this.editableRef?.nativeElement;
    const root = this.rootRef?.nativeElement;
    const insideEditorShell =
      target &&
      (toolbar?.contains(target) ||
        popup?.contains(target) ||
        editor?.contains(target) ||
        Boolean(root?.contains(target)));

    if (this.showLinkPopup && !insideEditorShell) {
      this.closeLinkPopup();
    }

    if (!insideEditorShell) {
      this.closeAuxiliaryPopups();
    }

    if (this.selectedMediaNode && !insideEditorShell) {
      this.clearSelectedMedia();
    }

    if (this.activeTableCell && !insideEditorShell) {
      this.clearActiveTable();
    }
  }
}
