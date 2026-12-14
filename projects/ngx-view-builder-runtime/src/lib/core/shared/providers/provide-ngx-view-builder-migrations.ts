import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import type { INgxViewBuilderMigrationConfig } from '../interfaces/structure-migration.interface';
import { configureStructureMigrations } from '../migrations/migrate-structure';

/**
 * Configures how the host application handles structure JSON written by an older
 * version of ngx-view-builder.
 *
 * Migration is on by default and needs no configuration - old views simply keep
 * working after an upgrade. Reach for this provider to register migrations for your
 * own custom fields, to log what gets migrated, or to opt out entirely.
 *
 * ```ts
 * provideNgxViewBuilderMigrations({
 *   onMigrated: (result) =>
 *     logger.info(`view migrated ${result.fromVersion} -> ${result.toVersion}`),
 * })
 * ```
 *
 * Note that `enabled: false` is only correct when the host migrates the JSON itself
 * before handing it over. The library then renders whatever it is given, which for a
 * stale structure means missing or misconfigured elements.
 *
 * The library never writes to the host's storage. A migrated structure lives in
 * memory for as long as the view is open; it is persisted only if the host saves the
 * result of `BuilderModel.getJson()`. Use `BuilderModel.getSourceJson()` to get the
 * original, pre-migration structure back.
 */
export function provideNgxViewBuilderMigrations(
  config: INgxViewBuilderMigrationConfig = {},
): EnvironmentProviders {
  // Module-level rather than a DI token: BuilderModel is constructed by hosts with
  // `new BuilderModel()`, outside any injection context, and it needs this config.
  configureStructureMigrations(config);
  return makeEnvironmentProviders([]);
}
