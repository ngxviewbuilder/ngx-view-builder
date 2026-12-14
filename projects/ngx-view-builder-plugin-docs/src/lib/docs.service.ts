import { Injectable, computed, inject, signal } from '@angular/core';
import {
  CreatorStructureService,
  EventService,
  IStructure,
  MarkupSecurityService,
  NgxViewBuilderApiService,
} from '@ngxviewbuilder/designer';
import {
  IViewLogicGraph,
  NvbPluginI18n,
  analyzeViewLogic,
  plainText,
} from '@ngxviewbuilder/plugin-shared';
import { firstValueFrom, isObservable } from 'rxjs';
import { createLocalDocsStorage, NgxViewBuilderDocsHttpError } from './docs.storage';
import {
  INgxViewBuilderDocsStorage,
  INgxViewBuilderViewDocs,
  NGX_VIEW_BUILDER_DOCS_CONFIG,
  NgxViewBuilderDocsSaveState,
} from './docs.types';

export const NGX_VIEW_BUILDER_DOCS_TAB_ID = 'documentation';

const DEFAULT_SAVE_DELAY_MS = 800;

/**
 * The documentation of the view the builder has open: loading it when the view changes,
 * keeping edits, and saving them a moment after typing stops. The Properties panel, the
 * Documentation tab and AI clients all go through this one service, so they never
 * disagree about what is written.
 */
@Injectable({ providedIn: 'root' })
export class NgxViewBuilderDocsService {
  private readonly config = inject(NGX_VIEW_BUILDER_DOCS_CONFIG, { optional: true }) ?? {};

  private readonly structureService = inject(CreatorStructureService);

  private readonly api = inject(NgxViewBuilderApiService);

  private readonly eventService = inject(EventService);

  private readonly markupSecurity = inject(MarkupSecurityService);

  private readonly storage: INgxViewBuilderDocsStorage =
    (typeof this.config.storage === 'function' ? this.config.storage() : this.config.storage) ??
    createLocalDocsStorage();

  private readonly revision = signal(0);

  private loadedCode: string | null = null;

  private loadToken = 0;

  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  private dirty = false;

  private refreshScheduled = false;

  /** A view whose stored copy could not be read: saving it would overwrite what is there. */
  private loadFailedFor: string | null = null;

  readonly docs = signal<INgxViewBuilderViewDocs | null>(null);

  readonly saveState = signal<NgxViewBuilderDocsSaveState>('idle');

  readonly saveError = signal<string>('');

  readonly lastSavedAt = signal<Date | null>(null);

  /** True when nothing but this browser keeps the documentation. */
  readonly browserOnly = !this.config.storage;

  private readonly i18n = inject(NvbPluginI18n);

  /** Where the documentation is kept, in words: the host's label, or "server" / "this browser". */
  readonly storageLabel = computed(
    () => this.storage.label || this.i18n.t(this.browserOnly ? 'docs.storage.browser' : 'docs.storage.server'),
  );

  readonly viewCode = signal<string | null>(null);

  /** The logic of the open view, for the rule columns of the table. */
  readonly graph = computed<IViewLogicGraph>(() => {
    this.revision();
    return analyzeViewLogic(this.structureService.getStructure() ?? {}, {
      externalNames: this.externalNames(),
      // The rule sentences follow the builder's language.
      translate: this.i18n.t,
    });
  });

  /** What the view calls itself, for the page title when the documentation sets none. */
  readonly viewTitle = computed(() => {
    this.revision();
    const structure = this.structureService.getStructure() as unknown as IStructure | null;
    const header = plainText(structure?.header?.label);
    const settings = (structure?.settings ?? {}) as Record<string, unknown>;
    const dialogTitle = plainText(settings['dialogTitle']);
    const firstPage = this.graph().pages[0]?.label;
    return header || dialogTitle || firstPage || this.i18n.t('docs.untitledView');
  });

  /** A storage error in the builder's language; a host's own message as it is. */
  private errorText(error: unknown, fallbackKey: string): string {
    if (error instanceof NgxViewBuilderDocsHttpError) {
      return this.i18n.t(error.operation === 'load' ? 'docs.error.loadStatus' : 'docs.error.saveStatus', { status: error.status });
    }
    return error instanceof Error && error.message ? error.message : this.i18n.t(fallbackKey);
  }

  constructor() {
    this.api.onStructureChanged.add(() => this.scheduleRefresh());
    this.eventService.afterPropertyChanged.add(() => this.scheduleRefresh());
  }

  /** Loads the documentation of the open view, unless it is already the loaded one. */
  ensureLoaded(): void {
    let code = this.resolveViewCode(false);
    const current = this.docs();
    if (!code && current && (this.dirty || this.saveTimer)) {
      // The view lost its code before the first save got through (a host that reloads its
      // own copy of the view, an undo): give it the code back instead of dropping the text.
      code = this.stampViewCode(current.viewCode);
    }
    this.viewCode.set(code);
    if (code === this.loadedCode) {
      return;
    }
    this.loadedCode = code;
    if (!code) {
      this.docs.set(null);
      this.saveState.set('idle');
      return;
    }
    void this.load(code);
  }

  descriptionOf(path: string): string {
    return this.docs()?.elements[path]?.description ?? '';
  }

  setDescription(path: string, html: string): void {
    const key = String(path ?? '').trim();
    if (!key) {
      return;
    }
    const clean = this.clean(html);
    const current = this.ensureDocs();
    const elements = { ...current.elements };
    if (clean) {
      if (elements[key]?.description === clean) {
        return;
      }
      elements[key] = {
        description: clean,
        ...(elements[key]?.rows?.length ? { rows: [...(elements[key].rows as string[])] } : {}),
        updatedAt: new Date().toISOString(),
      };
    } else if (elements[key]) {
      delete elements[key];
    } else {
      return;
    }
    this.commit({ ...current, elements });
  }

  /** The rows a documented element shows under its description, in this order. */
  setRows(path: string, rows: string[]): void {
    const key = String(path ?? '').trim();
    const current = this.docs();
    const entry = current?.elements[key];
    if (!current || !entry) {
      return;
    }
    const next = Array.from(new Set(rows.map((row) => String(row ?? '').trim()).filter(Boolean)));
    if (JSON.stringify(next) === JSON.stringify(entry.rows ?? [])) {
      return;
    }
    const updated = { ...entry, updatedAt: new Date().toISOString() };
    if (next.length > 0) {
      updated.rows = next;
    } else {
      delete updated.rows;
    }
    this.commit({ ...current, elements: { ...current.elements, [key]: updated } });
  }

  rowsOf(path: string): string[] {
    return this.docs()?.elements[path]?.rows ?? [];
  }

  /**
   * Looks up elements' own definitions in the open view as plain JSON, by path: a root
   * element, a panel child (`billing.city`) or a dynamic table column (`lines.qty`). One
   * snapshot serves every lookup made through the returned function.
   */
  definitionLookup(): (path: string) => Record<string, unknown> | null {
    let snapshot: IStructure | null | undefined;
    return (path: string) => {
      if (snapshot === undefined) {
        try {
          snapshot = (this.api.getStructure() as IStructure | null) ?? null;
        } catch {
          snapshot = null;
        }
      }
      const [first, ...rest] = String(path ?? '').split('.');
      let current = (snapshot?.elements?.[first] ?? null) as Record<string, unknown> | null;
      for (const segment of rest) {
        if (!current) {
          return null;
        }
        const template = current['template'] as Record<string, Record<string, unknown>> | undefined;
        const columns = current['columns'] as Array<Record<string, unknown>> | undefined;
        current =
          template?.[segment] ??
          (Array.isArray(columns) ? (columns.find((column) => column?.['name'] === segment) ?? null) : null);
      }
      return current;
    };
  }

  removeDescription(path: string): void {
    this.setDescription(path, '');
  }

  setSummary(html: string): void {
    const current = this.ensureDocs();
    const clean = this.clean(html);
    if ((current.summary ?? '') === clean) {
      return;
    }
    this.commit({ ...current, summary: clean || undefined });
  }

  setTitle(title: string): void {
    const current = this.ensureDocs();
    const clean = String(title ?? '').trim();
    if ((current.title ?? '') === clean) {
      return;
    }
    this.commit({ ...current, title: clean || undefined });
  }

  /** Saves now instead of waiting for typing to stop; also the retry after a failure. */
  async saveNow(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.docs()) {
      return;
    }
    if (this.loadFailedFor && this.loadFailedFor === this.docs()?.viewCode) {
      // Read the stored copy first; the edits made meanwhile are merged over it.
      await this.load(this.loadFailedFor);
      if (this.loadFailedFor) {
        this.saveState.set('error');
        this.saveError.set(this.i18n.t('docs.error.unreadable'));
        return;
      }
    }
    const docs = this.docs() as INgxViewBuilderViewDocs;
    this.saveState.set('saving');
    this.saveError.set('');
    try {
      await resolve(this.storage.save(docs));
      this.dirty = false;
      this.lastSavedAt.set(new Date());
      this.saveState.set('saved');
    } catch (error) {
      this.saveState.set('error');
      this.saveError.set(this.errorText(error, 'docs.error.save'));
    }
  }

  refresh(): void {
    this.revision.update((value) => value + 1);
    this.ensureLoaded();
  }

  // ── Internals ────────────────────────────────────────────────────────────────

  private async load(code: string): Promise<void> {
    const token = ++this.loadToken;
    this.saveState.set('loading');
    this.saveError.set('');
    try {
      const stored = await resolve(this.storage.load(code));
      if (token !== this.loadToken) {
        return;
      }
      this.loadFailedFor = null;
      const loaded = this.normalize(stored, code);
      // Anything typed while the load was on its way wins over the stored copy.
      const local = this.docs();
      this.docs.set(
        this.dirty && local?.viewCode === code
          ? { ...loaded, ...local, elements: { ...loaded.elements, ...local.elements } }
          : loaded,
      );
      this.saveState.set(this.dirty ? 'saving' : 'idle');
      if (this.dirty && !this.saveTimer) {
        this.scheduleSave();
      }
    } catch (error) {
      if (token !== this.loadToken) {
        return;
      }
      this.loadFailedFor = code;
      if (!this.dirty) {
        this.docs.set(this.normalize(null, code));
      }
      this.saveState.set('error');
      this.saveError.set(this.errorText(error, 'docs.error.load'));
    }
  }

  private commit(next: INgxViewBuilderViewDocs): void {
    this.docs.set({ ...next, updatedAt: new Date().toISOString() });
    this.dirty = true;
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveState.set('saving');
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.saveNow();
    }, this.config.saveDelayMs ?? DEFAULT_SAVE_DELAY_MS);
  }

  /** The documentation to write into, creating it (and the view code) on first use. */
  private ensureDocs(): INgxViewBuilderViewDocs {
    const existing = this.docs();
    if (existing) {
      return existing;
    }
    const code = this.resolveViewCode(true) as string;
    this.viewCode.set(code);
    this.loadedCode = code;
    const created = this.normalize(null, code);
    this.docs.set(created);
    return created;
  }

  private resolveViewCode(create: boolean): string | null {
    const structure = this.structureService.getStructure() as unknown as IStructure | null;
    const configured = this.config.viewCode;
    const fromHost = typeof configured === 'function' ? configured(structure) : configured;
    const hostCode = String(fromHost ?? '').trim();
    if (hostCode) {
      return hostCode;
    }
    const settings = (structure?.settings ?? null) as Record<string, unknown> | null;
    const own = String(settings?.['viewCode'] ?? '').trim();
    if (own || !create || !structure) {
      return own || null;
    }
    // A short id written into the view once, so the documentation finds its view again.
    return this.stampViewCode(`view-${randomId()}`);
  }

  /** Writes the code into the open view's settings; returns null when there is no view. */
  private stampViewCode(code: string): string | null {
    const structure = this.structureService.getStructure() as unknown as IStructure | null;
    if (!structure) {
      return null;
    }
    if (!structure.settings) {
      structure.settings = { width: '1182', language: 'en' };
    }
    (structure.settings as Record<string, unknown>)['viewCode'] = code;
    this.api.notifyStructureChanged();
    return code;
  }

  private normalize(value: INgxViewBuilderViewDocs | null | undefined, code: string): INgxViewBuilderViewDocs {
    const elements: INgxViewBuilderViewDocs['elements'] = {};
    Object.entries(value?.elements ?? {}).forEach(([key, entry]) => {
      const description = this.clean(String(entry?.description ?? ''));
      if (key && description) {
        const rows = Array.isArray(entry?.rows) ? entry.rows.map((row) => String(row ?? '')).filter(Boolean) : [];
        elements[key] = {
          description,
          ...(rows.length ? { rows } : {}),
          ...(entry?.updatedAt ? { updatedAt: entry.updatedAt } : {}),
        };
      }
    });
    return {
      format: 'ngx-view-builder-docs',
      version: 1,
      viewCode: code,
      ...(value?.title ? { title: String(value.title) } : {}),
      ...(value?.summary ? { summary: this.clean(String(value.summary)) || undefined } : {}),
      ...(value?.updatedAt ? { updatedAt: value.updatedAt } : {}),
      elements,
    };
  }

  /** Sanitized markup, or '' when nothing but empty paragraphs is left. */
  private clean(html: string): string {
    // The editor marks every block dir="ltr"; that says nothing in a wiki page, so it goes.
    const sanitized = this.markupSecurity
      .sanitizeRichTextHtml(String(html ?? ''))
      .replace(/\s+dir="ltr"/g, '')
      .trim();
    const meaningful = sanitized.replace(/<(?!img\b)[^>]*>/gi, '').replace(/&nbsp;|\s/g, '');
    return meaningful || /<img\b/i.test(sanitized) ? sanitized : '';
  }

  private scheduleRefresh(): void {
    if (this.refreshScheduled) {
      return;
    }
    this.refreshScheduled = true;
    setTimeout(() => {
      this.refreshScheduled = false;
      this.refresh();
    }, 150);
  }

  private externalNames(): string[] {
    try {
      return [
        ...this.api.getRuntimeVariableDefinitions().map((item) => String(item?.name ?? '')),
        ...Object.keys(this.api.getRuntimeVariableContext() ?? {}),
      ].filter(Boolean);
    } catch {
      return [];
    }
  }
}

async function resolve<T>(value: T | Promise<T> | import('rxjs').Observable<T>): Promise<T> {
  return isObservable(value) ? await firstValueFrom(value) : await value;
}

function randomId(): string {
  const bytes = new Uint8Array(6);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    bytes.forEach((_, index) => (bytes[index] = Math.floor(Math.random() * 256)));
  }
  return Array.from(bytes, (byte) => (byte % 36).toString(36)).join('') + Date.now().toString(36).slice(-2);
}
