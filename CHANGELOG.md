# Changelog

## Unreleased

### Fixed
- The view check (`nvb validate`, the AI API `validate()` and `nvb_validate` over MCP) no longer warns that a button has no name when its caption is in `text`. It still warns about a button with no text, label or `ariaLabel`.

## 2.0.0

### Added
- **`runtimeSettings.dataSources.allowedOrigins`.** A list of origins a view's REST, WebSocket and event stream sources may reach, e.g. `['self', 'https://api.example.com']`; `'self'` is the page's own origin and relative URLs always count as it. Left out, any URL is allowed as before. Set it when view definitions come from people you trust less than the host app, so an interceptor that adds a bearer token to every request cannot be pointed at another host.

### Changed
- **NGX View Builder is open source.** The runtime, the builder, every plugin and the MCP server are MIT licensed. The builder no longer asks for a license key: there is no watermark, no license banner or dialog, and the Logic map, Documentation and API tabs work for everyone. AI access over MCP is free as well, on the hosted server or on your own.
- **`licenseKey` is gone** from `provideNgxViewBuilderDesigner()` and from `runtimeSettings`, and `LicenseService` and `NvbProFeatureGate` are no longer exported. Remove the key from your settings; nothing replaces it. On the MCP bridge, `licenseProblem` is now `accessProblem` and `connectFromSettings()` takes only the client labels.
- The builder no longer calls home. It used to send the license key and the page's host name to the license server; now it only reaches the addresses the host configures, and the MCP server when someone presses Connect.
- The published packages and the `nvb` command line are no longer minified, and the packages ship their source maps, so stack traces and the debugger show readable code.
- The hosted MCP server (0.9.0) pairs every builder without asking about a license. A public demo origin keeps its smaller shared pool, now set with `NVB_MCP_DEMO_ORIGINS`.
- The source is on GitHub at [ngxviewbuilder/ngx-view-builder](https://github.com/ngxviewbuilder/ngx-view-builder), and bugs and ideas go to its issues. The npm package pages link there.
- CSS variables from a view definition or the host are checked before they are written: a name must look like `--name`, and a value cannot hold `;`, `{`, `}`, a comment or a newline. Anything else is skipped.
- The AI API refuses method names that are not its own (`constructor`, `toString` and the like).
- MCP server: a key in the `x-nvb-session-key` header pre-pairs the connection only when a builder tab holds that key; otherwise the session starts unpaired and the header counts as one wrong key. Sessions whose keys have no live tab are closed and evicted like unpaired ones. Hello frames are limited per address (`NVB_MCP_HELLOS_PER_IP_PER_MINUTE`, 120), and the server warns at start when `NVB_MCP_ALLOWED_ORIGINS` or `NVB_MCP_ALLOWED_HOSTS` is empty. Dependencies updated (ws 8.23, body-parser 2.4, Express 5.3, MCP SDK 1.32.2, zod 4).
- Workspace on Angular 22.3; the publish workflow runs with read-only permissions and pinned actions, and publishes through npm trusted publishing with provenance, so no npm token is stored anywhere; a new security-scan workflow fails on known or malicious dependencies; the MCP server Dockerfile is pinned by digest and has a health check.

## 1.2.0

### Added
- **The builder works on phones and upright tablets.** Below 900 px wide the canvas fills the screen and a bar at the bottom opens Add, Layers, Properties and Pages as sheets, one at a time. A sheet closes with its close button, a swipe down, a tap beside it or Escape. Tapping a tile adds the element after the selected one; dragging a tile closes the sheet so you can see where it lands. A selected element gets a bar with its name, Move up, Move down and Edit, so a layout can be rearranged without dragging. The header keeps Builder, Preview, Undo, Redo and Save; the other tabs move into the tab menu and Form settings, Translations and secondary host actions into a menu behind the three dots. Preview opens on the phone or tablet frame of the screen it is shown on.

### Changed
- On touch screens the builder's own text fields use 16 px text, so iOS no longer zooms the page when one gets focus. The canvas and the Preview keep the view's sizes.
- Dialogs stay plain centred modals on phones: they cannot be dragged or resized there, and a position saved on a wide screen is not applied.

### Fixed
- **Redo works in views with show/hide rules.** In a view where an element has `visibleIf`, undoing a change in the builder greyed out Redo straight away, so the undone step was lost. Evaluating the view's rules no longer counts as an edit. Undo also stopped writing the fields' default values into the view as `value`, which could end up in the saved JSON.
- **A required field in a hidden panel or page no longer blocks the form.** Fields inside a container hidden by *Visible if* were still checked, so Validate and Submit failed on a field nobody could see. Anything hidden, on its own or through its panel, page or repeater, is skipped now, like a hidden field always was. `validateData({ includeHidden: true })` still checks them.
- **A field that comes back into view after a check no longer shows up in red.** Once the form had been validated, a hidden field that appeared because of an answer elsewhere showed its error straight away, before the person could fill it in. An empty field that comes into view now stays neutral until the person types in it or leaves it, or the form is checked again. The error list and its count leave it out until then; the validation event still reports it.
- **Custom validator conditions are described the right way round.** The view JSON Schema said a custom validator's `condition` means the value is valid while it is true, and the Logic map and Documentation tabs read it back as "Valid when". The condition describes the error: the message shows while it is true. The schema and both tabs say so now. How validators run has not changed.

## 1.1.2

### Changed
- **`runtimeSettings.licenseKey` and `runtimeSettings.mcp` are not deprecated after all.** 1.1.1 marked them so, but a key your backend sends after start can only go there; `provideNgxViewBuilderDesigner()` takes a value known at startup. Use the provider for one fixed key, `runtimeSettings` for a key that arrives later or differs per builder.

### Fixed
- **Empty filters no longer block a request.** A `{placeholder}` in the query string of a data source URL (`/customers?q={search}&status={status}`) is an optional filter now: when its value is empty the whole `name=value` pair is left out, so a list with nothing picked loads everything (`/customers`) instead of being skipped. A placeholder in the path (`/cities/{countryId}`) still has to have a value before the request goes out, which is what a dependent list wants.
- **A width set on a field in a shared row survives later drops.** Giving one field 38% next to a field without a width, then dropping another field into the same panel or page, cleared that width (and it vanished from the JSON). Only rows the builder itself once shared out (equal percentages that add up to 100%) go back to automatic widths now; a width a person chose stays.
- **A table sends each request once.** A table with a REST source fetched every load twice: its own request with the paging and filters, and a second one from the generic data source loader whose answer the table never used. The second request is gone, on first load and on every filter change.
- **Dynamic table scrolls sideways on narrow screens.** With more columns than fit a phone, the last columns were cut off; the grid now scrolls horizontally inside its frame.

## 1.1.1

### Added
- **`provideNgxViewBuilderDesigner({ licenseKey })`.** Set the license key once for the whole app instead of passing it to every builder. Passing it in `[runtimeSettings]` still works.

### Changed
- `runtimeSettings.licenseKey`, `runtimeSettings.mcp` and `setAiAssistantConfig()` are deprecated. They keep working in 1.x.
- Removed about 1,000 lines of unused runtime code. Nothing you import changes.

## 1.1.0

The runtime now holds only what rendering needs: the AI and MCP engine moved to the designer. One import change for hosts that took those services from the runtime, see below. MCP server unchanged (0.8.1).

### Changed
- **The AI and MCP engine moved from the runtime to the designer.** The command API an AI client drives the builder with, the MCP bridge, Ask AI and the AI plugin registry are builder features, so they now ship in `@ngxviewbuilder/designer` and the runtime package no longer carries them. The runtime package is about 7,000 lines smaller and holds only what rendering needs. View checks (`lintViewStructure`, `npx nvb validate`), the JSON Schema and views as AI tools (`toToolSchema()`, `applyToolInput()`, WebMCP) stay in the runtime.
- **Import change.** `NgxViewBuilderAiApiService`, `NgxViewBuilderMcpBridgeService`, `NgxViewBuilderAiAssistService`, `NgxViewBuilderAiPluginRegistryService` and their `INgxViewBuilderAi*` types now come from `@ngxviewbuilder/designer`. Code that already imported them from the designer, as the plugin guide shows, keeps working. Code that imported them from `@ngxviewbuilder/runtime` changes the package name in the import, nothing else.
- **Builder adapter.** `capturePreview()` and `runPreview()` left the runtime's `INgxViewBuilderBuilderAdapter` and are now `INgxViewBuilderAiPreviewAdapter` in the designer. Only a custom builder adapter that implemented them is affected.

## 1.0.1

### Fixed
- **The license dialog without a key.** A builder with no `licenseKey` at all showed the watermark and the banner but never the "No Valid License Key" dialog, which only an invalid key opened. It now opens for a missing key too, at most once a day, as rc.0 described.

## 1.0.0

The first stable release: the code of 1.0.0-rc.3 with the version changed. It goes out under the `latest` tag, so a plain `npm install @ngxviewbuilder/designer @ngxviewbuilder/runtime` gives you 1.0.0. MCP server unchanged (0.8.1).

Everything that came in the release candidates is part of it; see 1.0.0-rc.0 to 1.0.0-rc.3 below. In short:
- **The builder needs a license from 1.0.0.** Without a valid key it shows the "NO LICENSE" watermark, a banner and, at most once a day, the license dialog. Every builder version released before 1.0.0 stays free. The runtime and the Templates plugin need no key.
- **AI in the builder.** Ask AI by every expression, MCP tools that let an AI check its own work (`nvb_validate`, `nvb_screenshot`, `nvb_preview_interact`), views as AI tools in your app (`runtime.api.toToolSchema()`, `applyToolInput()`, WebMCP) and the `nvb` command line.
- **Licensor.** Every package's `LICENSE.md` names Heyde Labs, MB.

## 1.0.0-rc.3

One fix found on the live demo after rc.2. Under the `next` tag like the earlier candidates. MCP server unchanged (0.8.1).

### Fixed
- **Ask AI on a table column.** The builder checks every answer before you see it, and that check read the whole view as JSON. Table columns point back to their table, so the check threw "Converting circular structure to JSON" and every answer for a column property (a column's Visible if, for example) was turned back with that error. The request then waited until it timed out. Fields outside tables were not affected.

## 1.0.0-rc.2

Fixes found on the live demo after rc.1, Ask AI that works with every AI client, and a field picker for it. Under the `next` tag like the earlier candidates. MCP server 0.8.1.

### Added
- **@ to pick a field in Ask AI.** Typing `@` in the Ask AI box lists the view's fields (label, `@name`, type), filtered as you type, with the arrow keys, Enter or Tab to pick and Esc to close. The AI receives a picked field as `{name}`, so it knows exactly which one you meant; an `@` that names no field stays as written.

### Fixed
- **`nvb_screenshot` shows the whole view.** The Preview's form body scrolls inside a frame as tall as the screen, so a long view came back cut off at that height (found on the live demo: 165 px of a whole ledger). The picture now opens every scrolling box and the boxes around it, and shows the view top to bottom.
- **`nvb_validate` and `nvb validate` know the fields a view writes itself.** A navigation menu's `selectionPath` and a setValue action's `setValueTargetPath` create fields without an element, and expressions that read them (`{screen} == 'invoices'`) were reported as unknown references.
- **Dynamic table column conditions show on screen.** A column's `visibleIf`, `requireIf` and `disableIf` were worked out on every row's cells, but the table drew its columns and header marks from the column itself, which was judged once at load. A column hidden at load never appeared, and a column that became required got no `*`. The table now shows a column while at least one row shows its cell, marks it required while a shown row requires it, and redraws when a condition changes. An empty table judges the column's own condition against the form. `disableIf` and validation already worked per cell.
- **Ask AI with clients that cannot be woken (Codex, ChatGPT, Cursor).** Only Claude Code with channels hears a request the moment it is sent; every other client sees it only while it listens. The Ask AI box now says so plainly and shows the sentence to paste into the chat once, with a Copy button. The MCP server also adds a line to any other tool answer while a request waits, so an AI busy in the builder picks it up without being told.
- **A sentence in the expression field is one click from an expression.** Words written where the expression goes only showed a syntax error. With an AI connected, the error now offers "Turn it into an expression with AI", which sends those words.

## 1.0.0-rc.1

The second release candidate, under the `next` tag like rc.0: `npm i @ngxviewbuilder/designer@next @ngxviewbuilder/runtime@next`. It brings the AI work below; the license behaviour of rc.0 is unchanged.

### Added
- **Ask AI by every expression.** In the expression editor and the Logic dialog, Ask AI opens a box: write what the rule should do in your own words ("show when the total is over 1000 and the customer is not VIP"), press Write expression, and your connected AI client writes it. Words typed straight into the expression field are sent when you press Ask AI. The builder checks every answer before you see it: an expression that does not compile or reads a field the view does not have goes back to the AI with the reason, and it corrects itself. You choose Use this, Try again or Discard; Use this is one undo step like any edit. Explain current asks for the expression in plain words. The button shows only while an AI client is paired, and the box says when it is not listening yet.
- **The AI checks its own work over MCP.** `nvb_validate` lists what loads but is wrong (missing or unplaced elements, expressions that do not compile or read unknown fields with a "did you mean", unlabelled inputs and nameless buttons, unknown validators, broken data source links, credentials in data source URLs). `nvb_screenshot` returns a PNG of the Preview at desktop, tablet or mobile width. `nvb_preview_interact` fills in fields, presses buttons, changes pages and validates in the Preview, then reports each field's state. `nvb_get_json_schema` and `nvb_get_tool_schema` return the view schema and the view as an AI tool.
- **Requests from the builder reach the AI.** `nvb_wait_for_request`, `nvb_reply` and `nvb_get_requests` carry the Ask AI requests; the prompt `nvb-listen` starts listening. Claude Code with channels enabled is also woken by a channel message. MCP prompts `nvb-check`, `nvb-build`, `nvb-translate` and `nvb-a11y` show up as slash commands. MCP server 0.8.0; `server.json` for the official MCP registry.
- **Views as AI tools in your app.** `runtime.api.toToolSchema()` describes a view as a tool or function definition: one argument per field a person fills in, with types, options and limits (computed, read only, file and signature fields are left out). `runtime.api.applyToolInput(args)` fills the form from a model's tool call, refuses values that do not fit and returns what it applied, what it left out and what still blocks a submit, without any form values. `runtime.api.registerWebMcpTool()` offers the form to a browser AI agent through WebMCP (`navigator.modelContext`); off until the host calls it. Nothing is ever submitted for the person.
- **`nvb`, a command line in the runtime package.** `npx nvb validate <files or folders>` runs the same checks as `nvb_validate` in Node or CI (exit code 1 on errors, `--json`, `--fail-on warning`). `npx nvb schema` writes the JSON Schema of the view format, which also ships as `@ngxviewbuilder/runtime/schema/view.schema.json`. `npx nvb init` sets a project up for AI coding assistants: the MCP server in `.mcp.json`, an Agent Skill, an AGENTS.md section and the schema for `*.view.json` in VS Code; it never overwrites.
- `NgxViewBuilderAiAssistService.useHandler()` lets a host answer Ask AI requests with its own model endpoint instead of an MCP client.
- Built-in icon `wand_stars`.

### Privacy
- Ask AI requests carry the person's words and the names, types, labels and option values of the view's fields, never form data. The MCP server keeps them in memory for at most five minutes and logs neither requests nor answers. Preview runs report values only for fields the AI itself wrote and calculated fields; screenshots never show a password.

## 1.0.0-rc.0

The release candidate for 1.0.0. It is published under the `next` tag, so `npm install` keeps giving you 0.16.3 until you ask for it: `npm i @ngxviewbuilder/designer@next @ngxviewbuilder/runtime@next`.

### Changed
- **The builder checks the license.** Without a key, or with one that is invalid or does not cover this version, the builder shows the "NO LICENSE" watermark, a banner and, at most once a day, the license dialog. Every version before 1.0.0 stays free and never shows them. The runtime needs no key, as before. The public demo keeps working without one.
- **Licensor.** Every package's `LICENSE.md` names Heyde Labs, MB (company code 308168362, Kaunas, Lithuania) as the licensor. Before, it named the product itself. The terms did not change.

### Fixed
- **Release date in published builds.** The npm workflow did not write the release date into the designer, so every version published from it carried 30 September 2026. A key covers the versions released before it expires, and with the old date a later version counted as covered by any key. The workflow now stamps the date before it builds.

## 0.16.3

### Changed
- **Licenses.** `@ngxviewbuilder/plugin-templates` is free to use, like the runtime: its own `LICENSE.md`, no key, not open source. The designer agreement now covers the designer and the commercial plugins (`plugin-logic-map`, `plugin-docs`, `plugin-openapi`, `plugin-shared`) and leaves the Templates plugin out. No package is open source.

### Fixed
- **Accessibility.** The builder and the runtime pass axe-core's WCAG 2.2 A and AA checks in the light and the dark theme, on every builder tab and on 26 runtime screens.
  - Select, date and date range buttons are named by their label and the value they show; a phone field's country select is called "Country code".
  - Controls in table cells, where no label is drawn, name themselves instead of pointing at a missing label.
  - `aria-readonly` and `aria-required` appear only where the role allows them.
  - Badge, table status and stats card texts use theme tokens and reach 4.5:1, also on dark cards. Selection tags, page cards, layer names and code editor colours are darker.
  - Small icon buttons (clear a select, element and page actions, layer toggles, property hints) are 24px targets.
  - The header tabs and the pages strip are valid lists, and a page opens from a real button.
  - The code editor has an accessible name. The runtime root no longer announces itself as "Form runtime".
- **Translations.** Every interface text is in `EN_UI_DICTIONARY` now: 355 texts that templates only carried as an inline fallback, plus screen reader texts, license banners and dialogs, settings placeholders and aria labels that were not translatable at all. A translation that starts from the English dictionary covers the whole builder and runtime.
- Two unused internal components were removed, one with hardcoded Lithuanian text.

## 0.16.2

### Fixed
- **A view's theme stays on the view in the builder.** A view's `customTheme` and `theme` coloured the whole builder: load a dark view and the tabs, sidebars and Save button went dark too. They now apply to the canvas and the Preview only, the two places the view is drawn, and the builder keeps the host's theme. A view in the other mode than the builder gets that mode's palette there. The host's own `customTheme`, `theme` and `cssVariables` still win, as they do when the view runs.
- **Custom HTML styles stay in their element.** The CSS in a custom HTML element's `<style>` was also applied under the class every custom HTML element shares, so one element's `.route` styled another element's `.route`. It is scoped to its own element only now.

### Added
- `.nvb-theme-scope` re-declares the palette-derived tokens (buttons, navigation menu and the rest) on an element that carries its own palette, as `.nvb-section-theme-dark` does for a dark section.

## 0.16.1

### Added
- **A navigation menu that switches screens.** `selectionPath` on a `navMenu` names a field: a click writes the item's route (or its id when it has none) there instead of navigating, and the item whose key matches the field is shown active. Screens set `visibleIf: "{screen} == 'invoices'"` on a box each, so a whole app with a sidebar fits in one view.
- **79 built-in icons for business apps**: finance (`receipt_long`, `payments`, `account_balance`, `request_quote`, `savings`), travel (`flight_takeoff`, `hotel`, `luggage`, `beach_access`, `map`), sales (`handshake`, `contacts`, `leaderboard`), health (`stethoscope`, `vaccines`, `monitor_heart`, `medication`), logistics (`local_shipping`, `inventory_2`, `route`, `warehouse`), people (`badge`, `groups`, `celebration`, `school`) and more.
- `resolveThemeVariables('light' | 'dark')` is exported: the built-in theme as CSS variables, to build a custom theme on, or to keep a view dark in a host that runs the light theme.

### Fixed
- **A view loaded into the builder brings its own look.** The builder applied a view's `customCss`, `customTheme`, `customCssUrls` and `theme` only to the view it started with. A view opened later, from the JSON Editor or by a host swapping the model, showed its elements and data in the builder's default style. It now gets them on every load, and a look the previous view set but the new one leaves out is cleared. Settings the host passes still win.
- **A button in a dynamic panel or dynamic table row knows its row.** Its actions got `row: null`, so `{row.id}` and `{panel.id}` came out empty and a card's "Book" button could not say which card it was on. It now has the same row scope as custom HTML: `row`, `item`, `panel`, `index` and the sibling field names.
- **Select buttons fit a narrow column.** The buttons and segmented variants never wrap, so on a phone the last options spilled past the column; they now scroll sideways inside the group.

## 0.16.0

### Added
- **Navigation menu** (`navMenu`). A sidebar or top bar of app routes: links with icons and badges such as `{openTasks}` (hidden when empty or 0), headings and dividers, a `visibleIf` per item, the current route marked active, and app routes opened through the host router. A link can hold sub-links without icons that open as a group, by themselves in a sidebar when one of them is the current page, as a dropdown in a top bar. Items can also come from a data source, after or before the typed ones, so the server can send the menu for the signed-in role; server items may use `title`/`name` and `url`/`path`/`href`. Styled through `--nvb-nav-menu-*` tokens.
- **Filtering in a dynamic panel.** `itemsFilter` shows only the entries a condition is true for (`row.stage == 'Won'`, with the rest of the view in scope), and `showQuickSearch` adds a compact search box to the right of the panel's title that matches any text in an entry, ignoring case and accents. Hidden entries keep their data and index. Both are off unless set, and together they make read-only lists such as pipeline columns and task lists.
- **A view hands out its own API.** `<ngx-view-builder-runtime>`, `<ngx-view-builder-renderer>` and `<nvb-scope>` expose their API instance as `api`, with the export names `nvbRuntime`, `nvbRenderer` and `nvbScope` (`<ngx-view-builder>` passes its renderer's through as `nvbView`). With several views on one page, `viewChild.required('client', { read: NgxViewBuilderRuntime })().api.getData()` or `#client="nvbRuntime"` reaches exactly that view, where the root service sends calls to the view created last.
- **Goal bar on a stats card.** `progressValue`, `progressMax` and `progressText` draw a bar towards a target in the card's variant colour.

### Fixed
- A chart kept drawing its old points when the host set a new view and Angular reused the chart for it; it now follows the new model's data source.

## 0.15.0

### Added
- **Event stream (server-sent events) data sources.** A new source type, `sse`, keeps a text/event-stream response open and updates the view with every event: replace the value (a status, a progress) or append to a list (a live log in a table), pick the event types and the path inside each message, and read `{__socket.<source>.connected}` and `reconnects` like a WebSocket source. The stream is read with `fetch`, so the host can put a token in a header with `setEventStreamAuthorizer()` or a project layer's `authorizeEventStream`; it reconnects on its own with `Last-Event-ID` and the server's `retry`. Turn it on in the builder with `setDataSourceTypeSettings({ enableEventStream: true })`.
- **Live endpoints in the OpenAPI plugin.** `text/event-stream` responses (OpenAPI 3.2 `itemSchema`) show as SSE endpoints, and an AsyncAPI 3 document in `specs` adds its WebSocket channels as WS endpoints, with the message schema and the connect message. Picking one makes the source an event stream or a WebSocket source; they are offered only where the builder enables that type.
- `context.apply({ type })` in data source editor extensions switches the source's type.
- Demo API: `/orders/events`, `/orders/{id}/events`, `/ws/orders` and `/asyncapi.json`, and a `/live-test` page in the test app that shows all three on elements.

### Changed
- A WebSocket source with a relative url (`/api/ws/orders`) connects to `ws(s)://` on the page's host: wss on https pages, and in browsers before 2024 too.

### Security
- Event streams accept a server `retry` only between 1 and 60 seconds and drop events or lines over 1 MB.

## 0.14.1

### Fixed
- **Tablet and mobile widths survive changes to a row.** Dropping a third field into a row, moving a field into it or leaving a field alone in its row cleared `tabletWidth` and `mobileWidth` when they were 100%, so fields meant to stack on a phone went back side by side. Only the desktop width is shared out by the row now; tablet and mobile widths stay as set. Rich text also gets the Tablet width property.
- **The Preview of a large view shows that it is loading.** From 400 elements the builder shows a spinner with the element count while it builds the Preview, instead of looking frozen for several seconds.

## 0.14.0

### Added
- **OpenAPI plugin** (`@ngxviewbuilder/plugin-openapi`, licensed). Register your API's OpenAPI description with `provideNgxViewBuilderOpenApi({ specs: [{ id, url }] })` and the builder gets an **API** tab that lists every endpoint like Swagger UI (parameters, request and response schemas, an example answer, Try it for `GET`, **Use as data source**) and an **API** row in the data source editor. Picking an endpoint there fills in the URL with `{placeholders}`, the method and, for `POST`, `PUT` and `PATCH`, a request body with every field the API accepts; fields named like a field of the view are bound to it, the rest are trimmed in the body builder. AI clients read the endpoints as the `openApi` plugin. The sources it makes are plain REST sources, so views run without the plugin.
- **`dataSourceEditorExtensions`**, a feature pack slot for plugins: a component placed in the data source editor, which changes the source through `context.apply()` and can open the body builder.
- **Compare JSON** in the JSON editor: paste another version of the structure and see the differences in one column, removed lines in red above the lines that replaced them, with a change count, next and previous change, and an option to hide unchanged lines.
- `new BuilderModel(json)` loads the view right away, as the schema versioning page shows.
- A demo CRM API (`projects/demo-api`) with an OpenAPI description, served next to the public demo.

### Fixed
- **Events of `<nvb-scope>` reach the root API service.** A host subscribed on the root `NgxViewBuilderApiService` heard runtime views and the builder but none of a scope's events (tab and page changes, render, row added, validation, data source loads and the rest).
- **`validateData` with `includeHidden` or `includeDisabled` reports those fields.** Hidden and disabled elements were never validated, so the options had nothing to include and a required hidden field passed.
- **A deleted template stays deleted.** `deleteTemplate` / `removeTemplate` changed the structure but not the stored template library (localStorage by default), so deleting the last template brought it back on the next `getTemplates()`.
- **`setLocale()` switches number and date formatting at once**, not only after the view is rendered again with the saved setting; `getApplicationLocale()` reports it.
- **A later `setRuntimeVariableContext()` recalculates the expressions that read it.** `{__external.factor} * 2` stayed at its first result when the context changed after the view loaded.
- **`prefix` of `registerSvgIconDirectory` names the icons.** `prefix: 'acme'` loads `truck.svg` and registers `acmeTruck`, as documented; it used to look for `acmetruck.svg` and register `truck`.
- **`setTemplateActionMap` and `registerTemplateActionDataSource` on the root reach views that are already rendered.**
- **`getElementDataPath('city')` finds a field inside an object panel** by its name when only one element has it, and answers `address.city`.
- **`updateStructure()` in the builder is one Undo step.**
- **A designer given only `[model]` resolves the license** instead of waiting for settings forever, so the licensed tabs open (or explain the missing key).

## 0.13.6

### Fixed
- **Submit sends current values from nested tables and panels.** A dynamic table or panel inside a dynamic panel synced its rows only when it was created and when its own data changed. When the entry around it rebuilt its models, the table received a new model object and never created the row models for it. Nothing computed those rows' expressions any more, so Submit sent their old values: a table cell `{row.name} + " x " + {row.qty} + " / " + {panel.person} + " / " + {source}` still said "Bag x 1 / Bob / ALPHA" after Carol and BETA were typed, next to an up to date `person` and `source`. Dynamic tables and panels now sync their rows again whenever they get a new model, and the recreated rows compute with the current values.
- **The builder Preview starts fresh every time.** Values typed in the Preview, left for the canvas and opened again, came back through a variable: `variable1 = {number1} + {number2}` was recomputed on the way back in from the fields' old values, which the Preview's models still held, so `variable1` was 7 again and `number3 = {variable1} * 2` showed 14 with both inputs empty. Leaving the Preview now clears those values too; the next session starts from the data and the defaults only.

## 0.13.5

Large forms load and react many times faster. A view of 25 pages and 5281 elements (2126 expressions, 1000 `visibleIf` and `disableIf` rules, 3005 default values) took 75 seconds to show its first page, with the page frozen the whole time; it now takes 2.6 seconds. Nothing a form computes has changed: the data, every element's hidden, disabled, required and read only state and the dirty flag were compared before and after, after loading and after each button, with lazy element rendering on and off.

### Fixed
- **Loading a large form no longer grows with the square of its size.** Every expression evaluation copied the whole data tree into its context, and every written value copied and serialized the tree again. With thousands of fields that was most of the load time. Expressions now get a context that copies a value only when the expression names it bare (`{field}` reads went through `getVal` already), the dirty flag is worked out once a burst of writes is over (`isDirty()` still answers exactly at any moment), and the defaults and expression results written while a form loads or a change cascades share one copy of the data.
- **A value change asks only the elements that can depend on it.** Each change asked every element of the view whether it reads the changed path, and every data change also asked every element whether its data source watches it. Both now look only at the candidates and still decide with the same check.
- **A button that changes a value read across the whole form** (a seed every total depends on) took 22 to 26 seconds on that view; it now takes about one.
- `lazyElementRendering` made the large view slower (105 seconds) because the time went into expressions, not components. With this release it loads in 3.5 seconds.
- **Group totals in nested dynamic panels are submitted.** A repeater builds a row's fields one by one, so `groupTotal = sumArray({panel.packages}, lines[].total)` registered its dependency before that row's `packages` panel existed, the link was lost, and the total never ran again once the lines below it were calculated. Every group but the first was submitted as 0 (478, 130, 280 came out as 478, 0, 0) until the group got focus. A dependency on a field that does not exist yet is now kept and attached when the field is created.
- **Fields keep their names after a row above them is deleted.** Deleting the first entry of a dynamic panel left the fields of the next one with their old id (`pairs-1-person` for what is now entry 0), so `<label for>` missed them and a screen reader read the test id instead of the label. Rows renumbered by a delete now redraw their ids and test ids.
- **Accessible names resolve references** in dynamic table cells (`Item {source}, row 1` is now `Item BETA, row 1`) and on buttons in table cells and icon-only buttons (`Act {row.name}` is now `Act Alice`), as the visible text already did.
- **Add buttons match the other buttons.** The Add buttons of dynamic tables and panels used a 4 px corner radius instead of the button radius (`--nvb-button-radius`, 6 px) every other button uses.
- **An empty dynamic panel stays inside its card.** Its "Panel is empty" box was full width plus side margins, so it ran 24 px past the card and lost its right border.
- **Logic map follows `{__variables.name}`.** A view variable read in that form (or a data source as `{__dataSource.name}`) showed as unused, with nothing it affects. It is now linked to the fields that read it.

### Added
- `DataService.beginWriteBatch()` and `endWriteBatch()`: writes between them share one copy of the data. An object returned by `getData()` before the batch's first write never changes; one returned during a batch sees the batch's later writes until the batch or the current task ends. `api.getData()` without `includeInternal` returns a copy and is not affected.

## 0.13.4

Fixes from a second external QA pass: calculations in nested repeaters, variables, templates, tables and the builder at laptop size.

### Fixed
- **Array functions nest.** `sumArray({orders}, sumArray(lines, amount))` gave 0 and `existsInArray({orders}, existsInArray(lines, qty > 5))` false, because the inner call's field was read once from the outer entry instead of from every line. Any array function inside another one's condition or selector now runs per entry. Group subtotals in nested dynamic panels written this way were 0 for the same reason.
- **Table totals follow their entry.** A dynamic table inside a dynamic panel publishes `<panel>[i].<table>.<column>-total`. Deleting an entry above it left the old keys in the data, so a subtotal read a deleted entry's sum and the stale keys went out with the submitted JSON. The keys now move with the table and leave with it.
- **Variable chains settle in one change.** `v2 = {v1} * 2 + 1` read `v1` from the previous run, so after `A` and `B` changed it lagged one step behind (11 or 21 instead of 27). A variable now reads the values the same refresh computed.
- **Set by action variables keep their type.** The structure normaliser did not know `manual`, so the type was dropped from the JSON and a value an action set (12) went back to the fallback (5) on the next field change.
- **A variable's route path and data source are exported.** The export dropped every `source` key, so a route variable lost `route.params.clientId` and a data source variable its source. Only the runtime's own data source model is left out now. Switching a variable to Data source no longer keeps the route path as the source name, and the Variables tab reloads when the view is replaced or undone while it is open.
- **Saved templates are used everywhere.** On the canvas, in the export and after Save the template library was read from the runtime structure, which is empty in the builder, so the last copy in local storage (the old version) was used. The edited view's library is used now.
- **Template buttons, clicks and icons work.** Rendered template markup went through Angular's sanitizer, which removes `<button>`, the `data-nvb-event-click` attribute a `(click)` turns into, and the SVG of `<nvb-icon>`. Buttons disappeared, clicks on `span` or `a` ran without their arguments (`ARG=;NAME=`) and icons were blank. Templates now pass through their own sanitizer (scripts, `on*` attributes, inline styles and unsafe URLs still go) and are bound as trusted HTML, in every element that renders templates.
- **Dynamic and object panels show their header template** in the runtime and Preview, inline or from the library. Only the builder canvas drew it before.
- **The builder fits a laptop window.** Below 1200 px the side panels were stacked above and below the canvas, which left a 1192 x 789 window no canvas at all. The three columns now stay, narrower, down to 900 px.
- **A broken expression is flagged.** `{qty} >= (` was saved without a word and never ran. The Logic panel, its code dialog, the code editor and expression properties now show the parser's reason; the rule can still be saved.
- **Repeater fields have their own ids and names.** Every row of a dynamic panel gave its field the same id, so only the first row's `<label for>` worked; dynamic table cells were named after their test id (`nvb text input dt 1 a`), and both kept the old row number after a row above was deleted. Cells are now named `Column, row 2`, ids and test ids follow the current row, and delete buttons say which row they delete.
- **Captions and chart descriptions resolve references.** A dynamic table's caption and `aria-label`, a chart's description and data table caption, and the screen reader names of tabs, steppers, date pickers, selects and other elements showed `{source}` literally.
- **Renaming a data source updates what uses it**: element bindings, actions, data source variables, the template action map and `runDataSource("…")` in expressions. A table bound to the old name used to empty.
- **Option label and value keys take a path** (`info.label`) in Select, Multi select, Radio, Checkbox group and List box. Only a top level key worked.
- **Element cells of a data table render.** The cell models were stored under each column's position among element columns only, so with any plain column before them every element cell (Badge, Number, Select and the rest) stayed empty. A Badge with no text of its own now shows the cell value.
- **Excel export keeps date and time.** A `Date & time` column was exported as text; it is now a date cell with a `yyyy-mm-dd hh:mm` format.
- **A blank UI translation falls back to English.** A host dictionary with empty values (an export waiting for translators) emptied those labels and hints in the builder.
- **Paginator names follow its texts.** The Prev and Next buttons were announced as "Prev" and "Next" whatever their caption; page buttons, the number stepper and the time picker had English only names.
- **Dynamic text**: `{{name}}` is read in labels and other text properties like `{name}` (it left a stray brace), `{panel.index}` and `{row.index}` resolve, and the time picker placeholder, table and list grid empty messages and tab titles resolve references.
- **Logic map** links an aggregate to the fields it reads inside its source: `sumArray({orders}, amount)` now points at `orders.amount`, not only at `orders`.

### Added
- `ExpressionService.findExpressionSyntaxError(expression)` returns the parser's message for an expression that does not compile.
- `NvbTemplateHtmlPipe` (`nvbTemplateHtml`) and `MarkupSecurityService.sanitizeTemplateHtml()` for hosts that render template markup in their own components.

## 0.13.3

Fixes from an external QA pass over the demo.

### Fixed
- **Next checks only the step being left.** A multi-step form validated the whole form before moving on, so a required field or a rule on a later step kept people on the first one; the issue list even pointed to a field they had not seen yet. Now Next (and a click on a later step) checks the current page only, and Submit still checks everything. Errors a step check turned on end with that step, so the next one starts clean; after Validate or a failed Submit they stay on. Fixed in the runtime and in the builder's Preview.
- **Steps fit on a phone.** The form chrome grew to the stepper's width, so with five steps on a 390 px screen the stepper and the Prev, Next, Validate and Submit buttons ran past the edge. The chrome now stays inside the screen, and with more than three steps on a narrow screen the stepper shows only its markers with "Step 2 of 5" and the current step's name below them. Screen readers still hear every step, and the current one is marked with `aria-current="step"`.
- **Calendar days have real names for screen readers.** The day buttons of the date and date range pickers were labelled with an internal key that counted months from zero, so 15 October was read as "2026-9-15" (and "2026-9-31" existed). They now read the full date in the view's language, such as "October 15, 2026". Test ids are unchanged.
- **No Lithuanian words in the English builder.** A few built-in texts fell back to Lithuanian when the host had no dictionary for the language: Elements, Copies, Validate, Submit, Submit JSON, Clear, Sort, Width and Auto width. The table's column width showed "Automatinis" with no translation at all; it now says "Auto" through the new `table.columns.settings.autoValue` key.
- A page could throw "Cannot read properties of null" for a moment while the whole structure was replaced or undone.

### Changed
- **Table columns open from the Properties panel.** Each column in a table's Columns list now opens its settings, from its name or the gear button, the same way as a click on the column header on the canvas.
- **The HTML element's markup sits under General.** "HTML template (inline)" and "HTML template ref" moved from Design to General, next to the name, since the markup is the element's content.

### Added
- `createTableColumnFocusPayload()` and `resolveTableColumnIdentity()` for hosts that open a table column's settings from their own UI.

## 0.13.2

### New: icon buttons and an icon picker
- **Icon picker in the builder.** Every icon property (button, message card, stats card, page title, toast, the Icon element) opens a picker: search, the host's registered icons first under *This application*, then the built-in ones. A name can still be typed, and a name that does not exist is flagged, because it draws a question mark.
- **SVG markup as an icon.** Any icon property also takes SVG markup (`"<svg viewBox=...>...</svg>"`) for a one-off icon, pasted under *Custom SVG* in the picker. It is sanitised like a registered icon, and an SVG with only `width` and `height` gets a matching `viewBox` so it scales.
- **Button icon size and color.** `iconSize` (px) and `iconColor` on the button. Without `iconSize` the icon follows the button `size`: 16, 18 or 20 px instead of 18 px everywhere. An `iconOnly` button stays square (32, 40 or 44 px) and grows with a larger icon.
- **Icon only sits next to Variant** in the Properties panel: an icon button is a look of its own, in any variant and tone.
- `IconSvgService.listIconNames()`, `isKnownIcon(value)` and the exported `isInlineSvgIcon(value)`.

### Check before you upgrade
- **The AI `setData` action replaces the data by default.** Fields the data does not name are emptied (set to `null` through the same pipeline as typing, so computed fields and summaries follow). Pass `merge: true` to keep the other values. The store is never swapped wholesale any more, which used to take the library's own `__` state with it.

### Changed
- **Disconnect in the builder settings revokes AI access.** Every AI client paired to the tab's key loses it, instead of only the tab's socket closing. A reload or the designer leaving the page still keeps the pairings, so the AI finds the tab again.
- **The canvas AI indicator names the client at work.** With two AI clients on one tab it used to show whichever paired first ("Claude" while Codex worked). Codex, which arrives as "openai-mcp (Codex)", is now shown as Codex.
- **AI layout guidelines**: a row where one field has a `description` goes in an `emptyBlock` with `contentAlign: "flex-end"` so the inputs line up; on a canvas page, where every gap is 0, a form goes in an `emptyBlock` with its own `contentGap` and `panelPadding`, and side by side cards get a small `contentGap` so they do not touch; an icon button is `iconOnly: true` with the caption kept in `text`, and icon names are never guessed.

### Added
- The expression function **`obj(key, value, ...)`** builds an object, for example `[obj('label', 'Yes', 'value', {yesCount})]`. Braces cannot do it: in an expression `{name}` reads a field.
- The AI API refuses an object literal in an expression (`visibleIf`, `expression`, validators, variables and the rest) with the new error code `badExpression` and a hint to use `obj()`. Before, the batch reported success and the expression quietly evaluated to `null`.
- `INgxViewBuilderBuilderAdapter.getTableColumnProperties?()`: the settings a table column has on top of its element's own properties.
- AI clients get the icon names: the system instructions list the registered and built-in icons, `help().icons` returns them, and `execute()` warns about an `icon` or `iconName` nothing draws.

### Fixed
- **An icon-only button has a real accessible name.** It used to read out the element's technical `name` ("deleteRow") when `label` was empty; now it uses `text`, which also shows as a tooltip.
- Stats cards, badges and the small action buttons draw their icon through `nvb-icon`, so registered icons and SVG markup work there too.
- The HTTP method in the data source request field (GET, POST...) is centred vertically again; it sat at the top of the box.
- The AI API no longer warns about `logicExecutionMode`, `validationExecutionMode`, `dependsOn` and `status` (keys the runtime reads but no sidebar control lists), nor about table column settings such as `useTotals`. Those warnings taught agents to ignore the ones that matter.
- **MCP server (0.7.3): ChatGPT and Codex stay paired.** ChatGPT apps, Codex custom connectors included, open a new MCP session for every tool call, so the pairing was gone on the next call. The server now keeps the pairing and the documentation read per conversation (`_meta["openai/session"]`). Every call to the builder also says which AI client makes it, for the indicator above. `npm run smoke:conversation` checks the conversation pairing.

## 0.13.1

### Fixed
- **`@ngxviewbuilder/plugin-shared`, `plugin-logic-map` and `plugin-docs` are published to npm.** The release workflow built them but published only the runtime, the designer and the templates, so the two licensed plugins could not be installed. It now publishes all six packages in dependency order and skips a version that is already on npm.
- **The license notice waits 15 seconds instead of 30** before "Continue without license" (or "Continue without updates") can be pressed.
- **MCP server (0.7.1): one AI chat can work with several builder tabs.** Pairing a connection with a second tab used to cut it off from the first, so a person with two builders open saw one lose its AI as soon as the other was paired. Now the connection keeps every tab it pairs with (up to 10): the calls go to the tab paired last, `nvb_pair` with a key it already holds switches back, `nvb_status` lists them all and `nvb_unpair` takes a `session_key` to let go of one. When the active tab revokes access, the calls stop instead of moving to another view on their own.

## 0.13.0

### New: two licensed plugins
- **`@ngxviewbuilder/plugin-logic-map`** adds a Logic map tab: every condition, calculated value, validator, event action, data source, variable and view rule of the open view on one canvas, laid out left to right by what drives what. Click a field to trace everything it depends on and everything it changes; each rule is read back in plain words. Broken references, missing data sources and calculation loops are listed under Needs attention. Search, page filter, minimap, keyboard zoom and an SVG download.
- **`@ngxviewbuilder/plugin-docs`** adds field documentation: a Documentation section in the Properties panel of every element and a Documentation tab that lists the documented elements, each as a small table: the element (and where it sits, such as "Column of Order lines") across the top, its description over both columns, and under it the rows added with the plus button, as name and value: the required rule, logic, validation, data source or events from the view, or any of the element's own properties. The rows are picked per element and saved with the documentation. A counter shows how many elements are documented, and Document an element picks one that is not. One click copies it for Confluence; Markdown, an HTML page and the raw JSON are there too. The text is kept outside the view JSON, in its own document keyed by the view code and element names, saved through a storage the host provides (`createHttpDocsStorage(url)` or its own `load`/`save`).
- Both need an active license key in the builder settings (`licenseKey`), the same check AI access uses; without one their tab and panel explain how to turn them on. The Templates plugin is unchanged and needs no key.
- Both install **`@ngxviewbuilder/plugin-shared`** with them: the view logic analysis, the license notice and the plugin icons. Nothing of the plugins is left in the runtime or the designer when they are removed.
- **Every text of both plugins follows the builder's language**, including the sentences written about each rule ("Visible when Country is not US"), the issue messages, the SVG legend and the Confluence, HTML and Markdown export; dates are written the way the language writes them. The English texts are exported as `NGX_VIEW_BUILDER_SHARED_UI_EN`, `NGX_VIEW_BUILDER_LOGIC_MAP_UI_EN` and `NGX_VIEW_BUILDER_DOCS_UI_EN`; a host translates them with `provideNgxViewBuilderUiTranslations()` like the rest of the builder.

### Changed
- **The builder header makes room for plugins.** Builder, Preview and JSON Editor always show; plugin tabs follow after a divider while they fit, and the rest move into a **More** menu with each tab's icon and a line about what it is for. When the open tab is in the menu, the menu button takes its name. The menu works from the keyboard (arrows, Home, End, Escape). A plugin tab can set `icon`, `description` and `placement: 'menu'` to stay in the menu always.

### Added
- Feature packs can add sections to the Properties panel with `propertyPanels` (a component that receives the selected `element` and its `elementName`), shown as categories after the built-in ones.
- AI plugins: a plugin can register what AI clients may read and do with `NgxViewBuilderAiPluginRegistryService`. The AI API has `listPlugins()`, `readPlugin(id, query)` and `executePlugin(id, command, args)`, `help()` lists the plugins and the system instructions mention them. The MCP server exposes them as `nvb_list_plugins`, `nvb_read_plugin` and `nvb_plugin_execute`.
- The `switchTab` AI action accepts plugin tabs, such as `logicMap` and `documentation`.
- `analyzeViewLogic(structure, { translate })` and `traceViewLogic(graph, nodeId)` from `@ngxviewbuilder/plugin-shared` describe the logic of a view as a graph, for hosts that want it in their own tooling.
- `LicenseService.proAccess` tells whether the key unlocks the licensed plugins; `<nvb-pro-feature-gate>` from `@ngxviewbuilder/plugin-shared` shows a plugin's content or the way to unlock it.
- A plugin tab's `icon` can be SVG markup as well as a built-in icon name.

### Fixed
- UI dictionaries from two feature packs for the same language now merge key by key; before, the second pack's English replaced the first pack's English as a whole.

## 0.12.4

### Check before you upgrade
- **`getData()` returns the host's data only.** The library's own `__variables`, `__route`, `__external`, `__progressFlow` and `__tabs` keys are left out. `getData({ includeInternal: true })` still returns them.
- **A view's `settings.language` no longer overrides the host's language.** A language set with `api.setLanguage()` (or the `[language]` input) stays when a view is loaded later; the view's own language applies only while the host has not picked one.

### Added
- `api.getContentTranslationKeys()` lists every translatable text of the view: its key, a readable label, the source text, what each language has so far and which languages are still missing.
- `api.getContentTranslations()` returns the view's translations with the host's on top.
- `api.setLanguage()` and `api.setContentTranslations()` can be called before a view exists; they apply to every view loaded later, and the host's texts win over the view's on the same key.

### Fixed: translations
- **The builder preview's language switch was undone straight away** when the host bound `[language]` on the designer, so no text changed language at all.
- **Texts an element only has as a default** (the two tabs a new tabs element starts with, a table's empty message) were listed in the translations table but never translated.
- **Dynamic table column headers** kept the old language after a switch.
- **Deleting an element left its translations behind** in every language. They are removed with the element (canvas, Delete key, page delete, AI commands), and left-over ones are cleaned up when the translations table opens. Renaming an element moves its translations to the new name.
- **Reordering or removing columns, options, tabs or steps** moved translations onto the wrong item, since keys are index based. They now follow their item.
- **The translations table cut long texts off with "..."**: the source text is shown in full and can be copied, long and HTML texts get a multi-line box, and a button copies the source text (and fills an empty translation with it).
- A language picked in the translations table now also shows in the preview after a language was picked there.

### Fixed: API and runtime
- **`onElementValueChanged`, `onValueChanged` and the table events fired twice** on the root API for every change in a runtime view.
- **`disableIf` / `readonlyIf` on `{progressFlow1.selectedStep}` or `{tabs1.selectedTab}`** kept their first result: picking a step or tab never re-ran them.
- **An element switched off by `disableIf` never came back on** when the condition turned false, because the condition's first result was taken as the element's own state.

## 0.12.3

Every public API method, event, action type and builder flow was run end to end against a clean application installing the packages, with real clicks and typing and checks on what the page shows. This release fixes what that turned up.

### Check before you upgrade
- **`<ngx-view-builder-validator>` validates in the page by default.** Without `backendUrl` it runs the same rules the runtime uses and emits `(validated)`; it used to post to `http://127.0.0.1:8010/validate`. Pass `backendUrl` (or a full `validatePath` url) to keep the remote mode.
- **`setElementsData()` merges.** It replaced the whole data object, as `setData()` does. It now writes each key through `setValue()` and returns a promise.
- **`validateData()` and `validateData(options)` validate the view on screen** and show its messages, like the Validate button. `validateData(structure, data, options?)` still validates headlessly, now in a throwaway instance that leaves the view alone.

### Fixed: the API a host injects
- **The root service reaches the runtime view for every view call.** `setStructure`, element lookup and DOM access, settings, values, validation, data source reloads, variables, language and the theme getters went to an empty root before. A root `setStructure()` no longer pins the root to a structure of its own.
- **`provideNgxViewBuilderExtensions` reaches `<ngx-view-builder-runtime>` and `<nvb-scope>`.** Expression functions, validator types, custom element models, `runtimeVariableContext`, element properties, UI dictionaries, theme, CSS, default data sources, triggers and rules registered on the root are replayed into every runtime and scope instance, including ones created later.
- **Property writes show on screen for every element type.** Select, multi select, autocomplete, datepicker, date range, list box, button text and icon, and panel titles kept their old state after `setElementProperty`, an expression or a builder edit. `updateElement()`, `refreshElement()` and `element().update()` now refresh the element, and `disabled: false` / `readOnly: false` no longer snap back.
- **API changes are part of the structure.** A property written through the API is in `getStructure()` and in `structureChanged`, so a host saving afterwards keeps it. Messages already shown, an open dialog and the chosen language survive such a write.
- `setSetting()` threw "Converting circular structure to JSON" on views with a dynamic panel or table.
- `isDirty()` was `true` right after a view loaded: default values, expressions and load events count as the loaded state now.
- `setDefaultDataSources()` added nothing to a runtime view, and sources set before a view existed were lost; they are kept and added to every view loaded later.
- `setRuntimeVariableDefinitions(definitions, false)` did not resolve the merged definitions.
- `notifyStructureChanged()` did nothing when the source had not changed; an explicit call always emits.
- `api.setLanguage()` was undone by a bound `[language]` input on the runtime.
- `getElementId()` was always `null`, so `getElementDomById()` never found anything.
- `resetElementProperties()` left `undefined` where the built-in value is `false`.
- `rows.add()` on a dynamic table ignored the columns' `defaultValue`; `element('table').column('c1')` did not find template columns.
- `deleteSidebarGroup()` never fired `onSidebarGroupDeleted`.
- The global headless API also takes `validateData(structure, data, options)`.
- A runtime reloaded through `setStructure()` emits the render lifecycle (`onRender`, `onElementRender`, `onAfterRender`) like a new `[pageJson]`.

### Fixed: actions and triggers
- **`setValue` in JSON mode** turned an object into `null`; JSON is parsed first and its strings resolved as paths, as documented. Template mode keeps a JSON shape too.
- **`setOptions`** did nothing in any mode; a select without a data source never showed new options.
- **`debounceMs`** only worked on `input` and `change`; it delays the action for any trigger now.
- **Data source action `params`** written as `{ param, path }`, the documented form, never filled the url placeholders.
- **`reloadElementNames` on a data source action** was ignored, so "save, then refresh the list" did not refresh.
- **Page `onLoad` / `afterLoad` events** never ran.
- **The `submit` trigger** on an element runs when the form is submitted.
- **Triggers and rules from `settings.triggers` / `settings.rules`** never ran in a runtime view: the engines only ever saw the root's empty data.
- **Any navigation, even a query string change, wiped `__variables`** set by actions or `setValue()`, so a value stored before navigating was gone.
- A select did not show a value set by `setValue()`, an expression or the host.
- A calculated or read-only number, text or textarea field kept an old value while it had focus.

### Fixed: standalone elements and the validator
- **`visibleIf` in `<nvb-scope>` showed fields when the condition was false and hid them when it was true.** Two expression passes for one element interleaved and stranded the change batch, so no change was announced afterwards. The same race could leave runtime fields stale.
- `form.set()` did not reach a select inside the scope, and `[(data)]` carried the library's own `__route` / `__variables` keys.
- Expression functions registered by the host did not exist inside a scope.

### Fixed: the designer
- **A view loaded after the builder started never showed.** A host that fetches the view and calls `builderModel.setJson()` once the builder is up, or hands in a new `BuilderModel`, now gets it on the canvas, with undo starting from it. `api.setStructure()` on a builder that opened empty filled the structure but the canvas kept the blank page.
- **The template library was emptied by the API.** `saveTemplate`, `deleteTemplate` and `loadTemplates` rebuilt the view from an export that only carries the templates elements use, so every other template was lost; `getTemplates()` returned an empty list in the builder. A host `setStructure()` keeps the library too.
- **The element library (Copies) and the host were not connected.** Saving or deleting a copy did not fire `sidebarGroupSaved` / `sidebarGroupDeleted`, and `loadSidebarGroups`, `saveSidebarGroup` and `deleteSidebarGroup` did not change the library.
- **After an undo or a host `setStructure()`, API writes no longer reached the canvas**: they landed on models the canvas did not render. `updateStructure()` refreshes the canvas too.
- A hidden element is dimmed, outlined and tagged *Hidden* on the canvas; it looked like any other element.
- A width set through the API did not resize the element on the canvas.


## 0.12.2

### Fixed
- **`getStructure()` returned `null` next to a runtime view.** A runtime view has its own API instance, and the root service the host injects only forwarded data calls to it. `getStructure`, `getStructureModel`, `updateStructure`, `getSettings`, `markPristine` and `isDirty` on the root now reach the active runtime view too. In the designer, or after the host called `setStructure` on the root, the root keeps answering for its own view.


## 0.12.1

### Fixed
- **Builder dropdowns lost their test ids and ARIA state.** `nvb-select` copied its host's attributes onto the trigger by deleting every attribute first, so each property dropdown got a counter-based `data-testid` and no `aria-haspopup` or `aria-expanded`. Only copied attributes are taken back now.
- Generated `aria-label`s no longer replace a button's text, an input's `<label>` or a hidden helper's silence; property controls are named after their property ("Mobile width").
- The table's add-element menu was cut off inside a tab or panel; it floats above the page now and opens upwards when there is no room below.
- New buttons, badges, images and other elements that show their own text no longer get a label row with their type name; a new button takes it as its caption.
- The Form settings and Translations buttons had the Undo test id and no accessible name.

### Changed
- An element dragged in from the library is selected when it lands, like one added with a double click.
- A new logic expression starts on **Visible if**, then Require if and Disable if, and the visual rule builder lists only the view's fields and variables.
- Dropdowns and other lists show a search box from the eleventh option on.
- Ctrl/Cmd+Z undoes and Ctrl/Cmd+Y or Shift+Ctrl/Cmd+Z redoes outside text fields.
- Stable test ids: builder rows are `builder-row-<first element>`, option values made of symbols are spelled out (`option-percent`).
- The Copies count shows only when there are copies.


## 0.12.0

### Check before you upgrade
- **Test ids from data paths are dash joined.** A field in a repeater is `nvb-text-input-orders-0-sku`, not `...orders[0].sku`; option ids keep their case and are no longer cut at 50 characters; dynamic panel rows, delete buttons and empty states carry the panel's name (`nvb-dynamic-panel-row-orders-1`). Update selectors in existing end-to-end tests. See [E2E testing](https://ngxviewbuilder.io/developers/e2e-testing).
- **MCP server (0.6.0): the session key is no longer read from the URL.** A host that wires its AI client with `/mcp?key=...` sends the `x-nvb-session-key` header instead. Keys in the 0.1 format (`NVB-` and eight hex digits) are refused; a builder that still has one draws a new key on its own.

### Added
- **Live AI builds.** When an AI client builds a view, its new elements come onto the canvas one by one, top to bottom, each rising into its final slot with a short accent ring, and the canvas scrolls along. A status chip at the bottom of the canvas says what the AI is doing: reading the view, checking changes, or building with a count and a progress bar. Reduced motion shows everything at once.
- **Builds in sections, undone in one step.** `execute(commands, { group })` (MCP: `group` on `nvb_execute`): consecutive batches with the same group fold into one undo step as long as the person edits nothing in between. The AI instructions now ask for a new view of more than about eight elements to be sent section by section, so the first part appears right away.
- **Test ids everywhere.** Every interactive control in the runtime and the designer has a `data-testid`: select triggers, search boxes and options, the rich text toolbar and its popups, date and time pickers, table dialogs and menus, confirm dialogs, every property editor, settings, footer tabs, layers and the column menu. Ids carry the element's data path or name, so two fields of one type never share an id. `toTestIdToken()` and `createElementTestId()` are exported for custom elements.
- **Canvas actions.** Hovering or selecting an element shows a quiet action bar (select parent, duplicate, delete) and the selection gets a tag with its type and name. A selected page has the same tag with Duplicate (copies the page with all its elements) and Delete.
- **Drop preview.** Dragging shows a thin insertion line with the element's name where it will land and a dashed outline on the target container, instead of tinted half boxes. The gap between two fields is a drop target of its own.
- **Layers tab** with search, synced with the canvas selection and hover.
- **Start screen** for an empty view (a blank page or quick start elements), and a properties panel that explains what to do when nothing is selected.
- **Duplicate** from the action bar, the context menu or Ctrl+D; copies keep their labels and are named after the original (`email` → `email2`).
- **Spacing control** for padding and margin: horizontal and vertical fields with one unit picker, and *Each side* for top, right, bottom and left.
- **Footer redone.** Pages are cards with number, name, element count and code, reordered with an insertion line. Data sources and variables share one list and editor layout; a request is one bar with the method and the URL.

### Changed
- **Library tiles add on double click or Enter**, so a stray click no longer drops an element onto the canvas.
- New elements are named after their type (`text1`) and, while the name is still generated, it follows the label (*First name* → `firstName`).
- On/off properties are switches; a property's hint shows only for the row in use; Settings has a section index and picks languages by name.
- The data source method picker lists GET, POST, PUT, PATCH and DELETE. A POST loaded by a table gets the switch *Send the table's paging, sorting and filters* instead of the separate TABLE-POST method; saved views keep working.
- One radius scale (4, 6, 8, 12 px and full) across the builder.
- AI instructions: a table gets a full width row of its own and keeps `responsiveMode: "auto"`, so it does not show as mobile cards on a desktop page.
- Angular 22.2.

### Fixed
- **The builder stopped responding after an element was dropped into an empty panel, dialog or dynamic panel.** The drop left an empty row without columns behind, and the page list in the footer failed on it at every render.
- Translations no longer list the same texts twice.
- Cancelling a new, empty logic rule leaves nothing behind.
- The data source URL error waits until the field was left empty.
- Rounded frames no longer clip a focused corner table column or the current stepper step.

### Security
- File upload preview and download, and the download action, accept only `http(s)` addresses, same origin paths, blobs the page made and inert `data:` URLs. A file whose type says HTML, SVG, XML or script is handed over as plain bytes, so a disguised file cannot run in the preview.
- CSV export prefixes cells that start like a formula (`=`, `+`, `-`, `@`), so a value cannot run as a formula in Excel. Plain numbers stay as they are.
- The rich text editor scrubs HTML typed in source mode and incoming HTML before it reaches the live editor; media URLs allow `data:` only for images.
- The designer's cached license check is tied to the key it was made for.
- MCP server 0.6.0: a full server closes the idlest unpaired session instead of refusing new ones, unpaired sessions close after 15 minutes, builder tabs are limited per address (500) and must say hello within 15 s, demo tabs are limited per address, and DNS rebinding protection can be turned on with `NVB_MCP_ALLOWED_HOSTS`.
- Dependencies updated; `npm audit` reports no vulnerabilities.

## 0.11.0

### Added
- **Canvas render mode for web pages.** `renderMode: 'canvas'` (Form settings: *Canvas (full width, no frame)*) renders a view without the page card, the Prev/Next and Submit bar, the stepper and the outer spacing, at full width, with every visible page stacked into one long page. On phones, columns without a mobile width stack.
- **Page sections.** A panel with **Use as page section** (`sectionMode`) becomes a full width band with its content centred at a readable width (`sectionContentWidth`, default 1120px), vertical spacing that grows with the screen (`sectionPaddingY`), an optional minimum height and vertical position for hero bands, a background color, image (`backgroundImage`) and overlay (`backgroundOverlayColor`). `sectionTheme: 'dark'` switches everything inside the section to the dark palette, so text, buttons and inputs on it stay readable.
- **File upload stores files as base64 by default.** New **Save files as** setting (`storageMode`): `base64` keeps the file content in the value, `server` uploads through the upload data source as before. The value has one shape in both modes, `{ name, size, type, lastModified, contentType }` plus `base64` or `fileKey`. Views saved with an upload data source and no `storageMode` keep uploading.
- **Visual expression builder for everyone.** One builder replaces the five condition builders (code editor, logic, option, select button option and validator dialogs): operators in words chosen by field type (incl. *is empty*), value inputs that follow the field (a dropdown's own options, Yes/No, number, date), Match all/any, a plain sentence that reads the rule back, a result section for value expressions, and the generated expression with a copy button. An existing expression is read back into rows; one the rows cannot represent exactly is never rewritten. Editors open on the visual builder whenever it can show the expression.
- **JSON builder ("Build visually")** for local JSON, request bodies and WebSocket messages, rebuilt: *A list of items* or *One record*, starting shapes (dropdown options, table of records, simple list, one record), a table view for lists of records with column types, **Paste from Excel**, one line per field in the tree view with a single type picker, and the JSON preview on by default.
- **Table export dialog**: format cards (Excel, CSV, PDF), rows with their counts (selected rows, all rows or all rows matching the filters, current page), columns, file name; the button says what happens ("Export 37 rows"). On a lazy table *All rows* loads every page from the server.
- **Translations search and filter**: search over fields, source texts and translations (accents ignored), and All / Missing / Translated with counts.
- **Chart click actions** run on bars, points, slices and legend rows with `{item.label}`, `{item.value}` and `{index}`; a chart with a click action shows the hand cursor and a hint.
- Dialog title and description resolve `{field}` tokens and update when the field changes.
- **Message card appearances and buttons.** `appearance`: `soft` (tinted banner, default), `card` (white card with the icon in a tile above the title, for feature lists and empty states) and `accent` (a coloured left rule, for hints in forms). Click actions with a label are small buttons, now under **Buttons** in the General tab; the first is the main action in the message colour unless styled. `actionsLayout: 'inline'` puts them beside the text on a wide card.
- Chart color tokens `--nvb-chart-single`, `--nvb-chart-1` to `--nvb-chart-8` and `--nvb-chart-other`.

### Changed
- **Charts are drawn in real pixels** instead of a stretched 400x220 drawing, so text stays 11px at any width; round axis ticks, a solid hairline grid, labels shortened or thinned instead of overlapping. A single series uses one brand color and no legend (bars used status colors that suggested a meaning they did not have). Pie and donut use a palette checked for color blind readers, fold more than six slices into *Other*, and get a legend with value and share. Keyboard navigation and a screen reader table were added.
- **Excel export is a real `.xlsx`**: bold frozen header, auto filter, column widths, numbers, booleans and dates as typed cells. It used to be HTML renamed to `.xls`, which Excel opens with a format warning and with every number as text.
- The PDF export is a print-ready page with title, row count and date, the header repeated on every page and numbers right aligned.
- In server mode the file upload value is the shape above, no longer the upload response stored verbatim.

### Fixed
- **The local JSON builder always produced an array.** Its root type could not be switched to *Object*, so every field stayed a nameless list item and the builder applied `[]`.
- The message card description started a few pixels right of its title: the template's indentation was kept by `pre-wrap`. It now uses `pre-line` and the icon is an SVG icon instead of a font glyph.
- The stepper clipped the top of the ring around the active step and of the focus ring.
- In the builder, the drop line for a new last row inside an object panel (or a dynamic panel's template) was cut in half by the card edge; the template area now has an inset, 10px at the bottom like a plain panel.
- Dates exported to Excel no longer shift by the time zone.
- A dark page section inherited light values of derived tokens (button text and the like) computed at the root.

## 0.10.6

### Fixed
- **Solid buttons drew dark text on a dark fill.** `components.css` sets `--nvb-button-text-color` on `.nvb-root` for the neutral toolbar buttons, and the solid button variant read that same variable, so a primary, success, info or risk button came out dark on dark. A solid button now takes its own `textColor`, then its tone's contrast color: white on the dark tones, dark on `warning`.
- **Elements added by an AI client got their technical name as a label.** `addElement` without a label used the element's `name`, so a button, badge, stats card, image or divider showed a bold "el3" or "saveOrder" row above it. Display elements now get no label, a button's `label` becomes its `text`, and a named field reads as words (`companyCode` is labelled "Company code").

### Added
- AI good practices, including when to ask the person instead of guessing (which control for a choice, which table, one page or steps, what is required, where data comes from): the builder's AI instructions and the new [AI: Good practices](https://ngxviewbuilder.io/ai/good-practices) page say where each element keeps its visible text, how to lay out, name and color a view, and what to check before finishing. The hosted MCP server makes it required reading before the first change.

## 0.10.5

Re-release of 0.10.4 with all three packages on one version. Only `@ngxviewbuilder/plugin-templates` reached npm as 0.10.4, and it asked for a `@ngxviewbuilder/designer` 0.10.4 that was never published. Install 0.10.5 of all three together. No code changes beyond 0.10.4.

## 0.10.4

### Added
- **Conditions for adding and deleting rows** on the dynamic panel and the dynamic table, under Logic: **Disallow adding rows if** (`disallowAddRowsIf`) disables the add button while its condition holds, and **Disallow deleting rows if** (`disallowDeleteRowsIf`) is judged for every row, so a row where it holds has no delete button while the others keep theirs. Both read `{row.field}`, `{index}`, `{rowCount}` and any form field, e.g. `{row.status} == "approved"` or `{rowCount} >= 5 || {orderClosed}`. They sit next to the fixed **Disallow adding / deleting rows** switches, which still lock the rows for good.

## 0.10.3

### Added
- **AI access seats.** The hosted MCP server now lets as many browsers use AI access on a license at once as the license has seats. The builder sends a per-browser id (kept in `localStorage`), so tabs of one browser share a seat. When every seat is taken, Settings → AI access says so and the tab tries again every minute.
- **New key** in Settings → AI access swaps the key in place; the section no longer disappears and redraws.
- The hosted MCP server refuses a session key already held by a tab in another browser (close code `4002`, the builder takes a new key), so two builders can never knock each other off one key.
- The AI instructions (`getSystemInstructions()`, `nvb_get_instructions`) tell the model how to add a button: caption in `text`, `label: ""` so no label row is drawn, and `textColor: "var(--nvb-color-neutral-000)"` on a solid button with a dark fill.
- The hosted MCP server (0.5.0) serves the AI documentation through `nvb_read_docs`, page by page, and `nvb_execute` refuses until the required pages were read on that connection.
- `builderSettings.mcp: false` switches AI access off: nothing connects and Settings shows no AI access section.
- On the official demo (demo.ngxviewbuilder.io) AI access works without a license key, so the demo ships none. The hosted server gives the demo a shared pool of 30 tabs, 150 calls per hour each and pairing keys that last 2 hours.

### Fixed
- **Stats card trend arrows showed a question mark.** A card with `trendText` and `trendDirection: 'up'` or `'down'` draws the `north_east` or `south_east` icon, and neither was in the built-in icon set, so both fell back to `help`. The set now has them.
- The `info` icon was an alias of `help`, so the default `info` variant of badges, message cards, toasts and table status cells, and info toasts shown through the API, showed a question mark as well. `info` is now its own icon and `info_outline` uses it.
- A toast from a button action with its *Icon name* left empty showed a question mark instead of its variant's icon (a check for success, and so on).
- A few more icons the runtime draws itself were missing and showed a question mark: `restart_alt` (Reset in a table's column settings), `fullscreen` and `fullscreen_exit` (a dialog's fullscreen toggle), `open_in_new` and `refresh` (a button menu's default icons for navigate and reload actions) and `article` (the Content element group).

## 0.10.2

### Added
- Expression functions `substring(value, start, end)`, `age(birthDate)`, `roundNumber(value, digits)`, and variadic `min(...)`, `max(...)`, `sum(...)` (arrays are flattened, empty values give null or count as 0).

### Fixed
- **Large forms no longer freeze when the preview opens.** On a 1,500 element form, switching to Preview blocked the page for about 9 seconds; it now takes about 2. Hundreds of property changes during the first evaluation each serialized the whole structure, re-ran every validator and re-walked the layout; these now happen once per burst of work. Expression dependencies are cached per element and expression.
- A language without its own UI dictionary showed raw keys such as `tab.preview` where a call passed the key as its own fallback; it now falls back to English.
- **A ternary right after a field reference gave no value at all.** `{isVip} ? "gold" : "basic"`, `{a} > {b} ? ...` and `len({x}) ? ...` left the element empty without an error: every `{field}` becomes a `getVal()` call, and Jexl 2.3.0 rejects `?` straight after a call. The parser now accepts it, in expressions, conditions and option filters alike.
- **A total over a row value computed by an expression stayed stale.** `sumArray({lines}, lt)`, where each row's `lt` is `{panel.qty} * {panel.price}`, showed 0 after load and ignored changes that reached the rows through an expression (a shared factor, say); only typing into a row updated it. A row cell written by its own expression now counts as a change of the repeater for whatever reads it.
- Replacing a dynamic panel's whole array through the API or the AI `setData` kept the old row results, or none: the rows' expressions are evaluated again for the new value.
- **One change on a large form no longer freezes it for seconds.** A field that 600 expressions depend on took 7.6 s (6.7 s of it blocking) on a 1,556 element form with a 100 row panel; it now takes 2.5 s, and a single field about 0.2 s instead of 1. A cascade evaluates each affected element once, in dependency order, instead of a total once per section on the way; a value written into an existing row no longer resyncs every row of the panel; interaction state, numbering and validation run once after a burst of writes instead of after each; and validation only builds its data context for elements that have validators.
- **Selects spun forever after a language switch.** In a runtime, `setLanguage` rebuilt the view a second time without loading data sources, so every select whose source did not name `{__language}` kept `dataSourceLoaded: false`, and after a reload with a stored language the language-keyed ones did too. `setStructure` without a builder now goes through the preview renderer, which loads them.
- A row added with the Add button (or created when a panel or table renders its rows) loads the data sources of its own elements. A select in it whose source did not read the repeater's path showed its spinner forever.

## 0.10.1

### Fixed
- **An object panel inside a dynamic or object panel** kept its children in the outer panel. It was drawn like a plain panel, so the designer put what was dropped into it in the outer panel's `template`, and its values landed next to it (`{ el1: { el2: {}, el3 }}`) instead of inside it (`{ el1: { el2: { el3 }}}`). It now works like a nested dynamic panel, in the designer and at runtime.
- Views saved with that mistake are repaired when they load: children laid out inside a nested object panel but defined in the outer template move into the nested panel's `template`. The runtime does this on every structure it loads, without touching the object the host passed in.
- An internal numbering field (`__nvbTextContext`) could end up in the saved structure JSON.

## 0.10.0

### Added
- **AI access with a designer license.** Settings → AI access (MCP) has a **Connect** button that links the builder to the hosted MCP server (`wss://mcp.ngxviewbuilder.io/bridge`) with no host configuration. It only appears for a license key that is genuine and not expired; otherwise the section says why. The hosted server checks the key with the license console as well, refuses a tab whose license does not qualify (close code 4003, with the reason shown in settings) and checks again every hour.
- **Pairing keys expire.** A key generated in settings is valid for 24 hours. The builder then generates a new one, and the server refuses an expired key.
- **"AI connected" in the header.** While an AI client is paired, the header shows a pill with its name; it reads "AI is editing…" with a pulsing dot while calls are running. Clicking it opens the AI access settings.
- **AI command API: paths.** Elements inside a dynamic or object panel can be addressed as `panel.child` (and deeper), so an agent can tell apart two panels' `city`. `getTree` nodes carry their `path`; get, update, delete, move, rename and duplicate accept one. Moving an element into or out of a panel moves its definition and refuses a name clash.
- **AI command API: `getSelection()`** returns the element the person has selected in the designer, so an agent can act on "this field". The MCP server exposes it as `nvb_get_selection`.
- The designer also trusts license keys signed by the license console.

### Changed
- **Object panel children live in the panel's own `template`**, the way a dynamic panel's do. Their names only have to be unique inside that panel, so a billing and a shipping address panel can both have `city`. The panel works like a dynamic panel with exactly one row: its value is one object (`{ "billing": { "city": ... } }`), it has no add or remove controls, and inside it `{panel.city}` means the sibling. It takes the dynamic panel's properties, minus the row controls. Object panels in the old shape (children in the root `elements` map) are no longer read.
- Renaming an element inside a dynamic or object panel only checks, and only renames, within that panel. Selecting it in the designer no longer also selects a same-named element of another panel.
- The AI command API puts elements added to a dynamic or object panel into its template, and moves object panel children an agent sent as top-level elements there.
- `resolveObjectDataPaths` is gone; `isTemplateContainerType`, `isSingleObjectContainerType` and `templateRowPath` replace it.

## 0.9.2

### Fixed
- CSS variables from the host (the runtime's `cssVariables` input, `runtimeSettings.cssVariables` or the API's `setCssVariables`) now refine the active theme instead of replacing it. Passing even one variable in dark mode used to bring back every light-theme color. They are also applied again after the theme changes.

## 0.9.1

### Fixed
- The runtime no longer flashes default chrome (page navigation, an empty page) for a frame before its structure is applied. Hosts that mount a new runtime on every route change saw it as a flicker.
- `numberStepper` kept its minus button disabled after the value moved up from `min` (and plus disabled after it moved down from `max`): the checks were computed once and never re-ran.

## 0.9.0

### Added
- **Autocomplete search data source.** `searchDataSourceName` picks a data source that is called while the user types, with the text in `{query}` (and `{limit}`). The answer can be any array of objects: `searchItemsPath` points at the array, `searchLabelKey` / `searchValueKey` pick the fields, and an empty value key stores the whole selected object. `debounceMs` now defaults to 1000 ms. `searchResultLimit` (e.g. 100): an answer shorter than the limit holds every match, so typing further filters it locally instead of calling again.
- **Object panel** (`objectPanel`). A panel whose children answer into one object: every element inside it, including custom ones and ones nested in other layout containers, stores its value at `<objectPanel>.<element>`. Object panels nest. Expressions refer to the nested path, e.g. `{address.city}`.
- **MCP pairing.** The builder generates its own session key and shows it with the server URL. An AI client connects to `/mcp` with no key, asks the person for it and calls `nvb_pair`. Pairings survive a builder reload; **New key** revokes them. The bridge reconnects on its own after a dropped connection. The MCP server source now lives in `projects/ngx-view-builder-mcp` (0.2.0).
- Table `quickSearchOnType` to keep searching while typing.

### Changed
- Table quick search runs only when the search button is pressed or Enter is hit, not on every keystroke.

### Fixed
- Autocomplete settings (`lazyLoad`, `forceSelection`, `minSearchLength`, `debounceMs`, `maxSuggestions`, `queryContextKey`) were reset to their defaults when the model was built.

## 0.8.0

### Added
- **Navigation state.** A `navigate` action can pass its before-navigate data source response to the next page (`passResponseAsNavigationState`, optional `navigationStateKey`). The target page reads it as `__route.state`, for example through a Runtime Variable with source `route.state.order`.
- Per-instance `data-testid` on every runtime element, plus `scripts/audit-test-ids.js` to catch static ids.

### Fixed
- Repeater rows (`dynamicPanel`, `dynamicTable`) keep their own data source scope, so one row's selection no longer changes another row's options.
- Error bubbles on `dynamicTable` cells are no longer cut off by the table edge.
- The padding, data source and custom property editors now update when you select another element of the same type.
- Changing only `settings.mcp.sessionKey` now reconnects the MCP bridge with the new key.

## 0.7.0

### The rich text editor grew a table, and a lot else

`richText`, `richTextViewer` and the rich text mode of the `htmlCode` property editor all
run the same engine, so every tool below works in all three, and the markup renders the
same in a `customHtml` element.

Fixed: a command fired before the editor had ever been focused did nothing, because there
was no selection to work from. Inserting an image into empty content needed a character of
text typed first. Commands now fall back to the end of the content.

New tools:

| Tool | What it does |
| --- | --- |
| Table | Grid picker for size, optional header row. Insert and delete rows and columns, merge a cell right or down, split a merged cell, toggle the header row or column, paint a cell background, switch the borders, drag the column edges to resize, Tab to walk the cells (Tab off the last one adds a row) |
| Undo / redo | Runs off the editor's own history rather than `document.execCommand`, which never saw the script-driven DOM edits. Ctrl/Cmd+Z and Ctrl/Cmd+Y (or Shift+Z) |
| Highlight | Background colour for a selection, from a swatch or a colour picker |
| Indent / outdent | Nests list items; steps a margin on every other block. Tab and Shift+Tab outside a table |
| Task list | Checkbox items, ticked by clicking the box; stays a checkbox in the viewer |
| Video / embed | An `<video>` for a media URL, an iframe for a YouTube or Vimeo page |
| Image | Upload or paste a URL, with an alt text field |
| Special characters | A picker for the usual currency, maths, arrow and quote marks |
| Find and replace | Find next and previous, match case, replace, replace all. Ctrl/Cmd+F |
| Source code | Edit the markup in place and drop back into the editor |
| Word count | Words and characters under the editor |

Font size and line spacing became dropdowns of real numbers. Size is picked in px -
8 through 72 - instead of Small/Normal/Large, and line spacing is a multiplier from 1
to 3 instead of a button cycling three named steps. Content saved with the old named
classes keeps its rules and resolves to the matching number in the dropdown. Picking a
size with nothing selected now styles what you type next, which it never did.

A `richText` element with no toolbar configured shows the basic set - undo/redo, heading,
size, bold/italic/underline/strikethrough, colour, lists, alignment, link, image, clear
formatting. The rest is a tick away in the element's `toolbarTools` property. The HTML
property editor is unaffected and shows every tool, because that is where content gets
authored rather than filled in.

Fixed along the way: inside the designer's shadow root the editor could not tell it had
focus (`document.activeElement` reports the shadow host), so the host's round trip reset
the content out from under the caret whenever the cleaned markup differed from the live
DOM by so much as a stray character.

The word count is off unless the element's `showWordCount` property turns it on - it was
never worth a permanent line under every editor.

### Button labels stopped outgrowing their buttons

`.nvb-control__add-row-button span` was sized at 15px (16px on the compact variant). That
rule was written for the one button that draws its icon as a `<span>` glyph; every other
one uses `<nvb-icon>` and puts its **label** in the span, so the label came out larger than
the button it sat in - a 12px compact button with a 16px label. The rule now matches only
`.material-symbols-outlined`, and labels inherit the button's own size.

Two rules also disagreed about the icon in those buttons - one sized the box at 16px, a
later one drove the glyph to 18px and won, leaving an icon a third larger than the 13px
label beside it. Both say 16px now.

The object creator dialog's toolbar buttons were 14px next to a 13px select; they are 13px
now, with an explicit line-height so the label sits centred.

### The condition builder reaches the value expressions too

`expression`, `defaultValue`, `variantExpression`, `iconExpression` and
`trendDirectionExpression` are written in the same language as `visibleIf` and friends and
land in the same Expressions dialog, but only the code tab was offered for them. They get
the builder now.

Their answer is a value rather than a yes/no, so their builder opens on **If / Else (JEXL)**
instead of the plain condition mode - a bare `a == b` is no use as a default value.

Nested ternaries are read but not broken apart: `a ? "x" : b ? "y" : "z"` comes back as one
condition row with the remainder sitting in the Else branch in `Expression` mode, editable
by hand. The builder has one level of if/else, and conditions within it are a flat `&&`/`||`
chain.

### Suggestion inputs became dropdowns

The designer's `<datalist>` suggestions are gone. A native suggestion list cannot be styled,
cannot be scrolled with the keyboard the way the rest of the builder can, and looks nothing
like the dropdowns next to it. `nvb-select` grew two options instead:

- `filterable` - `'auto'` by default, which puts a search box at the top of the menu once
  there are at least `filterThreshold` (8) options. Short menus stay plain, because reading
  three options is faster than typing into a filter.
- `allowCustomValue` - turns the control into a combo box: the options are suggestions, the
  search box doubles as the value editor, and Enter stores whatever was typed.

Fields that pick something that exists - an element path, a condition's left field, an
action's target - are dropdowns now. Fields that are written rather than chosen - a column
label, a text property, a variable source - are plain inputs with no suggestion list at all,
which is what they always should have been.

Paste also changed: markup from Word, Excel or a browser is now scrubbed before it reaches
the document, so a pasted table keeps its shape without carrying `mso-` styling, foreign
class names or inline handlers in with it.

`player.vimeo.com` joins YouTube on the iframe allow list, because the embed tool can
produce it.

The `toolbarTools` property lists the new tools. An element that never set the property
shows all of them; one with an explicit list keeps exactly the tools it names, so tick the
new ones to use them there.

## 0.6.0

All packages moved under the `@ngxviewbuilder` npm scope.

| Was | Is |
| --- | --- |
| `ngx-view-builder-runtime` | `@ngxviewbuilder/runtime` |
| `ngx-view-builder-designer` | `@ngxviewbuilder/designer` |
| `ngx-view-builder-plugin-templates` | `@ngxviewbuilder/plugin-templates` |

Why: a scope is the only npm mechanism that reserves a namespace. Nobody else can publish anything under `@ngxviewbuilder/`, which closes off look-alike names next to the real ones.

Nothing else changed. Component selectors (`<ngx-view-builder-runtime>`, `<ngx-view-builder-designer>`), class names, inputs, outputs, providers and saved view JSON are all identical to 0.5.1. The upgrade is a find-and-replace on import sources:

```diff
-import { NgxViewBuilderRuntime } from 'ngx-view-builder-runtime';
+import { NgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
```

```diff
-@import 'ngx-view-builder-runtime/styles/index.css';
+@import '@ngxviewbuilder/runtime/styles/index.css';
```

The unscoped names are retired. Each one gets a final 0.6.0 release that ships no code and throws with the new name, and is then deprecated on npm. Existing 0.5.1 installs are unaffected: the designer pins the runtime at an exact version and the plugin pins `^0.5.1`, so neither resolves forward into a notice release.

Internal: build output moved from `dist/<package-name>` to `dist/ngxviewbuilder/<name>`. Directory names under `projects/` are unchanged.

### The runtime no longer installs the code editor

`NativeCodeEditor` moved from the runtime to the designer, and its dependencies went with it. Nothing in the runtime ever used the component: every consumer was a designer or plugin-templates component, so a render-only application was installing an editor it could not reach.

| Package | Was | Is |
| --- | --- | --- |
| runtime | tslib, jexl, lodash-es, prettier, codemirror, 8 × `@codemirror/*`, `@lezer/highlight` | tslib, jexl, lodash-es |
| designer | tslib, lodash-es | tslib, lodash-es, prettier, 9 × `@codemirror/*`, `@lezer/highlight` |

That is about 15 MB of packages a runtime-only install stops pulling, against 2.9 MB it still needs.

Three dependency bugs fell out of the audit:

- `@codemirror/lang-css` was imported but never declared. It resolved only because `@codemirror/lang-html` happens to depend on it, so the build worked under npm's flat layout and would have broken under pnpm or Yarn PnP. Now declared.
- `codemirror`, the meta-package, was declared and imported nowhere. Removed.
- `prettier` was declared by the runtime, which never used it, and used by the designer, which never declared it. The designer only resolved it because the runtime pulled it in. Both sides corrected.

**Breaking:** `NativeCodeEditor` is no longer exported from `@ngxviewbuilder/runtime`. It is exported from `@ngxviewbuilder/designer`, which is where its only callers already imported it from.


## 0.5.1

The designer component now matches the package it lives in.

- `<ngx-view-builder-builder>` is now `<ngx-view-builder-designer>`, and the class `NgxViewBuilderBuilder` is now `NgxViewBuilderDesigner`. After the 0.5.0 split the old name read as "builder from the designer package", which made no sense, and it left the two packages asymmetric: the runtime had `<ngx-view-builder-runtime>` while the designer did not have its own name.
- Nothing breaks. The component declares both selectors, and the old class name stays as a deprecated alias export, so templates written against 0.4.x keep rendering. New code should use the new names.

## 0.5.0

The library is now two packages instead of one.

- `ngx-view-builder-runtime` renders saved views. Forms, dashboards, tables, flows. No designer code goes into it, so an app that only renders views ships a much smaller bundle.
- `ngx-view-builder-designer` is the drag and drop editor. It takes the runtime as a peer dependency at the same version.

Why: the old package pulled the whole editor into every production build, even for apps that never opened it.

Other changes:

- The old `ng-package.builder.json` / `ng-package.runtime.json` secondary entry points are gone. Both packages are now real Angular projects in `angular.json`.
- Builder sources moved from `src/lib/core/builder/**` to `src/lib/builder/**` inside the designer.
- New build scripts: `build:ngx-view-builder-runtime` and `build:ngx-view-builder-designer`. `build:ngx-view-builder` runs both, in that order.
- The npm workflow publishes runtime first, then designer, then plugin templates.

Upgrading: replace `ngx-view-builder` with `ngx-view-builder-runtime` everywhere, and add `ngx-view-builder-designer` only where the editor is actually used.
