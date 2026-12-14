import {
  CURRENT_SCHEMA_VERSION,
  IStructureMigration,
  IStructureMigrationOutput,
  IStructureMigrationResult,
  INgxViewBuilderMigrationConfig,
  LEGACY_SCHEMA_VERSION,
} from '../interfaces/structure-migration.interface';
import type { IStructure } from '../interfaces/structure.interface';
import { cloneValue } from '../utils/value-utils';
import { recordStructureMigration } from './structure-migration-notice';

/**
 * Module-level configuration. `BuilderModel` is a plain class the host instantiates
 * with `new BuilderModel()`, outside any injection context, so the migration settings
 * cannot live in DI alone. `provideNgxViewBuilderMigrations()` writes here and
 * `NgxViewBuilderMigrationService` reads the same state.
 */
let migrationConfig: INgxViewBuilderMigrationConfig = {};

export function configureStructureMigrations(config: INgxViewBuilderMigrationConfig): void {
  migrationConfig = { ...migrationConfig, ...config };
}

export function getStructureMigrationConfig(): INgxViewBuilderMigrationConfig {
  return migrationConfig;
}

/** Test helper - drops any host configuration back to the library defaults. */
export function resetStructureMigrationConfig(): void {
  migrationConfig = {};
}

export function readSchemaVersion(structure: unknown): number {
  if (!structure || typeof structure !== 'object') {
    return LEGACY_SCHEMA_VERSION;
  }
  const raw = (structure as { schemaVersion?: unknown }).schemaVersion;
  const parsed = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : LEGACY_SCHEMA_VERSION;
}

function toOutput(value: IStructure | IStructureMigrationOutput): IStructureMigrationOutput {
  return value && typeof value === 'object' && 'structure' in value
    ? (value as IStructureMigrationOutput)
    : { structure: value as IStructure };
}

/**
 * Walks the migration chain from the structure's declared version up to
 * `CURRENT_SCHEMA_VERSION`. Pure: the input is cloned, never mutated.
 */
export function migrateStructure(
  structure: IStructure,
  migrations: IStructureMigration[],
  config: INgxViewBuilderMigrationConfig = {},
  targetVersion: number = CURRENT_SCHEMA_VERSION,
): IStructureMigrationResult {
  const fromVersion = readSchemaVersion(structure);
  const enabled = config.enabled !== false;

  const untouched = (unsupported: boolean): IStructureMigrationResult => ({
    structure,
    fromVersion,
    toVersion: fromVersion,
    migrated: false,
    unsupported,
    warnings: [],
    appliedDescriptions: [],
  });

  if (!enabled) {
    // Opted out: hand the structure over exactly as it arrived. `unsupported` stays
    // false on purpose - it means "written by a newer runtime", not "not migrated" -
    // otherwise opting out would block rendering entirely, which is the opposite of
    // what it is for.
    if (fromVersion !== targetVersion) {
      console.warn(
        `[ngx-view-builder] Structure migrations are disabled and this view declares schema ` +
          `v${fromVersion} against a v${targetVersion} runtime. Rendering it unchanged.`,
      );
    }
    return untouched(false);
  }

  if (fromVersion > targetVersion) {
    // Forward migration is impossible - only a newer runtime knows this shape.
    return untouched(true);
  }

  if (fromVersion === targetVersion) {
    return untouched(false);
  }

  const byVersion = new Map<number, IStructureMigration[]>();
  migrations.forEach((migration) => {
    const bucket = byVersion.get(migration.from) ?? [];
    bucket.push(migration);
    byVersion.set(migration.from, bucket);
  });

  let current = cloneValue(structure) as IStructure;
  let version = fromVersion;
  const warnings: string[] = [];
  const appliedDescriptions: string[] = [];

  while (version < targetVersion) {
    const step = byVersion.get(version);
    if (!step?.length) {
      warnings.push(
        `No structure migration registered for schema version ${version} -> ${version + 1}.`,
      );
      break;
    }
    step.forEach((migration) => {
      const output = toOutput(migration.migrate(current));
      current = output.structure ?? current;
      if (output.warnings?.length) {
        warnings.push(...output.warnings);
      }
      appliedDescriptions.push(migration.description ?? `${migration.from} -> ${migration.from + 1}`);
    });
    version += 1;
  }

  current.schemaVersion = version;

  return {
    structure: current,
    fromVersion,
    toVersion: version,
    migrated: version !== fromVersion,
    unsupported: false,
    warnings,
    appliedDescriptions,
  };
}

/**
 * Applies the configured chain and reports the outcome. Returns the structure the
 * renderer should use, or `null` when the JSON is unsupported and the host asked to
 * refuse rather than render a structure this runtime cannot read.
 */
export function applyStructureMigrations(
  structure: IStructure,
  migrations: IStructureMigration[],
  config: INgxViewBuilderMigrationConfig,
  targetVersion: number = CURRENT_SCHEMA_VERSION,
): { structure: IStructure | null; result: IStructureMigrationResult } {
  const result = migrateStructure(structure, migrations, config, targetVersion);

  if (result.unsupported) {
    const message =
      `[ngx-view-builder] This view declares schema version ${result.fromVersion}, but the ` +
      `installed runtime supports up to ${targetVersion}. Update ngx-view-builder to open it.`;
    recordStructureMigration(result);
    if ((config.onUnsupported ?? 'error') === 'error') {
      console.error(message);
      return { structure: null, result };
    }
    console.warn(`${message} Rendering as-is.`);
    return { structure: result.structure, result };
  }

  result.warnings.forEach((warning) => console.warn(`[ngx-view-builder] ${warning}`));

  if (result.migrated) {
    recordStructureMigration(result);
    config.onMigrated?.(result);
  }

  return { structure: result.structure, result };
}
