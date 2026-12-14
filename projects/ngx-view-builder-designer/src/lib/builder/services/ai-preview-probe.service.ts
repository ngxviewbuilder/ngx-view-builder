import { Injectable, inject } from '@angular/core';
import { HeaderTabEnum, NGX_VIEW_BUILDER_VALUE_ELEMENT_TYPES, NgxViewBuilderApiService, type NgxViewBuilderBuilderTabCode } from '@ngxviewbuilder/runtime';
import { type INgxViewBuilderAiPreviewFieldState, type INgxViewBuilderAiPreviewOptions, type INgxViewBuilderAiPreviewRun, type INgxViewBuilderAiPreviewStep, type INgxViewBuilderAiScreenshot, type INgxViewBuilderAiScreenshotOptions, type NgxViewBuilderAiDevice } from './ngx-view-builder-ai-api.types';
import { captureElementPng } from '../utils/capture-element-png';

/** What the Preview tab exposes while it is on screen. */
export interface IAiPreviewHandle {
  /** The element with the device frame: what a screenshot shows. */
  frame(): HTMLElement | null;
  device(): NgxViewBuilderAiDevice;
  setDevice(device: NgxViewBuilderAiDevice): void;
  /** Page names in the order the Preview shows them (hidden pages left out). */
  pageNames(): string[];
  currentPage(): string | null;
  /** Goes to a page the way Next does, validation included. Resolves to where it ended up. */
  goToPage(index: number): Promise<void>;
}

/** What the designer component lends: switching tabs the way a click would. */
export interface IAiDesignerHandle {
  currentTab(): NgxViewBuilderBuilderTabCode;
  selectTab(tab: NgxViewBuilderBuilderTabCode): void;
}

/** Longest a single wait step may pause, so one call cannot hold the builder for long. */
const MAX_WAIT_MS = 5000;

/** Fields reported per run; a 2000 field view does not need to come back whole. */
const MAX_FIELDS = 200;

/**
 * Lets an AI look at and try out the view in the Preview: a screenshot at a device
 * width, or a run that fills in fields, presses buttons and reads back the state.
 *
 * It drives the real Preview, visibly: the person sees the tab switch and the fields
 * fill. When it is done the tab goes back to where the person was. Values found in the
 * Preview are only reported for fields the run wrote itself and for calculated fields,
 * since a Preview fed by a live data source can hold real records.
 */
@Injectable({
  providedIn: 'root',
})
export class AiPreviewProbeService {
  private readonly api = inject(NgxViewBuilderApiService);

  private preview: IAiPreviewHandle | null = null;

  private designer: IAiDesignerHandle | null = null;

  /** One run at a time: two AIs driving the same Preview would read each other's state. */
  private queue: Promise<unknown> = Promise.resolve();

  attachPreview(handle: IAiPreviewHandle | null): void {
    this.preview = handle;
  }

  attachDesigner(handle: IAiDesignerHandle | null): void {
    this.designer = handle;
  }

  capture(options: INgxViewBuilderAiScreenshotOptions): Promise<INgxViewBuilderAiScreenshot> {
    return this.exclusive(() => this.withPreview(false, async (preview) => {
      const device = normalizeDevice(options.device);
      const previousDevice = preview.device();

      try {
        if (device !== previousDevice) {
          preview.setDevice(device);
        }

        if (options.page !== undefined) {
          await this.goTo(preview, options.page);
        }

        await settle(400);

        const frame = preview.frame();

        if (!frame) {
          throw new Error('The Preview did not render.');
        }

        const shot = await captureElementPng(frame, { maxWidth: device === 'desktop' ? 1280 : 900 });
        const notes = [
          'System fonts stand in for web fonts.',
          shot.replacedImages ? `${shot.replacedImages} image(s) or embeds drawn as grey boxes.` : '',
          shot.truncated ? 'Cut off at 5000 px; pass page to see one page at a time.' : '',
        ].filter(Boolean);

        return {
          mimeType: 'image/png',
          data: shot.data,
          width: shot.width,
          height: shot.height,
          device,
          page: preview.currentPage(),
          note: notes.join(' '),
        };
      } finally {
        if (device !== previousDevice) {
          preview.setDevice(previousDevice);
        }
      }
    }));
  }

  run(steps: INgxViewBuilderAiPreviewStep[], options: INgxViewBuilderAiPreviewOptions): Promise<INgxViewBuilderAiPreviewRun> {
    return this.exclusive(() => this.withPreview(options.reset !== false, async (preview) => {
      const written = new Set<string>();
      const results: INgxViewBuilderAiPreviewRun['steps'] = [];
      let validation: INgxViewBuilderAiPreviewRun['validation'];

      for (const [index, step] of steps.entries()) {
        try {
          const outcome = await this.runStep(preview, step, written);

          if (outcome) {
            validation = outcome;
          }
          results.push({ index, ok: true });
        } catch (error) {
          results.push({ index, ok: false, error: error instanceof Error ? error.message : String(error) });
        }
      }

      await settle(150);

      return {
        ok: results.every((result) => result.ok),
        steps: results,
        page: preview.currentPage(),
        fields: this.readFields(written, options.fields, validation),
        ...(validation ? { validation } : {}),
      };
    }, options.restoreTab !== false));
  }

  private async runStep(
    preview: IAiPreviewHandle,
    step: INgxViewBuilderAiPreviewStep,
    written: Set<string>,
  ): Promise<INgxViewBuilderAiPreviewRun['validation'] | void> {
    const keys = Object.keys(step ?? {}).filter((key) => (step as Record<string, unknown>)[key] !== undefined);

    if (keys.length !== 1) {
      throw new Error(`A step takes exactly one of set, click, page, validate, wait; got ${keys.join(', ') || 'nothing'}.`);
    }

    if (step.set) {
      if (typeof step.set !== 'object' || Array.isArray(step.set)) {
        throw new Error('set takes an object of data paths and values, e.g. { "qty": 3 }.');
      }

      for (const [path, value] of Object.entries(step.set)) {
        if (!this.api.getElementModel(path) && !this.api.getElementByDataPath(path)) {
          throw new Error(`No field "${path}" in the Preview.`);
        }

        await this.api.setValue(path, value);
        written.add(path);
      }

      await settle(60);

      return;
    }

    if (step.click !== undefined) {
      await this.click(String(step.click));

      return;
    }

    if (step.page !== undefined) {
      await this.goTo(preview, step.page);

      return;
    }

    if (step.validate) {
      const result = await this.api.validateData({ emitValidationEvent: true });

      await settle(60);

      return {
        isValid: result.isValid,
        issues: result.issues.map((issue) => ({ field: issue.dataPath || issue.elementName, errors: issue.errors })),
      };
    }

    if (step.wait !== undefined) {
      await settle(Math.max(0, Math.min(Number(step.wait) || 0, MAX_WAIT_MS)));

      return;
    }

    throw new Error('Unknown step.');
  }

  /**
   * Presses a button like a person would: on its rendered control, so its events run.
   * Never one that submits, navigates or talks to a server: the Preview runs the real data
   * sources, so such a click could change real records. Those stay the person's to press.
   */
  private async click(name: string): Promise<void> {
    const outward = this.outwardActions(name);

    if (outward.length) {
      throw new Error(
        `"${name}" runs ${outward.join(', ')}. An AI run never submits, navigates, calls a data source or sends a message; ask the person to press it in the Preview.`,
      );
    }

    const lookup = this.api.getElementLookup(name);
    const host = lookup?.elementDom ?? lookup?.dom ?? null;

    if (!lookup?.element) {
      throw new Error(`No element "${name}" in the Preview.`);
    }

    if (!host) {
      throw new Error(`"${name}" is not on screen: it may be hidden or on another page.`);
    }

    const target =
      deepQuery(host, 'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), a[href], input[type="checkbox"], input[type="radio"]') ??
      host;

    if ((target as HTMLButtonElement).disabled) {
      throw new Error(`"${name}" is disabled.`);
    }

    target.click();
    await settle(200);
  }

  /** Action types in an element's events and actions that reach outside the Preview. */
  private outwardActions(name: string): string[] {
    const definition = findDefinition(this.api.getStructure()?.elements as Record<string, unknown> | undefined, name);

    if (!definition) {
      return [];
    }

    const { type: _ownType, ...rest } = definition;
    const found = new Set<string>();

    for (const match of JSON.stringify(rest).matchAll(/"(?:type|actionType)"\s*:\s*"(submit|navigate|dataSource|sendMessage)"/g)) {
      found.add(match[1]);
    }

    // Expression actions can call the same things by function.
    for (const match of JSON.stringify(rest).matchAll(/\b(submit|navigate|callDataSource|reloadDataSource|sendMessage)\s*\(/g)) {
      found.add(match[1]);
    }

    return [...found];
  }

  private async goTo(preview: IAiPreviewHandle, page: string | number): Promise<void> {
    const names = preview.pageNames();
    const index = typeof page === 'number' ? page : names.indexOf(String(page));

    if (index < 0 || index >= names.length) {
      throw new Error(`No page ${JSON.stringify(page)}. Pages: ${names.join(', ')}.`);
    }

    await preview.goToPage(index);
    await settle(150);

    if (preview.currentPage() !== names[index]) {
      throw new Error(`Could not leave "${preview.currentPage()}" for "${names[index]}": the current page does not validate.`);
    }
  }

  /**
   * The state of every value field the view has, or of the ones asked for. Values only
   * where the run itself wrote them or the field is calculated.
   */
  private readFields(
    written: Set<string>,
    only: string[] | undefined,
    validation: INgxViewBuilderAiPreviewRun['validation'],
  ): INgxViewBuilderAiPreviewFieldState[] {
    const structure = this.api.getStructure();
    const wanted = only?.length ? new Set(only) : null;
    const output: INgxViewBuilderAiPreviewFieldState[] = [];
    const placed = placedNames(structure);
    const validationErrors = new Map((validation?.issues ?? []).map((issue) => [issue.field, issue.errors]));

    const visit = (elements: Record<string, unknown> | undefined, prefix: string): void => {
      for (const [key, raw] of Object.entries(elements ?? {})) {
        if (output.length >= MAX_FIELDS) {
          return;
        }

        const definition = (raw ?? {}) as Record<string, unknown>;
        const type = String(definition['type'] ?? '');
        const path = prefix ? `${prefix}.${key}` : key;
        const template = definition['template'] as Record<string, unknown> | undefined;

        // Rows of a repeater are many fields under one name; their container is reported.
        if (template && (type === 'objectPanel')) {
          visit(template, path);
          continue;
        }

        const isValueField = NGX_VIEW_BUILDER_VALUE_ELEMENT_TYPES.includes(type) || type === 'dynamicTable' || type === 'dynamicPanel';

        if (!isValueField && !(wanted?.has(key) || wanted?.has(path))) {
          continue;
        }

        if (wanted && !wanted.has(key) && !wanted.has(path)) {
          continue;
        }

        // An element nobody placed never renders; reporting it as visible would mislead.
        if (!prefix && placed && !placed.has(key)) {
          continue;
        }

        const model = (this.api.getElementModel(path) ?? this.api.getElementModel(key)) as Record<string, unknown> | null;

        if (!model) {
          continue;
        }

        const value = this.api.getElementValue(path);
        const calculated = Boolean(String(definition['expression'] ?? '').trim());
        const errors = [...new Set([...this.api.getElementErrors(path), ...(validationErrors.get(path) ?? validationErrors.get(key) ?? [])])];

        output.push({
          name: key,
          path,
          type,
          visible: model['hidden'] !== true,
          required: model['required'] === true,
          disabled: model['disabled'] === true,
          readOnly: model['readOnly'] === true,
          hasValue: !isEmpty(value),
          ...(written.has(path) || written.has(key) || calculated ? { value: summarize(value) } : {}),
          ...(errors.length ? { errors } : {}),
        });
      }
    };

    visit(structure?.elements as Record<string, unknown> | undefined, '');

    return output;
  }

  /**
   * Shows the Preview, runs the work, and puts the person's tab back. With `fresh`, a
   * Preview already open is closed and opened again so the form starts empty.
   */
  private async withPreview<T>(
    fresh: boolean,
    work: (preview: IAiPreviewHandle) => Promise<T>,
    restoreTab = true,
  ): Promise<T> {
    const designer = this.designer;

    if (!designer) {
      throw new Error('The builder is not on screen.');
    }

    const previousTab = designer.currentTab();

    if (previousTab === HeaderTabEnum.PREVIEW && fresh) {
      designer.selectTab(HeaderTabEnum.EDITOR);
      await waitFor(() => !this.preview, 3000);
    }

    if (designer.currentTab() !== HeaderTabEnum.PREVIEW) {
      designer.selectTab(HeaderTabEnum.PREVIEW);
    }

    const preview = await waitFor(() => this.preview, 10_000);

    if (!preview) {
      throw new Error('The Preview did not open. The person may be in a dialog; ask them to close it.');
    }

    await settle(300);

    try {
      return await work(preview);
    } finally {
      if (restoreTab && previousTab !== HeaderTabEnum.PREVIEW) {
        designer.selectTab(previousTab);
      }
    }
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);

    this.queue = next.catch((): void => undefined);

    return next;
  }
}

/** An element's definition by name or `panel.child` path, wherever it lives. */
function findDefinition(elements: Record<string, unknown> | undefined, name: string): Record<string, unknown> | null {
  const [head, ...rest] = name.split('.');
  const direct = elements?.[head] as Record<string, unknown> | undefined;

  if (direct && !rest.length) {
    return direct;
  }

  if (direct && rest.length) {
    return findDefinition(direct['template'] as Record<string, unknown> | undefined, rest.join('.'));
  }

  for (const value of Object.values(elements ?? {})) {
    const nested = findDefinition((value as Record<string, unknown> | null)?.['template'] as Record<string, unknown> | undefined, name);

    if (nested) {
      return nested;
    }
  }

  return null;
}

/** Top-level element names some page places, or null when the view has no pages to read. */
function placedNames(structure: unknown): Set<string> | null {
  const pages = (structure as { pages?: unknown[] } | null)?.pages;

  if (!Array.isArray(pages)) {
    return null;
  }

  const names = new Set<string>();
  const walk = (rows: unknown): void => {
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      ((row as { columns?: unknown[] })?.columns ?? []).forEach((column) => {
        const record = (column ?? {}) as { elementRef?: string; rows?: unknown; tabRows?: Record<string, unknown> };

        if (record.elementRef) {
          names.add(record.elementRef);
        }

        walk(record.rows);
        Object.values(record.tabRows ?? {}).forEach(walk);
      });
    });
  };

  pages.forEach((page) => walk((page as { rows?: unknown })?.rows));

  return names;
}

function normalizeDevice(device: unknown): NgxViewBuilderAiDevice {
  return device === 'mobile' || device === 'tablet' ? device : 'desktop';
}

/**
 * Waits with timers only: the builder tab is often in the background while an AI works,
 * and a background tab runs no animation frames at all.
 */
function settle(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor<T>(probe: () => T | null | undefined | false, timeoutMs: number): Promise<T | null> {
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    const value = probe();

    if (value) {
      return value;
    }

    await settle(50);
  }

  return null;
}

function deepQuery(root: Element | ShadowRoot, selector: string): HTMLElement | null {
  const direct =
    root instanceof Element && root.matches(selector) ? (root as HTMLElement) : root.querySelector<HTMLElement>(selector);

  if (direct) {
    return direct;
  }

  for (const element of Array.from(root.querySelectorAll('*'))) {
    const shadow = (element as HTMLElement).shadowRoot;
    const found = shadow ? deepQuery(shadow, selector) : null;

    if (found) {
      return found;
    }
  }

  return null;
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/** Lists and objects are shortened: the model needs the gist, not a whole table. */
function summarize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.length > 5 ? { items: value.length, first: value.slice(0, 3) } : value;
  }

  return value;
}
