/**
 * A PNG of a rendered element, made in the browser without any library: the element is
 * copied with its computed styles into an SVG foreignObject, drawn onto a canvas and read
 * back. Shadow roots are flattened into the copy, so the runtime's encapsulated elements
 * show up too.
 *
 * Good enough to judge layout, which is what it is for. What it cannot carry it leaves
 * out on purpose: web fonts (an SVG image may load nothing, so system fonts stand in)
 * and images from other origins, which become grey boxes with their alternative text.
 */

const XHTML = 'http://www.w3.org/1999/xhtml';

/** The computed properties copied onto every element: what layout and looks depend on. */
const STYLE_PROPERTIES = [
  'display',
  'position',
  'top',
  'right',
  'bottom',
  'left',
  'z-index',
  'box-sizing',
  'width',
  'height',
  'min-width',
  'min-height',
  'max-width',
  'max-height',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-top-style',
  'border-right-style',
  'border-bottom-style',
  'border-left-style',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'outline-width',
  'outline-style',
  'outline-color',
  'flex-direction',
  'flex-wrap',
  'flex-grow',
  'flex-shrink',
  'flex-basis',
  'order',
  'align-items',
  'align-content',
  'align-self',
  'justify-content',
  'justify-items',
  'justify-self',
  'gap',
  'row-gap',
  'column-gap',
  'grid-template-columns',
  'grid-template-rows',
  'grid-template-areas',
  'grid-auto-flow',
  'grid-auto-columns',
  'grid-auto-rows',
  'grid-column-start',
  'grid-column-end',
  'grid-row-start',
  'grid-row-end',
  'overflow-x',
  'overflow-y',
  'color',
  'background-color',
  'background-image',
  'background-size',
  'background-position',
  'background-repeat',
  'opacity',
  'visibility',
  'box-shadow',
  'transform',
  'transform-origin',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'line-height',
  'letter-spacing',
  'text-align',
  'text-transform',
  'text-decoration-line',
  'text-decoration-color',
  'text-overflow',
  'text-indent',
  'white-space',
  'word-break',
  'overflow-wrap',
  'vertical-align',
  'list-style-type',
  'object-fit',
  'fill',
  'stroke',
  'stroke-width',
  'table-layout',
  'border-collapse',
  'border-spacing',
  'caption-side',
  'content-visibility',
  'accent-color',
];

/** Elements whose content means nothing in a picture, or would load something. */
const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE']);

export interface ICaptureOptions {
  /** Wider pictures are scaled down to this. */
  maxWidth?: number;

  /** Taller content is cut off here, with a note. */
  maxHeight?: number;

  /** Painted behind everything; the element's own background when left out. */
  background?: string;
}

export interface ICaptureResult {
  /** Base64 PNG, no data: prefix. */
  data: string;

  width: number;

  height: number;

  truncated: boolean;

  replacedImages: number;
}

export async function captureElementPng(root: HTMLElement, options: ICaptureOptions = {}): Promise<ICaptureResult> {
  const maxWidth = options.maxWidth ?? 1280;
  const maxHeight = options.maxHeight ?? 5000;
  const width = Math.max(1, Math.ceil(root.scrollWidth || root.getBoundingClientRect().width));
  const counters = { replacedImages: 0, opened: openChain(root) };
  const clone = cloneNode(root, counters) as HTMLElement | null;

  if (!clone) {
    throw new Error('Nothing to capture: the Preview is not on screen.');
  }

  // The copy is laid out on its own, so it must not scroll or clip to the old box.
  clone.style.setProperty('margin', '0');
  clone.style.setProperty('width', `${width}px`);
  clone.style.setProperty('height', 'auto');
  clone.style.setProperty('max-height', 'none');
  clone.style.setProperty('overflow', 'visible');

  // How tall the whole view is once nothing scrolls, measured on the copy itself: the
  // Preview's own box is only as tall as the screen and scrolls the rest.
  const fullHeight = Math.max(1, Math.ceil(measureHeight(clone, width)));
  const height = Math.min(fullHeight, maxHeight);

  const background =
    options.background ?? firstOpaqueBackground(root) ?? '#ffffff';
  const markup = new XMLSerializer().serializeToString(clone);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject x="0" y="0" width="100%" height="100%">${markup}</foreignObject></svg>`;

  const image = new Image();

  image.decoding = 'sync';
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const scale = width > maxWidth ? maxWidth / width : 1;
  const canvas = document.createElement('canvas');

  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);

  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('The browser gave no canvas to draw on.');
  }

  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.drawImage(image, 0, 0);

  const url = canvas.toDataURL('image/png');

  return {
    data: url.slice(url.indexOf(',') + 1),
    width: canvas.width,
    height: canvas.height,
    truncated: fullHeight > maxHeight,
    replacedImages: counters.replacedImages,
  };
}

function cloneNode(node: Node, counters: ICloneState): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return document.createTextNode(node.textContent ?? '');
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const element = node as Element;

  if (SKIPPED_TAGS.has(element.tagName)) {
    return null;
  }

  const computed = getComputedStyle(element);

  if (computed.display === 'none') {
    return null;
  }

  if (element instanceof SVGElement) {
    return cloneSvg(element as SVGSVGElement, computed);
  }

  const replaced = replaceSpecial(element, computed, counters);

  if (replaced) {
    return replaced;
  }

  const tag = element.tagName.includes('-') ? 'div' : element.tagName.toLowerCase();
  const copy = document.createElementNS(XHTML, tag) as HTMLElement;

  copy.setAttribute('style', styleText(computed) + (counters.opened.has(element) ? OPEN_UP : ''));
  copyFormState(element, copy);

  for (const child of childrenOf(element)) {
    const childCopy = cloneNode(child, counters);

    if (childCopy) {
      copy.appendChild(childCopy);
    }
  }

  return copy;
}

/** What renders inside an element: its shadow tree when it has one, slots filled in. */
function childrenOf(element: Element): Node[] {
  if (element instanceof HTMLSlotElement) {
    const assigned = element.assignedNodes({ flatten: true });

    return assigned.length ? assigned : Array.from(element.childNodes);
  }

  const shadow = (element as HTMLElement).shadowRoot;

  return Array.from((shadow ?? element).childNodes);
}

function cloneSvg(element: SVGSVGElement, computed: CSSStyleDeclaration): Node {
  const copy = element.cloneNode(true) as SVGSVGElement;
  const box = element.getBoundingClientRect();

  // currentColor and sizes come from CSS the copy no longer has.
  copy.setAttribute('style', `${styleText(computed)}color:${computed.color};`);

  if (element.tagName.toLowerCase() === 'svg') {
    copy.setAttribute('width', String(box.width));
    copy.setAttribute('height', String(box.height));
  }

  return copy;
}

/** Images, canvases and embeds become something an SVG image can show without loading. */
function replaceSpecial(element: Element, computed: CSSStyleDeclaration, counters: ICloneState): Node | null {
  const tag = element.tagName;

  if (tag === 'CANVAS') {
    try {
      const image = document.createElementNS(XHTML, 'img') as HTMLImageElement;

      image.setAttribute('src', (element as HTMLCanvasElement).toDataURL('image/png'));
      image.setAttribute('style', styleText(computed));

      return image;
    } catch {
      return placeholder(computed, 'chart', counters);
    }
  }

  if (tag === 'IMG') {
    const source = (element as HTMLImageElement).currentSrc || (element as HTMLImageElement).src;

    if (source.startsWith('data:')) {
      const image = document.createElementNS(XHTML, 'img') as HTMLImageElement;

      image.setAttribute('src', source);
      image.setAttribute('style', styleText(computed));

      return image;
    }

    return placeholder(computed, (element as HTMLImageElement).alt || 'image', counters);
  }

  if (tag === 'IFRAME' || tag === 'VIDEO' || tag === 'OBJECT' || tag === 'EMBED') {
    return placeholder(computed, tag.toLowerCase(), counters);
  }

  return null;
}

function placeholder(computed: CSSStyleDeclaration, text: string, counters: ICloneState): Node {
  const box = document.createElementNS(XHTML, 'div') as HTMLElement;

  counters.replacedImages += 1;
  box.setAttribute(
    'style',
    `${styleText(computed)}background:#e5e7eb;color:#4b5563;display:flex;align-items:center;justify-content:center;font:12px sans-serif;overflow:hidden;`,
  );
  box.textContent = text.slice(0, 60);

  return box;
}

/** The value a person typed lives in a property, not in the markup a serializer sees. */
function copyFormState(source: Element, copy: HTMLElement): void {
  if (source instanceof HTMLInputElement) {
    if (source.type === 'checkbox' || source.type === 'radio') {
      if (source.checked) {
        copy.setAttribute('checked', 'checked');
      }
    } else if (source.type !== 'password' && source.type !== 'file') {
      copy.setAttribute('value', source.value);
    }

    if (source.placeholder) {
      copy.setAttribute('placeholder', source.placeholder);
    }

    copy.setAttribute('type', source.type === 'password' ? 'text' : source.type);

    // A password is never put in a picture, not even as dots it could be counted from.
    if (source.type === 'password' && source.value) {
      copy.setAttribute('value', '••••••');
    }

    return;
  }

  if (source instanceof HTMLTextAreaElement) {
    copy.textContent = source.value;

    return;
  }

  if (source instanceof HTMLOptionElement && source.selected) {
    copy.setAttribute('selected', 'selected');
  }
}

/** What a scrolled or height-capped box gets in the copy, so all of its content shows. */
const OPEN_UP = 'height:auto;max-height:none;min-height:0;flex:none;overflow:visible;';

interface ICloneState {
  replacedImages: number;
  /** Boxes to open up: every box that scrolls, and every box between it and the root. */
  opened: Set<Element>;
}

/**
 * A box that scrolls its content is opened up in the copy, together with every box
 * around it up to the root: the Preview's frame has a fixed height and its form body
 * scrolls inside it, so opening the body alone would still be cut at the frame.
 */
function openChain(root: Element): Set<Element> {
  const opened = new Set<Element>();
  const visit = (element: Element): void => {
    const computed = getComputedStyle(element);

    if (/(auto|scroll)/.test(`${computed.overflowY} ${computed.overflow}`) && element.scrollHeight > element.clientHeight + 1) {
      for (let current: Element | null = element; current && !opened.has(current); current = parentAcrossShadow(current)) {
        opened.add(current);

        if (current === root) {
          break;
        }
      }
    }

    for (const child of Array.from((element as HTMLElement).shadowRoot?.children ?? element.children)) {
      visit(child);
    }
  };

  visit(root);

  return opened;
}

function parentAcrossShadow(element: Element): Element | null {
  return element.parentElement ?? ((element.getRootNode() as ShadowRoot).host ?? null);
}

/** Lays the copy out off screen at the given width and reads its height. */
function measureHeight(clone: HTMLElement, width: number): number {
  const host = document.createElement('div');

  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-100000px;top:0;width:${width}px;visibility:hidden;pointer-events:none;contain:layout style;`;
  host.appendChild(clone);
  document.body.appendChild(host);

  try {
    return Math.max(clone.scrollHeight, clone.getBoundingClientRect().height);
  } finally {
    host.remove();
    host.removeChild(clone);
  }
}

function styleText(computed: CSSStyleDeclaration): string {
  let text = '';

  for (const property of STYLE_PROPERTIES) {
    const value = computed.getPropertyValue(property);

    if (!value) {
      continue;
    }

    // Background pictures from elsewhere cannot load inside the image; gradients can.
    if (property === 'background-image' && /url\(/.test(value)) {
      continue;
    }

    text += `${property}:${value};`;
  }

  return text;
}

function firstOpaqueBackground(element: Element | null): string | null {
  for (let current = element; current; current = current.parentElement) {
    const color = getComputedStyle(current).backgroundColor;

    if (color && color !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(color)) {
      return color;
    }
  }

  return null;
}
