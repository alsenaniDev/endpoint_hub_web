import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { authInterceptor } from '../../core/interceptors/auth.interceptor';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { PlatformOrganizationsComponent } from './platform-organizations.component';
import { environment } from '../../../environments/environment';
import { PlatformPlanSummary } from '../../core/services/api.service';

describe('Platform organization plan assignment', () => {
  const url = environment.apiUrl + '/platform/organizations';
  const free = { id: 'free-1', code: 'free', displayOrder: 0, nameAr: 'مجاني', nameEn: 'Free', version: 1,
    isPublished: true, isArchived: false, isAvailableForAssignment: true, isVisible: true };
  const pro = { ...free, id: 'pro-2', code: 'pro', displayOrder: 1, nameEn: 'Professional', nameAr: 'احترافي', version: 2 };
  const row = { organizationId: 'a146e546-4455-4ee3-a135-eedd74a07da1', name: 'Sample Org', slug: 'sample-org', organizationType: 'Shared',
    planRevisionId: free.id, planKey: 'free', planNameEn: 'Free', planNameAr: 'مجاني', planVersion: 1,
    subscriptionStatus: 'Active', subscriptionRowVersion: 'VGVzdA==', accessEndsAt: null };

  function render(plans: PlatformPlanSummary[], organization = row) {
    TestBed.configureTestingModule({
      imports: [PlatformOrganizationsComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), provideNoopAnimations(),
        { provide: AuthService, useValue: { getToken: () => 'synthetic-admin' } },
        { provide: OrganizationContextService, useValue: { activeOrganizationId: () => null } }
      ]
    });
    const fixture = TestBed.createComponent(PlatformOrganizationsComponent);
    fixture.componentRef.setInput('plans', plans);
    fixture.componentRef.setInput('arabic', false);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const list = http.expectOne(r => r.url === url && r.params.get('page') === '1');
    expect(list.request.headers.has('X-Organization-Id')).toBeFalse();
    expect(list.request.headers.get('Authorization')).toBe('Bearer synthetic-admin');
    list.flush({ success: true, data: { items: [organization], page: 1, pageSize: 25, totalCount: 1 } });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('li button')!.click();
    fixture.detectChanges();
    return { fixture, http, host };
  }

  it('offers only the current eligible alternative and submits an audited, no-payment request', async () => {
    const { fixture, http, host } = render([free, pro, { ...pro, id: 'pro-1', version: 1 },
      { ...pro, id: 'qa', code: 'private-beta' }]);
    await fixture.whenStable();
    host.querySelector<HTMLElement>('.p-dropdown-trigger')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const options = Array.from(document.querySelectorAll<HTMLElement>('.p-dropdown-panel [role=option]'));
    expect(options.length).toBe(1);
    expect(options[0].textContent).toContain('Professional');
    options[0].click();
    fixture.detectChanges();
    host.querySelector<HTMLTextAreaElement>('textarea')!.value = ' Pilot access ';
    host.querySelector('.edit')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const request = http.expectOne(url + '/a146e546-4455-4ee3-a135-eedd74a07da1/subscription-plan');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.has('X-Organization-Id')).toBeFalse();
    expect(request.request.body).toEqual({ planRevisionId: pro.id, reason: 'Pilot access', expectedSubscriptionRowVersion: row.subscriptionRowVersion });
    request.flush({ success: true, data: { ...row, planRevisionId: pro.id, planNameEn: pro.nameEn, planVersion: 2 } });
    fixture.detectChanges();
    expect(host.textContent).toContain('Plan changed without collecting payment.');
    expect(host.textContent).toContain('Professional');
    expect(host.querySelector('.edit')).toBeNull();
    http.verify();
  });

  it('offers a published hidden private plan but not its draft or special QA plan', async () => {
    const pilot = { ...pro, id: 'pilot-a1', code: 'pilot-a', nameEn: 'Custom trial A', isVisible: false };
    const { fixture, http, host } = render([free, pilot,
      { ...pilot, id: 'pilot-a2', version: 3, isPublished: false },
      { ...pilot, id: 'qa', code: 'private-beta' }]);
    await fixture.whenStable();
    host.querySelector<HTMLElement>('.p-dropdown-trigger')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const options = Array.from(document.querySelectorAll<HTMLElement>('.p-dropdown-panel [role=option]'));
    expect(options.length).toBe(1);
    expect(options[0].textContent).toContain('Custom trial A');
    options[0].click(); fixture.detectChanges();
    host.querySelector<HTMLTextAreaElement>('textarea')!.value = 'Pilot A';
    host.querySelector('.edit')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const request = http.expectOne(url + '/' + row.organizationId + '/subscription-plan');
    expect(request.request.body.planRevisionId).toBe(pilot.id);
    request.flush({ success: true, data: { ...row, planRevisionId: pilot.id, planNameEn: pilot.nameEn } });
    http.verify();
  });

  it('selects a newer revision of the same Free plan without replacing the open option', async () => {
    const free5 = { ...free, id: free.id, version: 5 };
    const free6 = { ...free, id: 'free-6', version: 6 };
    const { fixture, http, host } = render([free5, free6], { ...row, planVersion: 5 });
    await fixture.whenStable();
    const confirm = host.querySelector<HTMLButtonElement>('.edit button[type=submit]')!;
    expect(confirm.disabled).toBeTrue();
    host.querySelector<HTMLElement>('.p-dropdown-trigger')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const optionSelector = '.p-dropdown-panel [role=option]';
    const option = document.querySelector<HTMLElement>(optionSelector)!;
    expect(option.textContent).toContain('Free · Revision 6');
    option.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(document.querySelector(optionSelector)).toBe(option);
    expect(option.isConnected).toBeTrue();
    option.click();
    fixture.detectChanges();
    expect(confirm.disabled).toBeFalse();
    host.querySelector<HTMLTextAreaElement>('textarea')!.value = 'Update workspace limits';
    host.querySelector('.edit')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const request = http.expectOne(url + '/' + row.organizationId + '/subscription-plan');
    expect(request.request.body).toEqual({
      planRevisionId: free6.id, reason: 'Update workspace limits',
      expectedSubscriptionRowVersion: row.subscriptionRowVersion
    });
    request.flush({ success: true, data: { ...row, planRevisionId: free6.id, planVersion: 6 } });
    fixture.detectChanges();
    expect(host.textContent).toContain('Current plan: Free');
    expect(host.textContent).toContain('Revision 6');
    http.verify();
  });

  it('makes no assignment request when the catalog has no alternative plan', () => {
    const { http, host } = render([free]);
    expect(host.textContent).toContain('No other plan');
    expect(host.querySelector<HTMLButtonElement>('.edit button[type=submit]')?.disabled).toBeTrue();
    http.expectNone(url + '/a146e546-4455-4ee3-a135-eedd74a07da1/subscription-plan');
    http.verify();
  });
});
