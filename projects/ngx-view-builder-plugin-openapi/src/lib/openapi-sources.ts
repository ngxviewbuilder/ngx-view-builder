import type { IDataSource, IStructure } from '@ngxviewbuilder/designer';
import { bodyTemplateFromSchema, dataSourceName, dataSourceUrl } from './openapi-catalog';
import type { IOpenApiCatalog, IOpenApiOperation, IOpenApiSourceLink } from './openapi.types';
import { collectViewDataPaths } from './openapi-view';

/** Methods that send a request body. */
export const BODY_METHODS: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH']);

export function sourceLink(operation: IOpenApiOperation): IOpenApiSourceLink {
  return {
    specId: operation.specId,
    operationId: operation.operationId,
    method: operation.method,
    path: operation.path,
  };
}

/** The data source type an endpoint becomes. */
export function sourceType(operation: IOpenApiOperation): 'rest' | 'sse' | 'websocket' {
  return operation.kind;
}

/** Short mark for lists: the HTTP method, or SSE / WS for a live endpoint. */
export function endpointBadge(operation: IOpenApiOperation): { text: string; tone: string } {
  if (operation.kind === 'sse') return { text: 'SSE', tone: 'live' };
  if (operation.kind === 'websocket') return { text: 'WS', tone: 'live' };
  return { text: operation.method, tone: operation.method.toLowerCase() };
}

/**
 * The params a data source takes from an endpoint, with the link back to it:
 * - REST: address, method and, for a method with a body, every field the API accepts;
 * - event stream: address and the event types the description lists;
 * - WebSocket: address and, when the channel takes a message, a connect message built
 *   from it the same way as a request body.
 * Every key a type does not use is cleared, so switching an existing source over leaves
 * nothing behind from its old type.
 */
export function sourceParams(
  operation: IOpenApiOperation,
  catalog: IOpenApiCatalog,
  structure: unknown,
): Record<string, unknown> {
  const url = dataSourceUrl(catalog.baseUrl, operation);
  const link = sourceLink(operation);
  const template = (schema: IOpenApiOperation['requestBody']) =>
    schema?.schema ? bodyTemplateFromSchema(schema.schema, collectViewDataPaths(structure)) : undefined;
  if (operation.kind === 'sse') {
    return {
      url,
      events: (operation.events ?? []).join(', '),
      messagePath: '',
      messageMode: 'replaceCurrent',
      openApi: link,
      method: undefined,
      body: undefined,
      payload: undefined,
    };
  }
  if (operation.kind === 'websocket') {
    return {
      url,
      protocols: '',
      message: template(operation.requestBody) ?? '',
      messagePath: '',
      messageMode: 'replaceCurrent',
      openApi: link,
      method: undefined,
      body: undefined,
      payload: undefined,
    };
  }
  return {
    url,
    method: operation.method,
    openApi: link,
    body: BODY_METHODS.has(operation.method) ? template(operation.requestBody) : undefined,
    payload: undefined,
    events: undefined,
    message: undefined,
    protocols: undefined,
  };
}

/** Drops the keys `sourceParams` clears, for writing a new source in one piece. */
function definedOnly(params: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined));
}

/** Adds a data source for the operation to the structure and returns the name it got. */
export function addSourceForOperation(
  structure: IStructure,
  operation: IOpenApiOperation,
  catalog: IOpenApiCatalog,
  preferredName?: string,
): string {
  const sources = (structure.dataSources ??= []) as IDataSource[];
  const used = new Set(sources.map((source) => source.name));
  const base = String(preferredName ?? '').trim() || dataSourceName(operation);
  let name = base;
  for (let index = 2; used.has(name); index += 1) {
    name = `${base}${index}`;
  }
  sources.push({
    name,
    title: operation.summary || operation.operationId,
    type: sourceType(operation),
    params: definedOnly(sourceParams(operation, catalog, structure)),
  } as IDataSource);
  return name;
}
