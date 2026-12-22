import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService, PlatformPlanDetails } from '../../core/services/api.service';
import { applyMockServerSetting, applyManualSyncSetting, applyPlatformQuotaEdits, PlatformPlanLimitsComponent } from './platform-plan-limits.component';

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

  it('keeps mock feature and finite quotas separate without enabling older plans', () => {
    expect(applyMockServerSetting(live.entitlements, 'inherit')).toEqual(live.entitlements);
    const enabled = applyMockServerSetting(live.entitlements, 'enabled');
    expect(enabled).toContain({key: 'mock-server', enabled: true, quotaState: 'Unconfigured', limit: null});
    const operations = { key: 'mock-operations.max', en: '', ar: '', state: 'Limited' as const, limit: 500 };
    expect(applyPlatformQuotaEdits(enabled, [operations])).toContain(
      {key: operations.key, enabled: true, quotaState: 'Limited', limit: 500});
    expect(() => applyPlatformQuotaEdits(enabled, [{...operations, limit: 501}])).toThrow();
    expect(() => applyPlatformQuotaEdits(enabled, [{...operations, state: 'Unlimited', limit: null}])).toThrow();
  });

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

  it('configures a distinct finite daily request quota', () => {
    const daily = { key: 'test-requests.daily.max', en: '', ar: '', state: 'Limited' as const, limit: 50 };
    expect(applyPlatformQuotaEdits(live.entitlements, [daily])).toContain(
      { key: daily.key, enabled: true, quotaState: 'Limited', limit: 50 });
    expect(() => applyPlatformQuotaEdits(live.entitlements, [{ ...daily, limit: 1001 }])).toThrow();
    expect(() => applyPlatformQuotaEdits(live.entitlements, [{ ...daily, state: 'Unlimited', limit: null }])).toThrow();
  });

  it('separates manual access from the existing Swagger feature and the scheduled quota', () => {
    const schedule = { key: 'scheduled-jobs.max', enabled: true, quotaState: 'Limited' as const, limit: 5 };
    const baseline = [...live.entitlements, schedule];
    const enabled = applyManualSyncSetting(baseline, 'enabled');
    expect(enabled.slice(0, 3)).toEqual(baseline);
    expect(enabled[3]).toEqual({ key: 'manual-swagger-sync', enabled: true, quotaState: 'Unconfigured', limit: null });
    expect(applyManualSyncSetting(enabled, 'disabled')[3].enabled).toBeFalse();
    expect(applyManualSyncSetting(enabled, 'inherit')).toEqual(baseline);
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
    await fixture.whenStable();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(api.createPlatformPlanDraft).not.toHaveBeenCalled();
    component.setRow('endpoints.max', { limit: 42 });
    const manualSync: HTMLSelectElement = fixture.nativeElement.querySelector('#manual-swagger-sync');
    expect(manualSync.value).toBe('inherit');
    manualSync.value = 'enabled';
    manualSync.dispatchEvent(new Event('change'));
    component.save();
    expect(api.createPlatformPlanDraft).toHaveBeenCalledOnceWith(live.id);
    expect(api.savePlatformPlanLimits).toHaveBeenCalledOnceWith(draft, jasmine.arrayContaining([
      { key: 'endpoints.max', enabled: true, quotaState: 'Limited', limit: 42 }, live.entitlements[1],
      { key: 'manual-swagger-sync', enabled: true, quotaState: 'Unconfigured', limit: null }
    ]));
    expect(component.manualSync()).toBe('enabled');
    expect(component.publishReady()).toBeTrue();
    component.publish();
    expect(api.publishPlatformPlanLimits).not.toHaveBeenCalled();
    component.confirm.set(true);
    component.publish();
    expect(api.publishPlatformPlanLimits).toHaveBeenCalledOnceWith(jasmine.objectContaining({ rowVersion: 'Aw==' }), live);
  });
});
