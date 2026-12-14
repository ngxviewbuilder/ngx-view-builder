export type JsonObjectCreatorContainerType = 'object' | 'array';

export type JsonObjectCreatorValueSource = 'literal' | 'binding';

export type JsonObjectCreatorValueType =
  | JsonObjectCreatorContainerType
  | 'string'
  | 'number'
  | 'boolean'
  | 'null';

/**
 * What the single "Type" picker of a row offers. It folds the value source into the type
 * list, so "take this from a form field" is one choice among the others instead of a
 * second select next to it.
 */
export type JsonObjectCreatorRowKind = JsonObjectCreatorValueType | 'binding';

/** Tree rows for any shape, or a spreadsheet-like grid for a list of flat records. */
export type JsonObjectCreatorViewMode = 'tree' | 'table';

/** Primitive types a table column can hold. */
export type JsonObjectCreatorColumnType = 'string' | 'number' | 'boolean';

export type JsonObjectCreatorTemplateId = 'options' | 'records' | 'texts' | 'object';

/** Which control of a row an issue belongs to, so it can be shown next to it. */
export type JsonObjectCreatorIssueField = 'key' | 'value' | 'binding';

export interface IJsonObjectCreatorIssue {
  field: JsonObjectCreatorIssueField;
  message: string;
}

export interface IJsonObjectCreatorNode {
  id: string;
  key: string;
  valueType: JsonObjectCreatorValueType;
  valueSource: JsonObjectCreatorValueSource;
  literalValue: string;
  booleanValue: boolean;
  bindingPath: string;
  collapsed: boolean;
  children: IJsonObjectCreatorNode[];
}

export interface IJsonObjectCreatorColumn {
  key: string;
  type: JsonObjectCreatorColumnType;
}
