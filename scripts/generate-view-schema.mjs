// Writes the JSON Schema of the view format from the builder's own element catalog, so
// the published schema always lists exactly the types and properties of this version.
//
//   npx ng serve dev-app --port 4399           (first terminal, any port)
//   node scripts/generate-view-schema.mjs [http://localhost:4399]
//
// Opens the dev-app builder in headless Chrome, asks the AI API for getJsonSchema() and
// writes projects/ngx-view-builder-runtime/schema/view.schema.json. Needs a dev build
// (the `ng` debugging global) and google-chrome on the PATH, or CHROME=/path/to/chrome.

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appUrl = (process.argv[2] ?? 'http://localhost:4399').replace(/\/$/, '');
const out = join(root, 'projects/ngx-view-builder-runtime/schema/view.schema.json');
const version = JSON.parse(readFileSync(join(root, 'projects/ngx-view-builder-runtime/package.json'), 'utf8')).version;
const port = 9400 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), 'nvb-schema-'));
const chrome = spawn(
  process.env.CHROME ?? 'google-chrome',
  ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pageSocket() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = targets.find((target) => target.type === 'page');

      if (page) {
        return page.webSocketDebuggerUrl;
      }
    } catch {
      // Chrome is still starting.
    }

    await sleep(200);
  }

  throw new Error('Chrome did not start.');
}

try {
  const socket = new WebSocket(await pageSocket());
  let nextId = 0;
  const pending = new Map();

  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);

    pending.get(message.id)?.(message);
    pending.delete(message.id);
  };
  await new Promise((resolve) => (socket.onopen = resolve));

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++nextId;

      pending.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });

  const evaluate = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });

    if (reply.result?.exceptionDetails) {
      throw new Error(reply.result.exceptionDetails.exception?.description ?? 'Evaluation failed');
    }

    return reply.result?.result?.value;
  };

  await send('Page.navigate', { url: `${appUrl}/builder` });

  let schema = null;

  for (let attempt = 0; attempt < 60 && !schema; attempt++) {
    await sleep(500);
    schema = await evaluate(`(() => {
      const designer = document.querySelector('ngx-view-builder-designer');
      if (!designer || !window.ng) return null;
      const api = ng.getComponent(designer)?.mcpBridge?.aiApi;
      if (!api) return null;
      api.arm();
      const types = api.describeElementTypes();
      return types.length ? JSON.stringify(api.getJsonSchema()) : null;
    })()`).catch(() => null);
  }

  if (!schema) {
    throw new Error(`No builder answered at ${appUrl}/builder. Is the dev-app dev server running?`);
  }

  const parsed = JSON.parse(schema);

  parsed.title = `NGX View Builder view (${version})`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(parsed, null, 2)}\n`);
  console.log(`wrote ${out}: ${Object.keys(parsed.definitions).filter((key) => key.startsWith('element_')).length} element types`);
  socket.close();
} finally {
  chrome.kill();
  rmSync(profile, { recursive: true, force: true });
}
