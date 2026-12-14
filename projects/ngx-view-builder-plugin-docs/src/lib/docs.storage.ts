import type { INgxViewBuilderDocsStorage, INgxViewBuilderViewDocs } from './docs.types';

const LOCAL_PREFIX = 'nvb-docs:';

/** Keeps documentation in this browser. The default, and only meant for trying it out. */
export function createLocalDocsStorage(): INgxViewBuilderDocsStorage {
  return {
    load(viewCode) {
      try {
        const raw = localStorage.getItem(`${LOCAL_PREFIX}${viewCode}`);
        return raw ? (JSON.parse(raw) as INgxViewBuilderViewDocs) : null;
      } catch {
        return null;
      }
    },
    save(docs) {
      localStorage.setItem(`${LOCAL_PREFIX}${docs.viewCode}`, JSON.stringify(docs));
    },
  };
}

export interface INgxViewBuilderHttpDocsStorageOptions {
  /** Extra request headers, such as an Authorization header. Called before every request. */
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
  /** Sent with cookies (`credentials: 'include'`) for session based auth. */
  withCredentials?: boolean;
}

/**
 * A ready REST storage: `GET {baseUrl}/{viewCode}` reads the documentation (404 means
 * none yet) and `PUT {baseUrl}/{viewCode}` stores the whole JSON document.
 */
export function createHttpDocsStorage(
  baseUrl: string,
  options: INgxViewBuilderHttpDocsStorageOptions = {},
): INgxViewBuilderDocsStorage {
  const url = (viewCode: string) => `${baseUrl.replace(/\/+$/, '')}/${encodeURIComponent(viewCode)}`;
  const request = async (viewCode: string, init: RequestInit): Promise<Response> => {
    const headers = { Accept: 'application/json', ...((await options.headers?.()) ?? {}) };
    return fetch(url(viewCode), {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      credentials: options.withCredentials ? 'include' : 'same-origin',
    });
  };
  return {
    async load(viewCode) {
      const response = await request(viewCode, { method: 'GET' });
      if (response.status === 404 || response.status === 204) {
        return null;
      }
      if (!response.ok) {
        throw new NgxViewBuilderDocsHttpError('load', response.status);
      }
      return (await response.json()) as INgxViewBuilderViewDocs;
    },
    async save(docs) {
      const response = await request(docs.viewCode, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(docs),
      });
      if (!response.ok) {
        throw new NgxViewBuilderDocsHttpError('save', response.status);
      }
    },
  };
}

/**
 * A failed load or save of the HTTP storage. The builder shows it in its own language
 * (`docs.error.loadStatus` / `docs.error.saveStatus`); the message is the English text.
 */
export class NgxViewBuilderDocsHttpError extends Error {
  constructor(
    readonly operation: 'load' | 'save',
    readonly status: number,
  ) {
    super(`${operation === 'load' ? 'Loading' : 'Saving'} documentation failed (${status}).`);
    this.name = 'NgxViewBuilderDocsHttpError';
  }
}
