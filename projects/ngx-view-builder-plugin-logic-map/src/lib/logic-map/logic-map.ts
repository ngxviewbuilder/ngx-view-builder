import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  BuilderIconButton,
  BuilderSearchInput,
  NvbIcon,
  NvbSelect,
} from '@ngxviewbuilder/designer';
import {
  IViewLogicIssue,
  IViewLogicNode,
  IViewLogicRule,
  NvbPluginI18n,
  NvbTranslatePipe,
  VIEW_LOGIC_KINDS,
  ViewLogicKind,
  ViewLogicSegment,
  traceViewLogic,
  NVB_PLUGIN_ICONS,
} from '@ngxviewbuilder/plugin-shared';
import { LogicMapState } from '../logic-map.state';
import { ILogicMapLayout, ILogicMapLink, NODE_HEIGHT, NODE_WIDTH, layoutLogicMap } from './logic-map-layout';
import { buildLogicMapSvg } from './logic-map-export';

/** Second encoding next to colour, so a link type never depends on colour alone. */
export const LOGIC_KIND_DASH: Record<ViewLogicKind, string> = {
  visibility: '',
  required: '7 4',
  locked: '9 3 2 3',
  value: '',
  reset: '4 3',
  validation: '2 3',
  data: '',
  action: '12 4',
};

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2;
const FIT_PADDING = 48;
const MINIMAP_WIDTH = 184;
const MINIMAP_HEIGHT = 120;
const FILTER_STORAGE_KEY = 'nvb-logic-map.filters.v1';

interface IViewport {
  x: number;
  y: number;
  zoom: number;
}

@Component({
  selector: 'nvb-logic-map',
  imports: [NvbTranslatePipe, NvbIcon, NvbSelect, BuilderIconButton, BuilderSearchInput],
  templateUrl: './logic-map.html',
  styleUrl: './logic-map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(keydown)': 'onKeydown($event)',
  },
})
export class LogicMap implements OnInit, AfterViewInit, OnDestroy {
  readonly state = inject(LogicMapState);

  readonly icons = NVB_PLUGIN_ICONS;

  private readonly canvasRef = viewChild<ElementRef<HTMLElement>>('canvas');

  readonly kinds = VIEW_LOGIC_KINDS;

  readonly kindDash = LOGIC_KIND_DASH;

  private readonly i18n = inject(NvbPluginI18n);

  readonly nodeWidth = NODE_WIDTH;

  readonly nodeHeight = NODE_HEIGHT;

  readonly minimapWidth = MINIMAP_WIDTH;

  readonly minimapHeight = MINIMAP_HEIGHT;

  readonly search = signal('');

  readonly hiddenKinds = signal<Set<ViewLogicKind>>(new Set());

  readonly showIsolated = signal(false);

  readonly page = signal('');

  readonly directOnly = signal(false);

  readonly hoveredNodeId = signal<string | null>(null);

  readonly hoveredLink = signal<ILogicMapLink | null>(null);

  readonly viewport = signal<IViewport>({ x: 0, y: 0, zoom: 1 });

  readonly canvasSize = signal({ width: 800, height: 600 });

  private resizeObserver: ResizeObserver | null = null;

  private panStart: { x: number; y: number; viewport: IViewport; pointerId: number } | null = null;

  private fittedOnce = false;

  /** Until the person pans or zooms, the map keeps fitting itself as filters change it. */
  private userMoved = false;

  readonly graph = this.state.graph;

  readonly nodeById = computed(() => new Map(this.graph().nodes.map((node) => [node.id, node] as const)));

  readonly ruleById = computed(() => new Map(this.graph().rules.map((rule) => [rule.id, rule] as const)));

  readonly pages = computed(() => this.graph().pages.filter((page) => page.name));

  /** Nodes the current page filter keeps; data sources and variables belong to every page. */
  private readonly pageNodes = computed(() => {
    const page = this.page();
    return this.graph().nodes.filter(
      (node) => !page || node.kind !== 'element' || node.pageName === page || !node.pageName,
    );
  });

  readonly visibleEdges = computed(() => {
    const hidden = this.hiddenKinds();
    const ids = new Set(this.pageNodes().map((node) => node.id));
    return this.graph().edges.filter(
      (edge) => !hidden.has(edge.kind) && ids.has(edge.from) && ids.has(edge.to),
    );
  });

  readonly kindCounts = computed(() => {
    const counts = new Map<ViewLogicKind, number>();
    this.graph().rules.forEach((rule) => counts.set(rule.kind, (counts.get(rule.kind) ?? 0) + 1));
    return counts;
  });

  readonly layout = computed<ILogicMapLayout>(() =>
    layoutLogicMap(this.pageNodes(), this.visibleEdges(), this.showIsolated()),
  );

  readonly linkedCount = computed(() => this.layout().nodes.filter((item) => !item.isolated).length);

  readonly elementCount = computed(() => this.graph().nodes.filter((node) => node.kind === 'element').length);

  readonly rulesByOwner = computed(() => {
    const map = new Map<string, IViewLogicRule[]>();
    this.graph().rules.forEach((rule) => map.set(rule.owner, [...(map.get(rule.owner) ?? []), rule]));
    return map;
  });

  readonly issuesByNode = computed(() => {
    const map = new Map<string, IViewLogicIssue[]>();
    this.graph().issues.forEach((issue) =>
      issue.nodeIds.forEach((id) => map.set(id, [...(map.get(id) ?? []), issue])),
    );
    return map;
  });

  readonly errorCount = computed(() => this.graph().issues.filter((issue) => issue.severity === 'error').length);

  readonly selectedNode = computed(() => {
    const id = this.state.selectedId();
    return id ? (this.nodeById().get(id) ?? null) : null;
  });

  readonly trace = computed(() => {
    const id = this.state.selectedId();
    return id ? traceViewLogic({ ...this.graph(), edges: this.visibleEdges() }, id) : null;
  });

  /** What stays bright while something is selected or hovered; everything else steps back. */
  readonly focusSet = computed<Set<string> | null>(() => {
    const trace = this.trace();
    if (trace) {
      const keep = (list: Array<{ id: string; depth: number }>) =>
        list.filter((item) => !this.directOnly() || item.depth === 1).map((item) => item.id);
      return new Set([trace.node.id, ...keep(trace.upstream), ...keep(trace.downstream)]);
    }
    const hovered = this.hoveredNodeId();
    if (hovered) {
      const set = new Set([hovered]);
      this.visibleEdges().forEach((edge) => {
        if (edge.from === hovered) set.add(edge.to);
        if (edge.to === hovered) set.add(edge.from);
      });
      return set;
    }
    return null;
  });

  readonly searchMatches = computed(() => {
    const term = this.search().trim().toLowerCase();
    const nodes = this.layout().nodes.map((item) => item.node);
    const list = term
      ? this.graph().nodes.filter(
          (node) => node.label.toLowerCase().includes(term) || node.name.toLowerCase().includes(term),
        )
      : nodes.filter((node) => (this.rulesByOwner().get(node.id)?.length ?? 0) > 0);
    return list.slice(0, 200);
  });

  readonly searchHighlight = computed(() => {
    const term = this.search().trim();
    return term ? new Set(this.searchMatches().map((node) => node.id)) : null;
  });

  readonly minimapScale = computed(() => {
    const layout = this.layout();
    return Math.min(
      (MINIMAP_WIDTH - 12) / Math.max(1, layout.width),
      (MINIMAP_HEIGHT - 12) / Math.max(1, layout.height),
    );
  });

  readonly minimapViewport = computed(() => {
    const view = this.viewport();
    const size = this.canvasSize();
    const scale = this.minimapScale();
    return {
      x: 6 + (-view.x / view.zoom) * scale,
      y: 6 + (-view.y / view.zoom) * scale,
      width: (size.width / view.zoom) * scale,
      height: (size.height / view.zoom) * scale,
    };
  });

  readonly zoomPercent = computed(() => Math.round(this.viewport().zoom * 100));

  constructor() {
    effect(() => {
      this.layout();
      this.canvasSize();
      untracked(() => {
        if (this.fittedOnce && !this.userMoved && !this.state.selectedId()) {
          this.fit();
        }
      });
    });

    // A selected field is framed together with everything it depends on and changes, also
    // when the detail panel opening makes the canvas narrower.
    effect(() => {
      const id = this.state.selectedId();
      const focus = this.focusSet();
      const layout = this.layout();
      this.canvasSize();
      if (id) {
        untracked(() => this.frame(focus ?? new Set([id]), layout));
      }
    });
  }

  ngOnInit(): void {
    this.state.refresh();
    this.restoreFilters();
  }

  ngAfterViewInit(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) {
      return;
    }
    this.resizeObserver = new ResizeObserver(() => {
      this.canvasSize.set({ width: canvas.clientWidth, height: canvas.clientHeight });
      if (!this.fittedOnce && canvas.clientWidth > 0) {
        this.fittedOnce = true;
        if (!this.state.selectedId()) {
          this.fit();
        }
      }
    });
    this.resizeObserver.observe(canvas);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  // ── Filters ──────────────────────────────────────────────────────────────────

  toggleKind(kind: ViewLogicKind): void {
    this.hiddenKinds.update((current) => {
      const next = new Set(current);
      if (next.has(kind)) {
        next.delete(kind);
      } else {
        next.add(kind);
      }
      return next;
    });
    this.saveFilters();
  }

  showOnlyKind(kind: ViewLogicKind): void {
    this.hiddenKinds.set(new Set(this.kinds.filter((item) => item !== kind)));
    this.saveFilters();
  }

  showAllKinds(): void {
    this.hiddenKinds.set(new Set());
    this.saveFilters();
  }

  setShowIsolated(value: boolean): void {
    this.showIsolated.set(value);
    this.saveFilters();
    setTimeout(() => this.fitToScreen());
  }

  setPage(value: string): void {
    this.page.set(value);
    setTimeout(() => this.fitToScreen());
  }

  // ── Selection ────────────────────────────────────────────────────────────────

  select(nodeId: string | null): void {
    this.state.selectedId.set(nodeId);
  }

  onNodeClick(event: MouseEvent, nodeId: string): void {
    event.stopPropagation();
    this.select(this.state.selectedId() === nodeId ? null : nodeId);
  }

  isDimmed(nodeId: string): boolean {
    const focus = this.focusSet();
    const search = this.searchHighlight();
    return (focus !== null && !focus.has(nodeId)) || (focus === null && search !== null && !search.has(nodeId));
  }

  isLinkDimmed(link: ILogicMapLink): boolean {
    const focus = this.focusSet();
    if (!focus) {
      return this.searchHighlight() !== null;
    }
    if (!focus.has(link.from) || !focus.has(link.to)) {
      return true;
    }
    const trace = this.trace();
    if (!trace) {
      return false;
    }
    // In a trace only links along the chain count, not a link between two upstream nodes.
    const up = new Set(trace.upstream.map((item) => item.id));
    const down = new Set(trace.downstream.map((item) => item.id));
    const selected = trace.node.id;
    const alongUp = (up.has(link.from) || link.from === selected) && (up.has(link.to) || link.to === selected);
    const alongDown = (down.has(link.from) || link.from === selected) && (down.has(link.to) || link.to === selected);
    return !(alongUp || alongDown);
  }

  linkColor(link: ILogicMapLink): string {
    return `var(--nvb-logic-${link.kinds[0]})`;
  }

  rulesOf(nodeId: string): IViewLogicRule[] {
    return this.rulesByOwner().get(nodeId) ?? [];
  }

  issuesOf(nodeId: string): IViewLogicIssue[] {
    return this.issuesByNode().get(nodeId) ?? [];
  }

  labelOf(nodeId: string): string {
    return this.nodeById().get(nodeId)?.label ?? nodeId.replace(/^[a-z]+:/, '');
  }

  isRef(segment: ViewLogicSegment): segment is { ref: string; label: string } {
    return 'ref' in segment;
  }

  segmentText(segment: ViewLogicSegment): string {
    return 'text' in segment ? segment.text : segment.label;
  }

  linkRules(link: ILogicMapLink): IViewLogicRule[] {
    return link.ruleIds.map((id) => this.ruleById().get(id)).filter((rule): rule is IViewLogicRule => !!rule);
  }

  focusIssue(issue: IViewLogicIssue): void {
    const target = issue.nodeIds.find((id) => !id.startsWith('missing:')) ?? issue.nodeIds[0];
    if (target) {
      this.select(target);
    }
  }

  openInBuilder(node: IViewLogicNode): void {
    if (node.kind === 'element') {
      this.state.openInBuilder(node.name);
    }
  }

  depthLabel(depth: number): string {
    return depth === 1 ? this.i18n.t('logicMap.depth.direct') : this.i18n.t('logicMap.depth.steps', { count: depth });
  }

  // ── Viewport ─────────────────────────────────────────────────────────────────

  zoomBy(factor: number, origin?: { x: number; y: number }): void {
    this.userMoved = true;
    const view = this.viewport();
    const size = this.canvasSize();
    const point = origin ?? { x: size.width / 2, y: size.height / 2 };
    const zoom = clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    const ratio = zoom / view.zoom;
    this.viewport.set({
      zoom,
      x: point.x - (point.x - view.x) * ratio,
      y: point.y - (point.y - view.y) * ratio,
    });
  }

  resetZoom(): void {
    const view = this.viewport();
    this.zoomBy(1 / view.zoom);
  }

  /** The toolbar button: fit, and keep fitting as filters change. */
  fitToScreen(): void {
    this.userMoved = false;
    this.fit();
  }

  fit(): void {
    const layout = this.layout();
    const size = this.canvasSize();
    if (layout.width === 0 || size.width === 0) {
      this.viewport.set({ x: FIT_PADDING, y: FIT_PADDING, zoom: 1 });
      return;
    }
    const zoom = clamp(
      Math.min(
        (size.width - FIT_PADDING * 2) / layout.width,
        (size.height - FIT_PADDING * 2) / layout.height,
        1,
      ),
      MIN_ZOOM,
      MAX_ZOOM,
    );
    this.viewport.set({
      zoom,
      x: (size.width - layout.width * zoom) / 2,
      y: Math.max(FIT_PADDING, (size.height - layout.height * zoom) / 2),
    });
  }

  /** Brings a set of nodes into view: pans when they fit, zooms out (not below 50%) when not. */
  private frame(ids: Set<string>, layout: ILogicMapLayout): void {
    const items = layout.nodes.filter((item) => ids.has(item.node.id));
    const size = this.canvasSize();
    if (items.length === 0 || size.width === 0) {
      return;
    }
    const left = Math.min(...items.map((item) => item.x));
    const top = Math.min(...items.map((item) => item.y));
    const right = Math.max(...items.map((item) => item.x + NODE_WIDTH));
    const bottom = Math.max(...items.map((item) => item.y + NODE_HEIGHT));
    const view = this.viewport();
    const fitZoom = Math.min(
      (size.width - FIT_PADDING * 2) / Math.max(1, right - left),
      (size.height - FIT_PADDING * 2) / Math.max(1, bottom - top),
    );
    const zoom = clamp(Math.min(Math.max(view.zoom, 0.8), fitZoom), 0.5, MAX_ZOOM);
    this.viewport.set({
      zoom,
      x: size.width / 2 - ((left + right) / 2) * zoom,
      y: size.height / 2 - ((top + bottom) / 2) * zoom,
    });
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    this.userMoved = true;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (event.ctrlKey || event.metaKey) {
      this.zoomBy(Math.exp(-event.deltaY * 0.0022), { x: event.clientX - rect.left, y: event.clientY - rect.top });
      return;
    }
    const view = this.viewport();
    const dx = event.shiftKey && event.deltaX === 0 ? event.deltaY : event.deltaX;
    const dy = event.shiftKey && event.deltaX === 0 ? 0 : event.deltaY;
    this.viewport.set({ ...view, x: view.x - dx, y: view.y - dy });
  }

  onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || (event.target as HTMLElement).closest('.lm-node, .lm-overlay')) {
      return;
    }
    this.panStart = { x: event.clientX, y: event.clientY, viewport: this.viewport(), pointerId: event.pointerId };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.panStart || event.pointerId !== this.panStart.pointerId) {
      return;
    }
    const { viewport } = this.panStart;
    this.userMoved = true;
    this.viewport.set({
      ...viewport,
      x: viewport.x + event.clientX - this.panStart.x,
      y: viewport.y + event.clientY - this.panStart.y,
    });
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.panStart) {
      return;
    }
    const moved = Math.abs(event.clientX - this.panStart.x) + Math.abs(event.clientY - this.panStart.y);
    this.panStart = null;
    if (moved < 4) {
      this.select(null);
    }
  }

  onMinimapPointer(event: PointerEvent): void {
    this.userMoved = true;
    if (event.type === 'pointerdown') {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } else if (event.buttons !== 1) {
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const scale = this.minimapScale();
    const view = this.viewport();
    const size = this.canvasSize();
    const worldX = (event.clientX - rect.left - 6) / scale;
    const worldY = (event.clientY - rect.top - 6) / scale;
    this.viewport.set({
      ...view,
      x: size.width / 2 - worldX * view.zoom,
      y: size.height / 2 - worldY * view.zoom,
    });
  }

  /** Map shortcuts work while focus is inside the map, never while typing in a field. */
  onKeydown(event: KeyboardEvent): void {
    const target = event.composedPath()[0] as HTMLElement | null;
    if (event.ctrlKey || event.metaKey || event.altKey || target?.closest?.('input, textarea, select, [contenteditable="true"]')) {
      return;
    }
    if (event.key === 'Escape') {
      this.select(null);
    } else if (event.key === '+' || event.key === '=') {
      this.zoomBy(1.2);
    } else if (event.key === '-') {
      this.zoomBy(1 / 1.2);
    } else if (event.key === '0') {
      this.resetZoom();
    } else if (event.key === 'f' || event.key === 'F') {
      this.fitToScreen();
    } else {
      return;
    }
    event.preventDefault();
  }

  // ── Export ───────────────────────────────────────────────────────────────────

  downloadSvg(): void {
    const svg = buildLogicMapSvg(this.layout(), this.rulesByOwner(), this.isDarkTheme(), (kind) =>
      this.i18n.t(`logicMap.kind.${kind}`),
    );
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'logic-map.svg';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private isDarkTheme(): boolean {
    return this.canvasRef()?.nativeElement.closest('[data-theme="dark"]') !== null;
  }

  // ── Persistence ──────────────────────────────────────────────────────────────

  private restoreFilters(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(FILTER_STORAGE_KEY) ?? 'null') as {
        hidden?: ViewLogicKind[];
        isolated?: boolean;
      } | null;
      if (saved) {
        this.hiddenKinds.set(new Set((saved.hidden ?? []).filter((kind) => this.kinds.includes(kind))));
        this.showIsolated.set(saved.isolated === true);
      }
    } catch {
      // Filters are a convenience; the defaults are fine.
    }
  }

  private saveFilters(): void {
    try {
      localStorage.setItem(
        FILTER_STORAGE_KEY,
        JSON.stringify({ hidden: Array.from(this.hiddenKinds()), isolated: this.showIsolated() }),
      );
    } catch {
      // ignore
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
