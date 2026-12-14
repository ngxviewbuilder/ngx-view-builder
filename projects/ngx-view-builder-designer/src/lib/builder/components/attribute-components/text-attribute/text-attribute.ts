import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { PropertyModel } from '@ngxviewbuilder/runtime';

import { CodeEditorDockService } from '../../../services/code-editor-dock.service';
import { TooltipComponent } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { getExpressionHelpDefinition } from '../../../datasets/expression-help.dataset';

import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderAiAssistService } from '../../../services/ngx-view-builder-ai-assist.service';
import { ExpressionService } from '@ngxviewbuilder/runtime';
import { findPropertyExpressionError } from '../../../utils/expression-syntax';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { BuilderActionButton } from '../../builder-action-button/builder-action-button';
import { ITextAttributeValueChangeEvent } from './text-attribute.types';

export type { ITextAttributeValueChangeEvent } from './text-attribute.types';

@Component({
  selector: 'text-attribute',

  imports: [UiTranslatePipe, BuilderActionButton, NvbIcon, TooltipComponent],

  templateUrl: './text-attribute.html',

  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './text-attribute.scss',
})
export class TextAttribute implements OnDestroy {
  /** Test ids: `builder-text-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('text');

  private codeEditorDockService = inject(CodeEditorDockService);

  private creatorStructureService = inject(CreatorStructureService);

  private expressionService = inject(ExpressionService);

  private aiAssist = inject(NgxViewBuilderAiAssistService);

  /** An AI is connected that can write expressions: the AI button next to Edit code shows. */
  canAskAi(): boolean {
    return this.isCodeProperty() && !this.isTemplateEditorKey(this.propertyKey() || '') && this.aiAssist.available();
  }

  openAiEditor(): void {
    this.openEditorWithMode('expression', 'code', true);
  }

  private hideHelpTimeoutId: ReturnType<typeof setTimeout> | null = null;

  private draftValue: string | null = null;

  property = input<PropertyModel>();

  propertyKey = input<string>('');

  ownerFocusKey = input<string>('');

  ownerElement = input<unknown>(null);

  onValueChange = output<ITextAttributeValueChangeEvent>();

  expressionHelpText = signal('');

  expressionHelpMetaText = signal('');

  expressionHelpTop = signal<number | null>(null);

  expressionHelpLeft = signal<number | null>(null);

  expressionHelpVisible = signal(false);

  private readonly codePropertyKeys = new Set([
    'hiddenIf',

    'visibleIf',

    'disableIf',

    'disabledIf',

    'requireIf',

    'requiredIf',

    'readonlyIf',

    'resetIf',

    'openIf',

    'hideRowIf',

    'disallowAddRowsIf',

    'disallowDeleteRowsIf',

    'quickSearchCondition',

    'autoSelectCondition',

    'expression',

    'variantExpression',

    'iconExpression',

    'trendDirectionExpression',

    'defaultValue',

    'filterOptionsBy',

    'optionTemplate',

    'cardTemplate',
  ]);


  setValue(value: string): void {
    const property = this.property();
    if (!property) {
      return;
    }

    const normalizedValue = String(value ?? '');
    if (String(property.value ?? '') === normalizedValue) {
      return;
    }

    property.value = normalizedValue;
    this.emitValueChange(property);
  }

  onInputValue(value: string): void {
    this.draftValue = String(value ?? '');
    if (!this.shouldApplyOnInput()) {
      return;
    }

    this.commitDraftValue();
  }

  onBlurValue(value: string): void {
    this.draftValue = String(value ?? '');
    this.commitDraftValue();
  }




  isCodeProperty(): boolean {
    return this.codePropertyKeys.has(this.propertyKey() || '');
  }

  /** Shown under the expression, so a typo such as `{qty} >= (` is not saved silently. */
  expressionSyntaxError(): string | null {
    if (!this.isCodeProperty() || this.isTemplateEditorKey(this.propertyKey() || '')) {
      return null;
    }
    return findPropertyExpressionError(
      this.expressionService,
      this.propertyKey(),
      this.property()?.value,
    );
  }

  hasCodeValue(): boolean {
    const value = this.property()?.value;

    if (value === null || value === undefined) return false;

    if (typeof value === 'string') {
      return value.trim().length > 0;
    }

    return true;
  }

  openCodeEditor(): void {
    const property = this.property();

    if (!property) return;

    const propertyKey = this.propertyKey();

    const isTemplateEditor = this.isTemplateEditorKey(propertyKey);

    this.openEditorWithMode(isTemplateEditor ? 'template' : 'expression', 'code');
  }

  clearCodeValue(): void {
    const property = this.property();

    if (!property) {
      return;
    }

    if (String(property.value ?? '').trim().length === 0) {
      return;
    }
    property.value = '';
    this.emitValueChange(property);
  }

  shouldApplyOnInput(): boolean {
    const key = String(this.propertyKey() ?? '').trim();

    if (!key) {
      return true;
    }

    return key !== 'name';
  }

  showExpressionHelp(event: MouseEvent): void {
    const definition = getExpressionHelpDefinition(this.propertyKey());
    const target = event.currentTarget as HTMLElement | null;
    const rect = target?.getBoundingClientRect();
    this.clearHelpHideTimeout();
    this.expressionHelpText.set(
      `${definition.summary}\nExample: ${definition.examples.slice(0, 2).join(' | ')}`,
    );
    this.expressionHelpMetaText.set(`ID: ${definition.id}`);
    this.expressionHelpTop.set(rect ? rect.top - 8 : event.clientY - 8);
    this.expressionHelpLeft.set(rect ? rect.left + rect.width / 2 : event.clientX);
    this.expressionHelpVisible.set(true);
  }

  keepExpressionHelpVisible(): void {
    this.clearHelpHideTimeout();
  }

  hideExpressionHelp(): void {
    this.clearHelpHideTimeout();
    this.hideHelpTimeoutId = setTimeout(() => {
      this.expressionHelpVisible.set(false);
    }, 120);
  }

  private getCompletionTokens(): string[] {
    const structure = this.creatorStructureService.getStructure();

    const topLevelElements = Object.keys(structure?.elements ?? {});

    const allElementNames = this.collectElementNamesFromStructure(structure?.elements ?? {});

    const runtimeVariableTokens = this.collectRuntimeVariableTokens(structure);

    const dataPathTokens = Array.from(new Set([...topLevelElements, ...allElementNames]))

      .filter((path) => String(path ?? '').trim().length > 0)

      .sort()

      .map((path) => `{${path}}`);

    return Array.from(
      new Set([
        ...dataPathTokens,

        ...runtimeVariableTokens,

        '{row.}',

        '{panel.}',

        '{parentIndex}',

        '{parentIndex.parentIndex}',
      ]),
    );
  }

  private collectRuntimeVariableTokens(structure: unknown): string[] {
    const settings =
      structure && typeof structure === 'object'
        ? ((structure as Record<string, unknown>)['settings'] as
            | Record<string, unknown>
            | undefined)
        : undefined;

    const rawVariables = Array.isArray(settings?.['variables']) ? settings['variables'] : [];

    const variableNames = rawVariables

      .map((row) => String((row as Record<string, unknown>)?.['name'] ?? '').trim())

      .filter((name) => name.length > 0);

    return Array.from(
      new Set([
        '{__route.id}',

        '{__route.url}',

        '{__route.params}',

        '{__route.queryParams}',

        '{__route.data}',

        '{__route.fragment}',

        '{__external}',

        '{__variables}',

        '{__variables.route.id}',

        '{__variables.external}',

        ...variableNames.map((name) => `{${name}}`),

        ...variableNames.map((name) => `{__variables.${name}}`),
      ]),
    ).sort();
  }


  private collectElementNamesFromStructure(elements: Record<string, unknown>): string[] {
    const visited = new WeakSet<object>();

    const output = new Set<string>();

    const visit = (value: unknown): void => {
      if (!value || typeof value !== 'object') {
        return;
      }

      if (visited.has(value as object)) {
        return;
      }

      visited.add(value as object);

      if (Array.isArray(value)) {
        value.forEach((item) => visit(item));

        return;
      }

      const target = value as Record<string, unknown>;

      const name = String(target['name'] ?? '').trim();

      const type = String(target['type'] ?? '').trim();

      if (name && type) {
        output.add(name);
      }

      const template = target['template'];

      if (template && typeof template === 'object') {
        Object.values(template as Record<string, unknown>).forEach((item) => visit(item));
      }

      const columns = target['columns'];

      if (Array.isArray(columns)) {
        columns.forEach((item) => visit(item));
      }
    };

    Object.values(elements ?? {}).forEach((element) => visit(element));

    return Array.from(output);
  }

  private getOptionTemplateCompletionTokens(): string[] {
    return [
      '<div class="nvb-option-row">{{label}}</div>',

      '{{label}}',

      '{{value}}',

      '{{index}}',

      '{{selected}}',

      '<span class="nvb-badge">{{label}}</span>',
    ];
  }

  private getCardTemplateCompletionTokens(): string[] {
    return [
      '<div class="nvb-card">{{ item.label }}</div>',

      '{{ item.label }}',

      '{{ item.value }}',

      '{{ item.name }}',

      '{{ index }}',

      '<style>.card { padding: 12px; border: 1px solid #d3d8e0; border-radius: 8px; }</style>',

      '@if (item.status == "Active") {<span>{{ item.status }}</span>}',
    ];
  }

  private getFilterOptionsCompletionTokens(): string[] {
    return [
      ...this.getCompletionTokens(),

      'item.value == "1"',

      'item.label != ""',

      '{el1} != {el2}',

      '{el1} == "LT"',

      'item.status == "active" && {el1} != {el2}',

      'item.value == {el1}',
    ];
  }

  /** Name, type and label of the element this property belongs to, for an AI request. */
  private describeOwner(): { name: string; path?: string; type?: string; label?: string } | null {
    const owner = this.ownerElement() as Record<string, unknown> | null;
    const name = String(owner?.['name'] ?? '').trim();

    if (!name) {
      return null;
    }

    const schemaPath = String(owner?.['schemaPath'] ?? '').trim().replace(/\.template\./g, '.');
    const label = String(owner?.['label'] ?? '').trim();
    const type = String(owner?.['type'] ?? '').trim();

    return {
      name,
      ...(schemaPath && schemaPath !== name ? { path: schemaPath } : {}),
      ...(type ? { type } : {}),
      ...(label && label !== name ? { label: label.slice(0, 120) } : {}),
    };
  }

  private openEditorWithMode(language: 'expression' | 'template', mode: 'code' | 'builder', openAi = false): void {
    const property = this.property();

    if (!property) return;

    const propertyKey = this.propertyKey();

    const isOptionTemplateEditor = propertyKey === 'optionTemplate';

    const isCardTemplateEditor = propertyKey === 'cardTemplate';

    const isFilterOptionsEditor = propertyKey === 'filterOptionsBy';

    this.codeEditorDockService.open({
      title: property.label || propertyKey || 'Code',

      value: String(property.value ?? ''),

      language,

      propertyKey,

      ownerFocusKey: String(this.ownerFocusKey() ?? '').trim(),

      mode,

      element: this.describeOwner(),

      openAi,

      completions: isOptionTemplateEditor
        ? this.getOptionTemplateCompletionTokens()
        : isCardTemplateEditor
          ? this.getCardTemplateCompletionTokens()
          : isFilterOptionsEditor
            ? this.getFilterOptionsCompletionTokens()
            : this.getCompletionTokens(),

      onSave: (value: string) => {
        property.value = value;
        this.emitValueChange(property);
      },
    });
  }

  private emitValueChange(propertyOverride?: PropertyModel | null): void {
    const property = propertyOverride ?? this.property();
    if (!property) {
      return;
    }
    this.onValueChange.emit({
      property,
      ownerElement: this.ownerElement(),
      ownerFocusKey: String(this.ownerFocusKey() ?? '').trim(),
    });
  }

  private isTemplateEditorKey(key: string): boolean {
    const normalized = String(key ?? '').trim();

    return normalized === 'optionTemplate' || normalized === 'cardTemplate';
  }

  private clearHelpHideTimeout(): void {
    if (this.hideHelpTimeoutId === null) {
      return;
    }
    clearTimeout(this.hideHelpTimeoutId);
    this.hideHelpTimeoutId = null;
  }

  private commitDraftValue(): void {
    if (this.draftValue === null) {
      return;
    }

    const value = this.draftValue;
    this.draftValue = null;
    this.setValue(value);
  }

  ngOnDestroy(): void {
    this.commitDraftValue();
    this.clearHelpHideTimeout();
  }
}
