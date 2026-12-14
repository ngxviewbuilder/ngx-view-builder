import { Component } from '@angular/core';
import { NgxViewBuilderValidator } from '@ngxviewbuilder/runtime';
const STRUCT: any = { settings: { language: 'en' }, pages: [{ name: 'p', rows: [{ columns: [{ elementRef: 'firstName' }, { elementRef: 'email' }] }] }],
  elements: { p: { name: 'p', type: 'page', label: 'P' }, firstName: { name: 'firstName', type: 'text', label: 'First', required: true }, email: { name: 'email', type: 'text', label: 'Email', validators: [{ type: 'email', message: 'bad email' }] } } };
@Component({
  selector: 'app-validator',
  imports: [NgxViewBuilderValidator],
  template: `<ngx-view-builder-validator [pageJson]="structure" [dataJson]="data" [autoValidateOnInit]="true" (validated)="results.push($event)" (validationError)="errors.push($event)" />`,
})
export class ValidatorPage {
  structure = STRUCT; data = { email: 'bad' };
  results: any[] = []; errors: any[] = [];
  constructor() { (window as any).__val = this; }
}
