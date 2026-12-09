import { TestBed } from '@angular/core/testing';
import { OnboardingTourService } from '../../core/services/onboarding-tour.service';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { OrganizationSelectionComponent } from './organization-selection.component';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { organizationOwnerRoleId } from '../../core/models/organization';
import { AuthService } from '../../core/services/auth.service';
import { TranslateService } from '../../core/services/translate.service';
import { authInterceptor } from '../../core/interceptors/auth.interceptor';
import { testUser, organizationA, organizationB, testContext, apiBase, settleAsync } from '../../core/services/organization.fixtures.spec';

describe('Pre-workspace organization selection', () => {
  let context: OrganizationContextService;
  let http: HttpTestingController;
  let routeData: Record<string, unknown>;

  beforeEach(async () => {
    localStorage.clear();
    routeData = {};
    await TestBed.configureTestingModule({
      imports: [OrganizationSelectionComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data: routeData } } },
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();
    context = TestBed.inject(OrganizationContextService);
    TestBed.inject(AuthService).currentUser.set(testUser);
    http = TestBed.inject(HttpTestingController);
    const initialized = context.initialize(testUser.userId);
    http.expectOne(`${apiBase}/organizations`).flush({
      success: true,
      data: { organizations: [organizationA, organizationB], canManageUsers: false }
    });
    await settleAsync();
    http.expectOne(`${apiBase}/organizations/current`).flush({
      success: true, data: testContext(organizationA)
    });
    await initialized;
  });

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    localStorage.clear();
  });

  it('shows live organizations and membership details, not token role claims or invented counts', () => {
    const fixture = TestBed.createComponent(OrganizationSelectionComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Workspace A');
    expect(text).toContain('Workspace B');
    expect(text).toContain('Organization Owner');
    expect(text).not.toContain('SuperAdmin');
    expect(text).not.toContain('systems');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.organization-row').length).toBe(2);
  });

  it('revalidates the selected membership through the existing organization context', async () => {
    const fixture = TestBed.createComponent(OrganizationSelectionComponent);
    fixture.detectChanges();
    const selection = fixture.componentInstance.selectOrganization(organizationB.id);
    expect(context.ready()).toBeFalse();
    http.expectOne(`${apiBase}/organizations/current`).flush({
      success: true, data: testContext(organizationB)
    });
    await selection;
    expect(context.activeOrganizationId()).toBe(organizationB.id);
    expect(context.membership()?.role.name).toBe('Organization Member');
  });

  it('continues only after the live context is ready and uses its authorized landing path', async () => {
    const fixture = TestBed.createComponent(OrganizationSelectionComponent);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigateByUrl').and.returnValue(Promise.resolve(true));
    await fixture.componentInstance.continueToWorkspace();
    expect(navigate).toHaveBeenCalledWith(context.landingPath());
    context.prepareOrganizationSwitch();
    await fixture.componentInstance.continueToWorkspace();
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  describe('Free setup guidance', () => {
    const owner = {
      ...organizationA,
      membership: { ...organizationA.membership, role: { ...organizationA.membership.role, id: organizationOwnerRoleId } }
    };
    const plan = {
      organizationId: organizationA.id, planCode: 'free', planVersion: 3,
      status: 'Active', startsAt: '2000-01-01T00:00:00'
    };

    async function switchToOwner(setupPage = true) {
      routeData['setupPage'] = setupPage;
      const pending = context.selectOrganization(organizationA.id);
      http.expectOne(`${apiBase}/organizations/current`).flush({
        success: true,
        data: { ...testContext(owner), permissions: [...testContext(owner).permissions, 'teams.manage'] }
      });
      await pending;
      spyOn(TestBed.inject(Router), 'navigateByUrl').and.returnValue(Promise.resolve(true));
      const fixture = TestBed.createComponent(OrganizationSelectionComponent);
      fixture.detectChanges();
      return fixture;
    }

    for (const [counts, step, destination] of [
      [[0, 0, 0, 0], 0, 'teams'],
      [[1, 0, 0, 0], 1, 'systems'],
      [[1, 1, 0, 0], 2, 'environments'],
      [[1, 1, 1, 0], 3, 'environments'],
      [[1, 1, 1, 1], 4, 'endpoints'],
    ] as const) {
      it(`uses real workspace counts with ${step} completed steps`, async () => {
        const fixture = await switchToOwner();
        http.expectOne(`${apiBase}/subscriptions/current`).flush({ success: true, data: plan });
        http.expectOne(`${apiBase}/subscriptions/current/usage`).flush({
          success: true,
          data: { teams: counts[0], systems: counts[1], environments: counts[2], endpoints: counts[3] }
        });
        fixture.detectChanges();
        const page = fixture.nativeElement as HTMLElement;
        expect(page.querySelector('.setup-card a')?.getAttribute('href')).toBe('/workbench/' + destination + '?from=setup');
        expect(page.querySelector('.setup-organization bdi')?.textContent?.trim()).toBe(organizationA.name);
        expect(page.querySelector('.setup-card a')?.getAttribute('aria-describedby')).toBe('setup-organization');
        expect(page.querySelectorAll('.setup-steps .finished').length).toBe(step);
        expect(page.querySelectorAll('[aria-current="step"]').length).toBe(step === 4 ? 0 : 1);
      });
    }

    it('does not show or query the guide until the owner confirms the organization', async () => {
      const fixture = await switchToOwner(false);
      expect(fixture.nativeElement.querySelector('.organization-row.selected button')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('.setup-card')).toBeNull();
      http.expectNone(`${apiBase}/subscriptions/current`);
      await fixture.componentInstance.continueToWorkspace();
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/start/setup');
    });

    it('opens the workspace without repeating the setup screen for a returning owner', async () => {
      const fixture = await switchToOwner(false);
      const tour = TestBed.inject(OnboardingTourService);
      spyOn(tour, 'canAutoStart').and.returnValue(false);
      expect(fixture.nativeElement.querySelector('.setup-card')).toBeNull();
      await fixture.componentInstance.continueToWorkspace();
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledOnceWith(context.landingPath());
      http.expectNone(apiBase + '/subscriptions/current');
    });

    it('does not show a demo on an older plan revision', async () => {
      const fixture = await switchToOwner();
      http.expectOne(`${apiBase}/subscriptions/current`).flush({ success: true, data: { ...plan, planVersion: 2 } });
      http.expectNone(`${apiBase}/subscriptions/current/usage`);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.setup-card')).toBeNull();
    });

    it('keeps the workspace entry available when usage is unavailable', async () => {
      const fixture = await switchToOwner();
      http.expectOne(`${apiBase}/subscriptions/current`).flush({ success: true, data: plan });
      http.expectOne(`${apiBase}/subscriptions/current/usage`).flush(null, { status: 500, statusText: 'Unavailable' });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.setup-card')).toBeNull();
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith(context.landingPath());
    });

    it('replaces the previous owner guide with the new organization name and progress', async () => {
      const fixture = await switchToOwner();
      http.expectOne(`${apiBase}/subscriptions/current`).flush({ success: true, data: plan });
      http.expectOne(`${apiBase}/subscriptions/current/usage`).flush({
        success: true, data: { teams: 1, systems: 0, environments: 0, endpoints: 0 }
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.setup-organization bdi').textContent.trim()).toBe(organizationA.name);

      const switchPromise = context.selectOrganization(organizationB.id);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.setup-card')).toBeNull();
      const secondOwner = { ...organizationB, membership: { ...owner.membership, id: organizationB.membership.id } };
      http.expectOne(`${apiBase}/organizations/current`).flush({
        success: true, data: { ...testContext(secondOwner), permissions: [...testContext(secondOwner).permissions, 'teams.manage'] }
      });
      await switchPromise;
      fixture.detectChanges();
      const subscription = http.expectOne(`${apiBase}/subscriptions/current`);
      expect(subscription.request.headers.get('X-Organization-Id')).toBe(organizationB.id);
      subscription.flush({ success: true, data: { ...plan, organizationId: organizationB.id } });
      http.expectOne(`${apiBase}/subscriptions/current/usage`).flush({
        success: true, data: { teams: 0, systems: 0, environments: 0, endpoints: 0 }
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.setup-organization bdi').textContent.trim()).toBe(organizationB.name);
      expect(fixture.nativeElement.querySelector('.setup-card a').getAttribute('href')).toBe('/workbench/teams?from=setup');
    });

    it('cancels a pending guide when switching organization', async () => {
      const fixture = await switchToOwner();
      http.expectOne(`${apiBase}/subscriptions/current`).flush({ success: true, data: plan });
      const usage = http.expectOne(`${apiBase}/subscriptions/current/usage`);
      const selection = context.selectOrganization(organizationB.id);
      http.expectOne(`${apiBase}/organizations/current`).flush({ success: true, data: testContext(organizationB) });
      await selection;
      fixture.detectChanges();
      expect(usage.cancelled).toBeTrue();
      expect(fixture.nativeElement.querySelector('.setup-card')).toBeNull();
    });
  });
});
