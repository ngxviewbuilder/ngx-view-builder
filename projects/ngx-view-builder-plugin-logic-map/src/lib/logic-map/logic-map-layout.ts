import type {
  IViewLogicEdge,
  IViewLogicNode,
  ViewLogicKind,
} from '@ngxviewbuilder/plugin-shared';

export const NODE_WIDTH = 224;
export const NODE_HEIGHT = 64;
const GAP_X = 104;
const GAP_Y = 18;
const ISOLATED_COLUMNS = 5;
const ISOLATED_TOP_GAP = 72;
const GROUP_GAP = 40;

export interface ILogicMapPlacedNode {
  node: IViewLogicNode;
  x: number;
  y: number;
  layer: number;
  isolated: boolean;
}

/** One drawn link: every kind of logic between the same two nodes shares one line. */
export interface ILogicMapLink {
  id: string;
  from: string;
  to: string;
  kinds: ViewLogicKind[];
  ruleIds: string[];
  path: string;
  /** Points back to an earlier column: part of a loop, drawn dashed. */
  backward: boolean;
  /** Midpoint, where the hover target and the label sit. */
  midX: number;
  midY: number;
}

export interface ILogicMapLayout {
  nodes: ILogicMapPlacedNode[];
  links: ILogicMapLink[];
  width: number;
  height: number;
  /** Where the block of nodes without logic starts, when there is one. */
  isolatedTop: number | null;
}

/** Kinds in drawing priority: the first one in this list colors a shared line. */
const KIND_PRIORITY: ViewLogicKind[] = ['value', 'visibility', 'required', 'locked', 'reset', 'validation', 'data', 'action'];

/**
 * Lays the graph out left to right, the way lineage tools draw data flow: what a value
 * comes from sits left of what it drives. Columns come from the longest path, the order
 * inside a column starts as the form order and is then swept a few times towards the
 * average position of each node's neighbours, which removes most crossings on real
 * forms without the cost of an exact method.
 */
export function layoutLogicMap(
  nodes: IViewLogicNode[],
  edges: IViewLogicEdge[],
  includeIsolated: boolean,
): ILogicMapLayout {
  const ids = new Set(nodes.map((node) => node.id));
  const visibleEdges = edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to));
  const connected = new Set<string>();
  visibleEdges.forEach((edge) => {
    connected.add(edge.from);
    connected.add(edge.to);
  });

  const graphNodes = nodes.filter((node) => connected.has(node.id));
  const isolatedNodes = includeIsolated ? nodes.filter((node) => !connected.has(node.id)) : [];
  const byId = new Map(nodes.map((node) => [node.id, node] as const));

  // Back edges (loops) are found in form order and left out of the layering.
  const backEdges = findBackEdges(graphNodes, visibleEdges);

  // Each group of linked nodes is laid out on its own and the groups are stacked in form
  // order, so an unrelated pair of fields never stretches the columns of a larger group.
  const placed = new Map<string, ILogicMapPlacedNode>();
  let top = 0;
  let layerCount = 0;
  components(graphNodes, visibleEdges).forEach((component) => {
    const ids = new Set(component.map((node) => node.id));
    const successors = new Map<string, string[]>();
    const predecessors = new Map<string, string[]>();
    component.forEach((node) => {
      successors.set(node.id, []);
      predecessors.set(node.id, []);
    });
    visibleEdges.forEach((edge) => {
      if (backEdges.has(edge.id) || !ids.has(edge.from)) {
        return;
      }
      successors.get(edge.from)?.push(edge.to);
      predecessors.get(edge.to)?.push(edge.from);
    });

    const layerOf = assignLayers(component, successors, predecessors);
    const layers: string[][] = [];
    component.forEach((node) => {
      const layer = layerOf.get(node.id) ?? 0;
      (layers[layer] ??= []).push(node.id);
    });
    for (let index = 0; index < layers.length; index++) {
      layers[index] ??= [];
    }
    layers.forEach((layer) => layer.sort((a, b) => (byId.get(a)?.order ?? 0) - (byId.get(b)?.order ?? 0)));
    reduceCrossings(layers, successors, predecessors);
    const y = placeVertically(layers, successors, predecessors);

    let bottom = 0;
    layers.forEach((layer, layerIndex) =>
      layer.forEach((id) => {
        const nodeY = top + (y.get(id) ?? 0);
        bottom = Math.max(bottom, nodeY + NODE_HEIGHT);
        placed.set(id, {
          node: byId.get(id) as IViewLogicNode,
          x: layerIndex * (NODE_WIDTH + GAP_X),
          y: nodeY,
          layer: layerIndex,
          isolated: false,
        });
      }),
    );
    layerCount = Math.max(layerCount, layers.length);
    top = bottom + GROUP_GAP;
  });
  let width = Math.max(0, layerCount * (NODE_WIDTH + GAP_X) - GAP_X);
  let height = Math.max(0, ...Array.from(placed.values()).map((item) => item.y + NODE_HEIGHT));

  let isolatedTop: number | null = null;
  if (isolatedNodes.length > 0) {
    isolatedTop = placed.size > 0 ? height + ISOLATED_TOP_GAP : 28;
    const columns = Math.max(1, Math.min(ISOLATED_COLUMNS, Math.max(layerCount, 3)));
    isolatedNodes.forEach((node, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      placed.set(node.id, {
        node,
        x: column * (NODE_WIDTH + GAP_X / 2),
        y: (isolatedTop as number) + row * (NODE_HEIGHT + GAP_Y),
        layer: -1,
        isolated: true,
      });
    });
    width = Math.max(width, columns * (NODE_WIDTH + GAP_X / 2) - GAP_X / 2);
    height = Math.max(...Array.from(placed.values()).map((item) => item.y + NODE_HEIGHT));
  }

  return {
    nodes: Array.from(placed.values()),
    links: buildLinks(visibleEdges, placed, backEdges),
    width,
    height,
    isolatedTop,
  };
}

/** Weakly connected groups, each sorted and the groups ordered by their first node in the form. */
function components(nodes: IViewLogicNode[], edges: IViewLogicEdge[]): IViewLogicNode[][] {
  const parent = new Map(nodes.map((node) => [node.id, node.id] as const));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) {
      root = parent.get(root) as string;
    }
    parent.set(id, root);
    return root;
  };
  edges.forEach((edge) => {
    if (parent.has(edge.from) && parent.has(edge.to)) {
      parent.set(find(edge.from), find(edge.to));
    }
  });
  const groups = new Map<string, IViewLogicNode[]>();
  nodes.forEach((node) => {
    const root = find(node.id);
    groups.set(root, [...(groups.get(root) ?? []), node]);
  });
  return Array.from(groups.values())
    .map((group) => group.sort((a, b) => a.order - b.order))
    .sort((a, b) => a[0].order - b[0].order);
}

function findBackEdges(nodes: IViewLogicNode[], edges: IViewLogicEdge[]): Set<string> {
  const outgoing = new Map<string, IViewLogicEdge[]>();
  edges.forEach((edge) => outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge]));
  const state = new Map<string, 1 | 2>();
  const back = new Set<string>();
  const visit = (id: string): void => {
    state.set(id, 1);
    (outgoing.get(id) ?? []).forEach((edge) => {
      const next = state.get(edge.to);
      if (next === 1) {
        back.add(edge.id);
      } else if (next === undefined) {
        visit(edge.to);
      }
    });
    state.set(id, 2);
  };
  nodes.forEach((node) => {
    if (!state.has(node.id)) {
      visit(node.id);
    }
  });
  return back;
}

function assignLayers(
  nodes: IViewLogicNode[],
  successors: Map<string, string[]>,
  predecessors: Map<string, string[]>,
): Map<string, number> {
  const incoming = new Map(nodes.map((node) => [node.id, predecessors.get(node.id)?.length ?? 0] as const));
  const layer = new Map<string, number>();
  const queue = nodes.filter((node) => incoming.get(node.id) === 0).map((node) => node.id);
  queue.forEach((id) => layer.set(id, 0));
  while (queue.length > 0) {
    const id = queue.shift() as string;
    (successors.get(id) ?? []).forEach((next) => {
      layer.set(next, Math.max(layer.get(next) ?? 0, (layer.get(id) ?? 0) + 1));
      incoming.set(next, (incoming.get(next) ?? 1) - 1);
      if (incoming.get(next) === 0) {
        queue.push(next);
      }
    });
  }
  // Pull pure sources next to what they feed, so a lone input does not sit far left.
  nodes.forEach((node) => {
    const next = successors.get(node.id) ?? [];
    if ((predecessors.get(node.id)?.length ?? 0) === 0 && next.length > 0) {
      const nearest = Math.min(...next.map((id) => layer.get(id) ?? 1));
      layer.set(node.id, Math.max(0, nearest - 1));
    }
  });
  return layer;
}

function reduceCrossings(
  layers: string[][],
  successors: Map<string, string[]>,
  predecessors: Map<string, string[]>,
): void {
  const position = new Map<string, number>();
  const remember = (): void =>
    layers.forEach((layer) => layer.forEach((id, index) => position.set(id, index)));
  remember();
  const sortBy = (layer: string[], neighbours: Map<string, string[]>): void => {
    const weight = new Map<string, number>();
    layer.forEach((id, index) => {
      const linked = (neighbours.get(id) ?? []).map((other) => position.get(other)).filter((value): value is number => value !== undefined);
      weight.set(id, linked.length > 0 ? linked.reduce((sum, value) => sum + value, 0) / linked.length : index);
    });
    layer.sort((a, b) => (weight.get(a) as number) - (weight.get(b) as number));
    layer.forEach((id, index) => position.set(id, index));
  };
  for (let sweep = 0; sweep < 4; sweep++) {
    for (let index = 1; index < layers.length; index++) {
      sortBy(layers[index], predecessors);
    }
    for (let index = layers.length - 2; index >= 0; index--) {
      sortBy(layers[index], successors);
    }
  }
}

/** Each node moves towards the middle of its neighbours, keeping its column order and spacing. */
function placeVertically(
  layers: string[][],
  successors: Map<string, string[]>,
  predecessors: Map<string, string[]>,
): Map<string, number> {
  const step = NODE_HEIGHT + GAP_Y;
  const y = new Map<string, number>();
  layers.forEach((layer) => layer.forEach((id, index) => y.set(id, index * step)));

  const settle = (layer: string[], neighbours: Map<string, string[]>): void => {
    const desired = layer.map((id) => {
      const linked = (neighbours.get(id) ?? []).map((other) => y.get(other)).filter((value): value is number => value !== undefined);
      return linked.length > 0 ? linked.reduce((sum, value) => sum + value, 0) / linked.length : (y.get(id) as number);
    });
    // Forward pass keeps spacing, backward pass pulls the column back up where it can.
    const placed: number[] = [];
    desired.forEach((value, index) => {
      placed[index] = index === 0 ? Math.max(0, value) : Math.max(value, placed[index - 1] + step);
    });
    for (let index = placed.length - 2; index >= 0; index--) {
      placed[index] = Math.min(placed[index], placed[index + 1] - step);
    }
    placed.forEach((value, index) => y.set(layer[index], Math.max(0, value)));
    for (let index = 1; index < layer.length; index++) {
      const previous = y.get(layer[index - 1]) as number;
      if ((y.get(layer[index]) as number) < previous + step) {
        y.set(layer[index], previous + step);
      }
    }
  };

  for (let sweep = 0; sweep < 3; sweep++) {
    for (let index = 1; index < layers.length; index++) {
      settle(layers[index], predecessors);
    }
    for (let index = layers.length - 2; index >= 0; index--) {
      settle(layers[index], successors);
    }
  }
  const top = Math.min(...Array.from(y.values()), 0);
  y.forEach((value, id) => y.set(id, value - top));
  return y;
}

function buildLinks(
  edges: IViewLogicEdge[],
  placed: Map<string, ILogicMapPlacedNode>,
  backEdges: Set<string>,
): ILogicMapLink[] {
  const grouped = new Map<string, { from: string; to: string; kinds: Set<ViewLogicKind>; ruleIds: Set<string>; backward: boolean }>();
  edges.forEach((edge) => {
    const key = `${edge.from}>${edge.to}`;
    const entry = grouped.get(key) ?? { from: edge.from, to: edge.to, kinds: new Set(), ruleIds: new Set(), backward: false };
    entry.kinds.add(edge.kind);
    entry.ruleIds.add(edge.ruleId);
    entry.backward ||= backEdges.has(edge.id);
    grouped.set(key, entry);
  });

  // Spread the ends of several links over the side of a node instead of one point.
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  grouped.forEach((entry, key) => {
    outgoing.set(entry.from, [...(outgoing.get(entry.from) ?? []), key]);
    incoming.set(entry.to, [...(incoming.get(entry.to) ?? []), key]);
  });
  const portY = (nodeId: string, key: string, list: Map<string, string[]>, other: (key: string) => string): number => {
    const node = placed.get(nodeId) as ILogicMapPlacedNode;
    const keys = [...(list.get(nodeId) ?? [])].sort((a, b) => (placed.get(other(a))?.y ?? 0) - (placed.get(other(b))?.y ?? 0));
    const index = keys.indexOf(key);
    const span = NODE_HEIGHT * 0.56;
    const offset = keys.length > 1 ? (index / (keys.length - 1) - 0.5) * span : 0;
    return node.y + NODE_HEIGHT / 2 + offset;
  };

  return Array.from(grouped.entries()).map(([key, entry]) => {
    const from = placed.get(entry.from) as ILogicMapPlacedNode;
    const to = placed.get(entry.to) as ILogicMapPlacedNode;
    const x1 = from.x + NODE_WIDTH;
    const y1 = portY(entry.from, key, outgoing, (k) => grouped.get(k)?.to ?? '');
    const x2 = to.x;
    const y2 = portY(entry.to, key, incoming, (k) => grouped.get(k)?.from ?? '');
    const backward = entry.backward || x2 <= x1;
    let path: string;
    let midX: number;
    let midY: number;
    if (backward) {
      // Around the outside: out to the right, under both nodes, back in from the left.
      const drop = Math.max(y1, y2) + NODE_HEIGHT;
      path = `M ${x1} ${y1} C ${x1 + 60} ${y1}, ${x1 + 60} ${drop}, ${x1} ${drop} L ${x2} ${drop} C ${x2 - 60} ${drop}, ${x2 - 60} ${y2}, ${x2} ${y2}`;
      midX = (x1 + x2) / 2;
      midY = drop;
    } else {
      const bend = Math.max(36, (x2 - x1) / 2);
      path = `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
      midX = (x1 + x2) / 2;
      midY = (y1 + y2) / 2;
    }
    const kinds = KIND_PRIORITY.filter((kind) => entry.kinds.has(kind));
    return {
      id: key,
      from: entry.from,
      to: entry.to,
      kinds,
      ruleIds: Array.from(entry.ruleIds),
      path,
      backward,
      midX,
      midY,
    };
  });
}
