import { Type } from '@angular/core';
import { Observable } from 'rxjs';
import { ChoiceModel } from './choice.model';

export class PropertyModel {
  type: string;

  label: string;

  hint?: string;

  category: string;

  value?: any;

  section?: string;

  order?: number;

  hidden?: boolean;

  hiddenIf?: string;

  expresionValue?: any;

  applyConditions?: string[];

  /**
   * For `eventActions` properties: the actions render their own control (a row
   * action button, a dropdown item, a card button), so their label, icon and
   * button style are visible to the end user and worth configuring.
   *
   * Left unset, the actions only react to something that already happened (a
   * click on the element itself, a value change, a route event), and their
   * label is nothing more than a name in the builder list.
   */
  actionsRenderAsControls?: boolean;

  triggers?: string[];

  choices?: ChoiceModel[];

  error?: string;

  expression?: string;

  requiredFeaturePacks?: string[];

  requiredCapabilities?: string[];

  requiredPlugins?: string[];

  requiredPluginCapabilities?: string[];

  component?: Type<unknown>;

  loadChoices?: (properties: Record<string, PropertyModel>) => Promise<ChoiceModel[]> | Observable<ChoiceModel[]>;

  constructor(data?: Partial<PropertyModel>) {
    if (data) {
      Object.assign(this, data);
    }
  }

  filterChoices?(value: string): void {
    this.choices = this.choices.filter((item) => item.value != value);
  }

  callHttpClient?(value: string): void {}
}
