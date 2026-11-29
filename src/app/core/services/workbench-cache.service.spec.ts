import { HttpResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { AuthService } from './auth.service';
import { OrganizationContextService } from './organization-context.service';
import { WorkbenchCacheService } from './workbench-cache.service';

describe('WorkbenchCacheService', () => {
  let cache: WorkbenchCacheService;
  let scopeChanges: Subject<void>;
  let userId: string;
  let organizationId: string;
  let permissions: string[];
  let membership: { id: string; role: { id: string }; isReadOnly: boolean };

  beforeEach(() => {
    scopeChanges = new Subject<void>();
    userId = 'user-a';
    organizationId = 'org-a';
    permissions = ['endpoints.view', 'systems.view'];
    membership = { id: 'membership-a', role: { id: 'role-a' }, isReadOnly: false };
    TestBed.configureTestingModule({
      providers: [
        WorkbenchCacheService,
        { provide: AuthService, useValue: { currentUser: signal({ userId }) } },
        { provide: OrganizationContextService, useValue: {
          scopeChanges$: scopeChanges.asObservable(),
          activeOrganizationId: () => organizationId,
          membership: () => membership,
          permissions: () => permissions,
          ready: () => true
        } }
      ]
    });
    cache = TestBed.inject(WorkbenchCacheService);
  });

  it('scopes entries by user, organization, membership, role and permission fingerprint', () => {
    const keyA = cache.createKey('/api/endpoints?page=1&pageSize=100');
    expect(keyA).toContain('user-a|org-a|membership-a|role-a|writable|endpoints.view,systems.view|');

    organizationId = 'org-b';
    expect(cache.createKey('/api/endpoints?page=1&pageSize=100')).not.toBe(keyA);
    organizationId = 'org-a';
    userId = 'user-b';
    const auth = TestBed.inject(AuthService) as unknown as { currentUser: ReturnType<typeof signal> };
    auth.currentUser.set({ userId });
    expect(cache.createKey('/api/endpoints?page=1&pageSize=100')).not.toBe(keyA);

    userId = 'user-a';
    auth.currentUser.set({ userId });
    permissions = ['endpoints.view'];
    expect(cache.createKey('/api/endpoints?page=1&pageSize=100')).not.toBe(keyA);

    permissions = ['endpoints.view', 'systems.view'];
    membership = { id: 'membership-b', role: { id: 'role-a' }, isReadOnly: false };
    expect(cache.createKey('/api/endpoints?page=1&pageSize=100')).not.toBe(keyA);

    membership = { id: 'membership-a', role: { id: 'role-b' }, isReadOnly: false };
    expect(cache.createKey('/api/endpoints?page=1&pageSize=100')).not.toBe(keyA);

    membership = { id: 'membership-a', role: { id: 'role-a' }, isReadOnly: true };
    expect(cache.createKey('/api/endpoints?page=1&pageSize=100')).not.toBe(keyA);
  });

  it('returns isolated response copies and clears on organization scope changes', () => {
    const key = cache.createKey('/api/systems')!;
    const original = new HttpResponse({ body: { items: [{ id: 'system-a' }] } });
    cache.set(key, original);
    const hit = cache.get(key)!;
    (hit.response.body as { items: { id: string }[] }).items[0].id = 'mutated';
    expect((cache.get(key)!.response.body as { items: { id: string }[] }).items[0].id).toBe('system-a');

    scopeChanges.next();
    expect(cache.get(key)).toBeNull();
  });

  it('marks entries stale after the 30-second freshness window', () => {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date('2026-11-29T17:00:00Z'));
      const key = cache.createKey('/api/dashboard/stats')!;
      cache.set(key, new HttpResponse({ body: { total: 12 } }));

      expect(cache.get(key)?.fresh).toBeTrue();

      jasmine.clock().mockDate(new Date('2026-11-29T17:00:31Z'));
      expect(cache.get(key)?.fresh).toBeFalse();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('does not cache failed responses or responses without a body', () => {
    const key = cache.createKey('/api/dashboard/stats')!;
    cache.set(key, new HttpResponse({ status: 403, body: { message: 'denied' } }));
    expect(cache.get(key)).toBeNull();
    cache.set(key, new HttpResponse({ status: 200, body: null }));
    expect(cache.get(key)).toBeNull();
  });
});
