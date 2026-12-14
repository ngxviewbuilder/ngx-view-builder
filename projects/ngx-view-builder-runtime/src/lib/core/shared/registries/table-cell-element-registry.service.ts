import { Injectable } from '@angular/core';
import { EventEmitter } from '../events/event-emitter';

/** An element type offered for a table column of type `element`. */
export interface ITableCellElementType {
  /** Element type code, e.g. `select` or a custom `myRatingWidget`. */
  type: string;

  /** Text shown in the column's "Cell element" picker. */
  label: string;

  /** Sort weight inside the picker. Built-ins use multiples of 100. */
  order?: number;
}

/**
 * Element types a table cell can host out of the box. Deliberately limited to
 * controls that read well inside a row: no containers, and nothing that needs
 * more room than a cell gives it.
 */
export const BUILT_IN_TABLE_CELL_ELEMENT_TYPES: ITableCellElementType[] = [
  { type: 'text', label: 'Text input', order: 100 },
  { type: 'textarea', label: 'Textarea', order: 200 },
  { type: 'number', label: 'Number', order: 300 },
  { type: 'numberStepper', label: 'Number stepper', order: 400 },
  { type: 'phoneInput', label: 'Phone input', order: 500 },
  { type: 'select', label: 'Select', order: 600 },
  { type: 'multiSelect', label: 'Multi select', order: 700 },
  { type: 'selectButton', label: 'Select button', order: 800 },
  { type: 'radio', label: 'Radio', order: 900 },
  { type: 'checkbox', label: 'Checkbox group', order: 1000 },
  { type: 'singleCheckbox', label: 'Single checkbox', order: 1100 },
  { type: 'toggleSwitch', label: 'Toggle switch', order: 1200 },
  { type: 'slider', label: 'Slider', order: 1300 },
  { type: 'datepicker', label: 'Date picker', order: 1400 },
  { type: 'dateRange', label: 'Date range', order: 1500 },
  { type: 'timePicker', label: 'Time picker', order: 1600 },
  { type: 'button', label: 'Button', order: 1700 },
  { type: 'badge', label: 'Badge', order: 1800 },
  { type: 'image', label: 'Image', order: 1900 },
  { type: 'progressBar', label: 'Progress bar', order: 2000 },
  { type: 'fileUpload', label: 'File upload', order: 2100 },
  { type: 'customHtml', label: 'Custom HTML', order: 2200 },
  { type: 'richTextViewer', label: 'HTML viewer', order: 2300 },
];

/**
 * The list of element types a table column can host in its cells.
 *
 * Hosts extend it either by registering a custom element with
 * `allowInTableCell: true`, or directly through
 * `ngxViewBuilderApi.registerTableCellElementType(...)` - useful to expose a
 * component registered elsewhere, or to bring back a built-in type that is not
 * offered by default.
 */
@Injectable({
  providedIn: 'root',
})
export class TableCellElementRegistryService {
  private readonly registeredTypes = new Map<string, ITableCellElementType>();

  readonly onRegistryChanged = new EventEmitter<void>();

  register(entry: ITableCellElementType | string): void {
    if (!this.registerInternal(entry)) {
      return;
    }
    this.onRegistryChanged.fire(undefined);
  }

  registerMany(entries: Array<ITableCellElementType | string>): void {
    if (!Array.isArray(entries) || entries.length === 0) {
      return;
    }
    let changed = false;
    entries.forEach((entry) => {
      changed = this.registerInternal(entry) || changed;
    });
    if (changed) {
      this.onRegistryChanged.fire(undefined);
    }
  }

  remove(type: string): void {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType || !this.registeredTypes.delete(normalizedType)) {
      return;
    }
    this.onRegistryChanged.fire(undefined);
  }

  reset(): void {
    if (this.registeredTypes.size === 0) {
      return;
    }
    this.registeredTypes.clear();
    this.onRegistryChanged.fire(undefined);
  }

  /** Built-in types plus everything the host registered, ordered for the picker. */
  getTypes(): ITableCellElementType[] {
    const merged = new Map<string, ITableCellElementType>();
    BUILT_IN_TABLE_CELL_ELEMENT_TYPES.forEach((entry) => {
      merged.set(entry.type, { ...entry });
    });
    this.registeredTypes.forEach((entry, type) => {
      const builtIn = merged.get(type);
      merged.set(type, {
        ...entry,
        order: entry.order ?? builtIn?.order ?? 10000,
      });
    });
    return Array.from(merged.values()).sort((left, right) => {
      const orderDifference = (left.order ?? 0) - (right.order ?? 0);
      return orderDifference !== 0 ? orderDifference : left.label.localeCompare(right.label);
    });
  }

  supports(type: string): boolean {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType) {
      return false;
    }
    return this.getTypes().some((entry) => entry.type === normalizedType);
  }

  private registerInternal(entry: ITableCellElementType | string): boolean {
    const normalized = this.normalizeEntry(entry);
    if (!normalized) {
      return false;
    }
    const current = this.registeredTypes.get(normalized.type);
    if (
      current &&
      current.label === normalized.label &&
      (current.order ?? null) === (normalized.order ?? null)
    ) {
      return false;
    }
    this.registeredTypes.set(normalized.type, normalized);
    return true;
  }

  private normalizeEntry(entry: ITableCellElementType | string): ITableCellElementType | null {
    if (typeof entry === 'string') {
      const type = entry.trim();
      return type ? { type, label: type } : null;
    }
    const type = String(entry?.type ?? '').trim();
    if (!type) {
      return null;
    }
    const order = Number(entry?.order);
    return {
      type,
      label: String(entry?.label ?? '').trim() || type,
      order: Number.isFinite(order) ? order : undefined,
    };
  }
}
