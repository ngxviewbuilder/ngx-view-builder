import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { INavMenuItem, NavMenuModel } from '../../models/elements/nav-menu.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { DataService } from '../../services/data.service';
import { ElementActionService } from '../../services/element-action.service';
import { ExpressionService } from '../../services/expression.service';
import { MarkupSecurityService } from '../../services/markup-security.service';
import { StateService } from '../../services/state.service';
import { createElementTestId } from '../../utils/element-test-id';

@Component({
  selector: 'nav-menu-element',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, DynamicTextPipe, NvbIcon, NgTemplateOutlet],
  templateUrl: './nav-menu-element.html',
  styleUrl: './nav-menu-element.scss',
})
export class NavMenuElement implements OnInit, OnDestroy {
  model = input.required<NavMenuModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-nav-menu', 'nav-menu');

  private readonly router = inject(Router, { optional: true });
  private readonly dataService = inject(DataService);
  private readonly expressionService = inject(ExpressionService);
  private readonly elementActionService = inject(ElementActionService);
  private readonly markupSecurityService = inject(MarkupSecurityService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  /**
   * Groups the user opened or closed by hand, by item id. A group nobody touched is open
   * exactly while one of its sub-links is the current page.
   */
  private readonly openOverrides = signal<Record<string, boolean>>({});

  /** A horizontal menu's open group is a dropdown, so a click anywhere else closes it. */
  private readonly onDocumentClick = (event: MouseEvent): void => {
    if (this.model()?.orientation !== 'horizontal' || !Object.keys(this.openOverrides()).length) {
      return;
    }
    if (!event.composedPath().includes(this.hostRef.nativeElement)) {
      this.openOverrides.set({});
      this.cdr.markForCheck();
    }
  };

  private readonly currentUrl = signal(this.readRouterUrl());
  private readonly dataVersion = signal(0);
  private navigationSubscription: Subscription | null = null;
  private readonly onValueChanged = (): void => {
    this.dataVersion.update((version) => version + 1);
    this.cdr.markForCheck();
  };

  readonly visibleItems = computed<INavMenuItem[]>(() => {
    this.dataVersion();
    const model = this.model();
    const items = typeof model?.allItems === 'function' ? model.allItems() : (model?.items ?? []);
    return items.filter((item) => this.isItemVisible(item));
  });

  constructor() {
    // Items from a data source arrive after the menu is drawn. Bound to the current model,
    // so a host that sets a new view (same component, new model) keeps receiving them.
    effect((onCleanup) => {
      const model = this.model();
      // Groups opened by hand belong to the menu they were opened in, not to the next view.
      untracked(() => this.openOverrides.set({}));
      const dispose = model?.afterDataSourceLoad?.add(() => {
        this.dataVersion.update((version) => version + 1);
        this.cdr.markForCheck();
      });
      onCleanup(() => dispose?.());
    });
  }

  ngOnInit(): void {
    this.dataService.onValueChanged.add(this.onValueChanged);
    document.addEventListener('click', this.onDocumentClick, true);
    if (!this.router) {
      return;
    }
    this.navigationSubscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.currentUrl.set(this.readRouterUrl());
        if (this.model()?.orientation === 'horizontal') {
          this.openOverrides.set({});
        }
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy(): void {
    this.dataService.onValueChanged.remove(this.onValueChanged);
    document.removeEventListener('click', this.onDocumentClick, true);
    this.navigationSubscription?.unsubscribe();
    this.navigationSubscription = null;
  }

  isActive(item: INavMenuItem): boolean {
    const selectionPath = this.selectionPath();
    if (selectionPath) {
      this.dataVersion();
      const selected = this.dataService.getValue(selectionPath);
      return selected !== undefined && selected !== null && String(selected) === selectionKey(item);
    }
    const route = normalizePath(item.route);
    if (!route || isExternalUrl(route)) {
      return false;
    }
    const url = normalizePath(this.currentUrl());
    if (url === route) {
      return true;
    }
    return !item.exact && route !== '/' && url.startsWith(`${route}/`);
  }

  /** The sub-links of a group that pass their `visibleIf`; empty for a plain link. */
  visibleChildren(item: INavMenuItem): INavMenuItem[] {
    this.dataVersion();
    return Array.isArray(item.children) ? item.children.filter((child) => this.isItemVisible(child)) : [];
  }

  hasActiveChild(item: INavMenuItem): boolean {
    return this.visibleChildren(item).some((child) => this.isActive(child));
  }

  isOpen(item: INavMenuItem): boolean {
    const override = this.openOverrides()[item.id];
    return override ?? (this.model()?.orientation !== 'horizontal' && this.hasActiveChild(item));
  }

  toggleGroup(item: INavMenuItem): void {
    const open = !this.isOpen(item);
    // A dropdown bar shows one group at a time; a sidebar keeps the others as they were.
    const others = this.model()?.orientation === 'horizontal' ? {} : this.openOverrides();
    this.openOverrides.set({ ...others, [item.id]: open });
  }

  submenuId(item: INavMenuItem): string {
    return `nvb-nav-menu-${this.model()?.name ?? 'menu'}-${item.id}`;
  }

  resolveHref(item: INavMenuItem): string | null {
    if (this.selectionPath()) {
      // A switch inside the view: still a focusable link, never a real address.
      return `#${encodeURIComponent(selectionKey(item))}`;
    }
    const route = String(item.route ?? '').trim();
    return route ? this.markupSecurityService.sanitizeNavigationUrl(route) : null;
  }

  /** Badge text as shown, or '' when there is nothing worth a badge (empty or zero). */
  normalizeBadge(text: unknown): string {
    const value = String(text ?? '').trim();
    return value === '0' ? '' : value;
  }

  onItemClick(item: INavMenuItem, index: number, event: MouseEvent): void {
    if (StateService.isEditor()) {
      // On the builder canvas a click selects the element; it must not leave the builder.
      event.preventDefault();
      return;
    }
    const events = Array.isArray(this.model().events) ? this.model().events! : [];
    const selectionPath = this.selectionPath();
    if (selectionPath) {
      event.preventDefault();
      void this.dataService.setValue(selectionPath, selectionKey(item));
      if (this.model()?.orientation === 'horizontal') {
        this.openOverrides.set({});
      }
      if (events.length > 0) {
        void this.elementActionService.runActions(this.model(), events, 'click', { item, row: item, index, value: selectionKey(item) });
      }
      return;
    }
    const href = this.resolveHref(item);
    const isModifiedClick = event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1;
    if (events.length > 0) {
      event.preventDefault();
    } else if (href && href.startsWith('/') && this.router && !isModifiedClick) {
      event.preventDefault();
      this.router.navigateByUrl(href).catch(() => window.location.assign(href));
      return;
    }
    if (events.length === 0) {
      return;
    }
    const runtimeContext: Record<string, unknown> = {
      item,
      row: item,
      index,
      value: item.route ?? '',
    };
    void this.elementActionService.runActions(this.model(), events, 'click', runtimeContext);
  }

  private selectionPath(): string {
    return String(this.model()?.selectionPath ?? '').trim();
  }

  private isItemVisible(item: INavMenuItem): boolean {
    const condition = String(item?.visibleIf ?? '')
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())
      .trim();
    if (!condition) {
      return true;
    }
    try {
      return Boolean(
        this.expressionService.runPropertyConditionSync(this.dataService.getData() ?? {}, condition),
      );
    } catch {
      return true;
    }
  }

  private readRouterUrl(): string {
    return this.router?.url ?? (typeof location !== 'undefined' ? location.pathname : '');
  }
}

/** `/contacts?x=1#y` and `/contacts/` both become `/contacts`. */
function normalizePath(value: unknown): string {
  const path = String(value ?? '')
    .trim()
    .split(/[?#]/)[0];
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

function isExternalUrl(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//');
}

/** What a click writes into `selectionPath`: the item's route, or its id when it has none. */
function selectionKey(item: INavMenuItem): string {
  return String(item.route ?? '').trim() || item.id;
}
