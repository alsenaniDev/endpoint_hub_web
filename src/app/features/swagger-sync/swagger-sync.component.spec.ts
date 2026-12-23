import { HttpErrorResponse } from '@angular/common/http';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { ApiResponse, EnvironmentSyncStatus, SwaggerSourceDto, SwaggerBatchStatus, SwaggerBatchState } from '../../core/models/models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ExportDocService } from '../../core/services/export-doc.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { TranslateService } from '../../core/services/translate.service';
import { SwaggerSyncComponent } from './swagger-sync.component';

const sourceA: EnvironmentSyncStatus = {
  environmentId: 'env-a', environmentName: 'Production [v1]', systemName: 'Identity API',
  swaggerSourceId: 'source-a', swaggerUrl: 'https://example.invalid/private.json',
  lastStatus: 'Success', totalEndpoints: 1, lastSyncedAt: '2026-10-01T10:00:00Z'
};
const sourceB: EnvironmentSyncStatus = {
  ...sourceA, swaggerSourceId: 'source-b', environmentName: 'Production [v2]', lastStatus: 'Partial'
};
const metadata: SwaggerSourceDto = {
  id: 'source-a', environmentId: 'env-a', label: 'Identity v1', url: sourceA.swaggerUrl!,
  baseUrl: 'https://example.invalid/private', isActive: true, createdAt: '2026-10-01T10:00:00Z'
};

describe('Swagger source documentation workspace', () => {
  let api: jasmine.SpyObj<ApiService>;
  let permissions: Set<string>;
  let structural: ReturnType<typeof signal<boolean>>;
  let requireMutation: jasmine.Spy;
  let activeOrganization: ReturnType<typeof signal<{id: string; name: string}>>;
  let scopeChanges: Subject<void>;
  let organizationChanges: Subject<void>;

  beforeEach(async () => {
    permissions = new Set(['swaggersync.view', 'environments.view', 'endpoints.view']);
    structural = signal(false);
    activeOrganization = signal({ id: 'org-a', name: 'Active organization' });
    scopeChanges = new Subject<void>();
    organizationChanges = new Subject<void>();
    requireMutation = jasmine.createSpy().and.callFake((key: string) => !structural() && permissions.has(key));
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getAllSyncStatus', 'getSwaggerSources', 'getEndpoints', 'getEndpoint', 'getEnvironments',
      'getSyncSchedule', 'updateSyncSchedule', 'triggerAllSync', 'getRunAllSyncStatus', 'syncSwagger', 'getSyncLogs',
      'getOpenApiIngestCredentials', 'syncReviewedSwagger', 'pauseSwaggerUrlSource', 'deleteSwaggerSource'
    ]);
    api.getAllSyncStatus.and.returnValue(of({ success: true, data: [sourceA, sourceB] }));
    api.getOpenApiIngestCredentials.and.returnValue(of({ success: true, data: [] }));
    api.getSwaggerSources.and.returnValue(of({ success: true, data: [metadata, { ...metadata, id: 'source-b', label: 'Identity v2' }] }));
    const endpoint = {
      id: 'endpoint-a', path: '/auth/token', method: 'POST' as const, tag: 'Auth',
      summary: 'Sensitive summary', description: 'Sensitive description', systemId: 'system-a', systemName: 'Identity API',
      environmentId: 'env-a', environmentName: 'Production', teamId: 'team-a', teamName: 'Platform',
      isDeprecated: false, changeStatus: 'Unchanged' as const, isFavorite: false, isShared: false, isNew: false
    };
    api.getEndpoints.and.returnValue(of({ success: true, data: {
      items: [endpoint], totalCount: 1, pageNumber: 1, pageSize: 500, totalPages: 1,
      hasNextPage: false, hasPreviousPage: false
    } }));
    api.getEndpoint.and.returnValue(of({ success: true, data: {
      ...endpoint, baseUrl: metadata.baseUrl, parameters: [], headers: [], requestBodies: [], responses: []
    } }));
    api.getSyncSchedule.and.returnValue(of({ success: true, data: { isEnabled: false, cronExpression: '0 2 * * *', label: 'Daily' } }));
    api.updateSyncSchedule.and.returnValue(of({ success: true, data: { isEnabled: true, cronExpression: '0 2 * * *', label: 'Daily' } }));
    api.triggerAllSync.and.returnValue(of({ success: true, data: 'batch-test-id' }));
    api.getRunAllSyncStatus.and.returnValue(of({ success: true, data: { state: 'completed', terminal: true } }));
    api.getSyncLogs.and.returnValue(of({ success: true, data: {
      items: [], totalCount: 0, pageNumber: 1, pageSize: 20, totalPages: 0, hasNextPage: false, hasPreviousPage: false
    } }));
    api.syncSwagger.and.returnValue(of({ success: true, data: {
      syncLogId: 'log', status: 'Success', totalEndpoints: 1, newEndpoints: 0, modifiedEndpoints: 0, deletedEndpoints: 0,
      syncedAt: '2026-10-01T10:00:00Z'
    } }));
    await TestBed.configureTestingModule({
      imports: [SwaggerSyncComponent, HttpClientTestingModule],
      providers: [
        provideRouter([
          { path: 'workbench/swagger', component: SwaggerSyncComponent },
          { path: 'swagger-sync', component: SwaggerSyncComponent }
        ]), provideNoopAnimations(),
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { hasPermission: (key: string) => permissions.has(key) } },
        { provide: OrganizationContextService, useValue: {
          structuralOnly: structural, canMutate: () => !structural(),
          canAccessSensitiveContent: () => !structural(), hasPermission: (key: string) => permissions.has(key),
          activeOrganization, scopeChanges$: scopeChanges, changes$: organizationChanges,
          membership: signal(null), requireMutation
        } },
        { provide: ExportDocService, useValue: { export: jasmine.createSpy() } },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();
  });

  async function render(url = '/workbench/swagger') {
    const harness = await RouterTestingHarness.create(url);
    harness.detectChanges();
    return { harness, element: harness.routeNativeElement!,
      component: harness.routeDebugElement!.componentInstance as SwaggerSyncComponent };
  }

  it('replaces the legacy status table with source navigation and source status without duplicating endpoint browsing', async () => {
    const { element } = await render();
    expect(element.querySelector('.page-header, .status-table')).toBeNull();
    expect(element.querySelector('.api-source-navigation')).not.toBeNull();
    expect(element.querySelector('app-endpoint-list')).toBeNull();
    expect(element.querySelector('.api-metadata-layout')).not.toBeNull();
    expect(element.querySelectorAll('.api-source-row').length).toBe(2);
    expect(element.textContent).toContain('Active organization');
    expect(api.getEndpoints).not.toHaveBeenCalled();
    expect(api.getEnvironments).not.toHaveBeenCalled();
    expect(element.querySelector('app-endpoint-runner')).toBeNull();
  });

  it('aligns workspace and source actions at the logical trailing edge in LTR and RTL', async () => {
    permissions.add('environments.manage');
    permissions.add('swaggersync.run');
    permissions.add('swaggersync.manageschedule');
    const { element } = await render();
    const page = element.querySelector<HTMLElement>('.swagger-workspace')!;
    page.style.width = '1100px';
    const assertEdge = (parentSelector:string, actionsSelector:string, direction:'ltr'|'rtl') => {
      const parent=page.querySelector<HTMLElement>(parentSelector)!;
      const actions=parent.querySelector<HTMLElement>(actionsSelector)!;
      const parentRect=parent.getBoundingClientRect();
      const actionRects=Array.from(actions.querySelectorAll<HTMLElement>('.api-button')).map(button=>button.getBoundingClientRect());
      expect(actionRects.length).toBeGreaterThan(0);
      const edge=direction==='ltr'?Math.max(...actionRects.map(rect=>rect.right)):Math.min(...actionRects.map(rect=>rect.left));
      expect(Math.abs(edge-(direction==='ltr'?parentRect.right:parentRect.left))).withContext(parentSelector+' '+direction).toBeLessThan(2);
    };
    for(const direction of ['ltr','rtl'] as const) {
      page.dir=direction;
      assertEdge('.api-workspace-header','.api-header-actions',direction);
      assertEdge('.api-source-title','.api-source-actions',direction);
    }
    page.style.width='360px';
    for(const direction of ['ltr','rtl'] as const) {
      page.dir=direction;
      assertEdge('.api-workspace-header','.api-header-actions',direction);
      assertEdge('.api-source-title','.api-source-actions',direction);
    }
  });

  it('renders each visible Workbench Swagger action with one semantic icon', async () => {
    permissions.add('swaggersync.run');
    permissions.add('swaggersync.manageschedule');
    const { element } = await render();
    const actions = Array.from(element.querySelectorAll<HTMLButtonElement>('.api-header-actions .api-button, .api-source-title .api-button'));
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) {
      expect(action.querySelectorAll('i.pi').length)
        .withContext(`duplicate icon in ${action.textContent?.trim()}`)
        .toBeLessThanOrEqual(1);
    }
  });

  it('keeps source creation out of the selected source workspace and opens it only from Add source', async () => {
    permissions.add('environments.manage');
    api.getEnvironments.and.returnValue(of({success:true,data:{items:[{
      id:'env-a',name:'Production',systemName:'Identity API',systemId:'sys',isActive:true,baseUrl:'',
      endpointCount:1,environmentType:'Development',createdAt:''
    }],totalCount:1,pageNumber:1,pageSize:20,totalPages:1,hasNextPage:false,hasPreviousPage:false}}));
    const { element, harness, component } = await render();
    expect(element.querySelector('app-openapi-intake-panel')).toBeNull();
    expect(api.getOpenApiIngestCredentials).not.toHaveBeenCalled();
    element.querySelector<HTMLButtonElement>('[data-add-openapi]')!.click();
    harness.detectChanges();
    expect(component.intakeEnvironmentId()).toBe('env-a');
    expect(element.querySelectorAll('app-side-drawer app-openapi-intake-panel').length).toBe(1);
    expect(element.querySelectorAll('.intake-methods button').length).toBe(3);
    expect(element.querySelector('.api-source-context app-openapi-intake-panel')).toBeNull();
  });

  it('opens selected source management without creation controls and confirms a scoped delete', async () => {
    permissions.add('environments.manage');
    api.deleteSwaggerSource.and.returnValue(of({success:true,data:true}));
    const { element, harness } = await render();
    element.querySelector<HTMLButtonElement>('[data-manage-openapi]')!.click();
    harness.detectChanges();
    const drawer = element.querySelector('app-side-drawer')!;
    expect(drawer.textContent).toContain('Identity v1');
    expect(drawer.querySelector('.intake-methods')).toBeNull();
    expect(drawer.querySelector('a')?.getAttribute('href')).toContain('configureSwagger=env-a');
    expect(api.deleteSwaggerSource).not.toHaveBeenCalled();
    drawer.querySelector<HTMLButtonElement>('[data-delete-source]')!.click();
    harness.detectChanges();
    expect(api.deleteSwaggerSource).not.toHaveBeenCalled();
    drawer.querySelector<HTMLButtonElement>('[data-confirm-delete-source]')!.click();
    expect(api.deleteSwaggerSource).toHaveBeenCalledOnceWith('env-a','source-a');
  });

  it('reuses the manual file panel only to replace the selected named source', async () => {
    permissions.add('environments.manage');
    api.getAllSyncStatus.and.returnValue(of({success:true,data:[{...sourceA,swaggerUrl:'manual-upload://demo'}]}));
    api.getSwaggerSources.and.returnValue(of({success:true,data:[{...metadata,kind:'ManualUpload',url:'manual-upload://demo'}]}));
    const { element, harness } = await render();
    element.querySelector<HTMLButtonElement>('[data-manage-openapi]')!.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const drawer = element.querySelector('app-side-drawer')!;
    expect(drawer.querySelector('.intake-methods')).toBeNull();
    expect(drawer.textContent).toContain('swaggerWorkspace.reuploadSource');
    const name = drawer.querySelector<HTMLInputElement>('app-openapi-intake-panel input[maxlength="100"]')!;
    expect(name.disabled).toBeTrue();
    expect(name.value).toBe('Identity v1');
  });


  it('opens the intake on an active environment before any sources exist, including paged results', async () => {
    permissions.add('environments.manage');
    api.getAllSyncStatus.and.returnValue(of({ success: true, data: [] }));
    const target = {id:'new-env', name:'QC', systemId:'sys', systemName:'Demo API', isActive:true,
      baseUrl:'', endpointCount:0, environmentType:'Development' as const, createdAt:''};
    api.getEnvironments.and.returnValues(
      of({success:true,data:{items:[{...target,id:'inactive',isActive:false}],totalCount:2,pageNumber:1,pageSize:1,totalPages:2,hasNextPage:true,hasPreviousPage:false}}),
      of({success:true,data:{items:[target],totalCount:2,pageNumber:2,pageSize:1,totalPages:2,hasNextPage:false,hasPreviousPage:true}}));
    const {element, component, harness} = await render();
    element.querySelector<HTMLButtonElement>('[data-add-openapi]')!.click();
    harness.detectChanges();
    expect(api.getEnvironments).toHaveBeenCalledWith(undefined, 2);
    expect(component.intakeEnvironments()).toEqual([{ id:'new-env', label:'Demo API / QC' }]);
    const drawer = element.querySelector('app-side-drawer')!;
    expect(drawer.querySelector('select')).toBeNull();
    drawer.querySelector<HTMLElement>('.p-dropdown')!.click();
    harness.detectChanges();
    const choices = Array.from(drawer.querySelectorAll<HTMLElement>('.p-dropdown-item'));
    expect(choices.map(choice => choice.textContent?.trim())).toEqual(['Demo API / QC']);
    choices[0].click();
    harness.detectChanges();
    expect(component.intakeEnvironmentId()).toBe('new-env');

    const intake = drawer.querySelector('app-openapi-intake-panel')!;
    intake.querySelector<HTMLButtonElement>('.intake-methods button:nth-child(2)')!.click();
    harness.detectChanges();
    const urlPanel = intake.querySelector('.intake-option:not([hidden])')!;
    expect(urlPanel.textContent).toContain('openApiImport.url.configureSource');
    expect(urlPanel.querySelector('app-swagger-domain-proof')).toBeNull();
    expect(urlPanel.textContent).toContain('openApiImport.url.privateAlternative');
    expect(urlPanel.querySelector('a')?.getAttribute('href')).toContain('configureSwagger=new-env');
  });

  it('shows the exact chosen URL and sends no request before confirmation, then targets only that source', async () => {
    permissions.add('swaggersync.run');
    api.syncReviewedSwagger.and.returnValue(of({success:false,message:'swaggerWorkspace.reviewedSourceChanged'}));
    const {element, harness} = await render();
    const sync = Array.from(element.querySelectorAll<HTMLButtonElement>('.api-source-title button'))
      .find(button => button.textContent?.includes('swaggerWorkspace.syncThisSource'))!;
    sync.click();
    harness.detectChanges();
    const drawer = element.querySelector('app-side-drawer .swagger-reviewed-url')!;
    expect(drawer.textContent).toContain(sourceA.swaggerUrl);
    expect(api.syncReviewedSwagger).not.toHaveBeenCalled();
    element.querySelector<HTMLButtonElement>('[data-confirm-swagger-action]')!.click();
    harness.detectChanges();
    expect(api.syncReviewedSwagger).toHaveBeenCalledOnceWith(sourceA.environmentId, sourceA.swaggerSourceId, sourceA.swaggerUrl!);
    expect(api.syncSwagger).not.toHaveBeenCalled();
    expect(element.textContent).toContain('swaggerWorkspace.reviewedSourceChanged');
  });

  it('pauses only the reviewed URL source after confirmation and keeps cancellation read-only', async () => {
    permissions.add('environments.manage');
    api.pauseSwaggerUrlSource.and.returnValue(of({success:true,data:true}));
    const {element, harness, component} = await render();
    element.querySelector<HTMLButtonElement>('[data-pause-swagger-source]')!.click();
    harness.detectChanges();
    expect(element.querySelector('.swagger-reviewed-url')?.textContent).toContain(sourceA.swaggerUrl);
    expect(api.pauseSwaggerUrlSource).not.toHaveBeenCalled();
    component.closeUrlAction();
    expect(api.pauseSwaggerUrlSource).not.toHaveBeenCalled();
    component.openUrlAction(sourceA, 'pause');
    component.confirmUrlAction();
    expect(api.pauseSwaggerUrlSource).toHaveBeenCalledOnceWith(sourceA.environmentId, sourceA.swaggerSourceId!, sourceA.swaggerUrl!);
    expect(component.urlActionNotice()).toBe('swaggerWorkspace.sourcePaused');
  });

  it('does not queue URL synchronization for file and CI sources and explains why', async () => {
    permissions.add('swaggersync.run');
    api.getAllSyncStatus.and.returnValue(of({success:true,data:[{...sourceA,swaggerUrl:'manual-upload://demo'},{...sourceB,swaggerUrl:'ci-push://demo'}]}));
    const { component, element } = await render();
    component.runNow();
    expect(component.actionError()).toBe('swaggerWorkspace.noUrlSourcesToRun');
    expect(element.textContent).toContain('swaggerWorkspace.noUrlSourcesToRun');
    expect(api.triggerAllSync).not.toHaveBeenCalled();
  });

  it('shows the subscription reason when the run-all API returns HTTP 200 with a business error', async () => {
    permissions.add('swaggersync.run');
    api.triggerAllSync.and.returnValue(of({success:false,message:'Subscription restriction: entitlement.not_included.'}));
    const { component } = await render();
    component.runNow();
    expect(component.actionError()).toBe('subscription.featureUnavailable');
    expect(component.running()).toBeFalse();
  });

  it('keeps the legacy Swagger route and avoids new source/documentation reads there', async () => {
    const { element } = await render('/swagger-sync');
    expect(element.querySelector('.page-header')).not.toBeNull();
    expect(element.querySelector('.status-table')).not.toBeNull();
    expect(element.querySelector('.api-documentation-layout')).toBeNull();
    expect(api.getSwaggerSources).not.toHaveBeenCalled();
    expect(api.getEndpoints).not.toHaveBeenCalled();
  });

  it('hides legacy execution and scheduling controls for a structural-only membership', async () => {
    permissions.add('swaggersync.run');
    permissions.add('swaggersync.manageschedule');
    structural.set(true);
    const { element } = await render('/swagger-sync');
    expect(element.querySelector('.btn-run-now, .btn-sync-env')).toBeNull();
    expect(Array.from(element.querySelectorAll('.card-title')).map(title => title.textContent))
      .not.toContain('swaggerSync.schedule');
    expect(api.getSyncSchedule).not.toHaveBeenCalled();
  });

  it('switches between sources in the same environment without loading the endpoint browser', async () => {
    const { harness, component, element } = await render();
    component.selectSource(sourceB);
    harness.detectChanges();
    expect(element.querySelector('.api-source-title')?.textContent).toContain('Identity v2');
    expect(element.querySelectorAll('app-endpoint-list').length).toBe(0);
    expect(api.getEndpoints).not.toHaveBeenCalled();
  });

  it('preserves the legacy single-URL source without inventing a source ID', async () => {
    api.getAllSyncStatus.and.returnValue(of({ success: true, data: [{ ...sourceA, swaggerSourceId: undefined }] }));
    await render();
    expect(api.getSwaggerSources).not.toHaveBeenCalled();
    expect(api.getEndpoints).not.toHaveBeenCalled();
  });

  it('shows source status without loading endpoint documentation when only Swagger status read is available', async () => {
    permissions = new Set(['swaggersync.view']);
    const { element } = await render();
    expect(api.getEndpoints).not.toHaveBeenCalled();
    expect(api.getEndpoint).not.toHaveBeenCalled();
    expect(api.getSwaggerSources).not.toHaveBeenCalled();
    expect(element.textContent).toContain('swaggerWorkspace.sourceDetails');
  });

  it('keeps Viewer structural-only even when test DTOs contain arbitrary text and secrets', async () => {
    structural.set(true);
    const { harness, component, element } = await render();
    expect(element.querySelector('.api-source-row')?.textContent).toContain('common.restrictedLabel');
    expect(element.querySelector('.api-source-row')?.textContent).not.toContain('source-a');
    expect(element.textContent).not.toContain('Identity API');
    expect(element.textContent).not.toContain('Sensitive summary');
    expect(element.textContent).not.toContain('Sensitive description');
    component.activeTab.set('source');
    harness.detectChanges();
    expect(element.textContent).not.toContain('https://example.invalid/private');
    expect(element.textContent).not.toContain('Identity v1');
    component.runNow();
    component.syncEnv(sourceA);
    component.saveSchedule();
    expect(api.triggerAllSync).not.toHaveBeenCalled();
    expect(api.syncSwagger).not.toHaveBeenCalled();
    expect(api.updateSyncSchedule).not.toHaveBeenCalled();
    expect(element.querySelector('app-endpoint-runner')).toBeNull();
  });

  it('displays loading then an honest empty-source state', async () => {
    const pending = new Subject<ApiResponse<EnvironmentSyncStatus[]>>();
    api.getAllSyncStatus.and.returnValue(pending);
    const { harness, element } = await render();
    expect(element.textContent).toContain('swaggerWorkspace.loading');
    pending.next({ success: true, data: [] });
    harness.detectChanges();
    expect(element.textContent).toContain('swaggerWorkspace.noSources');
    expect(element.querySelector('app-endpoint-list')).toBeNull();
  });

  it('shows a forbidden status read instead of an empty successful source workspace', async () => {
    api.getAllSyncStatus.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const { element } = await render();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('org.forbidden');
    expect(api.getEndpoints).not.toHaveBeenCalled();
  });

  it('reports source metadata denial without leaking the previous source metadata', async () => {
    const { harness, component, element } = await render();
    api.getSwaggerSources.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    component.selectSource(sourceB);
    component.activeTab.set('source');
    harness.detectChanges();
    expect(component.sourceMetadata()).toBeNull();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('org.forbidden');
    expect(element.textContent).not.toContain(metadata.baseUrl);
  });

  it('ignores late metadata responses after selecting another source', async () => {
    const pending = new Subject<ApiResponse<SwaggerSourceDto[]>>();
    api.getSwaggerSources.and.returnValue(pending);
    const { component } = await render();
    api.getSwaggerSources.and.returnValue(of({ success: true, data: [{ ...metadata, id: 'source-b', label: 'v2' }] }));
    component.selectSource(sourceB);
    pending.next({ success: true, data: [metadata] });
    expect(component.sourceMetadata()?.id).toBe('source-b');
  });

  it('does not fetch Swagger documents or execute requests when browsing source details', async () => {
    const { harness, component, element } = await render();
    component.activeTab.set('source');
    harness.detectChanges();
    expect(element.textContent).toContain(metadata.url);
    expect(element.querySelector('a[href^="https://"]')).toBeNull();
    expect(api.syncSwagger).not.toHaveBeenCalled();
    expect(api.triggerAllSync).not.toHaveBeenCalled();
  });

  it('does not introduce endpoint reads while switching source workspace views', async () => {
    const { harness, component } = await render();
    const calls = api.getEndpoints.calls.count();
    component.activeTab.set('source');
    harness.detectChanges();
    component.openSynchronization();
    harness.detectChanges();
    expect(api.getEndpoints.calls.count()).toBe(calls);
  });

  it('keeps sync controls absent and callbacks denied without the existing run permission', async () => {
    const { component, element } = await render();
    component.syncEnv(sourceA);
    component.runNow();
    expect(api.syncSwagger).not.toHaveBeenCalled();
    expect(api.triggerAllSync).not.toHaveBeenCalled();
    expect(element.querySelector('.api-source-title button')).toBeNull();
    expect(element.textContent).toContain('swaggerWorkspace.syncRestricted');
  });

  it('uses the unchanged environment-level synchronization and surfaces a backend 403', async () => {
    permissions.add('swaggersync.run');
    const { harness, component, element } = await render();
    api.syncSwagger.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    component.syncEnv(sourceA);
    harness.detectChanges();
    expect(requireMutation).toHaveBeenCalledWith('swaggersync.run');
    expect(api.syncSwagger).toHaveBeenCalledWith('env-a');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('org.forbidden');
    expect(component.syncingEnvId()).toBeNull();
  });

  it('does not treat unsuccessful synchronization responses as completed operations', async () => {
    permissions.add('swaggersync.run');
    const { component } = await render();
    api.triggerAllSync.and.returnValue(of({ success: false }));
    component.runNow();
    expect(component.running()).toBeFalse();
    expect(component.actionError()).toBe('org.requestFailed');
    api.syncSwagger.and.returnValue(of({ success: false }));
    component.syncEnv(sourceA);
    expect(component.actionError()).toBe('org.requestFailed');
  });

  it('polls the exact batch without overlapping requests or refreshing the workspace until verified completion', async () => {
    permissions.add('swaggersync.run');
    const waiting = new Subject<ApiResponse<SwaggerBatchStatus>>();
    api.getRunAllSyncStatus.and.returnValues(
      waiting,
      of({ success: true, data: { state: 'completed', terminal: true } })
    );
    const { harness, component, element } = await render();
    const initialReads = api.getAllSyncStatus.calls.count();
    jasmine.clock().install();
    try {
      const button = Array.from(element.querySelectorAll<HTMLButtonElement>('.api-header-actions button'))
        .find(item => item.textContent?.includes('swaggerSync.runAllNow'))!;
      button.click();
      harness.detectChanges();
      expect(button.disabled).toBeTrue();
      expect(element.querySelector('[data-batch-progress]')?.textContent).toContain('swaggerSync.batchQueued');
      jasmine.clock().tick(1);
      expect(api.getRunAllSyncStatus).toHaveBeenCalledOnceWith('batch-test-id');
      jasmine.clock().tick(4500);
      expect(api.getRunAllSyncStatus).toHaveBeenCalledTimes(1);
      expect(api.getAllSyncStatus.calls.count()).toBe(initialReads);
      waiting.next({ success: true, data: { state: 'running', terminal: false } });
      harness.detectChanges();
      expect(element.querySelector('[data-batch-progress]')?.textContent).toContain('swaggerSync.batchRunning');
      expect(element.textContent).not.toContain('batch-test-id');
      component.runNow();
      expect(api.triggerAllSync).toHaveBeenCalledTimes(1);
      jasmine.clock().tick(1500);
      harness.detectChanges();
      expect(component.running()).toBeFalse();
      expect(button.disabled).toBeFalse();
      expect(element.querySelector('[data-batch-progress]')?.textContent).toContain('swaggerSync.batchCompleted');
      expect(api.getAllSyncStatus.calls.count()).toBe(initialReads + 1);
      jasmine.clock().tick(6000);
      expect(api.getRunAllSyncStatus).toHaveBeenCalledTimes(2);
      expect(api.getAllSyncStatus.calls.count()).toBe(initialReads + 1);
    } finally {
      harness.fixture.destroy();
      jasmine.clock().uninstall();
    }
  });

  for (const state of ['failed', 'skipped', 'unavailable'] as SwaggerBatchState[]) {
    it('reports the terminal '+state+' state honestly and stops polling', async () => {
      permissions.add('swaggersync.run');
      api.getRunAllSyncStatus.and.returnValue(of({ success: true, data: { state, terminal: true } }));
      const { harness, component, element } = await render();
      const initialReads = api.getAllSyncStatus.calls.count();
      jasmine.clock().install();
      try {
        component.runNow();
        jasmine.clock().tick(1);
        harness.detectChanges();
        expect(component.running()).toBeFalse();
        const notice = element.querySelector('[data-batch-progress]')?.textContent ?? '';
        expect(notice).toContain('swaggerSync.batch'+state[0].toUpperCase()+state.slice(1));
        expect(notice).not.toContain('swaggerSync.batchCompleted');
        expect(api.getAllSyncStatus.calls.count()).toBe(initialReads + (state === 'unavailable' ? 0 : 1));
        jasmine.clock().tick(6000);
        expect(api.getRunAllSyncStatus).toHaveBeenCalledTimes(1);
        expect(api.triggerAllSync).toHaveBeenCalledTimes(1);
      } finally {
        harness.fixture.destroy();
        jasmine.clock().uninstall();
      }
    });
  }

  it('ends tracking with an unknown outcome when a status request fails or hangs', async () => {
    permissions.add('swaggersync.run');
    api.getRunAllSyncStatus.and.returnValue(new Subject<ApiResponse<SwaggerBatchStatus>>());
    const { harness, component } = await render();
    jasmine.clock().install();
    try {
      component.runNow();
      jasmine.clock().tick(10001);
      expect(component.running()).toBeFalse();
      expect(component.batchMessage()).toBe('swaggerSync.batchUnavailable');
      expect(api.getRunAllSyncStatus).toHaveBeenCalledTimes(1);
      expect(api.triggerAllSync).toHaveBeenCalledTimes(1);
      api.getRunAllSyncStatus.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
      component.runNow();
      jasmine.clock().tick(1);
      expect(component.running()).toBeFalse();
      expect(component.batchMessage()).toBe('swaggerSync.batchUnavailable');
      expect(api.triggerAllSync).toHaveBeenCalledTimes(2);
    } finally {
      harness.fixture.destroy();
      jasmine.clock().uninstall();
    }
  });

  it('bounds tracking of a still-running batch without claiming success or replaying', async () => {
    permissions.add('swaggersync.run');
    api.getRunAllSyncStatus.and.returnValue(of({ success: true, data: { state: 'running', terminal: false } }));
    const { harness, component } = await render();
    const initialReads = api.getAllSyncStatus.calls.count();
    jasmine.clock().install();
    try {
      component.runNow();
      jasmine.clock().tick(120001);
      expect(component.running()).toBeFalse();
      expect(component.batchMessage()).toBe('swaggerSync.batchTimeout');
      const calls = api.getRunAllSyncStatus.calls.count();
      jasmine.clock().tick(6000);
      expect(api.getRunAllSyncStatus.calls.count()).toBe(calls);
      expect(api.triggerAllSync).toHaveBeenCalledTimes(1);
      expect(api.getAllSyncStatus.calls.count()).toBe(initialReads);
    } finally {
      harness.fixture.destroy();
      jasmine.clock().uninstall();
    }
  });

  it('cancels pending enqueue and polling on tenant changes, permission changes and destruction', async () => {
    permissions.add('swaggersync.run');
    const pendingEnqueue = new Subject<ApiResponse<string>>();
    const pendingStatus = new Subject<ApiResponse<SwaggerBatchStatus>>();
    api.triggerAllSync.and.returnValue(pendingEnqueue);
    api.getRunAllSyncStatus.and.returnValue(pendingStatus);
    const { harness, component } = await render();
    const initialReads = api.getAllSyncStatus.calls.count();
    jasmine.clock().install();
    try {
      component.runNow();
      activeOrganization.set({ id:'org-b', name:'Other organization' });
      scopeChanges.next();
      pendingEnqueue.next({ success:true, data:'old-job' });
      jasmine.clock().tick(1);
      expect(api.getRunAllSyncStatus).not.toHaveBeenCalled();
      expect(component.batchMessage()).toBeNull();
      api.triggerAllSync.and.returnValue(of({ success:true, data:'new-job' }));
      component.runNow();
      jasmine.clock().tick(1);
      expect(api.getRunAllSyncStatus).toHaveBeenCalledOnceWith('new-job');
      permissions.delete('swaggersync.run');
      organizationChanges.next();
      pendingStatus.next({ success:true, data:{state:'completed',terminal:true} });
      jasmine.clock().tick(6000);
      expect(component.running()).toBeFalse();
      expect(component.batchMessage()).toBeNull();
      expect(api.getAllSyncStatus.calls.count()).toBe(initialReads);
      expect(api.getRunAllSyncStatus).toHaveBeenCalledTimes(1);
      permissions.add('swaggersync.run');
      component.runNow();
      jasmine.clock().tick(1);
      harness.fixture.destroy();
      pendingStatus.next({ success:true, data:{state:'completed',terminal:true} });
      jasmine.clock().tick(6000);
      expect(component.running()).toBeFalse();
      expect(api.getRunAllSyncStatus).toHaveBeenCalledTimes(2);
      expect(api.getAllSyncStatus.calls.count()).toBe(initialReads);
    } finally {
      if (!harness.fixture.componentRef.hostView.destroyed) harness.fixture.destroy();
      jasmine.clock().uninstall();
    }
  });

  it('reuses the existing schedule editor as a Workbench drawer only when authorized', async () => {
    permissions.add('swaggersync.manageschedule');
    const { harness, component, element } = await render();
    expect(api.getSyncSchedule).toHaveBeenCalled();
    expect(element.querySelector('.swagger-workspace > .card')).toBeNull();
    component.showSchedule.set(true);
    harness.detectChanges();
    expect(element.querySelector('.swagger-workspace > .card')).not.toBeNull();
    component.selectPreset(component.presets[1]);
    component.saveSchedule();
    expect(requireMutation).toHaveBeenCalledWith('swaggersync.manageschedule');
    expect(api.updateSyncSchedule).toHaveBeenCalledWith(jasmine.objectContaining({ cronExpression: '0 */6 * * *' }));
  });

  it('keeps a denied schedule off and explains the plan restriction outside the disabled controls', async () => {
    permissions.add('swaggersync.manageschedule');
    api.updateSyncSchedule.and.returnValue(of({
      success: false, message: 'Subscription restriction: entitlement.not_included.'
    }));
    const { harness, component, element } = await render();
    component.showSchedule.set(true);
    harness.detectChanges();
    const toggle = element.querySelector<HTMLInputElement>('.schedule-card input[role="switch"]')!;
    expect(element.querySelector('.schedule-controls')).toBeNull();
    toggle.click();
    harness.detectChanges();
    expect(api.updateSyncSchedule).toHaveBeenCalledWith(jasmine.objectContaining({ isEnabled: true }));
    expect(toggle.checked).toBeFalse();
    expect(toggle.disabled).toBeTrue();
    toggle.click();
    harness.detectChanges();
    expect(api.updateSyncSchedule).toHaveBeenCalledTimes(1);
    expect(element.querySelector('.schedule-notice')?.textContent).toContain('swaggerSync.schedulePlanUnavailable');
    expect(element.textContent).not.toContain('entitlement.not_included');
  });

  it('shows a plan restriction before any activation attempt', async () => {
    permissions.add('swaggersync.manageschedule');
    api.getSyncSchedule.and.returnValue(of({ success: true, data: {
      isEnabled: false, cronExpression: '0 2 * * *', label: 'Daily', unavailableReason: 'entitlement.not_included'
    } }));
    const { harness, component, element } = await render();
    component.showSchedule.set(true);
    harness.detectChanges();
    const toggle = element.querySelector<HTMLInputElement>('.schedule-card input[role="switch"]')!;
    expect(toggle.disabled).toBeTrue();
    expect(element.querySelector('#schedule-plan-notice')?.textContent).toContain('swaggerSync.schedulePlanUnavailable');
    toggle.click();
    harness.detectChanges();
    expect(api.updateSyncSchedule).not.toHaveBeenCalled();
    expect(element.querySelector('#schedule-plan-notice')).not.toBeNull();
  });

  it('shows daily usage and lets an entitled user enable a schedule even when today is exhausted', async () => {
    permissions.add('swaggersync.manageschedule');
    api.getSyncSchedule.and.returnValue(of({ success: true, data: {
      isEnabled: false, cronExpression: '0 2 * * *', label: 'Daily', dailyLimit: 5, usedToday: 5
    } }));
    const { harness, component, element } = await render();
    component.openSchedule();
    harness.detectChanges();
    expect(element.querySelector('.schedule-notice')?.textContent).toContain('5 / 5');
    expect(element.querySelector('#schedule-plan-notice')).toBeNull();
    const toggle = element.querySelector<HTMLInputElement>('.schedule-card input[role="switch"]')!;
    expect(toggle.disabled).toBeFalse();
    toggle.click();
    harness.detectChanges();
    expect(api.updateSyncSchedule).toHaveBeenCalledWith(jasmine.objectContaining({ isEnabled: true }));
  });

  it('distinguishes a scheduling-service outage from a denied plan', async () => {
    permissions.add('swaggersync.manageschedule');
    api.getSyncSchedule.and.returnValue(of({ success: true, data: {
      isEnabled: false, cronExpression: '0 2 * * *', label: 'Daily', dailyLimit: 5, unavailableReason: 'scheduler.unavailable'
    } }));
    const { harness, component, element } = await render();
    component.openSchedule();
    harness.detectChanges();
    expect(element.querySelector('#schedule-plan-notice')?.textContent).toContain('swaggerSync.scheduleServiceUnavailable');
    expect(element.querySelector<HTMLInputElement>('.schedule-card input[role="switch"]')?.disabled).toBeTrue();
  });

  it('reveals preset editing after the server enables scheduling', async () => {
    permissions.add('swaggersync.manageschedule');
    const { harness, component, element } = await render();
    component.showSchedule.set(true);
    harness.detectChanges();
    element.querySelector<HTMLInputElement>('.schedule-card input[role="switch"]')!.click();
    harness.detectChanges();
    expect(component.scheduleEnabled).toBeTrue();
    expect(element.querySelectorAll('.schedule-card .preset-grid .preset-btn').length).toBe(6);
    expect(element.querySelector('.schedule-test-btn')).toBeNull();
    expect(element.querySelector('.schedule-card [role="status"]')?.textContent).toContain('swaggerSync.saved');
  });

  it('keeps the existing custom cron builder behavior', async () => {
    const { component } = await render();
    component.customHour = 6;
    component.customMinute = 15;
    component.customWeekday = 1;
    component.setFrequency('weekly');
    expect(component.cronExpression).toBe('15 6 * * 1');
  });

  it('cancels pending status subscriptions on component destruction', async () => {
    const pending = new Subject<ApiResponse<EnvironmentSyncStatus[]>>();
    api.getAllSyncStatus.and.returnValue(pending);
    const { harness, component } = await render();
    harness.fixture.destroy();
    pending.next({ success: true, data: [sourceA] });
    expect(component.statusList()).toEqual([]);
  });

  it('loads real environment history on demand without claiming source-specific scope', async () => {
    const { harness, component, element } = await render();
    expect(api.getSyncLogs).not.toHaveBeenCalled();
    component.openSynchronization();
    harness.detectChanges();
    expect(api.getSyncLogs).toHaveBeenCalledWith('env-a');
    expect(element.textContent).toContain('swaggerWorkspace.historyScope');
    expect(element.textContent).toContain('swaggerWorkspace.noHistory');
  });

  it('surfaces history 403 responses instead of fabricating a successful empty timeline', async () => {
    const { harness, component, element } = await render();
    api.getSyncLogs.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    component.openSynchronization();
    harness.detectChanges();
    expect(element.querySelector('.environment-history [role="alert"]')?.textContent).toContain('org.forbidden');
    expect(element.querySelector('.environment-history')?.textContent).not.toContain('swaggerWorkspace.noHistory');
  });
});
