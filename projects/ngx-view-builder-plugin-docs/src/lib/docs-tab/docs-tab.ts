import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  BuilderIconButton,
  BuilderSearchInput,
  ElementFocusService,
  HeaderTabEnum,
  NgxViewBuilderApiService,
  NvbIcon,
  NvbRichTextEditor,
  UiTranslationService,
} from '@ngxviewbuilder/designer';
import {
  NvbPluginI18n,
  NvbTranslatePipe,
  ViewLogicSegment,
  NVB_PLUGIN_ICONS,
} from '@ngxviewbuilder/plugin-shared';
import { NgxViewBuilderDocsService } from '../docs.service';
import { DOCS_EDITOR_TOOLS } from '../docs-editor-tools';
import { DocsSaveStatus } from '../docs-save-status/docs-save-status';
import {
  DEFAULT_DOCS_OPTIONS,
  IDocsEntry,
  IDocsOptions,
  IDocsRowOption,
  buildDocsModel,
  docsToHtml,
  docsToHtmlFile,
  docsToMarkdown,
} from '../docs-table';

const OPTIONS_STORAGE_KEY = 'nvb-docs.options.v3';

type CopyFeedback = { kind: 'ok' | 'error'; text: string } | null;

type OpenMenu = 'add' | 'row' | null;

@Component({
  selector: 'nvb-docs-tab',
  imports: [NvbRichTextEditor, NvbIcon, NvbTranslatePipe, BuilderIconButton, BuilderSearchInput, DocsSaveStatus],
  templateUrl: './docs-tab.html',
  styleUrl: './docs-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '(keydown.escape)': 'menu.set(null)',
  },
})
export class DocsTab implements OnInit {
  readonly docs = inject(NgxViewBuilderDocsService);

  readonly icons = NVB_PLUGIN_ICONS;

  private readonly api = inject(NgxViewBuilderApiService);

  private readonly elementFocus = inject(ElementFocusService);

  private readonly host = inject(ElementRef<HTMLElement>);

  private readonly i18n = inject(NvbPluginI18n);

  private readonly ui = inject(UiTranslationService);

  readonly tools = DOCS_EDITOR_TOOLS;

  readonly options = signal<IDocsOptions>(this.restoreOptions());

  readonly search = signal('');

  readonly addSearch = signal('');

  /** The card whose "add a row" menu is open. */
  readonly rowMenuKey = signal<string | null>(null);

  readonly rowSearch = signal('');

  readonly menu = signal<OpenMenu>(null);

  /** The element whose description is open for editing, by its key. */
  readonly editing = signal<string | null>(null);

  readonly editingSummary = signal(false);

  readonly feedback = signal<CopyFeedback>(null);

  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;

  readonly model = computed(() => {
    const editing = this.editing();
    return buildDocsModel(
      this.docs.graph(),
      this.docs.docs(),
      this.options(),
      this.docs.viewTitle(),
      editing ? new Set([editing]) : new Set(),
      this.docs.definitionLookup(),
      this.i18n.t,
    );
  });

  /** The cards as shown here: the search narrows this page, never the copy. */
  readonly visibleSections = computed(() => {
    const term = this.search().trim().toLowerCase();
    if (!term) {
      return this.model().sections;
    }
    return this.model()
      .sections.map((section) => ({
        ...section,
        entries: section.entries.filter(
          (entry) =>
            entry.node.label.toLowerCase().includes(term) ||
            entry.node.name.toLowerCase().includes(term) ||
            entry.description.toLowerCase().includes(term),
        ),
      }))
      .filter((section) => section.entries.length > 0);
  });

  readonly addCandidates = computed(() => {
    const term = this.addSearch().trim().toLowerCase();
    const list = this.model().undocumented;
    return term
      ? list.filter((entry) => entry.node.label.toLowerCase().includes(term) || entry.node.name.toLowerCase().includes(term))
      : list;
  });

  readonly progress = computed(() => {
    const model = this.model();
    return model.totalCount === 0 ? 0 : Math.round((model.documentedCount / model.totalCount) * 100);
  });

  ngOnInit(): void {
    this.docs.refresh();
  }

  // ── Menus ────────────────────────────────────────────────────────────────────

  toggleMenu(menu: OpenMenu): void {
    this.menu.update((current) => (current === menu ? null : menu));
    this.addSearch.set('');
  }

  toggleRowMenu(entry: IDocsEntry): void {
    const open = this.menu() === 'row' && this.rowMenuKey() === entry.key;
    this.menu.set(open ? null : 'row');
    this.rowMenuKey.set(open ? null : entry.key);
    this.rowSearch.set('');
  }

  rowOptions(entry: IDocsEntry, group: IDocsRowOption['group']): IDocsRowOption[] {
    const term = this.rowSearch().trim().toLowerCase();
    return entry.options.filter(
      (option) =>
        option.group === group &&
        (!term || option.label.toLowerCase().includes(term) || option.preview.toLowerCase().includes(term)),
    );
  }

  addRow(entry: IDocsEntry, option: IDocsRowOption): void {
    this.docs.setRows(entry.key, [...entry.rows.map((row) => row.id), option.id]);
    this.menu.set(null);
  }

  removeRow(entry: IDocsEntry, id: string): void {
    this.docs.setRows(
      entry.key,
      entry.rows.map((row) => row.id).filter((rowId) => rowId !== id),
    );
  }

  onDocumentPointerDown(event: PointerEvent): void {
    if (!this.menu()) {
      return;
    }
    const inside = event.composedPath().some(
      (target) => target instanceof HTMLElement && target.classList.contains('dt-menu-anchor'),
    );
    if (!inside) {
      this.menu.set(null);
    }
  }

  // ── Options ──────────────────────────────────────────────────────────────────

  updateOptions(patch: Partial<IDocsOptions>): void {
    this.options.update((current) => ({ ...current, ...patch }));
    try {
      localStorage.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(this.options()));
    } catch {
      // A preference only.
    }
  }

  private restoreOptions(): IDocsOptions {
    try {
      const saved = JSON.parse(localStorage.getItem(OPTIONS_STORAGE_KEY) ?? 'null') as Partial<IDocsOptions> | null;
      if (saved) {
        return { ...DEFAULT_DOCS_OPTIONS, ...saved };
      }
    } catch {
      // Fall back to the defaults.
    }
    return { ...DEFAULT_DOCS_OPTIONS };
  }

  // ── Editing ──────────────────────────────────────────────────────────────────

  /** Starts documenting an element picked from the list; its card opens in edit mode. */
  addElement(entry: IDocsEntry): void {
    this.menu.set(null);
    this.search.set('');
    this.editing.set(entry.key);
    setTimeout(() => {
      const card = this.host.nativeElement.querySelector(`[data-key="${CSS.escape(entry.key)}"]`) as HTMLElement | null;
      card?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      (card?.querySelector('[contenteditable="true"]') as HTMLElement | null)?.focus();
    }, 50);
  }

  edit(entry: IDocsEntry): void {
    this.editing.set(entry.key);
  }

  onDescriptionChange(entry: IDocsEntry, html: string): void {
    this.docs.setDescription(entry.key, html);
  }

  finishEditing(): void {
    this.editing.set(null);
    void this.docs.saveNow();
  }

  onSummaryChange(html: string): void {
    this.docs.setSummary(html);
  }

  onTitleChange(value: string): void {
    this.docs.setTitle(value === this.docs.viewTitle() ? '' : value);
  }

  removeOrphan(key: string): void {
    this.docs.removeDescription(key);
  }

  openInBuilder(entry: IDocsEntry): void {
    this.api.switchToTab(HeaderTabEnum.EDITOR);
    setTimeout(() => {
      const model = this.api.getElementModel(entry.key) ?? this.api.getElementModel(entry.key.split('.').pop() as string);
      if (model) {
        this.elementFocus.setFocus(model);
      }
    }, 60);
  }

  isRef(segment: ViewLogicSegment): segment is { ref: string; label: string } {
    return 'ref' in segment;
  }

  // ── Export ───────────────────────────────────────────────────────────────────

  private generatedOn(): string {
    return new Date().toLocaleDateString(this.ui.getLanguage() || undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  async copyForConfluence(): Promise<void> {
    const html = docsToHtml(this.model(), this.options(), this.generatedOn(), this.i18n.t);
    const markdown = docsToMarkdown(this.model(), this.options(), this.generatedOn(), this.i18n.t);
    const done = this.i18n.t('docs.copied', { count: this.model().documentedCount });
    const blocked = this.i18n.t('docs.clipboardBlocked');
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([markdown], { type: 'text/plain' }),
          }),
        ]);
        this.flash('ok', done);
      } else if (this.copyWithSelection(html)) {
        this.flash('ok', done);
      } else {
        this.flash('error', blocked);
      }
    } catch {
      this.copyWithSelection(html) ? this.flash('ok', done) : this.flash('error', blocked);
    }
  }

  async copyMarkdown(): Promise<void> {
    try {
      await navigator.clipboard.writeText(docsToMarkdown(this.model(), this.options(), this.generatedOn(), this.i18n.t));
      this.flash('ok', this.i18n.t('docs.markdownCopied'));
    } catch {
      this.flash('error', this.i18n.t('docs.clipboardBlocked'));
    }
  }

  downloadHtml(): void {
    this.download(
      docsToHtmlFile(this.model(), this.options(), this.generatedOn(), this.i18n.t, this.ui.getLanguage() || 'en'),
      `${this.fileName()}.html`,
      'text/html',
    );
  }

  downloadJson(): void {
    const docs = this.docs.docs();
    if (!docs) {
      this.flash('error', this.i18n.t('docs.nothingToDownload'));
      return;
    }
    this.download(JSON.stringify(docs, null, 2), `${this.fileName()}.docs.json`, 'application/json');
  }

  private fileName(): string {
    return (
      (this.model().viewCode || this.model().title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'view-documentation'
    );
  }

  private download(content: string, name: string, type: string): void {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Fallback for browsers without ClipboardItem: copy a rendered copy through a selection. */
  private copyWithSelection(html: string): boolean {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    holder.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.body.appendChild(holder);
    const range = document.createRange();
    range.selectNodeContents(holder);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    selection?.removeAllRanges();
    holder.remove();
    return ok;
  }

  private flash(kind: 'ok' | 'error', text: string): void {
    this.feedback.set({ kind, text });
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
    }
    this.feedbackTimer = setTimeout(() => this.feedback.set(null), 5000);
  }
}
