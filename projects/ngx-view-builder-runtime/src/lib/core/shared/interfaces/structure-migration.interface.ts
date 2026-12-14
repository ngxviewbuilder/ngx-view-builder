import type { IStructure } from './structure.interface';

/**
 * Schema version the current runtime speaks. Bump by one whenever a change to the
 * structure JSON is not backward compatible: a renamed or removed field, a changed
 * field type, a reshaped node, or a changed meaning of an existing default.
 *
 * Adding a new optional field or a new element type is NOT a bump - old JSON still
 * renders correctly under the new runtime.
 *
 * Every bump must ship with a matching migration in `BUILT_IN_STRUCTURE_MIGRATIONS`.
 */
export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Version assumed for structures saved before `schemaVersion` existed. This fallback
 * has to stay forever - JSON already stored by users carries no version field.
 */
export const LEGACY_SCHEMA_VERSION = 1;

export interface IStructureMigrationOutput {
  structure: IStructure;

  /** Surfaced to the host so it can tell the user what changed and what to re-check. */
  warnings?: string[];
}

export interface IStructureMigration {
  /** Version this migration reads. It always produces `from + 1`. */
  from: number;

  /** Shown in logs and in the migration result, e.g. "columnConfig -> cellConfig". */
  description?: string;

  migrate(structure: IStructure): IStructure | IStructureMigrationOutput;
}

export interface IStructureMigrationResult {
  structure: IStructure;

  fromVersion: number;

  toVersion: number;

  /** False when the structure already matched the current version. */
  migrated: boolean;

  /** True when the JSON was written by a newer runtime than this one. */
  unsupported: boolean;

  warnings: string[];

  appliedDescriptions: string[];
}

export type NgxViewBuilderUnsupportedSchemaAction = 'error' | 'renderAsIs';

export interface INgxViewBuilderMigrationConfig {
  /**
   * Default true. When false the structure is handed to the renderer exactly as it
   * arrived - use this only when the host runs its own migration pipeline before
   * passing the JSON in. A stale structure will not render correctly.
   */
  enabled?: boolean;

  /**
   * What to do when the JSON declares a newer version than this runtime knows.
   * Migrating forward is impossible, so the honest options are to refuse ('error',
   * the default) or to try anyway ('renderAsIs').
   */
  onUnsupported?: NgxViewBuilderUnsupportedSchemaAction;

  /** Called once per migrated structure - useful for host-side audit logging. */
  onMigrated?: (result: IStructureMigrationResult) => void;

  /** Host migrations for custom fields, merged with the built-in ones. */
  migrations?: IStructureMigration[];
}
