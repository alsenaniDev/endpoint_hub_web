import { requiresOrganization } from './auth.interceptor';

describe('organization header routing', () => {
  it('uses platform identity only for the exact platform catalog route', () => {
    expect(requiresOrganization('platform/subscription-plans')).toBeFalse();
    expect(requiresOrganization('subscriptions/current')).toBeTrue();
    expect(requiresOrganization('platform/subscription-plans/another-route')).toBeTrue();
  });
  it('does not require an active organization for token-bound invitation acceptance', () => {
    expect(requiresOrganization('organization-invitations/accept')).toBeFalse();
  });

  it('continues to require an active organization for ordinary organization APIs', () => {
    expect(requiresOrganization('organizations/current/members')).toBeTrue();
    expect(requiresOrganization('organizations/current/invitations')).toBeTrue();
  });
});
