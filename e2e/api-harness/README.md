# API harness

End-to-end checks of the published surface, run against a clean Angular app that installs the
packages built from this repo. Every check drives a real headless Chrome over CDP (real mouse
clicks and typing) and asserts on the DOM, not only on the API's own return values.

## Setup

```bash
./setup-app.sh          # creates the clean app in ~/.cache/nvb-api-harness (once); APP=/path overrides it
./cycle.sh libs         # builds the three libraries, installs dist into the app, builds it,
                        # starts the static server (4421) and headless Chrome (9333)
./cycle.sh              # same without rebuilding the libraries
```

## Running

```bash
./runall.sh                                 # everything below
./groups.sh runtime api.js inner <groups>   # runtime API through the runtime's own instance
./groups.sh runtime api.js root <groups>    # the same through the root service a host injects
./t.sh runtime events.js "" inner fails     # triggers and action types
./t.sh standalone standalone.js "" inner    # <nvb-scope> / <nvb-element>
./t.sh validator validator.js "" inner      # <ngx-view-builder-validator> and the global API
./tb.sh [group,group] [fails]               # the designer
./tf.sh [fails]                             # the designer starting empty, a view loaded after start
```

Groups of `api.js` are listed in `groups.env`; each runs in a fresh page. `fails` prints only
the checks that did not pass.

## Files

| File | What it is |
| --- | --- |
| `app-src/` | The app's sources: runtime, builder, standalone and validator pages, a custom element, extensions registered with `provideNgxViewBuilderExtensions` |
| `mkfull.mjs` | Generates `public/full.json`, one view with every trigger, action type and extension point |
| `run.mjs` | CDP driver: opens a page, runs a suite in it, prints the result and console warnings |
| `suites/_helpers.js` | `t()`, `ok()`, shadow-DOM aware queries, real click/type/key helpers |
| `suites/_builder.js` | Designer helpers: property search, switches, canvas lookups |
