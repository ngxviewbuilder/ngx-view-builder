import type {
  INgxViewBuilderOpenApiSpec,
  IOpenApiCatalog,
  IOpenApiOperation,
  IOpenApiParameter,
  IOpenApiSchema,
  OpenApiMethod,
} from './openapi.types';

type Json = Record<string, unknown>;

const METHODS: OpenApiMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** Nesting kept when a schema is expanded; deeper levels are cut off. */
const MAX_SCHEMA_DEPTH = 8;

const isObject = (value: unknown): value is Json =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * Turns an OpenAPI 3.0 or 3.1 document (JSON, already parsed) into the flat list of
 * operations the builder works with. Throws with a message a person can act on when the
 * document is not something it can read.
 */
export function buildOpenApiCatalog(
  document: unknown,
  spec: INgxViewBuilderOpenApiSpec,
  documentUrl?: string,
): IOpenApiCatalog {
  if (!isObject(document)) {
    throw new Error('The API description is not a JSON object.');
  }
  if (text(document['asyncapi'])) {
    return buildAsyncApiCatalog(document, spec, documentUrl);
  }
  if (text(document['swagger'])) {
    throw new Error('Swagger 2.0 is not supported. Convert the description to OpenAPI 3 first.');
  }
  if (!text(document['openapi']).startsWith('3.')) {
    throw new Error('Not an OpenAPI 3 document: the "openapi" field is missing.');
  }
  const info = isObject(document['info']) ? document['info'] : {};
  const resolver = new SchemaResolver(document);
  const operations: IOpenApiOperation[] = [];
  const usedIds = new Set<string>();
  const paths = isObject(document['paths']) ? document['paths'] : {};
  Object.entries(paths).forEach(([path, rawItem]) => {
    const item = resolver.deref(rawItem);
    if (!isObject(item)) {
      return;
    }
    const sharedParameters = Array.isArray(item['parameters']) ? item['parameters'] : [];
    METHODS.forEach((method) => {
      const operation = resolver.deref(item[method.toLowerCase()]);
      if (!isObject(operation)) {
        return;
      }
      operations.push(
        readOperation(spec.id, method, path, operation, sharedParameters, resolver, usedIds),
      );
    });
  });
  const tags = (Array.isArray(document['tags']) ? document['tags'] : [])
    .filter(isObject)
    .map((tag) => ({ name: text(tag['name']), description: text(tag['description']) }))
    .filter((tag) => tag.name);
  return {
    specId: spec.id,
    title: text(spec.title) || text(info['title']) || spec.id,
    version: text(info['version']),
    description: text(info['description']),
    baseUrl: resolveBaseUrl(spec, document, documentUrl),
    tags,
    operations,
  };
}

function readOperation(
  specId: string,
  method: OpenApiMethod,
  path: string,
  operation: Json,
  sharedParameters: unknown[],
  resolver: SchemaResolver,
  usedIds: Set<string>,
): IOpenApiOperation {
  // Operation parameters win over path-level ones with the same name and location.
  const byKey = new Map<string, IOpenApiParameter>();
  [...sharedParameters, ...(Array.isArray(operation['parameters']) ? operation['parameters'] : [])]
    .map((raw) => resolver.deref(raw))
    .filter(isObject)
    .forEach((raw) => {
      const location = text(raw['in']) as IOpenApiParameter['in'];
      const name = text(raw['name']);
      if (!name || !['path', 'query', 'header', 'cookie'].includes(location)) {
        return;
      }
      byKey.set(`${location}:${name}`, {
        name,
        in: location,
        required: location === 'path' || raw['required'] === true,
        description: text(raw['description']) || undefined,
        schema: raw['schema'] ? resolver.schema(raw['schema']) : undefined,
      });
    });

  let operationId = text(operation['operationId']) || fallbackOperationId(method, path);
  if (usedIds.has(operationId)) {
    operationId = `${operationId}${method.charAt(0)}${method.slice(1).toLowerCase()}`;
  }
  usedIds.add(operationId);

  return {
    key: `${specId} ${method} ${path}`,
    specId,
    operationId,
    method,
    path,
    summary: text(operation['summary']),
    description: text(operation['description']),
    tags: (Array.isArray(operation['tags']) ? operation['tags'] : []).map(text).filter(Boolean),
    deprecated: operation['deprecated'] === true,
    parameters: Array.from(byKey.values()),
    requestBody: readRequestBody(resolver.deref(operation['requestBody']), resolver),
    ...readResponseAndKind(operation['responses'], resolver),
  };
}

/**
 * A JSON answer makes a REST endpoint; a text/event-stream answer an event stream, whose
 * message is OpenAPI 3.2's `itemSchema` (or the plain schema). When that item follows the
 * SSE shape ({ event, data, id }), the event names come from `event` and the message from
 * `data`.
 */
function readResponseAndKind(
  raw: unknown,
  resolver: SchemaResolver,
): Pick<IOpenApiOperation, 'kind' | 'response' | 'events'> {
  const json = readResponse(raw, resolver);
  if (json?.schema || !isObject(raw)) {
    return { kind: 'rest', response: json };
  }
  const status = Object.keys(raw)
    .filter((code) => /^2(\d\d|XX)$/i.test(code))
    .sort()[0];
  const response = status ? resolver.deref(raw[status]) : null;
  const content = isObject(response) && isObject(response['content']) ? response['content'] : null;
  const stream = content?.['text/event-stream'];
  if (!isObject(stream)) {
    return { kind: 'rest', response: json };
  }
  const item = resolver.deref(stream['itemSchema'] ?? stream['schema']);
  const itemProperties = isObject(item) && isObject(item['properties']) ? item['properties'] : null;
  let events: string[] = [];
  let message: unknown = item;
  if (itemProperties && itemProperties['data']) {
    const event = resolver.deref(itemProperties['event']);
    if (isObject(event)) {
      events = Array.isArray(event['enum'])
        ? event['enum'].map(text).filter(Boolean)
        : text(event['const'])
          ? [text(event['const'])]
          : [];
    }
    const data = resolver.deref(itemProperties['data']);
    message = isObject(data) && data['contentSchema'] ? data['contentSchema'] : data;
  }
  return {
    kind: 'sse',
    events,
    response: {
      status,
      description: text(isObject(response) ? response['description'] : ''),
      schema: isObject(message) ? resolver.schema(message) : undefined,
    },
  };
}

/**
 * AsyncAPI 3: every channel on a ws/wss server becomes one WebSocket endpoint. What the
 * application sends is what a client receives (the response), what it receives is what
 * a client sends (the connect message).
 */
function buildAsyncApiCatalog(
  document: Json,
  spec: INgxViewBuilderOpenApiSpec,
  documentUrl?: string,
): IOpenApiCatalog {
  if (!text(document['asyncapi']).startsWith('3.')) {
    throw new Error('Only AsyncAPI 3 documents are supported.');
  }
  const info = isObject(document['info']) ? document['info'] : {};
  const resolver = new SchemaResolver(document);
  const channels = isObject(document['channels']) ? document['channels'] : {};
  const operations = isObject(document['operations']) ? document['operations'] : {};
  const byChannel = new Map<string, { id: string; action: string; summary: string; messages: unknown[] }[]>();
  Object.entries(operations).forEach(([id, raw]) => {
    const operation = resolver.deref(raw);
    if (!isObject(operation)) return;
    const channelRef = isObject(operation['channel']) ? text(operation['channel']['$ref']) : '';
    const channelId = channelRef.split('/').pop() ?? '';
    if (!channelId) return;
    const list = byChannel.get(channelId) ?? [];
    list.push({
      id,
      action: text(operation['action']),
      summary: text(operation['summary']) || text(operation['description']),
      messages: Array.isArray(operation['messages']) ? operation['messages'] : [],
    });
    byChannel.set(channelId, list);
  });
  const firstPayload = (refs: unknown[], channel: Json): unknown => {
    const candidates = refs.length
      ? refs
      : Object.values(isObject(channel['messages']) ? channel['messages'] : {});
    for (const candidate of candidates) {
      const message = resolver.deref(candidate);
      if (isObject(message) && message['payload']) return message['payload'];
    }
    return undefined;
  };
  const result: IOpenApiOperation[] = [];
  Object.entries(channels).forEach(([channelId, raw]) => {
    const channel = resolver.deref(raw);
    if (!isObject(channel)) return;
    const address = text(channel['address']) || `/${channelId}`;
    const path = address.startsWith('/') ? address : `/${address}`;
    const ops = byChannel.get(channelId) ?? [];
    const sends = ops.filter((operation) => operation.action === 'send');
    const receives = ops.filter((operation) => operation.action === 'receive');
    const incoming = firstPayload(sends.flatMap((operation) => operation.messages), sends.length ? {} : channel);
    const outgoing = firstPayload(receives.flatMap((operation) => operation.messages), {});
    const operationId = sends[0]?.id ?? ops[0]?.id ?? channelId;
    result.push({
      key: `${spec.id} WS ${path}`,
      kind: 'websocket',
      specId: spec.id,
      operationId,
      method: 'GET',
      path,
      summary: text(channel['title']) || sends[0]?.summary || ops[0]?.summary || '',
      description: text(channel['description']),
      tags: (Array.isArray(channel['tags']) ? channel['tags'] : [])
        .map((tag) => (isObject(tag) ? text(tag['name']) : ''))
        .filter(Boolean),
      deprecated: false,
      parameters: Object.entries(isObject(channel['parameters']) ? channel['parameters'] : {}).map(
        ([name, rawParameter]) => {
          const parameter = resolver.deref(rawParameter);
          return {
            name,
            in: 'path' as const,
            required: true,
            description: isObject(parameter) ? text(parameter['description']) || undefined : undefined,
          };
        },
      ),
      requestBody: outgoing
        ? { required: false, contentType: 'application/json', schema: resolver.schema(outgoing) }
        : undefined,
      response: incoming
        ? { status: 'message', description: sends[0]?.summary ?? '', schema: resolver.schema(incoming) }
        : undefined,
    });
  });
  const tags = (Array.isArray(info['tags']) ? info['tags'] : [])
    .filter(isObject)
    .map((tag) => ({ name: text(tag['name']), description: text(tag['description']) }))
    .filter((tag) => tag.name);
  return {
    specId: spec.id,
    title: text(spec.title) || text(info['title']) || spec.id,
    version: text(info['version']),
    description: text(info['description']),
    baseUrl: resolveWebsocketBase(spec, document, documentUrl),
    tags,
    operations: result,
  };
}

/**
 * Where the channels live: the configured base, else the first ws/wss server. A server on
 * the builder's own host is written as a path, which modern browsers accept for a
 * WebSocket and which keeps the view working wherever it is deployed.
 */
function resolveWebsocketBase(spec: INgxViewBuilderOpenApiSpec, document: Json, documentUrl?: string): string {
  const configured = text(spec.baseUrl);
  if (configured) return configured.replace(/\/+$/, '');
  const servers = isObject(document['servers']) ? Object.values(document['servers']) : [];
  const server = servers.find(
    (candidate) => isObject(candidate) && /^wss?$/i.test(text(candidate['protocol'])),
  ) as Json | undefined;
  if (!server) return '';
  const host = text(server['host']);
  const pathname = text(server['pathname']).replace(/\/+$/, '');
  if (typeof window !== 'undefined' && (!host || host === window.location.host)) {
    return pathname;
  }
  const protocol = text(server['protocol']).toLowerCase() || 'wss';
  void documentUrl;
  return `${protocol}://${host}${pathname}`;
}

function readRequestBody(raw: unknown, resolver: SchemaResolver): IOpenApiOperation['requestBody'] {
  if (!isObject(raw)) {
    return undefined;
  }
  const media = pickJsonMedia(raw['content']);
  if (!media) {
    return undefined;
  }
  return {
    required: raw['required'] === true,
    contentType: media.contentType,
    schema: media.schema ? resolver.schema(media.schema) : undefined,
  };
}

function readResponse(raw: unknown, resolver: SchemaResolver): IOpenApiOperation['response'] {
  if (!isObject(raw)) {
    return undefined;
  }
  const status = Object.keys(raw)
    .filter((code) => /^2(\d\d|XX)$/i.test(code))
    .sort()[0];
  if (!status) {
    return undefined;
  }
  const response = resolver.deref(raw[status]);
  if (!isObject(response)) {
    return undefined;
  }
  const media = pickJsonMedia(response['content']);
  return {
    status,
    description: text(response['description']),
    schema: media?.schema ? resolver.schema(media.schema) : undefined,
  };
}

function pickJsonMedia(content: unknown): { contentType: string; schema: unknown } | null {
  if (!isObject(content)) {
    return null;
  }
  const contentType =
    Object.keys(content).find((type) => /^application\/json/i.test(type)) ??
    Object.keys(content).find((type) => /\+json/i.test(type));
  if (!contentType) {
    return null;
  }
  const media = content[contentType];
  return { contentType, schema: isObject(media) ? media['schema'] : undefined };
}

function fallbackOperationId(method: OpenApiMethod, path: string): string {
  const words = path
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.replace(/[{}]/g, ''))
    .flatMap((segment) => segment.split(/[^a-zA-Z0-9]+/))
    .filter(Boolean);
  return [method.toLowerCase(), ...words]
    .map((word, index) => (index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join('');
}

function resolveBaseUrl(spec: INgxViewBuilderOpenApiSpec, document: Json, documentUrl?: string): string {
  const configured = text(spec.baseUrl);
  const servers = Array.isArray(document['servers']) ? document['servers'] : [];
  const server = configured || text(isObject(servers[0]) ? servers[0]['url'] : '');
  if (!server) {
    return '';
  }
  if (configured || /^https?:\/\//i.test(server) || !documentUrl || typeof window === 'undefined') {
    return server.replace(/\/+$/, '');
  }
  // A relative server is relative to the document. On the builder's own origin the origin
  // is dropped again, so the stored URL keeps working wherever the view is deployed.
  const absolute = new URL(server, new URL(documentUrl, window.location.href));
  const base = absolute.origin === window.location.origin ? absolute.pathname : absolute.href;
  return base.replace(/\/+$/, '');
}

/** Follows `$ref`s inside one document and flattens `allOf`. */
export class SchemaResolver {
  constructor(private readonly document: Json) {}

  deref(value: unknown, seen: Set<string> = new Set()): unknown {
    if (!isObject(value) || typeof value['$ref'] !== 'string') {
      return value;
    }
    const ref = value['$ref'];
    if (seen.has(ref)) {
      return {};
    }
    seen.add(ref);
    return this.deref(this.pointer(ref), seen);
  }

  schema(raw: unknown, depth = 0, stack: string[] = []): IOpenApiSchema {
    if (!isObject(raw)) {
      return {};
    }
    let refName: string | undefined;
    if (typeof raw['$ref'] === 'string') {
      const ref = raw['$ref'];
      refName = ref.startsWith('#/components/schemas/') ? ref.split('/').pop() : undefined;
      if (stack.includes(ref) || depth >= MAX_SCHEMA_DEPTH) {
        return { type: 'object', refName, circular: true };
      }
      const target = this.pointer(ref);
      return { ...this.schema(target, depth + 1, [...stack, ref]), ...(refName ? { refName } : {}) };
    }

    const next = (child: unknown) => this.schema(child, depth + 1, stack);
    const result: IOpenApiSchema = {};

    // 3.1 writes nullability into the type: ["string", "null"].
    const rawType = raw['type'];
    if (Array.isArray(rawType)) {
      const types = rawType.map(text).filter(Boolean);
      result.type = types.find((type) => type !== 'null');
      result.nullable = types.includes('null') || undefined;
    } else if (text(rawType)) {
      result.type = text(rawType);
    }
    if (raw['nullable'] === true) result.nullable = true;
    if (text(raw['format'])) result.format = text(raw['format']);
    if (text(raw['title'])) result.title = text(raw['title']);
    if (text(raw['description'])) result.description = text(raw['description']);
    if (Array.isArray(raw['enum'])) result.enum = [...raw['enum']];
    if (raw['example'] !== undefined) result.example = raw['example'];
    else if (Array.isArray(raw['examples']) && raw['examples'].length) result.example = raw['examples'][0];
    if (raw['default'] !== undefined) result.default = raw['default'];
    if (raw['readOnly'] === true) result.readOnly = true;
    if (raw['writeOnly'] === true) result.writeOnly = true;
    if (raw['items'] !== undefined) result.items = next(raw['items']);
    if (isObject(raw['properties'])) {
      result.properties = Object.fromEntries(
        Object.entries(raw['properties']).map(([name, child]) => [name, next(child)]),
      );
    }
    if (Array.isArray(raw['required'])) result.required = raw['required'].map(text).filter(Boolean);

    if (Array.isArray(raw['allOf'])) {
      raw['allOf'].map(next).forEach((part) => mergeInto(result, part));
    }
    const alternatives = Array.isArray(raw['oneOf'])
      ? raw['oneOf']
      : Array.isArray(raw['anyOf'])
        ? raw['anyOf']
        : null;
    if (alternatives) {
      const variants = alternatives.map(next);
      // `oneOf: [X, {type: null}]` is just a nullable X.
      const real = variants.filter((variant) => variant.type !== 'null');
      if (real.length === 1) {
        mergeInto(result, real[0]);
        if (real.length < variants.length) result.nullable = true;
      } else {
        result.variants = real;
      }
    }
    if (!result.type && result.properties) result.type = 'object';
    if (!result.type && result.items) result.type = 'array';
    return result;
  }

  private pointer(ref: string): unknown {
    if (!ref.startsWith('#/')) {
      // External files are out of reach for a document loaded on its own.
      return {};
    }
    return ref
      .slice(2)
      .split('/')
      .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))
      .reduce<unknown>((node, key) => (isObject(node) ? node[key] : undefined), this.document);
  }
}

function mergeInto(target: IOpenApiSchema, part: IOpenApiSchema): void {
  target.type ??= part.type;
  target.format ??= part.format;
  target.title ??= part.title;
  target.description ??= part.description;
  target.enum ??= part.enum;
  target.example ??= part.example;
  target.items ??= part.items;
  target.refName ??= part.refName;
  if (part.properties) {
    target.properties = { ...(target.properties ?? {}), ...part.properties };
  }
  if (part.required) {
    target.required = Array.from(new Set([...(target.required ?? []), ...part.required]));
  }
}

/* -------------------------------------------------------------------------- */
/* What the builder generates from a schema                                   */
/* -------------------------------------------------------------------------- */

/** A value that looks like real data, for the example response. */
export function exampleFromSchema(schema: IOpenApiSchema | undefined, depth = 0): unknown {
  if (!schema || depth > 6) {
    return null;
  }
  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;
  if (schema.enum?.length) return schema.enum[0];
  if (schema.variants?.length) return exampleFromSchema(schema.variants[0], depth + 1);
  switch (schema.type) {
    case 'object':
      return Object.fromEntries(
        Object.entries(schema.properties ?? {})
          .filter(([, child]) => !child.writeOnly)
          .map(([name, child]) => [name, exampleFromSchema(child, depth + 1)]),
      );
    case 'array':
      return schema.items ? [exampleFromSchema(schema.items, depth + 1)] : [];
    case 'integer':
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'string':
      return exampleString(schema.format);
    default:
      return null;
  }
}

function exampleString(format: string | undefined): string {
  switch (format) {
    case 'date':
      return '2026-01-31';
    case 'date-time':
      return '2026-01-31T09:30:00Z';
    case 'email':
      return 'name@example.com';
    case 'uuid':
      return '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    case 'uri':
      return 'https://example.com';
    default:
      return 'string';
  }
}

/**
 * The request body a data source starts with: every field the API accepts, read-only ones
 * left out. A field whose name matches a field of the view becomes a `{placeholder}` for
 * it; the rest get an empty value of the right type, to be filled or removed in the body
 * builder.
 */
export function bodyTemplateFromSchema(
  schema: IOpenApiSchema | undefined,
  viewPaths: ReadonlySet<string>,
  prefix = '',
  depth = 0,
): unknown {
  if (!schema || depth > 5) {
    return {};
  }
  if (schema.type === 'array') {
    return [];
  }
  if (schema.type !== 'object' && !schema.properties) {
    return emptyValue(schema);
  }
  return Object.fromEntries(
    Object.entries(schema.properties ?? {})
      .filter(([, child]) => !child.readOnly)
      .map(([name, child]) => {
        const path = prefix ? `${prefix}.${name}` : name;
        if (viewPaths.has(path)) {
          return [name, `{${path}}`];
        }
        if (child.type === 'object' || child.properties) {
          return [name, bodyTemplateFromSchema(child, viewPaths, path, depth + 1)];
        }
        return [name, emptyValue(child)];
      }),
  );
}

function emptyValue(schema: IOpenApiSchema): unknown {
  switch (schema.type) {
    case 'integer':
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'array':
      return [];
    case 'object':
      return {};
    default:
      return '';
  }
}

/** Where the list sits in a response: '' when the response is the list itself. */
export function findArrayPath(schema: IOpenApiSchema | undefined): string | null {
  if (!schema) {
    return null;
  }
  if (schema.type === 'array') {
    return '';
  }
  const properties = Object.entries(schema.properties ?? {});
  const arrays = properties.filter(([, child]) => child.type === 'array');
  const preferred = ['items', 'data', 'results', 'content', 'records', 'rows', 'list'];
  const hit = preferred.map((name) => arrays.find(([key]) => key === name)).find(Boolean) ?? (arrays.length === 1 ? arrays[0] : undefined);
  if (hit) {
    return hit[0];
  }
  // One level down, e.g. { data: { items: [...] } }.
  for (const [name, child] of properties) {
    if (child.type === 'object') {
      const inner = findArrayPath(child);
      if (inner) {
        return `${name}.${inner}`;
      }
    }
  }
  return null;
}

/** The schema of one row of the list a response carries, if it carries one. */
export function rowSchema(schema: IOpenApiSchema | undefined): IOpenApiSchema | undefined {
  const path = findArrayPath(schema);
  if (path === null || !schema) {
    return undefined;
  }
  const list = path
    .split('.')
    .filter(Boolean)
    .reduce<IOpenApiSchema | undefined>((node, key) => node?.properties?.[key], schema);
  return list?.items;
}

/** Which field of a row works as an option's value and which as its label. */
export function suggestOptionFields(row: IOpenApiSchema | undefined): { value?: string; label?: string } {
  const names = Object.keys(row?.properties ?? {});
  const pick = (candidates: string[]) =>
    candidates.find((candidate) => names.includes(candidate)) ??
    names.find((name) => candidates.some((candidate) => name.toLowerCase() === candidate.toLowerCase()));
  return {
    value: pick(['id', 'code', 'key', 'value', 'uuid', 'slug']),
    label: pick(['name', 'title', 'label', 'fullName', 'displayName', 'description', 'email']),
  };
}

/** The URL a data source stores: the base, the path with `{params}`, required query params. */
export function dataSourceUrl(baseUrl: string, operation: IOpenApiOperation): string {
  const query = operation.parameters
    .filter((parameter) => parameter.in === 'query' && parameter.required)
    .map((parameter) => `${encodeURIComponent(parameter.name)}={${parameter.name}}`)
    .join('&');
  return `${baseUrl}${operation.path}${query ? `?${query}` : ''}`;
}

/** A data source name from an operationId, e.g. `listCustomers`. */
export function dataSourceName(operation: IOpenApiOperation): string {
  const cleaned = operation.operationId.replace(/[^a-zA-Z0-9_]/g, '_').replace(/^_+|_+$/g, '');
  return /^[a-zA-Z]/.test(cleaned) ? cleaned : `api_${cleaned}`;
}
