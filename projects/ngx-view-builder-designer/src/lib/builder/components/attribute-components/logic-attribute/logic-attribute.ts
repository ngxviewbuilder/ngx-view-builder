import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { NativeCodeEditor } from '../../native-code-editor/native-code-editor';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { ExpressionService } from '@ngxviewbuilder/runtime';
import { findPropertyExpressionError } from '../../../utils/expression-syntax';
import { NvbExpressionBuilder } from '../../expression-builder/expression-builder';
import {
  parseExpression,
  type ExpressionResultKind,
} from '../../expression-builder/expression-builder.model';

import { FloatingDialogDirective } from '../../../directives/floating-dialog.directive';
import { NgxViewBuilderAiAssistService } from '../../../services/ngx-view-builder-ai-assist.service';
import { NvbExpressionAiPanel, looksLikeWords } from '../../expression-ai-panel/expression-ai-panel';
export interface ILogicAttributeValueChangeEvent {
  key: string;
  property: PropertyModel;
}

interface ILogicOption {
  key: string;
  label: string;
}

type LogicEditorMode = 'code' | 'builder';
/** The order a new expression picks its type in: the rules people reach for most first. */
const PREFERRED_NEW_LOGIC_KEYS = ['visibleIf', 'requireIf', 'disableIf', 'readonlyIf'];

@Component({
  selector: 'logic-attribute',
  imports: [FloatingDialogDirective, 
    FormsModule,
    NativeCodeEditor,
    NvbIcon,
    NvbSelect,
    UiTranslatePipe,
    NvbExpressionBuilder,
    NvbExpressionAiPanel,
  ],
  templateUrl: './logic-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './logic-attribute.scss',
})
export class LogicAttribute {
  properties = input.required<Record<string, PropertyModel>>();
  logicKeys = input<string[]>([]);

  onValueChange = output<ILogicAttributeValueChangeEvent>();

  private creatorStructureService = inject(CreatorStructureService);

  private localKeys = signal<string[]>([]);
  private lastPropertiesRef: Record<string, PropertyModel> | null = null;
  private readonly builderPropertyKeys = new Set([
    'condition',
    'visibleIf',
    'hiddenIf',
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
    'filterOptionsBy',
    // These produce a value rather than a yes/no, but they are written in the same
    // language and deserve the same builder. They start with a result for that reason.
    'expression',
    'defaultValue',
    'variantExpression',
    'iconExpression',
    'trendDirectionExpression',
  ]);

  /**
   * Keys whose answer is a value, not a condition. A bare `a == b` is useless as a default
   * value or a computed expression, so their builder starts with "return ... otherwise ...".
   */
  private readonly valueResultPropertyKeys = new Set([
    'expression',
    'defaultValue',
    'variantExpression',
    'iconExpression',
    'trendDirectionExpression',
  ]);

  editingOriginalKey = signal<string | null>(null);
  editingSelectedKey = signal<string>('');
  editorDraft = signal<string>('');
  activeEditorMode = signal<LogicEditorMode>('code');

  private readonly expressionService = inject(ExpressionService);

  private readonly aiAssist = inject(NgxViewBuilderAiAssistService);

  /** The AI panel in the dialog: describe the rule in words, get the expression. */
  aiOpen = signal(false);

  /** An AI is connected that can answer (a paired MCP client or the host's own model). */
  readonly canAskAi = computed(() => this.aiAssist.available());

  toggleAi(): void {
    this.aiOpen.update((open) => !open);
  }

  /**
   * The person wrote what they want in words where the expression goes. The AI panel
   * takes those words as the request when it opens, so one click turns them into one.
   */
  readonly draftIsSentence = computed(
    () => this.canAskAi() && !this.aiOpen() && Boolean(this.editorSyntaxError()) && looksLikeWords(this.editorDraft().trim()),
  );

  /** The person took the AI's answer: it becomes the draft; Save still commits it. */
  useAiExpression(expression: string): void {
    this.activeEditorMode.set('code');
    this.onEditorValueChange(expression);
  }

  /**
   * The parser's message while the draft does not compile. Saving is still allowed,
   * but the author sees why the rule will never fire: `{qty} >= (` used to be saved
   * with no hint that it evaluates to nothing.
   */
  readonly editorSyntaxError = computed<string | null>(() =>
    findPropertyExpressionError(
      this.expressionService,
      this.editingSelectedKey(),
      this.editorDraft(),
    ),
  );

  /** The same check for a saved rule, shown on its card in the list. */
  resolveSyntaxError(key: string): string | null {
    return findPropertyExpressionError(this.expressionService, key, this.properties()[key]?.value);
  }

  readonly logicOptions = computed<ILogicOption[]>(() =>
    this.logicKeys()
      .filter((key) => Boolean(this.properties()[key]))
      .map((key) => ({
        key,
        label: this.resolveLogicLabel(key),
      })),
  );

  readonly activeKeys = computed<string[]>(() => {
    const keys = new Set<string>();
    const properties = this.properties();
    this.logicKeys().forEach((key) => {
      if (String(properties[key]?.value ?? '').trim()) {
        keys.add(key);
      }
    });
    this.localKeys().forEach((key) => {
      if (properties[key]) {
        keys.add(key);
      }
    });
    return this.logicKeys().filter((key) => keys.has(key));
  });

  readonly canAddExpression = computed(() => this.getAvailableOptions().length > 0);

  constructor() {
    effect(() => {
      const propertiesRef = this.properties();
      if (propertiesRef !== this.lastPropertiesRef) {
        this.lastPropertiesRef = propertiesRef;
        this.localKeys.set([]);
        this.closeExpressionEditor();
        return;
      }
      const availableKeys = new Set(this.logicKeys());
      this.localKeys.update((keys) => keys.filter((key) => availableKeys.has(key)));
    });
  }

  addExpression(): void {
    // The rule people add first is almost always "show this only when ...", so a new
    // expression starts on the most common free type rather than on whichever comes first.
    const available = this.getAvailableOptions();
    const option =
      PREFERRED_NEW_LOGIC_KEYS.map((key) => available.find((entry) => entry.key === key)).find(
        Boolean,
      ) ?? available[0];
    if (!option) {
      return;
    }
    this.localKeys.update((keys) => this.addUniqueKey(keys, option.key));
    this.openExpressionEditor(option.key);
  }

  openExpressionEditor(key: string): void {
    const property = this.properties()[key];
    if (!property) {
      return;
    }
    this.localKeys.update((keys) => this.addUniqueKey(keys, key));
    this.editingOriginalKey.set(key);
    this.editingSelectedKey.set(key);
    this.editorDraft.set(String(property.value ?? ''));
    this.activeEditorMode.set(this.preferredModeFor(key, this.editorDraft()));
  }

  closeExpressionEditor(): void {
    // A rule opened with "Add expression" and closed (or saved) without any text was never
    // really added, so it leaves no empty "#1 Read only if" behind in the list.
    const editedKey = this.editingOriginalKey();
    if (editedKey && !this.hasValue(editedKey)) {
      this.localKeys.update((keys) => keys.filter((key) => key !== editedKey));
    }
    this.editingOriginalKey.set(null);
    this.editingSelectedKey.set('');
    this.editorDraft.set('');
    this.activeEditorMode.set('code');
    this.aiOpen.set(false);
  }

  onEditorLogicTypeChange(key: string): void {
    const nextKey = String(key ?? '').trim();
    if (!this.properties()[nextKey]) {
      return;
    }
    this.editingSelectedKey.set(nextKey);
    if (!this.canUseBuilderForKey(nextKey)) {
      this.activeEditorMode.set('code');
    }
  }

  onEditorValueChange(value: string): void {
    this.editorDraft.set(String(value ?? ''));
  }

  setEditorMode(mode: LogicEditorMode): void {
    if (mode === 'builder' && !this.canUseBuilderForSelectedKey()) {
      return;
    }
    this.activeEditorMode.set(mode);
  }

  saveExpressionEditor(): void {
    this.saveSelectedExpressionValue(this.editorDraft());
    this.closeExpressionEditor();
  }

  saveSelectedExpressionValue(value: string): void {
    const originalKey = this.editingOriginalKey();
    const selectedKey = this.editingSelectedKey();
    if (!selectedKey || !this.properties()[selectedKey]) {
      return;
    }

    if (originalKey && originalKey !== selectedKey && this.properties()[originalKey]) {
      this.setPropertyValue(originalKey, '');
      this.localKeys.update((keys) => keys.filter((key) => key !== originalKey));
    }

    this.localKeys.update((keys) => this.addUniqueKey(keys, selectedKey));
    this.setPropertyValue(selectedKey, value);
    this.editingOriginalKey.set(selectedKey);
  }

  removeExpression(key: string): void {
    this.setPropertyValue(key, '');
    this.localKeys.update((keys) => keys.filter((item) => item !== key));
    if (this.editingOriginalKey() === key) {
      this.closeExpressionEditor();
    }
  }

  getAvailableOptions(currentKey: string | null = this.editingOriginalKey()): ILogicOption[] {
    const usedKeys = new Set(this.activeKeys());
    const normalizedCurrentKey = String(currentKey ?? '').trim();
    return this.logicOptions().filter(
      (option) => option.key === normalizedCurrentKey || !usedKeys.has(option.key),
    );
  }

  hasValue(key: string): boolean {
    return String(this.properties()[key]?.value ?? '').trim().length > 0;
  }

  resolveLogicLabel(key: string): string {
    const property = this.properties()[key];
    const rawLabel = String(property?.label ?? key).trim() || key;
    const normalized = rawLabel.replace(/if\b/i, 'if').replace(/\bexpression\b/i, 'expression');
    return normalized;
  }

  resolveLogicSummary(key: string): string {
    return String(this.properties()[key]?.value ?? '').trim() || '-';
  }

  getEditorTitle(): string {
    return this.resolveLogicLabel(this.editingSelectedKey());
  }

  canUseBuilderForSelectedKey(): boolean {
    return this.canUseBuilderForKey(this.editingSelectedKey());
  }

  getBuilderResultKind(): ExpressionResultKind {
    return this.valueResultPropertyKeys.has(this.editingSelectedKey()) ? 'value' : 'condition';
  }

  /**
   * What the visual builder offers besides the form's fields: the view's variables. The
   * sample paths in getCompletions (a row, the route, data from the app) help in the code
   * editor, but as picks in a list they look like fields this view does not have.
   */
  getVariablePaths(): string[] {
    const variables = this.creatorStructureService.getStructure()?.settings?.['variables'];
    return Array.isArray(variables)
      ? variables
          .map((row) => String((row as unknown as Record<string, unknown>)?.['name'] ?? '').trim())
          .filter((name) => name.length > 0)
      : [];
  }

  getCompletions(): string[] {
    const structure = this.creatorStructureService.getStructure();
    const elementNames = Object.keys(structure?.elements ?? {});
    const variableNames = Array.isArray(structure?.settings?.['variables'])
      ? structure.settings['variables']
          .map((row) => String((row as unknown as Record<string, unknown>)?.['name'] ?? '').trim())
          .filter((name) => name.length > 0)
      : [];

    return Array.from(
      new Set([
        ...elementNames.map((name) => `{${name}}`),
        ...variableNames.map((name) => `{${name}}`),
        ...variableNames.map((name) => `{__variables.${name}}`),
        '{value}',
        '{row}',
        '{row.id}',
        '{row.status}',
        '{panel.index}',
        '{parentIndex}',
        '{__route.id}',
        '{__route.params.id}',
        '{__route.queryParams.id}',
        '{__external.user}',
        '{el1} == 1',
        '{el1} != {el2}',
        '{el1} == "taip"',
        '{value} == null || {value} == ""',
      ]),
    ).sort();
  }

  private setPropertyValue(key: string, value: string): void {
    const property = this.properties()[key];
    if (!property) {
      return;
    }
    property.value = String(value ?? '').trim();
    this.onValueChange.emit({ key, property });
  }

  private canUseBuilderForKey(key: string): boolean {
    return this.builderPropertyKeys.has(String(key ?? '').trim());
  }

  /** The visual builder when it can show the expression, otherwise the code editor. */
  private preferredModeFor(key: string, expression: string): LogicEditorMode {
    if (!this.canUseBuilderForKey(key)) {
      return 'code';
    }
    const resultKind = this.valueResultPropertyKeys.has(key) ? 'value' : 'condition';
    return parseExpression(expression, resultKind) ? 'builder' : 'code';
  }

  private addUniqueKey(keys: string[], key: string): string[] {
    return keys.includes(key) ? keys : [...keys, key];
  }
}
