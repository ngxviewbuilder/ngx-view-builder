/**
 * The NGX View Builder documentation for AI clients, served through nvb_read_docs.
 *
 * Many AI clients cannot fetch a URL, and those that can rarely do it on their own, so
 * the server fetches the published llms files itself and hands them out page by page.
 * The authoring reference (the /ai/ section) is what a model needs to build a view; the
 * full file adds host integration, theming and the creator guides.
 *
 * Before its first change a connection has to have read the core pages: nvb_execute
 * refuses until then (see REQUIRED_PAGES), because a model that guesses property names
 * builds views that look right and are silently broken.
 */

const SOURCES = {
  authoring: (process.env['NVB_MCP_DOCS_URL'] ?? 'https://ngxviewbuilder.io/llms-authoring.txt').trim(),
  full: (process.env['NVB_MCP_DOCS_FULL_URL'] ?? 'https://ngxviewbuilder.io/llms-full.txt').trim(),
} as const;

export type DocsSource = keyof typeof SOURCES;

/** Read before nvb_execute works. Matched by the start of the page title. */
export const REQUIRED_PAGES = [
  'Live builder command API',
  'AI: Generation contract',
  'AI: Layout model',
  'AI: JSON authoring rules',
  'AI: Element rules and value shapes',
  'AI: Canonical properties reference',
  'AI: Common mistakes and anti-patterns',
  'AI: Good practices for building views',
];

/** Off when the variable is "off": for a self-hosted server with no internet access. */
export const DOCS_REQUIRED = (process.env['NVB_MCP_REQUIRE_DOCS'] ?? 'on').trim() !== 'off';

/** A page longer than this is handed out in parts, well under the tool answer limit. */
const PART_SIZE = 40_000;

const CACHE_TTL_MS = 60 * 60 * 1000;

export interface DocsPage {
  title: string;
  url: string;
  body: string;
}

const cache = new Map<DocsSource, { pages: DocsPage[]; at: number }>();

export async function loadPages(source: DocsSource): Promise<DocsPage[]> {
  const cached = cache.get(source);

  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.pages;
  }

  try {
    const response = await fetch(SOURCES[source], { signal: AbortSignal.timeout(10_000) });

    if (!response.ok) {
      throw new Error(`${SOURCES[source]} answered ${response.status}`);
    }

    const pages = splitPages(await response.text());

    cache.set(source, { pages, at: Date.now() });

    return pages;
  } catch (error) {
    console.warn(`docs fetch failed: ${error instanceof Error ? error.message : String(error)}`);

    // An older copy beats none.
    if (cached) {
      return cached.pages;
    }

    throw new Error('The documentation could not be loaded right now. Try nvb_read_docs again in a minute.');
  }
}

/** Every page in the llms files starts with "## Title", a blank line and "Source: url". */
function splitPages(text: string): DocsPage[] {
  const pattern = /^## (.+)\n\nSource: (\S+)\n\n/gm;
  const heads = [...text.matchAll(pattern)];

  return heads.map((head, index) => {
    const start = (head.index ?? 0) + head[0].length;
    const end = index + 1 < heads.length ? heads[index + 1].index : text.length;
    const body = text.slice(start, end).replace(/\n+---\n*$/, '').trim();

    return { title: head[1].trim(), url: head[2], body };
  });
}

export function partsOf(page: DocsPage): number {
  return Math.max(1, Math.ceil(page.body.length / PART_SIZE));
}

/** One part of a page, cut at a line break so a code block is not split mid-line. */
export function partText(page: DocsPage, part: number): string {
  const total = partsOf(page);
  const index = Math.min(Math.max(part, 1), total) - 1;
  let start = index * PART_SIZE;
  let end = Math.min(page.body.length, start + PART_SIZE);

  if (index > 0) {
    const nl = page.body.indexOf('\n', start);
    start = nl >= 0 && nl < start + 2000 ? nl + 1 : start;
  }
  if (end < page.body.length) {
    const nl = page.body.indexOf('\n', end);
    end = nl >= 0 && nl < end + 2000 ? nl : end;
  }

  return page.body.slice(start, end);
}

export function findPage(pages: DocsPage[], query: string): DocsPage | undefined {
  const q = query.trim().toLowerCase();

  return (
    pages.find((p) => p.title.toLowerCase() === q) ??
    pages.find((p) => p.url.toLowerCase().endsWith(`/${q}`)) ??
    pages.find((p) => p.title.toLowerCase().includes(q))
  );
}

export function isRequired(title: string): boolean {
  return REQUIRED_PAGES.some((required) => title.startsWith(required));
}
