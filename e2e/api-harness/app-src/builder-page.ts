import { Component, inject, signal } from '@angular/core';
import { BuilderModel, IStructure, NgxViewBuilderDesigner, NgxViewBuilderApiService, INgxViewBuilderHeaderAction, INgxViewBuilderBuilderSettings } from '@ngxviewbuilder/designer';

@Component({
  selector: 'app-builder-page',
  imports: [NgxViewBuilderDesigner],
  styles: [':host{display:block;height:100vh}'],
  template: `
    <ngx-view-builder-designer
      [model]="builderModel" [theme]="theme()" [language]="lang()" [runtimeSettings]="settings"
      [headerActions]="headerActions" [hideSaveAction]="hideSave()"
      (structureChanged)="onStructureChanged($event)"
      (saveRequested)="log('saveRequested', $event)"
      (valueChanged)="log('valueChanged', $event)"
      (tabChanged)="log('tabChanged', $event)"
      (languageChanged)="log('languageChanged', $event)"
      (templateSaved)="log('templateSaved', $event)"
      (templateDeleted)="log('templateDeleted', $event)"
      (templatesLoaded)="log('templatesLoaded', $event)"
      (sidebarGroupSaved)="log('sidebarGroupSaved', $event)"
      (sidebarGroupDeleted)="log('sidebarGroupDeleted', $event)"
      (sidebarGroupsLoaded)="log('sidebarGroupsLoaded', $event)"
      (headerActionRequested)="log('headerActionRequested', $event)"
    />`,
})
export class BuilderPageComponent {
  builderModel = new BuilderModel();
  api = inject(NgxViewBuilderApiService);
  theme = signal<'light' | 'dark'>('light'); lang = signal('en'); hideSave = signal(false);
  settings: INgxViewBuilderBuilderSettings = { builderPageDisplayMode: 'single', dataSources: { enableWebsocket: true }, runtimeVariableContext: { userRole: 'admin' } } as any;
  clicks: string[] = [];
  headerActions: INgxViewBuilderHeaderAction[] = [{ id: 'publish', label: 'Publish', icon: 'save', tone: 'primary', onClick: () => this.clicks.push('publish') } as any];
  events: { n: string; e: any }[] = [];
  lastStructure: IStructure | null = null;
  constructor() { (window as any).__host = this; }
  ngOnInit(): void {
    // ?fresh starts empty, the way a first visit or a view fetched later does.
    const saved = new URLSearchParams(location.search).has('fresh') ? null : localStorage.getItem('my-view');
    if (saved) this.builderModel.setJson(saved);
  }
  onStructureChanged(s: IStructure) { this.lastStructure = s; this.log('structureChanged', null); localStorage.setItem('my-view', JSON.stringify(s)); }
  log(n: string, e: any) { this.events.push({ n, e }); }
}
