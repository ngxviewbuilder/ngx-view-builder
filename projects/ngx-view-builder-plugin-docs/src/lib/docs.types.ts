import { InjectionToken } from '@angular/core';
import type {
  IStructure,
} from '@ngxviewbuilder/designer';
import type { Observable } from 'rxjs';

/**
 * The documentation of one view. Kept apart from the view JSON on purpose: the view
 * stays what the runtime renders, and the text people write about it lives in its own
 * file keyed by the view code and the element names.
 */
export interface INgxViewBuilderViewDocs {
  format: 'ngx-view-builder-docs';
  version: 1;
  /** The view this documentation belongs to. */
  viewCode: string;
  /** Title for the generated page; falls back to the view's own title. */
  title?: string;
  /** What the whole view is for, as rich text (HTML). */
  summary?: string;
  updatedAt?: string;
  /** Descriptions keyed by element name, or by path for panel children (`billing.city`). */
  elements: Record<string, INgxViewBuilderElementDoc>;
}

export interface INgxViewBuilderElementDoc {
  /** Rich text (HTML): what the field means, who fills it in, where the value goes. */
  description: string;
  /**
   * Extra rows shown under the description, in order, picked per element: `required`,
   * `logic`, `validation`, `data`, `events` (filled in from the view's logic) or
   * `prop:<key>` for one of the element's own properties, such as `prop:placeholder`.
   */
  rows?: string[];
  updatedAt?: string;
}

type MaybeAsync<T> = T | Promise<T> | Observable<T>;

/**
 * Where documentation is kept. Point it at your server so the whole team shares it; an
 * Angular HttpClient call returns an Observable, which is accepted as is.
 */
export interface INgxViewBuilderDocsStorage {
  /** The stored documentation of a view, or null when there is none yet. */
  load(viewCode: string): MaybeAsync<INgxViewBuilderViewDocs | null | undefined>;
  save(docs: INgxViewBuilderViewDocs): MaybeAsync<unknown>;
  /** Shown next to the save status, e.g. "Saved to Confluence sync". Defaults to "server". */
  label?: string;
}

export interface INgxViewBuilderDocsConfig {
  /**
   * Where to keep documentation. Without it, it stays in this browser only. A function
   * runs in Angular's injection context, so it can `inject(HttpClient)`:
   * `storage: () => { const http = inject(HttpClient); return { load: …, save: … }; }`.
   */
  storage?: INgxViewBuilderDocsStorage | (() => INgxViewBuilderDocsStorage);
  /**
   * The code that identifies the open view, when the host has one (its id in your
   * database). Without it the plugin uses `settings.viewCode` from the view, and writes a
   * new one there the first time something is documented.
   */
  viewCode?: string | ((structure: IStructure | null) => string | null | undefined);
  /** How long typing pauses before a save, in ms. Defaults to 800. */
  saveDelayMs?: number;
}

export const NGX_VIEW_BUILDER_DOCS_CONFIG = new InjectionToken<INgxViewBuilderDocsConfig>(
  'NGX_VIEW_BUILDER_DOCS_CONFIG',
);

export type NgxViewBuilderDocsSaveState = 'idle' | 'loading' | 'saving' | 'saved' | 'error';
