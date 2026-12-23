import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { LangService } from '../../core/services/lang.service';
import { TranslateService } from '../../core/services/translate.service';
import { SubscriptionDashboardComponent } from './subscription-dashboard.component';

describe('SubscriptionDashboardComponent test request quota', () => {
  function render(testRequests: { limit: number; remaining: number; resetsAtUtc: string } | null, planCode = 'private-beta', planNameEn?: string) {
    TestBed.configureTestingModule({
      imports: [SubscriptionDashboardComponent],
      providers: [
        { provide: LangService, useValue: { lang: () => 'en' } },
        { provide: TranslateService, useValue: { translations$: of({}), t: (key: string) => key } },
        { provide: ApiService, useValue: {
          getCurrentSubscription: () => of({ success: true, data: { planCode, planNameEn, status: 'Active' } }),
          getCurrentSubscriptionUsage: () => of({ success: true, data: {
            members: 1, teams: 1, systems: 1, environments: 1, endpoints: 27, scheduledJobs: 0,
            limits: { endpoints: 30 }, testRequests
          } })
        } }
      ]
    });
    const fixture = TestBed.createComponent(SubscriptionDashboardComponent);
    fixture.detectChanges();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('article')).map(x => x.textContent ?? '');
  }

  it('shows server request usage and UTC reset separately from stored endpoints', () => {
    const cards = render({ limit: 10, remaining: 7, resetsAtUtc: '2027-01-01T00:00:00Z' });
    expect(cards.find(x => x.includes('subscriptionWorkspace.testRequests'))).toContain('3 / 10');
    expect(cards.find(x => x.includes('subscriptionWorkspace.testRequests'))).toContain('UTC');
    expect(cards.find(x => x.includes('subscriptionWorkspace.endpoints'))).toContain('27 / 30');
    expect(cards[0]).toContain('subscriptionWorkspace.active');
  });

  it('shows the private plan name rather than its generated internal code', () => {
    const cards = render(null, 'pilot-hidden-internal-code', 'Agency A Trial');
    expect(cards[0]).toContain('Agency A Trial');
    expect(cards[0]).not.toContain('pilot-hidden-internal-code');
  });
  it('does not imply a request quota when the server did not return it', () => {
    expect(render(null).some(x => x.includes('subscriptionWorkspace.testRequests'))).toBeFalse();
  });
});