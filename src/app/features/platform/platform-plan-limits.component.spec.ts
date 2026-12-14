import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService, PlatformPlanDetails } from '../../core/services/api.service';
import { applyPlatformQuotaEdits, PlatformPlanLimitsComponent } from './platform-plan-limits.component';

const live: PlatformPlanDetails = {
  id: 'free-v5', code: 'free', displayOrder: 0, isVisible: true, isAvailableForAssignment: true,
  nameAr: 'المجانية', nameEn: 'Free', version: 5, isPublished: true, isArchived: false,
  descriptionEn: 'Free plan', descriptionAr: 'الخطة المجانية', monthlyPrice: 0, annualPrice: 0,
  rowVersion: 'AQ==', entitlements: [
    { key: 'endpoints.max', enabled: true, quotaState: 'Limited', limit: 30 },
    { key: 'swagger-sync', enabled: true, quotaState: 'Unconfigured', limit: null }
  ]
};
const draft = { ...live, id: 'free-v6', version: 6, rowVersion: 'Ag==',
  isPublished: false, isVisible: false, isAvailableForAssignment: false };

describe('platform plan limits editor', () => {
  it('changes only quota rows and keeps feature entitlements, including disabled values', () => {
    const results = applyPlatformQuotaEdits(live.entitlements, [
      { key: 'endpoints.max', en: '', ar: '', state: 'Disabled', limit: null },
      { key: 'members.max', en: '', ar: '', state: 'Limited', limit: 6 }
    ]);
    expect(results).toEqual([
      { key: 'endpoints.max', enabled: false, quotaState: 'Disabled', limit: 0 },
      live.entitlements[1],
      { key: 'members.max', enabled: true, quotaState: 'Limited', limit: 6 }
    ]);
    expect(() => applyPlatformQuotaEdits(live.entitlements, [
      { key: 'endpoints.max', en: '', ar: '', state: 'Limited', limit: 1.25 }
    ])).toThrow();
  });

  it('opens a published plan read-only, saves edited limits to a new draft, and needs explicit confirmation to publish', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getPlatformPlanDetails', 'createPlatformPlanDraft', 'savePlatformPlanLimits', 'publishPlatformPlanLimits'
    ]);
    api.getPlatformPlanDetails.and.returnValue(of({ success: true, data: live }));
    api.createPlatformPlanDraft.and.returnValue(of({ success: true, data: draft }));
    api.savePlatformPlanLimits.and.callFake((d, entitlements) =>
      of({ success: true, data: { ...d, entitlements, rowVersion: 'Aw==' } }));
    api.publishPlatformPlanLimits.and.callFake(d =>
      of({ success: true, data: { ...d, isPublished: true, isVisible: true, isAvailableForAssignment: true } }));
    await TestBed.configureTestingModule({
      imports: [PlatformPlanLimitsComponent],
      providers: [{ provide: ApiService, useValue: api }]
    }).compileComponents();
    const fixture = TestBed.createComponent(PlatformPlanLimitsComponent);
    fixture.componentRef.setInput('source', live);
    fixture.componentRef.setInput('published', live);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(api.createPlatformPlanDraft).not.toHaveBeenCalled();
    component.setRow('endpoints.max', { limit: 42 });
    component.save();
    expect(api.createPlatformPlanDraft).toHaveBeenCalledOnceWith(live.id);
    expect(api.savePlatformPlanLimits).toHaveBeenCalledOnceWith(draft, jasmine.arrayContaining([
      { key: 'endpoints.max', enabled: true, quotaState: 'Limited', limit: 42 }, live.entitlements[1]
    ]));
    expect(component.publishReady()).toBeTrue();
    component.publish();
    expect(api.publishPlatformPlanLimits).not.toHaveBeenCalled();
    component.confirm.set(true);
    component.publish();
    expect(api.publishPlatformPlanLimits).toHaveBeenCalledOnceWith(jasmine.objectContaining({ rowVersion: 'Aw==' }), live);
  });
});
