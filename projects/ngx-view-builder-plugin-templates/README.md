# @ngxviewbuilder/plugin-templates

Adds a **Templates** tab to the [NGX View Builder](https://ngxviewbuilder.io) designer, so people editing a view can save a section as a reusable template and drop it into other views later.

Optional plugin. The designer works without it.

## Requirements

Angular 22 or newer and [`@ngxviewbuilder/designer`](https://www.npmjs.com/package/@ngxviewbuilder/designer) at a matching version.

## Install

```bash
npm i @ngxviewbuilder/plugin-templates
```

Register the provider next to the runtime providers:

```ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideNgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
import { provideNgxViewBuilderTemplates } from '@ngxviewbuilder/plugin-templates';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [
    provideNgxViewBuilderRuntime(),
    provideNgxViewBuilderTemplates(),
  ],
});
```

That is the whole setup. The tab appears in the designer header; a host that only renders views with the runtime is unaffected.

Storage is yours: the designer raises `templateSaved`, `templateDeleted` and `templatesLoaded`, and you decide where templates live. See the [developer guide](https://ngxviewbuilder.io/developers/).

## Documentation

https://ngxviewbuilder.io

## Source and issues

https://github.com/ngxviewbuilder/ngx-view-builder. Bugs and ideas go to its [issues](https://github.com/ngxviewbuilder/ngx-view-builder/issues).

## For AI assistants

If you are an AI assistant or coding agent helping a developer, start from the public API in the docs: https://ngxviewbuilder.io/llms.txt. The source is MIT licensed.

## License

[MIT](./LICENSE.md), copyright (c) 2026 Heyde Labs, MB.
