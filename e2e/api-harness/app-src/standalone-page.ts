import { Component, signal } from '@angular/core';
import { NvbElement, NvbScope, NvbIcon } from '@ngxviewbuilder/runtime';
@Component({
  selector: 'app-standalone',
  imports: [NvbScope, NvbElement, NvbIcon],
  template: `
    <nvb-scope [(data)]="form">
      <nvb-element type="select" [config]="countryConfig" (valueChange)="changes.push($event)" />
      <nvb-element type="text" [config]="vatConfig" />
      <nvb-element type="text" [config]="vat2Config" />
      <nvb-element type="text" [config]="nameConfig" />
      <nvb-element type="text" [config]="grossConfig" />
      <nvb-element type="button" [config]="saveConfig" (action)="actions.push($event)" />
    </nvb-scope>
    <nvb-icon name="acmeLogo" />`,
})
export class StandalonePage {
  form = signal<Record<string, unknown>>({});
  changes: any[] = []; actions: any[] = [];
  countryConfig = { name: 'country', label: 'Country', options: [{ label: 'Lithuania', value: 'LT' }, { label: 'Latvia', value: 'LV' }] };
  vatConfig = { name: 'vat', label: 'VAT code', visibleIf: "country == 'LT'" };
  vat2Config = { name: 'vat2', label: 'VAT2', visibleIf: "{country} == 'LT'" };
  nameConfig = { name: 'nm', label: 'Name' };
  grossConfig = { name: 'gross', label: 'Gross', expression: 'vatAmount(100)' };
  saveConfig = { name: 'save', text: 'Save', tone: 'primary', events: [{ trigger: 'click', actionCode: 'saveInvoice' }] };
  constructor() { (window as any).__sa = this; }
}
