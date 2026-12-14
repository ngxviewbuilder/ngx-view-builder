import { Injectable, inject, WritableSignal } from '@angular/core';
import { CURRENT_SCHEMA_VERSION } from '../shared/interfaces/structure-migration.interface';
import { IBaseElement, ISettings, IStructure } from '../shared/interfaces/structure.interface';
import { ColumnModel } from '../shared/models/structure/column.model';
import { RowModel } from '../shared/models/structure/row.model';
import { DataService } from '../shared/services/data.service';
import { EventService } from '../shared/services/event.service';
import { PreviewRendererService } from '../shared/services/preview-renderer.service';
import { StateService } from '../shared/services/state.service';
import { StructureService } from '../shared/services/structure.service';
import { UiTranslationService } from '../shared/services/ui-translation.service';

export interface INvbElementEntry {
  type: string;

  config: Record<string, unknown>;

  /** The container `<nvb-element>` this one is nested in, null at the top level. */
  parent: INvbElementEntry | null;

  /** Set when the element sits inside an `<nvb-tab>`; picks the tab it belongs to. */
  tabValue?: string | null;
}

/**
 * Holds the one synthetic structure that every `<nvb-element>` sharing this injector
 * belongs to.
 *
 * Provided in root *and* on `<nvb-scope>`: an element inside a scope resolves the scope's
 * copy, an element on its own resolves the root one. That is the whole scoping mechanism,
 * there is no parent lookup anywhere.
 *
 * Elements register themselves, the rebuild is deferred to a microtask so that every
 * sibling declared in the same template lands in one structure, which is what makes
 * `visibleIf` between them work at all.
 */
@Injectable({
  providedIn: 'root',
})
export class NvbElementContextService {
  private readonly previewRendererService = inject(PreviewRendererService);

  private readonly structureService = inject(StructureService);

  private readonly dataService = inject(DataService);

  private readonly uiTranslationService = inject(UiTranslationService);

  private readonly eventService = inject(EventService);

  private readonly entries = new Map<INvbElementEntry, WritableSignal<RowModel[]>>();

  private readonly entryNames = new Map<INvbElementEntry, string>();

  private readonly entryRows = new Map<INvbElementEntry, WritableSignal<RowModel[]>>();

  private readonly entryColumns = new Map<INvbElementEntry, ColumnModel | null>();

  private rebuildScheduled = false;

  private pendingData: Record<string, unknown> = {};

  /**
   * Whether the host ever handed data in. Without this a rebuild would push an empty
   * object over whatever the user has typed: an element used on its own, with no
   * `<nvb-scope>` around it, has no host owning its data, and a rebuild happens every time
   * any element in the same context registers or is destroyed.
   */
  private hasHostData = false;

  private language = '';

  private contentTranslations: Record<string, Record<string, string>> | null = null;

  private autoNameCounter = 0;

  /**
   * Registers an element, or re-registers it when its definition changed.
   *
   * `rowsTarget` receives the rows this element should render on the next microtask, and
   * only a top level element ever gets any: a nested one is rendered by the container
   * above it, so its own tag stays empty. Calling this again with the same entry only
   * schedules another rebuild.
   */
  register(entry: INvbElementEntry, rowsTarget: WritableSignal<RowModel[]>): void {
    this.entries.set(entry, rowsTarget);
    this.entryRows.set(entry, rowsTarget);
    this.scheduleRebuild();
  }

  unregister(entry: INvbElementEntry): void {
    this.entryNames.delete(entry);
    this.entryRows.delete(entry);
    this.entryColumns.delete(entry);
    if (!this.entries.delete(entry)) {
      return;
    }
    this.scheduleRebuild();
  }

  /**
   * Replaces the shared data object.
   *
   * `DataService.setData` swaps the whole object without firing a change event, so nothing
   * downstream reacts to it - that is fine inside the runtime, where it is always paired
   * with a `toModel` call that re-runs everything afterwards. Here the host can replace the
   * data at any time, so the three passes `toModel` would have queued are run again by
   * hand. Rebuilding the models instead would work too, but it would throw away element
   * state and focus on every host write.
   */
  setData(data: Record<string, unknown> | null | undefined): void {
    this.hasHostData = true;
    this.pendingData = data && typeof data === 'object' ? { ...data } : {};
    this.dataService.setData({ ...this.pendingData });
    if (this.entries.size === 0) {
      return;
    }
    this.previewRendererService.applyInitialData();
    this.previewRendererService.applyDependencies();
    this.previewRendererService.applyExpressions();
    // setData replaces the object without change events; controls that keep their own
    // copy of the value (a select's shown choice) re-read it on this.
    this.eventService.afterPropertyChanged.fire({
      payload: { elementNameOrPath: '', propertyKey: 'value', value: undefined },
    });
  }

  /**
   * Sets the language for both translation systems at once.
   *
   * They are separate: the UI dictionary covers the strings the library ships with ("Add
   * row", "Select...", validator messages) and lives in `UiTranslationService`, while the
   * labels and placeholders a designer typed are translated by `LocalizationService` from
   * the structure's own `localization.texts`. A language only reaches the second one
   * through the structure, which is why it is stored here and applied on the next build.
   */
  setLanguage(language: string | null | undefined): void {
    const normalized = String(language ?? '').trim();
    if (normalized === this.language) {
      return;
    }
    this.language = normalized;
    if (normalized) {
      this.uiTranslationService.setLanguage(normalized);
    }
    this.scheduleRebuild();
  }

  /** `{ lt: { 'element.country.label': 'Šalis' } }`, keyed the way the builder exports it. */
  setContentTranslations(texts: Record<string, Record<string, string>> | null | undefined): void {
    this.contentTranslations = texts && typeof texts === 'object' ? texts : null;
    this.scheduleRebuild();
  }

  getData(): Record<string, unknown> {
    return this.dataService.getData() ?? {};
  }

  /** The name this entry ended up with in the structure, once it has been built. */
  getName(entry: INvbElementEntry): string {
    return this.entryNames.get(entry) ?? '';
  }

  private scheduleRebuild(): void {
    if (this.rebuildScheduled) {
      return;
    }
    this.rebuildScheduled = true;
    queueMicrotask(() => {
      this.rebuildScheduled = false;
      this.rebuild();
    });
  }

  private rebuild(): void {
    if (this.entries.size === 0) {
      return;
    }
    // Elements check this on init and skip their load lifecycle when it is true. It
    // defaults to true because the builder is the default host, so without this a
    // standalone element would silently behave as if it were sitting in the editor.
    StateService.isEditor.set(false);
    const elements: Record<string, IBaseElement> = {};
    this.entryNames.clear();
    this.entries.forEach((_modelSignal, entry) => {
      const name = this.resolveName(entry, elements);
      this.entryNames.set(entry, name);
      elements[name] = {
        ...(entry.config as unknown as IBaseElement),
        name,
        type: entry.type as IBaseElement['type'],
      };
    });
    const languages = Object.keys(this.contentTranslations ?? {});
    const structure: IStructure = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      // `LocalizationService.applyTranslations` runs inside `toModel` and picks the
      // language from `settings.language`, so this is what makes labels translate.
      settings: (this.language ? { language: this.language } : {}) as ISettings,
      localization: this.contentTranslations
        ? {
            defaultLanguage: this.language || languages[0] || 'en',
            languages,
            texts: this.contentTranslations,
          }
        : undefined,
      // Still no layout in the structure. The nesting of the `<nvb-element>` tags is the
      // layout, and it is built as column models below instead of being routed through
      // `toModel`: a populated `pages` tree makes the renderer treat these elements as a
      // laid out view, and the initial expression pass then resolves against a shape the
      // host never described.
      pages: [{ name: 'nvbScope', rows: [] }] as unknown as IStructure['pages'],
      elements,
    };
    this.previewRendererService.toModel(structure);
    // Same order as the runtime: the structure first, then the data, both before the
    // microtask `toModel` queued for initial values, dependencies and expressions. Only
    // when the host actually owns the data - otherwise the values already in there are
    // the only copy there is, and re-seeding would wipe them on every rebuild.
    if (this.hasHostData) {
      this.dataService.setData({ ...this.pendingData });
    }
    // ...and then run those three again, after that microtask. Inside the runtime the
    // data is already in place when the queued pass fires, because the model carries it.
    // Here the host owns the data and hands it over separately, so the queued pass can
    // run against an empty tree and leave every computed field unset.
    queueMicrotask(() => {
      this.previewRendererService.applyInitialData();
      this.previewRendererService.applyDependencies();
      this.previewRendererService.applyExpressions();
    });
    this.buildColumns();
    this.entryRows.forEach((rowsSignal, entry) => {
      if (entry.parent) {
        // Rendered by the container above it.
        rowsSignal.set([]);
        return;
      }
      const column = this.entryColumns.get(entry) ?? null;
      rowsSignal.set(column ? [new RowModel({ parentIndex: 0, columns: [column] })] : []);
    });
  }

  /**
   * Builds the column tree the containers read, straight from the tag nesting.
   *
   * A container never renders its children itself: it is handed a rows template and calls
   * it with the rows it wants, where it wants them. So the children have to exist as
   * columns before the container decides anything, which is also why nesting cannot work
   * through content projection.
   */
  private buildColumns(): void {
    this.entryColumns.clear();
    const columnFor = (entry: INvbElementEntry): ColumnModel => {
      const plainChildren: ColumnModel[] = [];
      const tabbedChildren = new Map<string, ColumnModel[]>();
      this.entries.forEach((_target, candidate) => {
        if (candidate.parent !== entry) {
          return;
        }
        const childColumn = columnFor(candidate);
        const tabValue = String(candidate.tabValue ?? '').trim();
        if (!tabValue) {
          plainChildren.push(childColumn);
          return;
        }
        const bucket = tabbedChildren.get(tabValue) ?? [];
        bucket.push(childColumn);
        tabbedChildren.set(tabValue, bucket);
      });
      const rows =
        plainChildren.length > 0
          ? [new RowModel({ parentIndex: 0, columns: plainChildren })]
          : [];
      const column = new ColumnModel({
        elementRef: this.entryNames.get(entry) ?? '',
        parentIndex: 0,
        rows,
      });
      if (tabbedChildren.size > 0) {
        // Tabs read `tabRows` and swap `column.rows` to the active tab as the user clicks.
        // Seeding `rows` with the first tab matters: the element only renders content at
        // all when `rows` is non-empty, and the first swap happens after that check.
        const tabRows: Record<string, RowModel[]> = {};
        tabbedChildren.forEach((columns, tabValue) => {
          tabRows[tabValue] = [new RowModel({ parentIndex: 0, columns })];
        });
        column.tabRows = tabRows;
        const firstTab = tabbedChildren.keys().next().value as string;
        column.rows = tabRows[firstTab];
      }
      this.entryColumns.set(entry, column);
      return column;
    };
    this.entries.forEach((_target, entry) => {
      if (!entry.parent) {
        columnFor(entry);
      }
    });
  }

  private resolveName(entry: INvbElementEntry, taken: Record<string, IBaseElement>): string {
    const configured = String(entry.config?.['name'] ?? '').trim();
    if (configured && !taken[configured]) {
      return configured;
    }
    if (configured) {
      console.warn(
        `[NgxViewBuilder] Two elements in the same scope are named "${configured}". The second one was renamed, and any expression pointing at that name will resolve to the first.`,
      );
    }
    let generated = `nvbElement${++this.autoNameCounter}`;
    while (taken[generated]) {
      generated = `nvbElement${++this.autoNameCounter}`;
    }
    return generated;
  }
}
