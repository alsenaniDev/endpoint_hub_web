import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../services/auth.service';
import { ApiService } from '../services/api.service';
import { OrganizationContextService } from '../services/organization-context.service';
import { authInterceptor, requiresOrganization } from './auth.interceptor';

describe('organization header routing', () => {
  it('uses platform identity only for exact catalog and plan editing routes', () => {
    expect(requiresOrganization('platform/subscription-plans')).toBeFalse();
    expect(requiresOrganization('subscriptions/current')).toBeTrue();
    expect(requiresOrganization('platform/subscription-plans/another-route')).toBeTrue();
    const plan = 'platform/subscription-plans/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    expect(requiresOrganization(plan)).toBeFalse();
    expect(requiresOrganization(plan + '/draft-revision')).toBeFalse();
    expect(requiresOrganization(plan + '/publish')).toBeFalse();
    expect(requiresOrganization(plan + '/archive')).toBeTrue();
    expect(requiresOrganization(plan + '/publish/anything')).toBeTrue();
  });
  it('does not require an active organization for token-bound invitation acceptance', () => {
    expect(requiresOrganization('organization-invitations/accept')).toBeFalse();
  });

  it('continues to require an active organization for ordinary organization APIs', () => {
    expect(requiresOrganization('organizations/current/members')).toBeTrue();
    expect(requiresOrganization('organizations/current/invitations')).toBeTrue();
  });
  it('sends the exact renewal request with platform identity and without a selected organization', () => {
    expect(requiresOrganization('platform/qa-grant/renew')).toBeFalse();
    expect(requiresOrganization('platform/qa-grant/renew/other')).toBeTrue();
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
      { provide: AuthService, useValue: { getToken: () => 'synthetic-platform-token' } },
      { provide: OrganizationContextService, useValue: { activeOrganizationId: () => null } }
    ] });
    const client = TestBed.inject(ApiService);
    const http = TestBed.inject(HttpTestingController);
    client.renewPlatformQaGrant({ confirmWorkspace: 'fixture-qa', reason: 'QA renewal from card' }).subscribe({
      error: error => fail(JSON.stringify(error))
    });
    const request = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/platform/qa-grant/renew'));
    expect(request.request.headers.get('Authorization')).toBe('Bearer synthetic-platform-token');
    expect(request.request.headers.has('X-Organization-Id')).toBeFalse();
    expect(request.request.body).toEqual({ confirmWorkspace: 'fixture-qa', reason: 'QA renewal from card', prepareIfMissing: true });
    request.flush({ success: true, data: { canRenew: false } });
    http.verify();
  });
});
