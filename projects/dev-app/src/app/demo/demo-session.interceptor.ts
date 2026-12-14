import { HttpInterceptorFn } from '@angular/common/http';

const SESSION_KEY = 'nvb-demo.api-session';

/**
 * The demo API keeps what a visitor creates in a sandbox of its own, chosen by this
 * header. One id per browser tab session, so a reload keeps the records and a new tab
 * starts clean.
 */
export function demoApiSessionId(): string {
  try {
    const stored = sessionStorage.getItem(SESSION_KEY);
    if (stored) {
      return stored;
    }
    const created = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return '';
  }
}

export const demoSessionInterceptor: HttpInterceptorFn = (request, next) => {
  const path = new URL(request.url, window.location.origin).pathname;
  if (!path.startsWith('/api/') || path.startsWith('/api/demo/')) {
    return next(request);
  }
  const id = demoApiSessionId();
  return next(id ? request.clone({ setHeaders: { 'X-Demo-Session': id } }) : request);
};
