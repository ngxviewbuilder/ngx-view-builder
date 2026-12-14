import { Injectable } from '@angular/core';
import {
  CURRENT_SCHEMA_VERSION,
  IStructureMigration,
  IStructureMigrationResult,
  INgxViewBuilderMigrationConfig,
} from '../interfaces/structure-migration.interface';
import type { IStructure } from '../interfaces/structure.interface';
import { BUILT_IN_STRUCTURE_MIGRATIONS } from '../migrations/structure-migrations';
import {
  applyStructureMigrations,
  getStructureMigrationConfig,
  migrateStructure,
  readSchemaVersion,
} from '../migrations/migrate-structure';
import { normalizeObjectPanelTemplates } from '../utils/object-panel-template';

/**
 * Injectable facade over the structure migration chain.
 *
 * The chain itself is a set of pure functions because `BuilderModel` runs outside
 * the injector; this service is for hosts that would rather inject something than
 * import functions, and for inspecting a structure without loading it.
 */
@Injectable({
  providedIn: 'root',
})
export class StructureMigrationService {
  readonly currentVersion = CURRENT_SCHEMA_VERSION;

  get config(): INgxViewBuilderMigrationConfig {
    return getStructureMigrationConfig();
  }

  get migrations(): IStructureMigration[] {
    return [...BUILT_IN_STRUCTURE_MIGRATIONS, ...(this.config.migrations ?? [])];
  }

  /** Version declared by the structure, or the legacy fallback when absent. */
  versionOf(structure: unknown): number {
    return readSchemaVersion(structure);
  }

  needsMigration(structure: unknown): boolean {
    return this.versionOf(structure) !== CURRENT_SCHEMA_VERSION;
  }

  /** Runs the chain and reports what happened, without any logging or side effects. */
  inspect(structure: IStructure): IStructureMigrationResult {
    return migrateStructure(structure, this.migrations, this.config);
  }

  /**
   * Runs the chain the way the renderer does: honours the host configuration, logs
   * warnings, fires `onMigrated`. Returns `null` when the structure was written by a
   * newer runtime and the host chose to refuse it.
   */
  migrate(structure: IStructure): IStructure | null {
    const migrated = applyStructureMigrations(structure, this.migrations, this.config).structure;

    // Not a versioned migration: puts object panel children a designer or an agent left in
    // the wrong map back into the panel's template. Returns the input when nothing moved.
    return migrated ? normalizeObjectPanelTemplates(migrated) : migrated;
  }
}
