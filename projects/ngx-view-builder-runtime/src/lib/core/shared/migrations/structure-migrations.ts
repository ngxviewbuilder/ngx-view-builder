import type { IStructureMigration } from '../interfaces/structure-migration.interface';

/**
 * Built-in migration chain, ordered by `from`. Each entry moves a structure one
 * version forward, so N versions need N-1 migrations and they compose: a v2 JSON
 * loaded by a v4 runtime runs 2->3 and then 3->4.
 *
 * Empty on purpose. Version 1 is the first published format, so there is nothing
 * older for a structure to arrive as. The first entry lands together with the first
 * breaking change to the structure JSON.
 *
 * Rules:
 * - Once released, a migration is never edited. Structures that already passed
 *   through it are stored in its output shape; fixing it retroactively creates two
 *   incompatible truths. Correct it with a further migration instead.
 * - A migration must not reach forward. `2 -> 3` only has to turn any valid v2 into
 *   a valid v3; it knows nothing about v4.
 * - Rename and reshape named fields only. Never rebuild a structure from the current
 *   interface and never drop keys just because today's types do not declare them -
 *   host applications keep custom properties and custom element types in there.
 * - Keep them pure. `migrateStructure` clones the input before handing it over, so
 *   mutating the argument is safe, but returning a fresh object is clearer.
 *
 * A migration looks like this:
 *
 * ```ts
 * {
 *   from: 1,
 *   description: 'columnConfig -> cellConfig',
 *   migrate: (structure) => {
 *     Object.values(structure.elements ?? {}).forEach((element) => {
 *       if (element && 'columnConfig' in element) {
 *         element['cellConfig'] = element['columnConfig'];
 *         delete element['columnConfig'];
 *       }
 *     });
 *     return structure;
 *   },
 * }
 * ```
 *
 * Raise `CURRENT_SCHEMA_VERSION` in the same change. If the renamed field can also
 * appear on nested elements, walk `template` maps and `columns` arrays as well.
 */
export const BUILT_IN_STRUCTURE_MIGRATIONS: IStructureMigration[] = [];
