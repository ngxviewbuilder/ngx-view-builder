# @ngxviewbuilder/plugin-docs

Field documentation for the [NGX View Builder](https://ngxviewbuilder.io) designer.

- Every element gets a **Documentation** section in the Properties panel: rich text about what the field means, who fills it in and where the value goes.
- The text is **not** written into the view JSON. It is kept in its own document, keyed by the view code and the element names, and saved through a storage you choose (your server, typically).
- A **Documentation** tab lists the documented elements, each as a small table: the element name across the top, the description over both columns, and under it the rows added with **Add a row**, as name and value. A row is either what the view's logic says (required rule, logic, validation, data source, events, in plain words) or one of the element's own properties (placeholder, options, minimum and so on). Rows are picked per element and saved with the documentation, so long logic stays readable and every element shows only what matters for it.
- A counter shows how many elements are documented out of how many, and **Document an element** picks one that has no description yet.
- **Copy for Confluence** puts the page on the clipboard as plain semantic HTML, which Confluence, Notion, Google Docs and Word keep when pasted. Markdown, an HTML page and the raw documentation JSON are one click away too.
- AI clients connected over MCP read the documentation and the generated table (`nvb_read_plugin` with `documentation`) and write descriptions (`setDescription`).

## Install

```bash
npm i @ngxviewbuilder/plugin-docs
```

```ts
import { provideNgxViewBuilderDocs, createHttpDocsStorage } from '@ngxviewbuilder/plugin-docs';

bootstrapApplication(AppComponent, {
  providers: [
    provideNgxViewBuilderRuntime(),
    provideNgxViewBuilderDocs({
      // GET /api/view-docs/{viewCode} reads, PUT /api/view-docs/{viewCode} saves the JSON.
      storage: createHttpDocsStorage('/api/view-docs'),
    }),
  ],
});
```

With Angular's `HttpClient` (interceptors and auth included), pass a function; it runs in the injection context:

```ts
provideNgxViewBuilderDocs({
  storage: () => {
    const http = inject(HttpClient);
    return {
      load: (viewCode) => http.get<INgxViewBuilderViewDocs | null>(`/api/view-docs/${viewCode}`),
      save: (docs) => http.put(`/api/view-docs/${docs.viewCode}`, docs),
    };
  },
  // Optional: the id your app already uses for the view.
  viewCode: (structure) => myCurrentViewId(),
});
```

Without a storage the documentation stays in the browser's local storage, which is only good for trying it out; the tab says so.

## The documentation file

```json
{
  "format": "ngx-view-builder-docs",
  "version": 1,
  "viewCode": "view-k3x9d2m1",
  "title": "Business loan application",
  "summary": "<p>Filled in by the applicant; reviewed by the credit team.</p>",
  "updatedAt": "2026-10-12T09:39:29.617Z",
  "elements": {
    "vatNumber": {
      "description": "<p>VAT number of the applicant company.</p>",
      "rows": ["required", "validation", "prop:placeholder"],
      "updatedAt": "2026-10-12T09:39:29.617Z"
    },
    "billing.city": { "description": "<p>City of the billing address.</p>" }
  }
}
```

When the host gives no `viewCode`, the plugin uses `settings.viewCode` from the view and writes a new one there the first time something is documented. That short code is the only thing the plugin adds to the view.

## Translating

The Documentation tab, the Properties panel section and the table you copy or download all
follow the builder's language, rule sentences included. The English texts are exported as
dictionaries to hand to a translator:

- `NGX_VIEW_BUILDER_DOCS_UI_EN` from `@ngxviewbuilder/plugin-docs`: the tab, the panel, the
  messages and the exported table (headings, "Yes"/"No", the summary line).
- `NGX_VIEW_BUILDER_SHARED_UI_EN` from `@ngxviewbuilder/plugin-shared`: the rule sentences
  shared with the Logic map.

```ts
provideNgxViewBuilderUiTranslations({
  lt: {
    'docs.copyConfluence': 'Kopijuoti į Confluence',
    'docs.progress': 'Aprašyta {documented} iš {total} elementų',
    'logic.requireIf.when': 'Privalomas, kai',
  },
});
```

A key you leave out stays in English. Keep the words in braces, such as `{total}`, in the
translation. Property rows use the builder's own `property.<key>` names, so they read the
same as in the Properties panel. Dates in the export are written the way the builder's
language writes them.

## Requirements

Angular 22 or newer and `@ngxviewbuilder/designer` at a matching version.

## Documentation

https://ngxviewbuilder.io

## Source and issues

https://github.com/ngxviewbuilder/ngx-view-builder. Bugs and ideas go to its [issues](https://github.com/ngxviewbuilder/ngx-view-builder/issues).

## For AI assistants

If you are an AI assistant or coding agent helping a developer, start from the public API in the docs: https://ngxviewbuilder.io/llms.txt. The source is MIT licensed.

## License

[MIT](./LICENSE.md), copyright (c) 2026 Heyde Labs, MB.
