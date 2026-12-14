import { builderTestId } from '../../utils/builder-test-id';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  CreatorStructureService,
  ElementFocusService,
  ElementHoverService,
  ElementsService,
  EventService,
  IBaseElement,
  IRow,
  NvbIcon,
  UiTranslatePipe,
  UiTranslationService,
  isTemplateContainerType,
} from '@ngxviewbuilder/runtime';
import { BuilderSelectionService } from '../../services/builder-selection.service';
import { BuilderSearchInput } from '../builder-search-input/builder-search-input';

interface ILayerNode {
  /** Path of names from the page down, unique even when a template reuses a name. */
  key: string;
  name: string;
  type: string;
  typeLabel: string;
  label: string;
  icon: string;
  iconSvg: string;
  depth: number;
  pageName: string;
  model: IBaseElement | null;
  children: ILayerNode[];
}

interface ILayerRow {
  node: ILayerNode;
  expanded: boolean;
}

const COLLAPSED_KEY = 'nvb_layers_collapsed_v1';

/**
 * The view as an outline: pages, then every element in reading order with its children
 * underneath, like a layer list. Clicking a
 * row selects the element on the canvas; hovering a row outlines it there.
 */
@Component({
  selector: 'structure-tree',
  imports: [NvbIcon, UiTranslatePipe, BuilderSearchInput],
  templateUrl: './structure-tree.html',
  styleUrl: './structure-tree.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class StructureTree implements OnInit, OnDestroy {
  /** Test ids: `builder-structure-tree-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('structure-tree');

  private creatorStructureService = inject(CreatorStructureService);
  private elementsService = inject(ElementsService);
  private eventService = inject(EventService);
  private elementFocusService = inject(ElementFocusService);
  private elementHoverService = inject(ElementHoverService);
  private uiTranslationService = inject(UiTranslationService);
  private hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  private version = signal(0);

  focusedName = inject(BuilderSelectionService).focusedName;

  collapsed = signal<Set<string>>(this.loadCollapsed());

  query = signal<string>('');

  /** Rows that match the search; their ancestors stay visible so the place is clear. */
  private matchKeys = computed<Set<string> | null>(() => {
    const terms = this.normalize(this.query()).split(/\s+/).filter(Boolean);
    if (!terms.length) {
      return null;
    }
    const keys = new Set<string>();
    const walk = (nodes: ILayerNode[], ancestors: string[]): void => {
      nodes.forEach((node) => {
        const haystack = this.normalize(`${node.label} ${node.name} ${node.typeLabel}`);
        if (node.depth > 0 && terms.every((term) => haystack.includes(term))) {
          keys.add(node.key);
          ancestors.forEach((key) => keys.add(key));
        }
        walk(node.children, [...ancestors, node.key]);
      });
    };
    walk(this.roots(), []);
    return keys;
  });

  matchCount = computed<number>(() => {
    const keys = this.matchKeys();
    if (!keys) {
      return 0;
    }
    return this.rows().filter((row) => this.isMatch(row.node)).length;
  });

  isMatch(node: ILayerNode): boolean {
    const terms = this.normalize(this.query()).split(/\s+/).filter(Boolean);
    if (!terms.length || node.depth === 0) {
      return false;
    }
    const haystack = this.normalize(`${node.label} ${node.name} ${node.typeLabel}`);
    return terms.every((term) => haystack.includes(term));
  }

  roots = computed<ILayerNode[]>(() => {
    this.version();
    const structure = this.creatorStructureService.structure;
    const rootMap = (structure?.elements ?? {}) as Record<string, IBaseElement>;
    return (structure?.pages ?? []).map((page) => {
      const pageModel = rootMap[page.name] ?? null;
      const node = this.createNode(page.name, pageModel, page.name, 0, page.name);
      node.children = this.buildRows(page.rows ?? [], rootMap, 1, page.name, page.name);
      return node;
    });
  });

  /** The tree flattened to what is on screen, so the template stays one loop. */
  rows = computed<ILayerRow[]>(() => {
    const collapsed = this.collapsed();
    const matches = this.matchKeys();
    const output: ILayerRow[] = [];
    const walk = (nodes: ILayerNode[]) => {
      nodes.forEach((node) => {
        if (matches && !matches.has(node.key)) {
          return;
        }
        // While searching every branch with a hit is open, whatever was collapsed before.
        const expanded = matches ? true : !collapsed.has(node.key);
        output.push({ node, expanded });
        if (expanded) {
          walk(node.children);
        }
      });
    };
    walk(this.roots());
    return output;
  });

  elementCount = computed<number>(() => {
    let count = 0;
    const walk = (nodes: ILayerNode[]) =>
      nodes.forEach((node) => {
        count += 1;
        walk(node.children);
      });
    this.roots().forEach((page) => walk(page.children));
    return count;
  });

  private readonly refresh = (): void => this.version.update((value) => value + 1);

  ngOnInit(): void {
    this.eventService.onDrop.add(this.refresh);
    this.eventService.afterPropertyChanged.add(this.refresh);
    this.creatorStructureService.onStructureChanged.add(this.refresh);
  }

  ngOnDestroy(): void {
    this.eventService.onDrop.remove(this.refresh);
    this.eventService.afterPropertyChanged.remove(this.refresh);
    this.creatorStructureService.onStructureChanged.remove(this.refresh);
  }

  toggle(node: ILayerNode, event: MouseEvent): void {
    event.stopPropagation();
    const next = new Set(this.collapsed());
    if (next.has(node.key)) {
      next.delete(node.key);
    } else {
      next.add(node.key);
    }
    this.collapsed.set(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]));
    } catch {
      // Private mode or blocked storage: the tree still works, it just forgets.
    }
  }

  select(node: ILayerNode): void {
    if (!node.model) {
      return;
    }
    const activePage = this.creatorStructureService.builderActivePageName();
    if (node.pageName && node.pageName !== activePage) {
      this.creatorStructureService.setBuilderActivePageName(node.pageName);
      this.eventService.onPageFocus.fire({ payload: node.pageName });
    }
    // After a page switch the box is drawn on the next pass, so select once it exists.
    setTimeout(() => {
      this.elementFocusService.setFocus(node.model);
      this.reveal(node.name);
    });
  }

  hover(node: ILayerNode | null): void {
    if (node?.model) {
      this.elementHoverService.setHover(node.model);
    } else {
      this.elementHoverService.hoveredElementKey.set(null);
    }
  }

  isSelected(node: ILayerNode): boolean {
    return Boolean(node.model) && this.focusedName() === node.name;
  }

  private reveal(name: string): void {
    const root = this.hostRef.nativeElement.getRootNode() as Document | ShadowRoot;
    root
      .querySelector?.(`[data-testid="builder-column-${CSS.escape(name)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  private buildRows(
    rows: IRow[],
    ownerMap: Record<string, IBaseElement>,
    depth: number,
    parentKey: string,
    pageName: string,
  ): ILayerNode[] {
    const nodes: ILayerNode[] = [];
    (rows ?? []).forEach((row) => {
      (row?.columns ?? []).forEach((column) => {
        const name = String(column?.elementRef ?? '').trim();
        if (!name) {
          return;
        }
        const model =
          ownerMap[name] ?? (this.creatorStructureService.getElement(name) as IBaseElement) ?? null;
        const key = `${parentKey}/${name}`;
        const node = this.createNode(name, model, key, depth, pageName);
        const childMap =
          model && isTemplateContainerType(model.type) && model.template
            ? (model.template as Record<string, IBaseElement>)
            : ownerMap;
        node.children = this.buildRows(column.rows ?? [], childMap, depth + 1, key, pageName);
        Object.values(column.tabRows ?? {}).forEach((tabRows) => {
          node.children.push(...this.buildRows(tabRows ?? [], childMap, depth + 1, key, pageName));
        });
        nodes.push(node);
      });
    });
    return nodes;
  }

  private createNode(
    name: string,
    model: IBaseElement | null,
    key: string,
    depth: number,
    pageName: string,
  ): ILayerNode {
    const type = String(model?.type ?? (depth === 0 ? 'page' : '')).trim();
    const typeLabel = this.uiTranslationService.translate(
      `element.${type}`,
      String(this.elementsService.getElementByType(type)?.label ?? '').trim() || type,
    );
    const ownLabel = typeof model?.label === 'string' ? model.label.trim() : '';
    return {
      key,
      name,
      type,
      typeLabel,
      label: ownLabel && ownLabel !== name ? ownLabel : typeLabel || name,
      icon: depth === 0 ? 'description' : this.elementsService.getElementIcon(type, 'widgets'),
      iconSvg: depth === 0 ? '' : this.elementsService.getElementIconSvg(type, 'widgets'),
      depth,
      pageName,
      model,
      children: [],
    };
  }

  /** Lower case without diacritics, so "zinute" finds "Žinutė". */
  private normalize(value: string): string {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  private loadCollapsed(): Set<string> {
    try {
      const parsed = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]');
      return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch {
      return new Set();
    }
  }
}
