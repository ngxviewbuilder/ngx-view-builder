import { CommonModule } from '@angular/common';
import {
  Component,
  inject,
  input,
  OnInit,
  output,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { BuilderIconButton } from '../builder-icon-button/builder-icon-button';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { DataSource } from '../data-source/data-source';
import { PagesFooterBlock } from '../pages-footer-block/pages-footer-block';
import { VariablesEditor } from '../variables-editor/variables-editor';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { BuilderPluginContextService } from '../../services/builder-plugin-context.service';
import { BuilderActionButton } from '../builder-action-button/builder-action-button';

type TabType = 'pages' | 'datasources' | 'variables';

@Component({
  selector: 'footer-block',
  standalone: true,
  imports: [
    CommonModule,
    PagesFooterBlock,
    DataSource,
    VariablesEditor,
    UiTranslatePipe,
    BuilderActionButton,
    BuilderIconButton,
  ],
  templateUrl: './footer-block.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './footer-block.scss',
})
export class FooterBlock implements OnInit {
  activeTab: TabType = 'pages';

  collapsed = input<boolean>(false);

  collapsedChange = output<boolean>();

  private structureService = inject(CreatorStructureService);
  private builderPluginContext = inject(BuilderPluginContextService);
  private pagesFooterBlockRef = viewChild(PagesFooterBlock);
  private dataSourceRef = viewChild(DataSource);
  private variablesEditorRef = viewChild(VariablesEditor);

  ngOnInit(): void {
    const tab = localStorage.getItem('footer-tab');
    if (tab === 'pages' || tab === 'datasources' || tab === 'variables') {
      this.activeTab = tab;
    } else {
      this.activeTab = 'pages';
    }
  }

  setTab(tab: TabType): void {
    this.activeTab = tab;
    localStorage.setItem('footer-tab', tab);
    // Picking a tab while the panel is docked shut is a request to see it.
    this.expand();
  }

  toggleCollapsed(): void {
    this.collapsedChange.emit(!this.collapsed());
  }

  private expand(): void {
    if (!this.collapsed()) {
      return;
    }
    this.collapsedChange.emit(false);
  }
  showContextAction(): boolean {
    return (
      this.activeTab === 'pages' ||
      this.activeTab === 'datasources' ||
      this.activeTab === 'variables'
    );
  }
  getContextActionLabel(): string {
    if (this.activeTab === 'datasources') {
      return 'sources.addSource';
    }
    if (this.activeTab === 'variables') {
      return 'variables.add';
    }
    return 'pages.addPage';
  }
  getContextActionFallback(): string {
    if (this.activeTab === 'datasources') {
      return 'New data source';
    }
    if (this.activeTab === 'variables') {
      return 'New variable';
    }
    return 'New page';
  }
  runContextAction(): void {
    this.expand();
    if (this.activeTab === 'pages') {
      this.pagesFooterBlockRef()?.addPage();
      return;
    }
    if (this.activeTab === 'datasources') {
      this.dataSourceRef()?.addSource();
      return;
    }
    if (this.activeTab === 'variables') {
      this.variablesEditorRef()?.addVariable();
    }
  }
  showVariablesRefreshAction(): boolean {
    return this.activeTab === 'variables';
  }
  refreshVariables(): void {
    this.variablesEditorRef()?.refresh();
  }
  showPagesTab(): boolean {
    return (
      this.builderPluginContext.showPagesFooterTab() &&
      Array.isArray(this.structureService.getStructure()?.pages)
    );
  }
  showDataSourcesTab(): boolean {
    return this.builderPluginContext.showDataSourcesFooterTab();
  }
  pagesCount(): number {
    return this.countCollection(this.structureService.getStructure()?.pages);
  }
  dataSourcesCount(): number {
    return this.countCollection(this.structureService.getStructure()?.dataSources);
  }
  variablesCount(): number {
    return this.countCollection(this.structureService.getStructure()?.settings?.variables);
  }
  resolveTabId(tab: TabType): string {
    return `ngx-view-builder-footer-tab-${tab}`;
  }
  resolvePanelId(tab: TabType): string {
    return `ngx-view-builder-footer-panel-${tab}`;
  }
  resolveActiveTabId(): string {
    return this.resolveTabId(this.activeTab);
  }
  resolveActivePanelId(): string {
    return this.resolvePanelId(this.activeTab);
  }

  private countCollection(value: unknown): number {
    if (Array.isArray(value)) {
      return value.length;
    }
    if (value && typeof value === 'object') {
      return Object.keys(value).length;
    }
    return 0;
  }
}
