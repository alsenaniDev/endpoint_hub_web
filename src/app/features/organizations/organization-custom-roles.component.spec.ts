import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { OrganizationCustomRolesComponent } from './organization-custom-roles.component';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { AuthService } from '../../core/services/auth.service';
import { TranslateService } from '../../core/services/translate.service';
import { authInterceptor } from '../../core/interceptors/auth.interceptor';
import { organizationA, organizationB, testUser, apiBase, settleAsync } from '../../core/services/organization.fixtures.spec';
import { OrganizationCustomRole, organizationOwnerRoleId } from '../../core/models/organization';


const ownerOrganization = {
  ...organizationA,
  membership: {
    ...organizationA.membership,
    role: { ...organizationA.membership.role, id: organizationOwnerRoleId, name: 'Owner' }
  }
};
const sampleRole: OrganizationCustomRole = {
  id: 'f3a5a9e8-2c64-4c0e-8d6b-6f6b7d7f9c01',
  name: 'Release Reviewer',
  description: 'Reviews releases and governance changes.',
  permissionKeys: ['teams.view', 'endpoints.view']
};

describe('Organization custom role management', () => {
  let context: OrganizationContextService;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [OrganizationCustomRolesComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();

    context = TestBed.inject(OrganizationContextService);
    TestBed.inject(AuthService).currentUser.set(testUser);
    http = TestBed.inject(HttpTestingController);

    const initialized = context.initialize(testUser.userId);
    http.expectOne(`${apiBase}/organizations`).flush({
      success: true, data: { organizations: [ownerOrganization, organizationB], canManageUsers: false }
    });
    await settleAsync();
    http.expectOne(`${apiBase}/organizations/current`).flush({
      success: true,
      data: { organization: ownerOrganization, permissions: ['organizations.members.manage'] }
    });
    await initialized;
  });

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    localStorage.clear();
  });

  function createFixture() {
    const fixture = TestBed.createComponent(OrganizationCustomRolesComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('loads custom roles for the organization owner and exposes management actions', async () => {
    const fixture = createFixture();
    const request = http.expectOne(`${apiBase}/organizations/current/custom-roles`);
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, data: [sampleRole] });
    await settleAsync();
    fixture.detectChanges();

    expect(fixture.componentInstance.customRoles()).toEqual([sampleRole]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Release Reviewer');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('org.customRoleCreate');
    expect(fixture.componentInstance.canManage()).toBeTrue();
  });

  it('rejects reserved template names before sending a request', async () => {
    const fixture = createFixture();
    http.expectOne(`${apiBase}/organizations/current/custom-roles`).flush({ success: true, data: [] });

    fixture.componentInstance.startCreate();
    fixture.componentInstance.draftName = ' Owner ';
    expect(fixture.componentInstance.isReservedName(fixture.componentInstance.draftName)).toBeTrue();
    expect(fixture.componentInstance.isDraftValid()).toBeFalse();
    await fixture.componentInstance.save();
    http.expectNone(`${apiBase}/organizations/current/custom-roles`);
  });

  it('creates a custom role using only the selected allowlisted permission keys', async () => {
    const fixture = createFixture();
    http.expectOne(`${apiBase}/organizations/current/custom-roles`).flush({ success: true, data: [] });

    fixture.componentInstance.startCreate();
    fixture.componentInstance.draftName = 'Read-only Auditor';
    fixture.componentInstance.draftDescription = 'Can inspect teams and endpoints.';
    fixture.componentInstance.draftPermissionKeys = ['teams.view', 'endpoints.view'];
    const saving = fixture.componentInstance.save();

    const request = http.expectOne(`${apiBase}/organizations/current/custom-roles`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Read-only Auditor',
      description: 'Can inspect teams and endpoints.',
      permissionKeys: ['teams.view', 'endpoints.view']
    });
    request.flush({
      success: true,
      data: { ...sampleRole, id: 'c3b6a1d9-9a8e-4f02-a5d1-7d9e9f7c2b11', name: 'Read-only Auditor' }
    });
    await saving;

    const refresh = http.expectOne(`${apiBase}/organizations/current/custom-roles`);
    refresh.flush({ success: true, data: [{ ...sampleRole, id: 'custom-role-2', name: 'Read-only Auditor' }] });
    await settleAsync();
    expect(fixture.componentInstance.messageKey()).toBe('org.customRoleCreated');
    expect(fixture.componentInstance.customRoles()[0].name).toBe('Read-only Auditor');
  });

  it('updates an existing custom role through the role-specific endpoint', async () => {
    const fixture = createFixture();
    http.expectOne(`${apiBase}/organizations/current/custom-roles`).flush({ success: true, data: [sampleRole] });
    await settleAsync();

    fixture.componentInstance.startEdit(sampleRole);
    fixture.componentInstance.draftName = 'Release Auditor';
    const saving = fixture.componentInstance.save();
    const request = http.expectOne(`${apiBase}/organizations/current/custom-roles/${sampleRole.id}`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.name).toBe('Release Auditor');
    request.flush({ success: true, data: { ...sampleRole, name: 'Release Auditor' } });
    await saving;

    http.expectOne(`${apiBase}/organizations/current/custom-roles`).flush({
      success: true, data: [{ ...sampleRole, name: 'Release Auditor' }]
    });
    await settleAsync();
    expect(fixture.componentInstance.messageKey()).toBe('org.customRoleUpdated');
  });

  it('explains why a custom role assigned to a member or pending invitation cannot be deleted', async () => {
    const fixture = createFixture();
    http.expectOne(`${apiBase}/organizations/current/custom-roles`).flush({ success: true, data: [sampleRole] });
    await settleAsync();

    fixture.componentInstance.requestDelete(sampleRole);
    const deleting = fixture.componentInstance.confirmDelete(sampleRole);
    const request = http.expectOne(`${apiBase}/organizations/current/custom-roles/${sampleRole.id}`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: false, message: 'CustomRoleInUse' },
      { status: 409, statusText: 'Conflict' });
    await deleting;
    expect(fixture.componentInstance.errorKey()).toBe('org.customRoleInUse');
  });

  it('does not request or expose custom role management to a non-owner even with the member-management permission', async () => {
    const switched = context.selectOrganization(organizationB.id);
    http.expectOne(`${apiBase}/organizations/current`).flush({
      success: true, data: { organization: organizationB, permissions: ['organizations.members.manage'] }
    });
    await switched;

    const fixture = createFixture();
    expect(fixture.componentInstance.canManage()).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).toBeNull();
    http.expectNone(`${apiBase}/organizations/current/custom-roles`);
  });
});
