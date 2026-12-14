import { get } from 'lodash-es';
import { EventEmitter } from '../../events/event-emitter';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { ElementBaseModel } from '../structure/element-base.model';
import { INavMenuItem, NavMenuItemKind, NavMenuOrientation } from './nav-menu.types';

export type { INavMenuItem, NavMenuItemKind, NavMenuOrientation } from './nav-menu.types';

/**
 * A menu of app routes: a sidebar or a top bar. The link for the current route is marked
 * active, and each link can carry an icon and a badge such as an open-task count.
 */
export class NavMenuModel extends ElementBaseModel {
  items: INavMenuItem[] = [
    { id: 'item1', kind: 'heading', label: 'Workspace' },
    { id: 'item2', kind: 'link', label: 'Overview', icon: 'dashboard', route: '/overview' },
    { id: 'item3', kind: 'link', label: 'Contacts', icon: 'group', route: '/contacts' },
    { id: 'item4', kind: 'link', label: 'Tasks', icon: 'task_alt', route: '/tasks' },
  ];

  orientation: NavMenuOrientation = 'vertical';

  showIcons = true;

  /**
   * Where the items sit in the data source answer, e.g. `data.menu`. Empty: the answer
   * itself, or its `items` / `data` / `menu` array. Server items take the same fields as
   * static ones, and also `title` or `name` for the label and `url`, `path` or `href`
   * for the route.
   */
  itemsPath?: string;

  /**
   * Turns the menu into a switch inside the view instead of app navigation: a click writes the
   * item's `route` (or its `id` when it has none) into this field, and the item whose value the
   * field holds is the active one. Show a screen per value with `visibleIf: "{screen} == 'invoices'"`.
   */
  selectionPath?: string;

  /** Where the items from the data source go: after the static items (default) or before. */
  sourceItemsPosition?: 'after' | 'before';

  /** The items the data source answered with; shown next to the static `items`. */
  @IgnoreInJson()
  sourceItems: INavMenuItem[] = [];

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(data?: Partial<NavMenuModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.items = normalizeNavMenuItems(this.items);
    this.orientation =
      String(this.orientation ?? '').trim().toLowerCase() === 'horizontal' ? 'horizontal' : 'vertical';
    this.showIcons = this.showIcons !== false;
    this.onDataSourceChanged.add((event) => {
      this.sourceItems = normalizeNavMenuItems(this.resolveSourceArray(event?.result), 'source');
      this.dataSourceLoaded = true;
      this.afterDataSourceLoad.fire();
    });
  }

  /** Static items and data source items, in the configured order. */
  allItems(): INavMenuItem[] {
    const sourceItems = Array.isArray(this.sourceItems) ? this.sourceItems : [];
    const staticItems = Array.isArray(this.items) ? this.items : [];
    return this.sourceItemsPosition === 'before'
      ? [...sourceItems, ...staticItems]
      : [...staticItems, ...sourceItems];
  }

  private resolveSourceArray(result: unknown): unknown {
    const path = String(this.itemsPath ?? '').trim();
    if (path) {
      return get(result as Record<string, unknown>, path);
    }
    if (Array.isArray(result) || !result || typeof result !== 'object') {
      return result;
    }
    const record = result as Record<string, unknown>;
    return ['items', 'data', 'menu'].map((key) => record[key]).find(Array.isArray) ?? [];
  }
}

const ITEM_KINDS: readonly NavMenuItemKind[] = ['link', 'heading', 'divider'];

/**
 * Cleans a list of menu items, whether typed in the builder or answered by a server.
 * `idPrefix` keeps the generated ids of server items apart from the static ones.
 */
export function normalizeNavMenuItems(items: unknown, idPrefix = 'item', depth = 0): INavMenuItem[] {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .filter((item) => item && typeof item === 'object')
    .map((raw: Record<string, unknown>, index) => {
      const item = raw as Partial<INavMenuItem> & Record<string, unknown>;
      const kind = ITEM_KINDS.includes(item.kind as NavMenuItemKind)
        ? (item.kind as NavMenuItemKind)
        : 'link';
      const normalized: INavMenuItem = {
        id: String(item.id ?? '').trim() || `${idPrefix}${index + 1}`,
        kind,
        label: String(item.label ?? item['title'] ?? item['name'] ?? ''),
      };
      if (kind === 'link') {
        normalized.icon = String(item.icon ?? '').trim();
        normalized.route = String(item.route ?? item['url'] ?? item['path'] ?? item['href'] ?? '').trim();
        normalized.badge = String(item.badge ?? '').trim();
        if (item.exact) {
          normalized.exact = true;
        }
        const children = depth === 0 ? item.children ?? item['items'] : undefined;
        if (Array.isArray(children) && children.length > 0) {
          // Sub-links only: a heading or a nested group inside a group would have nowhere to go.
          normalized.children = normalizeNavMenuItems(children, `${normalized.id}-`, depth + 1).filter(
            (child) => child.kind !== 'heading',
          );
          normalized.children.forEach((child) => delete child.children);
        }
      }
      const visibleIf = String(item.visibleIf ?? '').trim();
      if (visibleIf) {
        normalized.visibleIf = visibleIf;
      }
      return normalized;
    });
}
