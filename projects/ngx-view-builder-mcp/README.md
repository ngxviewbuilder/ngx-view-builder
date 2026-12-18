# ngx-view-builder-mcp

> **Demo.** It works end to end and is meant for trying the AI integration, not for
> production use. Tool signatures and the socket protocol may change without warning.

An MCP server that lets an AI client drive a live NGX View Builder session in the browser.

## How it works

```
AI client  --HTTP/MCP-->  this server  --WebSocket-->  browser (ngx-view-builder)
```

The browser **dials out**, so nothing has to listen on the user's machine.

The server is a **router, not an implementation**. It does not know what a command means: it
takes a method name with parameters, forwards them over the socket and returns whatever
comes back. All the command semantics (`addElement`, validation, atomic batches) live in the
library. A new element or a new command in the library therefore needs no release here.

## Pairing

1. The builder generates a session key (`NVB-XXXX-XXXX-XXXX`) and shows it under
   Settings → AI access (MCP), next to the server URL.
2. The person adds the server URL, `https://<host>/mcp`, to their AI client once. There is
   no key in it, so one connector serves every builder tab.
3. The AI client connects unpaired. The server's instructions, and every tool until then,
   tell the model to ask for the session key.
4. The person gives the key in the chat. The model calls `nvb_pair`, the builder shows
   "AI client connected", and from then on every tool on that connection goes to that tab.

A key is valid for 24 hours (`NVB_MCP_KEY_TTL_MS`). The builder replaces it on its own when
it runs out, and the server refuses a stale one with close code `4002`.

The pairing lives on the MCP session (`Mcp-Session-Id`) and points at the key, not at the
socket, so reloading the builder tab does not break it. **New key** in the builder revokes
every pairing at once. Ten wrong keys lock `nvb_pair` on that connection for 15 minutes. Opening a new connection
does give a client ten more tries, which is no help: a key carries 60 bits and changes every
day. AI clients are not limited by address, because hosted ones (claude.ai, ChatGPT) reach
the server from their provider's machines, and thousands of unrelated people share those
addresses. When the server holds `NVB_MCP_MAX_CONNECTIONS` sessions, a new one pushes out the
unpaired session idle the longest, so a flood of empty sessions never ends a pairing.

Keys are forgiving to type: case, spaces and missing dashes do not matter, and `O`, `I` and
`L` read as `0`, `1`, `1`.

A host whose backend issues keys itself passes `mcp: { url, sessionKey }` to the builder
and can wire the AI client with an `x-nvb-session-key` header. Such a connection starts
paired when a builder tab already holds that key; otherwise it starts unpaired, the header
counts as one wrong key, and `nvb_pair` works as usual (so a made-up key cannot reserve a
session slot). The key is never taken from the URL (`?key=`), where it would end up in proxy logs.
Host keys are 16 to 128 characters of `A-Z a-z 0-9 . _ ~ -`; make them random, at least 128
bits. Keys in the 0.1 format (`NVB-` and eight hex digits) are refused, and a builder that
still has one draws a new key on its own.

## Limits

Every builder pairs; there is no account and no key beyond the pairing key. The builder
sends a `deviceId` it keeps in `localStorage`, so a reload or a duplicated tab may take over
its own pairing key while a tab in another browser may not.

Origins in `NVB_MCP_DEMO_ORIGINS` (a public demo) get smaller limits. Their tabs share one
pool of `NVB_MCP_DEMO_MAX_TABS` (30), get `NVB_MCP_DEMO_MAX_CALLS_PER_SESSION` calls per
window (150) and a pairing key that lasts `NVB_MCP_DEMO_KEY_TTL_MS` (2 hours). The demo
rests on the `Origin` header, which a script outside a browser can set to anything, so it
is kept small on purpose: `NVB_MCP_DEMO_MAX_TABS_PER_IP` (5) tabs per address. A demo tab
that finds no room gets `refused { message }` and close code `4004`, and the builder asks
again every minute.

The call budget of demo tabs is counted per address as well, `NVB_MCP_DEMO_MAX_CALLS_PER_ADDRESS`
(150 per window for all demo tabs of one address together). A new key or a new tab is a new
session, so counting per session alone let anyone start over by pressing New key.
`npm run build && npm run smoke:demo` checks that a new key brings no fresh budget.

Builder tabs come from people's own networks, so they are limited per address, generously:
`NVB_MCP_MAX_SOCKETS_PER_IP` (500), enough for an office behind one address.

## Files

| File | What it does |
| --- | --- |
| [src/sessions.ts](src/sessions.ts) | builder tabs: keys, the socket, one RPC over it |
| [src/clients.ts](src/clients.ts) | AI connections and what they are paired to |
| [src/tools.ts](src/tools.ts) | MCP tools: pairing, then one tool per builder method |
| [src/limits.ts](src/limits.ts) | limits per client address |
| [src/index.ts](src/index.ts) | express, MCP sessions and WebSocket wiring |

`callBuilder()` sends `{type:'rpc', id, method, params}` to the browser, the browser answers
`{type:'rpc_result', id, ok, result}`, and `settle()` matches that answer with the waiting
promise.

## Running it

```bash
npm install
npm run build
npm start
```

To check it without a browser, this fakes a builder tab and walks pairing, a call, a tab
reload and a revoke:

```bash
npm run smoke
```

Start the server first, then run the smoke test in a second terminal.

The [Dockerfile](Dockerfile) builds the image the hosted server runs.

## Connecting the builder

The person can press **Connect** under
Settings → AI access (MCP): that dials the hosted server, `wss://mcp.ngxviewbuilder.io/bridge`.
A host that runs its own server passes its URL:

```ts
builderSettings = {
  mcp: {
    url: 'ws://localhost:3200/bridge',
    // Optional: shown to the AI client after pairing, to tell tabs apart.
    client: { app: 'My app', page: 'Order form' },
  },
};
```

## Tools

| Tool | What it does |
| --- | --- |
| `nvb_pair` | pair this connection with the tab whose key the user gave; the tabs paired before stay paired, and the calls go to this one |
| `nvb_status` | paired or not, tab open or not, calls left, every tab the connection holds |
| `nvb_unpair` | let go of one tab (`session_key`) or of all of them |
| `nvb_get_selection` | the element the person has selected in the designer |
| `nvb_get_instructions`, `nvb_help`, `nvb_describe_element_types`, `nvb_describe_templates`, `nvb_get_tree`, `nvb_get_structure`, `nvb_get_element`, `nvb_get_element_property`, `nvb_get_data`, `nvb_get_audit_log` | reads |
| `nvb_execute` | the only write to the view: an atomic batch of builder commands |
| `nvb_list_plugins`, `nvb_read_plugin` | plugins with data of their own: the logic map (every rule and what depends on what) and the field documentation |
| `nvb_plugin_execute` | a plugin command, e.g. `documentation` → `setDescription`; changes plugin data, never the view |
| `nvb_read_docs` | the AI documentation, page by page (needs no pairing) |
| `nvb_validate` | checks the whole view: missing or unplaced elements, expressions that do not compile or read unknown fields, unlabelled inputs, broken data source links, credentials in URLs |
| `nvb_screenshot` | a PNG of the Preview at `desktop`, `tablet` or `mobile` width, sent as image content |
| `nvb_preview_interact` | fills in, clicks, changes page and validates in the Preview, then reports every field's state |
| `nvb_get_json_schema`, `nvb_get_tool_schema` | the JSON Schema of the view format; the open view as an AI tool definition |
| `nvb_wait_for_request`, `nvb_reply`, `nvb_get_requests` | requests the person sends from the builder (the Ask AI button by an expression), and the answers |

## Prompts

`nvb-listen` (answer the builder's requests until told to stop), `nvb-check` (validate,
screenshot, fix), `nvb-build` (build from a description and test it), `nvb-translate`
(add a language) and `nvb-a11y` (fix accessibility). Clients that support prompts show
them as slash commands.

## Requests from the builder

The person can ask from inside the builder: by an expression they press Ask AI, write
what the rule should do in their own words, and get the expression back. MCP has no way
for a server to start a turn in a chat, so a request reaches the AI in one of two ways:

- **`nvb_wait_for_request`**, which works with every client: the AI waits (up to 55 s,
  then calls again) and gets each request as it comes. The prompt `nvb-listen` starts it.
- **A Claude Code channel**: the server declares `experimental["claude/channel"]` and
  sends each request as `notifications/claude/channel` to the clients paired with the
  tab. Claude Code started with channels enabled receives it in the session at once.

The AI answers with `nvb_reply`. The builder checks the answer before the person sees
it (the expression compiles, it reads only fields the view has) and returns the verdict,
so a wrong answer is corrected in the same turn. The tab is told how many AI clients
listen, and says so when nobody does. Requests carry the person's words and the names,
types, labels and option values of the fields, never form data; they stay in memory for
at most five minutes and are never logged. `npm run smoke:assist` covers the flow.

## Documentation first

The server fetches the published AI reference (`llms-authoring.txt`, and `llms-full.txt`
on request) and serves it through `nvb_read_docs`, page by page and in parts of at most
40 000 characters, so clients that cannot open a URL still get it. `nvb_execute` refuses
until the connection has read every required page (command API, generation contract,
layout model, authoring rules, element rules, properties reference, common mistakes,
good practices; about 130 000 characters), once per MCP session. If the docs cannot be fetched at all,
the gate lets the change through rather than blocking work. `npm run build && node
scripts/docs-smoke.mjs` checks it.

## Configuration

| Variable | Default | What it does |
| --- | --- | --- |
| `NVB_MCP_PORT` | 3200 | port |
| `NVB_MCP_ALLOWED_ORIGINS` | empty | origins allowed to open the bridge |
| `NVB_MCP_MAX_CALLS_PER_SESSION` | 600 | builder tool calls per window, per tab |
| `NVB_MCP_SESSION_LIMIT_WINDOW_MS` | 3600000 | the window for the count above |
| `NVB_MCP_CHARACTER_LIMIT` | 60000 | longest tool answer before it is truncated |
| `NVB_MCP_CLIENT_IDLE_TIMEOUT_MS` | 43200000 | an unused MCP session is closed after this |
| `NVB_MCP_KEY_TTL_MS` | 86400000 | how long a pairing key is valid |
| `NVB_MCP_DEMO_ORIGINS` | empty | public demo origins, with the smaller demo limits (comma separated) |
| `NVB_MCP_DEMO_MAX_TABS` | 30 | demo tabs connected at once |
| `NVB_MCP_DEMO_MAX_CALLS_PER_SESSION` | 150 | calls per window for a demo tab |
| `NVB_MCP_DEMO_MAX_CALLS_PER_ADDRESS` | 150 | calls per window for all demo tabs of one address |
| `NVB_MCP_DEMO_KEY_TTL_MS` | 7200000 | how long a demo tab's pairing key is valid |
| `NVB_MCP_TRUST_PROXY` | loopback, linklocal, uniquelocal | proxies trusted to name the client address in `X-Forwarded-For` (express `trust proxy`) |
| `NVB_MCP_ALLOWED_HOSTS` | empty | `Host` values `/mcp` answers to; set it to turn on DNS rebinding protection |
| `NVB_MCP_MAX_CONNECTIONS` | 5000 | open MCP sessions in total; past it the idlest unpaired one is closed |
| `NVB_MCP_HELLOS_PER_IP_PER_MINUTE` | 120 | hello frames one address may send per minute, so a socket reconnecting in a loop with made-up keys is slowed down |
| `NVB_MCP_MAX_CONNECTIONS_PER_IP` | 0 (off) | open MCP sessions per address; only for AI clients on people's own machines |
| `NVB_MCP_NEW_SESSIONS_PER_IP_PER_MINUTE` | 0 (off) | new MCP sessions per address per minute |
| `NVB_MCP_MAX_FAILED_PAIRS_PER_IP` | 0 (off) | wrong keys per address per 15 minutes |
| `NVB_MCP_UNPAIRED_IDLE_TIMEOUT_MS` | 900000 | an MCP session that never paired is closed after this |
| `NVB_MCP_MAX_SOCKETS` | 10000 | builder tabs connected in total |
| `NVB_MCP_MAX_SOCKETS_PER_IP` | 500 | builder tabs connected per address |
| `NVB_MCP_HELLO_TIMEOUT_MS` | 15000 | a tab that does not say hello by then is closed |
| `NVB_MCP_DEMO_MAX_TABS_PER_IP` | 5 | demo tabs per address |
| `NVB_MCP_DOCS_URL` | ngxviewbuilder.io/llms-authoring.txt | the AI reference `nvb_read_docs` serves |
| `NVB_MCP_DOCS_FULL_URL` | ngxviewbuilder.io/llms-full.txt | the whole site, for `source: "full"` |
| `NVB_MCP_REQUIRE_DOCS` | on | `off` lets `nvb_execute` work without reading the docs first |

## Socket protocol

| Frame | Direction | Meaning |
| --- | --- | --- |
| `hello { sessionKey, deviceId?, client?, protocol: 3 }` | tab → server | register under this key |
| `welcome { key, sessionId, protocol }` | server → tab | the key the server settled on |
| `paired { client, restored? }` / `unpaired { client }` | server → tab | who has access now |
| `revoke` | tab → server | drop every pairing to this key |
| `rpc` / `rpc_result` | both ways | one method call and its answer |
| `refused { message }` | server → tab | why there is no room for the tab right now |
| `toast` | server → tab | a message for the person at the keyboard |

Close code `4001` means another tab took over the key and `4002` that the key was malformed
or expired; the builder answers both with a fresh key. `4004` means there is no room right
now (the builder tries again in a minute) and `1013` that the tab never said hello.

## What it keeps

Nothing of the views or data that pass through: a tool call goes down the socket, the
answer comes back, and neither is read, stored or logged. In memory it holds the open
tabs and their keys, which AI connection is paired where and call counts. The log records
connection events with a shortened key (`NVB-…TWN5`), never a whole key.

## What is deliberately missing

- **Authentication beyond the keys.** Anyone who can reach `/bridge` can open a session.
  A self-hosted server sets `NVB_MCP_ALLOWED_ORIGINS` to its own apps at the very least.
- **Persistence.** Pairings live in memory; a server restart means pairing again.

## Source and issues

https://github.com/ngxviewbuilder/ngx-view-builder. Bugs and ideas go to its [issues](https://github.com/ngxviewbuilder/ngx-view-builder/issues).

## License

[MIT](LICENSE.md), copyright (c) 2026 Heyde Labs, MB.
