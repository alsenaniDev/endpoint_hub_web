import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/models';

export interface Pagination {
  items: string; totalCount?: string; pageNumber?: string; pageSize?: string; totalPages?: string;
  pageParameter: string; sizeParameter: string; totalRecords: number; defaultPage: number;
  defaultPageSize: number; itemSchemaPointer?: string;
}
export interface MockPaginationOptions {
  revision:number; queryParameters:string[]; listFields:string[]; integerFields:string[];
  unavailableReason?: 'query-parameters-required'|'response-list-required'|'response-object-required'|'status-not-documented'|'contract-too-complex'|null;
}
export interface MockScenario {
  statusCode: number; source: 'Generated' | 'ContractExample' | 'CustomJson'; mediaType?: string;
  customJson?: string; arrayItems?: number; delayMilliseconds: number; pagination?: Pagination;
}
export interface MockScenarioContract {
  parameters?:unknown[]; requestBody?:Record<string,unknown>; responses:Record<string,unknown>;
}
export interface MockNamedScenario {
  method: string; path: string; scenario: MockScenario; name: string; isActive: boolean; contract?:MockScenarioContract|null;
}
export interface MockRevision {
  revision: number; operationCount: number; createdAtUtc: string;
}
export interface MockRequestLog {
  method: string; pathTemplate: string; statusCode: number; durationMilliseconds: number;
  validationIssueCount: number; occurredAtUtc: string;
}
export interface MockCreationAvailability {
  canCreate:boolean; blocker:'feature'|'servers'|'operations'|null; reason:string|null;
  featureEnabled:boolean; serversUsed:number; serverLimit:number|null; operationLimit:number|null;
  dailyLimit:number|null; canActivate:boolean; activationReason:string|null;
}
export interface MockUsage {
  featureEnabled: boolean; reason?: string | null; limit?: number | null; reserved: number;
  remaining?: number | null; resetsAtUtc?: string | null;
}

export interface MockScheme { name: string; kind: string; location: string; parameterName: string; }
export interface MockOperation {
  method: string; path: string; summary?: string; documentedStatuses: string[];
  securitySchemes: MockScheme[]; allowsAnonymous: boolean; scenario?: MockScenario | null; fallbackScenario?:MockScenario|null; scenarios?: MockNamedScenario[]; baseContract?:MockScenarioContract|null;
}
export interface MockEnvironment {
  id: string; name: string; isEnabled: boolean; revision: number;
  operationCount: number; baseUrl?: string | null; contractUrl?: string | null; allowAnonymous?: boolean; allowedOrigins?: string[];
  operations?: MockOperation[]; contractVersion?:string|null;
}

@Injectable({ providedIn: 'root' })
export class MockApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/mock-environments`;
  list() { return this.http.get<ApiResponse<MockEnvironment[]>>(this.base); }
  creationAvailability() { return this.http.get<ApiResponse<MockCreationAvailability>>(`${this.base}/creation-availability`); }
  get(id: string) { return this.http.get<ApiResponse<MockEnvironment>>(this.url(id)); }
  create(name: string, document: File) {
    const payload = new FormData();
    payload.append('name', name); payload.append('document', document, document.name);
    return this.http.post<ApiResponse<MockEnvironment>>(this.base, payload);
  }
  paginationOptions(id:string,operation:Pick<MockOperation,'method'|'path'>,statusCode:number,mediaType?:string,scenarioName?:string) {
    return this.http.get<ApiResponse<MockPaginationOptions>>(`${this.url(id)}/pagination-options`,{
      params:{method:operation.method,path:operation.path,statusCode:String(statusCode),...(mediaType?{mediaType}:{}),...(scenarioName?{scenarioName}:{})}
    });
  }
  scenario(id: string, operation: Pick<MockOperation, 'method' | 'path'>, scenario: MockScenario, name?: string, activate?: boolean, contract?:MockScenarioContract) {
    return this.http.put<ApiResponse<MockEnvironment>>(`${this.url(id)}/scenario`, { method: operation.method, path: operation.path, scenario, ...(name ? {name, activate: activate ?? true} : {}),...(contract?{contract}:{}) });
  }
  activateScenario(id: string, operation: Pick<MockOperation, 'method' | 'path'>, name: string) {
    return this.http.put<ApiResponse<MockEnvironment>>(`${this.url(id)}/scenario/activate`, { method: operation.method, path: operation.path, name });
  }
  activateFallback(id:string,operation:Pick<MockOperation,'method'|'path'>){
    return this.http.put<ApiResponse<MockEnvironment>>(`${this.url(id)}/scenario/fallback`,{method:operation.method,path:operation.path});
  }
  deleteScenario(id: string, operation: Pick<MockOperation, 'method' | 'path'>, name: string) {
    return this.http.delete<ApiResponse<MockEnvironment>>(`${this.url(id)}/scenario`, { params: {method: operation.method, path: operation.path, name} });
  }
  revisions(id: string) {
    return this.http.get<ApiResponse<MockRevision[]>>(`${this.url(id)}/revisions`);
  }
  addRevision(id: string, document: File) {
    const payload = new FormData();
    payload.append('document', document, document.name);
    return this.http.post<ApiResponse<MockEnvironment>>(`${this.url(id)}/revisions`, payload);
  }
  selectRevision(id: string, revision: number) {
    return this.http.put<ApiResponse<MockEnvironment>>(`${this.url(id)}/revisions/${revision}/select`, {});
  }
  logs(id: string) {
    return this.http.get<ApiResponse<MockRequestLog[]>>(`${this.url(id)}/logs`);
  }
  usage() {
    return this.http.get<ApiResponse<MockUsage>>(`${this.base}/usage`);
  }

  activation(id: string, enabled: boolean, allowAnonymous: boolean, allowedOrigins: string[]) {
    return this.http.put<ApiResponse<MockEnvironment>>(`${this.url(id)}/activation`, { enabled, allowAnonymous, allowedOrigins });
  }
  credential(id: string, schemeName: string) {
    return this.http.post<ApiResponse<{schemeName: string; secret: string}>>(`${this.url(id)}/credentials`, { schemeName });
  }
  contract(id: string) {
    return this.http.get(`${this.url(id)}/contract`, {responseType: 'blob'});
  }
  remove(id: string) { return this.http.delete<ApiResponse<unknown>>(this.url(id)); }
  private url(id: string) { return `${this.base}/${encodeURIComponent(id)}`; }
}
