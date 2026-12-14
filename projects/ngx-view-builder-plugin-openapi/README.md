# @ngxviewbuilder/plugin-openapi

Puts your REST API's OpenAPI description inside the [NGX View Builder](https://ngxviewbuilder.io) designer, so creators connect a form to an endpoint by picking it instead of asking for a URL.

- An **API** tab lists every endpoint, grouped by tag, with search and a method filter. Each one shows its parameters, request body and response as a field tree, an example answer, and a **Try it** button for `GET` requests. Other methods are described, never sent.
- **Use as data source** adds a REST data source for the endpoint to the open view.
- In the data source editor, an **API** row searches the endpoints by path, name or tag. Picking one fills in the URL (path parameters stay as `{placeholders}`), the method and, for `POST`, `PUT` and `PATCH`, a request body with every field the API accepts. Fields named like a field of the view are bound to it as `{name}`; the rest are trimmed in the visual body builder.
- The row also says where the rows are in a wrapped list (`items`) and which fields suit an option's value and label, and warns when the API no longer has the endpoint a source was made from.
- Live endpoints: `text/event-stream` responses (OpenAPI 3.2 `itemSchema`) become event stream sources, and an AsyncAPI 3 document in `specs` adds its WebSocket channels. They show only where the builder enables those source types.
- AI clients connected over MCP read the endpoints too (`nvb_read_plugin` with `openApi`) and get a ready data source to add through `execute()`.

The data sources it makes are plain REST sources: views keep working at runtime without the plugin.

## Install

```bash
npm i @ngxviewbuilder/plugin-openapi
```

```ts
import { provideNgxViewBuilderOpenApi } from '@ngxviewbuilder/plugin-openapi';

bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(),
    provideNgxViewBuilderRuntime(),
    provideNgxViewBuilderOpenApi({
      specs: [{ id: 'crm', url: '/api/openapi.json' }],
    }),
  ],
});
```

| Spec option | What it does |
| --- | --- |
| `id` | Stable id, stored in the data sources made from this description. |
| `url` / `document` | Where to load the OpenAPI document from, or the document itself. |
| `title` | Shown in the API tab; defaults to `info.title`. |
| `baseUrl` | Prefix of the data source URLs, e.g. `/api`; defaults to the first `servers` entry. |

The document is loaded through your `HttpClient`, so your interceptors add any authentication it needs. OpenAPI 3.0, 3.1 and 3.2 and AsyncAPI 3 in JSON are supported; YAML, Swagger 2.0 and `$ref` to other files are not yet.

## Translating

Every text goes through the builder's UI dictionaries. The English texts are exported as `NGX_VIEW_BUILDER_OPENAPI_UI_EN`; give the same keys in your language:

```ts
provideNgxViewBuilderUiTranslations({
  lt: { 'openApi.use': 'Naudoti kaip duomenų šaltinį' },
});
```

## Requirements

Angular 22 or newer and `@ngxviewbuilder/designer` at a matching version.

## Documentation

https://ngxviewbuilder.io/developers/plugin-openapi

## Source and issues

https://github.com/ngxviewbuilder/ngx-view-builder. Bugs and ideas go to its [issues](https://github.com/ngxviewbuilder/ngx-view-builder/issues).

## For AI assistants

If you are an AI assistant or coding agent helping a developer, start from the public API in the docs: https://ngxviewbuilder.io/llms.txt. The source is MIT licensed.

## License

[MIT](./LICENSE.md), copyright (c) 2026 Heyde Labs, MB.
