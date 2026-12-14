import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { PlatformConsoleComponent } from './platform-console.component';

describe('PlatformConsoleComponent', () => {
  const getPlatformPlans = jasmine.createSpy('getPlatformPlans');
  const getPlatformQaGrant = jasmine.createSpy('getPlatformQaGrant');
  const activatePlatformQaGrant = jasmine.createSpy('activatePlatformQaGrant');
  const renewPlatformQaGrant = jasmine.createSpy('renewPlatformQaGrant');
  beforeEach(() => {
    renewPlatformQaGrant.calls.reset();
    getPlatformQaGrant.calls.reset();
    getPlatformQaGrant.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    activatePlatformQaGrant.calls.reset();
    getPlatformPlans.calls.reset();
    TestBed.configureTestingModule({
      imports: [PlatformConsoleComponent],
      providers: [
        { provide: ApiService, useValue: { getPlatformPlans, getPlatformQaGrant, activatePlatformQaGrant, renewPlatformQaGrant } },
        { provide: AuthService, useValue: { logout: jasmine.createSpy() } }
      ]
    });
  });

  it('does not render the catalog when the server denies organization owners', () => {
    getPlatformPlans.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const fixture = TestBed.createComponent(PlatformConsoleComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.catalog')).toBeNull();
  });

  it('renders the read-only catalog only after a successful server response', () => {
    getPlatformPlans.and.returnValue(of({ success: true, data: [{ id: 'free-2', code: 'free', displayOrder: 0, isVisible: true, isAvailableForAssignment: true, nameEn: 'Sample plan', nameAr: 'باقة تجريبية', version: 2, isPublished: true, isArchived: false }] }));
    const fixture = TestBed.createComponent(PlatformConsoleComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.catalog li .wb-admin-badge-success')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('requires the exact workspace and a reason before sending the grant', () => {
    const qa = { workspaceName: 'QA Workspace', workspaceSlug: 'qa-workspace', canGrant: true };
    getPlatformPlans.and.returnValue(of({ success: true, data: [] }));
    getPlatformQaGrant.and.returnValue(of({ success: true, data: qa }));
    activatePlatformQaGrant.and.returnValue(of({ success: true, data: { ...qa, canGrant: false, accessEndsAt: '2026-12-11T12:00:00Z' } }));
    const fixture = TestBed.createComponent(PlatformConsoleComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const slug = host.querySelector<HTMLInputElement>('#qa-confirm')!;
    const reason = host.querySelector<HTMLTextAreaElement>('#qa-reason')!;
    const form = host.querySelector('form')!;
    reason.value = ' QA verification ';
    slug.value = 'other-workspace';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(activatePlatformQaGrant).not.toHaveBeenCalled();
    slug.value = qa.workspaceSlug;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    expect(activatePlatformQaGrant).toHaveBeenCalledOnceWith({ confirmWorkspace: qa.workspaceSlug, reason: 'QA verification' });
    expect(host.querySelector('form')).toBeNull();
  });

  it('shows expiry and renews only the confirmed QA workspace', () => {
    const qa = { workspaceName: 'QA Workspace', workspaceSlug: 'qa-workspace', canGrant: false, canRenew: true, isExpired: true, accessEndsAt: '2026-12-11T12:00:00Z' };
    getPlatformPlans.and.returnValue(of({ success: true, data: [] }));
    getPlatformQaGrant.and.returnValue(of({ success: true, data: qa }));
    renewPlatformQaGrant.and.returnValue(of({ success: true, data: { ...qa, canRenew: false, isExpired: false } }));
    const fixture = TestBed.createComponent(PlatformConsoleComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const form = host.querySelector('form')!;
    expect(form.querySelector('button')?.textContent).toContain('Renew QA workspace');
    host.querySelector<HTMLInputElement>('#qa-confirm')!.value = qa.workspaceSlug;
    host.querySelector<HTMLTextAreaElement>('#qa-reason')!.value = 'Resume QA';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    expect(renewPlatformQaGrant).toHaveBeenCalledOnceWith({ confirmWorkspace: qa.workspaceSlug, reason: 'Resume QA' });
    expect(activatePlatformQaGrant).not.toHaveBeenCalled();
    expect(host.querySelector('form')).toBeNull();
  });
});
