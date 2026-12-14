import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { get } from 'lodash-es';
import { filter, Subscription } from 'rxjs';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import {
  BreadcrumbsModel,
  IBreadcrumbItem,
  IRouteBreadcrumbConfig,
} from '../../models/elements/breadcrumbs.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { ElementActionService } from '../../services/element-action.service';
import { MarkupSecurityService } from '../../services/markup-security.service';
import { UiTranslationService } from '../../services/ui-translation.service';

import { createElementTestId } from '../../utils/element-test-id';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
interface IRenderedBreadcrumbItem extends IBreadcrumbItem {
  ellipsis?: boolean;
}

@Component({
  selector: 'breadcrumbs-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiTranslatePipe, ElementWrapper, DynamicTextPipe, NvbIcon],
  templateUrl: './breadcrumbs-element.html',
  styleUrl: './breadcrumbs-element.scss',
})
export class BreadcrumbsElement implements OnInit, OnDestroy {
  model = input.required<BreadcrumbsModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-breadcrumbs', 'breadcrumbs');

  private elementActionService = inject(ElementActionService);
  private markupSecurityService = inject(MarkupSecurityService);
  private uiTranslationService = inject(UiTranslationService);
  private router = inject(Router, { optional: true });
  private routeRefresh = signal(0);
  private navigationSubscription: Subscription | null = null;

  ngOnInit(): void {
    if (!this.router) {
      return;
    }
    this.navigationSubscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.routeRefresh.update((value) => value + 1);
      });
  }

  ngOnDestroy(): void {
    this.navigationSubscription?.unsubscribe();
    this.navigationSubscription = null;
  }

  renderedItems = computed<IRenderedBreadcrumbItem[]>(() => {
    this.routeRefresh();
    const source = this.resolveSourceItems();
    const items: IRenderedBreadcrumbItem[] = [];
    if (this.model().showHome) {
      const configuredHomeLabel = String(this.model()?.homeLabel ?? '').trim();
      items.push({
        label:
          configuredHomeLabel || this.uiTranslationService.translate('breadcrumbs.home', 'Home'),
        value: String(this.model()?.homeUrl ?? '/').trim() || '/',
      });
    }
    items.push(...source);
    const maxItemsRaw = Number(this.model()?.maxItems ?? 0);
    const maxItems = Number.isFinite(maxItemsRaw) && maxItemsRaw > 0 ? Math.floor(maxItemsRaw) : 0;
    if (maxItems > 0 && items.length > maxItems && maxItems >= 2) {
      const first = items[0];
      const lastItems = items.slice(items.length - (maxItems - 1));
      return [first, { label: '...', value: '', ellipsis: true }, ...lastItems];
    }
    return items;
  });

  separatorIcon = computed(() => {
    const value = String(this.model()?.separator ?? '').trim();
    return value || 'chevron_right';
  });

  resolveItemHref(value: string | null | undefined): string | null {
    return this.markupSecurityService.sanitizeNavigationUrl(String(value ?? ''));
  }

  onItemClick(item: IRenderedBreadcrumbItem, index: number, event: MouseEvent): void {
    if (item.ellipsis) {
      event.preventDefault();
      return;
    }
    const hasClickActions = Array.isArray(this.model().events) && this.model().events.length > 0;
    if (hasClickActions) {
      event.preventDefault();
    } else {
      const anchorHref =
        event.currentTarget instanceof HTMLAnchorElement
          ? String(event.currentTarget.getAttribute('href') ?? '').trim()
          : '';
      if (anchorHref.startsWith('/') && this.router) {
        event.preventDefault();
        this.router.navigateByUrl(anchorHref).catch(() => {
          if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
            window.location.assign(anchorHref);
          }
        });
        return;
      }
    }
    const runtimeContext: Record<string, unknown> = {
      item,
      row: item,
      index,
      value: item.value,
    };
    const elementName = String(this.model().name ?? '').trim();
    if (elementName) {
      runtimeContext[elementName] = item.value;
    }
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'click',
      runtimeContext,
    );
  }

  private resolveSourceItems(): IRenderedBreadcrumbItem[] {
    if (this.model()?.itemsSource === 'route') {
      return this.buildRouteItems();
    }
    return Array.isArray(this.model()?.items) ? [...this.model().items] : [];
  }

  private buildRouteItems(): IRenderedBreadcrumbItem[] {
    const rootSnapshot = this.router?.routerState?.snapshot?.root ?? null;
    if (!rootSnapshot) {
      return [];
    }

    const labelDataKey =
      String(this.model()?.routeLabelDataKey ?? 'breadcrumb').trim() || 'breadcrumb';
    const usePathFallback = this.model()?.routeUsePathFallback !== false;
    const includeCurrent = this.model()?.routeIncludeCurrent !== false;
    const leaf = this.resolveLeafSnapshot(rootSnapshot);
    const accumulatedSegments: string[] = [];
    const items: IRenderedBreadcrumbItem[] = [];

    for (const snapshot of leaf.pathFromRoot) {
      const urlSegments = snapshot.url
        .map((segment) => String(segment?.path ?? '').trim())
        .filter(Boolean);
      if (urlSegments.length > 0) {
        accumulatedSegments.push(...urlSegments);
      }

      const item = this.resolveRouteItem(
        snapshot,
        accumulatedSegments,
        labelDataKey,
        usePathFallback,
      );
      if (item) {
        items.push(item);
      }
    }

    if (!includeCurrent && items.length > 0) {
      items.pop();
    }

    return items;
  }

  private resolveLeafSnapshot(snapshot: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
    let current = snapshot;
    while (current.firstChild) {
      current = current.firstChild;
    }
    return current;
  }

  private resolveRouteItem(
    snapshot: ActivatedRouteSnapshot,
    accumulatedSegments: string[],
    labelDataKey: string,
    usePathFallback: boolean,
  ): IRenderedBreadcrumbItem | null {
    const config = this.resolveRouteBreadcrumbConfig(snapshot, labelDataKey);
    if (config?.skip) {
      return null;
    }

    const fallbackLabel = usePathFallback ? this.resolveFallbackRouteLabel(snapshot) : '';
    const label = this.resolveRouteTemplate(
      String(config?.label ?? fallbackLabel ?? '').trim(),
      snapshot,
      accumulatedSegments,
    );
    if (!label) {
      return null;
    }

    const explicitValue = this.resolveRouteTemplate(
      String(config?.value ?? '').trim(),
      snapshot,
      accumulatedSegments,
    );
    const accumulatedUrl =
      accumulatedSegments.length > 0 ? `/${accumulatedSegments.join('/')}` : '/';

    return {
      label,
      value: explicitValue || accumulatedUrl,
    };
  }

  private resolveRouteBreadcrumbConfig(
    snapshot: ActivatedRouteSnapshot,
    labelDataKey: string,
  ): IRouteBreadcrumbConfig | null {
    const rawConfig = snapshot.data?.[labelDataKey];
    if (rawConfig === false || rawConfig === null) {
      return { skip: true };
    }
    if (typeof rawConfig === 'string') {
      const label = rawConfig.trim();
      return label ? { label } : null;
    }
    if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
      return null;
    }

    const config = rawConfig as Record<string, unknown>;
    return {
      label: String(config['label'] ?? '').trim() || undefined,
      value: String(config['value'] ?? '').trim() || undefined,
      skip: Boolean(config['skip']),
    };
  }

  private resolveFallbackRouteLabel(snapshot: ActivatedRouteSnapshot): string {
    const dataTitle = String(snapshot.data?.['title'] ?? '').trim();
    if (dataTitle) {
      return dataTitle;
    }

    const urlLabel = snapshot.url
      .map((segment) => this.humanizeSegment(String(segment?.path ?? '').trim()))
      .filter(Boolean)
      .join(' / ');
    if (urlLabel) {
      return urlLabel;
    }

    const routePath = String(snapshot.routeConfig?.path ?? '').trim();
    if (routePath.startsWith(':')) {
      const paramName = routePath.slice(1).split('/')[0];
      const paramValue = String(snapshot.params?.[paramName] ?? '').trim();
      if (paramValue) {
        return paramValue;
      }
    }

    return '';
  }

  private humanizeSegment(value: string): string {
    const normalized = decodeURIComponent(String(value ?? '').trim());
    if (!normalized) {
      return '';
    }
    return normalized
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  private resolveRouteTemplate(
    template: string,
    snapshot: ActivatedRouteSnapshot,
    accumulatedSegments: string[],
  ): string {
    const normalizedTemplate = String(template ?? '').trim();
    if (!normalizedTemplate) {
      return '';
    }

    const currentUrl = accumulatedSegments.length > 0 ? `/${accumulatedSegments.join('/')}` : '/';
    const routeId =
      String(snapshot.params?.['id'] ?? snapshot.paramMap.get('id') ?? '').trim() || undefined;
    const context = {
      route: {
        id: routeId,
        url: currentUrl,
        params: snapshot.params ?? {},
        queryParams: snapshot.queryParams ?? {},
        data: snapshot.data ?? {},
        fragment: snapshot.fragment ?? '',
        path: String(snapshot.routeConfig?.path ?? '').trim(),
      },
      id: routeId,
      url: currentUrl,
      params: snapshot.params ?? {},
      queryParams: snapshot.queryParams ?? {},
      data: snapshot.data ?? {},
    } as Record<string, unknown>;

    const resolveToken = (token: string): string => {
      const path = String(token ?? '').trim();
      if (!path) {
        return '';
      }
      const resolved = get(context, path);
      if (resolved === null || resolved === undefined) {
        return '';
      }
      return String(resolved);
    };

    const withMustache = normalizedTemplate.replace(/\{\{([^}]+)\}\}/g, (_match, token: string) =>
      resolveToken(token),
    );
    return withMustache.replace(/\{([^}]+)\}/g, (_match, token: string) => resolveToken(token));
  }
}
