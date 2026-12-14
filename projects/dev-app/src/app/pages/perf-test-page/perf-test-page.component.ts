import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ForgeInitializerService, IStructure, NgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';

const STORAGE_KEY = 'nvb-perf-test-json';

/**
 * Loads a large view JSON straight into the runtime, for views the builder cannot open.
 * Open /perf-test (eager components) or /perf-test?lazy=1 (lazy element rendering),
 * pick the JSON file once; it is kept in sessionStorage so switching mode reloads the same view.
 */
@Component({
  selector: 'app-perf-test-page',
  imports: [NgxViewBuilderRuntime],
  template: `
    <div class="perf-bar">
      <label class="perf-bar__file">
        <input type="file" accept=".json,application/json" (change)="onFile($event)" />
      </label>
      <span>{{ fileName() || 'no file' }}</span>
      <button type="button" (click)="switchMode()">
        Lazy: {{ lazy ? 'ON' : 'OFF' }} (switch)
      </button>
      <button type="button" (click)="rerender()" [disabled]="!fileName()">Re-render</button>
      <span class="perf-bar__result" data-perf-result>{{ result() }}</span>
    </div>
    @if (pageJson(); as json) {
      <div #host>
        <ngx-view-builder-runtime
          [pageJson]="json"
          [dataJson]="dataInput"
          [runtimeSettings]="runtimeSettings"
          theme="light"
          language="en"
        />
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        padding: 16px;
      }
      .perf-bar {
        position: sticky;
        top: 0;
        z-index: 10;
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
        padding: 8px 12px;
        margin-bottom: 12px;
        background: #f3f4f6;
        border: 1px solid #d1d5db;
        border-radius: 6px;
        font: 13px system-ui, sans-serif;
      }
      .perf-bar__result {
        font-family: ui-monospace, monospace;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PerfTestPageComponent {
  private readonly forgeInitializer = inject(ForgeInitializerService);
  private readonly host = viewChild<ElementRef<HTMLElement>>('host');

  readonly lazy = new URLSearchParams(location.search).get('lazy') === '1';
  readonly runtimeSettings = { lazyElementRendering: this.lazy };
  readonly dataInput: Record<string, unknown> = {};

  readonly pageJson = signal<IStructure | null>(null);
  readonly fileName = signal('');
  readonly result = signal('');

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const { name, text } = JSON.parse(saved) as { name: string; text: string };
        queueMicrotask(() => this.load(name, text, false));
      }
    } catch {
      // Storage unavailable: pick the file again.
    }
  }

  onFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    void file.text().then((text) => this.load(file.name, text, true));
  }

  switchMode(): void {
    const url = new URL(location.href);
    if (this.lazy) {
      url.searchParams.delete('lazy');
    } else {
      url.searchParams.set('lazy', '1');
    }
    location.href = url.toString();
  }

  rerender(): void {
    const json = this.pageJson();
    if (!json) {
      return;
    }
    this.pageJson.set(null);
    setTimeout(() => this.measure(structuredClone(json)), 50);
  }

  private load(name: string, text: string, persist: boolean): void {
    if (persist) {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ name, text }));
      } catch {
        // Too big for storage: it still renders, it just won't survive a mode switch.
      }
    }
    this.fileName.set(name);
    this.measure(JSON.parse(text) as IStructure);
  }

  private measure(structure: IStructure): void {
    const elements = Object.keys((structure as { elements?: object }).elements ?? {}).length;
    const pages = structure.pages?.length ?? 0;
    this.result.set(`rendering ${pages} pages / ${elements} elements…`);
    const start = performance.now();
    this.pageJson.set(structure);
    // Done = the current page's inputs are in the shadow DOM and two frames have painted.
    const poll = () => {
      const count = this.countInputs();
      if (count === 0 && performance.now() - start < 600_000) {
        setTimeout(poll, 10);
        return;
      }
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const ms = Math.round(performance.now() - start);
          const text = `lazy=${this.lazy ? 'on' : 'off'} · ${ms} ms to first page · ${count} inputs in DOM`;
          this.result.set(text);
          console.info(`[perf-test] ${text}`);
          (window as unknown as { __perfResult: unknown }).__perfResult = {
            lazy: this.lazy,
            ms,
            inputs: count,
          };
        }),
      );
    };
    setTimeout(poll, 0);
  }

  private countInputs(): number {
    const root = this.host()?.nativeElement.querySelector('ngx-view-builder-runtime');
    if (!root) {
      return 0;
    }
    let count = 0;
    const walk = (node: Element | ShadowRoot) => {
      for (const el of Array.from(node.querySelectorAll('*'))) {
        if (el.tagName === 'INPUT') {
          count++;
        }
        if (el.shadowRoot) {
          walk(el.shadowRoot);
        }
      }
    };
    walk(root.shadowRoot ?? root);
    return count;
  }
}
