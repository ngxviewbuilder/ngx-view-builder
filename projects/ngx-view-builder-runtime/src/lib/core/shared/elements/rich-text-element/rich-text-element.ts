import {
  ChangeDetectorRef,
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbRichTextEditor } from '../../components/nvb-rich-text-editor/nvb-rich-text-editor';
import { RichTextModel } from '../../models/elements/rich-text.model';
import { RICH_TEXT_DEFAULT_TOOLBAR_TOOLS } from '../../components/nvb-rich-text-editor-core/nvb-rich-text-editor-core.constants';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { ElementTypesEnum } from '../../enums/element-types.enum';
import { ElementActionService } from '../../services/element-action.service';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { DataService } from '../../services/data.service';
import { EventService } from '../../services/event.service';
import { ExpressionService } from '../../services/expression.service';
import { StructureService } from '../../services/structure.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'rich-text-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NvbRichTextEditor, DynamicTextPipe, UiTranslatePipe],
  templateUrl: './rich-text-element.html',
  styleUrl: './rich-text-element.scss',
})
export class RichTextElement implements OnInit, OnDestroy {
  model = input<RichTextModel | null>(null);

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-rich-text', 'rich-text');

  private elementActionService = inject(ElementActionService);
  private dataService = inject(DataService);
  private eventService = inject(EventService);
  private cdr = inject(ChangeDetectorRef);
  private expressionService = inject(ExpressionService);
  private structureService = inject(StructureService);
  private draftCss = signal<string | null>(null);

  private readonly onPropertyChangedHandler = (event: any): void => {
    const changedElementName = String(event?.payload?.elementName ?? '').trim();
    const modelName = String(this.model()?.name ?? '').trim();
    if (changedElementName && modelName && changedElementName === modelName) {
      this.cdr.markForCheck();
      return;
    }
    const dataPath = String(this.model()?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    const changedPath = String(event?.payload?.elementNameOrPath ?? '').trim();
    if (changedPath !== dataPath) {
      return;
    }
    this.cdr.markForCheck();
  };

  ngOnInit(): void {
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  isViewerType = computed(
    () => String(this.model()?.type ?? '').trim() === ElementTypesEnum.RICH_TEXT_VIEWER,
  );

  isInteractionLocked = computed(() => {
    const model = this.model();
    if (!model) {
      return false;
    }
    return (
      Boolean(model.disabled) ||
      Boolean(model.readOnly) ||
      Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])
    );
  });

  isInteractiveEditor = computed(() => !this.isViewerType() && !this.isInteractionLocked());

  isRuntimeManaged = computed(() => {
    const model = this.model() as Record<string, unknown> | null;
    if (!model) {
      return false;
    }
    return (
      '__pfBaseReadOnly' in model ||
      '__pfBaseDisabled' in model ||
      '__pfInteractionReadonly' in model
    );
  });

  editorHtml = computed(() => {
    return String(this.model()?.value ?? this.model()?.htmlContent ?? '');
  });

  /**
   * Nothing picked means the basic toolbar, not every tool there is: a form filler
   * wants bold and a list, and the rest is a tick away in the element's properties.
   */
  enabledToolbarTools(): string[] {
    const raw = (this.model() as RichTextModel | null)?.toolbarTools;
    return Array.isArray(raw)
      ? raw.map((tool) => String(tool))
      : [...RICH_TEXT_DEFAULT_TOOLBAR_TOOLS];
  }

  resolvedViewerPayload = computed(() => {
    const model = this.model();
    if (!model) {
      return { html: '', css: '' };
    }
    const sourcePath = String((model as RichTextModel).htmlSourcePath ?? '').trim();
    if (!this.isViewerType() || !sourcePath) {
      return {
        html: String(model.value ?? model.htmlContent ?? ''),
        css: String(model.htmlCss ?? ''),
      };
    }
    const normalizedExpression = sourcePath.replace(/^\{+|\}+$/g, '').trim();
    const contextualPath = this.expressionService.applyContextToExpression(
      normalizedExpression,
      model,
    );
    const directValue = this.dataService.getValue(contextualPath);
    const sourceModel = this.resolveSourceRichTextModel(
      contextualPath,
      normalizedExpression,
      sourcePath,
    );
    const resolvedValue =
      directValue !== undefined
        ? directValue
        : this.expressionService.evaluateInlineExpression(normalizedExpression, model);
    const sourceHtml = String(sourceModel?.value ?? sourceModel?.htmlContent ?? '');
    const sourceCss = String(sourceModel?.htmlCss ?? '');
    if (resolvedValue && typeof resolvedValue === 'object' && !Array.isArray(resolvedValue)) {
      const recordValue = resolvedValue as Record<string, unknown>;
      return {
        html: String(
          recordValue['html'] ?? recordValue['htmlContent'] ?? recordValue['value'] ?? sourceHtml,
        ),
        css: String(recordValue['css'] ?? recordValue['htmlCss'] ?? sourceCss),
      };
    }
    return {
      html: String(sourceHtml || (resolvedValue ?? model.value ?? model.htmlContent ?? '')),
      css: String(sourceCss || (model.htmlCss ?? '')),
    };
  });

  editorCss = computed(
    () =>
      this.draftCss() ??
      (this.isViewerType()
        ? this.resolvedViewerPayload().css
        : String(this.model()?.htmlCss ?? '')),
  );

  onHtmlChange(html: string): void {
    const model = this.model();
    if (!model || !this.isInteractiveEditor()) {
      return;
    }
    const normalizedHtml = String(html ?? '');
    if (!this.isRuntimeManaged()) {
      model.setHtmlValue(normalizedHtml, 'input', this.editorCss());
    }
    this.runActions('input', normalizedHtml);
  }

  onHtmlCssChange(cssText: string): void {
    const model = this.model();
    if (!model || !this.isInteractiveEditor()) {
      return;
    }
    const normalizedCss = String(cssText ?? '');
    model.htmlCss = normalizedCss;
    if (this.isRuntimeManaged()) {
      this.draftCss.set(normalizedCss);
      return;
    }
  }

  private resolveSourceRichTextModel(
    ...candidates: Array<string | null | undefined>
  ): RichTextModel | undefined {
    const normalizedCandidates = candidates
      .map((value) => String(value ?? '').trim())
      .filter(Boolean);
    if (normalizedCandidates.length === 0) {
      return undefined;
    }

    for (const candidate of normalizedCandidates) {
      const direct = this.structureService.flatModelMap[candidate] as RichTextModel | undefined;
      if (this.isRichTextLikeModel(direct)) {
        return direct;
      }
    }

    const mapValues = Object.values(this.structureService.flatModelMap ?? {}) as RichTextModel[];
    const candidateTokens = normalizedCandidates.flatMap((candidate) => {
      const lastSegment = candidate.split('.').filter(Boolean).pop() ?? candidate;
      return [candidate, lastSegment];
    });

    return mapValues.find((entry) => {
      if (!this.isRichTextLikeModel(entry)) {
        return false;
      }
      const dataPath = String(entry.dataPath ?? '').trim();
      const schemaPath = String(entry.schemaPath ?? '').trim();
      const name = String(entry.name ?? '').trim();
      return candidateTokens.some(
        (candidate) => candidate === dataPath || candidate === schemaPath || candidate === name,
      );
    });
  }

  private isRichTextLikeModel(value: unknown): value is RichTextModel {
    if (!value || typeof value !== 'object') {
      return false;
    }
    const model = value as Record<string, unknown>;
    return (
      String(model['type'] ?? '').trim() === ElementTypesEnum.RICH_TEXT ||
      String(model['type'] ?? '').trim() === ElementTypesEnum.RICH_TEXT_VIEWER
    );
  }

  onEditorFocus(): void {
    if (!this.isInteractiveEditor()) {
      return;
    }
    this.runActions('focus', this.editorHtml());
  }

  onEditorBlur(html: string): void {
    const model = this.model();
    if (!model || !this.isInteractiveEditor()) {
      return;
    }
    const normalizedHtml = String(html ?? '');
    model.setHtmlValue(normalizedHtml, 'blur', this.editorCss());
    model.htmlCss = this.editorCss();
    this.draftCss.set(null);
    this.runActions('blur', normalizedHtml);
    this.runActions('change', normalizedHtml);
  }

  private runActions(trigger: ElementActionTrigger, value: string): void {
    const model = this.model();
    if (!model) {
      return;
    }
    const elementName = String(model.name ?? '').trim();
    const runtimeContext: Record<string, unknown> = {
      value,
      item: null,
      row: null,
    };
    if (elementName) {
      runtimeContext[elementName] = value;
    }
    void this.elementActionService.runActions(model, model.events ?? [], trigger, runtimeContext);
  }
}
