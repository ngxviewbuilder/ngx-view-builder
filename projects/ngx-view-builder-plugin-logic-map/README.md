# @ngxviewbuilder/plugin-logic-map

Adds a **Logic map** tab to the [NGX View Builder](https://ngxviewbuilder.io) designer. Every condition, calculated value, validator, event action, data source and variable of the open view sits on one canvas, so an analyst can see how a large form works without opening field after field.

- Fields, data sources, variables and view rules are cards; links between them show what drives what, left to right.
- Each link type has its own colour and line style: shows or hides, makes required, disables or locks, calculates or sets a value, clears a value, validates, loads data, runs an action. The legend doubles as a filter.
- Click a field to trace it: everything it depends on and everything it changes stays highlighted, the rest steps back. The side panel reads every rule back in plain words ("Calculated as 4.5 when Annual revenue > 1000000, otherwise 6.9"), with the expression underneath.
- References to names that are not in the view, data sources that do not exist and calculations that feed each other in a loop are listed under **Needs attention**.
- Search, a page filter, a minimap, keyboard zoom (`+`, `-`, `0`, `F`) and an SVG download for wiki pages.
- AI clients connected over MCP read the same map (`nvb_read_plugin` with `logicMap`) and can open it on a field for the person (`show`).

## Install

```bash
npm i @ngxviewbuilder/plugin-logic-map
```

```ts
import { provideNgxViewBuilderLogicMap } from '@ngxviewbuilder/plugin-logic-map';

bootstrapApplication(AppComponent, {
  providers: [
    provideNgxViewBuilderRuntime(),
    provideNgxViewBuilderLogicMap(),
  ],
});
```

The analysis behind the map is also exported from `@ngxviewbuilder/designer` as `analyzeViewLogic(structure)` and `traceViewLogic(graph, nodeId)`, for hosts that want the same picture in their own tooling.

## Translating

Every word the Logic map shows goes through the builder's UI dictionaries, so it follows the
language the builder is in. That includes the sentences written about each rule ("Visible
when Country is not US"), the issue messages and the exported SVG legend.

The English texts are exported as two dictionaries you can hand to a translator:

- `NGX_VIEW_BUILDER_LOGIC_MAP_UI_EN` from `@ngxviewbuilder/plugin-logic-map`: the tab itself.
- `NGX_VIEW_BUILDER_SHARED_UI_EN` from `@ngxviewbuilder/plugin-shared`: the rule sentences
  shared with the Documentation plugin.

Give the same keys in your language next to the builder's own translations:

```ts
provideNgxViewBuilderUiTranslations({
  lt: {
    'logicMap.title': 'Logikos žemėlapis',
    'logic.visibleIf.when': 'Matomas, kai',
    'logic.op.isNot': 'nėra',
  },
});
```

A key you leave out stays in English. Words in braces, such as `{count}`, are filled in by
the plugin; keep them in the translation, in whatever place your language needs them.
Element type names ("Number input") come from the builder's own `element.<type>` keys.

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
