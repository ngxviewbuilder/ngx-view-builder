import { DOCUMENT } from '@angular/common';
import { Injectable, inject, SecurityContext } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

@Injectable({
  providedIn: 'root',
})
export class MarkupSecurityService {
  private sanitizer = inject(DomSanitizer);
  private documentRef = inject(DOCUMENT);
  // The list mirrors what a customHtml element lets through, so markup authored
  // there survives a trip through a richTextViewer intact - unwrapping a table,
  // a section or a <font> here would render the very same content differently.
  private readonly richTextAllowedTags = new Set([
    'a',
    'abbr',
    'acronym',
    'address',
    'article',
    'aside',
    'b',
    'bdi',
    'bdo',
    'big',
    'center',
    'blockquote',
    'br',
    'caption',
    'cite',
    'code',
    'col',
    'colgroup',
    'dd',
    'del',
    'dfn',
    'div',
    'dl',
    'dt',
    'em',
    'figcaption',
    'figure',
    'font',
    'footer',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'header',
    'hgroup',
    'hr',
    'iframe',
    'img',
    'i',
    'ins',
    'kbd',
    'label',
    'li',
    'main',
    'mark',
    'menu',
    'nav',
    'ol',
    'p',
    'pre',
    'q',
    'rp',
    'rt',
    'ruby',
    's',
    'samp',
    'section',
    'small',
    'span',
    'strike',
    'strong',
    'sub',
    'sup',
    'table',
    'tbody',
    'td',
    'tfoot',
    'th',
    'thead',
    'time',
    'tr',
    'tt',
    'u',
    'ul',
    'var',
    'video',
  ]);
  private readonly richTextDropTags = new Set([
    'audio',
    'base',
    'button',
    'canvas',
    'embed',
    'form',
    'input',
    'link',
    'math',
    'meta',
    'object',
    'script',
    'select',
    'style',
    'svg',
    'textarea',
  ]);

  sanitizeHtml(markup: string): string {
    const normalized = String(markup ?? '');
    if (!normalized.trim()) {
      return '';
    }
    const stripped = this.sanitizeHtmlForParsing(normalized);
    return this.sanitizer.sanitize(SecurityContext.HTML, stripped) ?? '';
  }

  sanitizeHtmlForParsing(markup: string): string {
    const normalized = String(markup ?? '');
    if (!normalized.trim()) {
      return '';
    }
    return this.stripUnsafeMarkup(normalized);
  }

  // Template markup (custom HTML, list grid cards, header and option templates) is
  // authored in the view, so it keeps what Angular's own sanitizer drops but the
  // template engine needs: `<button>`, the `data-*` attributes `(click)` is turned
  // into, and the inline SVG of `<nvb-icon>`. Everything executable still goes.
  private readonly templateAllowedTags = new Set([
    ...Array.from(this.richTextAllowedTags).filter((tag) => tag !== 'iframe'),
    'area',
    'button',
    'details',
    'dialog',
    'dir',
    'map',
    'picture',
    'source',
    'summary',
    'tbody',
    'track',
    'wbr',
    'audio',
  ]);

  private readonly templateDropTags = new Set([
    'script',
    'style',
    'iframe',
    'frame',
    'frameset',
    'object',
    'embed',
    'link',
    'meta',
    'base',
    'template',
    'noscript',
    'math',
    'form',
    'input',
    'select',
    'textarea',
    'option',
  ]);

  private readonly templateAllowedAttributes = new Set([
    'abbr',
    'accesskey',
    'align',
    'alt',
    'autoplay',
    'border',
    'cellpadding',
    'cellspacing',
    'class',
    'colspan',
    'controls',
    'coords',
    'datetime',
    'dir',
    'disabled',
    'download',
    'headers',
    'height',
    'hidden',
    'href',
    'hreflang',
    'id',
    'kind',
    'label',
    'lang',
    'loop',
    'media',
    'muted',
    'name',
    'open',
    'poster',
    'preload',
    'rel',
    'role',
    'rows',
    'rowspan',
    'scope',
    'shape',
    'size',
    'sizes',
    'span',
    'src',
    'srclang',
    'srcset',
    'start',
    'summary',
    'tabindex',
    'target',
    'title',
    'translate',
    'type',
    'usemap',
    'valign',
    'value',
    'width',
  ]);

  /**
   * Sanitizes rendered template markup. The result is meant to be bound as trusted
   * HTML (see `NvbTemplateHtmlPipe`); running it through Angular's sanitizer again
   * would strip the very parts that make a template work.
   */
  sanitizeTemplateHtml(markup: string): string {
    const normalized = String(markup ?? '');
    if (!normalized.trim()) {
      return '';
    }
    const documentRef = this.documentRef as Document | null;
    if (!documentRef || typeof documentRef.createElement !== 'function') {
      return this.sanitizeHtml(normalized);
    }
    const host = documentRef.createElement('template');
    host.innerHTML = normalized;
    this.scrubTemplateChildren(host.content);
    return host.innerHTML;
  }

  private scrubTemplateChildren(parent: ParentNode): void {
    Array.from(parent.childNodes).forEach((child) => {
      if (child.nodeType === 8) {
        child.parentNode?.removeChild(child);
        return;
      }
      if (child.nodeType !== 1) {
        return;
      }
      const element = child as Element;
      const tagName = String(element.tagName ?? '').toLowerCase();
      if (tagName === 'svg') {
        const cleanSvg = this.sanitizeSvg(element.outerHTML);
        if (!cleanSvg) {
          element.remove();
          return;
        }
        const holder = (this.documentRef as Document).createElement('template');
        holder.innerHTML = cleanSvg;
        element.replaceWith(holder.content);
        return;
      }
      if (this.templateDropTags.has(tagName)) {
        element.remove();
        return;
      }
      // Children first, so an unwrapped element hands over already clean content.
      this.scrubTemplateChildren(element);
      if (!this.templateAllowedTags.has(tagName)) {
        this.unwrapElement(element);
        return;
      }
      this.scrubTemplateAttributes(element, tagName);
    });
  }

  private scrubTemplateAttributes(node: Element, tagName: string): void {
    Array.from(node.attributes).forEach((attribute) => {
      const attributeName = String(attribute.name ?? '').trim().toLowerCase();
      const isAllowed =
        this.templateAllowedAttributes.has(attributeName) ||
        /^data-[a-z0-9_.:-]+$/.test(attributeName) ||
        /^aria-[a-z]+$/.test(attributeName);
      if (!isAllowed) {
        node.removeAttribute(attribute.name);
        return;
      }
      if (attributeName === 'type' && tagName === 'button') {
        // A template button never submits a surrounding form.
        if (!/^(button|reset)$/i.test(attribute.value.trim())) {
          node.setAttribute('type', 'button');
        }
        return;
      }
      if (!this.isUrlAttribute(attributeName) && attributeName !== 'srcset') {
        return;
      }
      if (attributeName === 'srcset') {
        const safe = attribute.value
          .split(',')
          .every((candidate) => this.sanitizeRichTextImageUrl(candidate.trim().split(/\s+/)[0] ?? ''));
        if (!safe) {
          node.removeAttribute(attribute.name);
        }
        return;
      }
      const sanitizedUrl = this.sanitizeGenericElementUrl(tagName, attributeName, attribute.value);
      if (!sanitizedUrl) {
        node.removeAttribute(attribute.name);
      }
    });
    if (tagName === 'button' && !node.hasAttribute('type')) {
      node.setAttribute('type', 'button');
    }
    if (tagName === 'a' && node.getAttribute('target') === '_blank') {
      node.setAttribute('rel', 'noopener noreferrer');
    }
  }

  sanitizeSvg(markup: string): string {
    const normalized = String(markup ?? '');
    if (!normalized.trim()) {
      return '';
    }
    const documentRef = this.documentRef as Document | null;
    if (!documentRef || typeof documentRef.createElement !== 'function') {
      return normalized.includes('<svg') ? normalized : '';
    }
    const host = documentRef.createElement('template');
    host.innerHTML = normalized;
    host.content
      .querySelectorAll('script,style,foreignObject,iframe,object,embed,link,meta,base')
      .forEach((node) => {
        node.remove();
      });
    const svg = host.content.querySelector('svg');
    if (!svg) {
      return '';
    }
    this.scrubSvgElement(svg);
    Array.from(svg.querySelectorAll('*')).forEach((node) => {
      this.scrubSvgElement(node);
    });
    // Without a viewBox an SVG keeps its own size and cannot scale to an icon box.
    if (!svg.hasAttribute('viewBox')) {
      const width = parseFloat(svg.getAttribute('width') ?? '');
      const height = parseFloat(svg.getAttribute('height') ?? '');
      if (width > 0 && height > 0) {
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      }
    }
    return svg.outerHTML;
  }

  sanitizeRichTextHtml(markup: string): string {
    const normalized = String(markup ?? '');
    if (!normalized.trim()) {
      return '';
    }
    const documentRef = this.documentRef as Document | null;
    if (!documentRef || typeof documentRef.createElement !== 'function') {
      return this.sanitizeHtml(normalized);
    }
    const host = documentRef.createElement('template');
    host.innerHTML = normalized;
    Array.from(host.content.querySelectorAll('*')).forEach((node) => {
      this.scrubRichTextElement(node);
    });
    return this.sanitizer.sanitize(SecurityContext.HTML, host.innerHTML) ?? '';
  }

  sanitizeCssText(cssText: string): string {
    return String(cssText ?? '')
      .replace(/@import[\s\S]*?;/gi, '')
      .replace(/expression\s*\([^)]*\)/gi, '')
      .replace(/behavior\s*:[^;]+;?/gi, '')
      .replace(/-moz-binding\s*:[^;]+;?/gi, '')
      .replace(/url\s*\(\s*(['"]?)(?:javascript:|vbscript:|data:)[^)]*\)/gi, 'url()')
      .trim();
  }

  sanitizeNavigationUrl(value: string): string | null {
    return this.sanitizeUrl(value, ['http', 'https', 'mailto', 'tel'], true);
  }

  sanitizeIframeUrl(value: string): string | null {
    return this.sanitizeUrl(value, ['http', 'https'], true);
  }

  /**
   * A file link that came with the data (an upload response, a stored file record) before
   * it is previewed in a frame or followed for a download: http(s), a blob this page made,
   * a same-origin path, or inline data that cannot run script. `javascript:` and inline
   * HTML or SVG never get through.
   */
  sanitizeFileUrl(value: string): string | null {
    const normalized = String(value ?? '')
      .replace(/[\u0000-\u001F\u007F]+/g, '')
      .trim();
    if (!normalized) {
      return null;
    }
    const scheme = this.detectScheme(normalized);
    if (scheme === 'blob') {
      return /^blob:https?:\/\//i.test(normalized) ? normalized : null;
    }
    if (scheme === 'data') {
      const mime = normalized.slice(normalized.indexOf(':') + 1).split(/[;,]/, 1)[0].trim().toLowerCase();
      return !mime || /html|xml|svg|javascript|ecmascript/.test(mime) ? null : normalized;
    }
    return this.sanitizeUrl(normalized, ['http', 'https'], true);
  }

  private sanitizeUrl(
    value: string,
    allowedSchemes: string[],
    allowRelative: boolean,
  ): string | null {
    const normalized = String(value ?? '')
      .replace(/[\u0000-\u001F\u007F]+/g, '')
      .trim();
    if (!normalized) {
      return null;
    }
    const detectedScheme = this.detectScheme(normalized);
    if (detectedScheme && !allowedSchemes.includes(detectedScheme)) {
      return null;
    }
    if (allowRelative && this.isSafeRelativeUrl(normalized)) {
      return normalized;
    }
    const separatorIndex = normalized.indexOf(':');
    if (separatorIndex <= 0) {
      return null;
    }
    const scheme = normalized.slice(0, separatorIndex).replace(/\s+/g, '').toLowerCase();
    if (!allowedSchemes.includes(scheme)) {
      return null;
    }
    if ((scheme === 'http' || scheme === 'https') && !this.isSafeHttpUrl(normalized)) {
      return null;
    }
    const payload = normalized.slice(separatorIndex + 1).trim();
    if ((scheme === 'mailto' || scheme === 'tel') && !payload) {
      return null;
    }
    return normalized;
  }

  private isSafeRelativeUrl(value: string): boolean {
    if (!value) {
      return false;
    }
    if (value.startsWith('//') || value.startsWith('\\\\')) {
      return false;
    }
    return !Boolean(this.detectScheme(value));
  }

  private detectScheme(value: string): string | null {
    const match = String(value ?? '').match(/^([a-zA-Z][a-zA-Z\d+.\-\s]*)\s*:/);
    if (!match) {
      return null;
    }
    const scheme = String(match[1] ?? '')
      .replace(/\s+/g, '')
      .toLowerCase();
    return scheme || null;
  }

  private isSafeHttpUrl(value: string): boolean {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  private stripUnsafeMarkup(markup: string): string {
    const documentRef = this.documentRef as Document | null;
    if (!documentRef || typeof documentRef.createElement !== 'function') {
      return this.stripUnsafeMarkupFallback(markup);
    }
    const host = documentRef.createElement('template');
    host.innerHTML = markup;
    host.content
      .querySelectorAll('script,style,iframe,object,embed,link,meta,base')
      .forEach((node) => {
        node.remove();
      });
    host.content.querySelectorAll('*').forEach((node) => {
      this.scrubElementAttributes(node);
    });
    return host.innerHTML;
  }

  private scrubRichTextElement(node: Element): void {
    const tagName = String(node.tagName ?? '')
      .trim()
      .toLowerCase();
    if (!tagName) {
      node.remove();
      return;
    }
    if (this.richTextDropTags.has(tagName)) {
      node.remove();
      return;
    }
    if (!this.richTextAllowedTags.has(tagName)) {
      this.unwrapElement(node);
      return;
    }
    Array.from(node.attributes).forEach((attribute) => {
      const attributeName = String(attribute.name ?? '')
        .trim()
        .toLowerCase();
      if (!attributeName) {
        return;
      }
      if (attributeName.startsWith('on') || attributeName === 'srcdoc') {
        node.removeAttribute(attribute.name);
        return;
      }
      if (attributeName === 'style') {
        const sanitizedStyle = this.sanitizeRichTextStyle(attribute.value);
        if (sanitizedStyle) {
          node.setAttribute('style', sanitizedStyle);
        } else {
          node.removeAttribute(attribute.name);
        }
        return;
      }
      if (attributeName === 'class') {
        const sanitizedClassName = this.sanitizeRichTextClassNames(attribute.value);
        if (sanitizedClassName) {
          node.setAttribute('class', sanitizedClassName);
        } else {
          node.removeAttribute(attribute.name);
        }
        return;
      }
      if (tagName === 'a' && attributeName === 'href') {
        const sanitizedUrl = this.sanitizeNavigationUrl(attribute.value);
        if (sanitizedUrl) {
          node.setAttribute('href', sanitizedUrl);
        } else {
          node.removeAttribute(attribute.name);
        }
        return;
      }
      if (tagName === 'img' && attributeName === 'src') {
        const sanitizedUrl = this.sanitizeRichTextImageUrl(attribute.value);
        if (sanitizedUrl) {
          node.setAttribute('src', sanitizedUrl);
        } else {
          node.remove();
        }
        return;
      }
      if (tagName === 'iframe' && attributeName === 'src') {
        const sanitizedUrl = this.sanitizeRichTextEmbedUrl(attribute.value);
        if (sanitizedUrl) {
          node.setAttribute('src', sanitizedUrl);
        } else {
          node.remove();
        }
        return;
      }
      if (tagName === 'video' && attributeName === 'src') {
        const sanitizedUrl = this.sanitizeRichTextVideoUrl(attribute.value);
        if (sanitizedUrl) {
          node.setAttribute('src', sanitizedUrl);
        } else {
          node.remove();
        }
        return;
      }
      if (tagName === 'a' && (attributeName === 'target' || attributeName === 'rel')) {
        return;
      }
      if (
        tagName === 'img' &&
        (attributeName === 'alt' ||
          attributeName === 'loading' ||
          attributeName === 'width' ||
          attributeName === 'height')
      ) {
        return;
      }
      if (
        tagName === 'iframe' &&
        (attributeName === 'title' ||
          attributeName === 'loading' ||
          attributeName === 'width' ||
          attributeName === 'height' ||
          attributeName === 'allow' ||
          attributeName === 'allowfullscreen' ||
          attributeName === 'frameborder')
      ) {
        return;
      }
      if (
        tagName === 'video' &&
        (attributeName === 'controls' ||
          attributeName === 'muted' ||
          attributeName === 'loop' ||
          attributeName === 'playsinline' ||
          attributeName === 'preload' ||
          attributeName === 'poster' ||
          attributeName === 'width' ||
          attributeName === 'height')
      ) {
        return;
      }
      if (
        (tagName === 'td' || tagName === 'th') &&
        (attributeName === 'colspan' || attributeName === 'rowspan')
      ) {
        return;
      }
      // Legacy presentation attributes carry no behaviour, and a customHtml
      // element keeps them - dropping them here would repaint the same markup.
      if (
        tagName === 'font' &&
        (attributeName === 'color' || attributeName === 'face' || attributeName === 'size')
      ) {
        return;
      }
      if ((tagName === 'del' || tagName === 'ins') && attributeName === 'datetime') {
        return;
      }
      if (
        (tagName === 'q' || tagName === 'blockquote' || tagName === 'del' || tagName === 'ins') &&
        attributeName === 'cite'
      ) {
        const sanitizedUrl = this.sanitizeNavigationUrl(attribute.value);
        if (sanitizedUrl) {
          node.setAttribute('cite', sanitizedUrl);
        } else {
          node.removeAttribute(attribute.name);
        }
        return;
      }
      if ((tagName === 'col' || tagName === 'colgroup') && attributeName === 'span') {
        return;
      }
      if (attributeName === 'dir' || attributeName === 'lang' || attributeName === 'title') {
        return;
      }
      node.removeAttribute(attribute.name);
    });
    if (tagName === 'a') {
      const anchor = node as HTMLAnchorElement;
      const href = anchor.getAttribute('href');
      if (href) {
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener noreferrer');
      } else {
        anchor.removeAttribute('target');
        anchor.removeAttribute('rel');
      }
      return;
    }
    if (tagName === 'img') {
      const image = node as HTMLImageElement;
      const src = image.getAttribute('src');
      if (!src) {
        image.remove();
        return;
      }
      image.removeAttribute('href');
      image.removeAttribute('target');
      image.removeAttribute('rel');
      return;
    }
    if (tagName === 'iframe') {
      const frame = node as HTMLIFrameElement;
      const src = frame.getAttribute('src');
      if (!src) {
        frame.remove();
        return;
      }
      frame.removeAttribute('href');
      frame.removeAttribute('target');
      frame.removeAttribute('rel');
      return;
    }
    if (tagName === 'video') {
      const video = node as HTMLVideoElement;
      const src = video.getAttribute('src');
      if (!src) {
        video.remove();
        return;
      }
      video.removeAttribute('href');
      video.removeAttribute('target');
      video.removeAttribute('rel');
      return;
    }
    node.removeAttribute('href');
    node.removeAttribute('target');
    node.removeAttribute('rel');
  }

  /**
   * Any plain class token is kept, not just the editor's own `nvb-rt-` ones: the
   * rules behind them come from a stylesheet that is sanitized and scoped
   * separately, and dropping the hooks would strip the styling off content
   * authored in a customHtml element.
   */
  private sanitizeRichTextClassNames(value: string): string {
    return String(value ?? '')
      .split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => /^[a-z_][a-z0-9_-]*$/i.test(token))
      .filter((token, index, list) => list.indexOf(token) === index)
      .join(' ');
  }

  private unwrapElement(node: Element): void {
    const parent = node.parentNode;
    if (!parent) {
      node.remove();
      return;
    }
    while (node.firstChild) {
      parent.insertBefore(node.firstChild, node);
    }
    parent.removeChild(node);
  }

  private sanitizeRichTextStyle(styleValue: string): string {
    const sanitizedDeclarations = String(styleValue ?? '')
      .split(';')
      .map((declaration) => declaration.trim())
      .filter(Boolean)
      .map((declaration) => {
        const separatorIndex = declaration.indexOf(':');
        if (separatorIndex <= 0) {
          return null;
        }
        const property = declaration.slice(0, separatorIndex).trim().toLowerCase();
        const value = declaration.slice(separatorIndex + 1).trim();
        if (!this.isAllowedRichTextStyle(property, value)) {
          return null;
        }
        return `${property}: ${value}`;
      })
      .filter((value): value is string => Boolean(value));
    return sanitizedDeclarations.join('; ');
  }

  private isAllowedRichTextStyle(property: string, value: string): boolean {
    const normalizedValue = String(value ?? '').trim();
    if (!normalizedValue) {
      return false;
    }
    if (
      /(?:expression|url\s*\(|javascript:|vbscript:|data:|@import|behavior\s*:)/i.test(
        normalizedValue,
      )
    ) {
      return false;
    }
    switch (property) {
      case 'font-weight':
        return /^(normal|bold|[1-9]00)$/i.test(normalizedValue);
      case 'font-style':
        return /^(normal|italic|oblique)$/i.test(normalizedValue);
      case 'text-decoration':
        return /^(none|underline|line-through|underline line-through|line-through underline)$/i.test(
          normalizedValue,
        );
      case 'text-align':
        return /^(left|center|right|justify|start|end)$/i.test(normalizedValue);
      case 'color':
      case 'background-color':
        return this.isAllowedColorValue(normalizedValue);
      case 'font-size':
      case 'padding-left':
      case 'padding-right':
      case 'padding-top':
      case 'padding-bottom':
      case 'margin-left':
      case 'margin-right':
      case 'margin-top':
      case 'margin-bottom':
      case 'border-radius':
      case 'border-width':
      case 'gap':
      case 'row-gap':
      case 'column-gap':
      case 'width':
      case 'height':
      case 'min-width':
      case 'min-height':
      case 'max-width':
      case 'max-height':
      case 'letter-spacing':
        return /^-?\d+(\.\d+)?(px|rem|em|%)$/i.test(normalizedValue);
      case 'margin':
      case 'padding':
        return /^-?\d+(\.\d+)?(px|rem|em|%)(\s+-?\d+(\.\d+)?(px|rem|em|%)){0,3}$/i.test(
          normalizedValue,
        );
      case 'line-height':
        return /^\d+(\.\d+)?(px|rem|em|%)?$/i.test(normalizedValue);
      case 'opacity':
        return /^(0|1|0?\.\d+)$/.test(normalizedValue);
      case 'border-style':
        return /^(none|solid|dashed|dotted|double)$/i.test(normalizedValue);
      case 'border-color':
        return this.isAllowedColorValue(normalizedValue);
      case 'border':
      case 'border-top':
      case 'border-right':
      case 'border-bottom':
      case 'border-left':
        return /^\d+(\.\d+)?(px|rem|em)\s+(none|solid|dashed|dotted|double)(\s+\S+)?$/i.test(
          normalizedValue,
        );
      case 'text-transform':
        return /^(none|uppercase|lowercase|capitalize)$/i.test(normalizedValue);
      case 'vertical-align':
        return /^(baseline|top|middle|bottom|sub|super|text-top|text-bottom)$/i.test(
          normalizedValue,
        );
      case 'white-space':
        return /^(normal|nowrap|pre|pre-wrap|pre-line|break-spaces)$/i.test(normalizedValue);
      case 'border-collapse':
        return /^(collapse|separate)$/i.test(normalizedValue);
      case 'justify-content':
      case 'align-items':
        return /^(flex-start|flex-end|center|space-between|space-around|space-evenly|start|end|stretch|baseline)$/i.test(
          normalizedValue,
        );
      case 'flex-direction':
        return /^(row|row-reverse|column|column-reverse)$/i.test(normalizedValue);
      case 'flex-wrap':
        return /^(nowrap|wrap|wrap-reverse)$/i.test(normalizedValue);
      case 'font-family':
        return /^[a-z0-9\s,"'\-]+$/i.test(normalizedValue);
      case 'list-style-type':
        return /^(decimal|disc|circle|square|lower-alpha|upper-alpha|lower-roman|upper-roman|none)$/i.test(
          normalizedValue,
        );
      case 'list-style-position':
        return /^(inside|outside)$/i.test(normalizedValue);
      case 'direction':
        return /^(ltr|rtl)$/i.test(normalizedValue);
      case 'display':
        return /^(block|inline-block|inline|inline-flex|flex|grid|table|table-row|table-cell|list-item|none)$/i.test(
          normalizedValue,
        );
      case 'float':
        return /^(left|right|none)$/i.test(normalizedValue);
      case 'clear':
        return /^(left|right|both|none)$/i.test(normalizedValue);
      case 'unicode-bidi':
        return /^(normal|plaintext|embed|isolate|bidi-override|isolate-override)$/i.test(
          normalizedValue,
        );
      default:
        return false;
    }
  }

  private isAllowedColorValue(value: string): boolean {
    return /^(#[0-9a-f]{3,8}|rgba?\([\d\s,.%]+\)|hsla?\([\d\s,.%]+\)|[a-z]+)$/i.test(
      String(value ?? '').trim(),
    );
  }

  private sanitizeRichTextImageUrl(value: string): string | null {
    const normalized = String(value ?? '')
      .replace(/[\u0000-\u001F\u007F]+/g, '')
      .trim();
    if (!normalized) {
      return null;
    }
    if (/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i.test(normalized)) {
      return normalized.replace(/\s+/g, '');
    }
    return this.sanitizeUrl(normalized, ['http', 'https'], true);
  }

  private sanitizeRichTextVideoUrl(value: string): string | null {
    const normalized = String(value ?? '')
      .replace(/[\u0000-\u001F\u007F]+/g, '')
      .trim();
    if (!normalized) {
      return null;
    }
    return this.sanitizeUrl(normalized, ['http', 'https'], true);
  }

  private sanitizeRichTextEmbedUrl(value: string): string | null {
    const normalized = String(value ?? '')
      .replace(/[\u0000-\u001F\u007F]+/g, '')
      .trim();
    if (!normalized) {
      return null;
    }
    const sanitized = this.sanitizeUrl(normalized, ['http', 'https'], true);
    if (!sanitized) {
      return null;
    }
    try {
      const parsed = new URL(sanitized, 'https://example.local');
      const host = parsed.hostname.toLowerCase();
      // The editor's embed tool rewrites watch pages into these player addresses, so
      // the allow list has to name the same hosts or the frame is dropped on save.
      if (
        host === 'www.youtube.com' ||
        host === 'youtube.com' ||
        host === 'www.youtube-nocookie.com' ||
        host === 'youtube-nocookie.com' ||
        host === 'player.vimeo.com'
      ) {
        return sanitized;
      }
      return null;
    } catch {
      return null;
    }
  }

  private scrubSvgElement(node: Element): void {
    const tagName = String(node.tagName ?? '')
      .trim()
      .toLowerCase();
    const allowedTags = new Set([
      'svg',
      'path',
      'g',
      'circle',
      'rect',
      'line',
      'polyline',
      'polygon',
      'ellipse',
      'defs',
      'clippath',
      'title',
      'desc',
    ]);
    if (!allowedTags.has(tagName)) {
      node.remove();
      return;
    }
    const allowedAttributes = new Set([
      'xmlns',
      'viewbox',
      'width',
      'height',
      'fill',
      'fill-rule',
      'fill-opacity',
      'stroke',
      'stroke-width',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
      'stroke-dasharray',
      'stroke-dashoffset',
      'stroke-opacity',
      'd',
      'transform',
      'opacity',
      'cx',
      'cy',
      'r',
      'rx',
      'ry',
      'x',
      'y',
      'x1',
      'y1',
      'x2',
      'y2',
      'points',
      'id',
      'clip-path',
      'mask',
      'preserveaspectratio',
      'focusable',
      'aria-hidden',
      'role',
      'class',
      'version',
    ]);
    Array.from(node.attributes).forEach((attribute) => {
      const attributeName = String(attribute.name ?? '')
        .trim()
        .toLowerCase();
      const attributeValue = String(attribute.value ?? '').trim();
      if (
        !attributeName ||
        attributeName.startsWith('on') ||
        attributeName === 'style' ||
        attributeName === 'href' ||
        attributeName === 'xlink:href'
      ) {
        node.removeAttribute(attribute.name);
        return;
      }
      if (!allowedAttributes.has(attributeName)) {
        node.removeAttribute(attribute.name);
        return;
      }
      if (
        (attributeName === 'clip-path' || attributeName === 'mask') &&
        attributeValue &&
        !/^url\(#[-\w]+\)$/i.test(attributeValue)
      ) {
        node.removeAttribute(attribute.name);
        return;
      }
      if (
        /(javascript:|vbscript:|data:|expression\s*\(|behavior\s*:|@import|url\s*\((?!#))/i.test(
          attributeValue,
        )
      ) {
        node.removeAttribute(attribute.name);
      }
    });
  }

  private scrubElementAttributes(node: Element): void {
    const tagName = String(node.tagName ?? '')
      .trim()
      .toLowerCase();
    Array.from(node.attributes).forEach((attribute) => {
      const attributeName = String(attribute.name ?? '')
        .trim()
        .toLowerCase();
      if (!attributeName) {
        return;
      }
      if (
        attributeName.startsWith('on') ||
        attributeName === 'style' ||
        attributeName === 'srcdoc'
      ) {
        node.removeAttribute(attribute.name);
        return;
      }
      if (!this.isUrlAttribute(attributeName)) {
        return;
      }
      const sanitizedUrl = this.sanitizeGenericElementUrl(tagName, attributeName, attribute.value);
      if (!sanitizedUrl) {
        node.removeAttribute(attribute.name);
      }
    });
  }

  private sanitizeGenericElementUrl(
    tagName: string,
    attributeName: string,
    value: string,
  ): string | null {
    if (tagName === 'img' && attributeName === 'src') {
      return this.sanitizeRichTextImageUrl(value);
    }
    if (tagName === 'video' && attributeName === 'src') {
      return this.sanitizeRichTextVideoUrl(value);
    }
    if (tagName === 'video' && attributeName === 'poster') {
      return this.sanitizeRichTextImageUrl(value);
    }
    if (tagName === 'iframe' && attributeName === 'src') {
      return this.sanitizeIframeUrl(value);
    }
    if (attributeName === 'src') {
      return this.sanitizeIframeUrl(value);
    }
    return this.sanitizeNavigationUrl(value);
  }

  private isUrlAttribute(value: string): boolean {
    return (
      value === 'href' ||
      value === 'src' ||
      value === 'xlink:href' ||
      value === 'action' ||
      value === 'formaction' ||
      value === 'poster' ||
      value === 'data'
    );
  }

  private stripUnsafeMarkupFallback(markup: string): string {
    return String(markup ?? '')
      .replace(
        /<\s*(script|style|iframe|object|embed|link|meta|base)\b[\s\S]*?<\s*\/\s*\1\s*>/gi,
        '',
      )
      .replace(/<\s*(script|style|iframe|object|embed|link|meta|base)\b[^>]*\/?>/gi, '')
      .replace(/\son[a-z0-9_-]+\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '')
      .replace(/\sstyle\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '')
      .replace(/\ssrcdoc\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '');
  }
}
