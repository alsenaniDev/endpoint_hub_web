import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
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
      imports: [PlatformConsoleComponent, HttpClientTestingModule],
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

  it('renews only the configured expired QA workspace directly from its card', () => {
    const qa = { workspaceName: 'QA Workspace', workspaceSlug: 'qa-workspace', canGrant: false, canRenew: true, isExpired: true, accessEndsAt: '2026-12-11T12:00:00Z' };
    getPlatformPlans.and.returnValue(of({ success: true, data: [] }));
    getPlatformQaGrant.and.returnValue(of({ success: true, data: qa }));
    const active = { ...qa, canRenew: false, isExpired: false, accessEndsAt: '2099-12-12T12:00:00Z' };
    renewPlatformQaGrant.and.returnValue(of({ success: true, data: active }));
    const fixture = TestBed.createComponent(PlatformConsoleComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);
    host.querySelectorAll<HTMLButtonElement>('nav button')[1].click();
    fixture.detectChanges();
    const item = { organizationId: 'qa-id', slug: qa.workspaceSlug, name: qa.workspaceName, planKey: 'private-beta',
      organizationType: 'Personal', subscriptionStatus: 'Active', accessEndsAt: qa.accessEndsAt };
    const other = { ...item, organizationId: 'other-id', slug: 'other-qa', name: 'Other workspace' };
    function flush(itemForPage: typeof item) {
      http.expectOne(r => r.url.endsWith('/platform/organizations')).flush({
        success: true, data: { items: [itemForPage, other], page: 1, pageSize: 25, totalCount: 2 }
      });
      fixture.detectChanges();
    }
    flush(item);
    const [button, duplicate] = Array.from(host.querySelectorAll<HTMLButtonElement>('.qa-renew'));
    expect(button.textContent).toContain('Renew for 24 hours');
    expect(duplicate).toBeUndefined();
    expect(host.querySelector('#qa-confirm')).toBeNull();
    expect(host.querySelector('#qa-reason')).toBeNull();
    button.click();
    flush({ ...item, accessEndsAt: active.accessEndsAt });
    expect(renewPlatformQaGrant).toHaveBeenCalledOnceWith({
      confirmWorkspace: qa.workspaceSlug, reason: 'Manual QA renewal from platform console'
    });
    expect(activatePlatformQaGrant).not.toHaveBeenCalled();
    expect(host.querySelector('.qa-renew')).toBeNull();
    expect(host.textContent).toContain('Renewed for 24 hours.');
    http.verify();
  });
});
