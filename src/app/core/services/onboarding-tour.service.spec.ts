import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { OrganizationContextService } from './organization-context.service';
import { OnboardingTourService } from './onboarding-tour.service';

describe('Onboarding tour', () => {
  const org = signal('tour-org-a');
  const revision = signal(1);
  const canMutate = signal(true);
  const user = signal({ userId: 'tour-unit-user' });
  const key = 'endpoints-hub:setup-tour-v1:tour-unit-user:tour-org-a';
  let service: OnboardingTourService;
  let router: { url: string; navigate: jasmine.Spy };

  beforeEach(() => {
    org.set('tour-org-a'); revision.set(1); canMutate.set(true);
    localStorage.removeItem(key);
    router = { url: '/workbench/teams?from=setup', navigate: jasmine.createSpy().and.resolveTo(true) };
    TestBed.configureTestingModule({ providers: [
      { provide: AuthService, useValue: { currentUser: user } },
      { provide: OrganizationContextService, useValue: { activeOrganizationId: org, canMutate, revision } },
      { provide: Router, useValue: router }
    ] });
    service = TestBed.inject(OnboardingTourService);
  });

  afterEach(() => localStorage.removeItem(key));

  it('auto-starts only after explicit organization selection and only once per browser', () => {
    expect(service.takeAutoStart(org())).toBeFalse();
    service.arm(org());
    expect(service.takeAutoStart(org())).toBeTrue();
    expect(service.start(0)).toBeTrue();
    service.stop();
    service.arm(org());
    expect(service.takeAutoStart(org())).toBeFalse();
    expect(service.start(0)).toBeTrue();
  });

  it('advances only from the current page and the original submission, and opens the imported endpoint', () => {
    service.start(0);
    expect(service.capture('demo')).toBeNull();
    const team = service.capture('team');
    service.advance(team);
    expect(router.navigate).toHaveBeenCalledWith(['/workbench/systems'], { queryParams: { from: 'tour' } });
    service.advance(team);
    expect(router.navigate).toHaveBeenCalledTimes(2); // start + first advance
    router.url = '/workbench/systems';
    service.advance(service.capture('system'));
    router.url = '/workbench/environments';
    service.advance(service.capture('environment'));
    expect(service.active()?.step).toBe('demo');
    const demo = service.capture('demo');
    service.advance(demo, 'returned-endpoint');
    expect(service.active()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/workbench/endpoints'], { queryParams: { demoEndpoint: 'returned-endpoint' } });
    expect(service.consumeCompletion('returned-endpoint')).toBeFalse();
    router.url = '/workbench/endpoints?demoEndpoint=returned-endpoint';
    expect(service.consumeCompletion('unrelated')).toBeFalse();
    expect(service.consumeCompletion('returned-endpoint')).toBeTrue();
    expect(service.consumeCompletion('returned-endpoint')).toBeFalse();
  });

  it('does not grant a completion banner from a catalog URL alone or after a context change', () => {
    router.url = '/workbench/endpoints?demoEndpoint=some-endpoint';
    expect(service.consumeCompletion('some-endpoint')).toBeFalse();
    router.url = '/workbench/environments';
    service.start(3);
    service.advance(service.capture('demo'), 'some-endpoint');
    router.url = '/workbench/endpoints';
    revision.set(2);
    expect(service.consumeCompletion('some-endpoint')).toBeFalse();
  });

  it('ignores completion after an organization change even if the user switches back', () => {
    service.start(0);
    const old = service.capture('team');
    org.set('tour-org-b');
    expect(service.active()).toBeNull();
    org.set('tour-org-a');
    revision.set(2);
    service.advance(old);
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(service.active()).toBeNull();
    canMutate.set(false);
    expect(service.start(0)).toBeFalse();
  });
});
