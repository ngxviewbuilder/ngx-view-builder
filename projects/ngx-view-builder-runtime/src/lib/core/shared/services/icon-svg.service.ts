import { Injectable, inject, signal } from '@angular/core';
import {
  getMaterialSymbolSvg,
  listMaterialSymbolNames,
  MATERIAL_SYMBOLS_SVG_MAP,
  resolveMaterialSymbolName,
} from '../datasets/material-symbols-icons.dataset';
import { MarkupSecurityService } from './markup-security.service';

export interface INgxViewBuilderSvgIconDirectoryConfig {
  basePath: string;

  names: string[];

  extension?: string;

  /**
   * Namespaces the registered names: `prefix: 'acme'` loads `invoice.svg` and registers it
   * as `acmeInvoice`. The files themselves are looked up by their plain names.
   */
  prefix?: string;

  overwrite?: boolean;
}

export interface INgxViewBuilderSvgIconDirectoryLoadResult {
  loaded: string[];

  failed: string[];
}

/** True when an icon value is SVG markup rather than an icon name. */
export function isInlineSvgIcon(value: unknown): boolean {
  return /^\s*<svg[\s>]/i.test(String(value ?? ''));
}

export interface INgxViewBuilderIconNames {
  /** The icons the library ships, aliases included. */
  builtIn: string[];

  /** The icons the host registered; a name in both lists draws the host's icon. */
  registered: string[];
}

@Injectable({
  providedIn: 'root',
})
export class IconSvgService {
  private customSvgMap = new Map<string, string>();

  private sanitizedSvgCache = new Map<string, string>();

  private trackedRoots = new Set<HTMLElement | ShadowRoot>();

  private baseStyledRoots = new WeakSet<HTMLElement | ShadowRoot>();

  private iconRegistryVersion = signal(0);

  private markupSecurityService = inject(MarkupSecurityService);

  readonly iconSetVersion = this.iconRegistryVersion.asReadonly();

  getSvg(name: string | null | undefined): string {
    const normalizedName = this.normalizeIconName(name);
    const resolvedMaterialName = resolveMaterialSymbolName(normalizedName);
    const cacheKey = `${normalizedName}|${resolvedMaterialName}`;
    const cached = this.sanitizedSvgCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    const directCustom = this.customSvgMap.get(normalizedName);
    const sanitizedDirect = directCustom
      ? this.markupSecurityService.sanitizeSvg(directCustom)
      : '';
    if (directCustom) {
      this.sanitizedSvgCache.set(cacheKey, sanitizedDirect);
      return sanitizedDirect;
    }
    const resolvedCustom = this.customSvgMap.get(resolvedMaterialName);
    const sanitizedResolved = resolvedCustom
      ? this.markupSecurityService.sanitizeSvg(resolvedCustom)
      : '';
    if (resolvedCustom) {
      this.sanitizedSvgCache.set(cacheKey, sanitizedResolved);
      return sanitizedResolved;
    }
    const sanitizedDefault = this.markupSecurityService.sanitizeSvg(
      getMaterialSymbolSvg(resolvedMaterialName) ?? '',
    );
    this.sanitizedSvgCache.set(cacheKey, sanitizedDefault);
    return sanitizedDefault;
  }

  /** Every icon name that draws an icon, for pickers and for checking a name. */
  listIconNames(): INgxViewBuilderIconNames {
    this.iconRegistryVersion();
    return {
      builtIn: listMaterialSymbolNames(),
      registered: [...this.customSvgMap.keys()].sort((a, b) => a.localeCompare(b)),
    };
  }

  /**
   * Whether a value draws a real icon: a registered or built-in name, or SVG markup. An
   * unknown name draws the help glyph instead.
   */
  isKnownIcon(value: string | null | undefined): boolean {
    const name = this.normalizeIconName(value);
    if (!name) {
      return false;
    }
    if (isInlineSvgIcon(name) || this.customSvgMap.has(name)) {
      return true;
    }
    const resolved = resolveMaterialSymbolName(name);
    return this.customSvgMap.has(resolved) || resolved in MATERIAL_SYMBOLS_SVG_MAP;
  }

  registerSvgIcon(name: string, svgMarkup: string, overwrite = true): boolean {
    const changed = this.upsertCustomSvgIcon(name, svgMarkup, overwrite);
    if (!changed) {
      return false;
    }
    this.notifyRegistryChanged();
    return true;
  }

  registerSvgIcons(icons: Record<string, string>, overwrite = true): string[] {
    if (!icons || typeof icons !== 'object') {
      return [];
    }
    const changedNames: string[] = [];
    Object.keys(icons).forEach((rawName) => {
      if (!this.upsertCustomSvgIcon(rawName, icons[rawName], overwrite)) {
        return;
      }
      const normalizedName = this.normalizeIconName(rawName);
      changedNames.push(normalizedName);
    });
    if (changedNames.length > 0) {
      this.notifyRegistryChanged();
    }
    return changedNames;
  }

  clearRegisteredSvgIcons(): void {
    if (this.customSvgMap.size === 0) {
      return;
    }
    this.customSvgMap.clear();
    this.notifyRegistryChanged();
  }

  async registerSvgIconDirectory(
    config: INgxViewBuilderSvgIconDirectoryConfig | null | undefined,
  ): Promise<INgxViewBuilderSvgIconDirectoryLoadResult> {
    const normalizedBasePath = this.normalizeBasePath(config?.basePath);
    const names = this.normalizeIconNames(config?.names ?? []);
    const prefix = String(config?.prefix ?? '').trim();
    const extension = this.normalizeExtension(config?.extension);
    const overwrite = config?.overwrite !== false;
    if (!normalizedBasePath || names.length === 0 || typeof fetch !== 'function') {
      return {
        loaded: [],
        failed: [...names],
      };
    }
    const loaded: string[] = [];
    const failed: string[] = [];
    await Promise.all(
      names.map(async (name) => {
        const requestUrl = `${normalizedBasePath}/${name}${extension}`;
        const iconName = prefix ? `${prefix}${name.charAt(0).toUpperCase()}${name.slice(1)}` : name;
        try {
          const response = await fetch(requestUrl, { cache: 'no-store' });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const svgMarkup = (await response.text()).trim();
          if (!svgMarkup) {
            throw new Error('Empty SVG');
          }
          if (this.upsertCustomSvgIcon(iconName, svgMarkup, overwrite)) {
            loaded.push(iconName);
          }
        } catch {
          failed.push(name);
        }
      }),
    );
    if (loaded.length > 0) {
      this.notifyRegistryChanged();
    }
    return {
      loaded,
      failed,
    };
  }

  applyLegacyMaterialIcons(root: HTMLElement | ShadowRoot): void {
    this.trackedRoots.add(root);
    this.ensureBaseIconStyles(root);
    root.querySelectorAll('.material-symbols-outlined').forEach((node) => {
      this.renderLegacyElement(node as HTMLElement);
    });
  }

  // Resolves the <nvb-icon> placeholders that TemplateEngineService leaves behind in
  // rendered template HTML (see renderTemplateIcons()): a plain `.nvb-icon-svg` span whose
  // text content is the icon name, the one shape guaranteed to survive Angular's HTML
  // sanitizer. Run against the *live* DOM (post-render), so the SVG it inserts here never
  // has to pass through that sanitizer itself.
  applyIconSlots(root: HTMLElement | ShadowRoot): void {
    this.trackedRoots.add(root);
    this.ensureBaseIconStyles(root);
    root.querySelectorAll('.nvb-icon-svg').forEach((node) => {
      this.renderIconSlotElement(node as HTMLElement);
    });
  }

  // The `.nvb-icon-svg` sizing/color rules normally ship as the real <nvb-icon> component's
  // (ViewEncapsulation.None) styles, which Angular only injects once that component is
  // actually instantiated somewhere. Templates never instantiate it - they only ever produce
  // the class name as a string - so on a page/shadow root where the real component never
  // mounts, icons rendered here would fall back to raw, unstyled 48x48 black SVGs. Ship the
  // same base rules ourselves, once per root, so sizing/coloring works regardless. Same
  // specificity as a template's own scoped CSS (single class selectors), inserted first, so a
  // creator's own `.myClass { color: red }` on the icon still wins via source order.
  private ensureBaseIconStyles(root: HTMLElement | ShadowRoot): void {
    if (this.baseStyledRoots.has(root)) {
      return;
    }
    const documentRef = root.ownerDocument;
    if (!documentRef || typeof documentRef.createElement !== 'function') {
      return;
    }
    this.baseStyledRoots.add(root);
    const style = documentRef.createElement('style');
    style.setAttribute('data-nvb-icon-base-styles', '');
    style.textContent =
      '.nvb-icon-svg{display:inline-flex;align-items:center;justify-content:center;' +
      'width:1em;height:1em;overflow:hidden;line-height:1;vertical-align:middle;' +
      'color:currentColor;flex-shrink:0}' +
      '.nvb-icon-svg__content{display:inline-flex;width:100%;height:100%}' +
      '.nvb-icon-svg svg{width:100%;height:100%;display:block;fill:currentColor;' +
      'max-width:100%;max-height:100%}';
    root.prepend(style);
  }

  private renderIconSlotElement(host: HTMLElement): void {
    if (host.querySelector(':scope > .nvb-icon-svg__content')) {
      return;
    }
    const iconName = String(host.textContent ?? '').trim();
    if (!iconName) {
      return;
    }
    const svg = this.getSvg(iconName);
    if (!svg) {
      return;
    }
    const documentRef = host.ownerDocument;
    const content = documentRef.createElement('span');
    content.className = 'nvb-icon-svg__content';
    content.innerHTML = svg;
    host.textContent = '';
    host.appendChild(content);
  }

  renderLegacySpan(host: HTMLSpanElement, explicitName?: string | null): void {
    this.renderLegacyElement(host, explicitName);
  }

  renderLegacyElement(host: HTMLElement, explicitName?: string | null): void {
    const iconName = this.resolveLegacyIconName(host, explicitName);
    if (!iconName) {
      return;
    }
    const currentName = String(host.getAttribute('data-nvb-icon-name') ?? '').trim();
    const alreadyRendered = host.getAttribute('data-nvb-icon-rendered') === 'true';
    if (alreadyRendered && currentName === iconName) {
      return;
    }
    const svg = this.getSvg(iconName);
    if (!svg) {
      return;
    }
    host.setAttribute('data-icon', iconName);
    host.setAttribute('data-nvb-icon-name', iconName);
    host.setAttribute('data-nvb-icon-rendered', 'true');
    host.textContent = '';
    host.insertAdjacentHTML('afterbegin', svg);
  }

  private resolveLegacyIconName(host: HTMLElement, explicitName?: string | null): string {
    const direct = this.normalizeIconName(explicitName);
    if (direct) {
      return direct;
    }
    const dataIcon = this.normalizeIconName(host.getAttribute('data-icon'));
    if (dataIcon) {
      return dataIcon;
    }
    const text = host.childElementCount === 0 ? this.normalizeIconName(host.textContent) : '';
    if (text) {
      return text;
    }
    const previousName = this.normalizeIconName(host.getAttribute('data-nvb-icon-name'));
    if (previousName) {
      return previousName;
    }
    return '';
  }

  private notifyRegistryChanged(): void {
    this.sanitizedSvgCache.clear();
    this.iconRegistryVersion.update((value) => value + 1);
    this.refreshTrackedRoots();
  }

  private refreshTrackedRoots(): void {
    const staleRoots: Array<HTMLElement | ShadowRoot> = [];
    this.trackedRoots.forEach((root) => {
      if (!this.isRootConnected(root)) {
        staleRoots.push(root);
        return;
      }
      this.applyLegacyMaterialIcons(root);
      this.applyIconSlots(root);
    });
    staleRoots.forEach((root) => {
      this.trackedRoots.delete(root);
    });
  }

  private isRootConnected(root: HTMLElement | ShadowRoot): boolean {
    if (root instanceof ShadowRoot) {
      return Boolean(root.host?.isConnected);
    }
    return Boolean(root.isConnected);
  }

  private normalizeIconName(value: unknown): string {
    return String(value ?? '').trim();
  }

  private normalizeBasePath(value: unknown): string {
    return String(value ?? '')
      .trim()
      .replace(/\/+$/, '');
  }

  private normalizeExtension(value: unknown): string {
    const normalized = String(value ?? '.svg').trim();
    if (!normalized) {
      return '.svg';
    }
    return normalized.startsWith('.') ? normalized : `.${normalized}`;
  }

  private normalizeIconNames(values: unknown[]): string[] {
    const uniqueNames = new Set<string>();
    values.forEach((value) => {
      const normalized = this.normalizeIconName(value);
      if (!normalized) {
        return;
      }
      uniqueNames.add(normalized);
    });
    return [...uniqueNames];
  }

  private upsertCustomSvgIcon(name: unknown, svgMarkup: unknown, overwrite: boolean): boolean {
    const normalizedName = this.normalizeIconName(name);
    const normalizedSvg = this.markupSecurityService.sanitizeSvg(String(svgMarkup ?? '').trim());
    if (!normalizedName || !normalizedSvg) {
      return false;
    }
    if (!overwrite && this.customSvgMap.has(normalizedName)) {
      return false;
    }
    const currentValue = this.customSvgMap.get(normalizedName);
    if (currentValue === normalizedSvg) {
      return false;
    }
    this.customSvgMap.set(normalizedName, normalizedSvg);
    return true;
  }
}
