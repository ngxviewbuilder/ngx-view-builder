import type {
  INgxViewBuilderAiPlugin,
} from '@ngxviewbuilder/designer';
import type {
  IViewLogicGraph,
  IViewLogicNode,
} from '@ngxviewbuilder/plugin-shared';
import {
  elementNodeId,
  traceViewLogic,
} from '@ngxviewbuilder/plugin-shared';
import type { LogicMapState } from './logic-map.state';

export const NGX_VIEW_BUILDER_LOGIC_MAP_AI_ID = 'logicMap';

/**
 * The logic map for AI clients: the same graph the person sees, in a compact shape, plus
 * a command to put a field on the person's screen while explaining it.
 */
export function createLogicMapAiPlugin(state: LogicMapState): INgxViewBuilderAiPlugin {
  return {
    id: NGX_VIEW_BUILDER_LOGIC_MAP_AI_ID,
    title: 'Logic map',
    description:
      'How the open view works: every condition (visible, required, disabled, read-only, cleared), calculated value, validator, event action, data source and variable, as rules on elements and links between them, read back in plain words. Read it before explaining or changing the behaviour of a form, and to find broken references and calculation loops.',
    query: {
      element: 'Optional element name or path. Returns that element with its rules and everything upstream (what it depends on) and downstream (what it changes).',
      kind: 'Optional link type to keep: visibility, required, locked, value, reset, validation, data, action.',
    },
    read: (query) => {
      state.refresh();
      const graph = state.graph();
      const element = String(query['element'] ?? '').trim();
      const kind = String(query['kind'] ?? '').trim();
      if (element) {
        return describeElement(graph, element);
      }
      return describeGraph(graph, kind);
    },
    commands: [
      {
        name: 'show',
        description:
          'Opens the Logic map tab for the person with one element selected and its chain highlighted. Use it while explaining how a field works.',
        params: { element: 'Element name or path, e.g. "income" or "billing.city".' },
        example: { element: 'income' },
        run: (args) => {
          state.refresh();
          const node = findNode(state.graph(), String(args['element'] ?? ''));
          if (!node) {
            throw new Error(`No element '${String(args['element'] ?? '')}' in this view.`);
          }
          state.show(node.id);
          return { shown: node.name };
        },
      },
    ],
  };
}

function findNode(graph: IViewLogicGraph, name: string): IViewLogicNode | null {
  const normalized = name.trim();
  return (
    graph.nodes.find((node) => node.id === normalized) ??
    graph.nodes.find((node) => node.id === elementNodeId(normalized)) ??
    graph.nodes.find((node) => node.kind === 'element' && node.name.split('.').pop() === normalized) ??
    graph.nodes.find((node) => node.name === normalized) ??
    null
  );
}

function compactNode(node: IViewLogicNode) {
  return {
    id: node.id,
    kind: node.kind,
    name: node.name,
    label: node.label,
    ...(node.type ? { type: node.type } : {}),
    ...(node.pageName ? { page: node.pageName } : {}),
    ...(node.parent ? { parent: node.parent } : {}),
    ...(node.context ? { context: node.context } : {}),
  };
}

function describeGraph(graph: IViewLogicGraph, kind: string) {
  const rules = kind ? graph.rules.filter((rule) => rule.kind === kind) : graph.rules;
  const edges = kind ? graph.edges.filter((edge) => edge.kind === kind) : graph.edges;
  const used = new Set<string>();
  rules.forEach((rule) => {
    used.add(rule.owner);
    rule.sources.forEach((id) => used.add(id));
    rule.targets.forEach((id) => used.add(id));
  });
  return {
    summary: {
      elements: graph.nodes.filter((node) => node.kind === 'element').length,
      withLogic: used.size,
      rules: rules.length,
      links: edges.length,
      issues: graph.issues.length,
    },
    nodes: graph.nodes.filter((node) => used.has(node.id)).map(compactNode),
    rules: rules.map((rule) => ({
      owner: rule.owner,
      kind: rule.kind,
      property: rule.property,
      summary: rule.summary,
      ...(rule.expression ? { expression: rule.expression } : {}),
      ...(rule.sources.length ? { reads: rule.sources } : {}),
      ...(rule.targets.length ? { changes: rule.targets } : {}),
    })),
    issues: graph.issues,
  };
}

function describeElement(graph: IViewLogicGraph, name: string) {
  const node = findNode(graph, name);
  if (!node) {
    throw new Error(`No element '${name}' in this view. Read the logic map without a query to see every name.`);
  }
  const trace = traceViewLogic(graph, node.id);
  const label = (id: string) => graph.nodes.find((item) => item.id === id)?.label ?? id;
  return {
    element: compactNode(node),
    rules: graph.rules
      .filter((rule) => rule.owner === node.id)
      .map((rule) => ({ kind: rule.kind, property: rule.property, summary: rule.summary, expression: rule.expression })),
    dependsOn: (trace?.upstream ?? []).map((item) => ({ id: item.id, label: label(item.id), steps: item.depth })),
    affects: (trace?.downstream ?? []).map((item) => ({ id: item.id, label: label(item.id), steps: item.depth })),
    issues: graph.issues.filter((issue) => issue.nodeIds.includes(node.id)),
  };
}
