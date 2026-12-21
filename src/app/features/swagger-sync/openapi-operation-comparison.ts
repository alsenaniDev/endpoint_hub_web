export const MAX_COMPARISON_BYTES = 2 * 1024 * 1024;
const MAX_OPERATIONS = 5000;
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'] as const;
type HttpMethod = Uppercase<(typeof HTTP_METHODS)[number]>;

export type ComparisonError = 'invalid' | 'unsupported' | 'tooLarge' | 'pathRef';

type JsonObject = Record<string, unknown>;
export interface OpenApiOperation { method: HttpMethod; path: string }

export type OpenApiOperationResult =
  | { ok: true; added: OpenApiOperation[]; removed: OpenApiOperation[]; unchanged: number }
  | { ok: false; side: 'previous' | 'next'; error: ComparisonError };

type ReadResult = { ok: true; operations: Map<string, OpenApiOperation> } |
  { ok: false; error: ComparisonError };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOperations(content: string): ReadResult {
  if (content.length > MAX_COMPARISON_BYTES || new TextEncoder().encode(content).length > MAX_COMPARISON_BYTES) {
    return { ok: false, error: 'tooLarge' };
  }
  let document: unknown;
  try {
    document = JSON.parse(content);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (!isObject(document)) return { ok: false, error: 'invalid' };

  const swagger = document['swagger'];
  const openapi = document['openapi'];
  const isSwagger2 = swagger === '2.0' && openapi === undefined;
  const isOpenApi3 = swagger === undefined && typeof openapi === 'string' &&
    /^3\.[01]\.\d+$/.test(openapi);
  if (!isSwagger2 && !isOpenApi3) return { ok: false, error: 'unsupported' };

  const paths = document['paths'];
  if (!isObject(paths)) return { ok: false, error: 'invalid' };

  const operations = new Map<string, OpenApiOperation>();
  for (const [path, item] of Object.entries(paths)) {
    if (path.startsWith('x-')) continue;
    // Treat invisible control characters as invalid instead of displaying a misleading path.
    if (!path.startsWith('/') || path.length > 2048 || /[\u0000-\u0020\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(path) || !isObject(item)) {
      return { ok: false, error: 'invalid' };
    }
    // A referenced path item could hide methods. Refuse partial results rather than fetch or guess.
    if (Object.hasOwn(item, '$ref')) return { ok: false, error: 'pathRef' };
    for (const method of HTTP_METHODS) {
      if ((isSwagger2 && method === 'trace') || !Object.hasOwn(item, method)) continue;
      if (!isObject(item[method])) return { ok: false, error: 'invalid' };
      if (operations.size === MAX_OPERATIONS) return { ok: false, error: 'tooLarge' };
      const printableMethod = method.toUpperCase() as HttpMethod;
      operations.set(printableMethod + ' ' + path, { method: printableMethod, path });
    }
  }
  return { ok: true, operations };
}

function difference(from: Map<string, OpenApiOperation>, against: Map<string, OpenApiOperation>): OpenApiOperation[] {
  return [...from.keys()].filter(key => !against.has(key)).sort().map(key => from.get(key)!);
}

/**
 * Compares only method + literal declared path, not payloads, security or full contract compatibility.
 * Does not persist, resolve references, or perform network operations.
 */
export function compareOpenApiOperations(previousContent: string, nextContent: string): OpenApiOperationResult {
  const previous = readOperations(previousContent);
  if (previous.ok === false) return { ...previous, side: 'previous' };
  const next = readOperations(nextContent);
  if (next.ok === false) return { ...next, side: 'next' };

  const removed = difference(previous.operations, next.operations);
  return {
    ok: true,
    removed,
    added: difference(next.operations, previous.operations),
    unchanged: previous.operations.size - removed.length,
  };
}
