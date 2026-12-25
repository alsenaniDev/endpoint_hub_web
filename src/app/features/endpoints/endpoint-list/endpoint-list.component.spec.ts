import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { By } from '@angular/platform-browser';
import { of, Subject, throwError } from 'rxjs';
import { ApiResponse, EndpointDetail, EndpointListItem, PagedResult } from '../../../core/models/models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ExportDocService } from '../../../core/services/export-doc.service';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { TranslateService } from '../../../core/services/translate.service';
import { EndpointRunnerComponent } from '../endpoint-runner/endpoint-runner.component';
import { EndpointListComponent } from './endpoint-list.component';

const first: EndpointListItem = {
  id: 'endpoint-a', method: 'GET', path: '/orders/{id}', summary: 'Find an order',
  systemId: 'system-a', systemName: 'Orders API', environmentId: 'env-a', environmentName: 'Production',
  teamId: 'team-a', teamName: 'Commerce', tag: 'Orders', changeStatus: 'Unchanged',
  isDeprecated: false, isFavorite: false, isShared: false, isNew: false
};
const second: EndpointListItem = { ...first, id: 'endpoint-b', method: 'POST', path: '/orders', summary: 'Create order' };
const detail = (endpoint: EndpointListItem): EndpointDetail => ({
  ...endpoint, baseUrl: 'https://example.invalid', description: 'Order resource documentation',
  parameters: [], headers: [], requestBodies: [], responses: []
});
const page = (items: EndpointListItem[], totalCount = items.length): PagedResult<EndpointListItem> => ({
  items, totalCount, pageNumber: 1, pageSize: 100, totalPages: Math.ceil(totalCount / 100),
  hasNextPage: totalCount > items.length, hasPreviousPage: false
});

describe('EndpointListComponent resource workspace', () => {
  let api: jasmine.SpyObj<ApiService>;
  let permissions: Set<string>;
  let structuralOnly: ReturnType<typeof signal<boolean>>;
  let exportDoc: jasmine.SpyObj<ExportDocService>;
  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getEndpoints', 'getEnvironments', 'getEndpoint', 'getAuthProfiles', 'getRequestHistory',
      'getEndpointTags', 'getSwaggerSources', 'getTeams', 'toggleFavorite', 'shareFavorites',
      'removeShared', 'runRequest', 'updateEndpointNotes', 'getApprovedRequestAllowance', 'sendApprovedRequest'
    ]);
    api.getEndpoints.and.returnValue(of({ success: true, data: page([first, second]) }));
    api.getEnvironments.and.returnValue(of({ success: true, data: {
      items: [], totalCount: 0, pageNumber: 1, pageSize: 20, totalPages: 0,
      hasNextPage: false, hasPreviousPage: false
    } }));
    api.getEndpoint.and.callFake(id => of({ success: true, data: detail(id === second.id ? second : first) }));
    api.getAuthProfiles.and.returnValue(of({ success: true, data: [] }));
    api.getRequestHistory.and.returnValue(of({ success: true, data: {
      items: [], totalCount: 0, pageNumber: 1, pageSize: 20, totalPages: 0,
      hasNextPage: false, hasPreviousPage: false
    } }));
    api.getApprovedRequestAllowance.and.returnValue(of(null));
    api.getEndpointTags.and.returnValue(of({ success: true, data: ['Orders'] }));
    api.getSwaggerSources.and.returnValue(of({ success: true, data: [] }));
    api.toggleFavorite.and.returnValue(of({ success: true, data: true }));
    api.shareFavorites.and.returnValue(of({ success: true, data: 1 }));
    api.removeShared.and.returnValue(of({ success: true }));
    permissions = new Set(['endpoints.view']);
    structuralOnly = signal(false);
    exportDoc = jasmine.createSpyObj<ExportDocService>('ExportDocService', ['export']);
    await TestBed.configureTestingModule({
      imports: [EndpointListComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([
          { path: 'workbench/endpoints', component: EndpointListComponent },
          { path: 'endpoints', component: EndpointListComponent }
        ]),
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { hasPermission: (key: string) => permissions.has(key) } },
        { provide: ExportDocService, useValue: exportDoc },
        { provide: OrganizationContextService, useValue: {
          structuralOnly, canMutate: () => !structuralOnly(),
          hasPermission: (key: string) => permissions.has(key),
          canAccessSensitiveContent: () => !structuralOnly(),
          membership: signal(null), activeOrganization: signal({ id: 'org-a', name: 'Commerce' })
        } },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();
  });

  async function render(url = '/workbench/endpoints') {
    const harness = await RouterTestingHarness.create(url);
    harness.detectChanges();
    return { harness, element: harness.routeNativeElement!,
      component: harness.routeDebugElement!.componentInstance as EndpointListComponent };
  }

  it('opens exactly the focused endpoint in the approved request workspace without general run permission',async()=>{
    api.getApprovedRequestAllowance.and.returnValue(of({limit:10,remaining:5,resetsAtUtc:'2026-12-26T00:00:00Z',isDaily:true} as any));
    // A mismatched item returned by a stale or older API must not silently become the target.
    const {component,element,harness}=await render('/workbench/endpoints?focusEndpoint=endpoint-b');
    expect(api.getEndpoints).toHaveBeenCalledWith(jasmine.objectContaining({endpointId:second.id}));
    expect(component.activeEndpoint()?.id).toBe(second.id);
    expect(component.visibleWorkspaceTab()).toBe('request');
    expect(component.canRun()).toBeFalse();
    expect(api.getApprovedRequestAllowance).toHaveBeenCalledWith(second.id);
    expect(element.querySelector('.focused-endpoint-banner')).not.toBeNull();
    component.clearFocusedEndpoint();await harness.fixture.whenStable();harness.detectChanges();
    expect(component.focusedEndpointId()).toBeNull();
    expect(api.getEndpoints.calls.mostRecent().args[0]?.endpointId).toBeUndefined();
  });

  it('replaces all legacy page composition with an explorer and selected endpoint documentation', async () => {
    const { element } = await render();
    expect(element.querySelector('.page-header, .header-actions, .filter-bar, .accordion, .sub-accordion')).toBeNull();
    expect(element.querySelector('.explorer-pane')).not.toBeNull();
    expect(element.querySelector('.selected-workspace')).not.toBeNull();
    expect(element.querySelector('.resource-endpoint-row.is-active')?.textContent).toContain(first.path);
    expect(element.querySelector('app-endpoint-detail .documentation-overview')).not.toBeNull();
    expect(element.querySelector('app-endpoint-runner')).toBeNull();
    expect(api.getEndpoint).toHaveBeenCalledWith(first.id);
  });

  it('shows a read-only request preview without loading execution information', async () => {
    const { harness, element } = await render();
    const previewTab = element.querySelector<HTMLElement>('.workspace-tabs [role=tab]:has(.pi-lock)')!;
    previewTab.click();
    harness.detectChanges();
    expect(previewTab.getAttribute('aria-selected')).toBe('true');
    expect(element.querySelector('.request-preview')?.textContent).toContain(first.path);
    expect(element.querySelector('.request-preview')?.textContent).toContain('workspace.requestPreviewNoResponse');
    expect(element.querySelector<HTMLButtonElement>('.request-preview-line button')?.disabled).toBeTrue();
    expect(element.querySelector('app-endpoint-runner')).toBeNull();
    expect(api.getAuthProfiles).not.toHaveBeenCalled();
    expect(api.getRequestHistory).not.toHaveBeenCalled();
    expect(api.runRequest).not.toHaveBeenCalled();

    structuralOnly.set(true);
    harness.detectChanges();
    expect(element.querySelector('.request-preview')).toBeNull();
    expect(element.querySelector('.workspace-tabs [role=tab]:has(.pi-lock)')).toBeNull();
    expect(element.querySelector('app-endpoint-detail')).not.toBeNull();
  });

  it('shows the approved request allowance, refreshes it after sending, and keeps documentation at zero', async () => {
    permissions.add('endpoints.run');
    const initial = { limit: 10, remaining: 1, resetsAtUtc: '2027-01-01T00:00:00Z' };
    api.getApprovedRequestAllowance.and.returnValues(of(initial), of({ ...initial, remaining: 0 }));
    api.sendApprovedRequest.and.returnValue(of({ outcome: 'response', statusCode: 503, elapsedMilliseconds: 10 }));
    const { harness, element } = await render();
    expect(element.querySelector('.approved-count')?.textContent).toContain('1 / 10');
    expect(element.querySelector('.qa-composer-foot time')?.getAttribute('datetime')).toBe(initial.resetsAtUtc);
    expect(element.querySelector('app-endpoint-runner')).toBeNull();
    element.querySelector<HTMLButtonElement>('.approved-request .qa-send')!.click();
    harness.detectChanges();
    expect(api.sendApprovedRequest).toHaveBeenCalledOnceWith(first.id);
    expect(element.querySelector('.approved-count')?.textContent).toContain('0 / 10');
    expect(element.querySelector('.approved-request')?.textContent).toContain('503');
    const blocked = element.querySelector<HTMLButtonElement>('.approved-request .qa-send')!;
    expect(blocked.disabled).toBeTrue();
    blocked.click();
    expect(api.sendApprovedRequest).toHaveBeenCalledTimes(1);
    expect(api.runRequest).not.toHaveBeenCalled();
    element.querySelector<HTMLButtonElement>('.workspace-tabs [role=tab]')!.click();
    harness.detectChanges();
    expect(element.querySelector('app-endpoint-detail')).not.toBeNull();
  });

  it('serializes JSON for a metered POST and displays its write warning', async () => {
    api.getApprovedRequestAllowance.and.callFake(id => of(id === second.id ? {
      limit: 50, remaining: 49, resetsAtUtc: '2026-12-22T21:00:00Z',
      isDaily: true, allowsJsonBody: true, mayChangeData: true, confirmationDestination: 'https://example.invalid/orders'
    } : null));
    api.sendApprovedRequest.and.returnValue(of({ outcome: 'response', statusCode: 201 }));
    const { harness, element, component } = await render();
    component.selectEndpoint(second);
    component.openTestingWorkspace();
    harness.detectChanges();
    expect(element.querySelector('#qa-json-body')).not.toBeNull();
    expect(element.querySelector('.approved-request [role=note]')).not.toBeNull();
    component.approvedJsonBody.set('{"synthetic":true}');
    expect(element.querySelector<HTMLButtonElement>('.approved-request .qa-send')!.disabled).toBeTrue();
    component.sendApproved();
    expect(api.sendApprovedRequest).not.toHaveBeenCalled();
    component.approvedWriteConsent.set(true);
    harness.detectChanges();
    element.querySelector<HTMLButtonElement>('.approved-request .qa-send')!.click();
    harness.detectChanges();
    expect(api.sendApprovedRequest).toHaveBeenCalledOnceWith(second.id, undefined, '{"synthetic":true}', 'https://example.invalid/orders');
    expect(element.querySelector('.approved-request')?.textContent).toContain('201');
    component.selectEndpoint(first);
    harness.detectChanges();
    expect(component.approvedJsonBody()).toBe('');
  });

  it('offers a saved API key only on the synthetic QA endpoint and displays a masked header', async () => {
    api.getApprovedRequestAllowance.and.returnValue(of({
      limit: 10, remaining: 10, resetsAtUtc: '2027-01-01T00:00:00Z', supportsQaApiKey: true
    }));
    api.getAuthProfiles.and.returnValue(of({ success: true, data: [
      { id: 'qa-key', name: 'QA key', type: 'ApiKey', isDefault: false, createdAt: '2026-12-14T00:00:00Z' }
    ] }));
    api.sendApprovedRequest.and.returnValue(of({
      outcome: 'response', statusCode: 200, elapsedMilliseconds: 11, maskedRequestHeader: 'X-EH-QA-Api-Key'
    }));
    const { harness, element } = await render();
    element.querySelectorAll<HTMLButtonElement>('.workspace-tabs [role=tab]')[1].click();
    harness.detectChanges();
    expect(element.querySelector('.qa-api-key-picker')).not.toBeNull();
    const component = harness.routeDebugElement!.componentInstance as EndpointListComponent;
    expect(component.qaAuthProfiles().map(p => p.id)).toEqual(['qa-key']);
    component.qaAuthProfile.set('qa-key');
    element.querySelector<HTMLButtonElement>('.approved-request .qa-send')!.click();
    harness.detectChanges();
    expect(api.sendApprovedRequest).toHaveBeenCalledOnceWith(first.id, 'qa-key');
    expect(api.runRequest).not.toHaveBeenCalled();
    expect(element.querySelector('.qa-auth-result')?.textContent).toContain('X-EH-QA-Api-Key');
  });

  it('keeps an approved owner request unlocked across tabs and searches keys and values in its JSON', async () => {
    api.getApprovedRequestAllowance.and.returnValue(of({ limit: 10, remaining: 10, resetsAtUtc: '2027-01-01T00:00:00Z' }));
    api.sendApprovedRequest.and.returnValue(of({ outcome: 'response', statusCode: 200, elapsedMilliseconds: 116,
      responseJson: { items: [{ name: 'search-me' }], unrelated: 'hide-me' } }));
    const { harness, element } = await render();
    expect(element.querySelector('.workspace-tabs .pi-lock')).toBeNull();
    expect(element.querySelector('.approved-response')).toBeNull();
    const tabs = element.querySelectorAll<HTMLElement>('.workspace-tabs [role=tab]');
    tabs[1].click();
    harness.detectChanges();
    const resources = element.querySelector<HTMLButtonElement>('.mobile-explorer-toggle')!;
    expect(resources.getAttribute('aria-expanded')).toBe('true');
    resources.click();
    harness.detectChanges();
    expect(resources.getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelector('.explorer-pane')?.classList.contains('mobile-explorer-collapsed')).toBeTrue();
    expect(api.getApprovedRequestAllowance).toHaveBeenCalledOnceWith(first.id);
    expect(element.querySelector('.approved-count')?.textContent).toContain('10 / 10');
    element.querySelector<HTMLButtonElement>('.approved-request .qa-send')!.click();
    harness.detectChanges();
    expect(element.querySelector('.approved-response')?.textContent).toContain('HTTP 200');
    const panel = element.querySelector<HTMLElement>('.approved-request')!;
    panel.style.inlineSize = '360px';
    const request = panel.querySelector<HTMLElement>('.qa-request-composer')!;
    const response = panel.querySelector<HTMLElement>('.approved-response')!;
    expect(response.getBoundingClientRect().width).toBeGreaterThan(250);
    expect(Math.abs(request.getBoundingClientRect().width - response.getBoundingClientRect().width)).toBeLessThan(1);
    expect(response.scrollWidth).toBeLessThanOrEqual(response.clientWidth + 1);
    const tree = element.querySelector('eh-json-response-tree')!;
    const branch = tree.querySelector<HTMLButtonElement>('.json-toggle')!;
    expect(branch.getAttribute('aria-expanded')).toBe('true');
    branch.click();
    harness.detectChanges();
    expect(branch.getAttribute('aria-expanded')).toBe('false');
    expect(tree.textContent).not.toContain('search-me');
    const search = tree.querySelector<HTMLInputElement>('input')!;
    search.value = 'search-me';
    search.dispatchEvent(new Event('input'));
    harness.detectChanges();
    expect(tree.textContent).toContain('search-me');
    expect(tree.textContent).not.toContain('hide-me');
    tabs[0].click();
    harness.detectChanges();
    expect(element.querySelector('.workspace-tabs .pi-lock')).toBeNull();
    expect(element.querySelector('.approved-response')).toBeNull();
    expect(element.querySelector('app-endpoint-runner')).toBeNull();
  });
  it('folds an environment without collapsing its sibling or changing the selected endpoint', async () => {
    api.getEndpoints.and.returnValue(of({ success: true, data: page([first, {
      ...second, environmentId: 'env-b', environmentName: 'Staging'
    }]) }));
    const { harness, element } = await render();
    const findEnv = (name: string) => Array.from(element.querySelectorAll<HTMLElement>('.resource-environment'))
      .find(env => env.querySelector('.resource-environment-heading')?.textContent?.includes(name))!;
    const production = findEnv('Production'), staging = findEnv('Staging');
    const heading = production.querySelector<HTMLButtonElement>('.resource-environment-heading')!;
    heading.click();
    harness.detectChanges();
    expect(heading.getAttribute('aria-expanded')).toBe('false');
    expect(production.querySelector('.resource-controller')).toBeNull();
    expect(staging.querySelector('.resource-controller')).not.toBeNull();
    expect(element.querySelector('.selected-workspace')?.textContent).toContain(first.path);
    heading.click();
    harness.detectChanges();
    expect(heading.getAttribute('aria-expanded')).toBe('true');
    expect(production.querySelector('.resource-controller')).not.toBeNull();
  });
  it('opens the documented response example from the completion banner without running or reloading an endpoint', async () => {
    api.getEndpoint.and.returnValue(of({
      success: true, data: { ...detail(first), responses: [{
        id: 'response-200', statusCode: '200', description: 'Example response',
        schema: '{"type":"object"}', example: '{"status":"ok"}'
      }] }
    }));
    const { harness, element, component } = await render();
    component.tourCompletedEndpointId.set(first.id);
    harness.detectChanges();
    const button = element.querySelector<HTMLButtonElement>('.tour-response-button')!;
    expect(button).not.toBeNull();
    button.click();
    harness.detectChanges();
    expect(element.querySelector('.response-example')?.textContent).toContain('"ok"');
    expect(element.querySelector('.response-schema')?.textContent).toContain('"object"');
    expect(element.querySelector('.response-doc-note')?.textContent).toContain('endpoints.detail.documentedResponseHint');
    expect(api.runRequest).not.toHaveBeenCalled();
    expect(api.getEndpoint).toHaveBeenCalledTimes(1);
  });

  it('does not reveal response examples to a structurally restricted viewer', async () => {
    structuralOnly.set(true);
    api.getEndpoint.and.returnValue(of({
      success: true, data: { ...detail(first), responses: [{
        id: 'response-200', statusCode: '200', schema: '{"type":"object"}', example: '{"sensitiveExample":"hidden"}'
      }] }
    }));
    const { harness, element } = await render();
    const responses = Array.from(element.querySelectorAll<HTMLButtonElement>('app-endpoint-detail button.tab'))
      .find(tab => tab.textContent?.includes('endpoints.detail.responses'));
    expect(responses).toBeDefined();
    responses?.click();
    harness.detectChanges();
    expect(element.querySelector('.response-schema')).not.toBeNull();
    expect(element.querySelector('.response-example')).toBeNull();
    expect(element.textContent).not.toContain('sensitiveExample');
  });

  it('exposes a keyboard-accessible horizontal scroll region and mobile hint for parameter columns', async () => {
    api.getEndpoint.and.returnValue(of({
      success: true,
      data: {
        ...detail(first),
        parameters: [{
          id: 'parameter-limit', name: 'limit', location: 'Query', schema: 'integer', required: false,
          description: 'Maximum number of returned records'
        }]
      }
    }));
    const { element } = await render();
    const hint = element.querySelector('.table-scroll-hint');
    const scrollRegion = element.querySelector('.param-table-scroll');
    expect(hint?.textContent).toContain('endpoints.detail.tableScrollHint');
    expect(scrollRegion?.getAttribute('role')).toBe('region');
    expect(scrollRegion?.getAttribute('tabindex')).toBe('0');
    expect(scrollRegion?.querySelector('table.param-table')).not.toBeNull();
  });

  it('keeps the legacy header, filters and accordions only on /endpoints without a new detail read', async () => {
    const { element } = await render('/endpoints');
    expect(element.querySelector('.page-header')).not.toBeNull();
    expect(element.querySelector('.filter-bar')).not.toBeNull();
    expect(element.querySelector('.accordion')).not.toBeNull();
    expect(element.querySelector('.endpoint-workspace')).toBeNull();
    expect(api.getEndpoint).not.toHaveBeenCalled();
  });

  it('selects another endpoint in place and recreates the existing detail component with the selected ID', async () => {
    const { harness, element, component } = await render();
    component.selectEndpoint(second);
    harness.detectChanges();
    expect(element.querySelector('.selected-resource-title')?.textContent).toContain(second.path);
    expect(api.getEndpoint).toHaveBeenCalledWith(second.id);
    expect(element.querySelector('.resource-actions .menu-items a')?.getAttribute('href')).toBe('/workbench/endpoints/endpoint-b');
  });

  it('uses the existing runner only with execution permission and preserves edits when visiting documentation', async () => {
    permissions.add('endpoints.run');
    const { harness, element, component } = await render();
    const runner = harness.routeDebugElement!.query(By.directive(EndpointRunnerComponent)).componentInstance as EndpointRunnerComponent;
    expect(runner).toBeDefined();
    runner.requestBody = '{"edited":true}';
    component.workspaceTab.set('details');
    harness.detectChanges();
    expect(element.querySelector('app-endpoint-runner')?.hasAttribute('hidden')).toBeTrue();
    component.workspaceTab.set('request');
    harness.detectChanges();
    expect(runner.requestBody).toBe('{"edited":true}');
    expect(element.querySelector('app-endpoint-runner')?.hasAttribute('hidden')).toBeFalse();
    expect(api.runRequest).not.toHaveBeenCalled();
  });

  it('does not retain request/response state when selecting a different endpoint', async () => {
    permissions.add('endpoints.run');
    const { harness, component } = await render();
    component.selectEndpoint(second);
    harness.detectChanges();
    expect(api.getEndpoint).toHaveBeenCalledWith(second.id);
    expect(harness.routeNativeElement!.querySelectorAll('app-endpoint-runner').length).toBe(1);
  });

  it('keeps Viewer structural-only, without reconstructing catalogue text or mutation/execution actions', async () => {
    structuralOnly.set(true);
    const { element, component } = await render();
    expect(element.querySelector('.resource-endpoint-row')?.textContent).not.toContain(first.id);
    expect(element.querySelector('.resource-endpoint-row')?.textContent).not.toContain(first.path);
    expect(element.querySelector('.selected-resource-title')?.textContent).not.toContain(first.id);
    expect(element.querySelector('input[type="search"], app-endpoint-runner')).toBeNull();
    expect(element.textContent).not.toContain(first.summary!);
    expect(element.textContent).not.toContain('Order resource documentation');
    expect(element.textContent).not.toContain('endpoints.detail.changeHistory');
    expect(element.textContent).not.toContain('endpoints.detail.generateCode');
    component.onToggleFavorite(first);
    component.openSharePanelForEndpoint(first);
    component.toggleSelectionMode();
    component.copyEndpoint(first);
    expect(api.toggleFavorite).not.toHaveBeenCalled();
    expect(api.shareFavorites).not.toHaveBeenCalled();
    expect(component.showSharePanel()).toBeFalse();
    expect(component.selectionMode()).toBeFalse();
  });

  it('shows 403 as an explicit denied read without initializing a selected workspace', async () => {
    api.getEndpoints.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const { element } = await render();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('org.forbidden');
    expect(element.querySelector('app-endpoint-detail, app-endpoint-runner')).toBeNull();
  });

  it('does not turn a denied detail read into a successful empty editor', async () => {
    api.getEndpoint.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const { element } = await render();
    expect(element.querySelector('app-endpoint-detail [role="alert"]')?.textContent).toContain('org.forbidden');
  });

  it('renders loading and empty states without legacy structures', async () => {
    const pending = new Subject<ApiResponse<PagedResult<EndpointListItem>>>();
    api.getEndpoints.and.returnValue(pending);
    const { harness, element } = await render();
    expect(element.textContent).toContain('workspace.loading');
    pending.next({ success: true, data: page([]) });
    harness.detectChanges();
    expect(element.textContent).toContain('endpoints.noEndpoints');
    expect(element.textContent).toContain('workspace.selectHint');
    expect(element.querySelector('.accordion')).toBeNull();
  });

  it('keeps the search and endpoint filters visible in one panel and passes them to the unchanged endpoint API', async () => {
    const { element, component } = await render();
    const controls = element.querySelector('.explorer-controls');
    expect(controls?.querySelector('input[type="search"]')).not.toBeNull();
    expect(controls?.querySelectorAll('.explorer-filters p-dropdown').length).toBeGreaterThanOrEqual(3);
    expect(controls?.querySelector('button.pi-filter, .pi-filter')).toBeNull();
    component.onMethodChanged('POST');
    expect(api.getEndpoints).toHaveBeenCalledWith(jasmine.objectContaining({ method: 'POST', page: 1, pageSize: 100 }));
    component.onSystemChanged('system-a');
    expect(api.getEndpoints).toHaveBeenCalledWith(jasmine.objectContaining({ systemId: 'system-a' }));
  });

  it('preserves favorites, shared filters, selection and the existing share form', async () => {
    const { harness, component, element } = await render();
    component.toggleFavoritesFilter();
    expect(api.getEndpoints).toHaveBeenCalledWith(jasmine.objectContaining({ favoritesOnly: true }));
    component.toggleSharedFilter();
    expect(api.getEndpoints).toHaveBeenCalledWith(jasmine.objectContaining({ favoritesOnly: false, sharedWithMeOnly: true }));
    component.toggleSelectionMode();
    component.toggleSelection(first, new Event('change'));
    component.openSharePanelForSelected();
    harness.detectChanges();
    expect(element.querySelector('.share-panel')).not.toBeNull();
    component.shareTarget = 'recipient';
    component.doShare();
    expect(api.shareFavorites).toHaveBeenCalledWith({ targetUser: 'recipient', endpointIds: [first.id] });
    expect(component.selectionMode()).toBeFalse();
  });

  it('preserves pagination and clears filtered-out active endpoint content', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ ...first, id: `endpoint-${index}` }));
    api.getEndpoints.and.returnValue(of({ success: true, data: page(firstPage, 101) }));
    const { harness, component } = await render();
    expect(component.hasMore()).toBeTrue();
    api.getEndpoints.and.returnValue(of({ success: true, data: page([second], 101) }));
    component.loadMore();
    expect(api.getEndpoints).toHaveBeenCalledWith(jasmine.objectContaining({ page: 2 }));
    expect(component.endpoints().length).toBe(101);
    api.getEndpoints.and.returnValue(of({ success: true, data: page([]) }));
    component.onMethodChanged('DELETE');
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('app-endpoint-detail')).toBeNull();
    expect(component.activeEndpoint()).toBeNull();
  });

  it('shows a direct Integration Guide button only to authorized members and downloads on click', async () => {
    permissions.add('export.view');
    const { element } = await render();
    const button = element.querySelector<HTMLButtonElement>('.integration-guide-download')!;
    expect(button).not.toBeNull();
    expect(button.textContent).toContain('endpoints.export');
    button.click();
    expect(exportDoc.export).toHaveBeenCalledWith(jasmine.objectContaining({ type: 'system', label: 'All Endpoints' }));
  });

  it('does not expose the Integration Guide button without export permission', async () => {
    const { element } = await render();
    expect(element.querySelector('.integration-guide-download')).toBeNull();
  });

  it('preserves authorized contextual export and favorite commands', async () => {
    permissions.add('export.view');
    const { component } = await render();
    component.exportEndpoint(first);
    component.onToggleFavorite(first);
    expect(exportDoc.export).toHaveBeenCalledWith({ type: 'endpoints', label: 'GET /orders/{id}', endpointIds: [first.id] });
    expect(api.toggleFavorite).toHaveBeenCalledWith(first.id);
    expect(component.endpoints()[0].isFavorite).toBeTrue();
  });
});
