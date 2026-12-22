import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { TranslateService } from '../../core/services/translate.service';
import { AuthProfile, TestAuthProfileResult } from '../../core/models/models';
import { AuthProfilesComponent } from './auth-profiles.component';

const profile = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  name: 'Integration profile',
  type: 'BearerToken',
  description: 'Test profile',
  isDefault: false,
  createdAt: '2026-01-01T00:00:00.000Z'
} as AuthProfile;

const testResult = {
  isSuccess: true,
  generatedHeaders: { Authorization: 'Bearer sensitive-token' },
  extractedToken: 'sensitive-token',
  loginResponseBody: undefined,
  loginStatusCode: undefined,
  loginResponseTimeMs: undefined,
  error: undefined
} as TestAuthProfileResult;

describe('AuthProfilesComponent granular authorization', () => {
  let api: jasmine.SpyObj<ApiService>;
  let organization: {
    ready: ReturnType<typeof signal<boolean>>;
    canMutate: ReturnType<typeof signal<boolean>>;
    activeOrganizationId: ReturnType<typeof signal<string | null>>;
    changes$: Subject<void>;
    hasPermission: jasmine.Spy;
    requireMutation: jasmine.Spy;
  };
  let permissions: Set<string>;
  let permissionRevision: ReturnType<typeof signal<number>>;
  const grantPermission = (permission: string): void => {
    permissions.add(permission);
    permissionRevision.update(value => value + 1);
  };
  const revokePermission = (permission: string): void => {
    permissions.delete(permission);
    permissionRevision.update(value => value + 1);
  };
  let fixture: ComponentFixture<AuthProfilesComponent>;
  let component: AuthProfilesComponent;

  beforeEach(async () => {
    permissions = new Set<string>();
    permissionRevision = signal(0);
    const ready = signal(true);
    const canMutate = signal(true);
    const activeOrganizationId = signal<string | null>('organization-a');
    const changes$ = new Subject<void>();

    organization = {
      ready,
      canMutate,
      activeOrganizationId,
      changes$,
      hasPermission: jasmine.createSpy('hasPermission').and.callFake(
        (permission: string) => {
          permissionRevision();
          return ready() && permissions.has(permission);
        }),
      requireMutation: jasmine.createSpy('requireMutation').and.callFake(
        (permission: string) => ready() && canMutate() && permissions.has(permission))
    };

    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getSystems',
      'getAuthProfiles',
      'getAuthProfile',
      'createAuthProfile',
      'updateAuthProfile',
      'deleteAuthProfile',
      'testAuthProfile'
    ]);
    api.getSystems.and.returnValue(of({ success: true, data: { items: [] } } as any));
    api.getAuthProfiles.and.returnValue(of({ success: true, data: [profile] } as any));
    api.getAuthProfile.and.returnValue(of({ success: true, data: {} } as any));
    api.createAuthProfile.and.returnValue(of({ success: true, data: profile } as any));
    api.updateAuthProfile.and.returnValue(of({ success: true, data: profile } as any));
    api.deleteAuthProfile.and.returnValue(of({ success: true, data: true } as any));
    api.testAuthProfile.and.returnValue(of({ success: true, data: testResult } as any));

    await TestBed.configureTestingModule({
      imports: [AuthProfilesComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: OrganizationContextService, useValue: organization },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AuthProfilesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('keeps the system filter and a single outer card for the empty directory', () => {
    component.profiles.set([]);
    fixture.detectChanges();
    const directory = fixture.nativeElement.querySelector('.auth-directory') as HTMLElement;
    const empty = directory.querySelector('.auth-state[role="status"]') as HTMLElement;
    expect(directory.querySelector('.auth-tools p-dropdown')).not.toBeNull();
    expect(empty).not.toBeNull();
    expect(empty.classList.contains('wb-admin-card')).toBeFalse();
    expect(getComputedStyle(empty).borderTopWidth).toBe('0px');
    component.profiles.set([profile]);
    fixture.detectChanges();
    expect(directory.querySelector('.profile-card')).not.toBeNull();
    expect(directory.querySelector('.auth-state')).toBeNull();
  });

  it('uses separate create, update, delete and test permissions in the UI', () => {
    grantPermission('authprofiles.test');
    fixture.detectChanges();

    expect(component.canCreateProfiles()).toBeFalse();
    expect(component.canUpdateProfiles()).toBeFalse();
    expect(component.canDeleteProfiles()).toBeFalse();
    expect(component.canTestProfiles()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.btn-test')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.btn-secondary')).toBeNull();
    expect(fixture.nativeElement.querySelector('.btn-danger')).toBeNull();
  });

  it('blocks direct create, update, delete and test handlers without their exact permission', () => {
    component.openForm();
    component.openForm(profile);
    component.submit();
    component.editingId = profile.id;
    component.form.controls.name.setValue('Updated profile');
    component.submit();
    component.delete(profile.id);
    component.testAuth(profile);

    expect(organization.requireMutation).toHaveBeenCalledWith('authprofiles.create');
    expect(organization.requireMutation).toHaveBeenCalledWith('authprofiles.update');
    expect(organization.requireMutation).toHaveBeenCalledWith('authprofiles.delete');
    expect(organization.requireMutation).toHaveBeenCalledWith('authprofiles.test');
    expect(api.getAuthProfile).not.toHaveBeenCalled();
    expect(api.createAuthProfile).not.toHaveBeenCalled();
    expect(api.updateAuthProfile).not.toHaveBeenCalled();
    expect(api.deleteAuthProfile).not.toHaveBeenCalled();
    expect(api.testAuthProfile).not.toHaveBeenCalled();
    expect(component.showForm).toBeFalse();
    expect(component.showTestModal()).toBeFalse();
  });

  it('opens create and edit flows only with their corresponding granular permission', () => {
    grantPermission('authprofiles.create');
    component.openForm();
    expect(component.showForm).toBeTrue();
    component.closeForm();

    revokePermission('authprofiles.create');
    grantPermission('authprofiles.update');
    component.openForm(profile);

    expect(api.getAuthProfile).toHaveBeenCalledWith(profile.id);
    expect(component.showForm).toBeTrue();
  });

  it('ignores a late edit-details response after the create form is opened', () => {
    const pending = new Subject<any>();
    api.getAuthProfile.and.returnValue(pending);
    grantPermission('authprofiles.create');
    grantPermission('authprofiles.update');

    component.openForm(profile);
    component.openForm();

    expect(component.editingId).toBeNull();
    expect(component.showForm).toBeTrue();

    pending.next({
      success: true,
      data: { loginUrl: 'https://stale.example.test/login' }
    });
    pending.complete();

    expect(component.editingId).toBeNull();
    expect(component.form.controls.loginUrl.value).toBe('');
  });

  it('clears credential test output when test permission is revoked in the active organization', () => {
    grantPermission('authprofiles.test');
    component.testAuth(profile);
    expect(component.testResult()).toEqual(testResult);

    revokePermission('authprofiles.test');
    organization.changes$.next();

    expect(component.showTestModal()).toBeFalse();
    expect(component.testResult()).toBeNull();
    expect(component.testingId()).toBeNull();
  });

  it('allows a test-only member to test credentials without granting profile management', () => {
    grantPermission('authprofiles.test');

    component.testAuth(profile);

    expect(api.testAuthProfile).toHaveBeenCalledWith(profile.id);
    expect(component.canTestProfiles()).toBeTrue();
    expect(component.canCreateProfiles()).toBeFalse();
    expect(component.canUpdateProfiles()).toBeFalse();
    expect(component.canDeleteProfiles()).toBeFalse();
    expect(component.testResult()).toEqual(testResult);
  });

  it('clears sensitive test state on organization loss and ignores a late response', () => {
    const pending = new Subject<any>();
    api.testAuthProfile.and.returnValue(pending);
    grantPermission('authprofiles.test');

    component.testAuth(profile);
    expect(component.showTestModal()).toBeTrue();

    organization.ready.set(false);
    organization.canMutate.set(false);
    organization.activeOrganizationId.set(null);
    organization.changes$.next();

    expect(component.showTestModal()).toBeFalse();
    expect(component.testResult()).toBeNull();
    expect(component.testingId()).toBeNull();
    expect(component.profiles()).toEqual([]);
    expect(component.systems()).toEqual([]);

    pending.next({ success: true, data: testResult });
    pending.complete();

    expect(component.testResult()).toBeNull();
    expect(component.showTestModal()).toBeFalse();
  });

  it('requires a writable membership as well as the granular permission', () => {
    grantPermission('authprofiles.test');
    organization.canMutate.set(false);

    component.testAuth(profile);

    expect(api.testAuthProfile).not.toHaveBeenCalled();
    expect(component.canTestProfiles()).toBeFalse();
  });
});
