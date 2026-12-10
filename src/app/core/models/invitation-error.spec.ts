import { invitationErrorKey } from './organization';

describe('invitation errors', () => {
  it('distinguishes the pending limit from a plan that does not include invitations', () => {
    expect(invitationErrorKey(409, 'entitlement.quota_exceeded')).toBe('org.invitationQuotaReached');
    expect(invitationErrorKey(409, 'entitlement.not_included')).toBe('org.invitationPlanUnavailable');
    expect(invitationErrorKey(409, 'entitlement.disabled')).toBe('org.invitationPlanUnavailable');
  });

  it('preserves duplicate-member, delivery and permission errors', () => {
    expect(invitationErrorKey(409, 'AlreadyMember')).toBe('org.alreadyMember');
    expect(invitationErrorKey(409, 'InvitationDeliveryFailed')).toBe('org.deliveryFailed');
    expect(invitationErrorKey(403, 'entitlement.quota_exceeded')).toBe('org.forbidden');
  });
});
