import type { INgxViewBuilderAiPlugin, NgxViewBuilderApiService } from '@ngxviewbuilder/designer';
import { dataSourceName, exampleFromSchema, findArrayPath, rowSchema, suggestOptionFields } from './openapi-catalog';
import { sourceParams, sourceType } from './openapi-sources';
import type { OpenApiState } from './openapi.state';
import type { IOpenApiOperation, IOpenApiSchema } from './openapi.types';
import { matchesOperation } from './openapi-view';

export const NGX_VIEW_BUILDER_OPENAPI_AI_ID = 'openApi';

/** Operations listed in one read before the client is asked to narrow the search. */
const MAX_LISTED = 80;

/**
 * The host's API descriptions for AI clients, so a data source is wired to an endpoint
 * that exists with the body the API expects, instead of a guessed URL.
 */
export function createOpenApiAiPlugin(
  state: OpenApiState,
  api: NgxViewBuilderApiService,
): INgxViewBuilderAiPlugin {
  return {
    id: NGX_VIEW_BUILDER_OPENAPI_AI_ID,
    title: 'API (OpenAPI)',
    description:
      "The application's REST API as its OpenAPI description lists it: endpoints with method, path, parameters, request body and response fields. Read it before adding a REST data source. Reading one operationId returns a ready `dataSource` object (URL, method, and for POST/PUT/PATCH a body with every field the API accepts, fields named like view fields bound as {name}); add it with execute([{ op: 'upsertDataSource', dataSource }]), unchanged or trimmed, and bind elements to its name. An SSE or WS endpoint gives a live source (type sse or websocket) that keeps updating the bound elements.",
    query: {
      search: 'Optional words that must all appear in the method, path, summary, operationId or tag.',
      operationId: 'Optional. Returns that one operation in full: parameters, request body fields, response fields and an example response.',
    },
    read: async (query) => {
      await state.ensureLoaded();
      const operationId = String(query['operationId'] ?? '').trim();
      if (operationId) {
        const operation = state.operations().find((candidate) => candidate.operationId === operationId);
        if (!operation) {
          throw new Error(`No operation '${operationId}' in the API descriptions.`);
        }
        const catalog = state.catalogOf(operation.specId);
        return {
          ...describeOperation(operation, catalog?.baseUrl ?? ''),
          dataSource: catalog
            ? {
                name: dataSourceName(operation),
                title: operation.summary || operation.operationId,
                type: sourceType(operation),
                params: sourceParams(operation, catalog, api.getStructure()),
              }
            : undefined,
        };
      }
      const words = String(query['search'] ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const matches = state.operations().filter((operation) => matchesOperation(operation, words));
      return {
        apis: state.catalogs().map((catalog) => ({
          id: catalog.specId,
          title: catalog.title,
          version: catalog.version,
          baseUrl: catalog.baseUrl,
        })),
        errors: state
          .specs()
          .filter(({ status }) => status.state === 'error')
          .map(({ spec, status }) => ({ id: spec.id, message: status.state === 'error' ? status.message : '' })),
        total: matches.length,
        operations: matches.slice(0, MAX_LISTED).map((operation) => ({
          operationId: operation.operationId,
          api: operation.specId,
          method: operation.method,
          path: operation.path,
          summary: operation.summary || undefined,
          tags: operation.tags.length ? operation.tags : undefined,
          deprecated: operation.deprecated || undefined,
        })),
        ...(matches.length > MAX_LISTED ? { note: `Showing ${MAX_LISTED}; narrow it with search.` } : {}),
      };
    },
  };
}

function describeOperation(operation: IOpenApiOperation, baseUrl: string) {
  return {
    operationId: operation.operationId,
    method: operation.method,
    url: `${baseUrl}${operation.path}`,
    summary: operation.summary || undefined,
    description: operation.description || undefined,
    deprecated: operation.deprecated || undefined,
    parameters: operation.parameters.map((parameter) => ({
      name: parameter.name,
      in: parameter.in,
      required: parameter.required,
      type: typeName(parameter.schema),
      description: parameter.description,
    })),
    requestBody: operation.requestBody
      ? {
          required: operation.requestBody.required,
          fields: fieldList(operation.requestBody.schema),
        }
      : undefined,
    response: operation.response
      ? {
          status: operation.response.status,
          rowsPath: findArrayPath(operation.response.schema),
          optionFields: suggestOptionFields(rowSchema(operation.response.schema)),
          fields: fieldList(rowSchema(operation.response.schema) ?? operation.response.schema),
          example: exampleFromSchema(operation.response.schema),
        }
      : undefined,
  };
}

function typeName(schema: IOpenApiSchema | undefined): string | undefined {
  if (!schema) {
    return undefined;
  }
  if (schema.type === 'array') {
    return `${typeName(schema.items) ?? 'any'}[]`;
  }
  return [schema.refName ?? schema.type, schema.format].filter(Boolean).join(':') || undefined;
}

/** One line per field, nested ones as dotted paths. */
function fieldList(schema: IOpenApiSchema | undefined, prefix = '', depth = 0): Record<string, unknown>[] {
  if (!schema?.properties || depth > 3) {
    return [];
  }
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties).flatMap(([name, child]) => {
    const path = prefix ? `${prefix}.${name}` : name;
    const line = {
      path,
      type: typeName(child),
      required: required.has(name) || undefined,
      enum: child.enum,
      readOnly: child.readOnly || undefined,
      description: child.description,
    };
    return [line, ...(child.type === 'object' ? fieldList(child, path, depth + 1) : [])];
  });
}
