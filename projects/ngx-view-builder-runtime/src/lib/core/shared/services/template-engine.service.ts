import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { get } from 'lodash-es';
import { firstValueFrom } from 'rxjs';
import {
  IElementDataSource,
  IStructure,
  ITemplateDefinition,
  TemplateStorageMode,
} from '../interfaces/structure.interface';
import { DataSourceModel } from '../models/structure/data-source.model';
import { DataSourceService } from './data-source.service';
import { DataService } from './data.service';
import { ExpressionService } from './expression.service';
import { StructureService } from './structure.service';
import { CreatorStructureService } from './creator-structure.service';
import { StateService } from './state.service';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { UiTranslationService } from './ui-translation.service';
import { IconSvgService } from './icon-svg.service';
import { MarkupSecurityService } from './markup-security.service';
import { CssScopeService } from './css-scope.service';
import { ElementActionService } from './element-action.service';
import { IElementActionConfig } from '../interfaces/element/element-action.interface';

@Injectable({
  providedIn: 'root',
})
export class TemplateEngineService {
  readonly defaultLocalStorageKey = 'ngx-view-builder.templates.v1';

  readonly templateClickAttrName = 'data-nvb-event-click';

  private structureService = inject(StructureService);

  private creatorStructureService = inject(CreatorStructureService);

  private dataSourceService = inject(DataSourceService);

  private dataService = inject(DataService);

  private expressionService = inject(ExpressionService);

  private uiTranslationService = inject(UiTranslationService);

  private iconSvgService = inject(IconSvgService);

  private markupSecurityService = inject(MarkupSecurityService);

  private cssScopeService = inject(CssScopeService);

  private elementActionService = inject(ElementActionService);

  private documentRef = inject(DOCUMENT);

  private dataSourceTemplatesCache = new Map<string, ITemplateDefinition[]>();

  private templateActionDataSourceMap = new Map<string, string>();

  getTemplates(structure?: IStructure | null): ITemplateDefinition[] {
    const target = structure ?? this.resolveCurrentStructure();
    const embeddedTemplates = this.readTemplatesFromStructure(target);
    const config = this.getStorageConfig(target);
    if (config.mode === 'localStorage') {
      const localTemplates = this.readTemplatesFromLocalStorage(config.localStorageKey);
      if (embeddedTemplates.length > 0) {
        if (!this.areTemplateSnapshotsEqual(embeddedTemplates, localTemplates)) {
          this.writeTemplatesToLocalStorage(config.localStorageKey, embeddedTemplates);
        }
        return embeddedTemplates;
      }
      if (localTemplates.length > 0) {
        return localTemplates;
      }
      return embeddedTemplates;
    }
    const dataSourceTemplates = this.readTemplatesFromDataSource(config, target);
    if (dataSourceTemplates.length > 0) {
      return dataSourceTemplates;
    }
    return embeddedTemplates;
  }

  getTemplateNames(structure?: IStructure | null): string[] {
    return this.getTemplates(structure)
      .map((template) => String(template.name ?? '').trim())
      .filter((name) => name.length > 0)
      .sort((a, b) => a.localeCompare(b));
  }

  getTemplateByName(name: string, structure?: IStructure | null): ITemplateDefinition | null {
    const normalizedName = String(name ?? '').trim();
    if (!normalizedName) {
      return null;
    }
    return (
      this.getTemplates(structure).find(
        (template) => String(template.name ?? '').trim() === normalizedName,
      ) ?? null
    );
  }

  ensureStructureHasTemplate(
    name: string,
    structure?: IStructure | null,
  ): ITemplateDefinition | null {
    const normalizedName = String(name ?? '').trim();
    if (!normalizedName) {
      return null;
    }
    const target = structure ?? this.resolveCurrentStructure();
    if (!target) {
      return null;
    }
    const existingTemplates = this.readTemplatesFromStructure(target);
    const existingMatch =
      existingTemplates.find((template) => String(template.name ?? '').trim() === normalizedName) ??
      null;
    if (existingMatch) {
      return existingMatch;
    }
    const resolved = this.getTemplateByName(normalizedName, target);
    if (!resolved) {
      return null;
    }
    this.writeTemplatesToStructure(target, [...existingTemplates, resolved]);
    return resolved;
  }

  resolveTemplateContentByName(
    templateName: string,
    fallbackTemplate: string = '',
    structure?: IStructure | null,
  ): string {
    const fromRegistry = this.getTemplateByName(templateName, structure);
    if (fromRegistry) {
      return this.composeTemplateMarkup(fromRegistry);
    }
    return String(fallbackTemplate ?? '');
  }

  extractTemplateFieldSlots(template: string): string[] {
    const slots = new Set<string>();
    const source = String(template ?? '');
    const matcher = /\b(?:row|item|value)\s*\[\s*(?:(['"])(\d+)\1|(\d+))\s*\]/g;
    let match = matcher.exec(source);
    while (match) {
      const slot = String(match[2] ?? match[3] ?? '').trim();
      if (slot) {
        slots.add(slot);
      }
      match = matcher.exec(source);
    }
    return [...slots].sort((left, right) => {
      const numericDiff = Number(left) - Number(right);
      return Number.isFinite(numericDiff) && numericDiff !== 0
        ? numericDiff
        : left.localeCompare(right);
    });
  }

  applyTemplateFieldMap(
    runtimeContext: Record<string, unknown>,
    fieldMap?: Record<string, unknown> | null,
  ): Record<string, unknown> {
    const mappings = this.normalizeTemplateFieldMappings(fieldMap);
    if (mappings.length === 0) {
      return runtimeContext;
    }

    const nextContext = {
      ...runtimeContext,
    };

    ['row', 'item', 'value'].forEach((sourceKey) => {
      const source = runtimeContext[sourceKey];
      if (!this.isTemplateFieldSource(source)) {
        return;
      }

      const nextSource = Array.isArray(source)
        ? ([...source] as unknown as Record<string, unknown>)
        : ({ ...source } as Record<string, unknown>);

      mappings.forEach(([slot, path]) => {
        nextSource[slot] = this.resolveTemplateFieldPathValue(runtimeContext, source, path);
      });

      nextContext[sourceKey] = nextSource;
    });

    return nextContext;
  }

  ensureTemplateStore(structure?: IStructure | null): ITemplateDefinition[] {
    const target = structure ?? this.resolveCurrentStructure();
    if (!target) {
      return [];
    }
    if (!target.settings || typeof target.settings !== 'object') {
      target.settings = {
        width: '1182',
        language: 'en',
      };
    }
    const config = this.getStorageConfig(target);
    const embeddedTemplates = this.readTemplatesFromStructure(target);
    if (config.mode === 'localStorage') {
      const localTemplates = this.readTemplatesFromLocalStorage(config.localStorageKey);
      const resolvedTemplates = embeddedTemplates.length > 0 ? embeddedTemplates : localTemplates;
      this.writeTemplatesToStructure(target, resolvedTemplates);
      this.writeTemplatesToLocalStorage(config.localStorageKey, resolvedTemplates);
      return resolvedTemplates;
    }
    const templates = this.readTemplatesFromDataSource(config, target);
    const resolvedTemplates = templates.length > 0 ? templates : embeddedTemplates;
    this.writeTemplatesToDataSource(config, target, resolvedTemplates);
    return resolvedTemplates;
  }

  upsertTemplate(
    template: Partial<ITemplateDefinition>,
    structure?: IStructure | null,
  ): ITemplateDefinition[] {
    const target = structure ?? this.resolveCurrentStructure();
    const templates = this.ensureTemplateStore(target);
    const normalized = this.normalizeTemplate(template);
    if (!normalized) {
      return templates;
    }
    const existingIndex = templates.findIndex(
      (item) => String(item.name ?? '').trim() === normalized.name,
    );
    if (existingIndex >= 0) {
      templates[existingIndex] = normalized;
      this.persistTemplates(templates, target);
      return templates;
    }
    templates.push(normalized);
    this.persistTemplates(templates, target);
    return templates;
  }

  replaceTemplates(
    templates: Partial<ITemplateDefinition>[],
    structure?: IStructure | null,
  ): ITemplateDefinition[] {
    const normalized = (templates ?? [])
      .map((template) => this.normalizeTemplate(template))
      .filter((template): template is ITemplateDefinition => Boolean(template));
    this.persistTemplates(normalized, structure);
    return normalized;
  }

  removeTemplate(name: string, structure?: IStructure | null): ITemplateDefinition[] {
    const normalizedName = String(name ?? '').trim();
    if (!normalizedName) {
      return this.ensureTemplateStore(structure);
    }
    const target = structure ?? this.resolveCurrentStructure();
    const templates = this.ensureTemplateStore(target);
    const filtered = templates.filter(
      (template) => String(template.name ?? '').trim() !== normalizedName,
    );
    this.persistTemplates(filtered, target);
    return filtered;
  }

  async loadTemplatesFromConfiguredDataSource(
    structure?: IStructure | null,
  ): Promise<ITemplateDefinition[]> {
    const target = structure ?? this.resolveCurrentStructure();
    const config = this.getStorageConfig(target);
    if (config.mode !== 'dataSource' || !config.dataSourceName) {
      return this.getTemplates(target);
    }
    try {
      const sourceResult = await firstValueFrom(
        this.dataSourceService.getData$(config.dataSourceName, true),
      );
      const extracted = this.extractTemplatesFromUnknown(sourceResult, config.dataPath);
      this.dataSourceTemplatesCache.set(config.dataSourceName, extracted);
      return extracted;
    } catch {
      return this.getTemplates(target);
    }
  }

  renderTemplate(template: string, runtimeContext: Record<string, unknown>): string {
    return this.renderTemplateWithCss(template, runtimeContext).html;
  }

  renderTemplateWithCss(
    template: string,
    runtimeContext: Record<string, unknown>,
  ): { html: string; cssText: string } {
    const source = String(template ?? '');
    if (!source.trim()) {
      return {
        html: '',
        cssText: '',
      };
    }
    const prepared = this.prepareTemplateSource(source);
    const context = this.dataService.buildRuntimeContext(runtimeContext);
    const withTemplateEvents = this.transformTemplateEventBindings(prepared.markup);
    try {
      const rendered = this.renderControlFlowBlocks(withTemplateEvents, context);
      return {
        html: this.sanitizeRenderedMarkup(this.renderTemplateIcons(rendered)),
        cssText: prepared.cssText,
      };
    } catch {
      const fallback = this.renderFallbackTemplate(withTemplateEvents, context);
      return {
        html: this.sanitizeRenderedMarkup(this.renderTemplateIcons(fallback)),
        cssText: prepared.cssText,
      };
    }
  }

  resolveTemplateCss(template: string, hostSelector = ''): string {
    const prepared = this.prepareTemplateSource(String(template ?? ''));
    if (!prepared.cssText) {
      return '';
    }
    const normalizedHostSelector = String(hostSelector ?? '').trim();
    if (!normalizedHostSelector) {
      return prepared.cssText;
    }
    return this.cssScopeService.scopeCssText(prepared.cssText, normalizedHostSelector);
  }

  setTemplateActionMap(map: Record<string, string>): void {
    const next = new Map<string, string>();
    if (map && typeof map === 'object') {
      Object.keys(map).forEach((name) => {
        const functionName = String(name ?? '').trim();
        const dataSourceName = String(map[name] ?? '').trim();
        if (!functionName || !dataSourceName) {
          return;
        }
        next.set(functionName, dataSourceName);
      });
    }
    this.templateActionDataSourceMap = next;
  }

  registerTemplateActionDataSource(functionName: string, dataSourceName: string): void {
    const normalizedFunctionName = String(functionName ?? '').trim();
    const normalizedDataSourceName = String(dataSourceName ?? '').trim();
    if (!normalizedFunctionName || !normalizedDataSourceName) {
      return;
    }
    this.templateActionDataSourceMap.set(normalizedFunctionName, normalizedDataSourceName);
  }

  async handleTemplateClickEvent(
    event: Event,
    runtimeContext: Record<string, unknown>,
    contextElement?: ElementBaseModel,
  ): Promise<boolean> {
    const target = event.target as HTMLElement | null;
    const eventNode = target?.closest?.(`[${this.templateClickAttrName}]`) as HTMLElement | null;
    if (!eventNode) {
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    if (this.isInteractionLocked(contextElement)) {
      return true;
    }
    const rawExpression = String(eventNode.getAttribute(this.templateClickAttrName) ?? '').trim();
    if (!rawExpression) {
      return true;
    }
    const expression = this.decodeTemplateEventExpression(rawExpression);
    await this.executeTemplateClickExpression(expression, runtimeContext, contextElement);
    return true;
  }

  escapeHtml(value: unknown): string {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  stringifyValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    }
    return String(value);
  }

  private normalizeTemplateFieldMappings(
    fieldMap?: Record<string, unknown> | null,
  ): [string, string][] {
    if (!fieldMap || typeof fieldMap !== 'object') {
      return [];
    }
    return Object.entries(fieldMap)
      .map(([slot, path]): [string, string] => [
        String(slot ?? '').trim(),
        String(path ?? '').trim(),
      ])
      .filter(([slot, path]) => slot.length > 0 && path.length > 0);
  }

  private isTemplateFieldSource(value: unknown): value is Record<string, unknown> | unknown[] {
    return Boolean(value) && typeof value === 'object';
  }

  private resolveTemplateFieldPathValue(
    runtimeContext: Record<string, unknown>,
    source: Record<string, unknown> | unknown[],
    rawPath: string,
  ): unknown {
    const path = String(rawPath ?? '').trim();
    if (!path) {
      return undefined;
    }

    const candidates = this.resolveTemplateFieldPathCandidates(path);
    for (const candidate of candidates) {
      const value = get(source, candidate);
      if (value !== undefined) {
        return value;
      }
    }
    for (const candidate of candidates) {
      const value = get(runtimeContext, candidate);
      if (value !== undefined) {
        return value;
      }
    }
    return undefined;
  }

  private resolveTemplateFieldPathCandidates(path: string): string[] {
    const candidates = [path];
    const dotPrefixMatch = path.match(/^(?:row|item|value)\s*\.\s*(.+)$/);
    if (dotPrefixMatch?.[1]) {
      candidates.push(dotPrefixMatch[1].trim());
    }
    const bracketPrefixMatch = path.match(/^(?:row|item|value)\s*\[\s*(['"])(.*?)\1\s*\](.*)$/);
    if (bracketPrefixMatch?.[2]) {
      candidates.push(`${bracketPrefixMatch[2].trim()}${String(bracketPrefixMatch[3] ?? '')}`);
    }
    return [...new Set(candidates.map((candidate) => candidate.trim()).filter(Boolean))];
  }

  private normalizeTemplate(value: unknown): ITemplateDefinition | null {
    if (!value || typeof value !== 'object') {
      return null;
    }
    const source = value as Record<string, unknown>;
    const name = String(source['name'] ?? source['code'] ?? '').trim();
    const content = String(source['content'] ?? '');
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
    return {
      name,
      title: title || undefined,
      description: description || undefined,
      content,
      css: css || undefined,
      requestBodyJson: requestBodyJson || undefined,
      extraJsonSettings: extraJsonSettings || undefined,
      tags: tags.length > 0 ? tags : undefined,
    };
  }

  private composeTemplateMarkup(template: ITemplateDefinition): string {
    const content = String(template?.content ?? '');
    const css = String(template?.css ?? '').trim();
    if (!css) {
      return content;
    }
    return `<style>${css}</style>\n${content}`;
  }

  private prepareTemplateSource(template: string): { markup: string; cssText: string } {
    const extracted = this.extractStyleBlocks(String(template ?? ''));
    return {
      markup: this.sanitizeTemplate(extracted.template),
      cssText: this.normalizeExtractedStyles(extracted.styles),
    };
  }

  private getStorageConfig(structure?: IStructure | null): {
    mode: TemplateStorageMode;

    localStorageKey: string;

    dataSourceName: string;

    dataPath: string;
  } {
    const rawMode = String(structure?.settings?.templateStorageMode ?? 'localStorage')
      .trim()
      .toLowerCase();
    const mode: TemplateStorageMode = rawMode === 'datasource' ? 'dataSource' : 'localStorage';
    const localStorageKey =
      String(structure?.settings?.templateStorageLocalKey ?? '').trim() ||
      this.defaultLocalStorageKey;
    const dataSourceName = String(structure?.settings?.templateStorageDataSourceName ?? '').trim();
    const dataPath = String(structure?.settings?.templateStorageDataPath ?? '').trim();
    return {
      mode,
      localStorageKey,
      dataSourceName,
      dataPath,
    };
  }

  private readTemplatesFromLocalStorage(storageKey: string): ITemplateDefinition[] {
    const key = String(storageKey ?? '').trim() || this.defaultLocalStorageKey;
    const raw = localStorage.getItem(key);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      return this.extractTemplatesFromUnknown(parsed);
    } catch {
      return [];
    }
  }

  private writeTemplatesToLocalStorage(storageKey: string, templates: ITemplateDefinition[]): void {
    const key = String(storageKey ?? '').trim() || this.defaultLocalStorageKey;
    localStorage.setItem(key, JSON.stringify(templates));
  }

  private readTemplatesFromDataSource(
    config: {
      dataSourceName: string;

      dataPath: string;
    },
    structure?: IStructure | null,
  ): ITemplateDefinition[] {
    const sourceName = String(config.dataSourceName ?? '').trim();
    if (!sourceName) {
      return this.readTemplatesFromLocalStorage(this.buildDataSourceFallbackKey('unassigned'));
    }
    if (this.dataSourceTemplatesCache.has(sourceName)) {
      return [...(this.dataSourceTemplatesCache.get(sourceName) ?? [])];
    }
    const source = this.findDataSource(sourceName, structure);
    if (!source) {
      const fallback = this.readTemplatesFromLocalStorage(
        this.buildDataSourceFallbackKey(sourceName),
      );
      this.dataSourceTemplatesCache.set(sourceName, fallback);
      return fallback;
    }
    if (
      String(source.type ?? '')
        .trim()
        .toLowerCase() === 'local'
    ) {
      const localMode = String(source.params?.['localMode'] ?? 'json')
        .trim()
        .toLowerCase();
      if (localMode === 'datapath') {
        const dataPath = String(source.params?.['dataPath'] ?? '').trim();
        const valueFromData = dataPath ? this.dataService.getValue(dataPath) : undefined;
        const extracted = this.extractTemplatesFromUnknown(valueFromData, config.dataPath);
        this.dataSourceTemplatesCache.set(sourceName, extracted);
        return extracted;
      }
      const rawJson = source.params?.['dataJson'] ?? source.params?.['data'];
      let parsedJson: unknown = rawJson;
      if (typeof rawJson === 'string') {
        try {
          parsedJson = JSON.parse(rawJson);
        } catch {
          parsedJson = [];
        }
      }
      const extracted = this.extractTemplatesFromUnknown(parsedJson, config.dataPath);
      this.dataSourceTemplatesCache.set(sourceName, extracted);
      return extracted;
    }
    const fallback = this.readTemplatesFromLocalStorage(
      this.buildDataSourceFallbackKey(sourceName),
    );
    this.dataSourceTemplatesCache.set(sourceName, fallback);
    return fallback;
  }

  private writeTemplatesToDataSource(
    config: {
      dataSourceName: string;

      dataPath: string;
    },
    structure: IStructure | null | undefined,
    templates: ITemplateDefinition[],
  ): void {
    const sourceName = String(config.dataSourceName ?? '').trim();
    if (!sourceName) {
      this.writeTemplatesToLocalStorage(this.buildDataSourceFallbackKey('unassigned'), templates);
      return;
    }
    this.dataSourceTemplatesCache.set(sourceName, [...templates]);
    const source = this.findDataSource(sourceName, structure);
    if (!source) {
      this.writeTemplatesToLocalStorage(this.buildDataSourceFallbackKey(sourceName), templates);
      return;
    }
    if (
      String(source.type ?? '')
        .trim()
        .toLowerCase() !== 'local'
    ) {
      this.writeTemplatesToLocalStorage(this.buildDataSourceFallbackKey(sourceName), templates);
      return;
    }
    source.params = source.params ?? {};
    source.params['localMode'] = 'json';
    if (config.dataPath) {
      const currentJson = this.parseJsonSafely(source.params['dataJson']) ?? {};
      const nextJson = this.setByPath(currentJson, config.dataPath, templates);
      source.params['dataJson'] = JSON.stringify(nextJson, null, 2);
      return;
    }
    source.params['dataJson'] = JSON.stringify(templates, null, 2);
  }

  private persistTemplates(templates: ITemplateDefinition[], structure?: IStructure | null): void {
    const target = structure ?? this.resolveCurrentStructure();
    this.writeTemplatesToStructure(target, templates);
    const config = this.getStorageConfig(target);
    if (config.mode === 'localStorage') {
      this.writeTemplatesToLocalStorage(config.localStorageKey, templates);
      return;
    }
    this.writeTemplatesToDataSource(config, target, templates);
  }

  private readTemplatesFromStructure(structure?: IStructure | null): ITemplateDefinition[] {
    if (!structure || typeof structure !== 'object') {
      return [];
    }
    const source = structure.settings?.templates;
    if (!Array.isArray(source)) {
      return [];
    }
    return source
      .map((template) => this.normalizeTemplate(template))
      .filter((template): template is ITemplateDefinition => Boolean(template));
  }

  private writeTemplatesToStructure(
    structure: IStructure | null | undefined,
    templates: ITemplateDefinition[],
  ): void {
    if (!structure || typeof structure !== 'object') {
      return;
    }
    if (!structure.settings || typeof structure.settings !== 'object') {
      structure.settings = {
        width: '1182',
        language: 'en',
      };
    }
    structure.settings.templates = (templates ?? []).map((template) => ({
      ...template,
    }));
  }

  private areTemplateSnapshotsEqual(
    left: ITemplateDefinition[],
    right: ITemplateDefinition[],
  ): boolean {
    return this.serializeTemplateSnapshot(left) === this.serializeTemplateSnapshot(right);
  }

  private serializeTemplateSnapshot(templates: ITemplateDefinition[]): string {
    const normalized = (templates ?? [])
      .map((template) => ({
        name: String(template?.name ?? '').trim(),
        title: String(template?.title ?? '').trim(),
        description: String(template?.description ?? '').trim(),
        content: String(template?.content ?? '').trim(),
        css: String(template?.css ?? '').trim(),
        requestBodyJson: String(template?.requestBodyJson ?? '').trim(),
        extraJsonSettings: String(template?.extraJsonSettings ?? '').trim(),
        tags: Array.isArray(template?.tags)
          ? template.tags.map((tag) => String(tag ?? '').trim()).filter((tag) => tag.length > 0)
          : [],
      }))
      .filter((template) => template.name.length > 0 && template.content.length > 0)
      .sort((leftItem, rightItem) => leftItem.name.localeCompare(rightItem.name));
    return JSON.stringify(normalized);
  }

  private extractTemplatesFromUnknown(source: unknown, path?: string): ITemplateDefinition[] {
    const target = path ? get(source as Record<string, unknown>, path) : source;
    if (!Array.isArray(target)) {
      return [];
    }
    return target
      .map((template) => this.normalizeTemplate(template))
      .filter((template): template is ITemplateDefinition => Boolean(template));
  }

  private buildDataSourceFallbackKey(sourceName: string): string {
    return `${this.defaultLocalStorageKey}.dataSource.${sourceName}`;
  }

  private findDataSource(
    sourceName: string,
    structure?: IStructure | null,
  ): DataSourceModel | null {
    const dataSources =
      structure?.dataSources ??
      this.structureService.getStructure()?.dataSources ??
      this.structureService.getPreviewStructure()?.dataSources ??
      [];
    return dataSources.find((source) => String(source?.name ?? '').trim() === sourceName) ?? null;
  }

  private parseJsonSafely(value: unknown): Record<string, unknown> | null {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return { ...(value as Record<string, unknown>) };
    }
    const raw = String(value ?? '').trim();
    if (!raw) {
      return {};
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
    return {};
  }

  private setByPath(
    target: Record<string, unknown>,
    path: string,
    value: unknown,
  ): Record<string, unknown> {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return target;
    }
    const segments = normalizedPath.split('.').filter((segment) => segment.length > 0);
    if (segments.length === 0) {
      return target;
    }
    const output = { ...target };
    let cursor: Record<string, unknown> = output;
    for (let index = 0; index < segments.length; index++) {
      const key = segments[index];
      const isLast = index === segments.length - 1;
      if (isLast) {
        cursor[key] = value;
        break;
      }
      const next = cursor[key];
      if (!next || typeof next !== 'object' || Array.isArray(next)) {
        cursor[key] = {};
      }
      cursor = cursor[key] as Record<string, unknown>;
    }
    return output;
  }

  private sanitizeTemplate(template: string): string {
    return String(template ?? '')
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
      .replace(/<(iframe|object|embed|link|meta|base)\b[\s\S]*?>[\s\S]*?<\/\1>/gi, '')
      .replace(/<(iframe|object|embed|link|meta|base)\b[^>]*\/?>/gi, '')
      .replace(/@else\s+if(?=\s*\()/gi, '@else @if')
      .replace(/\son[a-z0-9_-]+\s*=/gi, ' data-removed=')
      .replace(/\sstyle\s*=/gi, ' data-removed-style=')
      .replace(/\ssrcdoc\s*=/gi, ' data-removed-srcdoc=');
  }

  private transformTemplateEventBindings(template: string): string {
    return template.replace(
      /\(\s*click\s*\)\s*=\s*("([^"]*)"|'([^']*)')/gi,
      (_match: string, _fullValue: string, doubleQuoted: string, singleQuoted: string) => {
        const expression = String(doubleQuoted ?? singleQuoted ?? '').trim();
        if (!expression) {
          return '';
        }
        const encodedExpression = this.encodeTemplateEventExpression(expression);
        return `${this.templateClickAttrName}="${encodedExpression}"`;
      },
    );
  }

  private encodeTemplateEventExpression(expression: string): string {
    return encodeURIComponent(String(expression ?? '').trim());
  }

  private decodeTemplateEventExpression(value: string): string {
    try {
      return decodeURIComponent(String(value ?? ''));
    } catch {
      return String(value ?? '');
    }
  }

  private renderControlFlowBlocks(
    template: string,
    runtimeContext: Record<string, unknown>,
  ): string {
    return this.renderTemplateSegment(template, { ...(runtimeContext ?? {}) });
  }

  private renderTemplateSegment(template: string, scope: Record<string, unknown>): string {
    let cursor = 0;
    let output = '';
    let localScope = { ...(scope ?? {}) };
    while (cursor < template.length) {
      const directiveStart = this.findNextDirectiveStart(template, cursor);
      if (directiveStart < 0) {
        output += this.renderTextSegment(template.slice(cursor), localScope);
        break;
      }
      output += this.renderTextSegment(template.slice(cursor, directiveStart), localScope);
      const parsed = this.parseDirective(template, directiveStart, localScope);
      if (!parsed) {
        output += this.renderTextSegment(
          template.slice(directiveStart, directiveStart + 1),
          localScope,
        );
        cursor = directiveStart + 1;
        continue;
      }
      output += parsed.output;
      cursor = parsed.endIndex;
      if (parsed.scope) {
        localScope = parsed.scope;
      }
    }
    return output;
  }

  private renderTextSegment(segment: string, runtimeContext: Record<string, unknown>): string {
    if (!segment) {
      return '';
    }
    const withTranslationTokens = this.replaceTranslationTokens(segment, runtimeContext);
    const withInterpolations = this.replaceInterpolations(withTranslationTokens, runtimeContext);
    const withLegacyTokens = this.replaceLegacyTokens(withInterpolations, runtimeContext);
    return this.applyConditionalClassBindings(withLegacyTokens, runtimeContext);
  }

  private findNextDirectiveStart(source: string, fromIndex: number): number {
    let candidateIndex = source.indexOf('@', fromIndex);
    while (candidateIndex >= 0) {
      if (
        this.hasDirectivePrefix(source, candidateIndex, '@if') ||
        this.hasDirectivePrefix(source, candidateIndex, '@for') ||
        this.hasDirectivePrefix(source, candidateIndex, '@switch') ||
        this.hasDirectivePrefix(source, candidateIndex, '@let')
      ) {
        return candidateIndex;
      }
      candidateIndex = source.indexOf('@', candidateIndex + 1);
    }
    return -1;
  }

  private hasDirectivePrefix(source: string, index: number, token: string): boolean {
    if (!source.startsWith(token, index)) {
      return false;
    }
    if (index > 0 && /[a-zA-Z0-9_]/.test(source[index - 1])) {
      return false;
    }
    return true;
  }

  private parseDirective(
    source: string,
    startIndex: number,
    runtimeContext: Record<string, unknown>,
  ): {
    output: string;

    endIndex: number;

    scope?: Record<string, unknown>;
  } | null {
    if (this.hasDirectivePrefix(source, startIndex, '@let')) {
      return this.parseLetDirective(source, startIndex, runtimeContext);
    }
    if (this.hasDirectivePrefix(source, startIndex, '@if')) {
      const parsed = this.parseIfBlock(source, startIndex);
      if (!parsed) {
        return null;
      }
      const conditionResult = this.evaluateCondition(parsed.condition, runtimeContext);
      const selectedBlock = conditionResult ? parsed.thenBlock : (parsed.elseBlock ?? '');
      return {
        output: this.renderTemplateSegment(selectedBlock, { ...runtimeContext }),
        endIndex: parsed.endIndex,
      };
    }
    if (this.hasDirectivePrefix(source, startIndex, '@for')) {
      const parsed = this.parseForBlock(source, startIndex);
      if (!parsed) {
        return null;
      }
      const iterable = this.normalizeIterable(
        this.evaluateExpression(parsed.iterableExpression, runtimeContext),
      );
      if (iterable.length === 0) {
        return {
          output: parsed.emptyBlock
            ? this.renderTemplateSegment(parsed.emptyBlock, { ...runtimeContext })
            : '',
          endIndex: parsed.endIndex,
        };
      }
      let rendered = '';
      const count = iterable.length;
      iterable.forEach((item, index) => {
        const loopScope: Record<string, unknown> = {
          ...runtimeContext,
          [parsed.itemName]: item,
          $index: index,
          $count: count,
          $first: index === 0,
          $last: index === count - 1,
          $even: index % 2 === 0,
          $odd: index % 2 !== 0,
        };
        parsed.letAliases.forEach((alias) => {
          loopScope[alias.name] = this.resolveForAliasValue(alias.expression, loopScope);
        });
        rendered += this.renderTemplateSegment(parsed.body, loopScope);
      });
      return {
        output: rendered,
        endIndex: parsed.endIndex,
      };
    }
    if (this.hasDirectivePrefix(source, startIndex, '@switch')) {
      const parsed = this.parseSwitchBlock(source, startIndex);
      if (!parsed) {
        return null;
      }
      const switchValue = this.evaluateExpression(parsed.expression, runtimeContext);
      const matchedCase = parsed.cases.find((candidate) => {
        const caseValue = this.evaluateExpression(candidate.expression, runtimeContext);
        return switchValue === caseValue;
      });
      const selectedBlock = matchedCase?.block ?? parsed.defaultBlock ?? '';
      return {
        output: this.renderTemplateSegment(selectedBlock, { ...runtimeContext }),
        endIndex: parsed.endIndex,
      };
    }
    return null;
  }

  private parseLetDirective(
    source: string,
    startIndex: number,
    runtimeContext: Record<string, unknown>,
  ): {
    output: string;

    endIndex: number;

    scope?: Record<string, unknown>;
  } | null {
    if (!this.hasDirectivePrefix(source, startIndex, '@let')) {
      return null;
    }
    let cursor = this.skipWhitespace(source, startIndex + '@let'.length);
    const nameMatch = source.slice(cursor).match(/^([a-zA-Z_$][\w$]*)/);
    if (!nameMatch) {
      return null;
    }
    const variableName = String(nameMatch[1] ?? '').trim();
    if (!variableName) {
      return null;
    }
    cursor += nameMatch[0].length;
    cursor = this.skipWhitespace(source, cursor);
    if (source[cursor] !== '=') {
      return null;
    }
    cursor += 1;
    const statementEnd = this.findStatementTerminator(source, cursor);
    if (statementEnd < 0) {
      return null;
    }
    const expression = source.slice(cursor, statementEnd).trim();
    const value = this.evaluateExpression(expression, runtimeContext);
    return {
      output: '',
      endIndex: statementEnd + 1,
      scope: {
        ...runtimeContext,
        [variableName]: value,
      },
    };
  }

  private parseIfBlock(
    source: string,
    startIndex: number,
  ): {
    condition: string;

    thenBlock: string;

    elseBlock?: string;

    endIndex: number;
  } | null {
    if (!source.startsWith('@if', startIndex)) {
      return null;
    }
    const openParenIndex = this.skipWhitespace(source, startIndex + 3);
    if (source[openParenIndex] !== '(') {
      return null;
    }
    const closeParenIndex = this.findMatchingToken(source, openParenIndex, '(', ')');
    if (closeParenIndex < 0) {
      return null;
    }
    const condition = source.slice(openParenIndex + 1, closeParenIndex).trim();
    let cursor = this.skipWhitespace(source, closeParenIndex + 1);
    if (source[cursor] !== '{') {
      return null;
    }
    const thenBlockEnd = this.findMatchingToken(source, cursor, '{', '}');
    if (thenBlockEnd < 0) {
      return null;
    }
    const thenBlock = source.slice(cursor + 1, thenBlockEnd);
    cursor = this.skipWhitespace(source, thenBlockEnd + 1);
    if (!source.startsWith('@else', cursor)) {
      return {
        condition,
        thenBlock,
        endIndex: cursor,
      };
    }
    cursor = this.skipWhitespace(source, cursor + '@else'.length);
    if (source.startsWith('@if', cursor)) {
      const elseIfBlock = this.parseIfBlock(source, cursor);
      if (!elseIfBlock) {
        return {
          condition,
          thenBlock,
          endIndex: cursor,
        };
      }
      const rawElseBlock = source.slice(cursor, elseIfBlock.endIndex);
      return {
        condition,
        thenBlock,
        elseBlock: rawElseBlock,
        endIndex: elseIfBlock.endIndex,
      };
    }
    if (source[cursor] !== '{') {
      return {
        condition,
        thenBlock,
        endIndex: cursor,
      };
    }
    const elseBlockEnd = this.findMatchingToken(source, cursor, '{', '}');
    if (elseBlockEnd < 0) {
      return {
        condition,
        thenBlock,
        endIndex: cursor,
      };
    }
    const elseBlock = source.slice(cursor + 1, elseBlockEnd);
    return {
      condition,
      thenBlock,
      elseBlock,
      endIndex: elseBlockEnd + 1,
    };
  }

  private parseForBlock(
    source: string,
    startIndex: number,
  ): {
    itemName: string;

    iterableExpression: string;

    body: string;

    emptyBlock?: string;

    letAliases: Array<{
      name: string;

      expression: string;
    }>;

    endIndex: number;
  } | null {
    if (!this.hasDirectivePrefix(source, startIndex, '@for')) {
      return null;
    }
    const openParenIndex = this.skipWhitespace(source, startIndex + '@for'.length);
    if (source[openParenIndex] !== '(') {
      return null;
    }
    const closeParenIndex = this.findMatchingToken(source, openParenIndex, '(', ')');
    if (closeParenIndex < 0) {
      return null;
    }
    const header = source.slice(openParenIndex + 1, closeParenIndex).trim();
    let cursor = this.skipWhitespace(source, closeParenIndex + 1);
    if (source[cursor] !== '{') {
      return null;
    }
    const bodyEnd = this.findMatchingToken(source, cursor, '{', '}');
    if (bodyEnd < 0) {
      return null;
    }
    const body = source.slice(cursor + 1, bodyEnd);
    cursor = this.skipWhitespace(source, bodyEnd + 1);
    let emptyBlock: string | undefined;
    if (this.hasDirectivePrefix(source, cursor, '@empty')) {
      cursor = this.skipWhitespace(source, cursor + '@empty'.length);
      if (source[cursor] === '{') {
        const emptyEnd = this.findMatchingToken(source, cursor, '{', '}');
        if (emptyEnd >= 0) {
          emptyBlock = source.slice(cursor + 1, emptyEnd);
          cursor = emptyEnd + 1;
        }
      }
    }
    const segments = this.splitTopLevelSegments(header, ';')
      .map((segment) => segment.trim())
      .filter((segment) => segment.length > 0);
    if (segments.length === 0) {
      return null;
    }
    const ofMatch = segments[0].match(/^([a-zA-Z_$][\w$]*)\s+of\s+([\s\S]+)$/);
    if (!ofMatch) {
      return null;
    }
    const itemName = String(ofMatch[1] ?? '').trim();
    const iterableExpression = String(ofMatch[2] ?? '').trim();
    if (!itemName || !iterableExpression) {
      return null;
    }
    const letAliases: Array<{
      name: string;

      expression: string;
    }> = [];
    segments.slice(1).forEach((segment) => {
      const normalized = segment.trim();
      if (!normalized.toLowerCase().startsWith('let ')) {
        return;
      }
      const declarations = this.splitTopLevelSegments(normalized.slice(4), ',')
        .map((declaration) => declaration.trim())
        .filter((declaration) => declaration.length > 0);
      declarations.forEach((declaration) => {
        const match = declaration.match(/^([a-zA-Z_$][\w$]*)\s*=\s*([\s\S]+)$/);
        if (!match) {
          return;
        }
        const name = String(match[1] ?? '').trim();
        const expression = String(match[2] ?? '').trim();
        if (!name || !expression) {
          return;
        }
        letAliases.push({ name, expression });
      });
    });
    return {
      itemName,
      iterableExpression,
      body,
      emptyBlock,
      letAliases,
      endIndex: cursor,
    };
  }

  private parseSwitchBlock(
    source: string,
    startIndex: number,
  ): {
    expression: string;

    cases: Array<{
      expression: string;

      block: string;
    }>;

    defaultBlock?: string;

    endIndex: number;
  } | null {
    if (!this.hasDirectivePrefix(source, startIndex, '@switch')) {
      return null;
    }
    const openParenIndex = this.skipWhitespace(source, startIndex + '@switch'.length);
    if (source[openParenIndex] !== '(') {
      return null;
    }
    const closeParenIndex = this.findMatchingToken(source, openParenIndex, '(', ')');
    if (closeParenIndex < 0) {
      return null;
    }
    const expression = source.slice(openParenIndex + 1, closeParenIndex).trim();
    let cursor = this.skipWhitespace(source, closeParenIndex + 1);
    if (source[cursor] !== '{') {
      return null;
    }
    const switchEnd = this.findMatchingToken(source, cursor, '{', '}');
    if (switchEnd < 0) {
      return null;
    }
    const switchBody = source.slice(cursor + 1, switchEnd);
    const cases: Array<{
      expression: string;

      block: string;
    }> = [];
    let defaultBlock: string | undefined;
    let bodyCursor = 0;
    while (bodyCursor < switchBody.length) {
      bodyCursor = this.skipWhitespace(switchBody, bodyCursor);
      if (this.hasDirectivePrefix(switchBody, bodyCursor, '@case')) {
        const caseOpenParen = this.skipWhitespace(switchBody, bodyCursor + '@case'.length);
        if (switchBody[caseOpenParen] !== '(') {
          bodyCursor += 1;
          continue;
        }
        const caseCloseParen = this.findMatchingToken(switchBody, caseOpenParen, '(', ')');
        if (caseCloseParen < 0) {
          bodyCursor += 1;
          continue;
        }
        const caseExpression = switchBody.slice(caseOpenParen + 1, caseCloseParen).trim();
        let caseCursor = this.skipWhitespace(switchBody, caseCloseParen + 1);
        if (switchBody[caseCursor] !== '{') {
          bodyCursor = caseCloseParen + 1;
          continue;
        }
        const caseBlockEnd = this.findMatchingToken(switchBody, caseCursor, '{', '}');
        if (caseBlockEnd < 0) {
          bodyCursor = caseCursor + 1;
          continue;
        }
        cases.push({
          expression: caseExpression,
          block: switchBody.slice(caseCursor + 1, caseBlockEnd),
        });
        bodyCursor = caseBlockEnd + 1;
        continue;
      }
      if (this.hasDirectivePrefix(switchBody, bodyCursor, '@default')) {
        let defaultCursor = this.skipWhitespace(switchBody, bodyCursor + '@default'.length);
        if (switchBody[defaultCursor] !== '{') {
          bodyCursor += 1;
          continue;
        }
        const defaultEnd = this.findMatchingToken(switchBody, defaultCursor, '{', '}');
        if (defaultEnd < 0) {
          bodyCursor = defaultCursor + 1;
          continue;
        }
        defaultBlock = switchBody.slice(defaultCursor + 1, defaultEnd);
        bodyCursor = defaultEnd + 1;
        continue;
      }
      bodyCursor += 1;
    }
    return {
      expression,
      cases,
      defaultBlock,
      endIndex: switchEnd + 1,
    };
  }

  private findStatementTerminator(source: string, startIndex: number): number {
    let quote: "'" | '"' | '`' | null = null;
    let escaped = false;
    let parenDepth = 0;
    let braceDepth = 0;
    let bracketDepth = 0;
    for (let index = startIndex; index < source.length; index++) {
      const char = source[index];
      if (quote) {
        if (escaped) {
          escaped = false;
          continue;
        }
        if (char === '\\') {
          escaped = true;
          continue;
        }
        if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === "'" || char === '"' || char === '`') {
        quote = char as "'" | '"' | '`';
        continue;
      }
      if (char === '(') parenDepth += 1;
      if (char === ')') parenDepth -= 1;
      if (char === '{') braceDepth += 1;
      if (char === '}') braceDepth -= 1;
      if (char === '[') bracketDepth += 1;
      if (char === ']') bracketDepth -= 1;
      if (char === ';' && parenDepth <= 0 && braceDepth <= 0 && bracketDepth <= 0) {
        return index;
      }
    }
    return -1;
  }

  private splitTopLevelSegments(value: string, separator: string): string[] {
    const output: string[] = [];
    let quote: "'" | '"' | '`' | null = null;
    let escaped = false;
    let parenDepth = 0;
    let braceDepth = 0;
    let bracketDepth = 0;
    let segmentStart = 0;
    for (let index = 0; index < value.length; index++) {
      const char = value[index];
      if (quote) {
        if (escaped) {
          escaped = false;
          continue;
        }
        if (char === '\\') {
          escaped = true;
          continue;
        }
        if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === "'" || char === '"' || char === '`') {
        quote = char as "'" | '"' | '`';
        continue;
      }
      if (char === '(') parenDepth += 1;
      if (char === ')') parenDepth -= 1;
      if (char === '{') braceDepth += 1;
      if (char === '}') braceDepth -= 1;
      if (char === '[') bracketDepth += 1;
      if (char === ']') bracketDepth -= 1;
      if (char === separator && parenDepth <= 0 && braceDepth <= 0 && bracketDepth <= 0) {
        output.push(value.slice(segmentStart, index));
        segmentStart = index + 1;
      }
    }
    output.push(value.slice(segmentStart));
    return output;
  }

  private normalizeIterable(value: unknown): unknown[] {
    if (Array.isArray(value)) {
      return value;
    }
    if (typeof value === 'string') {
      return Array.from(value);
    }
    if (value && typeof value === 'object') {
      const maybeIterable = value as {
        [Symbol.iterator]?: () => Iterator<unknown>;
      };
      if (typeof maybeIterable[Symbol.iterator] === 'function') {
        try {
          return Array.from(value as Iterable<unknown>);
        } catch {
          return [];
        }
      }
      return Object.values(value as Record<string, unknown>);
    }
    return [];
  }

  private resolveForAliasValue(
    expression: string,
    runtimeContext: Record<string, unknown>,
  ): unknown {
    const normalized = String(expression ?? '').trim();
    if (!normalized) {
      return '';
    }
    if (Object.prototype.hasOwnProperty.call(runtimeContext, normalized)) {
      return runtimeContext[normalized];
    }
    return this.evaluateExpression(normalized, runtimeContext);
  }

  private replaceInterpolations(template: string, runtimeContext: Record<string, unknown>): string {
    return template.replace(/\{\{([\s\S]*?)\}\}/g, (_: string, expression: string) => {
      const value = this.evaluateExpression(expression, runtimeContext);
      return this.escapeHtml(this.stringifyValue(value));
    });
  }

  private replaceTranslationTokens(
    template: string,
    runtimeContext: Record<string, unknown>,
  ): string {
    return template.replace(
      /\[\[\s*([^[\]|]+?)\s*(?:\|\s*([^[\]]+?)\s*)?\]\]/g,
      (_match, rawKey, rawFallback) => {
        const keyExpression = String(rawKey ?? '').trim();
        if (!keyExpression) {
          return '';
        }
        const keyValue = this.evaluateExpression(keyExpression, runtimeContext);
        const key = String(keyValue ?? keyExpression).trim();
        const fallback = String(rawFallback ?? '').trim() || undefined;
        return this.escapeHtml(this.translateTemplateText(key, fallback));
      },
    );
  }

  private replaceLegacyTokens(template: string, runtimeContext: Record<string, unknown>): string {
    return template.replace(/(?<!\{)\{([^{}\n]+)\}(?!\})/g, (match: string, token: string) => {
      const normalizedToken = String(token ?? '').trim();
      if (!/^[a-zA-Z0-9_.[\]]+$/.test(normalizedToken)) {
        return match;
      }
      const value = this.evaluateExpression(normalizedToken, runtimeContext);
      return this.escapeHtml(this.stringifyValue(value));
    });
  }

  private evaluateCondition(
    rawExpression: string,
    runtimeContext: Record<string, unknown>,
  ): boolean {
    const result = this.evaluateExpression(rawExpression, runtimeContext);
    return Boolean(result);
  }

  private evaluateExpression(
    rawExpression: string,
    runtimeContext: Record<string, unknown>,
  ): unknown {
    const translationCall = this.parseTranslationCall(rawExpression);
    if (translationCall) {
      return this.translateTemplateText(translationCall.key, translationCall.fallback);
    }
    const normalizedExpression = this.normalizeExpression(rawExpression);
    if (!normalizedExpression) {
      return '';
    }
    if (Object.prototype.hasOwnProperty.call(runtimeContext, normalizedExpression)) {
      return runtimeContext[normalizedExpression];
    }
    try {
      return this.expressionService.runPropertyConditionSync(runtimeContext, normalizedExpression);
    } catch {
      return get(
        runtimeContext,
        normalizedExpression,
        this.dataService.getValue(normalizedExpression),
      );
    }
  }

  private extractStyleBlocks(template: string): { template: string; styles: string[] } {
    const styles: string[] = [];
    const processed = String(template ?? '').replace(
      /<style\b[^>]*>[\s\S]*?<\/style>/gi,
      (match: string) => {
        styles.push(match);
        return '';
      },
    );
    return {
      template: processed,
      styles,
    };
  }

  private normalizeExtractedStyles(styles: string[]): string {
    if (!Array.isArray(styles) || styles.length === 0) {
      return '';
    }
    return styles
      .map((styleBlock) =>
        String(styleBlock ?? '')
          .replace(/^<style\b[^>]*>/i, '')
          .replace(/<\/style>\s*$/i, ''),
      )
      .map((cssText) => this.markupSecurityService.sanitizeCssText(cssText))
      .map((cssText) => cssText.trim())
      .filter((cssText) => cssText.length > 0)
      .join('\n\n');
  }

  private restoreStyleBlocks(renderedMarkup: string, styles: string[]): string {
    const normalizedMarkup = String(renderedMarkup ?? '');
    if (!Array.isArray(styles) || styles.length === 0) {
      return normalizedMarkup;
    }
    const prefix = styles.join('\n');
    if (!normalizedMarkup.trim()) {
      return prefix;
    }
    return `${prefix}\n${normalizedMarkup}`;
  }

  // Icons can't be inlined as real <svg> here: this markup still has to pass through
  // sanitizeRenderedMarkup() (Angular's DomSanitizer), whose hardcoded tag allowlist has no
  // <svg>/<path>/etc and no custom elements, so any inline SVG (or the raw <nvb-icon> tag
  // itself) gets stripped there regardless of what we do in this method. Instead we rewrite
  // <nvb-icon> into the one shape that's guaranteed to survive that sanitizer intact - the
  // real NvbIcon component's own host class, with the icon name as plain text (class and text
  // nodes always survive; a fresh custom element would not) - and let IconSvgService resolve
  // the actual SVG afterwards, once this markup is mounted in the live DOM (see
  // IconSvgService.applyIconSlots(), wired into DomInstrumentationService.instrument()).
  private renderTemplateIcons(renderedMarkup: string): string {
    const normalizedMarkup = String(renderedMarkup ?? '');
    if (!normalizedMarkup.trim()) {
      return normalizedMarkup;
    }
    if (!/<nvb-icon\b/i.test(normalizedMarkup)) {
      return normalizedMarkup;
    }
    const documentRef = this.documentRef as Document | null;
    if (!documentRef || typeof documentRef.createElement !== 'function') {
      return normalizedMarkup;
    }
    const host = documentRef.createElement('div');
    host.innerHTML = this.markupSecurityService.sanitizeHtmlForParsing(normalizedMarkup);
    host
      .querySelectorAll('nvb-icon')
      .forEach((node) => this.replaceTemplateNvbIconNode(node as HTMLElement));
    return host.innerHTML;
  }

  private replaceTemplateNvbIconNode(node: HTMLElement): void {
    const iconName = this.resolveTemplateNvbIconName(node);
    if (!iconName || !this.iconSvgService.getSvg(iconName)) {
      node.remove();
      return;
    }
    const documentRef = node.ownerDocument ?? (this.documentRef as Document | null);
    if (!documentRef || typeof documentRef.createElement !== 'function') {
      return;
    }
    const host = documentRef.createElement('span');
    const extraClassName = String(node.getAttribute('class') ?? '').trim();
    host.className = ['nvb-icon-svg', extraClassName].filter((part) => part.length > 0).join(' ');
    const title = String(node.getAttribute('title') ?? '').trim();
    if (title) {
      host.setAttribute('title', title);
    }
    const ariaLabel = String(
      node.getAttribute('aria-label') ?? node.getAttribute('ariaLabel') ?? '',
    ).trim();
    if (ariaLabel) {
      host.setAttribute('role', 'img');
      host.setAttribute('aria-label', ariaLabel);
    } else {
      host.setAttribute('aria-hidden', 'true');
    }
    host.textContent = iconName;
    node.replaceWith(host);
  }

  private sanitizeRenderedMarkup(markup: string): string {
    return this.markupSecurityService.sanitizeTemplateHtml(markup);
  }

  private resolveTemplateNvbIconName(node: HTMLElement): string {
    const fromAttributes = String(
      node.getAttribute('name') ??
        node.getAttribute('icon') ??
        node.getAttribute('data-icon') ??
        '',
    ).trim();
    if (fromAttributes) {
      return fromAttributes;
    }
    const fromText = String(node.textContent ?? '').trim();
    return fromText || 'help';
  }

  private renderFallbackTemplate(
    template: string,
    runtimeContext: Record<string, unknown>,
  ): string {
    const withTranslationTokens = this.replaceTranslationTokens(template, runtimeContext);
    const withInterpolations = this.replaceInterpolations(withTranslationTokens, runtimeContext);
    const withLegacyTokens = this.replaceLegacyTokens(withInterpolations, runtimeContext);
    return this.applyConditionalClassBindings(withLegacyTokens, runtimeContext);
  }

  private applyConditionalClassBindings(
    segment: string,
    runtimeContext: Record<string, unknown>,
  ): string {
    if (!segment.includes('[class.')) {
      return segment;
    }
    return segment.replace(/<[^<>]+>/g, (tag: string) =>
      this.resolveConditionalClassTag(tag, runtimeContext),
    );
  }

  private resolveConditionalClassTag(tag: string, runtimeContext: Record<string, unknown>): string {
    if (!tag.includes('[class.') || tag.startsWith('</') || tag.startsWith('<!')) {
      return tag;
    }
    const matches = Array.from(
      tag.matchAll(/\s\[class\.([A-Za-z0-9_-]+)\]\s*=\s*("([^"]*)"|'([^']*)')/g),
    );
    if (matches.length === 0) {
      return tag;
    }
    const activeClasses = matches
      .map((match) => ({
        className: String(match[1] ?? '').trim(),
        expression: String(match[3] ?? match[4] ?? '').trim(),
      }))
      .filter((entry) => entry.className.length > 0 && entry.expression.length > 0)
      .filter((entry) => this.evaluateCondition(entry.expression, runtimeContext))
      .map((entry) => entry.className);
    const withoutConditionalBindings = tag.replace(
      /\s\[class\.[A-Za-z0-9_-]+\]\s*=\s*("([^"]*)"|'([^']*)')/g,
      '',
    );
    if (activeClasses.length === 0) {
      return withoutConditionalBindings;
    }
    return this.mergeConditionalClasses(withoutConditionalBindings, activeClasses);
  }

  private mergeConditionalClasses(tag: string, classes: string[]): string {
    const normalizedClasses = Array.from(
      new Set(
        classes.map((entry) => String(entry ?? '').trim()).filter((entry) => entry.length > 0),
      ),
    );
    if (normalizedClasses.length === 0) {
      return tag;
    }
    const classMatch = tag.match(/\sclass\s*=\s*("([^"]*)"|'([^']*)')/i);
    if (classMatch) {
      const quote = classMatch[2] !== undefined ? '"' : "'";
      const existingRaw = classMatch[2] ?? classMatch[3] ?? '';
      const existingClasses = existingRaw
        .split(/\s+/)
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
      const mergedClasses = Array.from(new Set([...existingClasses, ...normalizedClasses]));
      return tag.replace(classMatch[0], ` class=${quote}${mergedClasses.join(' ')}${quote}`);
    }
    const insertIndex = tag.endsWith('/>') ? tag.length - 2 : tag.length - 1;
    return `${tag.slice(0, insertIndex)} class="${normalizedClasses.join(' ')}"${tag.slice(insertIndex)}`;
  }

  private parseTranslationCall(rawExpression: string): { key: string; fallback?: string } | null {
    const match = String(rawExpression ?? '')
      .trim()
      .match(/^t(?:r)?\(\s*(['"`])([\s\S]*?)\1(?:\s*,\s*(['"`])([\s\S]*?)\3)?\s*\)$/);
    if (!match) {
      return null;
    }
    const key = String(match[2] ?? '').trim();
    if (!key) {
      return null;
    }
    const fallback = String(match[4] ?? '').trim() || undefined;
    return {
      key,
      fallback,
    };
  }

  private translateTemplateText(key: string, fallback?: string): string {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return fallback ?? '';
    }
    const structure = this.resolveCurrentStructure();
    const localization = structure?.localization;
    const currentLanguage =
      String(structure?.settings?.language ?? localization?.defaultLanguage ?? 'en').trim() || 'en';
    const currentDictionary = localization?.texts?.[currentLanguage];
    const currentValue = String(currentDictionary?.[normalizedKey] ?? '').trim();
    if (currentValue) {
      return currentValue;
    }
    const defaultLanguage = String(localization?.defaultLanguage ?? '').trim();
    const defaultDictionary = defaultLanguage ? localization?.texts?.[defaultLanguage] : null;
    const defaultValue = String(defaultDictionary?.[normalizedKey] ?? '').trim();
    if (defaultValue) {
      return defaultValue;
    }
    return this.uiTranslationService.translate(normalizedKey, fallback ?? normalizedKey);
  }

  private normalizeExpression(rawExpression: string): string {
    return String(rawExpression ?? '')
      .trim()
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())
      .replaceAll('===', '==')
      .replaceAll('!==', '!=')
      .replaceAll('?.', '.');
  }

  private async executeTemplateClickExpression(
    rawExpression: string,
    runtimeContext: Record<string, unknown>,
    contextElement?: ElementBaseModel,
  ): Promise<void> {
    if (this.isInteractionLocked(contextElement)) {
      return;
    }
    const parsed = this.parseTemplateActionCall(rawExpression);
    if (!parsed) {
      return;
    }
    const context = this.dataService.buildRuntimeContext(runtimeContext);
    const args = parsed.args.map((argumentExpression) =>
      this.evaluateExpression(argumentExpression, context),
    );
    const handledElementAction = await this.executeTemplateElementAction(
      parsed.name,
      args,
      context,
      contextElement,
    );
    if (handledElementAction) {
      return;
    }

    const dataSourceCall = this.resolveTemplateDataSourceCall(parsed.name, args);
    if (!dataSourceCall) {
      return;
    }

    const actionContext = this.buildTemplateActionContext(
      context,
      dataSourceCall.args,
      dataSourceCall.actionName,
    );
    const mappedDataSourceName =
      this.templateActionDataSourceMap.get(dataSourceCall.name) ?? dataSourceCall.name;
    await this.executeTemplateDataSourceAction(
      mappedDataSourceName,
      dataSourceCall.args,
      actionContext,
      contextElement,
    );
  }

  private parseTemplateActionCall(rawExpression: string): {
    name: string;

    args: string[];
  } | null {
    const expression = String(rawExpression ?? '')
      .trim()
      .replace(/;$/, '');
    if (!expression) {
      return null;
    }
    const match = expression.match(/^([a-zA-Z_$][\w$]*)(?:\(([\s\S]*)\))?$/);
    if (!match) {
      return null;
    }
    const name = String(match[1] ?? '').trim();
    if (!name) {
      return null;
    }
    const argsRaw = String(match[2] ?? '').trim();
    if (!argsRaw) {
      return {
        name,
        args: [],
      };
    }
    const args = this.splitTopLevelSegments(argsRaw, ',')
      .map((argument) => argument.trim())
      .filter((argument) => argument.length > 0);
    return {
      name,
      args,
    };
  }

  private buildTemplateActionContext(
    runtimeContext: Record<string, unknown>,
    args: unknown[],
    actionName: string,
  ): Record<string, unknown> {
    const nextContext: Record<string, unknown> = {
      ...runtimeContext,
      action: actionName,
      args,
    };
    args.forEach((arg, index) => {
      nextContext[`arg${index}`] = arg;
    });
    this.dataService.setValue('__action.name', actionName);
    this.dataService.setValue('__action.args', args);
    args.forEach((arg, index) => {
      this.dataService.setValue(`__action.arg${index}`, arg);
    });
    if (Object.prototype.hasOwnProperty.call(nextContext, 'item')) {
      this.dataService.setValue('__action.item', nextContext['item']);
    }
    if (Object.prototype.hasOwnProperty.call(nextContext, 'row')) {
      this.dataService.setValue('__action.row', nextContext['row']);
    }
    return nextContext;
  }

  private async executeTemplateElementAction(
    actionName: string,
    args: unknown[],
    runtimeContext: Record<string, unknown>,
    contextElement?: ElementBaseModel,
  ): Promise<boolean> {
    const normalizedActionName = String(actionName ?? '').trim();
    const isHelperAction = this.isTemplateElementActionHelperName(normalizedActionName);
    const actionReference = isHelperAction ? args[0] : normalizedActionName;

    if (!isHelperAction && !String(actionReference ?? '').trim()) {
      return false;
    }

    if (!contextElement) {
      return false;
    }
    const action = this.findTemplateElementAction(contextElement.events, actionReference);
    if (!action) {
      return false;
    }
    const actionArgs = isHelperAction ? args.slice(1) : args;
    const resolvedActionName =
      String(action?.actionCode ?? action?.label ?? action?.id ?? normalizedActionName).trim() ||
      normalizedActionName;
    const actionContext = this.buildTemplateActionContext(
      runtimeContext,
      actionArgs,
      resolvedActionName,
    );
    this.dataService.setValue('__action.name', resolvedActionName);
    this.dataService.setValue('__action.ref', actionReference ?? '');
    await this.elementActionService.runAction(contextElement, action, {
      ...actionContext,
      action: resolvedActionName,
      templateActionHelper: normalizedActionName,
      templateActionRef: actionReference ?? '',
      templateActionConfig: action,
    });
    return true;
  }

  private isTemplateElementActionHelperName(actionName: string): boolean {
    const normalized = String(actionName ?? '')
      .trim()
      .toLowerCase();
    return normalized === 'action' || normalized === 'runaction' || normalized === 'eventaction';
  }

  private isTemplateDataSourceHelperName(actionName: string): boolean {
    const normalized = String(actionName ?? '')
      .trim()
      .toLowerCase();
    return (
      normalized === 'datasource' ||
      normalized === 'runsource' ||
      normalized === 'rundatasource' ||
      normalized === 'loaddatasource'
    );
  }

  private resolveTemplateDataSourceCall(
    actionName: string,
    args: unknown[],
  ): { name: string; args: unknown[]; actionName: string } | null {
    const normalizedActionName = String(actionName ?? '').trim();
    if (!normalizedActionName) {
      return null;
    }

    const isActionHelper = this.isTemplateElementActionHelperName(normalizedActionName);
    const isDataSourceHelper = this.isTemplateDataSourceHelperName(normalizedActionName);

    if (isActionHelper || isDataSourceHelper) {
      const dataSourceName = String(args[0] ?? '').trim();
      if (!dataSourceName) {
        return null;
      }
      return {
        name: dataSourceName,
        args: args.slice(1),
        actionName: dataSourceName,
      };
    }

    return {
      name: normalizedActionName,
      args,
      actionName: normalizedActionName,
    };
  }

  private findTemplateElementAction(
    actions: IElementActionConfig[] | undefined,
    reference: unknown,
  ): IElementActionConfig | null {
    const list = Array.isArray(actions) ? actions : [];
    if (list.length === 0) {
      return null;
    }
    if (typeof reference === 'number' && Number.isFinite(reference)) {
      const index = Math.max(0, Math.floor(reference));
      return list[index] ?? null;
    }
    const normalizedReference = String(reference ?? '').trim();
    if (!normalizedReference) {
      return list[0] ?? null;
    }
    const exactCodeMatch =
      list.find((action) => String(action?.actionCode ?? '').trim() === normalizedReference) ??
      null;
    if (exactCodeMatch) {
      return exactCodeMatch;
    }
    const exactIdMatch =
      list.find((action) => String(action?.id ?? '').trim() === normalizedReference) ?? null;
    if (exactIdMatch) {
      return exactIdMatch;
    }
    const exactLabelMatch =
      list.find((action) => String(action?.label ?? '').trim() === normalizedReference) ?? null;
    if (exactLabelMatch) {
      return exactLabelMatch;
    }
    const normalizedLookup = this.normalizeTemplateActionReference(normalizedReference);
    if (!normalizedLookup) {
      return null;
    }
    return (
      list.find(
        (action) =>
          this.normalizeTemplateActionReference(String(action?.actionCode ?? '')) ===
          normalizedLookup,
      ) ??
      list.find(
        (action) =>
          this.normalizeTemplateActionReference(String(action?.id ?? '')) === normalizedLookup,
      ) ??
      list.find(
        (action) =>
          this.normalizeTemplateActionReference(String(action?.label ?? '')) === normalizedLookup,
      ) ??
      null
    );
  }

  private normalizeTemplateActionReference(value: unknown): string {
    return String(value ?? '')
      .trim()
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase()
      .replace(/[\s_]+/g, '-');
  }

  private async executeTemplateDataSourceAction(
    dataSourceName: string,
    args: unknown[],
    runtimeContext: Record<string, unknown>,
    contextElement?: ElementBaseModel,
  ): Promise<void> {
    if (this.isInteractionLocked(contextElement)) {
      return;
    }
    const normalizedDataSourceName = String(dataSourceName ?? '').trim();
    if (!normalizedDataSourceName) {
      return;
    }
    const sourceRef: IElementDataSource = {
      name: normalizedDataSourceName,
      useFor: 'value',
      params: args.map((_, index) => ({
        name: `arg${index}`,
        value: `arg${index}`,
      })),
    };
    try {
      await firstValueFrom(
        this.dataSourceService.getData$(sourceRef, true, contextElement, runtimeContext),
      );
    } catch (error) {
      console.error('[TemplateEngine] Failed to execute template click dataSource.', {
        dataSourceName: normalizedDataSourceName,
        error: error instanceof Error ? error.message : error,
      });
    }
  }

  private isInteractionLocked(element?: ElementBaseModel): boolean {
    if (!element) {
      return false;
    }
    if (Boolean((element as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }
    return Boolean(element.readOnly) || Boolean(element.disabled);
  }

  private findMatchingToken(
    source: string,
    startIndex: number,
    openToken: string,
    closeToken: string,
  ): number {
    if (source[startIndex] !== openToken) {
      return -1;
    }
    let depth = 0;
    let quote: "'" | '"' | '`' | null = null;
    let escaped = false;
    for (let index = startIndex; index < source.length; index++) {
      const char = source[index];
      if (quote) {
        if (escaped) {
          escaped = false;
          continue;
        }
        if (char === '\\') {
          escaped = true;
          continue;
        }
        if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === "'" || char === '"' || char === '`') {
        quote = char as "'" | '"' | '`';
        continue;
      }
      if (char === openToken) {
        depth += 1;
        continue;
      }
      if (char === closeToken) {
        depth -= 1;
        if (depth === 0) {
          return index;
        }
      }
    }
    return -1;
  }

  private skipWhitespace(source: string, startIndex: number): number {
    let index = startIndex;
    while (index < source.length && /\s/.test(source[index])) {
      index += 1;
    }
    return index;
  }

  private resolveCurrentStructure(): IStructure | null {
    // On the builder canvas the view being edited lives in the creator structure;
    // the runtime one is empty there, so the library was never found and a saved
    // template fell back to the last copy left in local storage.
    const creatorStructure = this.creatorStructureService.getStructure() as unknown as
      | IStructure
      | null;
    if (creatorStructure && StateService.isEditor()) {
      return creatorStructure;
    }
    return (
      (this.structureService.getStructure() as unknown as IStructure | null) ??
      (this.structureService.getPreviewStructure() as unknown as IStructure | null) ??
      creatorStructure ??
      null
    );
  }
}
