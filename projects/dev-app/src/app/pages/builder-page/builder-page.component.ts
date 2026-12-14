import {
  AfterViewInit,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import {
  BuilderModel,
  ForgeInitializerService,
  INgxViewBuilderBuilderSettings,
  INgxViewBuilderHeaderAction,
  INgxViewBuilderSidebarGroupDeletedEvent,
  INgxViewBuilderSidebarGroupDefinition,
  INgxViewBuilderSidebarGroupsLoadedEvent,
  INgxViewBuilderSidebarGroupSavedEvent,
  INgxViewBuilderTemplateDeletedEvent,
  INgxViewBuilderTemplateDefinition,
  INgxViewBuilderTemplateSavedEvent,
  INgxViewBuilderTemplatesLoadedEvent,
  IStructure,
  ITemplateDefinition,
  NgxViewBuilderApiService,
  NgxViewBuilderDesigner,
} from '@ngxviewbuilder/designer';
import {
  clearDemoJson,
  isLocalDevHost,
  saveDemoPageJson,
} from '../../demo/demo-config';
import { createDemoBuilderModel } from '../../demo/demo-builder-config';
import { DevToolsPanelComponent } from '../../shared/dev-tools-panel/dev-tools-panel.component';

@Component({
  selector: 'app-builder-page',
  imports: [NgxViewBuilderDesigner, DevToolsPanelComponent],
  templateUrl: './builder-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './builder-page.component.scss',
})
export class BuilderPageComponent implements OnInit, AfterViewInit, OnDestroy {
  private ngxViewBuilderApi = inject(NgxViewBuilderApiService);

  private forgeInitializer = inject(ForgeInitializerService);
  private autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private modifiedToastTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly templatesKey = 'nvb-demo.templates.v1';
  private readonly sidebarGroupsKey = 'nvb-demo.sidebar-groups.v1';

  readonly showModifiedToast = signal(false);
  readonly hostTemplates = signal<INgxViewBuilderTemplateDefinition[]>([]);
  readonly hostSidebarGroups = signal<INgxViewBuilderSidebarGroupDefinition[]>([]);

  builderModel!: BuilderModel;
  private latestStructure: IStructure | null = null;
  private lastSavedSnapshot = '';

  readonly theme = signal<'light' | 'dark'>('light');
  readonly language = signal<string>('en');
  readonly embedMode = signal<boolean>(false);
  readonly isLocalDev = isLocalDevHost();
  private readonly onHostMessage = (event: MessageEvent): void => {
    const data = event.data as { type?: string; theme?: string } | null;
    if (data?.type === 'nvb-theme' && (data.theme === 'light' || data.theme === 'dark')) {
      this.theme.set(data.theme);
    }
  };
  readonly builderSettings = computed<INgxViewBuilderBuilderSettings>(() => ({
    theme: this.theme(),
    language: this.language(),
    builderPageDisplayMode: 'single',
    dataSources: {
      // Live sources: the demo API has an event stream (/api/orders/events) and a
      // WebSocket channel (/api/ws/orders) to try them on.
      enableWebsocket: true,
      enableEventStream: true,
    },
    // No mcp url on purpose: a visitor presses Connect under Settings -> AI access, so only
    // people who try it take a place in the hosted server's demo pool.
  }));

  readonly headerActions = computed<INgxViewBuilderHeaderAction[]>(() => {
    this.language();

    this.ngxViewBuilderApi;

    return [
      {
        id: 'save',
        label: this.ngxViewBuilderApi.translateUi('host.actions.save.label', 'Save'),
        title: this.ngxViewBuilderApi.translateUi(
          'host.actions.save.title',
          'Save to localStorage',
        ),
        icon: 'save',
        tone: 'primary',
        onClick: () => this.onSaveRequested(),
      },
    ];
  });

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: false });
  }


  ngOnInit(): void {
    const query = new URLSearchParams(window.location.search);
    this.embedMode.set(query.get('embed') === '1');
    const themeParam = query.get('theme');
    if (themeParam === 'light' || themeParam === 'dark') {
      this.theme.set(themeParam);
    }
    window.addEventListener('message', this.onHostMessage);

    this.ngxViewBuilderApi.setRuntimeVariableContext({
      test: 5,
    });
    this.builderModel = createDemoBuilderModel();
    this.latestStructure = this.builderModel.getJson();
    this.lastSavedSnapshot = this.serialize(this.latestStructure);
    this.hostTemplates.set(
      this.readFromStorage<INgxViewBuilderTemplateDefinition>(this.templatesKey, (e) =>
        this.toHostTemplate(e as ITemplateDefinition),
      ) ?? this.extractTemplates(this.latestStructure),
    );
    this.hostSidebarGroups.set(
      this.readFromStorage<INgxViewBuilderSidebarGroupDefinition>(this.sidebarGroupsKey, (e) =>
        this.toHostSidebarGroup(e),
      ) ?? [],
    );
  }

  ngAfterViewInit(): void {
    queueMicrotask(() => {
      this.ngxViewBuilderApi.loadTemplates(this.hostTemplates());
      this.ngxViewBuilderApi.loadSidebarGroups(this.hostSidebarGroups());
    });
  }


  ngOnDestroy(): void {
    window.removeEventListener('message', this.onHostMessage);
    if (this.autoSaveTimer !== null) {
      clearTimeout(this.autoSaveTimer);
    }
    if (this.modifiedToastTimer !== null) {
      clearTimeout(this.modifiedToastTimer);
    }
  }

  onStructureChanged(structure: IStructure): void {
    this.latestStructure = structure;
    const next = this.serialize(structure);
    if (!next || next === this.lastSavedSnapshot) {
      return;
    }
    this.scheduleAutoSave();
    this.flashModifiedToast();
  }

  onSaveRequested(): void {
    const structure =
      this.ngxViewBuilderApi.getStructure() ??
      this.latestStructure ??
      this.builderModel?.getJson?.() ??
      null;
    if (!structure) {
      return;
    }
    if (this.autoSaveTimer !== null) {
      clearTimeout(this.autoSaveTimer);
      this.autoSaveTimer = null;
    }
    this.persist(structure);
    this.flashModifiedToast();
  }

  onTemplateSaved(event: INgxViewBuilderTemplateSavedEvent): void {
    const code = String(event.template.code ?? event.template.name ?? '').trim();
    if (!code) {
      return;
    }
    const previousCode = String(event.previousCode ?? '').trim();
    const next = [
      ...this.hostTemplates().filter((t) => {
        const c = String(t.code ?? t.name ?? '').trim();
        return c !== code && (!previousCode || c !== previousCode);
      }),
      { ...event.template, code, name: code, content: String(event.template.content ?? '') },
    ].sort((a, b) => a.code.localeCompare(b.code));
    this.hostTemplates.set(next);
    this.writeToStorage(this.templatesKey, next);
  }

  onTemplateDeleted(event: INgxViewBuilderTemplateDeletedEvent): void {
    const code = String(event.code ?? '').trim();
    if (!code) {
      return;
    }
    const next = this.hostTemplates().filter((t) => String(t.code ?? t.name ?? '').trim() !== code);
    this.hostTemplates.set(next);
    this.writeToStorage(this.templatesKey, next);
  }

  onTemplatesLoaded(event: INgxViewBuilderTemplatesLoadedEvent): void {
    this.hostTemplates.set(event.templates);
    this.writeToStorage(this.templatesKey, event.templates);
  }

  onSidebarGroupSaved(event: INgxViewBuilderSidebarGroupSavedEvent): void {
    const group = this.toHostSidebarGroup(event.group);
    if (!group) {
      return;
    }
    const code = String(group.id ?? '').trim();
    const previousCode = String(event.previousCode ?? '').trim();
    const next = [
      group,
      ...this.hostSidebarGroups().filter((g) => {
        const c = String(g.id ?? '').trim();
        return c !== code && (!previousCode || c !== previousCode);
      }),
    ];
    this.hostSidebarGroups.set(next);
    this.writeToStorage(this.sidebarGroupsKey, next);
  }

  onSidebarGroupDeleted(event: INgxViewBuilderSidebarGroupDeletedEvent): void {
    const code = String(event.code ?? '').trim();
    if (!code) {
      return;
    }
    const next = this.hostSidebarGroups().filter((g) => String(g.id ?? '').trim() !== code);
    this.hostSidebarGroups.set(next);
    this.writeToStorage(this.sidebarGroupsKey, next);
  }

  onSidebarGroupsLoaded(event: INgxViewBuilderSidebarGroupsLoadedEvent): void {
    this.hostSidebarGroups.set(event.groups);
    this.writeToStorage(this.sidebarGroupsKey, event.groups);
  }

  resetStructureJson(): void {
    clearDemoJson();
    window.location.reload();
  }

  private scheduleAutoSave(): void {
    if (this.autoSaveTimer !== null) {
      clearTimeout(this.autoSaveTimer);
    }
    this.autoSaveTimer = setTimeout(() => {
      this.autoSaveTimer = null;
      const structure =
        this.ngxViewBuilderApi.getStructure() ??
        this.latestStructure ??
        this.builderModel?.getJson?.() ??
        null;
      if (structure) {
        this.persist(structure);
      }
    }, 140);
  }

  private persist(structure: IStructure): void {
    console.log(structure);

    saveDemoPageJson(structure);
    this.lastSavedSnapshot = this.serialize(structure);
  }

  private flashModifiedToast(): void {
    this.showModifiedToast.set(true);
    if (this.modifiedToastTimer !== null) {
      clearTimeout(this.modifiedToastTimer);
    }
    this.modifiedToastTimer = setTimeout(() => {
      this.modifiedToastTimer = null;
      this.showModifiedToast.set(false);
    }, 1800);
  }

  private serialize(structure: IStructure | null): string {
    if (!structure) {
      return '';
    }
    try {
      return JSON.stringify(structure);
    } catch {
      return '';
    }
  }

  private extractTemplates(structure: IStructure | null): INgxViewBuilderTemplateDefinition[] {
    const templates = structure?.settings?.templates;
    if (!Array.isArray(templates)) {
      return [];
    }
    return templates
      .map((t) => this.toHostTemplate(t))
      .filter((t): t is INgxViewBuilderTemplateDefinition => t !== null);
  }

  private toHostTemplate(
    source: ITemplateDefinition | null | undefined,
  ): INgxViewBuilderTemplateDefinition | null {
    if (!source || typeof source !== 'object') {
      return null;
    }
    const raw = source as ITemplateDefinition & { code?: string };
    const code = String(raw.code ?? raw.name ?? '').trim();
    if (!code) {
      return null;
    }
    return { ...raw, code, name: code, content: String(raw.content ?? '') };
  }

  private toHostSidebarGroup(source: unknown): INgxViewBuilderSidebarGroupDefinition | null {
    if (!source || typeof source !== 'object') {
      return null;
    }
    const g = source as INgxViewBuilderSidebarGroupDefinition;
    const id = String(g.id ?? '').trim();
    const element =
      g.element && typeof g.element === 'object' ? (g.element as Record<string, unknown>) : null;
    if (!id || !element) {
      return null;
    }
    const type = String(g.type ?? element['type'] ?? '').trim();
    if (!type) {
      return null;
    }
    return {
      ...g,
      id,
      label: String(g.label ?? id).trim() || id,
      type,
      icon: String(g.icon ?? '').trim(),
      element,
      createdAt: String(g.createdAt ?? '').trim() || new Date().toISOString(),
    };
  }

  private readFromStorage<T>(key: string, normalize: (entry: unknown) => T | null): T[] | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return null;
      }
      return parsed.map((e) => normalize(e)).filter((e): e is T => e !== null);
    } catch {
      return null;
    }
  }

  private writeToStorage<T>(key: string, entries: T[]): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(entries ?? []));
    } catch {}
  }
}
