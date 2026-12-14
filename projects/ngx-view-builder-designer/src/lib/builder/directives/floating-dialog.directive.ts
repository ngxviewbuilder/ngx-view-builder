import {
  AfterViewInit,
  Directive,
  ElementRef,
  Input,
  NgZone,
  OnDestroy,
  inject,
} from '@angular/core';
import { BuilderViewportService } from '../services/builder-viewport.service';

interface IFloatingState {
  moved: boolean;

  x: number;

  y: number;

  width: number;

  height: number;
}

type ResizeEdge = 'e' | 's' | 'se';

const MIN_DIALOG_WIDTH = 360;

const MIN_DIALOG_HEIGHT = 220;

const EDGE_THICKNESS = 8;

const CORNER_SIZE = 18;

const STORAGE_PREFIX = 'nvb.floatingDialog.';

/**
 * Makes a modal backdrop + dialog pair behave like a window: dragged by its
 * header, resized from its right edge, bottom edge or bottom-right corner, and
 * remembering where it was left.
 *
 * Until the user touches it the dialog is an ordinary centered modal. The moment
 * it is moved or resized the backdrop stops dimming and stops swallowing clicks,
 * so the editor underneath stays usable - which is the whole point of pushing a
 * dialog aside.
 *
 * Styles are written inline on purpose: the directive is used from components
 * with encapsulated styles, and a stylesheet shipped from here would not reach
 * their DOM.
 */
@Directive({
  selector: '[nvbFloatingDialog]',
})
export class FloatingDialogDirective implements AfterViewInit, OnDestroy {
  /** Storage key so each dialog remembers its own position and size. */
  @Input('nvbFloatingDialog') dialogKey = '';

  private readonly hostRef = inject(ElementRef<HTMLElement>);

  private readonly zone = inject(NgZone);

  private readonly viewport = inject(BuilderViewportService);

  private dialogElement: HTMLElement | null = null;

  private handleElement: HTMLElement | null = null;

  private state: IFloatingState = { moved: false, x: 0, y: 0, width: 0, height: 0 };

  private dragOffsetX = 0;

  private dragOffsetY = 0;

  private readonly resizeHandles = new Map<ResizeEdge, HTMLElement>();

  private readonly disposers: Array<() => void> = [];

  ngAfterViewInit(): void {
    const host = this.hostRef.nativeElement;
    this.dialogElement = host.firstElementChild as HTMLElement | null;
    // A phone has no room to push a dialog aside: it stays a plain modal there, and a
    // position saved on a wide screen is not applied.
    if (!this.dialogElement || this.viewport.compact()) {
      return;
    }
    this.handleElement = this.resolveDragHandle(this.dialogElement);
    const storedState = this.readStoredState();
    this.zone.runOutsideAngular(() => {
      this.attachDragHandle();
      this.attachResizeHandles();
      if (storedState) {
        this.state = storedState;
        this.applyFloatingState();
      }
      // The dialog is centered by CSS on the first frame, so the handles can only
      // be placed once the browser has laid it out.
      requestAnimationFrame(() => this.syncResizeHandles());
      const onWindowResize = () => this.syncResizeHandles();
      window.addEventListener('resize', onWindowResize);
      this.disposers.push(() => window.removeEventListener('resize', onWindowResize));
    });
  }

  ngOnDestroy(): void {
    this.disposers.forEach((dispose) => dispose());
    this.disposers.length = 0;
    this.resizeHandles.forEach((handle) => handle.remove());
    this.resizeHandles.clear();
    this.suppressTextSelection(false);
  }

  // ---------------------------------------------------------------------------
  // Dragging
  // ---------------------------------------------------------------------------

  /**
   * The handle must be the dialog's title bar and nothing more. Some dialogs put
   * their whole body in a single wrapper element, so falling back to the first
   * child would turn the entire dialog - code editor included - into a drag
   * surface and make it impossible to type in.
   */
  private resolveDragHandle(dialog: HTMLElement): HTMLElement | null {
    const explicitHandle = dialog.querySelector('[data-dialog-handle]') as HTMLElement | null;
    if (explicitHandle) {
      return explicitHandle;
    }
    const headerCandidate = dialog.querySelector(
      ':scope > header, :scope > [class*="header"], :scope > * > header, :scope > * > [class*="header"]',
    ) as HTMLElement | null;
    if (headerCandidate) {
      return headerCandidate;
    }
    const firstChild = dialog.firstElementChild as HTMLElement | null;
    // A lone wrapper is the body, not a title bar - better no dragging than a
    // dialog that cannot be used.
    return dialog.childElementCount > 1 ? firstChild : null;
  }

  private attachDragHandle(): void {
    const handle = this.handleElement;
    if (!handle) {
      return;
    }
    handle.style.cursor = 'move';
    handle.style.touchAction = 'none';
    this.listen(handle, 'pointerdown', (event) => this.startDrag(event as PointerEvent));
  }

  private startDrag(event: PointerEvent): void {
    if (event.button !== 0 || !this.dialogElement) {
      return;
    }
    // Controls and anything editable stay usable: a drag here would swallow the
    // click and, through preventDefault, the focus with it.
    const target = event.target as HTMLElement | null;
    if (
      target?.closest(
        'button, input, select, textarea, a, [contenteditable="true"], .cm-editor, .cm-content',
      )
    ) {
      return;
    }
    const rect = this.dialogElement.getBoundingClientRect();
    this.dragOffsetX = event.clientX - rect.left;
    this.dragOffsetY = event.clientY - rect.top;
    this.captureCurrentGeometry(rect);
    this.applyFloatingState();

    this.beginPointerSequence((moveEvent) => {
      this.state = {
        ...this.state,
        x: moveEvent.clientX - this.dragOffsetX,
        y: moveEvent.clientY - this.dragOffsetY,
      };
      this.applyFloatingState();
    });
    event.preventDefault();
  }

  // ---------------------------------------------------------------------------
  // Resizing
  // ---------------------------------------------------------------------------

  private attachResizeHandles(): void {
    (['e', 's', 'se'] as ResizeEdge[]).forEach((edge) => this.createResizeHandle(edge));
  }

  /**
   * The handles live on the backdrop, not inside the dialog: the dialogs clip
   * their own overflow and their bodies (code editors especially) build their own
   * stacking contexts, so a handle placed inside was either clipped away or
   * buried. On the backdrop they are plain fixed-position overlays tracking the
   * dialog box.
   */
  private createResizeHandle(edge: ResizeEdge): void {
    const handle = document.createElement('div');
    handle.setAttribute('data-dialog-resize', edge);
    Object.assign(handle.style, {
      position: 'fixed',
      zIndex: '2147483646',
      touchAction: 'none',
      pointerEvents: 'auto',
      cursor: edge === 'e' ? 'ew-resize' : edge === 's' ? 'ns-resize' : 'nwse-resize',
    });
    if (edge === 'se') {
      // A visible grip, otherwise the only hint is the cursor.
      handle.style.background =
        'linear-gradient(135deg, transparent 0 55%, rgb(148 163 184 / 75%) 55% 65%, ' +
        'transparent 65% 78%, rgb(148 163 184 / 75%) 78% 88%, transparent 88%)';
    }
    this.hostRef.nativeElement.appendChild(handle);
    this.resizeHandles.set(edge, handle);
    this.listen(handle, 'pointerdown', (event) => this.startResize(event as PointerEvent, edge));
    // Several backdrops close the dialog on click - grabbing a handle must not.
    this.listen(handle, 'click', (event) => event.stopPropagation());
  }

  /** Keeps the handles glued to the dialog's current box. */
  private syncResizeHandles(): void {
    const dialog = this.dialogElement;
    if (!dialog || this.resizeHandles.size === 0) {
      return;
    }
    const rect = dialog.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    const east = this.resizeHandles.get('e');
    if (east) {
      east.style.left = `${rect.right - EDGE_THICKNESS}px`;
      east.style.top = `${rect.top}px`;
      east.style.width = `${EDGE_THICKNESS}px`;
      east.style.height = `${Math.max(0, rect.height - CORNER_SIZE)}px`;
    }
    const south = this.resizeHandles.get('s');
    if (south) {
      south.style.left = `${rect.left}px`;
      south.style.top = `${rect.bottom - EDGE_THICKNESS}px`;
      south.style.width = `${Math.max(0, rect.width - CORNER_SIZE)}px`;
      south.style.height = `${EDGE_THICKNESS}px`;
    }
    const corner = this.resizeHandles.get('se');
    if (corner) {
      corner.style.left = `${rect.right - CORNER_SIZE}px`;
      corner.style.top = `${rect.bottom - CORNER_SIZE}px`;
      corner.style.width = `${CORNER_SIZE}px`;
      corner.style.height = `${CORNER_SIZE}px`;
    }
  }

  private startResize(event: PointerEvent, edge: ResizeEdge): void {
    if (event.button !== 0 || !this.dialogElement) {
      return;
    }
    const rect = this.dialogElement.getBoundingClientRect();
    this.captureCurrentGeometry(rect);
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth = rect.width;
    const startHeight = rect.height;
    this.applyFloatingState();

    this.beginPointerSequence((moveEvent) => {
      const nextWidth =
        edge === 's' ? startWidth : startWidth + (moveEvent.clientX - startX);
      const nextHeight =
        edge === 'e' ? startHeight : startHeight + (moveEvent.clientY - startY);
      this.state = { ...this.state, width: nextWidth, height: nextHeight };
      this.applyFloatingState();
    });
    event.preventDefault();
    event.stopPropagation();
  }

  // ---------------------------------------------------------------------------
  // Geometry
  // ---------------------------------------------------------------------------

  /**
   * Freezes the dialog where the browser had centered it, so the first drag or
   * resize continues from the current box instead of jumping to a default one.
   */
  private captureCurrentGeometry(rect: DOMRect): void {
    if (this.state.moved) {
      return;
    }
    this.state = {
      moved: true,
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height,
    };
  }

  private applyFloatingState(): void {
    const host = this.hostRef.nativeElement;
    const dialog = this.dialogElement;
    if (!dialog || !this.state.moved) {
      return;
    }
    // No dimming, no blur and no pointer trap once the dialog has been moved:
    // the editor underneath keeps scrolling, selecting and reacting.
    host.classList.add('nvb-floating-dialog--free');
    host.style.setProperty('background', 'transparent', 'important');
    host.style.setProperty('backdrop-filter', 'none', 'important');
    host.style.setProperty('pointer-events', 'none');

    const width = Math.max(MIN_DIALOG_WIDTH, Math.round(this.state.width));
    const height = Math.max(MIN_DIALOG_HEIGHT, Math.round(this.state.height));
    // Always leave the header reachable, whatever the window size.
    const x = Math.min(Math.max(0, Math.round(this.state.x)), Math.max(0, window.innerWidth - 80));
    const y = Math.min(Math.max(0, Math.round(this.state.y)), Math.max(0, window.innerHeight - 48));

    dialog.style.position = 'fixed';
    dialog.style.left = `${x}px`;
    dialog.style.top = `${y}px`;
    dialog.style.removeProperty('right');
    dialog.style.removeProperty('bottom');
    dialog.style.width = `${width}px`;
    dialog.style.maxWidth = 'none';
    dialog.style.height = `${height}px`;
    dialog.style.maxHeight = 'none';
    dialog.style.pointerEvents = 'auto';
    this.syncResizeHandles();
  }

  // ---------------------------------------------------------------------------
  // Pointer plumbing
  // ---------------------------------------------------------------------------

  private beginPointerSequence(onMove: (event: PointerEvent) => void): void {
    this.suppressTextSelection(true);
    const move = (event: PointerEvent) => onMove(event);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      this.suppressTextSelection(false);
      this.writeStoredState();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  private listen(target: HTMLElement, type: string, handler: (event: Event) => void): void {
    target.addEventListener(type, handler);
    this.disposers.push(() => target.removeEventListener(type, handler));
  }

  /** Without this a drag paints a text selection right across the editor. */
  private suppressTextSelection(active: boolean): void {
    const body = document.body;
    if (!body) {
      return;
    }
    if (active) {
      body.style.userSelect = 'none';
      return;
    }
    body.style.removeProperty('user-select');
  }

  // ---------------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------------

  private readStoredState(): IFloatingState | null {
    const key = this.resolveStorageKey();
    if (!key) {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<IFloatingState>;
      const width = Number(parsed?.width);
      const height = Number(parsed?.height);
      const x = Number(parsed?.x);
      const y = Number(parsed?.y);
      if (![width, height, x, y].every((value) => Number.isFinite(value))) {
        return null;
      }
      return { moved: true, x, y, width, height };
    } catch {
      return null;
    }
  }

  private writeStoredState(): void {
    const key = this.resolveStorageKey();
    if (!key || !this.state.moved) {
      return;
    }
    try {
      window.localStorage.setItem(key, JSON.stringify(this.state));
    } catch {}
  }

  private resolveStorageKey(): string {
    const normalizedKey = String(this.dialogKey ?? '').trim();
    return normalizedKey ? `${STORAGE_PREFIX}${normalizedKey}` : '';
  }
}
