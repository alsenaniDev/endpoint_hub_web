import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError, NEVER } from 'rxjs';
import { ApiResponse, ApiStandardDto, ApiStandardRuleDto, ComplianceReportDto, PagedResult } from '../../core/models/models';
import { ApiService } from '../../core/services/api.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { LangService } from '../../core/services/lang.service';
import { TranslateService } from '../../core/services/translate.service';
import { GovernanceStandardsComponent } from './governance-standards/governance-standards.component';
import { By } from '@angular/platform-browser';
import { GovernancePerformanceComponent } from './governance-performance/governance-performance.component';
import { GovernanceDetailComponent } from './governance-detail/governance-detail.component';
import { ValidationRunnerComponent } from './validation-runner/validation-runner.component';
import { ComplianceReportComponent } from './compliance-report/compliance-report.component';

const standard: ApiStandardDto = {
  id: 'standard-a', name: 'API conventions', description: 'Private standard description',
  isActive: true, ruleCount: 2, assignmentCount: 1, createdAt: '2026-10-01T10:00:00Z'
};
const rule: ApiStandardRuleDto = {
  id: 'rule-a', standardId: standard.id, ruleName: 'Path conventions', ruleDescription: 'Private rule description',
  ruleType: 'Regex', target: 'Path', expression: '^/api/', severity: 'Error',
  errorMessage: 'Private failure message', suggestedFix: 'Private remediation',
  isActive: true, createdAt: standard.createdAt
};
const run = {
  id: 'run-a', standardId: standard.id, standardName: standard.name, status: 'Completed' as const,
  totalEndpoints: 2, passedEndpoints: 1, failedEndpoints: 1, overallComplianceScore: 50, createdAt: standard.createdAt
};
const report: ComplianceReportDto = {
  runId: run.id, standardId: standard.id, standardName: standard.name, runDate: standard.createdAt,
  totalEndpoints: 2, passedEndpoints: 1, failedEndpoints: 1, overallScore: 50,
  severityBreakdown: [{ severity: 'Error', failedCount: 1 }],
  endpointSummaries: [{
    endpointId: 'endpoint-a', path: '/private/path', method: 'GET', tag: 'Private tag',
    complianceScore: 50, passedRules: 1, failedRules: 1, skippedRules: 0, errors: 1, warnings: 0,
    violations: [{ id: 'finding-a', endpointId: 'endpoint-a', endpointPath: '/private/path',
      endpointMethod: 'GET', ruleId: rule.id, ruleName: rule.ruleName, ruleType: rule.ruleType,
      status: 'Failed', severity: 'Error', message: rule.errorMessage, suggestedFix: rule.suggestedFix }]
  }]
};
function paged<T>(items: T[], totalCount = items.length): PagedResult<T> {
  return { items, totalCount, pageNumber: 1, pageSize: 20, totalPages: Math.ceil(totalCount / 20),
    hasNextPage: totalCount > 20, hasPreviousPage: false };
}

describe('Governance policy presentation migration', () => {
  let api: jasmine.SpyObj<ApiService>;
  let permissions: Set<string>;
  let structural: ReturnType<typeof signal<boolean>>;
  let requireMutation: jasmine.Spy;

  beforeEach(async () => {
    permissions = new Set(['governance.view']);
    structural = signal(false);
    requireMutation = jasmine.createSpy().and.callFake((key: string) => !structural() && permissions.has(key));
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getGovernanceCatalog','installGovernancePack','getGovernanceOverview','getGovernanceEvidence','getGovernancePerformance','getGovernanceHistory','previewBatchValidation','runBatchValidation','previewValidation','getEndpoints','getSwaggerSources','getStandards', 'getStandard', 'getRules', 'getAssignments', 'getValidationRuns', 'getComplianceReport',
      'getTeams', 'getSystems', 'getEnvironments', 'createStandard', 'updateStandard', 'deleteStandard',
      'createRule', 'updateRule', 'deleteRule', 'createAssignment', 'removeAssignment', 'deleteValidationRun', 'runValidation'
    ]);
    api.getGovernanceOverview.and.returnValue(of({success:true,data:{standards:2,activeStandards:2,activeRules:3,assignedEndpoints:2,latestComplianceScore:50,latestTotalEndpoints:2,latestPassedEndpoints:1}}));
    api.previewValidation.and.returnValue(of({success:true,data:{activeRules:2,assignmentCount:1,endpointCount:2,systemCount:1,environmentCount:1,organizationWide:false}}));
    api.getEndpoints.and.returnValue(of({success:true,data:paged([])}));
    api.getSwaggerSources.and.returnValue(of({success:true,data:[]}));
    api.getStandards.and.returnValue(of({ success: true, data: paged([standard, { ...standard, id: 'standard-b', name: 'Response standards' }]) }));
    api.getStandard.and.callFake(id => of({ success: true, data: { ...standard, id,
      name: id === standard.id ? standard.name : 'Response standards' } }));
    api.getRules.and.returnValue(of({ success: true, data: [rule, { ...rule, id: 'rule-b',
      ruleName: 'Response schema', ruleType: 'ResponseSchema', target: 'ResponseSchema', isActive: false }] }));
    api.getAssignments.and.returnValue(of({ success: true, data: [{
      id: 'assignment-a', standardId: standard.id, standardName: standard.name,
      scope: 'Team', scopeId: 'team-a', scopeName: 'Private platform team'
    }] }));
    api.getValidationRuns.and.returnValue(of({ success: true, data: paged([run]) }));
    api.getComplianceReport.and.returnValue(of({ success: true, data: report }));
    api.getTeams.and.returnValue(of({ success: true, data: paged([]) }));
    api.getSystems.and.returnValue(of({ success: true, data: paged([]) }));
    api.getEnvironments.and.returnValue(of({ success: true, data: paged([]) }));
    api.createStandard.and.returnValue(of({ success: true, data: standard }));
    api.updateStandard.and.returnValue(of({ success: true, data: standard }));
    api.deleteStandard.and.returnValue(of({ success: true }));
    api.createRule.and.returnValue(of({ success: true, data: rule }));
    api.updateRule.and.returnValue(of({ success: true, data: rule }));
    api.deleteRule.and.returnValue(of({ success: true }));
    api.createAssignment.and.returnValue(of({ success: true }));
    api.removeAssignment.and.returnValue(of({ success: true }));
    api.deleteValidationRun.and.returnValue(of({ success: true }));
    api.runValidation.and.returnValue(of({ success: true, data: run }));
    await TestBed.configureTestingModule({
      imports: [NoopAnimationsModule, GovernanceStandardsComponent, GovernanceDetailComponent, ValidationRunnerComponent, ComplianceReportComponent],
      providers: [provideRouter([
        ...['governance', 'workbench/governance'].flatMap(path => [
          { path, component: GovernanceStandardsComponent },
          { path: `${path}/library`, component: GovernanceStandardsComponent, data:{governanceSection:'library'} },
          { path: `${path}/evidence`, component: GovernanceStandardsComponent, data:{governanceSection:'evidence'} },
          { path: `${path}/standards/:id`, component: GovernanceDetailComponent },
          { path: `${path}/validate`, component: ValidationRunnerComponent },
          { path: `${path}/runs/:runId/report`, component: ComplianceReportComponent }
        ])
      ]), { provide: ApiService, useValue: api },
      { provide: OrganizationContextService, useValue: {
        structuralOnly: structural, canMutate: () => !structural(),
        hasPermission: (key: string) => permissions.has(key), requireMutation,
        activeOrganization: signal({ id: 'org-a', name: 'Platform organization' }), activeOrganizationId: signal('org-a'), scopeChanges$: NEVER
      } },
      { provide: LangService, useValue: {lang: signal('en')} },
      { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }]
    }).compileComponents();
  });

  async function render(url = '/workbench/governance') {
    const harness = await RouterTestingHarness.create(url);
    harness.detectChanges();
    return { harness, element: harness.routeNativeElement! };
  }


  it('shows independent coverage and compliance and saved report links without treating absent evidence as passed',async()=>{
    api.getGovernanceEvidence.and.returnValue(of({success:true,data:{
      asOf:'2026-12-23T12:00:00Z',windowStart:'2026-11-23T12:00:00Z',endpoints:2,uncoveredEndpoints:1,
      counts:{applicable:10,passed:3,failed:1,missing:3,stale:1,unverified:1,notApplicable:1,verified:4,coverage:50,compliance:75},
      resources:[{teamId:'team-a',teamName:'Orders team',systemId:'system-a',systemName:'Orders',environmentId:'env-a',environmentName:'QA',endpoints:2,
        counts:{applicable:10,passed:3,failed:1,missing:3,stale:1,unverified:1,notApplicable:1,verified:4,coverage:50,compliance:75}}],
      findings:[{runId:'run-a',standardName:'Contract',ruleName:'Status code',path:'/orders',method:'POST',systemName:'Orders',environmentName:'QA',severity:'Error',evaluatedAt:'2026-12-23T12:00:00Z'}],totalFindings:1
    }}));
    const {harness}=await render();
    expect(harness.routeNativeElement!.querySelector('.evidence-dashboard')).toBeNull();
    expect(api.getGovernanceEvidence).not.toHaveBeenCalled();
    const entry=harness.routeNativeElement!.querySelector<HTMLAnchorElement>('.evidence-dashboard-entry')!;
    expect(entry.getAttribute('href')).toBe('/workbench/governance/evidence');
    entry.click();await harness.fixture.whenStable();harness.detectChanges();
    const element=harness.routeNativeElement!;
    expect(element.querySelector('.gov-explorer, app-standards-library')).toBeNull();
    const dashboard=element.querySelector('.evidence-dashboard')!;
    expect(dashboard.textContent).toContain('75%');
    expect(dashboard.textContent).toContain('50%');
    expect(dashboard.textContent).toContain('3 Missing');
    expect(dashboard.textContent).toContain('Orders team');
    expect(dashboard.querySelector('.evidence-finding a')?.getAttribute('href')).toContain('/workbench/governance/runs/run-a/report');
    const finding = dashboard.querySelector('.evidence-finding')!;
    expect(finding.getAttribute('role')).toBe('listitem');
    expect(finding.querySelector('.finding-severity')?.getAttribute('data-severity')).toBe('Error');
    expect(finding.querySelector('.finding-title strong')?.textContent).toBe('Status code');
    expect(finding.querySelector('.finding-context')?.textContent).toContain('Orders / QA');
    expect(finding.querySelector('.finding-method')?.textContent).toBe('POST');
    expect(finding.querySelector('.finding-operation code')?.textContent).toBe('/orders');
    expect(finding.querySelector('.finding-operation')?.getAttribute('dir')).toBe('ltr');
    expect(api.getGovernanceEvidence).toHaveBeenCalledOnceWith(undefined);
  });

  it('shows saved performance observations with endpoint read permission, without granting execution, separate from compliance',async()=>{
    api.getGovernanceEvidence.and.returnValue(of({success:true,data:{asOf:'2026-12-25T12:00:00Z',windowStart:'2026-12-01T12:00:00Z',endpoints:0,uncoveredEndpoints:0,
      counts:{applicable:0,passed:0,failed:0,missing:0,stale:0,unverified:0,notApplicable:0,verified:0,coverage:null,compliance:null},resources:[],findings:[],totalFindings:0}}));
    const {harness,element}=await render('/workbench/governance/evidence');
    expect(Array.from(element.querySelectorAll('button')).some(b=>b.textContent?.includes('Observed performance'))).toBeFalse();
    permissions.add('endpoints.view');expect(permissions.has('endpoints.run')).toBeFalse();structural.set(true);harness.detectChanges();structural.set(false);harness.detectChanges();
    const tab=Array.from(element.querySelectorAll<HTMLButtonElement>('.evidence-tabs button')).find(b=>b.textContent?.includes('Observed performance'))!;
    tab.click();harness.detectChanges();
    const component=harness.routeDebugElement!.query(By.directive(GovernancePerformanceComponent)).componentInstance as GovernancePerformanceComponent;
    component.endpoint='endpoint-a';
    harness.detectChanges();
    const workspaceLink=element.querySelector<HTMLAnchorElement>('a[href*="focusEndpoint"]');
    expect(workspaceLink?.getAttribute('href')).toContain('/workbench/endpoints?focusEndpoint=endpoint-a');
    api.getGovernancePerformance.and.returnValue(of({success:true,data:{asOf:'2026-12-25T12:00:00Z',since:'2026-12-24T12:00:00Z',targetMs:1000,samples:3,limited:false,successfulResponses:2,httpErrors:1,noHttpResponse:0,unmeasured:0,withinTarget:1,overTarget:1,latestSuccessfulMs:1500,medianMs:250,p95Ms:null,maxMs:1500,outcome:'Exceeded'}}));
    component.assess();harness.detectChanges();
    expect(api.getGovernancePerformance).toHaveBeenCalledOnceWith('endpoint-a',1000,7);
    expect(element.textContent).toContain('Problem: measured successful responses exceeded');
    expect(element.textContent).toContain('not an SLA certification');
    expect(element.textContent).not.toContain('Contract compliance');
    component.target=60001;component.reset();harness.detectChanges();
    expect(component.valid).toBeFalse();expect(component.data()).toBeNull();
  });

  it('does not load detailed evidence for structural-only members',async()=>{
    structural.set(true);
    const {element}=await render();
    expect(element.querySelector('.evidence-dashboard-entry')).toBeNull();
    expect(api.getGovernanceEvidence).not.toHaveBeenCalled();
  });

  it('refuses direct access to library and detailed evidence without required permissions',async()=>{
    const {harness}=await render('/workbench/governance/library');
    expect(harness.routeNativeElement!.querySelector('app-standards-library,.gov-explorer')).toBeNull();
    expect(api.getGovernanceCatalog).not.toHaveBeenCalled();
    structural.set(true);
    await harness.navigateByUrl('/workbench/governance/evidence');harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('app-governance-evidence,.gov-explorer')).toBeNull();
    expect(api.getGovernanceEvidence).not.toHaveBeenCalled();
  });


  it('opens historical runs separately from coverage, loads only the selected period and links the saved report',async()=>{
    api.getGovernanceEvidence.and.returnValue(of({success:true,data:{asOf:'2026-12-23T12:00:00Z',windowStart:'2026-11-23T12:00:00Z',endpoints:0,uncoveredEndpoints:0,
      counts:{applicable:0,passed:0,failed:0,missing:0,stale:0,unverified:0,notApplicable:0,verified:0,coverage:null,compliance:null},resources:[],findings:[],totalFindings:0}}));
    api.getGovernanceHistory.and.returnValue(of({success:true,data:paged([{runId:'run-a',standardName:'API conventions',scopeType:'Environment',scopeName:'Orders / QA',status:'Completed' as const,startedAt:'2026-12-23T12:00:00Z',totalEndpoints:2,passedEndpoints:1,failedEndpoints:1,unverifiedEndpoints:0,complianceScore:50}])}));
    const {element,harness}=await render('/workbench/governance/evidence');
    expect(api.getGovernanceHistory).not.toHaveBeenCalled();
    const entry=Array.from(element.querySelectorAll<HTMLButtonElement>('.evidence-tabs button')).find(x=>x.textContent?.includes('Evaluation history'))!;
    entry.click();harness.detectChanges();
    expect(element.querySelector('.evidence-dashboard')).toBeNull();
    expect(api.getGovernanceHistory).toHaveBeenCalledOnceWith(30,1,20);
    expect(element.querySelector('.history-row a')?.getAttribute('href')).toContain('/workbench/governance/runs/run-a/report');
    expect(element.textContent).toContain('Orders / QA');
    expect(element.querySelector('.report-export-actions')).toBeNull();
  });

  it('downloads the complete saved run CSV from the authorized report button',async()=>{
    permissions.add('export.view');
    const blobUrl=spyOn(URL,'createObjectURL').and.returnValue('blob:synthetic-governance-report');
    spyOn(HTMLAnchorElement.prototype,'click').and.stub();
    spyOn(URL,'revokeObjectURL').and.stub();
    const {element}=await render('/workbench/governance/runs/run-a/report');
    element.querySelector<HTMLButtonElement>('.report-export-actions button')!.click();
    expect(blobUrl).toHaveBeenCalledTimes(1);
    const blob=blobUrl.calls.mostRecent().args[0] as Blob;
    const csv=await blob.text();
    expect(csv).toContain('/private/path');
    expect(csv).toContain('Private remediation');
    expect(csv).not.toContain('run-a');
  });

  it('downloads a standalone HTML file instead of opening a print popup',async()=>{
    permissions.add('export.view');
    const blobUrl=spyOn(URL,'createObjectURL').and.returnValue('blob:synthetic-governance-html');
    const click=spyOn(HTMLAnchorElement.prototype,'click').and.stub();
    spyOn(URL,'revokeObjectURL').and.stub();
    const popup=spyOn(window,'open').and.returnValue(null);
    const {element}=await render('/workbench/governance/runs/run-a/report');
    const button=Array.from(element.querySelectorAll<HTMLButtonElement>('.report-export-actions button')).find(b=>b.textContent?.includes('Download HTML report'))!;
    button.click();
    expect(click).toHaveBeenCalled();expect(popup).not.toHaveBeenCalled();
    const blob=blobUrl.calls.mostRecent().args[0] as Blob;
    expect(blob.type).toContain('text/html');
    const html=await blob.text();expect(html).toContain('Visual overview');expect(html).toContain('/private/path');
    expect(html).not.toContain('run-a');
  });

  it('offers full report export only with export and governance read permissions',async()=>{
    const {element,harness}=await render('/workbench/governance/runs/run-a/report');
    expect(element.querySelector('.report-export-actions')).toBeNull();
    permissions.add('export.view');harness.detectChanges();
    expect(element.querySelector('.report-export-actions button')).not.toBeNull();
    structural.set(true);harness.detectChanges();
    expect(element.querySelector('.report-export-actions')).toBeNull();
  });

  it('shows unavailable evidence instead of an invented zero score',async()=>{
    api.getGovernanceEvidence.and.returnValue(of({success:false,message:'Too large'}));
    const {harness}=await render();
    expect(harness.routeNativeElement!.querySelector('.evidence-dashboard')).toBeNull();
    expect(api.getGovernanceEvidence).not.toHaveBeenCalled();
    const entry=harness.routeNativeElement!.querySelector<HTMLAnchorElement>('.evidence-dashboard-entry')!;
    expect(entry.getAttribute('href')).toBe('/workbench/governance/evidence');
    entry.click();await harness.fixture.whenStable();harness.detectChanges();
    const element=harness.routeNativeElement!;
    expect(element.querySelector('.gov-explorer, app-standards-library')).toBeNull();
    expect(element.querySelector('.evidence-dashboard [role=alert]')?.textContent).toContain('No partial score');
    expect(element.querySelector('.evidence-metrics')).toBeNull();
  });

  it('keeps the standards management workspace free of evidence panels', async () => {
    const { element } = await render();
    expect(element.querySelector('.card-grid, .page-header, .stats-row')).toBeNull();
    for (const selector of ['.gov-explorer', '.gov-policy-table', '.gov-policy-detail', 'app-governance-navigation']) {
      expect(element.querySelector(selector)).withContext(selector).not.toBeNull();
    }
    expect(element.querySelector('.gov-evidence,.gov-metrics,.evidence-dashboard')).toBeNull();
    expect(element.textContent).toContain('Platform organization');
    expect(api.getStandard).toHaveBeenCalledWith(standard.id);
    expect(api.getTeams).not.toHaveBeenCalled();
    expect(api.runValidation).not.toHaveBeenCalled();
  });

  it('retains the legacy standards composition without embedding new details', async () => {
    const { element } = await render('/governance');
    expect(element.querySelector('.card-grid')).not.toBeNull();
    expect(element.querySelector('.gov-explorer')).toBeNull();
    expect(api.getStandard).not.toHaveBeenCalled();
  });

  it('temporarily hides PDF import for an authorized owner while preserving manual governance', async () => {
    permissions.add('governance.manage');
    const { harness, element } = await render();
    expect(element.textContent).not.toContain('gov.importPdf');
    expect(element.textContent).toContain('gov.newStandard');
    const component = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    component.openImport();
    harness.detectChanges();
    expect(component.showImport).toBeFalse();
    expect(element.querySelector('app-standard-document-import')).toBeNull();
    component.showImport = true;
    harness.detectChanges();
    expect(element.querySelector('app-standard-document-import')).toBeNull();
    expect(element.querySelector('.gov-explorer')).not.toBeNull();
    api.getStandards.and.returnValue(of({success:true,data:paged([])}));
    component.load();
    harness.detectChanges();
    expect(element.textContent).not.toContain('gov.importPdf');
    expect(element.querySelector('.gov-state .btn-primary')).not.toBeNull();
    await harness.navigateByUrl('/governance');
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).not.toContain('gov.importPdf');
    expect(harness.routeNativeElement!.textContent).toContain('New Standard');
  });

  it('shows library only to a manager, reviews source and saves selected checks into a new standard', async () => {
    const initial=await render();
    expect(initial.element.querySelector('.standards-library-button')).toBeNull();
    permissions.add('governance.manage');
    await initial.harness.navigateByUrl('/governance');
    await initial.harness.navigateByUrl('/workbench/governance');
    initial.harness.detectChanges();
    const {harness}=initial;let element=harness.routeNativeElement!;
    const sample={id:'oas-path-slash-v1',nameEn:'Relative path',nameAr:'المسار',descriptionEn:'Starts with slash',descriptionAr:'شرطة مائلة',
      reference:'OpenAPI 3.1.1',sourceUrl:'https://spec.openapis.org/oas/v3.1.1.html',target:'Path' as const,severity:'Error' as const,fixEn:'Use slash',fixAr:'أضف الشرطة'};
    api.getGovernanceCatalog.and.returnValue(of({success:true,data:[{id:'openapi-core-v1',nameEn:'OpenAPI checks',nameAr:'فحوص OpenAPI',descriptionEn:'Review',descriptionAr:'مراجعة',kind:'Technical',version:'1.0',rules:[sample,{...sample,id:'oas-responses-v1'}]}]}));
    api.installGovernancePack.and.returnValue(of({success:true,data:{...standard,id:'installed',name:'OpenAPI checks'}}));
    element.querySelector<HTMLAnchorElement>('.standards-library-button')!.click();await harness.fixture.whenStable();harness.detectChanges();
    element=harness.routeNativeElement!;
    expect(element.querySelector('.gov-explorer,.evidence-dashboard')).toBeNull();
    expect(element.querySelectorAll('.pack-card').length).toBe(1);
    const library=element.querySelector<HTMLElement>('.library')!;
    const page=element.querySelector<HTMLElement>('.governance-catalog')!;
    page.style.width='390px';page.dir='rtl';
    expect(library.scrollWidth).toBeLessThanOrEqual(library.clientWidth+1);
    expect(library.querySelector('.pack-card')!.getBoundingClientRect().width).toBeLessThanOrEqual(library.getBoundingClientRect().width);
    element.querySelector<HTMLButtonElement>('.pack-card button')!.click();harness.detectChanges();
    expect(element.querySelector('.rule-source a')?.getAttribute('href')).toContain('spec.openapis.org');
    expect(element.querySelector('.standard-name-label > .required')?.textContent).toBe('*');
    expect(element.querySelector('.standard-name input')?.hasAttribute('required')).toBeTrue();
    expect(getComputedStyle(element.querySelector<HTMLElement>('app-governance-navigation')!).marginBlockEnd).toBe('16px');
    element.querySelectorAll<HTMLInputElement>('.rule-card input')[1].click();harness.detectChanges();
    element.querySelector<HTMLButtonElement>('.review-footer button')!.click();harness.detectChanges();
    expect(api.installGovernancePack).toHaveBeenCalledWith({packId:'openapi-core-v1',name:'OpenAPI checks',ruleIds:['oas-path-slash-v1'],language:'en'});
    await harness.fixture.whenStable();harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('app-standards-library')).toBeNull();
  });

  it('shows actual installed and enabled rule counts, and labels missing installation evidence as unknown',async()=>{
    permissions.add('governance.manage');
    const rule={id:'rule-a-v1',nameEn:'First check',nameAr:'الأول',descriptionEn:'Review',descriptionAr:'مراجعة',
      reference:'OpenAPI 3.1.1',sourceUrl:'https://spec.openapis.org/',target:'Path' as const,severity:'Error' as const,fixEn:'Fix',fixAr:'إصلاح'};
    const pack={id:'pack-a',nameEn:'First pack',nameAr:'الأولى',descriptionEn:'Review',descriptionAr:'مراجعة',kind:'Technical',version:'1.0',rules:[rule,{...rule,id:'rule-b-v1'}]};
    api.getGovernanceCatalog.and.returnValue(of({success:true,data:[
      {...pack,installation:{installedRuleIds:[rule.id],enabledRuleIds:[rule.id],organizationWideRuleIds:[rule.id],assignedRuleIds:[]}},
      {...pack,id:'pack-b',installation:{installedRuleIds:[],enabledRuleIds:[],organizationWideRuleIds:[],assignedRuleIds:[]}},
      {...pack,id:'pack-c'}
    ]}));
    const {harness,element}=await render('/workbench/governance/library');
    const cards=element.querySelectorAll('.pack-card');
    expect(cards[0].querySelector('.pack-status')?.textContent).toContain('Partially enabled');
    expect(cards[0].querySelector('.pack-state-counts')?.textContent).toContain('1 / 2 installed');
    expect(cards[0].textContent).toContain('Organization-wide checks');
    expect(cards[1].querySelector('.pack-status')?.textContent).toContain('Not installed');
    expect(cards[2].querySelector('.pack-status')?.textContent).toContain('Status unavailable');
    cards[0].querySelector<HTMLButtonElement>('button')!.click();harness.detectChanges();
    const states=Array.from(element.querySelectorAll('.rule-installation')).map(x=>x.textContent);
    expect(states).toEqual(['Enabled','Not installed']);
    expect(Array.from(element.querySelectorAll<HTMLInputElement>('.rule-choice input')).map(x=>x.checked)).toEqual([false,true]);
  });

  it('focuses an installed standard even when it is outside the first catalogue page',async()=>{
    const installed={...standard,id:'installed',name:'Zebra checks'};
    api.getStandard.and.returnValue(of({success:true,data:installed}));
    api.getStandards.and.callFake(search=>of({success:true,data:paged(search==='Zebra checks'?[installed]:[standard])}));
    const {element}=await render('/workbench/governance?standardId=installed');
    expect(api.getStandards).toHaveBeenCalledWith(undefined,undefined,1,20);
    expect(element.querySelectorAll('.gov-resource').length).toBe(2);
    expect(element.querySelector('.gov-resource-list')?.textContent).toContain(standard.name);
    expect(element.querySelector('.gov-resource.selected')?.textContent).toContain('Zebra checks');
  });

  it('keeps library controls read-only and displays the referenced source', async () => {
    permissions.add('governance.manage');
    const libraryRule={...rule,ruleType:'CatalogCheck' as const,expression:'oas-path-slash-v1',sourceReference:'OpenAPI 3.1.1',sourceUrl:'https://spec.openapis.org/'};
    api.getRules.and.returnValue(of({success:true,data:[libraryRule]}));
    const {harness,element}=await render('/workbench/governance/standards/standard-a');
    expect(element.querySelector('.gov-policy-detail a')?.getAttribute('href')).toContain('spec.openapis.org');
    const component=harness.routeDebugElement!.componentInstance as GovernanceDetailComponent;
    component.openRuleForm(libraryRule);harness.detectChanges();
    expect(component.showRuleForm).toBeFalse();
    expect(element.querySelector('.gov-policy-detail')?.textContent).toContain('Read-only library control');
    component.deleteRule(libraryRule.id);
    expect(api.updateRule).not.toHaveBeenCalled();
    expect(api.deleteRule).not.toHaveBeenCalled();
  });

  it('selects another standard using the same scoped detail component', async () => {
    const { harness, element } = await render();
    (element.querySelectorAll('.gov-resource')[1] as HTMLButtonElement).click();
    harness.detectChanges();
    expect(api.getStandard).toHaveBeenCalledWith('standard-b');
    expect(element.querySelector('.gov-context h2')?.textContent).toContain('Response standards');
  });

  it('selects policies and filters their existing targets and active state locally', async () => {
    const { harness, element } = await render();
    const search = element.querySelector('.gov-table-tools input') as HTMLInputElement;
    search.value = 'ResponseSchema';
    search.dispatchEvent(new Event('input'));
    harness.detectChanges();
    expect(element.querySelectorAll('.gov-policy-table tbody tr').length).toBe(1);
    (element.querySelector('.gov-policy-select') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(element.querySelector('.gov-policy-detail')?.textContent).not.toContain('rule-b');
    expect(api.runValidation).not.toHaveBeenCalled();
  });

  it('keeps the standards panels side by side on laptop widths and stacks them on narrow RTL layouts', async () => {
    const { element } = await render();
    const page = element.querySelector('.governance-catalog') as HTMLElement;
    const grid = page.querySelector('.gov-layout') as HTMLElement;
    page.style.width = '1050px';
    expect(getComputedStyle(grid).gridTemplateColumns.split(' ').length).toBe(2);
    const header = page.querySelector('.gov-header') as HTMLElement;
    const actions = header.querySelector('.gov-actions') as HTMLElement;
    expect(Math.abs(header.getBoundingClientRect().right - actions.getBoundingClientRect().right)).toBeLessThan(2);
    page.dir = 'rtl';
    expect(Math.abs(header.getBoundingClientRect().left - actions.getBoundingClientRect().left)).toBeLessThan(2);
    page.style.width = '360px';
    const nav=page.querySelector<HTMLElement>('.gov-journey')!;
    expect(nav.scrollWidth).toBeLessThanOrEqual(nav.clientWidth+1);
    expect(getComputedStyle(grid).gridTemplateColumns.split(' ').length).toBe(1);
    expect(getComputedStyle(grid.querySelector<HTMLElement>('.gov-mobile-picker')!).display).not.toBe('none');
    expect(getComputedStyle(grid.querySelector<HTMLElement>('.gov-resource-list')!).display).toBe('none');
    expect((grid.querySelector('.gov-explorer p-dropdown') as HTMLElement).getBoundingClientRect().width).toBeLessThanOrEqual(360);
  });

  it('applies the existing server search and status filters while resetting pagination', async () => {
    const { harness, element } = await render();
    const component = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    component.page = 3;
    const search = element.querySelector('.gov-explorer input') as HTMLInputElement;
    search.value = 'API';
    search.dispatchEvent(new Event('input'));
    expect(api.getStandards).toHaveBeenCalledWith('API', undefined, 1, 20);
    const statusDropdown = element.querySelector('.gov-explorer p-dropdown .p-dropdown') as HTMLElement;
    statusDropdown.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    (Array.from(document.querySelectorAll('.p-dropdown-item'))[1] as HTMLElement).click();
    harness.detectChanges();
    expect(api.getStandards).toHaveBeenCalledWith('API', true, 1, 20);
  });

  it('preserves server pagination', async () => {
    api.getStandards.and.returnValue(of({ success: true, data: paged([standard], 41) }));
    const { harness } = await render();
    const component = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    component.next();
    expect(api.getStandards).toHaveBeenCalledWith(undefined, undefined, 2, 20);
    component.prev();
    expect(component.page).toBe(1);
  });

  it('renders loading and an honest empty state without a create action for read-only capabilities', async () => {
    const pending = new Subject<ApiResponse<PagedResult<ApiStandardDto>>>();
    api.getStandards.and.returnValue(pending);
    const { harness, element } = await render();
    expect(element.textContent).toContain('gov.loading');
    pending.next({ success: true, data: paged([]) });
    harness.detectChanges();
    expect(element.textContent).toContain('gov.emptyTitle');
    expect(element.querySelector('.gov-state .btn-primary')).toBeNull();
    expect(api.getStandard).not.toHaveBeenCalled();
  });

  it('shows backend forbidden, clears the workspace, and can retry after a failed read', async () => {
    api.getStandards.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const { harness, element } = await render();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('org.forbidden');
    expect(element.querySelector('.gov-policy-table')).toBeNull();
    api.getStandards.and.returnValue(of({ success: true, data: paged([standard]) }));
    (harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent).load();
    harness.detectChanges();
    expect(element.querySelector('.gov-policy-table')).not.toBeNull();
  });

  it('does not treat an unsuccessful API response as a successful empty state', async () => {
    api.getStandards.and.returnValue(of({ success: false }));
    const { element } = await render();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(element.textContent).not.toContain('gov.emptyTitle');
  });

  it('redacts arbitrary policy text and configuration for a structural-only Viewer', async () => {
    structural.set(true);
    const { harness, element } = await render();
    expect(element.textContent).not.toContain(standard.id);
    expect(element.textContent).not.toContain(rule.id);
    for (const text of [standard.name, standard.description!, rule.ruleName, rule.ruleDescription!,
      rule.expression!, rule.errorMessage, rule.suggestedFix!]) expect(element.textContent).not.toContain(text);
    expect(element.querySelector('input[type="search"], .gov-resource-actions, .gov-code')).toBeNull();
    (element.querySelectorAll('.gov-tabs button')[1] as HTMLButtonElement).click();
    harness.detectChanges();
    expect(element.textContent).not.toContain('team-a');
    expect(element.textContent).not.toContain('Private platform team');
    expect(api.getTeams).not.toHaveBeenCalled();
  });

  it('refuses standard mutation callbacks without permission', async () => {
    const { harness } = await render();
    const component = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    component.openForm(standard);
    component.form.setValue({ name: 'Changed', description: '', isActive: true });
    component.submit();
    component.delete(standard.id);
    expect(component.showForm).toBeFalse();
    expect(api.createStandard).not.toHaveBeenCalled();
    expect(api.updateStandard).not.toHaveBeenCalled();
    expect(api.deleteStandard).not.toHaveBeenCalled();
    expect(requireMutation).toHaveBeenCalledWith('governance.manage');
  });

  it('preserves authorized standard validation, payload and drawer submission', async () => {
    permissions.add('governance.manage');
    const { harness, element } = await render();
    const component = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    component.openForm();
    harness.detectChanges();
    expect(element.querySelector('.gov-drawer[role="dialog"]')).not.toBeNull();
    component.submit();
    expect(api.createStandard).not.toHaveBeenCalled();
    component.form.setValue({ name: 'New policy standard', description: 'Description', isActive: true });
    component.submit();
    expect(api.createStandard).toHaveBeenCalledWith({ name: 'New policy standard', description: 'Description', isActive: true });
    expect(component.showForm).toBeFalse();
  });

  it('keeps an unsuccessful standard save open and exposes the error', async () => {
    permissions.add('governance.manage');
    api.updateStandard.and.returnValue(of({ success: false }));
    const { harness } = await render();
    const component = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    component.openForm(standard);
    component.submit();
    expect(component.showForm).toBeTrue();
    expect(component.errorKey()).not.toBeNull();
    expect(component.saving()).toBeFalse();
  });

  it('shows an in-app confirmation and does not delete when cancelled', async () => {
    permissions.add('governance.manage');
    const { harness, element } = await render();
    const native = spyOn(window, 'confirm');
    const component = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    component.delete(standard.id);harness.detectChanges();
    const dialog=element.querySelector('[role="alertdialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain(standard.name);
    expect(api.deleteStandard).not.toHaveBeenCalled();
    dialog.querySelector<HTMLButtonElement>('button.btn-secondary')!.click();harness.detectChanges();
    expect(element.querySelector('[role="alertdialog"]')).toBeNull();
    expect(api.deleteStandard).not.toHaveBeenCalled();
    expect(native).not.toHaveBeenCalled();
    component.delete(standard.id);harness.detectChanges();
    permissions.delete('governance.manage');
    component.confirmDelete();
    expect(api.deleteStandard).not.toHaveBeenCalled();
  });

  it('loads the parallel detail route and keeps evaluation/report links inside Workbench', async () => {
    permissions.add('governance.run');
    const { harness, element } = await render('/workbench/governance/standards/standard-a');
    expect(element.querySelector('a[href="/workbench/governance/validate?standardId=standard-a"]')).not.toBeNull();
    const component = harness.routeDebugElement!.componentInstance as GovernanceDetailComponent;
    component.activeTab = 'runs';
    harness.detectChanges();
    expect(element.querySelector('a[href="/workbench/governance/runs/run-a/report"]')).not.toBeNull();
    expect(api.runValidation).not.toHaveBeenCalled();
  });

  it('shows explicit detail-read errors instead of stale policy content', async () => {
    api.getRules.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const { element } = await render('/workbench/governance/standards/standard-a');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('org.forbidden');
    expect(element.querySelector('.gov-policy-table')).toBeNull();
  });

  it('preserves rule validation, edit payload and assignment callbacks under existing management permission', async () => {
    permissions.add('governance.manage');
    const { harness } = await render('/workbench/governance/standards/standard-a');
    const component = harness.routeDebugElement!.componentInstance as GovernanceDetailComponent;
    component.openRuleForm();
    component.submitRule();
    expect(api.createRule).not.toHaveBeenCalled();
    component.openRuleForm(rule);
    component.submitRule();
    expect(api.updateRule).toHaveBeenCalledWith(rule.id, jasmine.objectContaining({
      ruleName: rule.ruleName, expression: rule.expression, severity: rule.severity, target: rule.target
    }));
    component.openAssignmentForm();
    component.assignmentForm.patchValue({ scope: 'Team', scopeId: 'team-a' });
    component.submitAssignment();
    expect(api.createAssignment).toHaveBeenCalledWith(standard.id, { scope: 'Team', scopeId: 'team-a' });
  });

  it('creates a guided POST status-code rule with an explicit typed contract',async()=>{
    permissions.add('governance.manage');
    const {harness,element}=await render('/workbench/governance/standards/standard-a');
    const component=harness.routeDebugElement!.componentInstance as GovernanceDetailComponent;
    component.openRuleForm();harness.detectChanges();
    expect(element.querySelector('.gov-rule-types')).not.toBeNull();
    component.selectCheck('status');component.configureCheck();harness.detectChanges();
    expect(element.querySelector('.gov-rule-examples')).not.toBeNull();
    expect(component.previewText).toContain('201');component.submitRule();
    expect(api.createRule).toHaveBeenCalledWith(standard.id,jasmine.objectContaining({
      ruleType:'StatusCode',target:'StatusCode',expression:'{"method":"POST","required":["201"]}'
    }));
    component.openRuleForm();component.selectCheck('status');component.configureCheck();component.guided.values=[];
    api.createRule.calls.reset();component.submitRule();expect(api.createRule).not.toHaveBeenCalled();
  });

  it('blocks direct rule, assignment and run deletion callbacks for Viewer', async () => {
    structural.set(true);
    permissions.add('governance.manage');
    const { harness } = await render('/workbench/governance/standards/standard-a');
    const component = harness.routeDebugElement!.componentInstance as GovernanceDetailComponent;
    component.openRuleForm(rule);
    component.submitRule();
    component.deleteRule(rule.id);
    component.openAssignmentForm();
    component.submitAssignment();
    component.removeAssignment('assignment-a');
    component.deleteRun(run.id);
    expect(component.showRuleForm || component.showAssignmentForm).toBeFalse();
    for (const method of [api.updateRule, api.deleteRule, api.createAssignment, api.removeAssignment, api.deleteValidationRun]) {
      expect(method).not.toHaveBeenCalled();
    }
  });

  it('preserves validation scope payload and renders only returned run results', async () => {
    permissions.add('governance.run');
    const { harness, element } = await render('/workbench/governance/validate?standardId=standard-a');
    const component = harness.routeDebugElement!.componentInstance as ValidationRunnerComponent;
    expect(component.form.value.standardId).toBe(standard.id);
    expect(api.runValidation).not.toHaveBeenCalled();
    component.form.patchValue({ scopeType: 'endpoint', scopeEndpointId: 'endpoint-a' });
    component.run();
    harness.detectChanges();
    expect(api.runValidation).toHaveBeenCalledWith({ standardId: standard.id, scopeEndpointId: 'endpoint-a' });
    expect(element.textContent).toContain('Completed');
    expect(element.querySelector('.result-stats')).toBeNull();
    component.viewReport();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('.gov-finding')).not.toBeNull();
  });

  it('opens combined evaluation directly from the standards page for an authorized runner', async () => {
    permissions.add('governance.run');permissions.add('systems.view');
    const {harness,element}=await render();
    const link=element.querySelector<HTMLAnchorElement>('.batch-validate-entry')!;
    expect(link.getAttribute('href')).toContain('mode=batch');
    link.click();await harness.fixture.whenStable();harness.detectChanges();
    const c=harness.routeDebugElement!.componentInstance as ValidationRunnerComponent;
    expect(c.batchMode).toBeTrue();expect(c.scopeType).toBe('system');expect(c.readyToRun).toBeFalse();
    expect(api.runBatchValidation).not.toHaveBeenCalled();
  });

  it('previews all applicable standards and presents independent reports, including a skipped standard', async () => {
    permissions.add('governance.run');permissions.add('systems.view');
    const rows=[{standardId:standard.id,standardName:standard.name,activeRules:2,endpointCount:2,assignmentCount:0,outcome:'Ready' as const},
      {standardId:'standard-b',standardName:'HTTP standards',activeRules:5,endpointCount:2,assignmentCount:1,outcome:'Ready' as const},
      {standardId:'standard-c',standardName:'Other resource',activeRules:3,endpointCount:0,assignmentCount:1,outcome:'OutOfScope' as const}];
    api.previewBatchValidation.and.returnValue(of({success:true,data:{planKey:'batch-key',standards:rows,totalChecks:14,eligibleStandards:2,canRun:true}}));
    api.runBatchValidation.and.returnValue(of({success:true,data:{completed:2,failed:0,skipped:1,plannedChecks:14,standards:[
      {standardId:standard.id,standardName:standard.name,outcome:'Completed',run},
      {standardId:'standard-b',standardName:'HTTP standards',outcome:'Completed',run:{...run,id:'run-b',standardId:'standard-b',standardName:'HTTP standards',overallComplianceScore:100}},
      {standardId:'standard-c',standardName:'Other resource',outcome:'Skipped',message:'OutOfScope'}]}}));
    const {harness,element}=await render('/workbench/governance/validate');
    const c=harness.routeDebugElement!.componentInstance as ValidationRunnerComponent;
    element.querySelectorAll<HTMLButtonElement>('.batch-mode button')[1].click();harness.detectChanges();
    expect(c.batchMode).toBeTrue();expect(c.scopeType).toBe('system');expect(c.readyToRun).toBeFalse();
    expect(api.previewBatchValidation).not.toHaveBeenCalled();c.run();expect(api.runBatchValidation).not.toHaveBeenCalled();
    c.form.patchValue({scopeSystemId:'system-a'});harness.detectChanges();
    expect(api.previewBatchValidation).toHaveBeenCalledWith({scopeSystemId:'system-a'});expect(c.readyToRun).toBeTrue();
    expect(element.querySelectorAll('.batch-row').length).toBe(3);
    c.run();harness.detectChanges();
    expect(api.runBatchValidation).toHaveBeenCalledWith({scopeSystemId:'system-a'},'batch-key');
    expect(api.runValidation).not.toHaveBeenCalled();
    expect(element.querySelectorAll('.batch-result-card').length).toBe(3);
    expect(element.querySelectorAll('.batch-result-card a').length).toBe(2);
    expect(element.querySelector('.batch-result-card a')?.getAttribute('href')).toContain('/runs/run-a/report');
    expect(element.textContent).toContain('Not evaluated');
  });

  it('invalidates old batch previews when the user changes resource and rejects an unavailable batch', async () => {
    permissions.add('governance.run');permissions.add('systems.view');
    const previous=new Subject<any>();
    api.previewBatchValidation.and.callFake(scope=>scope.scopeSystemId==='system-old'?previous:of({success:true,data:{planKey:'new',standards:[],totalChecks:0,eligibleStandards:0,canRun:false,message:'No active standards'}}));
    const {harness}=await render('/workbench/governance/validate');const c=harness.routeDebugElement!.componentInstance as ValidationRunnerComponent;
    c.selectMode(true);c.form.patchValue({scopeSystemId:'system-old'});expect(c.previewLoading()).toBeTrue();
    c.form.patchValue({scopeSystemId:'system-new'});
    previous.next({success:true,data:{planKey:'stale',standards:[],totalChecks:1,eligibleStandards:1,canRun:true}});
    expect(c.batchPreview()?.planKey).toBe('new');expect(c.readyToRun).toBeFalse();c.run();expect(api.runBatchValidation).not.toHaveBeenCalled();
  });

  it('previews the exact selected scope and prevents incomplete or zero endpoint execution',async()=>{
    permissions.add('governance.run');permissions.add('endpoints.view');
    const {harness}=await render('/workbench/governance/validate?standardId=standard-a');
    const c=harness.routeDebugElement!.componentInstance as ValidationRunnerComponent;
    expect(c.preview()?.endpointCount).toBe(2);
    c.setScope('endpoint');c.run();expect(api.runValidation).not.toHaveBeenCalled();
    api.previewValidation.and.returnValue(of({success:true,data:{activeRules:2,assignmentCount:1,endpointCount:0,systemCount:0,environmentCount:0,organizationWide:false}}));
    c.form.patchValue({scopeEndpointId:'endpoint-a'});c.run();
    expect(api.previewValidation).toHaveBeenCalledWith({standardId:standard.id,scopeEndpointId:'endpoint-a'});
    expect(api.runValidation).not.toHaveBeenCalled();
  });

  it('refuses evaluation without its mutation permission', async () => {
    const { harness, element } = await render('/workbench/governance/validate');
    const component = harness.routeDebugElement!.componentInstance as ValidationRunnerComponent;
    component.form.patchValue({ standardId: standard.id });
    component.run();
    expect(api.runValidation).not.toHaveBeenCalled();
    expect(element.textContent).toContain('gov.evaluationUnavailable');
  });

  it('surfaces scope-load failures and unsuccessful validation responses', async () => {
    permissions.add('governance.run');
    permissions.add('teams.view');
    api.getTeams.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    api.runValidation.and.returnValue(of({ success: false, message: 'Validation rejected' }));
    const { harness } = await render('/workbench/governance/validate');
    const component = harness.routeDebugElement!.componentInstance as ValidationRunnerComponent;
    expect(component.errorKey()).toBe('org.forbidden');
    component.form.patchValue({ standardId: standard.id });
    component.run();
    expect(component.errorMessage).toBe('Validation rejected');
    expect(component.result()).toBeNull();
  });

  it('renders findings with existing severity/path filters and expandable remediation', async () => {
    const { harness, element } = await render('/workbench/governance/runs/run-a/report');
    const component = harness.routeDebugElement!.componentInstance as ComplianceReportComponent;
    expect(element.querySelector('.stats-row, .stat-card')).toBeNull();
    expect(element.querySelectorAll('.gov-metric').length).toBe(4);
    component.toggleEndpoint('endpoint-a');
    harness.detectChanges();
    expect(element.textContent).toContain(rule.suggestedFix!);
    component.filterSeverity = 'Critical';
    harness.detectChanges();
    expect(element.textContent).toContain('gov.noMatches');
  });

  it('shows an unevaluated score on the run, history, and report without displaying 0% or 100%', async () => {
    permissions.add('governance.run');
    const skippedRun = { ...run, passedEndpoints: 0, failedEndpoints: 0, overallComplianceScore: null };
    api.runValidation.and.returnValue(of({ success: true, data: skippedRun }));
    api.getValidationRuns.and.returnValue(of({ success: true, data: paged([skippedRun]) }));
    api.getComplianceReport.and.returnValue(of({ success: true, data: {
      ...report, passedEndpoints: 0, failedEndpoints: 0, overallScore: null, severityBreakdown: [],
      endpointSummaries: [{ ...report.endpointSummaries[0], complianceScore: null, passedRules: 0,
        failedRules: 0, skippedRules: 1, errors: 0, violations: [] }]
    } }));
    const { harness } = await render('/workbench/governance/validate?standardId=standard-a');
    (harness.routeDebugElement!.componentInstance as ValidationRunnerComponent).run();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('gov.notEvaluated');
    expect(harness.routeNativeElement?.textContent).not.toMatch(/(?:0|100)%/);
    await harness.navigateByUrl('/workbench/governance/standards/standard-a');
    (harness.routeDebugElement!.componentInstance as GovernanceDetailComponent).activeTab = 'runs';
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('gov.notEvaluated');
    await harness.navigateByUrl('/governance/runs/run-a/report');
    expect(harness.routeNativeElement?.textContent).toContain('gov.notEvaluated');
    expect(harness.routeNativeElement?.querySelector('.score-fill')).toBeNull();
    expect(harness.routeNativeElement?.textContent).toContain('gov.skippedWarning');
  });

  it('redacts endpoint paths, rule text and remediation in structural findings', async () => {
    structural.set(true);
    const { harness, element } = await render('/workbench/governance/runs/run-a/report');
    const component = harness.routeDebugElement!.componentInstance as ComplianceReportComponent;
    component.toggleEndpoint('endpoint-a');
    harness.detectChanges();
    expect(element.textContent).not.toContain('endpoint-a');
    expect(element.textContent).not.toContain(rule.id);
    for (const text of ['/private/path', standard.name, rule.ruleName, rule.errorMessage, rule.suggestedFix!]) {
      expect(element.textContent).not.toContain(text);
    }
  });

  it('preserves legacy detail and report routes', async () => {
    const { harness, element } = await render('/governance/standards/standard-a');
    expect(element.querySelector('.stats-row')).not.toBeNull();
    await harness.navigateByUrl('/governance/runs/run-a/report');
    expect(harness.routeNativeElement?.querySelector('.stats-row')).not.toBeNull();
  });

  it('cancels late catalogue reads on component destruction', async () => {
    const pending = new Subject<ApiResponse<PagedResult<ApiStandardDto>>>();
    api.getStandards.and.returnValue(pending);
    const { harness } = await render();
    const component = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    harness.fixture.destroy();
    pending.next({ success: true, data: paged([standard]) });
    expect(component.standards()).toEqual([]);
  });

  it('cancels obsolete detail reads when another standard is selected', async () => {
    const pending = new Subject<ApiResponse<ApiStandardDto>>();
    api.getStandard.and.callFake(id => id === standard.id ? pending
      : of({ success: true, data: { ...standard, id, name: 'Response standards' } }));
    const { harness, element } = await render();
    (element.querySelectorAll('.gov-resource')[1] as HTMLButtonElement).click();
    harness.detectChanges();
    pending.next({ success: true, data: standard });
    harness.detectChanges();
    expect(element.querySelector('.gov-context h2')?.textContent).toContain('Response standards');
  });

  it('only deletes standards, rules, assignments and runs after an in-app confirm action', async () => {
    permissions.add('governance.manage');
    const native = spyOn(window, 'confirm');
    const { harness } = await render();
    const parent=harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    parent.delete(standard.id);harness.detectChanges();
    expect(api.deleteStandard).not.toHaveBeenCalled();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('[role="alertdialog"] .btn-danger')!.click();
    harness.detectChanges();
    expect(api.deleteStandard).toHaveBeenCalledOnceWith(standard.id);
    await harness.navigateByUrl('/workbench/governance/standards/standard-a');
    const component = harness.routeDebugElement!.componentInstance as GovernanceDetailComponent;
    const confirm = () => {harness.detectChanges();harness.routeNativeElement!.querySelector<HTMLButtonElement>('[role="alertdialog"] .btn-danger')!.click();harness.detectChanges();};
    component.deleteRule(rule.id);expect(api.deleteRule).not.toHaveBeenCalled();confirm();
    component.removeAssignment('assignment-a');expect(api.removeAssignment).not.toHaveBeenCalled();confirm();
    component.deleteRun(run.id);expect(api.deleteValidationRun).not.toHaveBeenCalled();confirm();
    expect(api.deleteRule).toHaveBeenCalledOnceWith(rule.id);
    expect(api.removeAssignment).toHaveBeenCalledOnceWith('assignment-a');
    expect(api.deleteValidationRun).toHaveBeenCalledOnceWith(run.id);
    expect(native).not.toHaveBeenCalled();
  });

  it('refreshes resource counts without destroying the current detail tab', async () => {
    permissions.add('governance.manage');
    const { harness, element } = await render();
    (element.querySelectorAll('.gov-tabs button')[1] as HTMLButtonElement).click();
    harness.detectChanges();
    const parent = harness.routeDebugElement!.componentInstance as GovernanceStandardsComponent;
    parent.refreshList();
    harness.detectChanges();
    expect(element.querySelector('.gov-tabs button[aria-pressed="true"]')?.textContent).toContain('gov.scope');
  });

  it('shows empty policies and evidence without inventing findings', async () => {
    api.getRules.and.returnValue(of({ success: true, data: [] }));
    api.getValidationRuns.and.returnValue(of({ success: true, data: paged([]) }));
    const { harness,element } = await render();
    expect(element.textContent).toContain('gov.noRules');
    expect(element.textContent).toContain('gov.selectPolicy');
    expect(element.querySelector('.gov-evidence')).toBeNull();
    const history=Array.from(element.querySelectorAll<HTMLButtonElement>('.gov-tabs button')).find(b=>b.textContent?.includes('Evaluation history'))!;
    history.click();harness.detectChanges();
    expect(element.textContent).toContain('gov.noRuns');

    expect(element.textContent).toContain('gov.evaluationUnavailable');
  });

  it('renders report loading and explicit forbidden states without fabricated results', async () => {
    const pending = new Subject<ApiResponse<ComplianceReportDto>>();
    api.getComplianceReport.and.returnValue(pending);
    const { harness, element } = await render('/workbench/governance/runs/run-a/report');
    expect(element.querySelector('app-loading')).not.toBeNull();
    pending.error(new HttpErrorResponse({ status: 403 }));
    harness.detectChanges();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('org.forbidden');
    expect(element.querySelector('.gov-finding')).toBeNull();
  });
});
