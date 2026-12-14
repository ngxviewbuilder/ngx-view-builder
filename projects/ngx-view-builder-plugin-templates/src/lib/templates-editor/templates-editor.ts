import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';

import { FormsModule } from '@angular/forms';

import {
  BuilderActionButton,
  BuilderIconButton,
  CreatorStructureService,
  EventService,
  ITemplateDefinition,
  NativeCodeEditor,
  NgxViewBuilderApiService,
  NgxViewBuilderThemeMode,
  NvbStyleOutlet,
  TemplateEngineService,
  UiTranslatePipe,
} from '@ngxviewbuilder/designer';

import { ITemplateDraft } from './templates-editor.types';

@Component({
  selector: 'templates-editor',
  imports: [
    FormsModule,
    UiTranslatePipe,
    NativeCodeEditor,
    NvbStyleOutlet,
    BuilderActionButton,
    BuilderIconButton,
  ],
  templateUrl: './templates-editor.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './templates-editor.scss',
})
export class TemplatesEditor implements OnInit, AfterViewInit, OnDestroy {
  readonly previewTemplateScopeId = `nvb-template-preview-${Math.random().toString(36).slice(2, 11)}`;

  readonly previewTemplateScopeSelector = `[data-nvb-template-scope="${this.previewTemplateScopeId}"]`;

  private static readonly SIDEBAR_WIDTH_STORAGE_KEY = 'nvb-templates-sidebar-width';

  private static readonly MIN_SIDEBAR_WIDTH = 200;

  private static readonly MAX_SIDEBAR_WIDTH = 400;

  private static readonly DEFAULT_SIDEBAR_WIDTH = 280;

  @ViewChild('sidebar')
  private sidebarRef?: ElementRef<HTMLElement>;

  private sidebarWidth = TemplatesEditor.DEFAULT_SIDEBAR_WIDTH;

  private isResizingSidebar = false;

  private creatorStructureService = inject(CreatorStructureService);

  private templateEngineService = inject(TemplateEngineService);

  private eventService = inject(EventService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  theme = input<NgxViewBuilderThemeMode>('light');

  templates = signal<ITemplateDefinition[]>([]);

  selectedTemplateName = signal<string>('');

  draft = signal<ITemplateDraft | null>(null);

  error = signal<string>('');

  formatError = signal<string>('');

  cssFormatError = signal<string>('');

  previewItemsJson = signal<string>(
    JSON.stringify(
      {
        name: 'John',

        lastname: 'Smith',

        status: 'Y',
      },

      null,

      2,
    ),
  );

  private readonly onTemplatesLoadedHandler = (): void => {
    this.reload();
  };

  private readonly onTemplateSavedHandler = (): void => {
    this.reload(this.selectedTemplateName());
  };

  private readonly onTemplateDeletedHandler = (): void => {
    this.reload();
  };

  previewState = computed<{
    item: Record<string, unknown> | null;

    error: string;
  }>(() => {
    const raw = String(this.previewItemsJson() ?? '').trim();

    if (!raw) {
      return { item: null, error: '' };
    }

    try {
      const parsed = JSON.parse(raw);

      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return {
          item: parsed as Record<string, unknown>,

          error: '',
        };
      }

      return { item: null, error: 'templates.preview.invalidObject' };
    } catch {
      return { item: null, error: 'templates.preview.invalidJson' };
    }
  });

  previewItem = computed<Record<string, unknown> | null>(() => this.previewState().item);

  previewJsonError = computed<string>(() => this.previewState().error);

  hasTemplates = computed(() => this.templates().length > 0);

  isDirty = computed<boolean>(() => {
    const draft = this.draft();

    if (!draft) {
      return false;
    }

    const saved = this.templates().find((template) => template.name === draft.originalName);

    if (!saved) {
      return true;
    }

    return (
      String(draft.name ?? '').trim() !== saved.name ||
      String(draft.title ?? '').trim() !== String(saved.title ?? '') ||
      String(draft.content ?? '') !== String(saved.content ?? '') ||
      String(draft.css ?? '').trim() !== String(saved.css ?? '')
    );
  });

  previewCard = computed<string>(() => {
    const currentDraft = this.draft();

    if (!currentDraft) {
      return '';
    }

    const template = this.composeTemplateMarkup(currentDraft);

    const item = this.previewItem();

    if (!item) {
      return '';
    }

    const globalData = this.ngxViewBuilderApiService.getData({ includeInternal: true }) ?? {};

    const runtimeContext = {
      ...(globalData as Record<string, unknown>),

      item,

      row: item,

      index: 0,

      value: item,
    } as Record<string, unknown>;

    return this.templateEngineService.renderTemplate(template, runtimeContext);
  });

  previewTemplateCss = computed<string>(() => {
    const currentDraft = this.draft();

    if (!currentDraft) {
      return '';
    }

    const template = this.composeTemplateMarkup(currentDraft);

    return this.templateEngineService.resolveTemplateCss(
      template,
      this.previewTemplateScopeSelector,
    );
  });

  ngOnInit(): void {
    this.ngxViewBuilderApiService.onTemplatesLoaded.add(this.onTemplatesLoadedHandler);

    this.ngxViewBuilderApiService.onTemplateSaved.add(this.onTemplateSavedHandler);

    this.ngxViewBuilderApiService.onTemplateDeleted.add(this.onTemplateDeletedHandler);

    this.reload();
  }

  ngAfterViewInit(): void {
    const savedWidth = parseInt(
      localStorage.getItem(TemplatesEditor.SIDEBAR_WIDTH_STORAGE_KEY) ?? '',
      10,
    );

    if (Number.isFinite(savedWidth)) {
      this.sidebarWidth = this.clampSidebarWidth(savedWidth);
    }

    this.applySidebarWidth();
  }

  ngOnDestroy(): void {
    this.ngxViewBuilderApiService.onTemplatesLoaded.remove(this.onTemplatesLoadedHandler);

    this.ngxViewBuilderApiService.onTemplateSaved.remove(this.onTemplateSavedHandler);

    this.ngxViewBuilderApiService.onTemplateDeleted.remove(this.onTemplateDeletedHandler);

    document.removeEventListener('mousemove', this.onSidebarResizeMouseMove);

    document.removeEventListener('mouseup', this.onSidebarResizeMouseUp);
  }

  onSidebarResizeMouseDown(event: MouseEvent): void {
    event.preventDefault();

    this.isResizingSidebar = true;

    document.addEventListener('mousemove', this.onSidebarResizeMouseMove);

    document.addEventListener('mouseup', this.onSidebarResizeMouseUp);
  }

  private onSidebarResizeMouseMove = (event: MouseEvent): void => {
    if (!this.isResizingSidebar || !this.sidebarRef) {
      return;
    }

    const rect = this.sidebarRef.nativeElement.getBoundingClientRect();

    this.sidebarWidth = this.clampSidebarWidth(event.clientX - rect.left);

    this.applySidebarWidth();
  };

  private onSidebarResizeMouseUp = (): void => {
    this.isResizingSidebar = false;

    document.removeEventListener('mousemove', this.onSidebarResizeMouseMove);

    document.removeEventListener('mouseup', this.onSidebarResizeMouseUp);

    localStorage.setItem(TemplatesEditor.SIDEBAR_WIDTH_STORAGE_KEY, String(this.sidebarWidth));
  };

  private clampSidebarWidth(width: number): number {
    return Math.min(
      TemplatesEditor.MAX_SIDEBAR_WIDTH,
      Math.max(TemplatesEditor.MIN_SIDEBAR_WIDTH, width),
    );
  }

  private applySidebarWidth(): void {
    if (this.sidebarRef) {
      this.sidebarRef.nativeElement.style.width = `${this.sidebarWidth}px`;
    }
  }

  trackByName(index: number, template: ITemplateDefinition): string {
    return `${index}:${template.name}`;
  }

  isSelected(name: string): boolean {
    return this.selectedTemplateName() === String(name ?? '').trim();
  }

  selectTemplate(name: string): void {
    const normalizedName = String(name ?? '').trim();

    if (!normalizedName) {
      return;
    }

    const template = this.templates().find((item) => item.name === normalizedName);

    if (!template) {
      return;
    }

    this.selectedTemplateName.set(normalizedName);

    this.draft.set({
      ...template,

      originalName: normalizedName,
    });

    this.error.set('');

    this.formatError.set('');

    this.cssFormatError.set('');
  }

  addTemplate(): void {
    const templates = this.readTemplatesFromStructure();

    const usedNames = new Set(templates.map((template) => template.name));

    const baseName = 'template';

    let counter = 1;

    let candidate = `${baseName}${counter}`;

    while (usedNames.has(candidate)) {
      counter += 1;

      candidate = `${baseName}${counter}`;
    }

    const template: ITemplateDefinition = {
      name: candidate,

      title: `Template ${counter}`,

      content: '',

      css: '',

      requestBodyJson: '',

      extraJsonSettings: '',
    };

    const nextTemplates = this.sortTemplates([...templates, template]);

    this.persistTemplates(nextTemplates);

    this.reload(candidate);
  }

  deleteSelectedTemplate(): void {
    const selectedName = this.selectedTemplateName();

    if (!selectedName) {
      return;
    }

    this.deleteTemplate(selectedName);
  }

  deleteTemplate(name: string): void {
    const normalizedName = String(name ?? '').trim();

    if (!normalizedName) {
      return;
    }

    const nextTemplates = this.readTemplatesFromStructure().filter(
      (template) => template.name !== normalizedName,
    );

    const fallbackName =
      this.selectedTemplateName() === normalizedName
        ? (nextTemplates[0]?.name ?? '')
        : this.selectedTemplateName();

    // Persist through the same creator-structure path addTemplate() uses, not
    // ngxViewBuilderApiService.deleteTemplate(): that method reads/writes a structure
    // reference of its own (meant for host apps pushing templates into a running view),
    // which is a different object than the one the builder is actively editing here - calling
    // its setStructure() would replace the whole view with that other, template-less copy and
    // wipe every template, not just this one. We still fire its onTemplateDeleted event
    // ourselves so host integrations wired to it keep working.
    this.persistTemplates(nextTemplates);

    this.ngxViewBuilderApiService.onTemplateDeleted.fire({
      code: normalizedName,
      timestamp: Date.now(),
    });

    this.reload(fallbackName);
  }

  saveDraft(): void {
    const currentDraft = this.draft();

    if (!currentDraft) {
      return;
    }

    const normalizedName = String(currentDraft.name ?? '').trim();

    const normalizedTitle = String(currentDraft.title ?? '').trim();

    const normalizedContent = String(currentDraft.content ?? '');

    const normalizedCss = String(currentDraft.css ?? '').trim();

    const normalizedRequestBodyJson = String(currentDraft.requestBodyJson ?? '').trim();

    const normalizedExtraJsonSettings = String(currentDraft.extraJsonSettings ?? '').trim();

    if (!normalizedName) {
      this.error.set('templates.error.nameRequired');

      return;
    }

    const templates = this.readTemplatesFromStructure();

    const duplicate = templates.find(
      (template) => template.name === normalizedName && template.name !== currentDraft.originalName,
    );

    if (duplicate) {
      this.error.set('templates.error.duplicateName');

      return;
    }

    const nextTemplate: ITemplateDefinition = {
      name: normalizedName,

      title: normalizedTitle || undefined,

      content: normalizedContent,

      css: normalizedCss || undefined,

      requestBodyJson: normalizedRequestBodyJson || undefined,

      extraJsonSettings: normalizedExtraJsonSettings || undefined,
    };

    const previousName = String(currentDraft.originalName ?? '').trim();

    // Same reasoning as deleteTemplate(): persist via creatorStructureService (through
    // persistTemplates(), like addTemplate() already does), not
    // ngxViewBuilderApiService.saveTemplate() - that method's setStructure() call would
    // replace the whole view with its own, out-of-sync structure copy. We still fire its
    // onTemplateSaved event for host integrations.
    const remainingTemplates = templates.filter((template) => {
      if (previousName && template.name === previousName) {
        return false;
      }

      return template.name !== normalizedName;
    });

    this.persistTemplates(this.sortTemplates([...remainingTemplates, nextTemplate]));

    this.ngxViewBuilderApiService.onTemplateSaved.fire({
      template: { ...nextTemplate, code: normalizedName },
      previousCode: previousName && previousName !== normalizedName ? previousName : undefined,
      timestamp: Date.now(),
    });

    this.reload(normalizedName);
  }

  updateDraftField(field: keyof ITemplateDefinition, value: string): void {
    const currentDraft = this.draft();

    if (!currentDraft) {
      return;
    }

    this.draft.set({
      ...currentDraft,

      [field]: value,
    });

    if (field === 'content') {
      this.formatError.set('');

      return;
    }

    if (field === 'css') {
      this.cssFormatError.set('');
    }
  }

  async onTemplateContentBlur(value: string): Promise<void> {
    this.updateDraftField('content', value);

    await this.formatTemplateContent();
  }

  async onTemplateCssBlur(value: string): Promise<void> {
    this.updateDraftField('css', value);

    await this.formatTemplateCss();
  }

  async formatTemplateContent(): Promise<void> {
    const currentDraft = this.draft();

    if (!currentDraft) {
      return;
    }

    const content = String(currentDraft.content ?? '');

    if (!content.trim()) {
      this.updateDraftField('content', '');

      this.formatError.set('');

      return;
    }

    try {
      const formatted = await this.formatHtmlWithPrettier(content);

      this.updateDraftField('content', formatted);

      this.formatError.set('');
    } catch (error) {
      const message =
        error instanceof Error && error.message ? error.message : 'templates.error.formatFailed';

      this.formatError.set(message);
    }
  }

  async formatTemplateCss(): Promise<void> {
    const currentDraft = this.draft();

    if (!currentDraft) {
      return;
    }

    const rawCss = String(currentDraft.css ?? '');

    if (!rawCss.trim()) {
      this.updateDraftField('css', '');

      this.cssFormatError.set('');

      return;
    }

    try {
      const formattedCss = await this.formatCssWithPrettier(rawCss);

      this.updateDraftField('css', formattedCss);

      this.cssFormatError.set('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to format CSS.';

      this.cssFormatError.set(message);
    }
  }

  async onPreviewTemplateClick(
    event: MouseEvent,

    item: Record<string, unknown>,

    index: number,
  ): Promise<void> {
    const runtimeContext = {
      ...(this.ngxViewBuilderApiService.getData({ includeInternal: true }) ?? {}),

      item,

      row: item,

      value: item,

      index,
    } as Record<string, unknown>;

    await this.templateEngineService.handleTemplateClickEvent(event, runtimeContext);
  }

  private composeTemplateMarkup(template: Pick<ITemplateDefinition, 'content' | 'css'>): string {
    const content = String(template?.content ?? '');

    const css = String(template?.css ?? '').trim();

    if (!css) {
      return content;
    }

    return `<style>${css}</style>\n${content}`;
  }

  private async formatHtmlWithPrettier(value: string): Promise<string> {
    const [{ format }, htmlPluginModule] = await Promise.all([
      import('prettier/standalone'),

      import('prettier/plugins/html'),
    ]);

    const htmlPlugin =
      (
        htmlPluginModule as {
          default?: unknown;
        }
      ).default ?? htmlPluginModule;

    return format(String(value ?? ''), {
      parser: 'angular',

      plugins: [htmlPlugin as any],

      printWidth: 100,

      tabWidth: 2,
    });
  }

  private async formatCssWithPrettier(value: string): Promise<string> {
    const [{ format }, postCssPluginModule] = await Promise.all([
      import('prettier/standalone'),

      import('prettier/plugins/postcss'),
    ]);

    const postCssPlugin =
      (
        postCssPluginModule as {
          default?: unknown;
        }
      ).default ?? postCssPluginModule;

    return format(String(value ?? ''), {
      parser: 'css',

      plugins: [postCssPlugin as any],

      printWidth: 100,

      tabWidth: 2,
    });
  }

  private reload(preferredName?: string): void {
    const templates = this.readTemplatesFromStructure();

    const sorted = this.sortTemplates(templates);

    this.templates.set(sorted);

    const exists = (name: string): boolean => sorted.some((template) => template.name === name);

    const targetName =
      (preferredName && exists(preferredName)
        ? preferredName
        : exists(this.selectedTemplateName())
          ? this.selectedTemplateName()
          : '') ||
      sorted[0]?.name ||
      '';

    if (!targetName) {
      this.selectedTemplateName.set('');

      this.draft.set(null);

      this.error.set('');

      this.formatError.set('');

      this.cssFormatError.set('');

      return;
    }

    this.selectTemplate(targetName);
  }

  private notifyStructureChanged(): void {
    this.eventService.afterPropertyChanged.fire({ payload: null });

    this.ngxViewBuilderApiService.notifyStructureChanged();
  }

  private persistTemplates(templates: ITemplateDefinition[]): void {
    const structure = this.creatorStructureService.getStructure();

    if (!structure) {
      return;
    }

    if (!structure.settings || typeof structure.settings !== 'object') {
      structure.settings = {
        width: '1182',

        language: 'lt',
      };
    }

    structure.settings.templates = this.sortTemplates(templates).map((template) => ({
      ...template,
    }));

    this.notifyStructureChanged();
  }

  private readTemplatesFromStructure(): ITemplateDefinition[] {
    const templates = this.creatorStructureService.getStructure()?.settings?.templates;

    if (!Array.isArray(templates)) {
      return [];
    }

    return templates
      .map((template) => this.normalizeTemplate(template))
      .filter((template): template is ITemplateDefinition => template !== null);
  }

  private normalizeTemplate(template: unknown): ITemplateDefinition | null {
    if (!template || typeof template !== 'object') {
      return null;
    }

    const source = template as Record<string, unknown>;

    const name = String(source['name'] ?? source['code'] ?? '').trim();

    if (!name) {
      return null;
    }

    const title = String(source['title'] ?? '').trim();

    const description = String(source['description'] ?? '').trim();

    const css = String(source['css'] ?? '').trim();

    const requestBodyJson = String(source['requestBodyJson'] ?? '').trim();

    const extraJsonSettings = String(source['extraJsonSettings'] ?? '').trim();

    const tags = Array.isArray(source['tags'])
      ? source['tags'].map((tag) => String(tag ?? '').trim()).filter((tag) => tag.length > 0)
      : [];

    const normalized: ITemplateDefinition = {
      ...source,

      name,

      title: title || undefined,

      description: description || undefined,

      content: String(source['content'] ?? ''),

      css: css || undefined,

      requestBodyJson: requestBodyJson || undefined,

      extraJsonSettings: extraJsonSettings || undefined,

      tags: tags.length > 0 ? tags : undefined,
    };

    delete (normalized as Record<string, unknown>)['code'];

    return normalized;
  }

  private sortTemplates(templates: ITemplateDefinition[]): ITemplateDefinition[] {
    return [...templates].sort((left, right) => left.name.localeCompare(right.name));
  }
}
