import type { INgxViewBuilderAiPlugin } from '@ngxviewbuilder/designer';
import {
  plainText,
  segmentsToText,
} from '@ngxviewbuilder/plugin-shared';
import type { NgxViewBuilderDocsService } from './docs.service';
import { DOCS_ROW_KINDS, IDocsEntry, IDocsOptions, buildDocsModel, docsToHtml, docsToMarkdown } from './docs-table';

const AI_OPTIONS: IDocsOptions = { groupByPage: true };

export const NGX_VIEW_BUILDER_DOCS_AI_ID = 'documentation';

/**
 * The documentation for AI clients: read what every field is for, write descriptions,
 * and get the same table the person copies into Confluence.
 */
export function createDocsAiPlugin(docs: NgxViewBuilderDocsService): INgxViewBuilderAiPlugin {
  const model = (options: IDocsOptions = AI_OPTIONS) => {
    docs.refresh();
    return buildDocsModel(docs.graph(), docs.docs(), options, docs.viewTitle(), new Set(), docs.definitionLookup());
  };
  const today = () => new Date().toISOString().slice(0, 10);
  const findRow = (name: string) => {
    const normalized = String(name ?? '').trim();
    const rows = allEntries(model());
    return (
      rows.find((row) => row.key === normalized) ??
      rows.find((row) => row.key.split('.').pop() === normalized) ??
      null
    );
  };
  const toHtml = (args: Record<string, unknown>): string => {
    const html = String(args['html'] ?? '').trim();
    if (html) {
      return html;
    }
    const text = String(args['text'] ?? '').trim();
    return text
      .split(/\n{2,}/)
      .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
      .join('');
  };

  return {
    id: NGX_VIEW_BUILDER_DOCS_AI_ID,
    title: 'Documentation',
    description:
      'Field documentation of the open view, kept outside the view JSON under the view code: a description per element (what it means, who fills it in, where the value goes), a summary of the whole form, and the generated field reference table with the rules of each field. Write descriptions with setDescription; never put documentation text into element properties.',
    query: {
      element: 'Optional element name or path: just that element, with its description and rules.',
      format: 'Optional "json" (default), "markdown" or "html": markdown and html return the finished table as the person would copy it.',
      missingOnly: 'Optional true: only fields that have no description yet.',
    },
    read: (query) => {
      const current = model();
      const format = String(query['format'] ?? 'json');
      if (format === 'markdown') {
        return docsToMarkdown(current, AI_OPTIONS, today());
      }
      if (format === 'html') {
        return docsToHtml(current, AI_OPTIONS, today());
      }
      const element = String(query['element'] ?? '').trim();
      const missingOnly = query['missingOnly'] === true || query['missingOnly'] === 'true';
      const rows = allEntries(current)
        .map((row) => ({ row, page: row.node.pageLabel ?? '' }))
        .filter(({ row }) => (!element || row.key === element || row.key.split('.').pop() === element) && (!missingOnly || !row.description));
      if (element && rows.length === 0) {
        throw new Error(`No documented field '${element}'. Read without a query to see every field name.`);
      }
      return {
        viewCode: current.viewCode || null,
        title: current.title,
        summary: plainText(current.summary) || null,
        storage: docs.browserOnly ? 'browser' : docs.storageLabel(),
        documented: current.documentedCount,
        elementsCounted: current.totalCount,
        elements: rows.map(({ row, page }) => ({
          name: row.key,
          label: row.node.label,
          type: row.node.typeLabel,
          ...(row.node.context ? { context: row.node.context } : {}),
          ...(page ? { page } : {}),
          description: plainText(row.description) || null,
          ...(row.description ? { descriptionHtml: row.description } : {}),
          required: row.generated.required.map((cell) => segmentsToText(cell.segments)).join('; ') || 'No',
          rules: DOCS_ROW_KINDS.filter((kind) => kind !== 'required')
            .flatMap((kind) => row.generated[kind])
            .map((cell) => segmentsToText(cell.segments)),
          ...(row.rows.length ? { rowsInTable: row.rows.map((item) => item.id) } : {}),
        })),
        ...(current.orphans.length ? { descriptionsWithoutField: current.orphans.map((orphan) => orphan.key) } : {}),
      };
    },
    commands: [
      {
        name: 'setDescription',
        description:
          'Writes the description of one element. Plain text with blank lines between paragraphs, or simple HTML (p, strong, em, ul, ol, li, a). Replaces what was there; an empty text removes it. Saved for the whole team right away.',
        params: {
          element: 'Element name or path, e.g. "vatNumber" or "billing.city".',
          text: 'The description as plain text.',
          html: 'Or the description as HTML instead of text.',
        },
        example: {
          element: 'vatNumber',
          text: 'VAT number of the applicant company. Required for EU companies above the VAT threshold; finance checks it against VIES.',
        },
        run: (args) => {
          docs.ensureLoaded();
          const row = findRow(String(args['element'] ?? ''));
          if (!row) {
            throw new Error(`No element '${String(args['element'] ?? '')}' in this view.`);
          }
          docs.setDescription(row.key, toHtml(args));
          return { element: row.key, description: plainText(docs.descriptionOf(row.key)) || null };
        },
      },
      {
        name: 'setRows',
        description:
          'Sets the rows shown under one element\'s description in the documentation table, in order. Use "required", "logic", "validation", "data", "events" for what the view\'s logic says, or "prop:<key>" for one of the element\'s own properties, such as "prop:placeholder". The element needs a description first.',
        params: {
          element: 'Element name or path.',
          rows: 'Array of row ids, e.g. ["required", "logic", "prop:placeholder"]. An empty array clears them.',
        },
        example: { element: 'vatNumber', rows: ['required', 'validation'] },
        run: (args) => {
          docs.ensureLoaded();
          const row = findRow(String(args['element'] ?? ''));
          if (!row || !docs.descriptionOf(row.key)) {
            throw new Error(`Element '${String(args['element'] ?? '')}' has no description yet. Write one with setDescription first.`);
          }
          const rows = Array.isArray(args['rows']) ? (args['rows'] as unknown[]).map((item) => String(item)) : [];
          docs.setRows(row.key, rows);
          return { element: row.key, rows: docs.rowsOf(row.key) };
        },
      },
      {
        name: 'setSummary',
        description: 'Writes the summary at the top of the documentation: what the form is for, who uses it, what happens after it is sent.',
        params: { text: 'The summary as plain text.', html: 'Or the summary as HTML.' },
        run: (args) => {
          docs.ensureLoaded();
          docs.setSummary(toHtml(args));
          return { summary: plainText(docs.docs()?.summary) || null };
        },
      },
      {
        name: 'setTitle',
        description: 'Sets the title of the generated documentation page. An empty title goes back to the view title.',
        params: { title: 'The page title.' },
        run: (args) => {
          docs.ensureLoaded();
          docs.setTitle(String(args['title'] ?? ''));
          return { title: model().title };
        },
      },
    ],
  };
}

/** Documented and undocumented elements together, in form order. */
function allEntries(model: ReturnType<typeof buildDocsModel>): IDocsEntry[] {
  return [...model.sections.flatMap((section) => section.entries), ...model.undocumented].sort(
    (a, b) => a.node.order - b.node.order,
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string);
}
