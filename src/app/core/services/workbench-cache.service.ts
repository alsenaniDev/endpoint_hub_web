import { Injectable, inject } from '@angular/core';
import { HttpResponse } from '@angular/common/http';
import { OrganizationContextService } from './organization-context.service';
import { AuthService } from './auth.service';

interface CacheEntry {
  response: HttpResponse<unknown>;
  storedAt: number;
}

export interface CacheHit {
  response: HttpResponse<unknown>;
  fresh: boolean;
}

@Injectable({ providedIn: 'root' })
export class WorkbenchCacheService {
  private readonly organization = inject(OrganizationContextService);
  private readonly auth = inject(AuthService);
  private readonly entries = new Map<string, CacheEntry>();
  private readonly freshForMs = 30_000;
  private readonly staleForMs = 5 * 60_000;

  constructor() {
    this.organization.scopeChanges$.subscribe(() => this.clear());
  }

  createKey(resource: string): string | null {
    const user = this.auth.currentUser();
    const organizationId = this.organization.activeOrganizationId();
    const membership = this.organization.membership();
    if (!user?.userId || !organizationId || !membership || !this.organization.ready()) return null;
    const permissions = [...this.organization.permissions()].sort().join(',');
    const scope = [
      user.userId,
      organizationId,
      membership.id,
      membership.role.id,
      membership.isReadOnly ? 'readonly' : 'writable',
      permissions
    ].join('|');
    return `${scope}|${resource}`;
  }

  get(key: string): CacheHit | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    const age = Date.now() - entry.storedAt;
    if (age > this.staleForMs) {
      this.entries.delete(key);
      return null;
    }
    return { response: cloneResponse(entry.response), fresh: age <= this.freshForMs };
  }

  set(key: string, response: HttpResponse<unknown>): void {
    if (response.status < 200 || response.status >= 300 || response.body === null) return;
    this.entries.set(key, { response: cloneResponse(response), storedAt: Date.now() });
  }

  clear(): void {
    this.entries.clear();
  }
}

function cloneResponse(response: HttpResponse<unknown>): HttpResponse<unknown> {
  let body = response.body;
  if (body !== null && body !== undefined) {
    try { body = JSON.parse(JSON.stringify(body)); }
    catch { return response.clone(); }
  }
  return response.clone({ body });
}
