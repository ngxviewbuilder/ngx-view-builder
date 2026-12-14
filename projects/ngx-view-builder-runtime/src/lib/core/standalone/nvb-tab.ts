import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Assigns the `<nvb-element>` tags inside it to one tab of the surrounding tabs element.
 *
 * Tabs keep their children per tab value in `column.tabRows`, and swap `column.rows` to
 * the active tab's set as the user switches. A single content slot cannot express that,
 * so the tab a child belongs to has to be declared:
 *
 * ```html
 * <nvb-element type="tabs" [config]="tabsConfig">
 *   <nvb-tab value="details">
 *     <nvb-element type="text" [config]="{ name: 'title' }" />
 *   </nvb-tab>
 *   <nvb-tab value="pricing">
 *     <nvb-element type="number" [config]="{ name: 'price' }" />
 *   </nvb-tab>
 * </nvb-element>
 * ```
 *
 * Like a nested element, it renders nothing itself: the tabs element decides what is on
 * screen.
 */
@Component({
  selector: 'nvb-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class NvbTab {
  /** Must match the `value` of one of the tabs in the parent element's config. */
  value = input.required<string>();
}
