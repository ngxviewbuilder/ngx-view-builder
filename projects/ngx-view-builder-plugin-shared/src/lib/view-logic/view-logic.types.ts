/**
 * The logic of one view as a graph: what each element does, what it reads and what it
 * changes. Built from the view JSON alone, so the logic map, the documentation and AI
 * clients all describe the very same thing.
 */

export type ViewLogicNodeKind = 'element' | 'dataSource' | 'variable' | 'rule' | 'trigger' | 'missing';

/**
 * What a link means, in the groups people think in. `locked` covers disabled and
 * read-only, `value` covers calculated and set values, `data` covers data sources,
 * options and reloads, `action` covers dialogs, navigation, messages and submit.
 */
export type ViewLogicKind =
  | 'visibility'
  | 'required'
  | 'locked'
  | 'value'
  | 'reset'
  | 'validation'
  | 'data'
  | 'action';

export const VIEW_LOGIC_KINDS: ViewLogicKind[] = [
  'visibility',
  'required',
  'locked',
  'value',
  'reset',
  'validation',
  'data',
  'action',
];

export interface IViewLogicNode {
  /** `el:<path>`, `ds:<name>`, `var:<name>`, `rule:<id>`, `trigger:<id>` or `missing:<token>`. */
  id: string;
  kind: ViewLogicNodeKind;
  /** Element path (`billing.city` for a panel child), data source or variable name. */
  name: string;
  /** What people call it: the label, title or caption, falling back to the name. */
  label: string;
  /** Element type, e.g. `number`. */
  type?: string;
  /** Element type as people read it, e.g. "Number input". */
  typeLabel?: string;
  /** Element group from the library: inputs, containers, content, actions, tables. */
  group?: string;
  pageName?: string;
  pageLabel?: string;
  /** Path of the container the element sits in, when it is not on the page itself. */
  parent?: string;
  /**
   * Where the element sits, said the way people would: "Column of Order lines" for a
   * dynamic table column, "In Billing address" for a panel child. Empty on page level.
   */
  context?: string;
  /** Position in the view, top to bottom, for ordering lists and layers. */
  order: number;
  required?: boolean;
  hidden?: boolean;
}

/** One piece of text in a rule, either plain words or a reference to a node. */
export type ViewLogicSegment = { text: string } | { ref: string; label: string };

export interface IViewLogicRule {
  id: string;
  kind: ViewLogicKind;
  /** The node the rule is written on. */
  owner: string;
  /** Where on the owner it lives: `visibleIf`, `events[0]`, `validators[1]`, `dataSource`… */
  property: string;
  /** The rule read back as a sentence, e.g. "Visible when Income > 10". */
  summary: string;
  /** The same sentence with references kept apart, for rendering names as links. */
  segments: ViewLogicSegment[];
  /** The expression as written, when the rule has one. */
  expression?: string;
  /**
   * What the rule is, for code that must not read the words: the validator type for a
   * validator (`required`, `min`…), the action type for an action (`dataSource`, `dialog`…).
   */
  subtype?: string;
  /** When the rule runs, for events: click, change, load… */
  trigger?: string;
  /** Nodes the rule reads. */
  sources: string[];
  /** Nodes the rule changes, for events, rules and triggers. */
  targets: string[];
}

export interface IViewLogicEdge {
  id: string;
  from: string;
  to: string;
  kind: ViewLogicKind;
  ruleId: string;
}

export type ViewLogicIssueCode =
  | 'unknownReference'
  | 'unknownTarget'
  | 'unknownDataSource'
  | 'cycle'
  | 'selfReference';

export interface IViewLogicIssue {
  severity: 'error' | 'warning';
  code: ViewLogicIssueCode;
  message: string;
  nodeIds: string[];
  ruleId?: string;
}

export interface IViewLogicGraph {
  nodes: IViewLogicNode[];
  rules: IViewLogicRule[];
  edges: IViewLogicEdge[];
  issues: IViewLogicIssue[];
  pages: Array<{ name: string; label: string }>;
}

export interface IViewLogicTrace {
  node: IViewLogicNode;
  /** Every node it depends on, nearest first, with the distance in links. */
  upstream: Array<{ id: string; depth: number }>;
  /** Every node it changes, nearest first. */
  downstream: Array<{ id: string; depth: number }>;
}
