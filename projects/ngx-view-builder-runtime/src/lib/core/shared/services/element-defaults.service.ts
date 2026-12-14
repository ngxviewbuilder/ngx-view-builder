import { Injectable } from '@angular/core';
import { isEqual } from 'lodash-es';
import { cloneValue, isPlainRecord } from '../utils/value-utils';

/**
 * Wildcard key: a patch stored under it applies to every element type, and is
 * merged *under* the type specific patch, so a type entry always wins.
 */
export const NGX_VIEW_BUILDER_ANY_ELEMENT_TYPE = '*';

/**
 * Host supplied defaults for freshly created element models, keyed by element
 * type (`select`, `text`, ...) or by `*` for every type.
 *
 * They are applied in ModelService.createModel and only fill in keys the saved
 * structure does not carry itself, so an author edited value always wins over a
 * host default, and a host default always wins over the model class field
 * default it replaces.
 */
export type INgxViewBuilderElementDefaults = Record<string, Record<string, unknown>>;

@Injectable({
  providedIn: 'root',
})
export class ElementDefaultsService {
  private defaultsByType = new Map<string, Record<string, unknown>>();

  private revision = 0;

  /**
   * Stores the defaults and returns the element types the call actually changed
   * (empty when the payload matched what was already stored).
   */
  set(defaults: INgxViewBuilderElementDefaults | null | undefined, merge = true): string[] {
    const normalized = this.normalizeDefaults(defaults);
    const changedTypes = new Set<string>();

    if (!merge) {
      this.defaultsByType.forEach((_patch, type) => {
        if (!normalized[type]) {
          changedTypes.add(type);
        }
      });
      this.defaultsByType.clear();
    }

    Object.entries(normalized).forEach(([type, patch]) => {
      if (this.applyTypePatch(type, patch, merge)) {
        changedTypes.add(type);
      }
    });

    if (changedTypes.size > 0) {
      this.revision += 1;
    }

    return Array.from(changedTypes);
  }

  setForType(type: string, patch: Record<string, unknown> | null | undefined, merge = true): boolean {
    const normalizedType = this.normalizeType(type);

    if (!normalizedType || !isPlainRecord(patch)) {
      return false;
    }

    const changed = this.applyTypePatch(normalizedType, cloneValue(patch), merge);

    if (changed) {
      this.revision += 1;
    }

    return changed;
  }

  /** Every stored patch, cloned - safe for the host to keep or mutate. */
  getAll(): INgxViewBuilderElementDefaults {
    const result: INgxViewBuilderElementDefaults = {};

    this.defaultsByType.forEach((patch, type) => {
      result[type] = cloneValue(patch);
    });

    return result;
  }

  /**
   * The patch that applies to `type`: the wildcard entry with the type entry
   * layered on top. Always cloned, so two models never share one options array.
   */
  getForType(type: string): Record<string, unknown> | null {
    if (this.defaultsByType.size === 0) {
      return null;
    }

    const normalizedType = this.normalizeType(type);
    const wildcard = this.defaultsByType.get(NGX_VIEW_BUILDER_ANY_ELEMENT_TYPE);
    const typePatch = normalizedType ? this.defaultsByType.get(normalizedType) : undefined;

    if (!wildcard && !typePatch) {
      return null;
    }

    const merged = {
      ...(wildcard ?? {}),
      ...(typePatch ?? {}),
    };

    return Object.keys(merged).length > 0 ? cloneValue(merged) : null;
  }

  /** Removes one type's defaults, or all of them when no type is given. */
  clear(type?: string | null): string[] {
    if (type === undefined || type === null || String(type).trim().length === 0) {
      const clearedTypes = Array.from(this.defaultsByType.keys());
      this.defaultsByType.clear();

      if (clearedTypes.length > 0) {
        this.revision += 1;
      }

      return clearedTypes;
    }

    const normalizedType = this.normalizeType(type);

    if (!normalizedType || !this.defaultsByType.has(normalizedType)) {
      return [];
    }

    this.defaultsByType.delete(normalizedType);
    this.revision += 1;

    return [normalizedType];
  }

  hasAny(): boolean {
    return this.defaultsByType.size > 0;
  }

  /** Bumped on every effective change - lets consumers cache derived state. */
  getRevision(): number {
    return this.revision;
  }

  private applyTypePatch(type: string, patch: Record<string, unknown>, merge: boolean): boolean {
    const previous = this.defaultsByType.get(type);
    const next = merge && previous ? { ...previous, ...patch } : { ...patch };

    if (Object.keys(next).length === 0) {
      if (!previous) {
        return false;
      }

      this.defaultsByType.delete(type);

      return true;
    }

    if (previous && isEqual(previous, next)) {
      return false;
    }

    this.defaultsByType.set(type, next);

    return true;
  }

  private normalizeDefaults(
    defaults: INgxViewBuilderElementDefaults | null | undefined,
  ): INgxViewBuilderElementDefaults {
    if (!isPlainRecord(defaults)) {
      return {};
    }

    const normalized: INgxViewBuilderElementDefaults = {};

    Object.entries(defaults).forEach(([type, patch]) => {
      const normalizedType = this.normalizeType(type);

      if (!normalizedType || !isPlainRecord(patch)) {
        return;
      }

      normalized[normalizedType] = cloneValue(patch);
    });

    return normalized;
  }

  private normalizeType(type: unknown): string {
    return String(type ?? '').trim();
  }
}
