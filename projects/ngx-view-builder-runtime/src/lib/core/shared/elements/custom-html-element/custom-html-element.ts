import {
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { isTemplateContainerType, templateRowPath } from '../../utils/template-container';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import { CustomHtmlModel } from '../../models/elements/custom-html.model';
import { DataService } from '../../services/data.service';
import { ElementActionService } from '../../services/element-action.service';
import { EventService } from '../../services/event.service';
import { TemplateEngineService } from '../../services/template-engine.service';
import { buildElementRowRuntimeContext, resolveElementRowScope } from '../../utils/row-scope';

import { createElementTestId } from '../../utils/element-test-id';
const DEFAULT_CUSTOM_HTML_CONTENT_CSS = `
& {
  color: var(--nvb-color-neutral-700);
}

& :is(h1, h2, h3, h4, h5, h6) {
  margin: 0 0 12px;
  line-height: 1.25;
  color: var(--nvb-color-neutral-900);
}

& :is(p, ul, ol, blockquote, pre) {
  margin: 0 0 12px;
}

& ul,
& ol {
  padding-inline-start: 22px;
}

& ul {
  list-style: disc outside;
}

& ol {
  list-style: decimal outside;
}

& li {
  display: list-item;
}

& a {
  color: #0000ee;
  text-decoration: underline;
}

/* Tables, task lists and indents authored in the rich text editor render the same
   way here: the classes travel with the markup, the rules have to travel with it too. */
& .nvb-rt-size-8 { font-size: 8px; }
& .nvb-rt-size-9 { font-size: 9px; }
& .nvb-rt-size-10 { font-size: 10px; }
& .nvb-rt-size-11 { font-size: 11px; }
& .nvb-rt-size-12 { font-size: 12px; }
& .nvb-rt-size-14 { font-size: 14px; }
& .nvb-rt-size-16 { font-size: 16px; }
& .nvb-rt-size-18 { font-size: 18px; }
& .nvb-rt-size-20 { font-size: 20px; }
& .nvb-rt-size-24 { font-size: 24px; }
& .nvb-rt-size-28 { font-size: 28px; }
& .nvb-rt-size-32 { font-size: 32px; }
& .nvb-rt-size-36 { font-size: 36px; }
& .nvb-rt-size-48 { font-size: 48px; }
& .nvb-rt-size-72 { font-size: 72px; }
& .nvb-rt-leading-1 { line-height: 1; }
& .nvb-rt-leading-1-15 { line-height: 1.15; }
& .nvb-rt-leading-1-25 { line-height: 1.25; }
& .nvb-rt-leading-1-5 { line-height: 1.5; }
& .nvb-rt-leading-1-6 { line-height: 1.6; }
& .nvb-rt-leading-1-75 { line-height: 1.75; }
& .nvb-rt-leading-2 { line-height: 2; }
& .nvb-rt-leading-2-5 { line-height: 2.5; }
& .nvb-rt-leading-3 { line-height: 3; }
& table.nvb-rt-table { border-collapse: collapse; width: 100%; margin: 12px 0; table-layout: fixed; }
& table.nvb-rt-table td, table.nvb-rt-table th { padding: 6px 8px; vertical-align: top; word-break: break-word; }
& table.nvb-rt-table th { background: #f1f5f9; font-weight: 600; text-align: left; }
& table.nvb-rt-table-border-all td, table.nvb-rt-table-border-all th { border: 1px solid #cbd5e1; }
& table.nvb-rt-table-border-outer { border: 1px solid #cbd5e1; }
& table.nvb-rt-table-border-none td, table.nvb-rt-table-border-none th { border: 0; }
& table.nvb-rt-table .nvb-rt-valign-middle { vertical-align: middle; }
& table.nvb-rt-table .nvb-rt-valign-bottom { vertical-align: bottom; }
& ul.nvb-rt-task-list { list-style: none; padding-inline-start: 4px; }
& li.nvb-rt-task-item { list-style: none; position: relative; padding-inline-start: 26px; display: block; }
& li.nvb-rt-task-item::before { content: ''; position: absolute; inset-inline-start: 0; top: 0.22em; width: 15px; height: 15px; border: 1.5px solid #94a3b8; border-radius: 3px; background: #fff; box-sizing: border-box; }
& li.nvb-rt-task-item.nvb-rt-task-checked::before { background: #3b82f6; border-color: #3b82f6; }
& li.nvb-rt-task-item.nvb-rt-task-checked::after { content: ''; position: absolute; inset-inline-start: 5px; top: 0.4em; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
& li.nvb-rt-task-item.nvb-rt-task-checked { color: #64748b; text-decoration: line-through; }
& .nvb-rt-indent-1 { margin-inline-start: 32px; }
& .nvb-rt-indent-2 { margin-inline-start: 64px; }
& .nvb-rt-indent-3 { margin-inline-start: 96px; }
& .nvb-rt-indent-4 { margin-inline-start: 128px; }
& .nvb-rt-indent-5 { margin-inline-start: 160px; }
& .nvb-rt-indent-6 { margin-inline-start: 192px; }
& .nvb-rt-indent-7 { margin-inline-start: 224px; }
& .nvb-rt-indent-8 { margin-inline-start: 256px; }
& .nvb-rt-embed { display: block; width: 100%; aspect-ratio: 16 / 9; border: 0; border-radius: 8px; }
& .nvb-rt-media-node video, .nvb-rt-media-node iframe { display: block; max-width: 100%; border-radius: 8px; }
`.trim();

import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

@Component({
  selector: 'custom-html-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NvbTemplateHtmlPipe, ElementWrapper, NvbStyleOutlet],
  templateUrl: './custom-html-element.html',
  styleUrl: './custom-html-element.scss',
})
export class CustomHtmlElement implements OnInit, OnDestroy {
  readonly templateScopeId = `nvb-custom-html-template-${Math.random().toString(36).slice(2, 11)}`;

  readonly templateScopeSelector = `[data-nvb-template-scope="${this.templateScopeId}"]`;

  model = input.required<CustomHtmlModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-custom-html', 'custom-html');

  private renderVersion = signal<number>(0);

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private templateEngineService = inject(TemplateEngineService);

  private elementActionService = inject(ElementActionService);

  readonly normalizedTemplate = computed<string | null>(() => {
    this.renderVersion();
    const source = this.templateEngineService.resolveTemplateContentByName(
      this.resolveTemplateName(),
      this.resolveTemplateMarkupFallback(),
    );
    return this.normalizeTemplate(source);
  });

  readonly renderedTemplate = computed<{ html: string; cssText: string }>(() => {
    this.renderVersion();
    const template = this.normalizedTemplate();
    if (!template) {
      return {
        html: '',
        cssText: '',
      };
    }
    return this.templateEngineService.renderTemplateWithCss(template, this.buildRuntimeContext());
  });

  readonly renderedHtml = computed<string>(() => this.renderedTemplate().html);

  readonly styleOutletKey = computed<string>(() => {
    const elementName = String(this.model()?.name ?? '').trim();
    return `custom-html:${elementName || this.templateScopeId}:template-css`;
  });

  readonly templateCss = computed<string>(() => {
    const template = this.normalizedTemplate();
    const defaultCss = [
      `${this.templateScopeSelector} {\n  color: var(--nvb-color-neutral-700);\n}`,
      DEFAULT_CUSTOM_HTML_CONTENT_CSS.replaceAll('&', this.templateScopeSelector),
    ].join('\n\n');
    if (!template) {
      return defaultCss;
    }
    // Scoped to this element only. A second copy under the shared `.nvb-custom-html` class
    // used to reach every custom HTML element in the view, so one element's `.route` styled
    // another element's `.route`.
    const scopedCss = this.templateEngineService.resolveTemplateCss(
      template,
      this.templateScopeSelector,
    );
    return [defaultCss, scopedCss]
      .map((cssText) => String(cssText ?? '').trim())
      .filter((cssText, index, all) => cssText.length > 0 && all.indexOf(cssText) === index)
      .join('\n\n');
  });

  private readonly valueChangedHandler = (): void => {
    this.bumpRenderVersion();
  };

  private readonly dataMutatedHandler = (): void => {
    this.bumpRenderVersion();
  };

  private readonly propertyChangedHandler = (): void => {
    this.bumpRenderVersion();
  };

  ngOnInit(): void {
    this.bumpRenderVersion();
    this.dataService.onValueChanged.add(this.valueChangedHandler);
    this.dataService.onDataMutated.add(this.dataMutatedHandler);
    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.dataService.onValueChanged.remove(this.valueChangedHandler);
    this.dataService.onDataMutated.remove(this.dataMutatedHandler);
    this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);
  }

  async onContentClick(event: MouseEvent): Promise<void> {
    const runtimeContext = this.buildRuntimeContext();
    const handled = await this.templateEngineService.handleTemplateClickEvent(
      event,
      runtimeContext,
      this.model(),
    );
    if (handled) {
      return;
    }
    await this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'click',
      runtimeContext,
    );
  }

  private buildRuntimeContext(): Record<string, unknown> {
    const model = this.model();
    const elementName = String(model?.name ?? '').trim();
    const repeaterContext = this.resolveRepeaterRuntimeContext(model);
    const context = {
      ...(this.dataService.getData() ?? {}),
      // Row scope of the surrounding repeater (dynamicTable/dynamicPanel row, or
      // a table cell): puts the sibling field names and `index` on the template
      // context, so `{column2}` and `{index}` resolve against this row.
      ...(buildElementRowRuntimeContext(model, (dataPath) => this.dataService.getValue(dataPath)) ??
        {}),
      value: model?.value ?? null,
      element: model,
      row: repeaterContext.row,
      panel: repeaterContext.panel,
      parentIndex: repeaterContext.parentIndex,
    } as Record<string, unknown>;
    if (elementName) {
      context[elementName] = model?.value ?? null;
    }
    return this.templateEngineService.applyTemplateFieldMap(
      context,
      this.resolveTemplateFieldMap(),
    );
  }

  private resolveRepeaterRuntimeContext(model: CustomHtmlModel): {
    row: Record<string, unknown> | null;
    panel: Record<string, unknown> | null;
    parentIndex: number | null;
  } {
    // A table cell declares its row array explicitly, so the parentElement walk
    // below (which only knows dynamicPanel/dynamicTable) would not find it.
    const rowScope = resolveElementRowScope(model, (dataPath) =>
      this.dataService.getValue(dataPath),
    );
    if (rowScope) {
      return {
        row: rowScope.rowValue,
        panel: rowScope.rowValue,
        parentIndex: rowScope.rowIndex,
      };
    }

    let current: CustomHtmlModel | null | undefined = model;

    while (current?.parentElement) {
      const parent = current.parentElement;
      const parentType = String(parent.type ?? '').trim();
      if (
        (isTemplateContainerType(parentType) || parentType === 'dynamicTable') &&
        String(parent.dataPath ?? '').trim()
      ) {
        const parentIndex = this.resolveContextIndex(current, parent as Record<string, unknown>);
        const rowPath = templateRowPath(String(parent.dataPath), parentIndex, parentType);
        const rowValue = this.dataService.getValue(rowPath);
        const normalizedRow =
          rowValue && typeof rowValue === 'object' && !Array.isArray(rowValue)
            ? (rowValue as Record<string, unknown>)
            : null;
        return {
          row: normalizedRow,
          panel: normalizedRow,
          parentIndex,
        };
      }
      current = parent as CustomHtmlModel;
    }

    return {
      row: null,
      panel: null,
      parentIndex: null,
    };
  }

  private resolveContextIndex(
    child: CustomHtmlModel | null | undefined,
    parent: Record<string, unknown>,
  ): number {
    const indexedFromPath = this.resolveContextIndexFromDataPath(
      String(child?.dataPath ?? ''),
      String(parent['dataPath'] ?? ''),
    );
    if (indexedFromPath !== null) {
      return indexedFromPath;
    }
    if (typeof child?.index === 'number' && Number.isFinite(child.index)) {
      return child.index;
    }
    const parentIndex = Number(parent['index']);
    if (Number.isFinite(parentIndex)) {
      return parentIndex;
    }
    return 0;
  }

  private resolveContextIndexFromDataPath(
    childDataPath: string,
    parentDataPath: string,
  ): number | null {
    const normalizedChildPath = String(childDataPath ?? '').trim();
    const normalizedParentPath = String(parentDataPath ?? '').trim();
    if (!normalizedChildPath || !normalizedParentPath) {
      return null;
    }
    if (!normalizedChildPath.startsWith(`${normalizedParentPath}[`)) {
      return null;
    }
    const relativePath = normalizedChildPath.slice(normalizedParentPath.length);
    const indexMatch = relativePath.match(/^\[(\d+)\]/);
    if (!indexMatch) {
      return null;
    }
    const parsedIndex = Number(indexMatch[1]);
    return Number.isFinite(parsedIndex) ? parsedIndex : null;
  }

  private resolveTemplateFieldMap(): Record<string, unknown> | null {
    const target = this.model() as unknown as Record<string, unknown>;
    const htmlFieldMap = target['htmlTemplateFieldMap'];
    if (htmlFieldMap && typeof htmlFieldMap === 'object' && !Array.isArray(htmlFieldMap)) {
      return htmlFieldMap as Record<string, unknown>;
    }
    const fieldMap = target['templateFieldMap'];
    return fieldMap && typeof fieldMap === 'object' && !Array.isArray(fieldMap)
      ? (fieldMap as Record<string, unknown>)
      : null;
  }

  private resolveTemplateName(): string {
    const target = this.model() as unknown as Record<string, unknown>;
    const htmlTemplateName = String(target['htmlTemplateName'] ?? '').trim();
    if (htmlTemplateName) {
      return htmlTemplateName;
    }
    const templateName = String(target['templateName'] ?? '').trim();
    if (templateName) {
      return templateName;
    }
    const legacyRef = String(target['htmlTemplateRef'] ?? target['templateRef'] ?? '').trim();
    if (legacyRef) {
      return legacyRef;
    }
    return '';
  }

  private resolveTemplateMarkupFallback(): string {
    const target = this.model() as unknown as Record<string, unknown>;
    const htmlTemplate = String(target['htmlTemplate'] ?? '').trim();
    if (htmlTemplate) {
      return htmlTemplate;
    }
    const template = String(target['template'] ?? '').trim();
    if (template) {
      return template;
    }
    const legacyTemplate = String(
      target['templateHtml'] ?? target['templateMarkup'] ?? target['htmlContent'] ?? '',
    ).trim();
    if (legacyTemplate) {
      return legacyTemplate;
    }
    return '';
  }

  private normalizeTemplate(source: unknown): string | null {
    if (typeof source !== 'string') {
      return null;
    }
    const normalized = source.trim();
    if (!normalized) {
      return null;
    }
    const lowered = normalized.toLowerCase();
    if (lowered === 'null' || lowered === 'undefined') {
      return null;
    }
    return normalized;
  }

  private bumpRenderVersion(): void {
    this.renderVersion.update((value) => value + 1);
  }
}
