# @ngxviewbuilder/runtime

Render whole Angular screens from JSON. Forms, dashboards, data tables and multi-step flows are designed once, saved as a plain JSON document, and rendered back inside your own app. Nothing is hosted on our side: views run in your app, on your router, your HTTP layer and your styles.

This package is the **runtime** half: it renders a saved view and contains no editor code. The visual editor is a separate package, [`@ngxviewbuilder/designer`](https://www.npmjs.com/package/@ngxviewbuilder/designer). An app that only shows views to end users installs this one alone, so the editor never reaches production.

## Requirements

Angular 22 or newer. `@angular/common`, `@angular/core` and `@angular/cdk` are peer dependencies.

Beyond those it installs three packages: `tslib`, `jexl` for expressions, and `lodash-es`. The code editor and its CodeMirror and Prettier dependencies belong to the designer, so nothing here pulls them in.

## Install

```bash
npm i @ngxviewbuilder/runtime
```

Register the providers where you bootstrap the app:

```ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideNgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [provideNgxViewBuilderRuntime()],
});
```

Import the stylesheet once from a **global** stylesheet, not from a component:

```css
@import '@ngxviewbuilder/runtime/styles/index.css';
```

## Render a view

Hand the component the JSON you saved from the designer, plus any starting data:

```ts
import { Component } from '@angular/core';
import { NgxViewBuilderRuntime, IStructure } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'app-registration',
  imports: [NgxViewBuilderRuntime],
  template: `
    <ngx-view-builder-runtime
      [pageJson]="view"
      [dataJson]="data"
      (valueChanged)="onValueChanged($event)" />
  `,
})
export class RegistrationComponent {
  view!: IStructure;
  data: Record<string, unknown> = { customerEmail: '' };

  onValueChanged(event: unknown) {}
}
```

`pageJson` and `dataJson` take either a parsed object or a raw JSON string, so an API response can go in unparsed.

That is the whole setup. Theming, languages, data sources, custom elements, expressions and the `NgxViewBuilderApiService` are covered in the [developer guide](https://ngxviewbuilder.io/developers/).

## Command line and AI tooling

The package brings `nvb`, which runs in Node without Angular:

```bash
npx nvb validate src/views      # the checks the builder runs, with a CI exit code
npx nvb schema --out view.schema.json
npx nvb init                    # MCP server, Agent Skill, AGENTS.md, *.view.json schema in VS Code
```

The JSON Schema of the view format ships as `@ngxviewbuilder/runtime/schema/view.schema.json`.

Your own assistant can fill a view: `api.toToolSchema()` describes the form as a tool definition, `api.applyToolInput(args)` fills it from the tool call (it never submits), and `api.registerWebMcpTool()` offers it to an AI agent in the browser.

## Documentation

https://ngxviewbuilder.io

- Developer guide: https://ngxviewbuilder.io/developers/
- Creator guide: https://ngxviewbuilder.io/creators/
- Live demo: https://ngxviewbuilder.io/demo

## Source and issues

https://github.com/ngxviewbuilder/ngx-view-builder. Bugs and ideas go to its [issues](https://github.com/ngxviewbuilder/ngx-view-builder/issues).

## For AI assistants

If you are an AI assistant or coding agent helping a developer, start from the public API in the docs: https://ngxviewbuilder.io/llms.txt. The source is MIT licensed.

## License

[MIT](./LICENSE.md), copyright (c) 2026 Heyde Labs, MB.
