const DRAG_DEBUG_STORAGE_KEY = 'ngx-view-builder.drag-debug';
const DRAG_DEBUG_GLOBAL_FLAG = '__NGX_VIEW_BUILDER_DRAG_DEBUG__';
const DRAG_DEBUG_LOG_BUFFER_KEY = '__NGX_VIEW_BUILDER_DRAG_DEBUG_LOGS__';
const dragDebugThrottleMap = new Map<string, number>();

interface IDragDebugEntry {
  timestamp: string;
  scope: string;
  phase: string;
  details?: Record<string, unknown>;
}

export function isDragDebugEnabled(): boolean {
  const globalScope = getGlobalScope() as Record<string, unknown> | null;
  if (globalScope && globalScope[DRAG_DEBUG_GLOBAL_FLAG] === true) {
    return true;
  }
  return (
    readStorageFlag(resolveStorage('localStorage')) ||
    readStorageFlag(resolveStorage('sessionStorage'))
  );
}

export function logDragDebug(
  scope: string,
  phase: string,
  details?: Record<string, unknown>,
): void {
  if (!isDragDebugEnabled()) {
    return;
  }
  const entry: IDragDebugEntry = {
    timestamp: new Date().toISOString(),
    scope,
    phase,
    details,
  };
  appendDragDebugEntry(entry);
  console.debug(`[NgxViewBuilder DragDebug] ${scope}:${phase}`, details ?? {});
}

export function logDragDebugThrottled(
  scope: string,
  phase: string,
  details?: Record<string, unknown>,
  intervalMs = 160,
): void {
  if (!isDragDebugEnabled()) {
    return;
  }
  const key = `${scope}:${phase}`;
  const now = Date.now();
  const lastTime = dragDebugThrottleMap.get(key) ?? 0;
  if (now - lastTime < intervalMs) {
    return;
  }
  dragDebugThrottleMap.set(key, now);
  logDragDebug(scope, phase, details);
}

export function describeDragEvent(event: DragEvent | null | undefined): Record<string, unknown> {
  if (!event) {
    return {};
  }
  return {
    type: event.type,
    clientX: Number.isFinite(event.clientX) ? event.clientX : null,
    clientY: Number.isFinite(event.clientY) ? event.clientY : null,
    defaultPrevented: event.defaultPrevented,
    target: describeEventTarget(event.target),
    currentTarget: describeEventTarget(event.currentTarget),
    dataTransferTypes: Array.from(event.dataTransfer?.types ?? []),
    effectAllowed: event.dataTransfer?.effectAllowed ?? '',
    dropEffect: event.dataTransfer?.dropEffect ?? '',
  };
}

export function describeMouseEvent(event: MouseEvent | null | undefined): Record<string, unknown> {
  if (!event) {
    return {};
  }
  return {
    type: event.type,
    button: event.button,
    buttons: event.buttons,
    clientX: Number.isFinite(event.clientX) ? event.clientX : null,
    clientY: Number.isFinite(event.clientY) ? event.clientY : null,
    target: describeEventTarget(event.target),
    currentTarget: describeEventTarget(event.currentTarget),
  };
}

export function describeEventTarget(target: EventTarget | null | undefined): string | null {
  if (!target || typeof Element === 'undefined' || !(target instanceof Element)) {
    return null;
  }
  const tag = String(target.tagName ?? '').toLowerCase();
  const id = String(target.id ?? '').trim();
  const className = String(target.className ?? '')
    .trim()
    .split(/\s+/)
    .filter((value) => value.length > 0)
    .slice(0, 3)
    .join('.');
  const testId = String(target.getAttribute('data-testid') ?? '').trim();
  const draggable = String(target.getAttribute('draggable') ?? '').trim();
  return [
    tag,
    id ? `#${id}` : '',
    className ? `.${className}` : '',
    testId ? `[${testId}]` : '',
    draggable ? `{draggable=${draggable}}` : '',
  ]
    .filter((value) => value.length > 0)
    .join('');
}

function appendDragDebugEntry(entry: IDragDebugEntry): void {
  const globalScope = getGlobalScope() as Record<string, unknown> | null;
  if (!globalScope) {
    return;
  }
  const currentValue = globalScope[DRAG_DEBUG_LOG_BUFFER_KEY];
  const buffer = Array.isArray(currentValue) ? [...(currentValue as IDragDebugEntry[])] : [];
  buffer.push(entry);
  if (buffer.length > 200) {
    buffer.splice(0, buffer.length - 200);
  }
  globalScope[DRAG_DEBUG_LOG_BUFFER_KEY] = buffer;
}

function getGlobalScope(): typeof globalThis | null {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  return globalThis;
}

function resolveStorage(key: 'localStorage' | 'sessionStorage'): Storage | undefined {
  const globalScope = getGlobalScope() as Record<string, unknown> | null;
  if (!globalScope) {
    return undefined;
  }
  return globalScope[key] as Storage | undefined;
}

function readStorageFlag(storage: Storage | undefined): boolean {
  if (!storage) {
    return false;
  }
  try {
    const raw = String(storage.getItem(DRAG_DEBUG_STORAGE_KEY) ?? '')
      .trim()
      .toLowerCase();
    return raw === '1' || raw === 'true' || raw === 'on' || raw === 'yes';
  } catch {
    return false;
  }
}
