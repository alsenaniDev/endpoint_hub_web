import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { authInterceptor } from '../../core/interceptors/auth.interceptor';
import { AuthService } from '../../core/services/auth.service';
import { apiBase, settleAsync } from '../../core/services/organization.fixtures.spec';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { TranslateService } from '../../core/services/translate.service';
import { InvitationAcceptComponent } from './invitation-accept.component';

describe('InvitationAcceptComponent', () => {
  it('posts the token in the body, omits the tenant header, and scrubs the visible URL', async () => {
    const replaceState = jasmine.createSpy('replaceState');
    await TestBed.configureTestingModule({
      imports: [InvitationAcceptComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'one-time-secret' }) } } },
        { provide: Router, useValue: { url: '/invitations/accept?token=one-time-secret' } },
        { provide: Location, useValue: { replaceState } },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } },
        { provide: AuthService, useValue: { getToken: () => 'test-jwt', isAuthenticated: () => true, currentUser: () => null, logout: jasmine.createSpy('logout') } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(InvitationAcceptComponent);
    fixture.detectChanges();
    expect(replaceState).toHaveBeenCalledWith('/invitations/accept');

    const http = TestBed.inject(HttpTestingController);
    const inspection = http.expectOne(`${apiBase}/organization-invitations/inspect`);
    expect(inspection.request.method).toBe('POST');
    expect(inspection.request.body).toEqual({ token: 'one-time-secret' });
    expect(inspection.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    expect(inspection.request.headers.has('X-Organization-Id')).toBeFalse();
    expect(inspection.request.urlWithParams).not.toContain('one-time-secret');
    expect(fixture.nativeElement.querySelector('.accept-action')).toBeNull();
    inspection.flush({ success: true, data: {
      outcome: 'Pending', organizationId: '00000000-0000-0000-0000-000000000000',
      invitationDetails: { organizationName: 'Madar Team', roleName: 'Developer', invitedEmail: 'guest@example.invalid' }
    } });
    await settleAsync();
    expect(fixture.componentInstance.error()).toBeNull();
    expect(fixture.componentInstance.details()?.organizationName).toBe('Madar Team');
    fixture.detectChanges();
    const details = fixture.nativeElement.querySelector('.invitation-details').textContent;
    expect(details).toContain('Madar Team');
    expect(details).toContain('Developer');
    expect(details).toContain('guest@example.invalid');
    expect(fixture.nativeElement.querySelector('.accept-action')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/start"]')).toBeNull();
    const blocked = fixture.componentInstance.accept();
    http.expectOne(`${apiBase}/organization-invitations/accept`)
      .flush({ success: false, message: 'entitlement.quota_exceeded' }, { status: 409, statusText: 'Conflict' });
    await blocked;
    expect(fixture.componentInstance.error()).toBe('org.invitationMemberLimit');
    expect(fixture.componentInstance.token()).toBe('one-time-secret');
    const pending = fixture.componentInstance.accept();
    const request = http.expectOne(`${apiBase}/organization-invitations/accept`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ token: 'one-time-secret' });
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-jwt');
    expect(request.request.headers.has('X-Organization-Id')).toBeFalse();
    expect(request.request.urlWithParams).not.toContain('one-time-secret');
    request.flush({ success: true, data: {
      outcome: 'Joined', organizationId: 'a0000000-0000-4000-8000-000000000001',
      membershipId: 'b0000000-0000-4000-8000-000000000001', roleName: 'Developer'
    } });
    await pending;
    expect(fixture.componentInstance.token()).toBeNull();
    expect(fixture.componentInstance.outcome()).toBe('org.invitationJoined');
    http.verify();
  });

  it('opens a new employee invitation without a session and submits only after explicit code delivery', async () => {
    const location = { replaceState: jasmine.createSpy('replaceState') };
    const router = { url: '/invitations/accept?token=synthetic-invite', navigateByUrl: jasmine.createSpy('navigateByUrl') };
    const auth = {
      isAuthenticated: () => false, getToken: () => null, currentUser: () => null,
      registerFromInvitation: jasmine.createSpy('registerFromInvitation').and.returnValue(
        of({ success: true, data: { organizationId: 'invited-organization' } }))
    };
    await TestBed.configureTestingModule({
      imports: [InvitationAcceptComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'synthetic-invite' }) } } },
        { provide: Router, useValue: router },
        { provide: Location, useValue: location },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } },
        { provide: AuthService, useValue: auth }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(InvitationAcceptComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const base = `${apiBase}/organization-invitations/onboarding`;
    const preview = http.expectOne(`${base}/preview`);
    expect(preview.request.body).toEqual({token: 'synthetic-invite'});
    expect(preview.request.headers.has('X-Organization-Id')).toBeFalse();
    expect(preview.request.headers.has('Authorization')).toBeFalse();
    preview.flush({ success: true, data: {
      organizationName: 'Synthetic team', roleName: 'Viewer', maskedEmail: 'g•••@example.invalid',
      requiresExistingAccountSignIn: false
    } });
    await settleAsync();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('.invitation-details').textContent).toContain('Synthetic team');
    expect(fixture.nativeElement.querySelector('#invite-code')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/start"]')).toBeNull();
    await component.registerAndAccept();
    expect(auth.registerFromInvitation).not.toHaveBeenCalled();
    http.expectNone(`${base}/request-code`);
    const send = component.requestCode();
    const delivery = http.expectOne(`${base}/request-code`);
    expect(delivery.request.body.token).toBe('synthetic-invite');
    expect(delivery.request.headers.has('X-Organization-Id')).toBeFalse();
    delivery.flush(null, { status: 204, statusText: 'No Content' });
    await send;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#invite-code')).not.toBeNull();
    component.fullName = 'Synthetic employee';
    component.newPassword = 'test-only-password';
    component.code = '12345678';
    await component.registerAndAccept();
    expect(auth.registerFromInvitation).toHaveBeenCalledOnceWith({
      token: 'synthetic-invite', code: '12345678', fullName: 'Synthetic employee', password: 'test-only-password'
    });
    expect(component.token()).toBeNull();
    expect(component.code).toBe('');
    expect(component.newPassword).toBe('');
    expect(component.outcome()).toBe('org.invitationJoined');
    http.verify();
  });
});
