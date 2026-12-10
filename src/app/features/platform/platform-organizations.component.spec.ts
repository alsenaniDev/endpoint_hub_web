import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PlatformOrganizationsComponent } from './platform-organizations.component';
import { environment } from '../../../environments/environment';
import { PlatformPlanSummary } from '../../core/services/api.service';

describe('Platform organization plan assignment', () => {
  const url = environment.apiUrl + '/platform/organizations';
  const free = { id: 'free-1', code: 'free', displayOrder: 0, nameAr: 'مجاني', nameEn: 'Free', version: 1,
    isPublished: true, isArchived: false, isAvailableForAssignment: true, isVisible: true };
  const pro = { ...free, id: 'pro-2', code: 'pro', displayOrder: 1, nameEn: 'Professional', nameAr: 'احترافي', version: 2 };
  const row = { organizationId: 'organization-1', name: 'Sample Org', slug: 'sample-org', organizationType: 'Shared',
    planRevisionId: free.id, planKey: 'free', planNameEn: 'Free', planNameAr: 'مجاني', planVersion: 1,
    subscriptionStatus: 'Active', subscriptionRowVersion: 'VGVzdA==', accessEndsAt: null };

  function render(plans: PlatformPlanSummary[]) {
    TestBed.configureTestingModule({
      imports: [PlatformOrganizationsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()]
    });
    const fixture = TestBed.createComponent(PlatformOrganizationsComponent);
    fixture.componentRef.setInput('plans', plans);
    fixture.componentRef.setInput('arabic', false);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const list = http.expectOne(r => r.url === url && r.params.get('page') === '1');
    list.flush({ success: true, data: { items: [row], page: 1, pageSize: 25, totalCount: 1 } });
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
    const request = http.expectOne(url + '/organization-1/subscription-plan');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ planRevisionId: pro.id, reason: 'Pilot access', expectedSubscriptionRowVersion: row.subscriptionRowVersion });
    request.flush({ success: true, data: { ...row, planRevisionId: pro.id, planNameEn: pro.nameEn, planVersion: 2 } });
    fixture.detectChanges();
    expect(host.textContent).toContain('Plan changed without collecting payment.');
    expect(host.textContent).toContain('Professional');
    expect(host.querySelector('.edit')).toBeNull();
    http.verify();
  });

  it('makes no assignment request when the catalog has no alternative plan', () => {
    const { http, host } = render([free]);
    expect(host.textContent).toContain('No other plan');
    expect(host.querySelector<HTMLButtonElement>('.edit button[type=submit]')?.disabled).toBeTrue();
    http.expectNone(url + '/organization-1/subscription-plan');
    http.verify();
  });
});
