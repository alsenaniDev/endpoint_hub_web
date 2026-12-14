import { of, Subject } from 'rxjs';
import { ApiService } from './api.service';
import { organizationOwnerRoleId } from '../models/organization';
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
  let sub: jasmine.Spy, usage: jasmine.Spy;
  let service: OnboardingTourService;
  let router: { url: string; navigate: jasmine.Spy };

  beforeEach(() => {
    org.set('tour-org-a'); revision.set(1); canMutate.set(true);
    localStorage.removeItem(key);
    router = { url: '/workbench/teams?from=setup', navigate: jasmine.createSpy().and.resolveTo(true) };
    sub = jasmine.createSpy().and.returnValue(of({ success: true, data: { organizationId: org(), planCode: 'free', planVersion: 3, status: 2, startsAt: '2000-01-01T00:00:00Z' } }));
    usage = jasmine.createSpy().and.returnValue(of({ success: true, data: { teams: 0, systems: 0, environments: 0, endpoints: 0 } }));
    TestBed.configureTestingModule({ providers: [
      { provide: AuthService, useValue: { currentUser: user } },
      { provide: OrganizationContextService, useValue: { activeOrganizationId: org, canMutate, revision, membership: () => ({ role: { id: organizationOwnerRoleId } }), hasPermission: () => true } },
      { provide: ApiService, useValue: { getCurrentSubscription: sub, getCurrentSubscriptionUsage: usage } },
      { provide: Router, useValue: router }
    ] });
    service = TestBed.inject(OnboardingTourService);
  });

  afterEach(() => localStorage.removeItem(key));

  it('offers a welcome without starting the tour until it is accepted', async () => {
    expect(service.welcomePrompt()).toBeNull();
    await service.offerWelcome(org());
    expect(service.welcomePrompt()?.index).toBe(0);
    expect(service.active()).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
    service.startWelcome();
    expect(service.welcomePrompt()).toBeNull();
    expect(service.active()?.step).toBe('team');
    await service.offerWelcome(org());
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it('offers the welcome on newer free revisions with the same setup flow', async () => {
    sub.and.returnValue(of({ success: true, data: {
      organizationId: org(), planCode: 'free', planVersion: 5, status: 'Active',
      startsAt: '2000-01-01T00:00:00Z'
    } }));
    await service.offerWelcome(org());
    expect(service.welcomePrompt()?.index).toBe(0);
  });

  it('does not offer setup on old free revisions without demo setup', async () => {
    sub.and.returnValue(of({ success: true, data: {
      organizationId: org(), planCode: 'free', planVersion: 2, status: 'Active',
      startsAt: '2000-01-01T00:00:00Z'
    } }));
    await service.offerWelcome(org());
    expect(service.welcomePrompt()).toBeNull();
    expect(usage).not.toHaveBeenCalled();
  });

  it('skips completed steps and remembers dismissal', async () => {
    usage.and.returnValue(of({ success: true, data: { teams: 1, systems: 0, environments: 0, endpoints: 0 } }));
    await service.offerWelcome(org());
    expect(service.welcomePrompt()?.index).toBe(1);
    service.dismissWelcome();
    expect(service.active()).toBeNull();
    await service.offerWelcome(org());
    expect(service.welcomePrompt()).toBeNull();
    await service.offerWelcome(org(), true);
    expect(service.welcomePrompt()?.index).toBe(1);
  });

  it('opens the guided setup from Help for a QA plan without enabling automatic onboarding', async () => {
    sub.and.returnValue(of({ success: true, data: {
      organizationId: org(), planCode: 'private-beta', planVersion: 5, status: 'Active',
      startsAt: '2000-01-01T00:00:00Z'
    } }));
    usage.and.returnValue(of({ success: true, data: { teams: 1, systems: 0, environments: 0, endpoints: 0 } }));
    await service.offerWelcome(org());
    expect(service.welcomePrompt()).toBeNull();
    expect(usage).not.toHaveBeenCalled();
    await service.offerWelcome(org(), true);
    expect(sub).toHaveBeenCalledTimes(1);
    expect(service.welcomePrompt()?.index).toBe(1);
    service.startWelcome();
    expect(service.active()?.step).toBe('system');
  });

  it('replays all sections on explicit request after completed setup without submitting resources', async () => {
    usage.and.returnValue(of({ success: true, data: { teams: 1, systems: 1, environments: 1, endpoints: 1 } }));
    service.markSeen(org());
    await service.offerWelcome(org(), true);
    expect(service.welcomePrompt()?.replay).toBeTrue();
    expect(service.welcomePrompt()?.index).toBe(0);
    expect(sub).not.toHaveBeenCalled();
    service.startWelcome();
    expect(service.active()?.replay).toBeTrue();
    expect(service.capture('team')).toBeNull();
    for (const [current, next] of [
      ['teams', 'systems'], ['systems', 'environments'], ['environments', 'endpoints']
    ]) {
      router.url = '/workbench/' + current;
      service.nextReplayStep();
      expect(router.navigate).toHaveBeenCalledWith(['/workbench/' + next], { queryParams: { from: 'tour' } });
    }
    router.url = '/workbench/endpoints';
    service.nextReplayStep();
    expect(service.active()).toBeNull();
    expect(service.canAutoStart(org())).toBeFalse();
  });

  it('never carries an asynchronous welcome into another organization context', async () => {
    const response = new Subject<unknown>(); sub.and.returnValue(response);
    const pending = service.offerWelcome(org());
    revision.set(2);
    response.next({ success: true, data: { organizationId: org() } });
    await pending;
    expect(service.welcomePrompt()).toBeNull();
    expect(usage).not.toHaveBeenCalled();
  });

  it('does not offer the welcome outside Workbench or to read-only users', async () => {
    router.url = '/start';
    await service.offerWelcome(org());
    router.url = '/workbench/teams'; canMutate.set(false);
    await service.offerWelcome(org());
    await service.offerWelcome(org(), true);
    expect(sub).not.toHaveBeenCalled();
    expect(usage).not.toHaveBeenCalled();
  });

  it('does not interrupt existing workspaces that have finished the setup', async () => {
    usage.and.returnValue(of({ success: true, data: { teams: 1, systems: 1, environments: 1, endpoints: 1 } }));
    await service.offerWelcome(org());
    expect(service.welcomePrompt()).toBeNull();
    expect(service.canAutoStart(org())).toBeFalse();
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
