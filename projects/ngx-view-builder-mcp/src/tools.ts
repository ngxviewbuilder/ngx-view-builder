import { createRequire } from 'node:module';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  ClientSession,
  clientForCall,
  describeClient,
  isPairingLocked,
  MAX_PAIRED_TABS,
  pairClient,
  registerFailedPair,
  unpairClient,
} from './clients.js';
import {
  BuilderSession,
  callBuilder,
  findSession,
  normalizeKey,
  notify,
  pushListenerCount,
  notifySessionLimit,
  registerCall,
  registerDemoCall,
  demoCallsRemaining,
} from './sessions.js';
import {
  DOCS_REQUIRED,
  REQUIRED_PAGES,
  type DocsPage,
  type DocsSource,
  findPage,
  isRequired,
  loadPages,
  partText,
  partsOf,
} from './docs.js';
import { complete as completeAssist, describeRequest, forgetListener, openRequests, waitForRequest } from './assist.js';

/** How many tool calls a paired session may make before it has to wait out the window. It
 * only guards against runaway loops: a person working with an AI client never gets near it. */
const MAX_CALLS_PER_SESSION = Number(process.env['NVB_MCP_MAX_CALLS_PER_SESSION'] ?? 600);

/** The window the count above rolls over on, in ms. Defaults to one hour. */
/** Calls per window for a tab of a public demo origin. */
const DEMO_MAX_CALLS_PER_SESSION = Number(process.env['NVB_MCP_DEMO_MAX_CALLS_PER_SESSION'] ?? 150);

function maxCallsFor(session: BuilderSession): number {
  return session.demo ? DEMO_MAX_CALLS_PER_SESSION : MAX_CALLS_PER_SESSION;
}

/**
 * Calls per window for every demo tab of one address together, so a new key or a new tab
 * does not bring a fresh budget.
 */
const DEMO_MAX_CALLS_PER_ADDRESS = Number(process.env['NVB_MCP_DEMO_MAX_CALLS_PER_ADDRESS'] ?? 150);

function callsRemaining(session: BuilderSession): number {
  const ownRemaining = Math.max(0, maxCallsFor(session) - session.callCount);

  if (!session.demo || !session.address) {
    return ownRemaining;
  }

  return Math.min(
    ownRemaining,
    demoCallsRemaining(session.address, DEMO_MAX_CALLS_PER_ADDRESS, SESSION_LIMIT_WINDOW_MS),
  );
}

const SESSION_LIMIT_WINDOW_MS = Number(
  process.env['NVB_MCP_SESSION_LIMIT_WINDOW_MS'] ?? 60 * 60 * 1000,
);

/** Largest answer handed to an AI client. A whole structure can be far bigger than a
 * model's context, and silently filling it is worse than saying so. */
const CHARACTER_LIMIT = Number(process.env['NVB_MCP_CHARACTER_LIMIT'] ?? 60_000);

const WHERE_THE_KEY_IS =
  'The key is shown in the NGX View Builder designer, under Settings (gear icon) → AI access (MCP), and looks like NVB-XXXX-XXXX-XXXX.';

/**
 * Sent to the client in the initialize handshake. Most clients put it in the model's
 * context, which is what makes the model ask for the key before it tries anything else.
 */
export const SERVER_INSTRUCTIONS = [
  'This server drives a live NGX View Builder designer that a person has open in their browser.',
  'Every connection starts unpaired. Before calling any other tool, ask the user for their builder session key, then call nvb_pair with it.',
  WHERE_THE_KEY_IS,
  'After pairing, call nvb_get_instructions first: it is the contract for everything else. Change the view only through nvb_execute.',
  'Installed plugins (logic map, field documentation) are listed by nvb_list_plugins, read with nvb_read_plugin and changed with nvb_plugin_execute.',
  'Before your first change, read the documentation with nvb_read_docs: call it without arguments for the list, then read every page marked required, all of its parts. nvb_execute refuses until you have. Property names are exact, and anything not in the docs does not exist.',
  'If a call says the builder tab is not connected, ask the user to reopen or reload the builder. A new tab shows a new key: ask for it and pair again.',
  'One connection can be paired with several builder tabs. Calls go to the tab paired last; nvb_pair with the key of a tab you already hold switches to it, nvb_status lists them all.',
  'Check your own work: after a change call nvb_validate and fix every error it lists, look at the result with nvb_screenshot (desktop and mobile), and test rules with nvb_preview_interact. Do not tell the person a view is done before nvb_validate reports no errors.',
  'The person can also ask you things from inside the builder (the AI button by an expression). Those requests reach you through nvb_wait_for_request; when the person asks you to listen to the builder, call it in a loop and answer each request with nvb_reply.',
].join('\n');

const NOT_PAIRED_MESSAGE = `This connection is not paired with a builder yet. Ask the user for their builder session key, then call nvb_pair with it. ${WHERE_THE_KEY_IS}`;

interface BuilderTool {
  name: string;
  method: string;
  description: string;
  args?: Record<string, z.ZodTypeAny>;
  toParams?: (args: Record<string, unknown>) => unknown[];
  readOnly: boolean;
  /** Writes that do not touch the view (plugin data) skip the documentation gate. */
  ungated?: boolean;
  /** The builder answers with an image ({ mimeType, data, ... }), sent as image content. */
  image?: boolean;
  /** How long the builder may take, for calls that render or wait. */
  timeoutMs?: number;
}

/** One MCP tool is one method of the builder's AI API. */
const BUILDER_TOOLS: BuilderTool[] = [
  {
    name: 'nvb_get_instructions',
    method: 'getSystemInstructions',
    description:
      'The whole contract as one prompt ready block: what the API is, the working order and the rules. Read this first after pairing.',
    readOnly: true,
  },
  {
    name: 'nvb_help',
    method: 'help',
    description:
      'The machine readable command catalog: every op with its parameters and a worked example. Comes from the running builder, so it always matches the library version the user has open.',
    readOnly: true,
  },
  {
    name: 'nvb_describe_element_types',
    method: 'describeElementTypes',
    description:
      'Element types the builder can create, with the properties each one accepts. Pass a type for just that one. Call this before writing properties: guessing property names produces warnings, not errors, so a wrong guess looks like it worked.',
    args: { type: z.string().optional().describe('Single element type, e.g. "text"') },
    toParams: (args) => (args['type'] ? [args['type']] : []),
    readOnly: true,
  },
  {
    name: 'nvb_describe_templates',
    method: 'describeTemplates',
    description:
      'The template library of the open view, and which element types can host a template.',
    args: { name: z.string().optional().describe('Single template name') },
    toParams: (args) => (args['name'] ? [args['name']] : []),
    readOnly: true,
  },
  {
    name: 'nvb_get_tree',
    method: 'getTree',
    description:
      'Compact outline of pages, rows and elements. The cheap read, and the one to use before mutating.',
    readOnly: true,
  },
  {
    name: 'nvb_get_structure',
    method: 'getStructure',
    description:
      'The complete view JSON. Large: prefer nvb_get_tree unless you need the exact current state.',
    readOnly: true,
  },
  {
    name: 'nvb_get_element',
    method: 'getElement',
    description:
      'One element body by name, so you can patch it instead of overwriting fields you never read.',
    args: {
      name: z
        .string()
        .describe('Element name from the tree, or the "path" the tree gives a dynamic/object panel child (e.g. "billing.city")'),
    },
    toParams: (args) => [args['name']],
    readOnly: true,
  },
  {
    name: 'nvb_get_element_property',
    method: 'getElementProperty',
    description:
      'One property value from one element. Use when the whole element body would be large.',
    args: {
      name: z.string().describe('Element name, or a panel child\'s path such as "billing.city"'),
      property_key: z.string().describe('Property key, e.g. "label"'),
    },
    toParams: (args) => [args['name'], args['property_key']],
    readOnly: true,
  },
  {
    name: 'nvb_get_data',
    method: 'getData',
    description: 'The runtime data the open view currently holds, keyed by data path.',
    readOnly: true,
  },
  {
    name: 'nvb_get_audit_log',
    method: 'getAuditLog',
    description: 'Every command batch applied in this builder session, newest last.',
    readOnly: true,
  },
  {
    name: 'nvb_get_selection',
    method: 'getSelection',
    description:
      'The element the user has selected in the designer: name, type, label and the path commands take. Call it when the user says "this field" or "the selected element". Null when nothing is selected.',
    readOnly: true,
  },
  {
    name: 'nvb_validate',
    method: 'validate',
    description:
      'Checks the whole view and lists what loads but is wrong: columns that place an element that does not exist, elements nobody placed, expressions that do not compile or read a field that does not exist (with a "did you mean"), unlabelled inputs and nameless buttons (accessibility), validators that never run, data sources that are missing or carry a credential in the URL. Call it after every build or larger change and fix each error before saying you are done.',
    readOnly: true,
  },
  {
    name: 'nvb_screenshot',
    method: 'screenshot',
    description:
      'A PNG of the view as the Preview renders it, so you can see your own layout: misaligned fields, a row that wraps, a label cut off. Pick the device to check mobile and tablet too. Switches the builder to the Preview tab for a moment and back. Shows whatever data the Preview holds, which in the builder is normally empty or demo data. Fonts and images from other sites may render as stand-ins; the note says so.',
    args: {
      device: z.enum(['desktop', 'tablet', 'mobile']).default('desktop').describe('Width to render at'),
      page: z.union([z.string(), z.number().int().min(0)]).optional().describe('Page name or index; the first page when left out'),
    },
    toParams: (args) => [{ device: args['device'], ...(args['page'] !== undefined ? { page: args['page'] } : {}) }],
    readOnly: true,
    image: true,
    timeoutMs: 45_000,
  },
  {
    name: 'nvb_preview_interact',
    method: 'previewInteract',
    description:
      'Tests the view the way a person would, in the Preview: fill in fields, press buttons, go to a page, validate, and get back what every field looks like afterwards (visible, required, disabled, read only, errors). Use it to prove a visibleIf, requireIf or calculation works before saying so. Steps run in order, one key each: {"set": {"qty": 3, "country": "LT"}}, {"click": "addButton"}, {"page": "details"}, {"validate": true}, {"wait": 300}. Values are reported only for fields the run wrote and calculated fields. The form starts empty unless reset is false. Buttons that submit, navigate, call a data source or send a socket message are refused: the Preview talks to real servers, so the person presses those. Rules run as if a person typed, triggers included. Never type real personal data; make up test values.',
    args: {
      steps: z.array(z.record(z.string(), z.unknown())).min(1).max(50).describe('Steps in order, e.g. [{"set":{"qty":11}},{"validate":true}]'),
      reset: z.boolean().default(true).describe('Start from an empty form'),
      fields: z.array(z.string()).optional().describe('Report only these fields (names or data paths)'),
    },
    toParams: (args) => [args['steps'], { reset: args['reset'], ...(args['fields'] ? { fields: args['fields'] } : {}) }],
    readOnly: false,
    ungated: true,
    timeoutMs: 60_000,
  },
  {
    name: 'nvb_get_json_schema',
    method: 'getJsonSchema',
    description:
      'A JSON Schema of the view format, built from the element types and properties this builder knows. Save it next to view files (or set "$schema" in them) so editors and coding assistants validate *.view.json by themselves. Large.',
    readOnly: true,
  },
  {
    name: 'nvb_get_tool_schema',
    method: 'getToolSchema',
    description:
      'The open view as an AI tool definition (name, description, JSON Schema of the fields a person fills in): what runtime.api.toToolSchema() returns in the host app. Use it to show a developer how their own assistant could fill this form.',
    args: {
      name: z.string().max(64).optional().describe('Tool name, e.g. "fill_order"'),
      description: z.string().max(500).optional().describe('What the tool is for'),
    },
    toParams: (args) => [{ ...(args['name'] ? { name: args['name'] } : {}), ...(args['description'] ? { description: args['description'] } : {}) }],
    readOnly: true,
  },
  {
    name: 'nvb_list_plugins',
    method: 'listPlugins',
    description:
      'Plugins installed in the builder that keep data of their own, such as the logic map (how every field depends on the others) and the field documentation. Each entry says what it is for, what nvb_read_plugin accepts and which commands nvb_plugin_execute runs. Unavailable plugins say why.',
    readOnly: true,
  },
  {
    name: 'nvb_read_plugin',
    method: 'readPlugin',
    description:
      'What one plugin knows about the open view. "logicMap" returns every rule (visible, required, disabled, calculated, validators, events, data sources) in plain words with what each field depends on and changes; pass {"element": "name"} for one field and its whole chain. "documentation" returns the description of every field and the generated field table; pass {"format": "markdown"} for the finished table.',
    args: {
      plugin: z.string().describe('Plugin id from nvb_list_plugins, e.g. "logicMap" or "documentation"'),
      query: z.record(z.string(), z.unknown()).optional().describe('Plugin specific query, as listed by nvb_list_plugins'),
    },
    toParams: (args) => [args['plugin'], args['query'] ?? {}],
    readOnly: true,
  },
  {
    name: 'nvb_plugin_execute',
    method: 'executePlugin',
    description:
      'Runs one plugin command, e.g. documentation.setDescription to write what a field is for (stored outside the view JSON, saved for the team at once), or logicMap.show to open the logic map on a field for the person. Never use nvb_execute for plugin data.',
    args: {
      plugin: z.string().describe('Plugin id, e.g. "documentation"'),
      command: z.string().describe('Command name from nvb_list_plugins, e.g. "setDescription"'),
      args: z.record(z.string(), z.unknown()).optional().describe('Command arguments, e.g. { "element": "vatNumber", "text": "…" }'),
    },
    toParams: (args) => [args['plugin'], args['command'], args['args'] ?? {}],
    readOnly: false,
    ungated: true,
  },
  {
    name: 'nvb_execute',
    method: 'execute',
    description:
      'Apply a batch of builder commands. The only way to change anything. Works only after the required documentation pages were read with nvb_read_docs on this connection. A batch is atomic: if one command fails, none apply, and the whole batch is one undo step for the user. Get the op names from nvb_help first. Send dry_run true for anything large. Build a new view of more than about eight elements section by section, one batch per section top to bottom, all with the same group, so the person watches it come together and undo still takes the whole build back at once.',
    args: {
      commands: z
        .array(z.record(z.string(), z.unknown()))
        .min(1)
        .describe(
          'Command objects, each with an "op" field, e.g. { "op": "addElement", "type": "text" }',
        ),
      dry_run: z.boolean().default(false).describe('Validate without committing'),
      group: z
        .string()
        .max(80)
        .optional()
        .describe('One name for every batch of a build sent in sections, e.g. "build-contact-form": they undo as one step'),
      return_tree: z.boolean().default(true).describe('Include the resulting outline'),
      return_structure: z
        .boolean()
        .default(false)
        .describe('Include the resulting view JSON. Large, use only when the tree is not enough'),
    },
    toParams: (args) => [
      args['commands'],
      {
        dryRun: args['dry_run'],
        group: args['group'],
        returnTree: args['return_tree'],
        returnStructure: args['return_structure'],
      },
    ],
    readOnly: false,
  },
];

function toResult(payload: unknown, isError = false) {
  let text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);

  if (text.length > CHARACTER_LIMIT) {
    text = `${text.slice(0, CHARACTER_LIMIT)}\n\n[truncated, ask for a narrower slice: nvb_get_tree instead of nvb_get_structure, or nvb_get_element for one element]`;
  }

  return { content: [{ type: 'text' as const, text }], isError };
}

/** An image answer from the builder as MCP image content, the rest of it as text. */
function toImageResult(payload: unknown) {
  const record = (payload ?? {}) as Record<string, unknown>;
  const data = typeof record['data'] === 'string' ? record['data'] : '';
  const mimeType = typeof record['mimeType'] === 'string' ? record['mimeType'] : 'image/png';

  if (!data) {
    return toResult({ error: 'The builder sent no image.' }, true);
  }

  const { data: _data, ...rest } = record;

  return {
    content: [
      { type: 'image' as const, data, mimeType },
      { type: 'text' as const, text: JSON.stringify(rest) },
    ],
    isError: false,
  };
}

/**
 * Clients other than Claude Code cannot be woken by the builder: a request the person
 * sent waits until the AI next asks. Any tool answer is a chance to say so, so an AI
 * that is busy in the builder anyway picks the request up without being told.
 */
function withWaitingRequests<T extends { content: { type: string }[] }>(result: T, key: string): T {
  const waiting = openRequests(key);

  if (!waiting.length) {
    return result;
  }

  return {
    ...result,
    content: [
      ...result.content,
      {
        type: 'text' as const,
        text: `The person is waiting for you: ${waiting.length} request${waiting.length === 1 ? '' : 's'} from the builder (Ask AI). Call nvb_get_requests, answer each with nvb_reply, then carry on.`,
      },
    ],
  };
}

function describeBuilder(session: BuilderSession): string {
  const parts = [session.client.app, session.client.page].filter(Boolean);

  return parts.length ? parts.join(' / ') : 'the builder tab';
}

/** Every tab a connection holds, so the model can tell them apart and switch between them. */
function describeTabs(client: ClientSession): { key: string; builder: string | null; open: boolean; active: boolean }[] {
  return [...client.pairedKeys].map((key) => {
    const session = findSession(key);

    return {
      key,
      builder: session ? describeBuilder(session) : null,
      open: Boolean(session),
      active: key === client.pairedKey,
    };
  });
}

/** Why a call has no tab to go to: never paired, or the active tab let go of it. */
function notPairedMessage(client: ClientSession): string {
  if (!client.pairedKeys.size) {
    return NOT_PAIRED_MESSAGE;
  }

  const keys = [...client.pairedKeys].join(', ');

  return `The builder tab you were working in is no longer paired with this connection. You still hold ${keys}: call nvb_pair with one of them to carry on there, or ask the user for the key of the tab they mean.`;
}

/** The version AI clients see in the handshake, read from package.json beside dist/. */
const SERVER_VERSION = (createRequire(import.meta.url)('../package.json') as { version: string }).version;

/** What every tool handler gets besides its arguments; only the request _meta is read. */
interface CallExtra {
  _meta?: Record<string, unknown>;
}

/**
 * The server for one AI client connection. Built once per MCP session. Each tool works
 * with the pairing state clientForCall picks: the MCP session's own, or for clients that
 * open a new MCP session per call, the conversation's.
 */
export function createMcpServer(connection: ClientSession): McpServer {
  const clientOf = (extra: CallExtra | undefined): ClientSession => clientForCall(connection, extra?._meta);

  const server = new McpServer(
    { name: 'ngx-view-builder-mcp', version: SERVER_VERSION },
    {
      instructions: SERVER_INSTRUCTIONS,
      // Claude Code started with channels enabled takes pushed messages from servers that
      // declare this, which is how a request from the builder can wake it.
      capabilities: { experimental: { 'claude/channel': {} } },
    },
  );

  connection.channel = (content, meta) => {
    void server.server
      .notification({ method: 'notifications/claude/channel', params: { content, meta } })
      .catch(() => undefined);
  };

  // The client introduces itself in the handshake; the builder shows that name, so the
  // person at the keyboard can see who just got access.
  server.server.oninitialized = () => {
    const info = server.server.getClientVersion();

    connection.clientName = info?.name ?? null;
    connection.clientVersion = info?.version ?? null;

    // Pre-paired through the x-nvb-session-key header: the tab still deserves to know who is in.
    const session = connection.pairedKey ? findSession(connection.pairedKey) : undefined;

    if (session) {
      notify(session, { type: 'paired', client: describeClient(connection) });
    }
  };

  server.registerTool(
    'nvb_pair',
    {
      description: `Pair this connection with the user's open builder tab. Call this before any other tool, with the session key the user gives you. ${WHERE_THE_KEY_IS} If you do not have the key yet, ask the user for it; never guess one.`,
      inputSchema: {
        session_key: z.string().min(4).describe('The key the user read off their builder'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args, extra) => {
      const client = clientOf(extra);

      if (isPairingLocked(client)) {
        return toResult(
          { error: 'Too many wrong keys on this connection. Wait 15 minutes, then try again.' },
          true,
        );
      }

      const key = normalizeKey(args.session_key);
      const session = findSession(key);

      if (!session) {
        registerFailedPair(client);

        return toResult(
          {
            error: `No open builder tab has the key "${key}". Ask the user to check it: the builder must be open, and the key changes when they open a new tab or press "New key". ${WHERE_THE_KEY_IS}`,
          },
          true,
        );
      }

      // The tabs paired before stay paired: a person with two builders open and one AI
      // chat keeps both. This one becomes the tab the calls go to.
      const alreadyHeld = client.pairedKeys.has(session.key);

      if (!alreadyHeld && client.pairedKeys.size >= MAX_PAIRED_TABS) {
        return toResult(
          {
            error: `This connection already holds ${MAX_PAIRED_TABS} builder tabs. Call nvb_unpair with the key of one you no longer need, then pair again.`,
            tabs: describeTabs(client),
          },
          true,
        );
      }

      pairClient(client, session.key);

      if (!alreadyHeld) {
        notify(session, { type: 'paired', client: describeClient(client) });
      }

      return toResult({
        paired: true,
        builder: describeBuilder(session),
        ...(client.pairedKeys.size > 1 ? { tabs: describeTabs(client) } : {}),
        next: 'Call nvb_get_instructions now: it is the contract for every other tool. Then read the required documentation with nvb_read_docs (nvb_execute refuses until you have), and nvb_describe_element_types before writing properties.',
      });
    },
  );

  server.registerTool(
    'nvb_status',
    {
      description:
        'Whether this connection is paired, whether the builder tab the calls go to is open right now, and every tab it holds. Does not count against the call limit.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async (_args, extra) => {
      const client = clientOf(extra);

      if (!client.pairedKey) {
        return toResult({
          paired: false,
          message: notPairedMessage(client),
          ...(client.pairedKeys.size ? { tabs: describeTabs(client) } : {}),
        });
      }

      const session = findSession(client.pairedKey);

      return withWaitingRequests(toResult({
        paired: true,
        builderConnected: Boolean(session),
        builder: session ? describeBuilder(session) : null,
        callsRemaining: session ? callsRemaining(session) : null,
        ...(client.pairedKeys.size > 1 ? { tabs: describeTabs(client) } : {}),
      }), client.pairedKey);
    },
  );

  server.registerTool(
    'nvb_unpair',
    {
      description:
        'Disconnect this connection from builder tabs. With session_key, from that tab only; without it, from every tab. Use when the user asks you to stop. To move to another tab you hold, call nvb_pair with its key instead.',
      inputSchema: {
        session_key: z.string().min(4).optional().describe('The key of the one tab to let go of'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args, extra) => {
      const client = clientOf(extra);
      const keys = args.session_key ? [normalizeKey(args.session_key)] : [...client.pairedKeys];

      keys.forEach((key) => {
        if (!client.pairedKeys.has(key)) {
          return;
        }

        unpairClient(client, key);
        forgetListener(key, client.id);

        const session = findSession(key);

        if (session) {
          notify(session, { type: 'unpaired', client: describeClient(client) });
        }
      });

      return toResult(
        client.pairedKeys.size
          ? { paired: Boolean(client.pairedKey), tabs: describeTabs(client) }
          : { paired: false },
      );
    },
  );

  server.registerTool(
    'nvb_read_docs',
    {
      description:
        'Read the NGX View Builder documentation for AI agents, page by page. Without arguments it lists the pages and says which are required reading and which you have read. With `page` (a title, or the last part of its URL) it returns that page; long pages come in parts, ask for each `part` in turn. Read every required page, all parts, before your first nvb_execute. Does not need pairing and does not count against the call limit.',
      inputSchema: {
        page: z.string().optional().describe('Page title or URL slug, e.g. "AI: Common mistakes and anti-patterns" or "common-mistakes"'),
        part: z.number().int().min(1).default(1).describe('Which part of a long page, starting at 1'),
        source: z
          .enum(['authoring', 'full'])
          .default('authoring')
          .describe('"authoring": the AI reference for building views (default). "full": the whole site, for host integration, theming and plugins'),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args, extra) => {
      const client = clientOf(extra);
      let pages: DocsPage[];

      try {
        pages = await loadPages(args.source as DocsSource);
      } catch (error) {
        return toResult({ error: error instanceof Error ? error.message : String(error) }, true);
      }

      if (!args.page) {
        return toResult({
          howToRead: 'Call nvb_read_docs with page set to a title below, and part 1, 2, ... while parts remain. Required pages must all be read before nvb_execute works.',
          source: args.source,
          pages: pages.map((p) => ({
            title: p.title,
            parts: partsOf(p),
            required: args.source === 'authoring' && isRequired(p.title),
            read: unreadParts(client, p).length === 0,
          })),
          stillRequired: args.source === 'authoring' ? missingRequired(client, pages) : undefined,
        });
      }

      const page = findPage(pages, args.page);

      if (!page) {
        return toResult({ error: `No page matches "${args.page}". Call nvb_read_docs without arguments for the list.` }, true);
      }

      const total = partsOf(page);
      const part = Math.min(args.part, total);

      client.docsRead.add(`${page.title}#${part}`);

      const unread = unreadParts(client, page);
      const footer =
        unread.length > 0
          ? `\n\n[Part ${part} of ${total}. Next: nvb_read_docs with page "${page.title}" and part ${unread[0]}.]`
          : `\n\n[End of "${page.title}".${args.source === 'authoring' ? ` Still required: ${missingRequired(client, pages).join(', ') || 'nothing, nvb_execute is open'}.` : ''}]`;

      return toResult(`# ${page.title}${total > 1 ? ` (part ${part} of ${total})` : ''}\nSource: ${page.url}\n\n${partText(page, part)}${footer}`);
    },
  );

  function unreadParts(client: ClientSession, page: DocsPage): number[] {
    const out: number[] = [];

    for (let i = 1; i <= partsOf(page); i++) {
      if (!client.docsRead.has(`${page.title}#${i}`)) {
        out.push(i);
      }
    }

    return out;
  }

  function missingRequired(client: ClientSession, pages: DocsPage[]): string[] {
    return pages.filter((p) => isRequired(p.title) && unreadParts(client, p).length > 0).map((p) => p.title);
  }

  /** Null when the connection may write, otherwise the error telling the model what to read. */
  async function docsGate(client: ClientSession): Promise<string | null> {
    if (!DOCS_REQUIRED) {
      return null;
    }

    let pages: DocsPage[];

    try {
      pages = await loadPages('authoring');
    } catch {
      // No docs to read means nothing to require; the change is let through.
      return null;
    }

    const missing = missingRequired(client, pages);

    return missing.length === 0
      ? null
      : `Read the documentation first. Call nvb_read_docs for each of these pages, every part: ${missing.join(', ')}. Then send this batch again. (${REQUIRED_PAGES.length} pages are required once per connection, so the view is built from the real property names.)`;
  }

  server.registerTool(
    'nvb_wait_for_request',
    {
      description:
        'Waits for the person to ask you something from inside the builder, such as the AI button by an expression ("show this field when the total is over 1000"), and returns the request with what to do and how to answer. Returns request: null when nothing came in time; then call it again. Call it in a loop when the person asks you to listen to the builder, and answer each request with nvb_reply before waiting again. Does not count against the call limit.',
      inputSchema: {
        timeout_seconds: z.number().int().min(5).max(55).default(45).describe('How long to wait before returning empty'),
      },
      annotations: { readOnlyHint: true },
    },
    async (args, extra) => {
      const client = clientOf(extra);

      if (!client.pairedKey) {
        return toResult({ error: notPairedMessage(client) }, true);
      }

      const key = client.pairedKey;
      const session = findSession(key);

      if (!session) {
        return toResult({ error: 'The builder tab is not open right now. Ask the user to open or reload it.' }, true);
      }

      const wait = waitForRequest(key, client.id, args.timeout_seconds * 1000, (extra as { signal?: AbortSignal } | undefined)?.signal);

      pushListenerCount(session);

      const request = await wait;
      const current = findSession(key);

      if (current) {
        pushListenerCount(current);
      }

      if (!request) {
        return toResult({ request: null, next: 'Nothing yet. Call nvb_wait_for_request again to keep listening, unless the person asked you to stop.' });
      }

      return toResult(describeRequest(request));
    },
  );

  server.registerTool(
    'nvb_reply',
    {
      description:
        'Answers a request the person sent from the builder (from nvb_wait_for_request or a channel message). For an expression request send expression and a one or two sentence explanation in the person\'s language; for an explanation request send explanation only. The builder checks the expression before the person sees it: accepted: false comes with the reason, so fix it and call nvb_reply again. The person still decides whether to use it.',
      inputSchema: {
        request_id: z.string().min(4).max(64).describe('The id from the request'),
        expression: z.string().max(4000).optional().describe('The finished expression, e.g. "{total} > 1000 && {customerType} != \'vip\'"'),
        explanation: z.string().max(1000).optional().describe('What it does, in plain words'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args, extra) => {
      const client = clientOf(extra);

      if (!client.pairedKey) {
        return toResult({ error: notPairedMessage(client) }, true);
      }

      const session = findSession(client.pairedKey);

      if (!session) {
        return toResult({ error: 'The builder tab is not open right now. The request was lost with it.' }, true);
      }

      try {
        const verdict = (await callBuilder(
          session,
          'answerAssist',
          [args.request_id, { ...(args.expression !== undefined ? { expression: args.expression } : {}), ...(args.explanation !== undefined ? { explanation: args.explanation } : {}) }],
          describeClient(client),
        )) as { accepted?: boolean };

        if (verdict?.accepted) {
          completeAssist(session.key, args.request_id);
        }

        return toResult(verdict?.accepted ? { ...verdict, next: 'Shown to the person. Call nvb_wait_for_request to keep listening.' } : verdict, !verdict?.accepted);
      } catch (error) {
        return toResult({ error: error instanceof Error ? error.message : String(error) }, true);
      }
    },
  );

  server.registerTool(
    'nvb_get_requests',
    {
      description:
        'Requests from the builder still waiting for an answer, without waiting. Use it after a channel message woke you, or to see whether anything is pending. Does not count against the call limit.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async (_args, extra) => {
      const client = clientOf(extra);

      if (!client.pairedKey) {
        return toResult({ error: notPairedMessage(client) }, true);
      }

      return toResult({ requests: openRequests(client.pairedKey).map(describeRequest) });
    },
  );

  registerPrompts(server);

  for (const tool of BUILDER_TOOLS) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.args ?? {},
        annotations: { readOnlyHint: tool.readOnly, destructiveHint: !tool.readOnly && !tool.ungated },
      },
      async (args: Record<string, unknown>, extra: CallExtra) => {
        const client = clientOf(extra);

        if (!client.pairedKey) {
          return toResult({ error: notPairedMessage(client) }, true);
        }

        const session = findSession(client.pairedKey);

        if (!session) {
          return toResult(
            {
              error:
                'The builder tab this connection is paired with is not open right now. Ask the user to open or reload the builder. If it opens as a new tab with a new key, ask for that key and call nvb_pair again.',
            },
            true,
          );
        }

        if (!tool.readOnly && !tool.ungated) {
          const gate = await docsGate(client);

          if (gate) {
            return toResult({ error: gate }, true);
          }
        }

        // A demo tab spends the budget of its address first; see registerDemoCall.
        const demoLimit =
          session.demo && session.address
            ? registerDemoCall(session.address, DEMO_MAX_CALLS_PER_ADDRESS, SESSION_LIMIT_WINDOW_MS)
            : null;
        const maxCalls = demoLimit && !demoLimit.allowed ? DEMO_MAX_CALLS_PER_ADDRESS : maxCallsFor(session);
        const limit =
          demoLimit && !demoLimit.allowed
            ? demoLimit
            : registerCall(session, maxCalls, SESSION_LIMIT_WINDOW_MS);

        if (!limit.allowed) {
          notifySessionLimit(session, maxCalls, limit.resetInMs);

          return toResult(
            {
              error: `Session call limit reached (${maxCalls} calls per ${Math.round(SESSION_LIMIT_WINDOW_MS / 60_000)} min). Resets in about ${Math.ceil(limit.resetInMs / 60_000)} min.`,
            },
            true,
          );
        }

        try {
          const params = tool.toParams ? tool.toParams(args ?? {}) : [];

          const answer = await callBuilder(session, tool.method, params, describeClient(client), tool.timeoutMs);

          return withWaitingRequests(tool.image ? toImageResult(answer) : toResult(answer), session.key);
        } catch (error) {
          return toResult({ error: error instanceof Error ? error.message : String(error) }, true);
        }
      },
    );
  }

  return server;
}

/**
 * Prompts show up as slash commands in clients that support them, so a person does not
 * have to know what to type to get the common jobs done well.
 */
function registerPrompts(server: McpServer): void {
  const pairFirst =
    'If this connection is not paired yet, ask me for the builder session key first (Settings, AI access) and call nvb_pair.';

  server.registerPrompt(
    'nvb-listen',
    {
      title: 'Listen to the builder',
      description: 'Answer the questions I send from the builder (the AI button by an expression) until I say stop.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${pairFirst} Then listen to my builder: call nvb_wait_for_request in a loop. For every request, do what it says and answer with nvb_reply; if the builder refuses the answer, fix it and reply again. Keep going until I tell you to stop. Do not change the view itself unless a request asks for it.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'nvb-check',
    {
      title: 'Check and fix the view',
      description: 'Validate the open view, look at it on desktop and mobile, fix what is wrong.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${pairFirst} Check the view open in my builder. Call nvb_validate and nvb_screenshot for desktop and mobile. List what is wrong in plain words, grouped by severity. Then fix the errors with nvb_execute (read the required docs first), run nvb_validate again and show me the screenshots after. Ask before changing anything that is a design decision rather than a mistake.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'nvb-build',
    {
      title: 'Build a view',
      description: 'Build a form or page from a description, then test it.',
      argsSchema: { what: z.string().describe('What to build, e.g. "a support ticket form with priority and attachments"') },
    },
    ({ what }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${pairFirst} Build this in my builder: ${what}\nRead nvb_get_instructions and the required docs first. Build section by section with one group name so I can undo it in one step. When done, run nvb_validate and fix every error, check nvb_screenshot on desktop and mobile, and prove each rule with nvb_preview_interact using made-up values. Then tell me briefly what you built and what you assumed.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'nvb-translate',
    {
      title: 'Translate the view',
      description: 'Add a language to the open view and translate every text.',
      argsSchema: { language: z.string().describe('Language code, e.g. "lt" or "de"') },
    },
    ({ language }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${pairFirst} Add the language "${language}" to the view in my builder and translate every label, placeholder, option and message into it, keeping the meaning and tone. Use the localization commands from nvb_help; do not change the default language's texts. Run nvb_validate after.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'nvb-a11y',
    {
      title: 'Fix accessibility',
      description: 'Find and fix what keeps the view from working with a screen reader or keyboard.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${pairFirst} Make the view in my builder accessible (WCAG 2.2 AA). Run nvb_validate and fix every a11y issue it lists: labels, button names, alternative text, duplicate labels. Check that errors and required fields are clear from the text alone, not only colour. Show me what you changed.`,
          },
        },
      ],
    }),
  );
}
