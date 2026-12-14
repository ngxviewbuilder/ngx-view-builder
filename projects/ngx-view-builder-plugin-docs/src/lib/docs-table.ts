import type {
  IViewLogicGraph,
  IViewLogicNode,
  IViewLogicRule,
  ViewLogicSegment,
} from '@ngxviewbuilder/plugin-shared';
import {
  englishTranslate,
  humanize,
  NvbTranslate,
  plainText,
} from '@ngxviewbuilder/plugin-shared';
import type { INgxViewBuilderViewDocs } from './docs.types';

/** Rows filled in from the view's logic. */
export type DocsRowKind = 'required' | 'logic' | 'validation' | 'data' | 'events';

export const DOCS_ROW_KINDS: DocsRowKind[] = ['required', 'logic', 'validation', 'data', 'events'];

export interface IDocsOptions {
  groupByPage: boolean;
}

export const DEFAULT_DOCS_OPTIONS: IDocsOptions = {
  groupByPage: true,
};

export interface IDocsCell {
  segments: ViewLogicSegment[];
  expression?: string;
}

/** A row picked for an element, resolved against the view as it is now. */
export interface IDocsRowValue {
  /** `required`, `logic`… or `prop:<key>`. */
  id: string;
  label: string;
  /** Rules, for the rows that come from the logic. */
  cells?: IDocsCell[];
  /** The value, for a property row. */
  text?: string;
  /** Nothing to show any more (the property was removed, the rule deleted). */
  empty: boolean;
}

/** A row that can still be added to an element, with a preview of what it would show. */
export interface IDocsRowOption {
  id: string;
  label: string;
  preview: string;
  group: 'logic' | 'property';
}

/** One element: its description, the rows picked for it, and what the view says about it. */
export interface IDocsEntry {
  node: IViewLogicNode;
  /** Path under which the description is stored. */
  key: string;
  description: string;
  rows: IDocsRowValue[];
  /** Rows that can be added; only computed for documented elements. */
  options: IDocsRowOption[];
  /** Everything the logic says about the element, by kind, whatever is picked. */
  generated: Record<DocsRowKind, IDocsCell[]>;
}

export interface IDocsSection {
  name: string;
  label: string;
  entries: IDocsEntry[];
}

export interface IDocsModel {
  title: string;
  viewCode: string;
  summary: string;
  /** Documented elements only, grouped by page when asked. */
  sections: IDocsSection[];
  /** Elements that count towards the progress: fields, and anything with logic or a description. */
  totalCount: number;
  documentedCount: number;
  /** Counted elements without a description yet, in form order, for the "Add element" picker. */
  undocumented: IDocsEntry[];
  /** Descriptions whose element is no longer in the view. */
  orphans: Array<{ key: string; description: string }>;
}

/** Reads an element's own definition by path, so property rows can show their value. */
export type DocsDefinitionLookup = (path: string) => Record<string, unknown> | null;

const FIELD_GROUPS = new Set(['singleLineInput', 'choiceInputs', 'tables', 'options']);

const LAYOUT_TYPES = new Set(['page', 'panel', 'tabs', 'tabsPro', 'accordion', 'splitter', 'emptyBlock', 'row', 'column', 'divider', 'spacer', 'pageTitle']);

/** Shown in the header or covered by the logic rows, so never offered as a property row. */
const SKIPPED_PROPERTIES = new Set([
  'name', 'type', 'label', 'events', 'validators', 'visibleIf', 'requireIf', 'disableIf', 'readonlyIf',
  'resetIf', 'expression', 'dataSource', 'dataSourceName', 'required', 'template', 'rows', 'parentName',
  'path', 'dependsOn', 'logicExecutionMode', 'validationExecutionMode', 'propertyType', 'schemaPath', 'dataPath',
]);

/** Look and layout settings say nothing to someone reading about the field. */
const STYLE_PROPERTY = /css|class|style|color|colour|width|height|padding|margin|font|radius|shadow|border|icon|align|variant|tone|testid|spacing|gap|size|elevation|density/i;

/** Properties whose name reads differently in documentation than in the builder (`docs.prop.<key>`). */
const DOCS_PROPERTY_KEYS = new Set(['value', 'defaultValue', 'readOnly']);

/** Builds the documentation from the view logic and the written descriptions. */
export function buildDocsModel(
  graph: IViewLogicGraph,
  docs: INgxViewBuilderViewDocs | null,
  options: IDocsOptions,
  fallbackTitle: string,
  /** Elements to show although they have no description yet: the one being written. */
  drafts: ReadonlySet<string> = new Set(),
  definitionOf: DocsDefinitionLookup = () => null,
  /** The words of the documentation, in the builder's language. */
  t: NvbTranslate = englishTranslate,
): IDocsModel {
  const rulesByOwner = new Map<string, IViewLogicRule[]>();
  graph.rules.forEach((rule) => rulesByOwner.set(rule.owner, [...(rulesByOwner.get(rule.owner) ?? []), rule]));
  const descriptions = docs?.elements ?? {};

  const entries = graph.nodes
    .filter((node) => node.kind === 'element' && node.type !== 'page')
    .map((node) => {
      const doc = descriptions[node.name];
      const documented = !!doc?.description || drafts.has(node.name);
      return toEntry(
        node,
        rulesByOwner.get(node.id) ?? [],
        doc?.description ?? '',
        doc?.rows ?? [],
        documented ? definitionOf(node.name) : null,
        documented,
        t,
      );
    });

  const counted = entries.filter((entry) => entry.description || isField(entry.node) || hasLogic(entry));
  const documented = entries.filter((entry) => entry.description || drafts.has(entry.key));

  const sections: IDocsSection[] = [];
  if (options.groupByPage) {
    const byPage = new Map<string, IDocsEntry[]>();
    documented.forEach((entry) => {
      const page = entry.node.pageName ?? '';
      byPage.set(page, [...(byPage.get(page) ?? []), entry]);
    });
    [...graph.pages.map((page) => page.name), ''].forEach((page) => {
      const list = byPage.get(page);
      if (list?.length) {
        sections.push({
          name: page,
          label: page ? (graph.pages.find((item) => item.name === page)?.label ?? page) : t('docs.notOnPage'),
          entries: list,
        });
      }
    });
  } else if (documented.length > 0) {
    sections.push({ name: '', label: '', entries: documented });
  }

  const known = new Set(entries.map((entry) => entry.key));
  return {
    title: docs?.title || fallbackTitle,
    viewCode: docs?.viewCode ?? '',
    summary: docs?.summary ?? '',
    sections,
    totalCount: counted.length,
    documentedCount: entries.filter((entry) => entry.description).length,
    undocumented: counted.filter((entry) => !entry.description && !drafts.has(entry.key)),
    orphans: Object.entries(descriptions)
      .filter(([key]) => !known.has(key))
      .map(([key, entry]) => ({ key, description: entry.description })),
  };
}

function isField(node: IViewLogicNode): boolean {
  return FIELD_GROUPS.has(node.group ?? '') || (!LAYOUT_TYPES.has(node.type ?? '') && node.group === '');
}

function hasLogic(entry: IDocsEntry): boolean {
  return DOCS_ROW_KINDS.some((kind) => kind !== 'required' && entry.generated[kind].length > 0);
}

function toEntry(
  node: IViewLogicNode,
  rules: IViewLogicRule[],
  description: string,
  rowIds: string[],
  definition: Record<string, unknown> | null,
  documented: boolean,
  t: NvbTranslate,
): IDocsEntry {
  const cell = (rule: IViewLogicRule): IDocsCell => ({ segments: rule.segments, expression: rule.expression });
  const requiredRule = rules.find((rule) => rule.property === 'requireIf');
  const requiredValidator = rules.find((rule) => rule.kind === 'validation' && rule.subtype === 'required');
  const generated: Record<DocsRowKind, IDocsCell[]> = {
    required:
      node.required || requiredValidator
        ? [{ segments: [{ text: t('docs.yes') }] }]
        : requiredRule
          ? // The rule reads "Required when …": in this row the first words become "When".
            [{ segments: [{ text: `${t('docs.required.when')} ` }, ...requiredRule.segments.slice(1)], expression: requiredRule.expression }]
          : [],
    logic: rules.filter((rule) => isConditionProperty(rule.property) && rule.property !== 'requireIf').map(cell),
    validation: rules.filter((rule) => rule.property.startsWith('validators[') && rule !== requiredValidator).map(cell),
    data: rules.filter((rule) => rule.property === 'dataSource').map(cell),
    events: rules.filter((rule) => rule.property.startsWith('events[')).map(cell),
  };

  const rows: IDocsRowValue[] = rowIds.map((id) => {
    if (id.startsWith('prop:')) {
      const key = id.slice(5);
      const text = definition && key in definition ? formatValue(definition[key], t) : '';
      return { id, label: propertyLabel(key, t), text, empty: !text };
    }
    const kind = id as DocsRowKind;
    const cells = generated[kind] ?? [];
    return { id, label: DOCS_ROW_KINDS.includes(kind) ? t(`docs.row.${kind}`) : humanize(id), cells, empty: cells.length === 0 };
  });

  const options: IDocsRowOption[] = [];
  if (documented) {
    const taken = new Set(rowIds);
    DOCS_ROW_KINDS.forEach((kind) => {
      if (!taken.has(kind) && generated[kind].length > 0) {
        options.push({
          id: kind,
          label: t(`docs.row.${kind}`),
          preview: generated[kind].map((item) => segmentsToPlain(item.segments)).join('; '),
          group: 'logic',
        });
      }
    });
    Object.entries(definition ?? {})
      .filter(([key]) => !taken.has(`prop:${key}`) && isDocumentableProperty(key))
      .forEach(([key, value]) => {
        // A flag that is off or an empty list says nothing worth a row.
        const preview = value === false || (Array.isArray(value) && value.length === 0) ? '' : formatValue(value, t);
        if (preview && !(value !== null && typeof value === 'object' && !Array.isArray(value))) {
          options.push({ id: `prop:${key}`, label: propertyLabel(key, t), preview, group: 'property' });
        }
      });
  }

  return { node, key: node.name, description, rows, options, generated };
}

function isConditionProperty(property: string): boolean {
  return ['visibleIf', 'requireIf', 'disableIf', 'readonlyIf', 'resetIf', 'expression'].includes(property);
}

function isDocumentableProperty(key: string): boolean {
  return !SKIPPED_PROPERTIES.has(key) && !key.startsWith('_') && !STYLE_PROPERTY.test(key);
}

/** The builder's own name for the property (`property.<key>`), so it reads the same in both places. */
function propertyLabel(key: string, t: NvbTranslate): string {
  return DOCS_PROPERTY_KEYS.has(key) ? t(`docs.prop.${key}`) : t(`property.${key}`, undefined, humanize(key));
}

/** A property value as a reader would want it: options by their labels, flags as Yes/No. */
function formatValue(value: unknown, t: NvbTranslate): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  if (typeof value === 'boolean') {
    return value ? t('docs.yes') : t('docs.no');
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'string') {
    return truncate(plainText(value), 300);
  }
  if (Array.isArray(value)) {
    const items = value
      .map((item) =>
        item && typeof item === 'object'
          ? plainText((item as Record<string, unknown>)['label'] ?? (item as Record<string, unknown>)['name'] ?? (item as Record<string, unknown>)['value'])
          : plainText(item),
      )
      .filter(Boolean);
    return truncate(items.join(', '), 300);
  }
  try {
    return truncate(JSON.stringify(value), 200);
  } catch {
    return '';
  }
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

function segmentsToPlain(segments: ViewLogicSegment[]): string {
  return segments
    .map((segment) => ('ref' in segment ? segment.label : segment.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

// ── Export ─────────────────────────────────────────────────────────────────────

function escapeHtml(value: string): string {
  return String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string);
}

/** A reference to a name the view does not have is marked, so the reader does not go looking. */
function refLabel(segment: { ref: string; label: string }, t: NvbTranslate): string {
  return segment.ref.startsWith('missing:') ? t('docs.export.notInView', { name: segment.label }) : segment.label;
}

function segmentsToHtml(segments: ViewLogicSegment[], t: NvbTranslate): string {
  return segments
    .map((segment) => ('ref' in segment ? `<strong>${escapeHtml(refLabel(segment, t))}</strong>` : escapeHtml(segment.text)))
    .join('')
    .trim();
}

function rowValueHtml(row: IDocsRowValue, t: NvbTranslate): string {
  if (row.empty) {
    return '—';
  }
  if (row.text !== undefined) {
    return escapeHtml(row.text);
  }
  const cells = row.cells ?? [];
  return cells.length === 1
    ? segmentsToHtml(cells[0].segments, t)
    : `<ul>${cells.map((cell) => `<li>${segmentsToHtml(cell.segments, t)}</li>`).join('')}</ul>`;
}

/** "Column of Order lines · Date picker", or just the type on page level. */
function headerMeta(entry: IDocsEntry): string {
  return [entry.node.context, entry.node.typeLabel].filter(Boolean).join(' · ');
}

function summaryLine(model: IDocsModel, generatedOn: string, t: NvbTranslate): string {
  return t('docs.export.summary', {
    code: model.viewCode || t('docs.export.noCode'),
    documented: model.documentedCount,
    total: model.totalCount,
    date: generatedOn,
  });
}

function exportedSections(model: IDocsModel): IDocsSection[] {
  return model.sections
    .map((section) => ({ ...section, entries: section.entries.filter((entry) => entry.description) }))
    .filter((section) => section.entries.length > 0);
}

/**
 * Plain semantic HTML: a heading per page and a small table per element, its name across
 * the top, the description over both columns, then the picked rows as name and value.
 * Confluence, Notion, Google Docs and Word all keep exactly this when it is pasted.
 */
export function docsToHtml(model: IDocsModel, _options: IDocsOptions, generatedOn: string, t: NvbTranslate = englishTranslate): string {
  const parts: string[] = [`<h1>${escapeHtml(model.title)}</h1>`, `<p>${escapeHtml(summaryLine(model, generatedOn, t))}</p>`];
  if (model.summary) {
    parts.push(model.summary);
  }
  exportedSections(model).forEach((section) => {
    if (section.label) {
      parts.push(`<h2>${escapeHtml(section.label)}</h2>`);
    }
    section.entries.forEach((entry) => {
      const rows = [
        `<tr><td colspan="2">${entry.description}</td></tr>`,
        ...entry.rows
          .filter((row) => !row.empty)
          .map((row) => `<tr><th>${escapeHtml(row.label)}</th><td>${rowValueHtml(row, t)}</td></tr>`),
      ];
      parts.push(
        `<table><thead><tr><th colspan="2">${escapeHtml(entry.node.label)} <code>${escapeHtml(entry.node.name)}</code> · ${escapeHtml(headerMeta(entry))}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`,
      );
    });
  });
  return parts.join('\n');
}

/** A standalone page around the same HTML, for the download. */
export function docsToHtmlFile(
  model: IDocsModel,
  options: IDocsOptions,
  generatedOn: string,
  t: NvbTranslate = englishTranslate,
  language = 'en',
): string {
  return `<!doctype html>
<html lang="${escapeHtml(language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(model.title)}</title>
<style>
body{font:14px/1.55 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#1f2328;max-width:900px;margin:40px auto;padding:0 24px}
h1{font-size:26px;margin:0 0 8px}h2{font-size:18px;margin:32px 0 10px}
table{border-collapse:collapse;width:100%;margin:0 0 16px}th,td{border:1px solid #d0d7de;padding:8px 10px;text-align:left;vertical-align:top}
thead th{background:#f6f8fa;font-weight:600}tbody th{width:160px;font-weight:600;color:#57606a}
code{font:12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:#f6f8fa;padding:1px 4px;border-radius:4px;font-weight:400}
td ul{margin:0;padding-left:18px}td p{margin:0 0 6px}td p:last-child{margin:0}p{margin:0 0 12px}
</style>
</head>
<body>
${docsToHtml(model, options, generatedOn, t)}
</body>
</html>
`;
}

function htmlToMarkdownInline(html: string): string {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '_$2_')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function segmentsToMarkdown(segments: ViewLogicSegment[], t: NvbTranslate): string {
  return segments
    .map((segment) => ('ref' in segment ? `**${refLabel(segment, t)}**` : segment.text))
    .join('')
    .trim();
}

function escapePipes(value: string): string {
  return value.replace(/\|/g, '\\|');
}

function rowValueMarkdown(row: IDocsRowValue, t: NvbTranslate): string {
  if (row.empty) {
    return '—';
  }
  if (row.text !== undefined) {
    return row.text;
  }
  return (row.cells ?? []).map((cell) => segmentsToMarkdown(cell.segments, t)).join('<br>');
}

/**
 * GitHub flavoured Markdown, which Confluence, Jira, GitLab and GitHub all read. Markdown
 * tables cannot span columns, so the description is a paragraph under the element heading
 * and the picked rows follow as a two column table.
 */
export function docsToMarkdown(model: IDocsModel, _options: IDocsOptions, generatedOn: string, t: NvbTranslate = englishTranslate): string {
  const lines: string[] = [`# ${model.title}`, '', summaryLine(model, generatedOn, t), ''];
  if (model.summary) {
    lines.push(htmlToMarkdownInline(model.summary), '');
  }
  exportedSections(model).forEach((section) => {
    if (section.label) {
      lines.push(`## ${section.label}`, '');
    }
    section.entries.forEach((entry) => {
      lines.push(`### ${entry.node.label} \`${entry.node.name}\``, '', `_${headerMeta(entry)}_`, '', htmlToMarkdownInline(entry.description), '');
      const rows = entry.rows.filter((row) => !row.empty);
      if (rows.length > 0) {
        lines.push(
          `| ${escapePipes(t('docs.export.property'))} | ${escapePipes(t('docs.export.value'))} |`,
          '| --- | --- |',
          ...rows.map((row) => `| ${escapePipes(row.label)} | ${escapePipes(rowValueMarkdown(row, t))} |`),
          '',
        );
      }
    });
  });
  return lines.join('\n');
}
