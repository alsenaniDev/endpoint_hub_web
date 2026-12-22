export type MockAuthKind = 'none' | 'bearer' | 'basic' | 'apiKey';

export interface MockContractDraft {
  method: string;
  path: string;
  parameters: string;
  requestSchema: string;
  responseStatus: number;
  responseSchema: string;
  responseExample: string;
  auth: MockAuthKind;
  apiKeyHeader: string;
}

export function newMockContractDraft(): MockContractDraft {
  return {method: 'GET', path: '/example', parameters: '', requestSchema: '', responseStatus: 200,
    responseSchema: '{"type":"object","properties":{"id":{"type":"integer"},"name":{"type":"string"}},"required":["id","name"]}',
    responseExample: '', auth: 'none', apiKeyHeader: 'X-Mock-Key'};
}

const methods = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','TRACE'];
const parseObject = (text: string): Record<string,unknown> => {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected a JSON object');
  return data;
};

export function buildMockContract(name: string, draft: MockContractDraft): Record<string,unknown> {
  const path = draft.path.trim();
  const status = Number(draft.responseStatus);
  if (!methods.includes(draft.method) || !path.startsWith('/') || /[?#\s]/.test(path) ||
      !Number.isInteger(status) || status < 200 || status > 599) throw new Error('Invalid operation');
  const response: Record<string,unknown> = {description: 'Mock response'};
  if (draft.method !== 'HEAD' && ![204,205,304].includes(status)) {
    const media: Record<string,unknown> = {schema: parseObject(draft.responseSchema)};
    if (draft.responseExample.trim()) media['example'] = JSON.parse(draft.responseExample);
    response['content'] = {'application/json': media};
  }
  const operation: Record<string,unknown> = {responses: {[String(status)]: response}};
  if (draft.parameters.trim()) {
    const parameters = JSON.parse(draft.parameters);
    if (!Array.isArray(parameters) || parameters.some(p => !p || typeof p !== 'object' || Array.isArray(p)))
      throw new Error('Expected OpenAPI parameters array');
    operation['parameters'] = parameters;
  }
  if (draft.requestSchema.trim())
    operation['requestBody'] = {required: true, content: {'application/json': {schema: parseObject(draft.requestSchema)}}};
  const contract: Record<string,unknown> = {openapi: '3.1.0', info: {title: name.trim(), version: '1.0.0'},
    paths: {[path]: {[draft.method.toLowerCase()]: operation}}};
  if (draft.auth !== 'none') {
    if (!['bearer','basic','apiKey'].includes(draft.auth)) throw new Error('Invalid authentication');
    if (draft.auth === 'apiKey' && !/^[A-Za-z0-9_-]{1,128}$/.test(draft.apiKeyHeader)) throw new Error('Invalid API key header');
    const scheme = draft.auth === 'apiKey'
      ? {type: 'apiKey', in: 'header', name: draft.apiKeyHeader}
      : {type: 'http', scheme: draft.auth};
    contract['components'] = {securitySchemes: {MockAuth: scheme}};
    operation['security'] = [{MockAuth: []}];
  }
  return contract;
}
