import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { EnvironmentsComponent } from './environments.component';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { AuthService } from '../../core/services/auth.service';
import { TranslateService } from '../../core/services/translate.service';
import { authInterceptor } from '../../core/interceptors/auth.interceptor';
import { apiBase, organizationA, organizationB, settleAsync, testContext, testUser } from '../../core/services/organization.fixtures.spec';

describe('Workbench environments workspace', () => {
  let context: OrganizationContextService;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [EnvironmentsComponent],
      providers: [
        provideRouter([{ path: 'workbench/environments', component: EnvironmentsComponent }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();
    context = TestBed.inject(OrganizationContextService);
    TestBed.inject(AuthService).currentUser.set(testUser);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    const initialized = context.initialize(testUser.userId);
    http.expectOne(`${apiBase}/organizations`).flush({
      success: true, data: { organizations: [organizationA, organizationB], canManageUsers: false }
    });
    await settleAsync();
    http.expectOne(`${apiBase}/organizations/current`).flush({
      success: true, data: testContext(organizationA)
    });
    await initialized;
    await router.navigateByUrl('/workbench/environments');
  });

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    localStorage.clear();
  });

  function system(id = 'system-a', name = 'Checkout API') {
    return {
      id, teamId: 'team-a', teamName: 'Platform', name, description: 'Payments',
      ownerName: 'Private owner', ownerEmail: 'owner@example.test', repositoryUrl: 'https://example.test/repo',
      environmentCount: 1, createdAt: '2026-10-01T00:00:00Z'
    };
  }

  function environment(id = 'environment-a', overrides: Record<string, unknown> = {}) {
    return {
      id, systemId: 'system-a', systemName: 'Checkout API', name: 'Production',
      environmentType: 'Production', swaggerUrl: 'https://private.example.test/swagger.json',
      baseUrl: 'https://private.example.test', isActive: true, endpointCount: 18,
      lastSyncedAt: '2026-10-05T10:00:00Z', createdAt: '2026-10-01T00:00:00Z',
      ...overrides
    };
  }

  function createWorkspace() {
    const fixture = TestBed.createComponent(EnvironmentsComponent);
    fixture.detectChanges();
    return fixture;
  }

  function respondToWorkspace(
    fixture: ReturnType<typeof createWorkspace>,
    systems = [system()],
    environments = [environment()]
  ): void {
    const systemsRequest = http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/systems?`));
    expect(systemsRequest.request.method).toBe('GET');
    expect(systemsRequest.request.headers.get('X-Organization-Id')).toBe(organizationA.id);
    systemsRequest.flush({
      success: true, data: { items: systems, totalCount: systems.length, pageNumber: 1, pageSize: 100, totalPages: 1, hasNextPage: false, hasPreviousPage: false }
    });
    const environmentsRequest = http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/environments?`));
    expect(environmentsRequest.request.method).toBe('GET');
    expect(environmentsRequest.request.headers.get('X-Organization-Id')).toBe(organizationA.id);
    environmentsRequest.flush({
      success: true, data: { items: environments, totalCount: environments.length, pageNumber: 1, pageSize: 100, totalPages: 1, hasNextPage: false, hasPreviousPage: false }
    });
    fixture.detectChanges();
  }

  it('renders environments in system context and selects a real environment with endpoint navigation', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture, [system()], [
      environment(),
      environment('environment-b', { name: 'Staging', environmentType: 'Staging', endpointCount: 4 })
    ]);

    let element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.selectedEnvironment()?.id).toBe('environment-a');
    expect(fixture.componentInstance.selectedSystem()?.name).toBe('Checkout API');
    expect(element.textContent).toContain('Checkout API');
    expect(element.textContent).toContain('Production');
    expect(element.textContent).toContain('18');
    expect(element.querySelector('a[href="/workbench/endpoints"]')).not.toBeNull();
    expect(element.querySelector('a[href="/workbench/systems"]')).not.toBeNull();
    expect(element.querySelector('[role="search"].workbench-resource-toolbar')).not.toBeNull();

    fixture.componentInstance.selectEnvironment('environment-b');
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.selectedEnvironment()?.name).toBe('Staging');
    expect(element.textContent).toContain('4');
    expect(element.querySelector('.environment-option.selected')?.textContent).toContain('Staging');
  });

  it('offers the bundled demo to an eligible empty environment without asking for a URL', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture, [system()], [environment('environment-a', {
      canImportBuiltInDemo: true, endpointCount: 0, swaggerUrl: null, baseUrl: ''
    })]);
    fixture.componentInstance.form.patchValue({ systemId: 'system-a', name: 'Demo' });
    expect(fixture.componentInstance.form.valid).toBeTrue();
    const element = fixture.nativeElement as HTMLElement;
    const button = Array.from(element.querySelectorAll('button')).find(
      value => value.textContent?.includes('environments.demoImport'));
    expect(button).toBeDefined();
    button!.click();
    const request = http.expectOne(`${apiBase}/swaggersync/environment-a/demo`);
    expect(request.request.body).toEqual({});
    request.flush({ success: true, data: 'demo-endpoint' });
    http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/environments?`)).flush({
      success: true, data: { items: [environment('environment-a', { canImportBuiltInDemo: true, endpointCount: 1 })] }
    });
    fixture.detectChanges();
    expect(element.textContent).toContain('environments.demoImported');
    expect(Array.from(element.querySelectorAll('button')).some(value => value.textContent?.trim() === 'environments.demoImport')).toBeFalse();
  });

  it('shows creation and contextual actions only when the existing live permissions allow mutations', async () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('.environments-workbench-header .environment-button.primary')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.environment-detail-actions .sync')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.environment-detail-actions .danger')).not.toBeNull();

    const switched = context.selectOrganization(organizationB.id);
    http.expectOne(`${apiBase}/organizations/current`).flush({
      success: true,
      data: {
        ...testContext(organizationB),
        organization: { ...organizationB, membership: { ...organizationB.membership, isReadOnly: true } },
        permissions: ['environments.view', 'systems.view', 'endpoints.view']
      }
    });
    await switched;
    const systemsRequest = http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/systems?`));
    const environmentsRequest = http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/environments?`));
    systemsRequest.flush({
      success: true, data: { items: [], totalCount: 0, pageNumber: 1, pageSize: 100, totalPages: 0, hasNextPage: false, hasPreviousPage: false }
    });
    environmentsRequest.flush({
      success: true, data: { items: [], totalCount: 0, pageNumber: 1, pageSize: 100, totalPages: 0, hasNextPage: false, hasPreviousPage: false }
    });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.environments-workbench-header .environment-button.primary')).toBeNull();
    expect(element.querySelector('.environment-detail-actions')).toBeNull();
  });

  it('renders each visible environment action with one semantic icon', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture);
    const actions = Array.from((fixture.nativeElement as HTMLElement)
      .querySelectorAll<HTMLButtonElement>('.environments-workbench-header .environment-button, .environment-detail-actions .environment-button'));
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) {
      expect(action.querySelectorAll('i.pi').length)
        .withContext(`duplicate icon in ${action.textContent?.trim()}`)
        .toBeLessThanOrEqual(1);
    }
  });

  it('clears prior organization data and reloads systems and environments in the new scope', async () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture);
    expect(fixture.componentInstance.selectedEnvironment()?.name).toBe('Production');

    const switched = context.selectOrganization(organizationB.id);
    expect(fixture.componentInstance.environments()).toEqual([]);
    expect(fixture.componentInstance.selectedEnvironmentId()).toBeNull();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Production');
    http.expectOne(`${apiBase}/organizations/current`).flush({
      success: true,
      data: {
        ...testContext(organizationB),
        organization: { ...organizationB, membership: { ...organizationB.membership, isReadOnly: true } },
        permissions: ['environments.view', 'systems.view', 'endpoints.view']
      }
    });
    await switched;

    const systemsRequest = http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/systems?`));
    const environmentsRequest = http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/environments?`));
    expect(systemsRequest.request.headers.get('X-Organization-Id')).toBe(organizationB.id);
    expect(environmentsRequest.request.headers.get('X-Organization-Id')).toBe(organizationB.id);
    systemsRequest.flush({
      success: true, data: { items: [system('system-b', 'Workspace B API')], totalCount: 1, pageNumber: 1, pageSize: 100, totalPages: 1, hasNextPage: false, hasPreviousPage: false }
    });
    environmentsRequest.flush({
      success: true, data: { items: [environment('environment-b', { systemId: 'system-b', systemName: 'Private system label', name: 'Private environment label' })], totalCount: 1, pageNumber: 1, pageSize: 100, totalPages: 1, hasNextPage: false, hasPreviousPage: false }
    });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).not.toContain('environment-b');
    expect(element.textContent).toContain('common.restrictedLabel');
    expect(element.textContent).not.toContain('system-b');
    expect(element.textContent).not.toContain('Private environment label');
    expect(element.textContent).not.toContain('Private system label');
    expect(element.textContent).not.toContain('Private owner');
    expect(element.textContent).not.toContain('private.example.test');
    expect(element.querySelector('.environment-detail-actions')).toBeNull();
    expect(element.querySelector('.environment-search')).toBeNull();
  });

  it('shows explicit loading, error, and empty states without fabricated environments', () => {
    const failed = createWorkspace();
    expect(failed.componentInstance.loading()).toBeTrue();
    http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/systems?`)).flush({
      success: true, data: { items: [], totalCount: 0, pageNumber: 1, pageSize: 100, totalPages: 0, hasNextPage: false, hasPreviousPage: false }
    });
    http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/environments?`)).flush('Unavailable', {
      status: 503, statusText: 'Service Unavailable'
    });
    failed.detectChanges();
    expect(failed.componentInstance.environments()).toEqual([]);
    expect((failed.nativeElement as HTMLElement).querySelector('[role="alert"]')).not.toBeNull();

    const empty = createWorkspace();
    respondToWorkspace(empty, [], []);
    expect(empty.componentInstance.selectedEnvironment()).toBeNull();
    expect((empty.nativeElement as HTMLElement).textContent).toContain('environments.workbench.emptyTitle');
    expect((empty.nativeElement as HTMLElement).querySelector('.environment-detail')).toBeNull();
  });

  it('uses the in-app delete dialog and supports both cancellation and confirmation', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture);
    const component = fixture.componentInstance;

    component.delete('environment-a');
    fixture.detectChanges();
    expect(component.pendingDeleteId()).toBe('environment-a');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alertdialog"]')).not.toBeNull();

    component.cancelDelete();
    fixture.detectChanges();
    expect(component.pendingDeleteId()).toBeNull();

    component.delete('environment-a');
    component.confirmDelete();
    const deleteRequest = http.expectOne(`${apiBase}/environments/environment-a`);
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush({ success: true, data: true });
    const environmentsRequest = http.expectOne(req => req.urlWithParams.startsWith(`${apiBase}/environments?`));
    environmentsRequest.flush({ success: true, data: { items: [], totalCount: 0, pageNumber: 1, pageSize: 100, totalPages: 0, hasNextPage: false, hasPreviousPage: false } });
    expect(component.pendingDeleteId()).toBeNull();
  });

  it('blocks missing HTTPS in Base URL before saving and accepts the corrected URL', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture, [system()], []);
    const component = fixture.componentInstance;
    component.openForm();
    component.form.patchValue({ systemId: 'system-a', name: 'Testing Env', environmentType: 'Staging',
      swaggerUrl: 'https://petstore.swagger.io/v2/swagger.json', baseUrl: 'petstore.swagger.io/v2' });
    component.form.controls.baseUrl.markAsTouched();
    fixture.detectChanges();
    expect(component.form.invalid).toBeTrue();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('environments.form.publicUrlInvalid');
    component.submit();
    http.expectNone(`${apiBase}/environments`);
    component.form.controls.baseUrl.setValue('https://petstore.swagger.io/v2');
    expect(component.form.valid).toBeTrue();
  });

  it('checks the version-specific Swagger and Base URLs too', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture, [system()], []);
    const component = fixture.componentInstance;
    component.openForm();
    component.form.patchValue({systemId:'system-a',name:'Multi'});
    component.selectConnectivityTab('multi');
    component.addSource();
    const src = component.sourcesArray.at(0);
    src.patchValue({label:'v1',url:'https://api.endpointshub.com/openapi.json',baseUrl:'api.example.invalid'});
    expect(src.get('url')?.hasError('publicUrl')).toBeTrue();
    expect(src.get('baseUrl')?.hasError('publicUrl')).toBeTrue();
    src.patchValue({url:'https://api.example.invalid/swagger.json',baseUrl:'https://api.example.invalid'});
    expect(component.form.valid).toBeTrue();
  });

  it('keeps the environment form and shows the quota message after a rejected creation', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture, [system()], []);
    const component = fixture.componentInstance;
    component.openForm();
    component.form.patchValue({
      systemId: 'system-a', name: 'Staging', environmentType: 'Staging',
      swaggerUrl: 'https://api.example.invalid/openapi.json', baseUrl: 'https://api.example.invalid', isActive: true
    });
    expect(component.form.valid).toBeTrue();
    component.submit();
    const create = http.expectOne(`${apiBase}/environments`);
    expect(create.request.method).toBe('POST');
    create.flush({ success: false, message: 'Subscription restriction: entitlement.quota_exceeded.' });
    fixture.detectChanges();

    expect(component.showForm).toBeTrue();
    expect(component.form.controls.name.value).toBe('Staging');
    expect(component.mutationError()).toBe('subscription.quotaReached');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent).toContain('subscription.quotaReached');
  });

  it('uses a side drawer that closes with Escape while preserving the in-app delete confirmation', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture, [system()], []);
    const component = fixture.componentInstance;

    component.openForm();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.wb-side-drawer')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.showForm).toBeFalse();
  });

  it('uses the shared responsive resource-form structure while retaining environment sections', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture, [system()], []);
    const component = fixture.componentInstance;

    component.openForm();
    fixture.detectChanges();
    const drawer = (fixture.nativeElement as HTMLElement).querySelector('.wb-side-drawer') as HTMLElement;

    expect(drawer.querySelector('.wb-resource-form')).not.toBeNull();
    expect(drawer.querySelectorAll('.wb-form-section').length).toBe(2);
    expect(drawer.querySelector('.wb-form-grid')).not.toBeNull();
    expect(drawer.querySelector('.wb-form-required')).not.toBeNull();
    expect(drawer.querySelector('.wb-form-actions')).not.toBeNull();
    const buttons = Array.from(drawer.querySelectorAll<HTMLButtonElement>('.wb-form-actions > .wb-form-action'));
    expect(buttons.length).toBe(2);
    expect(buttons.map(button => button.getBoundingClientRect().height)).toEqual([44, 44]);
    const overflowing = () => Array.from(drawer.querySelectorAll<HTMLElement>('*'))
      .filter(node => node.getBoundingClientRect().right > drawer.getBoundingClientRect().right + 1)
      .map(node => node.localName + ':' + node.className + ':' + Math.round(node.getBoundingClientRect().width)).slice(0, 20).join('|');
    expect(drawer.scrollWidth).withContext(overflowing()).toBeLessThanOrEqual(drawer.clientWidth);
    drawer.setAttribute('dir', 'rtl');
    component.activeTab.set('multi');
    component.addSource();
    fixture.detectChanges();
    expect(drawer.querySelector('.swagger-source-card')).not.toBeNull();
    expect(drawer.scrollWidth).toBeLessThanOrEqual(drawer.clientWidth);
  });

  for (const status of [200, 409]) {
    it(`explains an expired sync subscription for HTTP ${status}`, () => {
      const fixture = createWorkspace();
      respondToWorkspace(fixture);
      const component = fixture.componentInstance;
      spyOn(context, 'requireMutation').and.returnValue(true);
      component.sync('environment-a');
      http.expectOne(`${apiBase}/swaggersync/environment-a/sync`).flush(
        { success: false, message: 'Subscription restriction: subscription.expired.' },
        { status, statusText: status === 200 ? 'OK' : 'Conflict' });
      expect(component.syncResults()['environment-a']).toContain('swagger.syncSubscriptionExpired');
      expect(component.syncResults()['environment-a']).not.toContain('subscription.expired');
    });
  }

  it('explains a rejected Swagger destination without exposing its URL', () => {
    const fixture = createWorkspace();
    respondToWorkspace(fixture);
    const component = fixture.componentInstance;
    spyOn(context, 'requireMutation').and.returnValue(true);

    component.sync('environment-a');
    const sync = http.expectOne(`${apiBase}/swaggersync/environment-a/sync`);
    sync.flush({ message: 'Swagger destination is not approved for this organization: https://private.example.test/swagger.json' }, {
      status: 400, statusText: 'Bad Request'
    });
    fixture.detectChanges();

    expect(component.syncResults()['environment-a']).toContain('swagger.destinationNotApproved');
    expect(component.syncResults()['environment-a']).not.toContain('private.example.test');
  });
});
