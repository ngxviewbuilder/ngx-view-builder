import { signal } from '@angular/core';
import type { IStructureMigrationResult } from '../interfaces/structure-migration.interface';

/**
 * The most recent migration applied to a loaded structure, or null when the last
 * structure needed none.
 *
 * Module-level rather than a service, for the same reason the migration config is:
 * `BuilderModel` migrates outside any injection context. The builder reads this to
 * show a notice; the runtime ignores it - an end user filling in a form has nothing
 * to decide about the schema.
 */
const lastMigration = signal<IStructureMigrationResult | null>(null);

export const lastStructureMigration = lastMigration.asReadonly();

export function recordStructureMigration(result: IStructureMigrationResult | null): void {
  lastMigration.set(result);
}

export function clearStructureMigrationNotice(): void {
  lastMigration.set(null);
}
