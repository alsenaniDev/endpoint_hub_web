import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { LoginComponent } from './login.component';
import { TranslateService } from '../../../core/services/translate.service';
import { authInterceptor } from '../../../core/interceptors/auth.interceptor';
import { apiBase } from '../../../core/services/organization.fixtures.spec';

describe('Registration has no implicit tenant membership', () => {
  it('opens the registration form from the landing-page sign-up URL', async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ mode: 'register' }) } } },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#register-email')).not.toBeNull();
    expect(host.querySelector('#signin-email')).toBeNull();
  });

  it('does not fetch public teams or submit a tenant TeamId', async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(LoginComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentInstance.switchToRegister();
    fixture.detectChanges();
    http.expectNone(`${apiBase}/teams/public`);
    expect((fixture.nativeElement as HTMLElement).querySelector('[formControlName="teamId"]')).toBeNull();
    fixture.componentInstance.registerForm.setValue({
      username: 'new-member', email: 'member@example.invalid', fullName: '', password: 'test-only-password',
      confirmPassword: 'different-password'
    });
    fixture.componentInstance.register();
    expect(fixture.componentInstance.registerForm.hasError('passwordMismatch')).toBeTrue();
    http.expectNone(`${apiBase}/auth/register`);
    fixture.componentInstance.registerForm.patchValue({ confirmPassword: 'test-only-password' });
    fixture.componentInstance.register();
    const request = http.expectOne(`${apiBase}/auth/register`);
    expect(request.request.body.teamId).toBeUndefined();
    expect(request.request.body.confirmPassword).toBeUndefined();
    expect(request.request.headers.has('X-Organization-Id')).toBeFalse();
    request.flush({ success: false, message: 'Registration not executed by test.' });
    expect(fixture.componentInstance.loading()).toBeFalse();
    expect(fixture.componentInstance.error()).toBe('Registration not executed by test.');

    fixture.componentInstance.switchToLogin();
    fixture.componentInstance.loginForm.setValue({
      usernameOrEmail: 'existing-user', password: 'test-only-password'
    });
    fixture.componentInstance.login();
    fixture.detectChanges();
    http.expectNone(`${apiBase}/auth/login`);
    expect(fixture.nativeElement.textContent).toContain('access.signInEmailInvalid');
    fixture.componentInstance.loginForm.controls.usernameOrEmail.setValue(' existing@example.invalid ');
    fixture.componentInstance.login();
    const loginRequest = http.expectOne(`${apiBase}/auth/login`);
    expect(loginRequest.request.body).toEqual({ email: 'existing@example.invalid', password: 'test-only-password' });
    expect(loginRequest.request.headers.has('X-Organization-Id')).toBeFalse();
    expect(fixture.componentInstance.loading()).toBeTrue();
    loginRequest.flush({ success: false, message: 'Login not executed by test.' });
    expect(fixture.componentInstance.loading()).toBeFalse();
    expect(fixture.componentInstance.error()).toBe('Login not executed by test.');
    http.verify();
    localStorage.clear();
  });
});

describe('Invitation return URL handling', () => {
  it('scrubs the invitation token from the login URL while retaining the safe return route in memory', async () => {
    const replaceState = jasmine.createSpy('replaceState');
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: {
          snapshot: { queryParamMap: convertToParamMap({
            returnUrl: '/invitations/accept?token=one-time-secret'
          }) }
        } },
        { provide: Location, useValue: { replaceState } },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    expect(replaceState).toHaveBeenCalledWith('/login');
    const component = fixture.componentInstance as unknown as { postLoginUrl(): string };
    expect(component.postLoginUrl()).toBe('/invitations/accept?token=one-time-secret');
    expect(replaceState.calls.count()).toBe(1);
  });
});

describe('Expired-session notice', () => {
  it('shows a session notice, then replaces it with a distinct invalid-credentials error', async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ reason: 'session-expired' }) } } },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.form-notice')?.textContent).toContain('access.sessionExpired');
    const component = fixture.componentInstance;
    component.loginForm.setValue({ usernameOrEmail: 'demo@example.invalid', password: 'wrong' });
    component.login();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${apiBase}/auth/login`).flush({}, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(host.querySelector('.form-notice')).toBeNull();
    expect(host.querySelector('.form-error')?.textContent).toContain('access.wrongCredentials');
    http.verify();
  });
});

describe('Post-login landing by platform role', () => {
  for (const [role, expected] of [['SuperAdmin', '/platform'], [null, '/start'], ['Developer', '/start']] as const) {
    it(`routes ${role ?? 'organization-only user'} to ${expected}`, async () => {
      await TestBed.configureTestingModule({
        imports: [LoginComponent],
        providers: [
          provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
          { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
        ]
      }).compileComponents();
      const fixture = TestBed.createComponent(LoginComponent);
      const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
      const http = TestBed.inject(HttpTestingController);
      try {
        fixture.componentInstance.loginForm.setValue({
          usernameOrEmail: 'person@example.invalid', password: 'test-only-password'
        });
        fixture.componentInstance.login();
        http.expectOne(`${apiBase}/auth/login`).flush({
          success: true,
          data: { accessToken: 'test-access', refreshToken: 'test-refresh', username: 'person',
            role, userId: 'test-user', permissions: [] }
        });
        expect(navigate).toHaveBeenCalledOnceWith(expected);
        http.verify();
      } finally {
        localStorage.removeItem('auth');
      }
    });
  }
});
