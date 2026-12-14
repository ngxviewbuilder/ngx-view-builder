import { Component, ViewChild, inject, signal } from '@angular/core';
import { NgxViewBuilderRuntime, NgxViewBuilderApiService } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'app-runtime-page',
  imports: [NgxViewBuilderRuntime],
  template: `@if (show()) {<ngx-view-builder-runtime [pageJson]="structure()" [dataJson]="initialData()" [theme]="theme()" [language]="lang()" (valueChanged)="out.push('valueChanged')" />}`,
})
export class RuntimePageComponent {
  @ViewChild(NgxViewBuilderRuntime) runtime?: NgxViewBuilderRuntime;
  api = inject(NgxViewBuilderApiService);
  show = signal(true);
  structure = signal<any>({ settings: { language: 'en' }, pages: [{ name: 'p', rows: [] }], elements: { p: { name: 'p', type: 'page', label: 'P' } } });
  lang = signal('en'); theme = signal<'light' | 'dark'>('light');
  initialData = signal<any>({});
  events: Record<string, any[]> = {};
  out: string[] = [];
  constructor() {
    (window as any).__rt = this;
    for (const k of Object.keys(this.api)) {
      const v = (this.api as any)[k];
      if (k.startsWith('on') && v && typeof v.add === 'function') { this.events[k] = []; v.add((e: any) => this.events[k].push(e)); }
    }
  }
}
