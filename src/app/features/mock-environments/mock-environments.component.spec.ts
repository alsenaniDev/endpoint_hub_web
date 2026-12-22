import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { of, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/services/api.service';
import { LangService } from '../../core/services/lang.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { routes } from '../../app.routes';
import { isWorkbenchItemAvailable, workbenchNavigation } from '../../core/authorization/workbench-navigation';
import { MockEnvironmentsComponent } from './mock-environments.component';
import { MockEnvironment } from './mock-api.service';

describe('MockEnvironmentsComponent', () => {
  const base = environment.apiUrl + '/mock-environments';
  const sample: MockEnvironment = {
    id: 'mock1', systemId: 'system1', name: 'Orders QA', isEnabled: false, revision: 1, operationCount: 1,
    baseUrl: null, operations: [{
      method: 'GET', path: '/orders', documentedStatuses: ['200'], allowsAnonymous: true,
      securitySchemes: [{ name: 'token', kind: 'Bearer', location: 'header', parameterName: 'Authorization' }]
    }]
  };
  let http: HttpTestingController, fixture: ComponentFixture<MockEnvironmentsComponent>;
  let scope: Subject<void>, changes: Subject<void>, org: string, allowed: boolean;
  beforeEach(async () => {
    scope = new Subject(); changes = new Subject(); org = 'tenant-1'; allowed = true;
    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, MockEnvironmentsComponent],
      providers: [
        { provide: ApiService, useValue: { getSystems: () => of({success: true, data: {items: [{ id: 'system1', name: 'Orders' }]}}) } },
        { provide: OrganizationContextService, useValue: {
          activeOrganizationId: () => org, ready: () => true, canMutate: () => allowed, hasPermission: () => allowed,
          scopeChanges$: scope, changes$: changes
        } },
        { provide: LangService, useValue: {lang: () => 'en'} }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MockEnvironmentsComponent);
  });
  afterEach(() => http.verify());

  const flushList = (request: HttpTestingController, data: MockEnvironment[] = [sample]) => {
    request.expectOne(base).flush({success: true, data});
  };
  async function loadAndSelect(): Promise<void> {
    fixture.detectChanges();
    flushList(http);
    await fixture.whenStable();
    const pending = fixture.componentInstance.select('mock1');
    http.expectOne(base + '/mock1').flush({success: true, data: sample});
    await pending;
    fixture.detectChanges();
  }

  it('does not request before screen entry, then lists selectable environments', async () => {
    http.expectNone(base);
    fixture.detectChanges();
    flushList(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Orders QA');
    expect(fixture.nativeElement.textContent).not.toContain('mock1');
  });

  it('requires mutation access before any management request', () => {
    allowed = false;
    fixture.detectChanges();
    http.expectNone(base);
    const entry = routes.find(route => route.path === 'workbench')?.children?.find(route => route.path === 'mock-environments');
    expect(entry?.data).toEqual({permission: 'environments.manage', effect: 'Mutation'});
    const item = workbenchNavigation.find(nav => nav.route.endsWith('/mock-environments'))!;
    expect(isWorkbenchItemAvailable(item, () => true, false)).toBeFalse();
  });

  it('requires explicit anonymous consent and rejects wildcard CORS origins', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    await view.setEnabled(true);
    http.expectNone(base + '/mock1/activation');
    view.publicConsent = true;
    view.origins = '*';
    await view.setEnabled(true);
    http.expectNone(base + '/mock1/activation');
    view.origins = 'https://frontend.example.test\nhttp://localhost:4200';
    const pending = view.setEnabled(true);
    const request = http.expectOne(base + '/mock1/activation');
    expect(request.request.body).toEqual({
      enabled: true, allowAnonymous: true, allowedOrigins: ['https://frontend.example.test', 'http://localhost:4200']
    });
    request.flush({success: true, data: {...sample, isEnabled: true, allowAnonymous: true, baseUrl: 'https://mock.example.test/m/test'}});
    await pending;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[readonly]').value).toBe('https://mock.example.test/m/test');
  });

  it('saves a generated empty array and validates custom JSON', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    view.pickOperation(view.details()!.operations![0]);
    view.scenario!.source = 'CustomJson';
    view.scenario!.customJson = '{ invalid';
    expect(view.validScenario()).toBeFalse();
    view.scenario!.source = 'Generated';
    view.scenario!.arrayItems = 0;
    view.scenario!.delayMilliseconds = 60000;
    const pending = view.saveScenario();
    const req = http.expectOne(base + '/mock1/scenario');
    expect(req.request.body).toEqual(jasmine.objectContaining({method: 'GET', path: '/orders'}));
    expect(req.request.body.scenario).toEqual(jasmine.objectContaining({source: 'Generated', arrayItems: 0, delayMilliseconds: 60000}));
    req.flush({success: true});
    await pending;
    expect(view.notice()).toBe('saved');
  });

  it('clears the one-time credential and all tenant data on switch', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    view.pickOperation(view.details()!.operations![0]);
    view.credsConfirm = 'token';
    const pending = view.generateCredential('token');
    const req = http.expectOne(base + '/mock1/credentials');
    expect(req.request.body).toEqual({schemeName: 'token'});
    req.flush({success: true, data: {schemeName: 'token', secret: 'test-secret'}});
    await pending;
    expect(view.credentials()?.secret).toBe('test-secret');
    org = 'tenant-2'; scope.next();
    expect(view.details()).toBeNull();
    expect(view.systems()).toEqual([]);
    expect(view.credentials()).toBeNull();
    changes.next(); flushList(http, []);
    await fixture.whenStable();
    expect(view.environments()).toEqual([]);
  });

  it('cancels a previous tenant’s outstanding detail request', async () => {
    fixture.detectChanges();
    flushList(http);
    await fixture.whenStable();
    const view = fixture.componentInstance;
    const pending = view.select('mock1');
    const req = http.expectOne(base + '/mock1');
    org = 'tenant-2'; scope.next(); changes.next(); flushList(http, []);
    await pending;
    await fixture.whenStable();
    expect(req.cancelled).toBeTrue();
    expect(view.details()).toBeNull();
    expect(view.error()).toBeNull();
  });

  it('downloads only enabled mock contracts using a scoped authenticated API request', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    await view.downloadContract();
    http.expectNone(base + '/mock1/contract');
    view.details.set({...sample, isEnabled: true});
    spyOn(URL, 'createObjectURL').and.returnValue('blob:mock-contract');
    spyOn(URL, 'revokeObjectURL');
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    const pending = view.downloadContract();
    const req = http.expectOne(base + '/mock1/contract');
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['{}'], {type: 'application/json'}));
    await pending;
    expect(click).toHaveBeenCalledTimes(1);
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('rejects files over the limit and sends valid contracts as multipart', async () => {
    fixture.detectChanges();
    flushList(http, []);
    await fixture.whenStable();
    const view = fixture.componentInstance;
    view.newSystem = 'system1';
    view.newName = '  Orders QA  ';
    const selectFile = (file: File) => view.selectFile({target: {files: [file]}} as unknown as Event);
    await selectFile(new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'large.json'));
    expect(view.validCreate()).toBeFalse();
    expect(view.error()).toBe('invalidFile');
    await selectFile(new File(['{"openapi":"3.0.0","paths":{"/orders":{"get":{}}}}'], 'orders.json', {type: 'application/json'}));
    expect(view.validCreate()).toBeTrue();
    const pending = view.create();
    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBeTrue();
    expect(req.request.body.get('name')).toBe('Orders QA');
    expect(req.request.body.get('systemId')).toBe('system1');
    expect(req.request.body.get('document').name).toBe('orders.json');
    req.flush({success: true, data: sample});
    await pending;
    http.expectNone(base + '/mock1');
    expect(view.details()?.name).toBe('Orders QA');
  });

});