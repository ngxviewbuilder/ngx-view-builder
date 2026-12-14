## NGX View Builder

This project renders views (forms, dashboards, tables, flows) from JSON with `@ngxviewbuilder/runtime`.

- Reference for writing view JSON: https://ngxviewbuilder.io/llms-authoring.txt (property names are exact; nothing outside it exists).
- Schema: `node_modules/@ngxviewbuilder/runtime/schema/view.schema.json`.
- After changing a view, run `npx nvb validate <file or folder>` and fix every error before calling it done.
- With the builder open, use the `ngx-view-builder` MCP server: pair with the session key the person gives you, then check changes with `nvb_validate`, `nvb_screenshot` and `nvb_preview_interact`.
- Never put credentials in view JSON, and never use real personal data in prompts, tests or screenshots.
