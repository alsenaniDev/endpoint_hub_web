export const organizationOwnerRoleId = 'bdf04574-2f30-450f-bd34-350c47302127';

export interface OrganizationRole {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly isBuiltIn?: boolean;
  readonly permissionKeys?: readonly string[];
}

export interface OrganizationCustomRole extends OrganizationRole {
  readonly permissionKeys: readonly string[];
}

export interface SaveOrganizationCustomRoleRequest {
  readonly name: string;
  readonly description: string | null;
  readonly permissionKeys: readonly string[];
}

export interface OrganizationMembership {
  readonly id: string;
  readonly userId: string;
  readonly teamId: string | null;
  readonly role: OrganizationRole;
  readonly state: 'Active';
  readonly isReadOnly: boolean;
}

export interface Organization {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly type: string;
  readonly membership: OrganizationMembership;
}

export interface OrganizationDiscovery {
  readonly organizations: readonly Organization[];
  readonly canManageUsers: boolean;
}

export interface OrganizationContext {
  readonly organization: Organization;
  readonly permissions: readonly string[];
  readonly canViewSubscription?: boolean;
}

export interface OrganizationMember {
  id: string;
  userId: string;
  username: string;
  fullName: string | null;
  role: OrganizationRole;
  state: 'Active';
}

export interface OrganizationInvitation {
  readonly id: string;
  readonly email: string;
  readonly roleName: string;
  readonly status: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly acceptedAt: string | null;
  readonly invitedByUserId: string;
}

export interface OrganizationInvitationDetails {
  readonly organizationName: string;
  readonly roleName: string;
  readonly invitedEmail: string;
}

export interface OrganizationLifecycleResult {
  readonly outcome: string;
  readonly organizationId: string;
  readonly membershipId: string | null;
  readonly roleName: string | null;
  readonly invitationDetails?: OrganizationInvitationDetails | null;
}

export const organizationIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function apiErrorKey(status: number, message?: unknown): string {
  const code = typeof message === 'string' ? message : '';
  if (status === 409) {
    switch (code) {
      case 'InvitationDeliveryUnavailable': return 'org.deliveryUnavailable';
      case 'InvitationDeliveryFailed': return 'org.deliveryFailed';
      case 'InvitationExpired': return 'org.invitationExpired';
      case 'InvitationCancelled': return 'org.invitationCancelled';
      case 'InvitationAlreadyAccepted': return 'org.invitationAlreadyAccepted';
      case 'InvitationIssuerNoLongerAuthorized': return 'org.invitationIssuerUnavailable';
      case 'AlreadyMember': return 'org.alreadyMember';
      case 'PendingInvitationExists': return 'org.pendingInvitationExists';
      case 'FinalOwnerRequired': return 'org.finalOwnerRequired';
      case 'CannotChangeOwnRole': return 'org.cannotChangeOwnRole';
      case 'MembershipUnavailable': return 'org.membershipUnavailable';
      case 'AssignableRoleUnavailable': return 'org.assignableRoleUnavailable';
      case 'CustomRoleNameAlreadyExists': return 'org.customRoleNameExists';
      case 'CustomRoleInUse': return 'org.customRoleInUse';
      default: return 'org.deferred';
    }
  }
  switch (status) {
    case 401: return 'org.sessionExpired';
    case 400:
      if (code.toLowerCase().includes('reserved')) return 'org.customRoleReservedName';
      if (code.startsWith('Custom role name')) return 'org.customRoleValidation';
      if (code.toLowerCase().includes('permission')) return 'org.customRolePermissionUnavailable';
      return 'org.invalidContext';
    case 403: return 'org.forbidden';
    case 404: return 'org.unavailable';
    default: return 'org.requestFailed';
  }
}

/** Maps server-side subscription decisions to a local, actionable form message.
 * The API deliberately returns these as business responses as well as HTTP errors,
 * so mutation forms must use this instead of closing after an unsuccessful response. */
export function subscriptionRestrictionKey(message?: string): string {
  const value = message ?? '';
  if (value.includes('entitlement.quota_exceeded')) return 'subscription.quotaReached';
  if (value.includes('subscription.expired')) return 'subscription.expired';
  if (value.includes('subscription.inactive')) return 'subscription.inactive';
  if (value.includes('entitlement.disabled') || value.includes('entitlement.not_included') || value.includes('entitlement.configuration_invalid')) {
    return 'subscription.featureUnavailable';
  }
  return 'org.requestFailed';
}

export function swaggerSyncRestrictionKey(message: unknown): string | null {
  const reason = subscriptionRestrictionKey(typeof message === 'string' ? message : undefined);
  if (reason === 'subscription.expired') return 'swagger.syncSubscriptionExpired';
  return reason === 'org.requestFailed' ? null : reason;
}

/** Use the server's stable invitation entitlement reason without affecting other forms. */
export function invitationErrorKey(status: number, message?: unknown): string {
  if (status !== 409) return apiErrorKey(status, message);
  switch (message) {
    case 'entitlement.quota_exceeded': return 'org.invitationQuotaReached';
    case 'entitlement.not_included':
    case 'entitlement.disabled': return 'org.invitationPlanUnavailable';
    case 'entitlement.limit_not_configured':
    case 'entitlement.configuration_invalid':
    case 'entitlement.catalog_unavailable': return 'org.invitationPlanConfigurationUnavailable';
    case 'subscription.expired': return 'subscription.expired';
    case 'subscription.inactive': return 'subscription.inactive';
    default: return apiErrorKey(status, message);
  }
}
