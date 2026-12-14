import { IElementActionConfig } from '../../interfaces/element/element-action.interface';
import { ElementBaseModel } from '../structure/element-base.model';

/**
 * Hosts the host application's router inside a view, so routed components render in place of
 * this element. The wrapper always fills its slot, because routed content sizes itself against it.
 */
export class RouterOutletModel extends ElementBaseModel {
  /**
   * Angular named outlet. Left empty the element renders the primary outlet, which is what a
   * plain `<router-outlet>` does  a name is only applied when one is set.
   */
  outletName?: string;

  /** Runs when the router activates a component in this outlet. */
  activateEvents?: IElementActionConfig[] = [];

  /** Runs when the routed component is destroyed. */
  deactivateEvents?: IElementActionConfig[] = [];

  /** Runs when a detached route is re-attached (RouteReuseStrategy). */
  attachEvents?: IElementActionConfig[] = [];

  /** Runs when the route is detached and stored for later reuse. */
  detachEvents?: IElementActionConfig[] = [];

  constructor(data?: Partial<RouterOutletModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.outletName = String(this.outletName ?? '').trim();
    for (const key of [
      'activateEvents',
      'deactivateEvents',
      'attachEvents',
      'detachEvents',
    ] as const) {
      if (!Array.isArray(this[key])) {
        this[key] = [];
      }
    }
  }
}
