/** One API description the host makes available to the builder. */
export interface INgxViewBuilderOpenApiSpec {
  /** Stable id, stored in the data sources made from this spec. */
  id: string;
  /** Shown in the API tab. Defaults to the spec's `info.title`. */
  title?: string;
  /** Where the OpenAPI document is loaded from (JSON). Fetched through the host's HttpClient. */
  url?: string;
  /** The OpenAPI document itself, instead of `url`. */
  document?: unknown;
  /**
   * Prefix for the data source URLs, e.g. `/api` or `https://api.example.com/v2`.
   * Defaults to the spec's first `servers` entry.
   */
  baseUrl?: string;
}

export interface INgxViewBuilderOpenApiConfig {
  specs: INgxViewBuilderOpenApiSpec[];
}

export type OpenApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** A schema reduced to what the builder shows and generates from. */
export interface IOpenApiSchema {
  type?: string;
  format?: string;
  title?: string;
  description?: string;
  enum?: unknown[];
  example?: unknown;
  default?: unknown;
  nullable?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  items?: IOpenApiSchema;
  properties?: Record<string, IOpenApiSchema>;
  required?: string[];
  /** `oneOf` / `anyOf` alternatives. */
  variants?: IOpenApiSchema[];
  /** The component name when the schema came from `#/components/schemas/<name>`. */
  refName?: string;
  /** True where a schema refers back to itself; it is not expanded further. */
  circular?: boolean;
}

export interface IOpenApiParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required: boolean;
  description?: string;
  schema?: IOpenApiSchema;
}

/**
 * How the endpoint talks: a request and an answer (`rest`), a text/event-stream response
 * the server keeps writing to (`sse`), or a WebSocket channel from an AsyncAPI document.
 */
export type OpenApiEndpointKind = 'rest' | 'sse' | 'websocket';

export interface IOpenApiOperation {
  /** Unique within the catalog: `<specId> <METHOD> <path>`. */
  key: string;
  kind: OpenApiEndpointKind;
  specId: string;
  /** The spec's operationId, or one made from the method and path. */
  operationId: string;
  method: OpenApiMethod;
  path: string;
  summary: string;
  description: string;
  tags: string[];
  deprecated: boolean;
  parameters: IOpenApiParameter[];
  requestBody?: { required: boolean; contentType: string; schema?: IOpenApiSchema };
  /**
   * The first successful JSON response. For an event stream or a WebSocket channel, the
   * schema of one message the client receives.
   */
  response?: { status: string; description: string; schema?: IOpenApiSchema };
  /** Event stream: the event types the server sends, when the description lists them. */
  events?: string[];
}

export interface IOpenApiCatalog {
  specId: string;
  title: string;
  version: string;
  description: string;
  baseUrl: string;
  tags: { name: string; description: string }[];
  operations: IOpenApiOperation[];
}

export type OpenApiSpecStatus =
  | { state: 'loading' }
  | { state: 'ready'; catalog: IOpenApiCatalog }
  | { state: 'error'; message: string };

/** Written into `params.openApi` of a data source made from an operation. */
export interface IOpenApiSourceLink {
  specId: string;
  operationId: string;
  method: OpenApiMethod;
  path: string;
}
