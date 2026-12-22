import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/models';

export interface Pagination {
  items: string; totalCount?: string; pageNumber?: string; pageSize?: string; totalPages?: string;
  pageParameter: string; sizeParameter: string; totalRecords: number; defaultPage: number;
  defaultPageSize: number; itemSchemaPointer?: string;
}
export interface MockScenario {
  statusCode: number; source: 'Generated' | 'ContractExample' | 'CustomJson'; mediaType?: string;
  customJson?: string; arrayItems?: number; delayMilliseconds: number; pagination?: Pagination;
}
export interface MockScheme { name: string; kind: string; location: string; parameterName: string; }
export interface MockOperation {
  method: string; path: string; summary?: string; documentedStatuses: string[];
  securitySchemes: MockScheme[]; allowsAnonymous: boolean; scenario?: MockScenario | null;
}
export interface MockEnvironment {
  id: string; systemId: string; name: string; isEnabled: boolean; revision: number;
  operationCount: number; baseUrl?: string | null; contractUrl?: string | null; allowAnonymous?: boolean; allowedOrigins?: string[];
  operations?: MockOperation[];
}

@Injectable({ providedIn: 'root' })
export class MockApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/mock-environments`;
  list() { return this.http.get<ApiResponse<MockEnvironment[]>>(this.base); }
  get(id: string) { return this.http.get<ApiResponse<MockEnvironment>>(this.url(id)); }
  create(systemId: string, name: string, document: File) {
    const payload = new FormData();
    payload.append('systemId', systemId); payload.append('name', name); payload.append('document', document, document.name);
    return this.http.post<ApiResponse<MockEnvironment>>(this.base, payload);
  }
  scenario(id: string, operation: Pick<MockOperation, 'method' | 'path'>, scenario: MockScenario) {
    return this.http.put<ApiResponse<MockEnvironment>>(`${this.url(id)}/scenario`, { method: operation.method, path: operation.path, scenario });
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
