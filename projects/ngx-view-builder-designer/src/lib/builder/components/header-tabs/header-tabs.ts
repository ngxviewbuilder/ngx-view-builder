import { NgClass, NgTemplateOutlet } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { HeaderTab } from '../../interfaces/header-tab.interface';
import { headerTabs } from '../../datasets/header-tabs';
import { HeaderTabEnum } from '@ngxviewbuilder/runtime';
import type { NgxViewBuilderBuilderTabCode } from '@ngxviewbuilder/runtime';
import { NvbIcon, UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderMcpBridgeService } from '../../services/ngx-view-builder-mcp-bridge.service';
import { INgxViewBuilderHeaderAction } from '@ngxviewbuilder/runtime';
import { BuilderActionButton } from '../builder-action-button/builder-action-button';
import { BuilderIconButton } from '../builder-icon-button/builder-icon-button';

/** Width of the line between the built-in tabs and the plugin tabs, margins included. */
const DIVIDER_WIDTH = 17;

/** Chevron and gap a "More" button adds to its label. */
const MORE_EXTRA_WIDTH = 22;

/**
 * The builder header. Built-in tabs always show; plugin tabs follow them while there is
 * room and the rest move into a "More" menu (the priority+ pattern),
 * so the header never wraps or clips however many plugins a host installs. When the open
 * tab sits in the menu, the menu button takes its name and the active underline.
 */
@Component({
  selector: 'header-tabs',
  imports: [NgClass, NgTemplateOutlet, UiTranslatePipe, NvbIcon, BuilderActionButton, BuilderIconButton],
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '(window:resize)': 'closeMore(); closeActions()',
  },
  templateUrl: './header-tabs.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './header-tabs.scss',
})
export class HeaderTabs implements AfterViewInit, OnDestroy {
  tabs = input<HeaderTab[]>(headerTabs);
  selectedTab = signal<NgxViewBuilderBuilderTabCode>(HeaderTabEnum.EDITOR);
  activeTab = input<NgxViewBuilderBuilderTabCode | null>(null);
  canUndo = input<boolean>(false);
  canRedo = input<boolean>(false);
  hideSaveAction = input<boolean>(false);
  /** Schema version the loaded structure declares, or null when there is none. */
  structureSchemaVersion = input<number | null>(null);
  /** Schema version this build of the library speaks. */
  runtimeSchemaVersion = input<number | null>(null);
  customActions = input<INgxViewBuilderHeaderAction[] | null>(null);
  tabSelected = output<NgxViewBuilderBuilderTabCode>();
  undoRequested = output<void>();
  redoRequested = output<void>();
  saveRequested = output<void>();
  schemaUpgradeRequested = output<void>();
  customActionRequested = output<INgxViewBuilderHeaderAction>();

  settingsTab = signal<HeaderTabEnum>(HeaderTabEnum.FORM_SETTINGS);

  private readonly mcpBridge = inject(NgxViewBuilderMcpBridgeService);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** AI clients paired with this tab: the header says so while any is connected. */
  readonly aiClients = this.mcpBridge.pairedClients;

  readonly aiBusy = this.mcpBridge.aiBusy;

  readonly aiClientNames = computed(() =>
    // One AI app can hold several sessions (a reconnect, a second chat): name it once.
    [...new Set(this.aiClients().map((client) => client.name))].join(', '),
  );

  readonly aiTitle = computed(
    () => `${this.aiClientNames()} can edit this view. Open AI access settings to disconnect it.`,
  );
  translateTab = signal<HeaderTabEnum>(HeaderTabEnum.TRANSLATIONS);

  private readonly listRef = viewChild<ElementRef<HTMLElement>>('list');

  private readonly measureRef = viewChild<ElementRef<HTMLElement>>('measure');

  private readonly moreButtonRef = viewChild<ElementRef<HTMLButtonElement>>('moreButton');

  private readonly menuRef = viewChild<ElementRef<HTMLElement>>('moreMenu');

  private readonly actionsButtonRef = viewChild<ElementRef<HTMLButtonElement>>('actionsButton');

  private readonly actionsMenuRef = viewChild<ElementRef<HTMLElement>>('actionsMenu');

  /** The narrow-screen menu that holds settings, translations and host actions. */
  readonly actionsOpen = signal(false);

  readonly actionsMenuPosition = signal<{ top: number; right: number } | null>(null);

  private resizeObserver: ResizeObserver | null = null;

  private readonly listWidth = signal(0);

  /** Rendered widths of every tab by code, read off a hidden copy of the tab row. */
  private readonly tabWidths = signal<Record<string, number>>({});

  readonly moreOpen = signal(false);

  readonly menuPosition = signal<{ top: number; left: number } | null>(null);

  readonly activeCode = computed(() => this.activeTab() || this.selectedTab());

  readonly coreTabs = computed(() => this.tabs().filter((tab) => !tab.isHidden && !tab.isPlugin));

  readonly pluginTabs = computed(() => this.tabs().filter((tab) => !tab.isHidden && tab.isPlugin));

  /**
   * The built-in tabs that fit. On a phone the row cannot hold them all next to a "More"
   * button, so the first one stays and the rest move into the menu in their order.
   */
  readonly inlineCore = computed<HeaderTab[]>(() => {
    const core = this.coreTabs();
    const widths = this.tabWidths();
    const listWidth = this.listWidth();
    if (listWidth === 0 || Object.keys(widths).length === 0) {
      return core;
    }
    const total = core.reduce((sum, tab) => sum + (widths[tab.code] ?? 0), 0);
    const pluginReserve = this.pluginTabs().length > 0 ? DIVIDER_WIDTH + (widths['__more'] ?? 0) + MORE_EXTRA_WIDTH : 0;
    if (total + pluginReserve <= listWidth) {
      return core;
    }
    // The button shortens a long tab name it shows, so plan for its plain "More" width.
    const room = listWidth - ((widths['__more'] ?? 0) + MORE_EXTRA_WIDTH);
    const inline: HeaderTab[] = [];
    let used = 0;
    for (const tab of core) {
      const width = widths[tab.code] ?? 0;
      if (inline.length > 0 && used + width > room) {
        break;
      }
      inline.push(tab);
      used += width;
    }
    return inline;
  });

  private readonly overflowCore = computed<HeaderTab[]>(() => {
    const inline = new Set(this.inlineCore().map((tab) => tab.code));
    return this.coreTabs().filter((tab) => !inline.has(tab.code));
  });

  /** Room for the "More" button as wide as the longest name it may have to show. */
  private readonly moreWidth = computed(() => {
    const widths = this.tabWidths();
    const names = [...this.coreTabs().slice(1), ...this.pluginTabs()].map((tab) => widths[tab.code] ?? 0);
    return Math.max(widths['__more'] ?? 0, ...names) + MORE_EXTRA_WIDTH;
  });

  /** The plugin tabs that fit next to the built-in ones, in their order. */
  readonly inlinePlugins = computed<HeaderTab[]>(() => {
    const widths = this.tabWidths();
    const listWidth = this.listWidth();
    const candidates = this.pluginTabs().filter((tab) => tab.placement !== 'menu');
    const menuOnly = this.pluginTabs().length - candidates.length;
    if (listWidth === 0 || Object.keys(widths).length === 0) {
      return candidates;
    }
    if (this.overflowCore().length > 0) {
      return [];
    }
    const coreWidth = this.coreTabs().reduce((sum, tab) => sum + (widths[tab.code] ?? 0), 0);
    const available = listWidth - coreWidth - (this.pluginTabs().length > 0 ? DIVIDER_WIDTH : 0);
    const total = candidates.reduce((sum, tab) => sum + (widths[tab.code] ?? 0), 0);
    if (menuOnly === 0 && total <= available) {
      return candidates;
    }
    const room = available - this.moreWidth();
    const inline: HeaderTab[] = [];
    let used = 0;
    for (const tab of candidates) {
      const width = widths[tab.code] ?? 0;
      if (used + width > room) {
        break;
      }
      inline.push(tab);
      used += width;
    }
    return inline;
  });

  /** Everything in the "More" menu: built-in tabs that did not fit, then plugin tabs. */
  readonly overflowTabs = computed<HeaderTab[]>(() => {
    const inline = new Set(this.inlinePlugins().map((tab) => tab.code));
    return [...this.overflowCore(), ...this.pluginTabs().filter((tab) => !inline.has(tab.code))];
  });

  /** Host actions for the narrow-screen menu; primary ones (a host's Save) stay in the bar. */
  readonly menuActions = computed(() => (this.customActions() ?? []).filter((action) => action.tone !== 'primary'));

  /** The open tab, when it is one of those in the menu. */
  readonly activeOverflowTab = computed(
    () => this.overflowTabs().find((tab) => tab.code === this.activeCode()) ?? null,
  );

  constructor() {
    // A tab added or renamed (a plugin loaded later, another language) is measured again.
    effect(() => {
      this.tabs();
      untracked(() => requestAnimationFrame(() => this.measure()));
    });
  }

  ngAfterViewInit(): void {
    const list = this.listRef()?.nativeElement;
    if (!list || typeof ResizeObserver === 'undefined') {
      return;
    }
    this.resizeObserver = new ResizeObserver(() => this.listWidth.set(list.clientWidth));
    this.resizeObserver.observe(list);
    this.measure();
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  private measure(): void {
    const root = this.measureRef()?.nativeElement;
    if (!root) {
      return;
    }
    const widths: Record<string, number> = {};
    root.querySelectorAll<HTMLElement>('[data-measure]').forEach((item) => {
      widths[item.dataset['measure'] as string] = Math.ceil(item.getBoundingClientRect().width);
    });
    this.tabWidths.set(widths);
    const list = this.listRef()?.nativeElement;
    if (list) {
      this.listWidth.set(list.clientWidth);
    }
  }

  // ── "More" menu ──────────────────────────────────────────────────────────────

  toggleMore(): void {
    if (this.moreOpen()) {
      this.closeMore();
    } else {
      this.openMore(false);
    }
  }

  /** Opens the menu below its button, kept inside the window, and focuses an item. */
  openMore(focusLast: boolean): void {
    const button = this.moreButtonRef()?.nativeElement;
    if (!button) {
      return;
    }
    const rect = button.getBoundingClientRect();
    const menuWidth = 280;
    this.menuPosition.set({
      top: rect.bottom + 4,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8)),
    });
    this.moreOpen.set(true);
    requestAnimationFrame(() => {
      const items = this.menuItems(this.menuRef());
      const active = items.findIndex((item) => item.getAttribute('aria-checked') === 'true');
      const target = focusLast ? items.length - 1 : active >= 0 ? active : 0;
      items[target]?.focus();
    });
  }

  closeMore(returnFocus = false): void {
    if (!this.moreOpen()) {
      return;
    }
    this.moreOpen.set(false);
    if (returnFocus) {
      this.moreButtonRef()?.nativeElement.focus();
    }
  }

  selectFromMenu(tab: HeaderTab): void {
    this.closeMore(true);
    this.onTabSelected(tab.code);
  }

  onMoreButtonKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.openMore(event.key === 'ArrowUp');
    }
  }

  /** Menu keys as WAI-ARIA describes them: arrows, Home, End, Escape and Tab. */
  onMenuKeydown(event: KeyboardEvent): void {
    this.handleMenuKeys(event, this.menuItems(this.menuRef()), (returnFocus) => this.closeMore(returnFocus));
  }

  onActionsMenuKeydown(event: KeyboardEvent): void {
    this.handleMenuKeys(event, this.menuItems(this.actionsMenuRef()), (returnFocus) =>
      this.closeActions(returnFocus),
    );
  }

  private handleMenuKeys(event: KeyboardEvent, items: HTMLElement[], close: (returnFocus: boolean) => void): void {
    const index = items.indexOf(event.composedPath()[0] as HTMLElement);
    const focus = (next: number) => items[(next + items.length) % items.length]?.focus();
    switch (event.key) {
      case 'ArrowDown':
        focus(index + 1);
        break;
      case 'ArrowUp':
        focus(index - 1);
        break;
      case 'Home':
        focus(0);
        break;
      case 'End':
        focus(items.length - 1);
        break;
      case 'Escape':
        close(true);
        break;
      case 'Tab':
        close(false);
        return;
      default:
        return;
    }
    event.preventDefault();
  }

  toggleActions(): void {
    if (this.actionsOpen()) {
      this.closeActions();
    } else {
      this.openActions(false);
    }
  }

  /** Opens the actions menu under its button, right-aligned with it. */
  openActions(focusLast: boolean): void {
    const button = this.actionsButtonRef()?.nativeElement;
    if (!button) {
      return;
    }
    const rect = button.getBoundingClientRect();
    this.actionsMenuPosition.set({
      top: rect.bottom + 4,
      right: Math.max(8, window.innerWidth - rect.right),
    });
    this.actionsOpen.set(true);
    requestAnimationFrame(() => {
      const items = this.menuItems(this.actionsMenuRef());
      items[focusLast ? items.length - 1 : 0]?.focus();
    });
  }

  closeActions(returnFocus = false): void {
    if (!this.actionsOpen()) {
      return;
    }
    this.actionsOpen.set(false);
    if (returnFocus) {
      this.actionsButtonRef()?.nativeElement.focus();
    }
  }

  onActionsButtonKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.openActions(event.key === 'ArrowUp');
    }
  }

  runAction(tab: NgxViewBuilderBuilderTabCode): void {
    this.closeActions(true);
    this.onTabSelected(tab);
  }

  onDocumentPointerDown(event: PointerEvent): void {
    const path = event.composedPath();
    const outside = (...elements: (HTMLElement | undefined)[]) =>
      !elements.some((element) => element && path.includes(element));
    if (this.moreOpen() && outside(this.menuRef()?.nativeElement, this.moreButtonRef()?.nativeElement)) {
      this.closeMore();
    }
    if (
      this.actionsOpen() &&
      outside(this.actionsMenuRef()?.nativeElement, this.actionsButtonRef()?.nativeElement)
    ) {
      this.closeActions();
    }
  }

  private menuItems(menu: ElementRef<HTMLElement> | undefined): HTMLElement[] {
    return Array.from(
      menu?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]:not([disabled])') ?? [],
    );
  }

  onTabSelected(tabCode: NgxViewBuilderBuilderTabCode): void {
    this.selectedTab.set(tabCode);
    this.tabSelected.emit(tabCode);
  }

  /** The AI pill opens settings at its AI access section, which renders a frame or two later. */
  openAiSettings(): void {
    this.onTabSelected(this.settingsTab());

    const root = this.host.nativeElement.getRootNode() as Document | ShadowRoot;
    let framesLeft = 20;

    const reveal = () => {
      const section = root.querySelector?.('[data-testid="nvb-settings-mcp"]');

      if (section) {
        section.scrollIntoView({ block: 'start' });
      } else if (--framesLeft > 0) {
        requestAnimationFrame(reveal);
      }
    };

    requestAnimationFrame(reveal);
  }

  requestUndo(): void {
    if (!this.canUndo()) {
      return;
    }
    this.undoRequested.emit();
  }

  requestRedo(): void {
    if (!this.canRedo()) {
      return;
    }
    this.redoRequested.emit();
  }

  requestSave(): void {
    this.saveRequested.emit();
  }

  /**
   * The library understands a newer structure format than the loaded view was saved
   * in, so the view has been migrated in memory and the stored copy is still on the
   * old format. Shown as a risk action because saving rewrites the stored view.
   */
  readonly schemaUpgradeAvailable = computed(() => {
    const structureVersion = this.structureSchemaVersion();
    const runtimeVersion = this.runtimeSchemaVersion();
    return (
      typeof structureVersion === 'number' &&
      typeof runtimeVersion === 'number' &&
      runtimeVersion > structureVersion
    );
  });

  readonly schemaUpgradeTitle = computed(
    () =>
      `This view is stored in schema v${this.structureSchemaVersion()}; the builder uses ` +
      `v${this.runtimeSchemaVersion()}. It has been updated in memory - save to keep the update.`,
  );

  requestSchemaUpgrade(): void {
    this.schemaUpgradeRequested.emit();
  }

  onCustomActionSelected(action: INgxViewBuilderHeaderAction): void {
    if (!action || action.disabled) {
      return;
    }
    this.customActionRequested.emit(action);
  }

  resolveTabId(tabCode: NgxViewBuilderBuilderTabCode): string {
    return `ngx-view-builder-builder-tab-${this.normalizeDomId(tabCode)}`;
  }

  resolvePanelId(tabCode: NgxViewBuilderBuilderTabCode): string {
    return `ngx-view-builder-builder-panel-${this.normalizeDomId(tabCode)}`;
  }

  private normalizeDomId(value: unknown): string {
    const normalized = String(value ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();

    return normalized || 'tab';
  }
}
