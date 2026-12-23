import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LangService } from '../../core/services/lang.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { routes } from '../../app.routes';
import { isWorkbenchItemAvailable, workbenchNavigation } from '../../core/authorization/workbench-navigation';
import { MockEnvironmentsComponent } from './mock-environments.component';
import { MockEnvironment } from './mock-api.service';
import { newField } from './mock-visual-draft';

describe('MockEnvironmentsComponent', () => {
  const base = environment.apiUrl + '/mock-environments';
  const sample: MockEnvironment = {
    id: 'mock1', name: 'Orders QA', isEnabled: false, revision: 1, operationCount: 1,
    baseUrl: null, operations: [{
      method: 'GET', path: '/orders', documentedStatuses: ['200'], allowsAnonymous: true,
      securitySchemes: [{ name: 'token', kind: 'Bearer', location: 'header', parameterName: 'Authorization' }]
    }]
  };
  let http: HttpTestingController, fixture: ComponentFixture<MockEnvironmentsComponent>;
  let scope: Subject<void>, changes: Subject<void>, org: string, allowed: boolean, viewOnly: boolean;
  beforeEach(async () => {
    scope = new Subject(); changes = new Subject(); org = 'tenant-1'; allowed = true; viewOnly = false;
    await TestBed.configureTestingModule({
      imports: [NoopAnimationsModule, HttpClientTestingModule, MockEnvironmentsComponent],
      providers: [
        { provide: OrganizationContextService, useValue: {
          activeOrganizationId: () => org, ready: () => true, canMutate: () => allowed && !viewOnly, hasPermission: (key:string) => allowed && (!viewOnly || key === 'mock.view'),
          scopeChanges$: scope, changes$: changes
        } },
        { provide: LangService, useValue: {lang: () => 'en'} }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MockEnvironmentsComponent);
  });
  afterEach(() => http.verify());

  const availability={canCreate:true,blocker:null,reason:null,featureEnabled:true,serversUsed:0,serverLimit:5,operationLimit:30,dailyLimit:50,canActivate:true,activationReason:null};
  const flushList = (request: HttpTestingController, data: MockEnvironment[] = [sample]) => {
    request.expectOne(base).flush({success: true, data});
    request.expectOne(base+'/creation-availability').flush({success:true,data:{...availability,serversUsed:data.length}});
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

  it('keeps the operation list and scenario editor side by side on desktop and stacks them on a narrow RTL view', async () => {
    await loadAndSelect();
    const page = fixture.nativeElement.querySelector('.mock-page') as HTMLElement;
    const grid = page.querySelector('.workspace') as HTMLElement;
    page.style.width = '1050px';
    expect(getComputedStyle(grid).gridTemplateColumns.split(' ').length).toBe(2);
    const header = page.querySelector('.page-heading') as HTMLElement;
    const actions = header.querySelector('.header-actions') as HTMLElement;
    expect(Math.abs(header.getBoundingClientRect().right - actions.getBoundingClientRect().right)).toBeLessThan(2);
    page.dir = 'rtl';
    expect(Math.abs(header.getBoundingClientRect().left - actions.getBoundingClientRect().left)).toBeLessThan(2);
    page.style.width = '360px';
    expect(getComputedStyle(grid).gridTemplateColumns.split(' ').length).toBe(1);
    expect((page.querySelector('.selection p-dropdown') as HTMLElement).getBoundingClientRect().width).toBeLessThanOrEqual(360);
  });

  it('displays disabled feature before the user can enter a contract', async()=>{
    fixture.detectChanges();http.expectOne(base).flush({success:true,data:[]});
    http.expectOne(base+'/creation-availability').flush({success:true,data:{...availability,canCreate:false,featureEnabled:false,blocker:'feature',reason:'entitlement.not_included',canActivate:false}});
    await fixture.whenStable();fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Mock Server is not enabled');
    const view=fixture.componentInstance;view.toggleCreate();expect(view.showCreate).toBeFalse();
    view.newName='Blocked';await view.create();http.expectNone(base);
  });

  it('shows the exhausted server quota before creation and validates imported operation count', async()=>{
    fixture.detectChanges();http.expectOne(base).flush({success:true,data:[sample]});
    http.expectOne(base+'/creation-availability').flush({success:true,data:{...availability,canCreate:false,blocker:'servers',reason:'entitlement.quota_exceeded',serversUsed:1,serverLimit:1}});
    await fixture.whenStable();const view=fixture.componentInstance;
    expect(view.creationBlockReason()).toContain('(1/1)');view.toggleCreate();expect(view.showCreate).toBeFalse();
    const pending=view.refreshCreationAvailability();
    http.expectOne(base+'/creation-availability').flush({success:true,data:{...availability,operationLimit:1}});await pending;
    view.toggleCreate();expect(view.showCreate).toBeTrue();view.newName='Two endpoints';view.contractMode='paste';
    view.pastedContract='{"openapi":"3.1.0","paths":{"/users":{"get":{},"post":{}}}}';
    expect(view.operationCount()).toBe(2);expect(view.contractQuotaMessage()).toContain('2 endpoints');
    expect(view.validCreate()).toBeFalse();await view.create();http.expectNone(base);
  });

  it('retains the entered contract when a plan change causes a 403 and refreshes the specific blocker', async()=>{
    fixture.detectChanges();flushList(http,[]);await fixture.whenStable();
    const view=fixture.componentInstance;view.toggleCreate();view.newName='Keep my draft';view.visual.response[0].key='userId';
    const pending=view.create();
    http.expectOne(base).flush({success:false,message:'Subscription restriction: entitlement.disabled',errors:['mock.operations','entitlement.disabled']},{status:403,statusText:'Forbidden'});
    await Promise.resolve();await Promise.resolve();
    http.expectOne(base+'/creation-availability').flush({success:true,data:{...availability,canCreate:false,blocker:'operations',reason:'entitlement.disabled',operationLimit:null}});
    await pending;expect(view.error()).toBe('createPlanError');expect(view.createErrorDetail()).toContain('endpoints limit');
    expect(view.newName).toBe('Keep my draft');expect(view.showCreate).toBeTrue();expect(view.visual.response[0].key).toBe('userId');
    expect(view.canStartCreate()).toBeFalse();
  });

  it('shows a contract rejection separately from subscription limits', async()=>{
    fixture.detectChanges();flushList(http,[]);await fixture.whenStable();
    const view=fixture.componentInstance;view.toggleCreate();view.newName='Invalid format';
    const pending=view.create();
    http.expectOne(base).flush({success:false,message:'Unsupported request schema',errors:['mock.invalid_contract']},{status:400,statusText:'Bad request'});
    await pending;expect(view.error()).toBe('createContractError');expect(view.createErrorDetail()).toBe('Unsupported request schema');expect(view.showCreate).toBeTrue();
    http.expectNone(base+'/creation-availability');
  });

  it('permits drafting if only the daily request allowance is disabled but does not activate it',async()=>{
    fixture.detectChanges();http.expectOne(base).flush({success:true,data:[]});
    http.expectOne(base+'/creation-availability').flush({success:true,data:{...availability,dailyLimit:0,canActivate:false}});
    await fixture.whenStable();const view=fixture.componentInstance;view.toggleCreate();view.newName='Draft only';view.quickActivate=true;
    expect(view.runtimeBlockReason()).toContain('cannot be activated');
    const pending=view.create();http.expectOne(base).flush({success:true,data:sample});await pending;
    http.expectNone(base+'/mock1/activation');expect(view.details()?.isEnabled).toBeFalse();
  });


  it('does not request before screen entry, then lists selectable environments', async () => {
    http.expectNone(base);
    fixture.detectChanges();
    flushList(http);
    await fixture.whenStable();
    fixture.detectChanges();
    const dropdown=fixture.nativeElement.querySelector('.selection p-dropdown .p-dropdown') as HTMLElement;
    dropdown.click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const option = Array.from(document.querySelectorAll<HTMLElement>('.p-dropdown-item')).find(item=>item.textContent?.includes('Orders QA'))!;
    expect(option).toBeDefined();
    option.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(option.isConnected).withContext('Hover must not replace the option before the user can click it').toBeTrue();
    option.click();
    fixture.detectChanges();
    http.expectOne(base+'/mock1').flush({success:true,data:sample});
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.details()?.id).toBe('mock1');
    expect(dropdown.textContent).toContain('Orders QA');
    expect(dropdown.textContent).not.toContain('mock1');
  });

  it('requires mutation access before any management request', () => {
    allowed = false;
    fixture.detectChanges();
    http.expectNone(base);
    const entry = routes.find(route => route.path === 'workbench')?.children?.find(route => route.path === 'mock-environments');
    expect(entry?.data).toEqual({permission: 'mock.view'});
    const item = workbenchNavigation.find(nav => nav.route.endsWith('/mock-environments'))!;
        expect(isWorkbenchItemAvailable(item, key=>key==='mock.view', false)).toBeTrue();
    expect(isWorkbenchItemAvailable(item, key=>key==='environments.manage', true)).toBeFalse();
  });

  it('shows only the read-only catalogue without management permission', async()=>{
    viewOnly=true;
    fixture.detectChanges();
    http.expectOne(base).flush({success:true,data:[{...sample,operations:undefined}]});
    http.expectNone(base+'/creation-availability');
    await new Promise(resolve=>setTimeout(resolve,0));await fixture.whenStable();fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Orders QA');
    expect(fixture.nativeElement.querySelector('.mock-readonly-list')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
    await fixture.componentInstance.select('mock1');
    http.expectNone(base+'/mock1');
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

  const mapping={revision:1,queryParameters:['pageNumber','pageSize'],listFields:['/items'],integerFields:['/totalCount','/data/pageSize'],unavailableReason:null};
  const mappingRequest=()=>http.expectOne(req=>req.url===base+'/mock1/pagination-options');
  async function enableMapping():Promise<void>{
    const view=fixture.componentInstance;
    view.setPagination(true);
    const request=mappingRequest();
    expect(request.request.params.get('path')).toBe('/orders');
    expect(request.request.params.get('statusCode')).toBe('200');
    request.flush({success:true,data:mapping});
    await fixture.whenStable();fixture.detectChanges();
  }

  it('offers documented pagination fields as required choices and uses sensible defaults', async () => {
    await loadAndSelect();
    const view=fixture.componentInstance;
    view.pickOperation(view.details()!.operations![0]);
    fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    const checkbox=fixture.nativeElement.querySelector('input[name="paginate"]') as HTMLInputElement;
    checkbox.checked=true;checkbox.dispatchEvent(new Event('change',{bubbles:true}));
    fixture.detectChanges();
    const button=fixture.nativeElement.querySelector('form button[type="submit"]') as HTMLButtonElement;
    expect(button.disabled).toBeTrue();
    mappingRequest().flush({success:true,data:mapping});
    await fixture.whenStable();fixture.detectChanges();
    for(const name of ['items','pageParameter','sizeParameter']){
      const field=fixture.nativeElement.querySelector('p-dropdown[name="'+name+'"]') as HTMLElement;
      expect(field.getAttribute('aria-required')).toBe('true');
      expect(field.closest('label')?.querySelector('.required-marker')?.textContent).toBe('*');
    }
    expect(view.pagination.items).toBe('/items');
    expect(view.pagination.pageParameter).toBe('pageNumber');
    expect(view.pagination.sizeParameter).toBe('pageSize');
    expect(view.paginationQueryChoices('pageSize','page').find(option=>option.value==='pageSize')?.disabled).toBeTrue();
    expect(view.paginationQueryChoices('pageSize','page').find(option=>option.value==='pageNumber')?.disabled).toBeFalse();
    expect(view.pagination.totalCount).toBe('/totalCount');
    view.pagination.pageSize='/data/pageSize';
    fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    expect(button.disabled).toBeFalse();
    button.click();
    const req=http.expectOne(base+'/mock1/scenario');
    expect(req.request.body.scenario.pagination).toEqual(jasmine.objectContaining({
      items:'/items',pageParameter:'pageNumber',sizeParameter:'pageSize',totalCount:'/totalCount',pageSize:'/data/pageSize',
      totalRecords:30,defaultPage:1,defaultPageSize:10
    }));
    req.flush({success:true});
    await fixture.whenStable();
  });

  it('blocks unsupported pagination before any save and lets the user turn it off',async()=>{
    await loadAndSelect();
    const view=fixture.componentInstance;view.pickOperation(view.details()!.operations![0]);
    fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    const checkbox=fixture.nativeElement.querySelector('input[name="paginate"]') as HTMLInputElement;
    checkbox.checked=true;checkbox.dispatchEvent(new Event('change',{bubbles:true}));fixture.detectChanges();
    mappingRequest().flush({success:true,data:{...mapping,queryParameters:[],listFields:[],unavailableReason:'query-parameters-required'}});
    await fixture.whenStable();fixture.detectChanges();
    expect(view.paginationMessage()).toBe('paginationMissingParameters');
    expect(fixture.nativeElement.textContent).toContain('fewer than two documented query parameters');
    expect(fixture.nativeElement.querySelector('p-dropdown[name="items"]')).toBeNull();
    expect(view.validScenario()).toBeFalse();await view.saveScenario();
    http.expectNone(base+'/mock1/scenario');
    view.setPagination(false);fixture.detectChanges();
    expect(view.validScenario()).toBeTrue();
  });

  it('names invalid pagination fields and rejects guessed or duplicate query names', async () => {
    await loadAndSelect();
    const view=fixture.componentInstance;view.pickOperation(view.details()!.operations![0]);
    await enableMapping();
    view.pagination.items='data/items';
    view.pagination.pageParameter='pageNumber';view.pagination.sizeParameter='pageNumber';
    view.pagination.defaultPageSize=0;
    expect(view.scenarioIssues().map(issue=>issue.field)).toEqual(['items','sizeParameter','defaultPageSize']);
    view.pagination.sizeParameter='10';
    expect(view.scenarioIssues().some(issue=>issue.field==='sizeParameter')).toBeTrue();
    await view.saveScenario();http.expectNone(base+'/mock1/scenario');
  });

  it('explains a contract rejection if definitions change after the choices loaded', async () => {
    await loadAndSelect();
    const view=fixture.componentInstance;view.pickOperation(view.details()!.operations![0]);
    await enableMapping();
    const pending=view.saveScenario();
    http.expectOne(base+'/mock1/scenario').flush({success:false,message:'The scenario is not compatible with the contract: Page and size mappings must refer to distinct documented query parameters.'},{status:400,statusText:'Bad request'});
    await pending;fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Enter names like pageNumber and pageSize, not 1 and 10.');
    expect(view.pagination.sizeParameter).toBe('pageSize');expect(view.error()).toBeNull();
  });

  it('cancels pagination metadata on organization switch',async()=>{
    await loadAndSelect();
    const view=fixture.componentInstance;view.pickOperation(view.details()!.operations![0]);
    view.setPagination(true);const request=mappingRequest();
    org='tenant-2';scope.next();
    expect(request.cancelled).toBeTrue();
    expect(view.paginationOptions()).toBeNull();
    expect(view.scenario).toBeNull();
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
    expect(view.environments()).toEqual([]);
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
    view.contractMode = 'file';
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
    expect(req.request.body.get('systemId')).toBeNull();
    expect(req.request.body.get('document').name).toBe('orders.json');
    req.flush({success: true, data: sample});
    await pending;
    http.expectNone(base + '/mock1');
    expect(view.details()?.name).toBe('Orders QA');
  });


  it('creates an authenticated endpoint directly with zero catalogue dependencies', async () => {
    fixture.detectChanges();
    flushList(http, []);
    await fixture.whenStable();
    const view = fixture.componentInstance;
    view.toggleCreate(); view.newName = 'Direct contract';
    view.draft.method = 'POST'; view.draft.path = '/orders/{id}';
    view.visual.parameters.push({key:'id',location:'path',required:true,type:'integer',value:''});
    view.visual.requestBody=true; view.visual.body=[newField('name')];
    view.draft.responseStatus=201; view.visual.shape='object';
    view.draft.auth = 'bearer';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[name="newSystem"]')).toBeNull();
    expect(view.validCreate()).toBeTrue();
    const pending = view.create();
    const req = http.expectOne(base);
    expect(req.request.body.get('systemId')).toBeNull();
    const generated = JSON.parse(await (req.request.body.get('document') as File).text());
    const op = generated.paths['/orders/{id}'].post;
    expect(op.parameters[0].name).toBe('id');
    expect(op.requestBody.content['application/json'].schema.required).toEqual(['name']);
    expect(op.responses['201'].content['application/json'].schema.type).toBe('object');
    expect(op.security).toEqual([{MockAuth: []}]);
    req.flush({success: true, data: sample});
    await pending;
    expect(view.details()?.name).toBe(sample.name);
  });

  it('allows explicit public creation and activation in one flow and exposes full URL', async () => {
    fixture.detectChanges(); flushList(http, []); await fixture.whenStable();
    const view = fixture.componentInstance;
    view.newName = 'Quick mock'; view.quickActivate = true;
    const pending = view.create();
    http.expectOne(base).flush({success:true,data:sample});
    await Promise.resolve(); await Promise.resolve();
    const activation = http.expectOne(base + '/mock1/activation');
    expect(activation.request.body).toEqual({enabled:true,allowAnonymous:true,allowedOrigins:[]});
    activation.flush({success:true,data:{...sample,isEnabled:true,baseUrl:'https://api.example.test/mock/mock1'}});
    await pending;
    expect(view.endpointUrl(sample.operations![0])).toBe('https://api.example.test/mock/mock1/orders');
  });

  it('creates typed visual parameters and nested bodies with generated list settings before activation', async () => {
    fixture.detectChanges(); flushList(http, []); await fixture.whenStable();
    const view = fixture.componentInstance;
    view.toggleCreate(); view.newName='Visual orders'; view.draft.path='/orders/{id}'; view.draft.method='POST';
    view.visual.parameters.push({key:'id',location:'path',type:'integer',value:'3',required:false});
    view.visual.requestBody=true;
    view.visual.body.push({...newField('customer','object'),children:[{...newField('active','boolean'),value:'true'}]});
    view.visual.shape='list'; view.visual.count=20; view.visual.delay=1000;
    view.visual.response=[newField('id','integer'),{...newField('label'),value:'test'}];
    view.quickActivate=true;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Add parameter');
    expect(view.validCreate()).toBeTrue();
    const pending=view.create();
    const request=http.expectOne(base);
    const contract=JSON.parse(await (request.request.body.get('document') as File).text());
    const op=contract.paths['/orders/{id}'].post;
    expect(op.parameters).toEqual([{name:'id',in:'path',required:true,schema:{type:'integer'},example:3}]);
    expect(op.requestBody.content['application/json'].schema.properties.customer.properties.active).toEqual({type:'boolean',example:true});
    expect(op.responses['200'].content['application/json'].schema).toEqual({type:'array',items:{type:'object',properties:{id:{type:'integer'},label:{type:'string',const:'test'}},required:['id','label']}});
    const current={...sample,operations:[{...sample.operations![0],method:'POST',path:'/orders/{id}'}]};
    request.flush({success:true,data:current});
    await Promise.resolve(); await Promise.resolve();
    http.expectNone(base+'/mock1/activation');
    const scenario=http.expectOne(base+'/mock1/scenario');
    expect(scenario.request.body.scenario).toEqual({statusCode:200,source:'Generated',delayMilliseconds:1000,arrayItems:20});
    scenario.flush({success:true,data:current});
    await Promise.resolve(); await Promise.resolve();
    http.expectOne(base+'/mock1/activation').flush({success:true,data:{...current,isEnabled:true,baseUrl:'https://api.example.test/mock/mock1'}});
    await pending;
    expect(view.details()?.isEnabled).toBeTrue();
  });

  it('creates documented pagination and does not activate when response settings fail', async () => {
    fixture.detectChanges(); flushList(http, []); await fixture.whenStable();
    const view=fixture.componentInstance;
    view.newName='Page orders'; view.draft.path='/orders'; view.quickActivate=true;
    view.visual.shape='paginated'; view.visual.count=75; view.visual.pageSize=15;
    view.visual.itemsKey='records'; view.visual.pageParameter='p'; view.visual.sizeParameter='size';
    const pending=view.create();
    const request=http.expectOne(base);
    const contract=JSON.parse(await (request.request.body.get('document') as File).text());
    const op=contract.paths['/orders'].get;
    expect(op.parameters.map((p:any)=>p.name)).toEqual(['p','size']);
    expect(op.responses['200'].content['application/json'].schema.properties.records.type).toBe('array');
    request.flush({success:true,data:sample});
    await Promise.resolve(); await Promise.resolve();
    const scenario=http.expectOne(base+'/mock1/scenario');
    expect(scenario.request.body.scenario.pagination).toEqual(jasmine.objectContaining({items:'/records',totalRecords:75,defaultPageSize:15,pageParameter:'p',sizeParameter:'size'}));
    scenario.flush({success:false});
    await pending;
    http.expectNone(base+'/mock1/activation');
    http.expectNone(req=>req.url===base+'/mock1/pagination-options');
    expect(view.error()).toBe('initialScenarioError');
    expect(view.independentScenario).toBeTrue();
    expect(view.scenarioVisual.count).toBe(75);
  });

  it('rejects duplicate keys, bad typed values and duplicate pagination mappings', async () => {
    fixture.detectChanges(); flushList(http, []); await fixture.whenStable();
    const view=fixture.componentInstance; view.newName='Invalid contract';
    view.visual.response=[newField('id'),newField('id')];
    expect(view.validCreate()).toBeFalse();
    view.visual.response=[{...newField('id','integer'),value:'abc'}];
    expect(view.validCreate()).toBeFalse();
    view.visual.response=[newField('id','integer')]; view.visual.shape='paginated'; view.visual.itemsKey='totalCount';
    expect(view.validCreate()).toBeFalse();
    view.visual.itemsKey='items'; expect(view.validCreate()).toBeTrue();
  });

  it('builds multiple manual response contracts and saves each named scenario before activation', async () => {
    fixture.detectChanges(); flushList(http, []); await fixture.whenStable();
    const view=fixture.componentInstance;
    view.toggleCreate(); view.newName='Users'; view.draft.path='/users'; view.quickActivate=true;
    view.visual.shape='paginated'; view.visual.count=100; view.visual.pageSize=20;
    view.primaryScenarioName='Success';
    view.addResponse(); view.selectedResponseStatus=404; view.selectedScenarioName='Not found';
    view.responseEditor.response=[{...newField('message'),value:'User not found'}];
    view.responseEditor.requestBody=true;view.responseEditor.body=[newField('missingId','integer')];
    view.addResponse(); view.selectedResponseStatus=500; view.selectedScenarioName='Server error';
    view.responseEditor.response=[{...newField('error'),value:'Server unavailable'}]; view.responseEditor.delay=5000;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Add scenario');
    expect(view.validCreate()).toBeTrue();
    const pending=view.create();
    const request=http.expectOne(base);
    const contract=JSON.parse(await (request.request.body.get('document') as File).text());
    const op=contract.paths['/users'].get;
    expect(Object.keys(op.responses)).toEqual(['200','404','500']);
    expect(op.responses['200'].content['application/json'].schema.properties.items.type).toBe('array');
    expect(op.responses['404'].content['application/json'].schema.properties.message.const).toBe('User not found');
    expect(op.responses['500'].content['application/json'].schema.properties.error.const).toBe('Server unavailable');
    expect(op.parameters.map((p:any)=>p.name)).toEqual(['page','pageSize']);
    const current={...sample,operations:[{...sample.operations![0],path:'/users',documentedStatuses:['200','404','500']}]};
    request.flush({success:true,data:current});
    await Promise.resolve(); await Promise.resolve();
    const success=http.expectOne(base+'/mock1/scenario');
    expect(success.request.body).toEqual(jasmine.objectContaining({name:'Success',activate:true,scenario:jasmine.objectContaining({statusCode:200,pagination:jasmine.objectContaining({totalRecords:100,defaultPageSize:20})})}));
    success.flush({success:true,data:current});
    await Promise.resolve(); await Promise.resolve();
    const notFound=http.expectOne(base+'/mock1/scenario');
    expect(notFound.request.body).toEqual(jasmine.objectContaining({name:'Not found',activate:false,scenario:jasmine.objectContaining({statusCode:404,delayMilliseconds:0})}));
    expect(notFound.request.body.contract.requestBody.content['application/json'].schema.required).toEqual(['missingId']);
    expect(notFound.request.body.contract.responses['200']).toBeUndefined();
    expect(notFound.request.body.contract.parameters).toEqual([]);
    notFound.flush({success:true,data:current});
    await Promise.resolve(); await Promise.resolve();
    const serverError=http.expectOne(base+'/mock1/scenario');
    expect(serverError.request.body).toEqual(jasmine.objectContaining({name:'Server error',activate:false,scenario:jasmine.objectContaining({statusCode:500,delayMilliseconds:5000})}));
    http.expectNone(base+'/mock1/activation');
    serverError.flush({success:true,data:current});
    await Promise.resolve(); await Promise.resolve();
    http.expectOne(base+'/mock1/activation').flush({success:true,data:{...current,isEnabled:true,baseUrl:'https://api.example.test/mock/mock1'}});
    await pending;
    expect(view.details()?.isEnabled).toBeTrue();
  });

  it('accepts same-status scenarios with unique names, supports bodyless responses, and leaves the primary editor intact', async () => {
    fixture.detectChanges(); flushList(http, []); await fixture.whenStable();
    const view=fixture.componentInstance; view.newName='Multiple responses'; view.primaryScenarioName='Success';
    view.addResponse(); view.selectedResponseStatus=200; expect(view.validCreate()).toBeTrue();
    view.selectedResponseStatus=204; view.selectedScenarioName='success'; expect(view.validCreate()).toBeFalse();
    view.selectedScenarioName='No content'; view.responseEditor.delay=1000; expect(view.validCreate()).toBeTrue();
    expect(view.hasResponseBody()).toBeFalse();
    const preview=JSON.parse(view.visualPreview());
    expect(preview.paths['/example'].get.responses['204'].content).toBeUndefined();
    view.removeResponse();
    expect(view.responseIndex).toBe(0); expect(view.draft.responseStatus).toBe(200);
    expect(view.visual.response.length).toBe(2);
    expect(view.validCreate()).toBeTrue();
  });

  it('does not activate a multi-response mock after a scenario save fails', async () => {
    fixture.detectChanges(); flushList(http, []); await fixture.whenStable();
    const view=fixture.componentInstance; view.newName='Failure'; view.quickActivate=true;
    view.addResponse(); view.selectedResponseStatus=500;
    const pending=view.create();
    const request=http.expectOne(base); request.flush({success:true,data:sample});
    await Promise.resolve(); await Promise.resolve();
    http.expectOne(base+'/mock1/scenario').flush({success:true,data:sample});
    await Promise.resolve(); await Promise.resolve();
    http.expectOne(base+'/mock1/scenario').flush({success:false});
    await pending;
    http.expectNone(base+'/mock1/activation');
    expect(view.error()).toBe('initialScenarioError');
    expect(view.newScenarioName).toBe('HTTP 500'); expect(view.scenario?.statusCode).toBe(500);
  });

  it('accepts pasted OpenAPI and rejects an invalid path in manual mode', async () => {
    fixture.detectChanges(); flushList(http, []); await fixture.whenStable();
    const view = fixture.componentInstance;
    view.newName = 'Pasted contract';
    view.draft.path = 'https://real.example.test/path';
    expect(view.validCreate()).toBeFalse();
    view.contractMode = 'paste';
    view.pastedContract = '{"openapi":"3.1.0","paths":{"/orders":{"get":{"responses":{"200":{"description":"OK"}}}}}}';
    expect(view.validCreate()).toBeTrue();
    const pending = view.create();
    const req = http.expectOne(base);
    expect(req.request.body.get('systemId')).toBeNull();
    expect(JSON.parse(await (req.request.body.get('document') as File).text()).paths['/orders'].get.responses['200'].description).toBe('OK');
    req.flush({success:true,data:sample}); await pending;
  });

  it('creates and reopens an independent scenario with a different request and response at the same method and status',async()=>{
    await loadAndSelect();
    const view=fixture.componentInstance;
    const op=sample.operations![0];
    const details={...sample,contractVersion:'3.1.0',operations:[op]};
    view.details.set(details);view.pickOperation(op);view.startScenario();
    expect(view.independentScenario).toBeTrue();
    view.newScenarioName='Different 200';
    view.scenarioVisual.requestBody=true;view.scenarioVisual.body=[newField('amount','integer')];
    view.scenarioVisual.response=[newField('total','integer'),{...newField('items','array'),itemType:'object',children:[newField('sku')]}];
    view.scenarioVisual.shape='list';view.scenarioVisual.count=12;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Scenario request and response');
    expect(view.validScenario()).toBeTrue();
    const save=view.saveScenario();
    const req=http.expectOne(base+'/mock1/scenario');
    const payload=req.request.body;
    expect(payload.method).toBe('GET');expect(payload.path).toBe('/orders');expect(payload.contract.security).toBeUndefined();
    expect(payload.contract.requestBody.content['application/json'].schema.required).toEqual(['amount']);
    const schema=payload.contract.responses['200'].content['application/json'].schema;
    expect(schema.type).toBe('array');
    expect(schema.items.properties.items.items.properties.sku.type).toBe('string');
    const saved={method:op.method,path:op.path,name:payload.name,isActive:false,scenario:payload.scenario,contract:payload.contract};
    req.flush({success:true,data:{...details,operations:[{...op,scenarios:[saved]}]}});
    await save;
    expect(view.independentScenario).toBeTrue();expect(view.scenarioVisual.count).toBe(12);
    expect(view.scenarioVisual.body[0].type).toBe('integer');
    view.scenarioVisual.body[0].type='number';
    const edit=view.saveScenario();
    const again=http.expectOne(base+'/mock1/scenario');
    expect(again.request.body.name).toBe('Different 200');expect(again.request.body.activate).toBeFalse();
    expect(again.request.body.contract.requestBody.content['application/json'].schema.properties.amount.type).toBe('number');
    again.flush({success:true,data:{...details,operations:[{...op,scenarios:[{...saved,contract:again.request.body.contract}]}]}});
    await edit;
  });

  it('reopens the simple base contract for visual editing without requesting a revision',async()=>{
    await loadAndSelect();
    const view=fixture.componentInstance;const op={...sample.operations![0],baseContract:{responses:{'200':{description:'Mock response',content:{'application/json':{schema:{type:'object',properties:{name:{type:'string'}},required:['name']}}}}}}};
    view.details.set({...sample,contractVersion:'3.1.0',operations:[op]});view.pickOperation(op);
    view.openIndependentScenario();
    expect(view.independentScenario).toBeTrue();
    expect(view.scenarioVisual.response[0].key).toBe('name');
    view.scenarioVisual.response[0].type='integer';
    const pending=view.saveScenario();const req=http.expectOne(base+'/mock1/scenario');
    expect(req.request.body.contract.responses['200'].content['application/json'].schema.properties.name.type).toBe('integer');
    http.expectNone(base+'/mock1/revisions');req.flush({success:true,data:{...sample,contractVersion:'3.1.0',operations:[{...op,scenarios:[{method:'GET',path:'/orders',name:'Default',isActive:true,scenario:req.request.body.scenario,contract:req.request.body.contract}]}]}});
    await pending;
  });

  it('preserves the legacy default of one generated array item when editing the base contract',async()=>{
    await loadAndSelect();
    const view=fixture.componentInstance;
    const schema={type:'array',items:{type:'object',properties:{id:{type:'integer'}},required:['id']}};
    const response={description:'OK',content:{'application/json':{schema}}};
    const op={...sample.operations![0],baseContract:{responses:{'200':response}}};
    view.details.set({...sample,contractVersion:'3.1.0',operations:[op]});view.pickOperation(op);view.openIndependentScenario();
    expect(view.independentScenario).toBeTrue();expect(view.scenarioVisual.count).toBe(1);
  });

  it('edits a named inactive scenario without replacing the active response', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    const op = sample.operations![0];
    const fast = {name: 'Fast', method: op.method, path: op.path, isActive: true,
      scenario: {statusCode: 200, source: 'Generated' as const, delayMilliseconds: 0, arrayItems: 1}};
    const slow = {...fast, name: 'Slow', isActive: false, scenario: {...fast.scenario, delayMilliseconds: 1000}};
    const details = {...sample, operations: [{...op, scenario: fast.scenario, scenarios: [fast, slow]}]};
    view.details.set(details);
    view.pickOperation(details.operations[0]);
    expect(view.editingScenario).toBe('Fast');
    view.chooseScenario('Slow');
    view.scenario!.delayMilliseconds = 2500;
    const pending = view.saveScenario();
    const req = http.expectOne(base + '/mock1/scenario');
    expect(req.request.body).toEqual(jasmine.objectContaining({name: 'Slow', activate: false}));
    req.flush({success: true, data: {...sample, operations: [{...details.operations[0], scenarios: [
      fast, {...slow, scenario: {...slow.scenario, delayMilliseconds: 2500}}
    ]}]}});
    await pending;
    expect(view.editingScenario).toBe('Slow');
    expect(view.scenario?.delayMilliseconds).toBe(2500);
    expect(view.operation()?.scenarios?.find(row => row.isActive)?.name).toBe('Fast');
  });

  it('activates another named scenario and requires confirmation before deleting it', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    const op = sample.operations![0];
    const saved = {name: 'Draft & slow', method: op.method, path: op.path, isActive: false,
      scenario: {statusCode: 200, source: 'Generated' as const, delayMilliseconds: 1500}};
    view.pickOperation({...op, scenarios: [saved]});
    view.chooseScenario(saved.name);
    const activation = view.switchScenario('activate');
    const req = http.expectOne(base + '/mock1/scenario/activate');
    expect(req.request.body).toEqual({name: saved.name, method: 'GET', path: '/orders'});
    req.flush({success: true, data: {...sample, operations: [{...op, scenario: saved.scenario, scenarios: [{...saved, isActive: true}]}]}});
    await activation;
    expect(view.namedScenario()?.isActive).toBeTrue();
    await view.switchScenario('delete');
    http.expectNone(base + '/mock1/scenario');
    view.confirmDeleteScenario = true;
    const deletion = view.switchScenario('delete');
    const deleteReq = http.expectOne(response => response.url === base + '/mock1/scenario');
    expect(deleteReq.request.method).toBe('DELETE');
    expect(deleteReq.request.params.get('name')).toBe(saved.name);
    expect(deleteReq.request.params.get('path')).toBe('/orders');
    deleteReq.flush({success: true, data: sample});
    await deletion;
    expect(view.namedScenario()).toBeUndefined();
  });


  it('always lists original and saved scenarios and switches activation without deleting either',async()=>{
    await loadAndSelect();
    const v=fixture.componentInstance,op=sample.operations![0];
    const draft={method:op.method,path:op.path,name:'Slow',isActive:false,scenario:{statusCode:200,source:'Generated' as const,delayMilliseconds:1500}};
    const env={...sample,operations:[{...op,scenarios:[draft]}]};
    v.details.set(env);v.pickOperation(env.operations[0]);fixture.detectChanges();
    const list=fixture.nativeElement.querySelector('.scenario-list') as HTMLElement;
    expect(list.querySelectorAll('.scenario-card').length).toBe(2);
    expect(list.textContent).toContain('Contract fallback');expect(list.textContent).toContain('Slow');
    const statusBadges = () => Array.from(list.querySelectorAll<HTMLElement>('.scenario-card > .scenario-http-status'));
    const inlineEndOffset = (badge: HTMLElement) => badge.parentElement!.getBoundingClientRect().right - badge.getBoundingClientRect().right;
    expect(statusBadges().length).toBe(2);
    const offsetBefore = statusBadges().map(inlineEndOffset);
    expect(offsetBefore[0]).toBeCloseTo(offsetBefore[1], 0);
    const pending=v.activateNamed('Slow');
    http.expectOne(base+'/mock1/scenario/activate').flush({success:true,data:{...env,operations:[{...op,scenario:draft.scenario,scenarios:[{...draft,isActive:true}]}]}});
    await pending;fixture.detectChanges();
    expect(list.textContent).toContain('Contract fallback');expect(list.textContent).toContain('Slow');
    statusBadges().forEach((badge, index) => expect(inlineEndOffset(badge)).toBeCloseTo(offsetBefore[index], 0));
    const fallback=v.activateFallback();const req=http.expectOne(base+'/mock1/scenario/fallback');
    expect(req.request.body).toEqual({method:'GET',path:'/orders'});
    req.flush({success:true,data:{...env,operations:[{...op,scenario:v.fallbackScenario(op),scenarios:[draft]}]}});
    await fallback;fixture.detectChanges();
    expect(list.querySelectorAll('.scenario-card').length).toBe(2);
    expect(list.textContent).toContain('Contract fallback');expect(list.textContent).toContain('Slow');
  });

  it('infers a literal nested glossary response rather than using the old id/name schema; request is unchanged',async()=>{
    await loadAndSelect();
    const v=fixture.componentInstance,op=sample.operations![0];
    const baseContract={parameters:[{name:'q',in:'query',required:true,schema:{type:'string'}}],responses:{'200':{description:'old response',content:{'application/json':{schema:{type:'object',properties:{id:{type:'integer'},name:{type:'string'}},required:['id','name']}}}}}};
    const env={...sample,contractVersion:'3.1.0',operations:[{...op,baseContract}]};
    v.details.set(env);v.pickOperation(env.operations[0]);
    const json="{\n    \"glossary\": {\n        \"title\": \"example glossary\",\n        \"GlossDiv\": {\n            \"title\": \"S\",\n            \"GlossList\": {\n                \"GlossEntry\": {\n                    \"ID\": \"SGML\",\n                    \"SortAs\": \"SGML\",\n                    \"GlossTerm\": \"Standard Generalized Markup Language\",\n                    \"Acronym\": \"SGML\",\n                    \"Abbrev\": \"ISO 8879:1986\",\n                    \"GlossDef\": {\n                        \"para\": \"A meta-markup language, used to create markup languages such as DocBook.\",\n                        \"GlossSeeAlso\": [\"GML\", \"XML\"]\n                    },\n                    \"GlossSee\": \"markup\"\n                }\n            }\n        }\n    }\n}";
    v.scenario!.source='CustomJson';v.scenario!.customJson=json;
    fixture.detectChanges();expect(v.validScenario()).toBeTrue();
    const pending=v.saveScenario();const req=http.expectOne(base+'/mock1/scenario');
    const payload=req.request.body;
    expect(payload.scenario.customJson).toBe(json);expect(payload.scenario.source).toBe('CustomJson');
    expect(payload.contract.parameters).toEqual(baseContract.parameters);
    const schema=payload.contract.responses['200'].content['application/json'].schema;
    expect(schema.properties.id).toBeUndefined();
    expect(schema.properties.glossary.properties.GlossDiv.properties.GlossList.properties.GlossEntry.properties.GlossDef.properties.GlossSeeAlso.items.type).toBe('string');
    const saved={method:op.method,path:op.path,name:'Default',isActive:true,scenario:payload.scenario,contract:payload.contract};
    req.flush({success:true,data:{...env,operations:[{...op,baseContract,scenario:saved.scenario,scenarios:[saved]}]}});
    await pending;fixture.detectChanges();
    expect(v.namedScenario()?.name).toBe('Default');expect(v.scenario?.customJson).toBe(json);
    v.duplicateScenario();expect(v.newScenario).toBeTrue();expect(v.newScenarioName).toBe('Default copy');
    const copied=v.saveScenario(),copy=http.expectOne(base+'/mock1/scenario');
    expect(copy.request.body.activate).toBeFalse();expect(copy.request.body.scenario.customJson).toBe(json);
    copy.flush({success:true,data:{...env,operations:[{...op,baseContract,scenario:saved.scenario,scenarios:[saved,{...saved,name:'Default copy',isActive:false}]}]}});
    await copied;expect(v.operation()?.scenarios?.length).toBe(2);expect(v.operation()?.scenarios?.find(s=>s.isActive)?.name).toBe('Default');
  });

  it('loads revisions on demand and only switches a confirmed revision', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    http.expectNone(base + '/mock1/revisions');
    const loading = view.openPanel('revisions');
    http.expectOne(base + '/mock1/revisions').flush({success: true, data: [
      {revision: 1, operationCount: 1, createdAtUtc: '2026-12-22T08:00:00Z'},
      {revision: 2, operationCount: 2, createdAtUtc: '2026-12-22T08:30:00Z'}
    ]});
    await loading;
    await view.selectRevision();
    http.expectNone(base + '/mock1/revisions/2/select');
    view.selectedRevision = 2;
    const selecting = view.selectRevision();
    const req = http.expectOne(base + '/mock1/revisions/2/select');
    expect(req.request.method).toBe('PUT');
    req.flush({success: true, data: {...sample, revision: 2, isEnabled: false, baseUrl: null}});
    await selecting;
    expect(view.details()?.revision).toBe(2);
    expect(view.details()?.isEnabled).toBeFalse();
    expect(view.selectedRevision).toBeNull();
  });

  it('uploads a contract revision after confirmation and shows the server-selected revision', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    const file = new File(['{"openapi":"3.1.0","paths":{}}'], 'revision.json', {type: 'application/json'});
    await view.selectFile({target: {files: [file]}} as unknown as Event, true);
    expect(view.revisionFileName()).toBe('revision.json');
    await view.saveRevision();
    http.expectNone(base + '/mock1/revisions');
    view.confirmRevisionUpload = true;
    const upload = view.saveRevision();
    const req = http.expectOne(base + '/mock1/revisions');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.get('document').name).toBe('revision.json');
    req.flush({success: true, data: {...sample, revision: 2, isEnabled: false, baseUrl: null}});
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    http.expectOne(base + '/mock1/revisions').flush({success: true, data: [
      {revision: 2, operationCount: 2, createdAtUtc: '2026-12-22T08:30:00Z'}
    ]});
    await upload;
    expect(view.revisions()[0].revision).toBe(2);
    expect(view.details()?.revision).toBe(2);
    expect(view.revisionFileName()).toBe('');
  });

  it('has opt-in metadata logs and quota usage and clears both at the organization boundary', async () => {
    await loadAndSelect();
    const view = fixture.componentInstance;
    const logs = view.openPanel('logs');
    http.expectOne(base + '/mock1/logs').flush({success: true, data: [
      {method: 'GET', pathTemplate: '/orders/{id}', statusCode: 200, durationMilliseconds: 4,
        validationIssueCount: 0, occurredAtUtc: '2026-12-22T08:00:00Z'}
    ]});
    await logs;
    const quota = view.toggleUsage();
    http.expectOne(base + '/usage').flush({success: true, data: {
      featureEnabled: true, limit: 100, reserved: 8, remaining: 92, resetsAtUtc: '2026-12-23T00:00:00Z'
    }});
    await quota;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('/orders/{id}');
    expect(view.usage()?.remaining).toBe(92);
    org = 'tenant-2'; scope.next();
    expect(view.logs()).toEqual([]);
    expect(view.revisions()).toEqual([]);
    expect(view.usage()).toBeNull();
  });

});