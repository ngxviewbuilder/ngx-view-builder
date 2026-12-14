import { get } from 'lodash-es';
import { DataService } from '../../services/data.service';
import { DynamicPanelModel } from './dynamic-panel.model';

/**
 * A panel whose children answer into one object.
 *
 * Works like a `dynamicPanel` with exactly one row: the children are defined in the
 * panel's own `template`, so their names only have to be unique inside this panel (two
 * address panels can both have `city`), and their values live at `<panel>.<child>`, making
 * the panel's value `{ city: ..., street: ... }`. Rows cannot be added or removed.
 */
export class ObjectPanelModel extends DynamicPanelModel {
  constructor(data: Partial<ObjectPanelModel>, dataService?: DataService) {
    super(data, dataService);
    if (!this.value || typeof this.value !== 'object' || Array.isArray(this.value)) {
      this.value = Array.isArray(this.value) && this.value[0] && typeof this.value[0] === 'object'
        ? this.value[0]
        : {};
    }
  }

  /** A data source answer is the object itself, the object at `itemsPath`, or a list's first item. */
  protected override resolveValueFromSource(source: unknown): unknown {
    const configuredPath = String(this.itemsPath ?? '').trim();
    const picked = configuredPath && source && typeof source === 'object'
      ? get(source as Record<string, unknown>, configuredPath)
      : source;
    if (Array.isArray(picked)) {
      return picked[0] && typeof picked[0] === 'object' ? picked[0] : {};
    }
    return picked && typeof picked === 'object' ? picked : {};
  }
}
