import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { RouterOutletModel } from '../../models/elements/router-outlet.model';
import { ElementActionService } from '../../services/element-action.service';
import { StateService } from '../../services/state.service';

import { createElementTestId } from '../../utils/element-test-id';
/**
 * Renders the host application's `<router-outlet>` inside a view, so routed components appear
 * in place of this element. In the builder the outlet is replaced by a placeholder  routing
 * belongs to the running app, and an active outlet there would fight the editor's own router.
 */
@Component({
  selector: 'router-outlet-element',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, RouterOutlet, UiTranslatePipe],
  templateUrl: './router-outlet-element.html',
  styleUrl: './router-outlet-element.scss',
})
export class RouterOutletElement {
  model = input.required<RouterOutletModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-router-outlet', 'router-outlet');

  private readonly elementActionService = inject(ElementActionService);

  readonly isEditor = StateService.isEditor();

  /** Empty name means the primary outlet, matching a bare `<router-outlet>`. */
  outletName(): string | null {
    const name = String(this.model()?.outletName ?? '').trim();
    return name.length > 0 ? name : null;
  }

  onActivate(component: unknown): void {
    void this.runOutletActions('activateEvents', component);
  }

  onDeactivate(component: unknown): void {
    void this.runOutletActions('deactivateEvents', component);
  }

  onAttach(component: unknown): void {
    void this.runOutletActions('attachEvents', component);
  }

  onDetach(component: unknown): void {
    void this.runOutletActions('detachEvents', component);
  }

  private async runOutletActions(
    key: 'activateEvents' | 'deactivateEvents' | 'attachEvents' | 'detachEvents',
    component: unknown,
  ): Promise<void> {
    const model = this.model();
    const actions = Array.isArray(model?.[key]) ? model[key] : [];
    if (actions.length === 0) {
      return;
    }
    await this.elementActionService.runActions(model, actions, 'click', {
      element: model,
      outletName: this.outletName(),
      // Routed component instance, so an action can read what the router put in the outlet.
      component,
    });
  }
}
