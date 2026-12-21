import { compareOpenApiOperations, MAX_COMPARISON_BYTES } from './openapi-operation-comparison';

const spec = (paths: object) => JSON.stringify({ openapi: '3.1.0', paths });

describe('OpenAPI operation comparison', () => {
  it('reports sorted added and removed operations and counts the common ones', () => {
    const previous = JSON.stringify({ swagger: '2.0', paths: { '/old': { get: {} }, '/items': { get: {} } } });
    const next = spec({ '/z': { patch: {} }, '/b': { patch: {} }, '/items': { get: {}, post: {} } });
    expect(compareOpenApiOperations(previous, next)).toEqual({
      ok: true, removed: [{ method: 'GET', path: '/old' }], unchanged: 1,
      added: [{ method: 'PATCH', path: '/b' }, { method: 'PATCH', path: '/z' }, { method: 'POST', path: '/items' }],
    });
  });

  it('ignores document metadata, vendor extensions and nested schemas', () => {
    const previous = spec({ '/items': { get: { responses: { '200': {} } }, 'x-flag': 'sample' }, 'x-paths': 'example' });
    const next = spec({ '/items': { get: { responses: { '201': { $ref: 'https://example.invalid/not-fetched' } } } } });
    expect(compareOpenApiOperations(previous, next)).toEqual({ ok: true, removed: [], added: [], unchanged: 1 });
  });

  it('handles empty paths and counts a method switch as removal and addition', () => {
    expect(compareOpenApiOperations(spec({}), spec({}))).toEqual({ ok: true, added: [], removed: [], unchanged: 0 });
    const result = compareOpenApiOperations(spec({ '/x': { get: {} } }), spec({ '/x': { post: {} } }));
    expect(result).toEqual({ ok: true, added: [{ method: 'POST', path: '/x' }], removed: [{ method: 'GET', path: '/x' }], unchanged: 0 });
  });

  it('fails closed when a path item is referenced and marks the offending file', () => {
    expect(compareOpenApiOperations(spec({}), spec({ '/x': { $ref: '#/components/pathItems/X' } })))
      .toEqual({ ok: false, error: 'pathRef', side: 'next' });
  });

  it('rejects malformed, unsupported and misleading path input', () => {
    const next = spec({});
    expect(compareOpenApiOperations('not-json', next)).toEqual({ ok: false, error: 'invalid', side: 'previous' });
    expect(compareOpenApiOperations(next, '{"openapi":"3.2.0","paths":{}}')).toEqual({ ok: false, error: 'unsupported', side: 'next' });
    expect(compareOpenApiOperations(next, spec({ '/x': { get: false } }))).toEqual({ ok: false, error: 'invalid', side: 'next' });
    expect(compareOpenApiOperations(next, spec({ ['/a' + String.fromCharCode(0x202e)]: { get: {} } })))
      .toEqual({ ok: false, error: 'invalid', side: 'next' });
  });

  it('bounds bytes and operation counts', () => {
    const oversized = 'أ'.repeat(MAX_COMPARISON_BYTES / 2 + 1);
    expect(compareOpenApiOperations(oversized, spec({}))).toEqual({ ok: false, error: 'tooLarge', side: 'previous' });
    const paths = Object.fromEntries(Array.from({ length: 5001 }, (_, index) => ['/item' + index, { get: {} }]));
    expect(compareOpenApiOperations(spec({}), spec(paths))).toEqual({ ok: false, error: 'tooLarge', side: 'next' });
  });
});
