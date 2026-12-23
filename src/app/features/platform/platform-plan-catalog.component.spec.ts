import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { ApiService, PlatformPlanDetails } from '../../core/services/api.service';
import type { PlatformPlanSummary } from '../../core/services/api.service';
import { groupPlatformPlanRevisions, PlatformPlanCatalogComponent } from './platform-plan-catalog.component';

function revision(code: string, version: number, flags: Partial<PlatformPlanSummary> = {}): PlatformPlanSummary {
  return {
    id: code + '-' + version,
    code,
    version,
    nameAr: 'باقة',
    nameEn: 'Plan',
    displayOrder: 0,
    isPublished: true,
    isArchived: false,
    isVisible: true,
    isAvailableForAssignment: true,
    ...flags
  };
}

describe('platform plan catalog revisions', () => {
  it('matches the customer catalog eligibility and keeps history in descending version order', () => {
    const revisions = [
      revision('free', 3),
      revision('free', 2),
      revision('free', 8, { isArchived: true }),
      revision('free', 5, { isVisible: false }),
      revision('free', 4),
      revision('free', 7, { isPublished: false }),
      revision('free', 6, { isAvailableForAssignment: false })
    ];

    const groups = groupPlatformPlanRevisions(revisions);
    expect(groups.length).toBe(1);
    expect(groups[0].current?.version).toBe(4);
    expect(groups[0].history.map(plan => plan.version)).toEqual([8, 7, 6, 5, 3, 2]);
    expect(revisions.map(plan => plan.version)).toEqual([3, 2, 8, 5, 4, 7, 6]);
  });

  it('includes hidden pilot plans for assignment without treating other hidden revisions as current', () => {
    const [group] = groupPlatformPlanRevisions([revision('pilot-fixture', 1, { isVisible: false }),
      revision('pilot-fixture', 2, { isVisible: false, isPublished: false })]);
    expect(group.current?.version).toBe(1);
    expect(group.history[0].version).toBe(2);
  });

  it('groups by plan code, not the localized name', () => {
    const groups = groupPlatformPlanRevisions([revision('free', 2), revision('starter', 1)]);
    expect(groups.map(group => group.code)).toEqual(['free', 'starter']);
  });

  it('keeps retired and draft-only plans without selecting a current revision', () => {
    const [group] = groupPlatformPlanRevisions([
      revision('retired', 1, { isArchived: true }), revision('retired', 2, { isPublished: false })
    ]);
    expect(group.current).toBeUndefined();
    expect(group.history.map(plan => plan.version)).toEqual([2, 1]);
  });
});

describe('private plan creation workflow', () => {
  it('creates a hidden draft from a template and requires confirmation before first publication', async () => {
    const template = revision('free', 7);
    const draft: PlatformPlanDetails = {
      ...revision('pilot-new', 1, { isVisible: false, isPublished: false, isAvailableForAssignment: false }),
      nameEn: 'Private Team', nameAr: 'Private Team', descriptionEn: 'Pilot', descriptionAr: 'Pilot',
      monthlyPrice: null, annualPrice: null, rowVersion: 'AQ==',
      entitlements: [{ key: 'endpoints.max', enabled: true, quotaState: 'Limited', limit: 30 }]
    };
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['createPrivateTrialPlan', 'getPlatformPlanDetails', 'publishPlatformPlanLimits']);
    api.createPrivateTrialPlan.and.returnValue(of({ success: true, data: draft }));
    api.getPlatformPlanDetails.and.returnValue(of({ success: true, data: draft }));
    api.publishPlatformPlanLimits.and.returnValue(of({ success: true, data: { ...draft, isPublished: true, isAvailableForAssignment: true } }));
    await TestBed.configureTestingModule({
      imports: [PlatformPlanCatalogComponent],
      providers: [provideNoopAnimations(), { provide: ApiService, useValue: api }]
    }).compileComponents();
    const fixture = TestBed.createComponent(PlatformPlanCatalogComponent);
    fixture.componentRef.setInput('plans', [template]);
    fixture.componentRef.setInput('arabic', false);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('.create-trial-button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const name = host.querySelector<HTMLInputElement>('#trial-name-ar')!;
    name.value = 'Private Team'; name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.trial-editor button')!.click();
    fixture.detectChanges();
    await fixture.whenStable(); fixture.detectChanges();
    expect(api.createPrivateTrialPlan).toHaveBeenCalledOnceWith(template.id, 'Private Team', 'Private Team');
    expect(api.publishPlatformPlanLimits).not.toHaveBeenCalled();
    const publish = Array.from(host.querySelectorAll<HTMLButtonElement>('.quota-actions button')).find(b => b.textContent?.includes('Publish revision'))!;
    expect(publish.disabled).toBeFalse();
    publish.click(); fixture.detectChanges();
    expect(api.publishPlatformPlanLimits).not.toHaveBeenCalled();
    host.querySelector<HTMLButtonElement>('.quota-actions button.btn-primary')!.click();
    expect(api.publishPlatformPlanLimits).toHaveBeenCalledOnceWith(draft, null);
  });
});