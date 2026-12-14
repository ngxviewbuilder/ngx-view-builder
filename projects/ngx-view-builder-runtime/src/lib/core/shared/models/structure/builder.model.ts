import { signal } from '@angular/core';
import { IStructure } from '../../interfaces/structure.interface';
import {
  CURRENT_SCHEMA_VERSION,
  IStructureMigrationResult,
} from '../../interfaces/structure-migration.interface';
import {
  applyStructureMigrations,
  getStructureMigrationConfig,
} from '../../migrations/migrate-structure';
import { BUILT_IN_STRUCTURE_MIGRATIONS } from '../../migrations/structure-migrations';
import { cloneValue } from '../../utils/value-utils';
import { normalizeObjectPanelTemplates } from '../../utils/object-panel-template';

export class BuilderModel {
  /**
   * Goes up on every `setJson`, so a builder that is already on screen can tell a view
   * was loaded into the model after it started (a view fetched over HTTP, say).
   */
  readonly revision = signal(0);

  private _structureJson: IStructure = null;

  private _sourceJson: IStructure = null;

  private _migrationResult: IStructureMigrationResult = null;

  private _schemaBlocked = false;

  private _dataJson: Record<string, any> = null;

  private _defaultStructure: IStructure = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    pages: [
      {
        name: 'page1',
        rows: [],
      },
    ],
    header: null,
    elements: {
      page1: {
        name: 'page1',
        label: 'Page 1',
        type: 'page',
      },
    },
    settings: {
      width: '1182',
      widthUnit: 'px',
      language: 'en',
      renderMode: 'page',
      dialogWidth: '720px',
      dialogWidthUnit: 'px',
      dialogFontSize: '14px',
      dialogMaxWidth: '96%',
      dialogMaxHeight: '90vh',
      dialogPadding: '16px',
      dialogShowCloseButton: true,
      dialogCloseEvents: [],
      pageNavigationPosition: 'top',
      stepperPosition: 'top',
      actionButtonsPosition: 'top',
      showValidateButton: true,
      showSubmitButton: true,
      showValidationIssuesModal: false,
    },
    localization: {
      defaultLanguage: 'en',
      languages: ['en'],
      texts: {},
    },
  };

  /**
   * @param json Optional view to load right away, as a JSON string or an already parsed
   * structure. Same as calling `setJson` afterwards, migration included.
   */
  constructor(json?: string | IStructure | null) {
    this._structureJson = cloneValue(this._defaultStructure);
    if (json !== undefined && json !== null) {
      this.applyJson(typeof json === 'string' ? json : JSON.stringify(json));
    }
  }

  setJson(json: string): void {
    this.applyJson(json);
    this.revision.update((value) => value + 1);
  }

  private applyJson(json: string): void {
    const source = String(json ?? '').trim();
    this._sourceJson = null;
    this._migrationResult = null;
    this._schemaBlocked = false;
    if (!source) {
      this._structureJson = cloneValue(this._defaultStructure);
      return;
    }

    try {
      const parsed = JSON.parse(source) as unknown;

      const migrated =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? this.migrateStructureJson(parsed as IStructure)
          : null;

      if (this._schemaBlocked) {
        // The structure declares a schema this runtime cannot read. It must not
        // render, but it must also survive: `getJson()` is what a host persists on
        // save, so handing back the blank default here would let one save wipe the
        // user's stored view. Keep the input verbatim instead - unrendered, intact.
        this._structureJson = parsed as IStructure;
        return;
      }

      const normalized = migrated ? this.normalizeStructure(migrated) : null;
      this._structureJson = normalized ?? cloneValue(this._defaultStructure);
    } catch (error) {
      console.error(error);
      this._structureJson = cloneValue(this._defaultStructure);
    }
  }

  getJson(): IStructure {
    return this._structureJson || this._defaultStructure;
  }

  /**
   * True when the loaded structure declares a newer schema version than this runtime
   * supports and the host chose to refuse it. The structure is held unchanged and is
   * not rendered; upgrade the library to open it.
   */
  isSchemaBlocked(): boolean {
    return this._schemaBlocked;
  }

  /**
   * The structure exactly as the host supplied it, before migration. Null when
   * nothing was migrated. Use this if you want to keep the stored view untouched
   * instead of persisting the migrated shape.
   */
  getSourceJson(): IStructure | null {
    return this._sourceJson;
  }

  /** Details of the migration applied on the last `setJson`, if any. */
  getMigrationResult(): IStructureMigrationResult | null {
    return this._migrationResult;
  }

  /**
   * Runs the structure through the migration chain. Returns null when the structure
   * was written by a newer runtime and the host chose to refuse it; `_schemaBlocked`
   * then tells `setJson` to keep the input rather than substitute a default.
   */
  private migrateStructureJson(structure: IStructure): IStructure | null {
    const config = getStructureMigrationConfig();
    const migrations = [...BUILT_IN_STRUCTURE_MIGRATIONS, ...(config.migrations ?? [])];
    const { structure: migrated, result } = applyStructureMigrations(
      structure,
      migrations,
      config,
    );
    this._migrationResult = result;
    this._schemaBlocked = result.unsupported && migrated === null;
    if (result.migrated || result.unsupported) {
      this._sourceJson = structure;
    }
    // Object panel children left in the wrong map go back into the panel's template.
    return migrated ? normalizeObjectPanelTemplates(migrated) : migrated;
  }

  setDataJson(json: string): void {
    const source = String(json ?? '').trim();
    if (!source) {
      this._dataJson = {};
      return;
    }
    try {
      this._dataJson = JSON.parse(source) as Record<string, any>;
    } catch (error) {
      console.error(error);
      this._dataJson = {};
    }
  }

  getDataJson(): Record<string, any> {
    return this._dataJson;
  }

  private normalizeStructure(value: unknown): IStructure | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    // Already migrated by `setJson`. Migration runs first on purpose: migrations are
    // written against the shape the structure was stored in, not against the defaults
    // this method fills in below.
    const candidate = value as Partial<IStructure>;
    const pages = Array.isArray(candidate.pages) ? candidate.pages : [];
    if (pages.length === 0) {
      return null;
    }

    const normalizedPages = pages
      .map((page, index) => {
        if (!page || typeof page !== 'object') {
          return null;
        }
        const rawPage = page as unknown as Record<string, unknown>;
        const fallbackName = `page${index + 1}`;
        const rawName = String(rawPage['name'] ?? '').trim();
        return {
          ...rawPage,
          name: rawName || fallbackName,
          rows: Array.isArray(rawPage['rows'])
            ? (rawPage['rows'] as IStructure['pages'][number]['rows'])
            : [],
        } as IStructure['pages'][number];
      })
      .filter((page): page is IStructure['pages'][number] => page !== null);

    if (normalizedPages.length === 0) {
      return null;
    }

    const normalizedElements =
      candidate.elements &&
      typeof candidate.elements === 'object' &&
      !Array.isArray(candidate.elements)
        ? ({ ...(candidate.elements as IStructure['elements']) } as IStructure['elements'])
        : ({} as IStructure['elements']);

    normalizedPages.forEach((page, index) => {
      const fallbackLabel = `Page ${index + 1}`;
      const existing = normalizedElements[page.name];
      if (!existing || typeof existing !== 'object') {
        normalizedElements[page.name] = {
          name: page.name,
          label: fallbackLabel,
          type: 'page',
        };
        return;
      }
      const existingName = String(existing.name ?? '').trim();
      const existingLabel = String(existing.label ?? '').trim();
      normalizedElements[page.name] = {
        ...existing,
        name: existingName || page.name,
        label: existingLabel || fallbackLabel,
        type: 'page',
      };
    });

    const defaultSettings = cloneValue(this._defaultStructure.settings);
    const normalizedSettings =
      candidate.settings &&
      typeof candidate.settings === 'object' &&
      !Array.isArray(candidate.settings)
        ? ({
            ...defaultSettings,
            ...(candidate.settings as IStructure['settings']),
          } as IStructure['settings'])
        : defaultSettings;

    const defaultLocalization = cloneValue(this._defaultStructure.localization);
    const normalizedLocalization =
      candidate.localization &&
      typeof candidate.localization === 'object' &&
      !Array.isArray(candidate.localization)
        ? ({
            ...defaultLocalization,
            ...(candidate.localization as IStructure['localization']),
          } as IStructure['localization'])
        : defaultLocalization;

    return {
      ...(candidate as IStructure),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      pages: normalizedPages,
      elements: normalizedElements,
      settings: normalizedSettings,
      localization: normalizedLocalization,
      dataSources: Array.isArray(candidate.dataSources) ? candidate.dataSources : [],
    };
  }
}
