/**
 * `nvb`, the command line that comes with @ngxviewbuilder/runtime.
 *
 *   npx nvb validate src/views            check view JSON files (CI friendly exit code)
 *   npx nvb schema --out view.schema.json  write the JSON Schema of the view format
 *   npx nvb init                          set the project up for AI coding assistants
 *
 * Runs in Node without Angular: the checks are the same plain functions the builder's
 * AI API uses, and expressions are compiled with the same parser the runtime uses.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import jexlModule from 'jexl';

import { allowTernaryAfterCalls } from '../src/lib/core/shared/utils/jexl-grammar';
import { lintViewStructure, type INgxViewBuilderLintIssue } from '../src/lib/core/shared/utils/view-lint';
import schema from '../schema/view.schema.json';
import skillTemplate from './templates/SKILL.md';
import agentsTemplate from './templates/AGENTS.md';

declare const NVB_VERSION: string;

const HOSTED_MCP_URL = 'https://mcp.ngxviewbuilder.io/mcp';

const AGENTS_START = '<!-- ngx-view-builder:start -->';
const AGENTS_END = '<!-- ngx-view-builder:end -->';

const color = process.stdout.isTTY && !process.env['NO_COLOR'];
const paint = (code: number, text: string): string => (color ? `\u001b[${code}m${text}\u001b[0m` : text);
const red = (text: string): string => paint(31, text);
const yellow = (text: string): string => paint(33, text);
const dim = (text: string): string => paint(2, text);
const green = (text: string): string => paint(32, text);

function main(argv: string[]): number {
  const [command, ...rest] = argv;

  switch (command) {
    case 'validate':
      return validate(rest);
    case 'schema':
      return writeSchema(rest);
    case 'init':
      return init(rest);
    case '--version':
    case '-v':
      console.log(NVB_VERSION);

      return 0;
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      printHelp();

      return 0;
    default:
      console.error(`Unknown command "${command}".\n`);
      printHelp();

      return 2;
  }
}

function printHelp(): void {
  console.log(`nvb ${NVB_VERSION}: NGX View Builder on the command line

Usage:
  nvb validate <file or folder>...   Check view JSON files. Exit code 1 when a file has errors.
      --json                         Print the report as JSON.
      --fail-on warning              Also fail on warnings.
      --allow-type <a,b>             Element types your app registers itself.
  nvb schema [--out <file>]          The JSON Schema of the view format (stdout by default).
  nvb init [--dry-run]               Set this project up for AI coding assistants: an MCP
                                     server entry, an Agent Skill, AGENTS.md notes and the
                                     schema for *.view.json in VS Code. Never overwrites.

Docs: https://ngxviewbuilder.io/developers/ai-tooling`);
}

// ---------------------------------------------------------------------------------------
// validate
// ---------------------------------------------------------------------------------------

function validate(args: string[]): number {
  const json = args.includes('--json');
  const failOnWarning = valueOf(args, '--fail-on') === 'warning';
  const allowed = (valueOf(args, '--allow-type') ?? '').split(',').map((type) => type.trim()).filter(Boolean);
  const targets = positional(args, ['--fail-on', '--allow-type']);

  if (!targets.length) {
    console.error('Name at least one file or folder, e.g. nvb validate src/views');

    return 2;
  }

  const files = targets.flatMap((target) => collectFiles(resolve(target)));

  if (!files.length) {
    console.error('No view files found. A view file is JSON with "pages" and "elements".');

    return 2;
  }

  const jexl = new jexlModule.Jexl();

  allowTernaryAfterCalls();

  const schemaTypes = elementTypesOfSchema();
  const knownTypes = schemaTypes.length ? [...new Set(['page', 'row', 'column', ...schemaTypes, ...allowed])] : undefined;
  const reports = files.map((file) => {
    let view: unknown;

    try {
      view = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      return {
        file,
        report: {
          ok: false,
          errors: 1,
          warnings: 0,
          infos: 0,
          checked: { pages: 0, elements: 0, expressions: 0 },
          issues: [{ severity: 'error', code: 'invalidJson', message: `Not valid JSON: ${(error as Error).message}` } as INgxViewBuilderLintIssue],
        },
      };
    }

    return {
      file,
      report: lintViewStructure(view, {
        knownTypes,
        findExpressionError: (expression) => findExpressionError(jexl, expression),
      }),
    };
  });

  const failed = reports.filter(({ report }) => report.errors > 0 || (failOnWarning && report.warnings > 0));

  if (json) {
    console.log(JSON.stringify(reports.map(({ file, report }) => ({ file: relative(process.cwd(), file), ...report })), null, 2));

    return failed.length ? 1 : 0;
  }

  for (const { file, report } of reports) {
    const name = relative(process.cwd(), file);

    if (!report.issues.length) {
      console.log(`${green('ok')}  ${name} ${dim(`(${report.checked.elements} elements, ${report.checked.expressions} expressions)`)}`);
      continue;
    }

    console.log(`\n${name}`);

    for (const issue of report.issues) {
      const label = issue.severity === 'error' ? red('error  ') : issue.severity === 'warning' ? yellow('warning') : dim('info   ');
      const where = [issue.element, issue.property].filter(Boolean).join(' ');

      console.log(`  ${label} ${issue.message}${where ? dim(`  [${where}]`) : ''}`);

      if (issue.hint) {
        console.log(`          ${dim(issue.hint)}`);
      }
    }
  }

  const totals = reports.reduce(
    (sum, { report }) => ({ errors: sum.errors + report.errors, warnings: sum.warnings + report.warnings }),
    { errors: 0, warnings: 0 },
  );

  console.log(`\n${files.length} file${files.length === 1 ? '' : 's'}, ${totals.errors} error${totals.errors === 1 ? '' : 's'}, ${totals.warnings} warning${totals.warnings === 1 ? '' : 's'}`);

  return failed.length ? 1 : 0;
}

/**
 * The runtime's syntax check without the runtime: field references become the call the
 * runtime turns them into, and the result is compiled, not run.
 */
function findExpressionError(jexl: InstanceType<typeof jexlModule.Jexl>, expression: string): string | null {
  let source = expression.trim();
  const assignment = source.match(/^\{([^}]+)\}\s*(\+=|=)(?!=)\s*([\s\S]+)$/);

  if (assignment) {
    source = `${assignment[2] === '+=' ? 'sumValue' : 'setValue'}(${JSON.stringify(assignment[1].trim())}, ${assignment[3]})`;
  }

  const prepared = source.replace(/\{([^{}]+)\}/g, (_match, name: string) => `getVal(${JSON.stringify(name.trim())})`);

  try {
    jexl.compile(prepared);

    return null;
  } catch (error) {
    let message = String((error as Error)?.message ?? error).trim();

    if (message.endsWith(`: ${prepared}`)) {
      message = message.slice(0, -(prepared.length + 2));
    }

    return message.replace(/getVal\("((?:[^"\\]|\\.)*)"\)/g, '{$1}') || 'Invalid expression';
  }
}

/** The element types the schema lists; an empty list turns the type check off. */
function elementTypesOfSchema(): string[] {
  type TypeSchema = { enum?: string[]; anyOf?: { enum?: string[] }[] };
  const element = (schema as { definitions: Record<string, { properties?: { type?: TypeSchema } }> }).definitions['element'];
  const type = element?.properties?.type;

  return type?.enum ?? type?.anyOf?.find((option) => Array.isArray(option.enum))?.enum ?? [];
}

/** A file, or every JSON file under a folder that looks like a view. */
function collectFiles(target: string): string[] {
  if (!existsSync(target)) {
    console.error(`Not found: ${target}`);

    return [];
  }

  if (statSync(target).isFile()) {
    return [target];
  }

  const output: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) {
        continue;
      }

      const path = join(folder, entry.name);

      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.name.endsWith('.json') && looksLikeView(path)) {
        output.push(path);
      }
    }
  };

  walk(target);

  return output.sort();
}

function looksLikeView(path: string): boolean {
  if (path.endsWith('.view.json')) {
    return true;
  }

  try {
    const head = readFileSync(path, 'utf8').slice(0, 200_000);

    return /"pages"\s*:/.test(head) && /"elements"\s*:/.test(head);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------
// schema
// ---------------------------------------------------------------------------------------

function writeSchema(args: string[]): number {
  const out = valueOf(args, '--out');
  const text = `${JSON.stringify(schema, null, 2)}\n`;

  if (!out) {
    process.stdout.write(text);

    return 0;
  }

  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), text);
  console.log(`Wrote ${out}. Point "$schema" in your view files at it, or let nvb init map *.view.json for VS Code.`);

  return 0;
}

// ---------------------------------------------------------------------------------------
// init
// ---------------------------------------------------------------------------------------

function init(args: string[]): number {
  const dryRun = args.includes('--dry-run');
  const cwd = process.cwd();
  const done: string[] = [];
  const skipped: string[] = [];

  const write = (path: string, content: string): void => {
    if (!dryRun) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
  };

  // 1. The hosted MCP server, for Claude Code and other clients that read .mcp.json.
  const mcpPath = join(cwd, '.mcp.json');
  const mcp = readJson(mcpPath);

  if (mcp === undefined) {
    skipped.push('.mcp.json is not plain JSON; add the server by hand (see the docs).');
  } else if (mcp?.['mcpServers']?.['ngx-view-builder']) {
    skipped.push('.mcp.json already has ngx-view-builder.');
  } else {
    const next = { ...(mcp ?? {}), mcpServers: { ...(mcp?.['mcpServers'] ?? {}), 'ngx-view-builder': { type: 'http', url: HOSTED_MCP_URL } } };

    write(mcpPath, `${JSON.stringify(next, null, 2)}\n`);
    done.push('.mcp.json: the hosted MCP server (pairs with an open builder by its session key)');
  }

  // 2. The Agent Skill: how to work with views, loaded only when a task needs it.
  const skillPath = join(cwd, '.claude/skills/ngx-view-builder/SKILL.md');

  if (existsSync(skillPath)) {
    skipped.push('.claude/skills/ngx-view-builder/SKILL.md exists.');
  } else {
    write(skillPath, skillTemplate);
    done.push('.claude/skills/ngx-view-builder/SKILL.md: the Agent Skill');
  }

  // 3. AGENTS.md, which most coding assistants read: a short section between markers.
  const agentsPath = join(cwd, 'AGENTS.md');
  const agents = existsSync(agentsPath) ? readFileSync(agentsPath, 'utf8') : '';
  const section = `${AGENTS_START}\n${agentsTemplate.trim()}\n${AGENTS_END}`;

  if (agents.includes(AGENTS_START)) {
    const updated = agents.replace(new RegExp(`${AGENTS_START}[\\s\\S]*?${AGENTS_END}`), section);

    if (updated !== agents) {
      write(agentsPath, updated);
      done.push('AGENTS.md: updated the NGX View Builder section');
    } else {
      skipped.push('AGENTS.md is up to date.');
    }
  } else {
    write(agentsPath, `${agents.trimEnd()}${agents.trim() ? '\n\n' : ''}${section}\n`);
    done.push('AGENTS.md: an NGX View Builder section');
  }

  // 4. VS Code validates and completes *.view.json against the schema in node_modules.
  const settingsPath = join(cwd, '.vscode/settings.json');
  const settings = readJson(settingsPath);
  const schemaUrl = './node_modules/@ngxviewbuilder/runtime/schema/view.schema.json';

  if (settings === undefined) {
    skipped.push(`.vscode/settings.json has comments; map *.view.json to ${schemaUrl} under "json.schemas" by hand.`);
  } else {
    const schemas: { fileMatch?: string[]; url?: string }[] = Array.isArray(settings?.['json.schemas']) ? settings!['json.schemas'] : [];

    if (schemas.some((entry) => entry.url === schemaUrl)) {
      skipped.push('.vscode/settings.json already maps the schema.');
    } else {
      write(settingsPath, `${JSON.stringify({ ...(settings ?? {}), 'json.schemas': [...schemas, { fileMatch: ['*.view.json'], url: schemaUrl }] }, null, 2)}\n`);
      done.push('.vscode/settings.json: *.view.json validated against the view schema');
    }
  }

  console.log(dryRun ? 'Would write:' : 'Done:');
  done.forEach((line) => console.log(`  ${green('+')} ${line}`));
  skipped.forEach((line) => console.log(`  ${dim('-')} ${dim(line)}`));
  console.log(`\nNext: open the builder, Settings > AI access, and give your AI client the session key when it asks.`);

  return 0;
}

/** Parsed JSON, null when the file does not exist, undefined when it cannot be read as JSON. */
function readJson(path: string): Record<string, any> | null | undefined {
  if (!existsSync(path)) {
    return null;
  }

  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'));

    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function valueOf(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);

  return index >= 0 ? args[index + 1] : undefined;
}

function positional(args: string[], flagsWithValues: string[]): string[] {
  return args.filter((arg, index) => !arg.startsWith('--') && !flagsWithValues.includes(args[index - 1] ?? ''));
}

process.exitCode = main(process.argv.slice(2));
