import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { OpenApiIntakePanelComponent } from './openapi-intake-panel.component';
import { ApiService } from '../../core/services/api.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { TranslateService } from '../../core/services/translate.service';
import { OpenApiIngestCredential } from '../../core/models/models';

describe('CI Standards check key',()=>{
  const credential:OpenApiIngestCredential={id:'cred-a',label:'Test pipeline',environmentId:'env-a',systemId:'sys-a',swaggerSourceId:'src-a',createdAt:'2026-12-22'};
  let fixture:ComponentFixture<OpenApiIntakePanelComponent>,api:jasmine.SpyObj<ApiService>,manager:ReturnType<typeof signal<boolean>>,scope:Subject<void>;
  beforeEach(async()=>{
    manager=signal(true);scope=new Subject<void>();
    api=jasmine.createSpyObj<ApiService>('ApiService',['getOpenApiIngestCredentials','createOpenApiStandardsCheckKey','rotateOpenApiIngestCredential','revokeOpenApiIngestCredential']);
    api.getOpenApiIngestCredentials.and.returnValue(of({success:true,data:[credential]}));
    await TestBed.configureTestingModule({imports:[OpenApiIntakePanelComponent],providers:[provideRouter([]),
      {provide:ApiService,useValue:api},
      {provide:OrganizationContextService,useValue:{scopeChanges$:scope,canMutate:()=>true,hasPermission:(key:string)=>key==='environments.manage'||manager()&&key==='governance.manage'}},
      {provide:TranslateService,useValue:{t:(key:string)=>key,translations$:of({})}}
    ]}).compileComponents();
    fixture=TestBed.createComponent(OpenApiIntakePanelComponent);
    const view=fixture.componentInstance;view.environmentId='env-a';view.ngOnChanges();view.method.set('ci');fixture.detectChanges();
  });
  it('issues a separate key on explicit manager action, with report-only samples',()=>{
    const view=fixture.componentInstance;
    api.createOpenApiStandardsCheckKey.and.returnValue(of({success:true,data:{secret:'synthetic-test-check-key',expiresAtUtc:'2027-03-22T00:00:00Z'}}));
    expect(api.createOpenApiStandardsCheckKey).not.toHaveBeenCalled();
    view.issueStandardsKey(credential);fixture.detectChanges();
    expect(api.createOpenApiStandardsCheckKey).toHaveBeenCalledOnceWith('cred-a');
    expect(fixture.nativeElement.textContent).toContain('synthetic-test-check-key');
    expect(view.standardsCheckUrl(credential.id)).toContain('/openapi-ingest/cred-a/standards/check');
    expect(view.standardsBashExample).toContain('ENDPOINTS_HUB_STANDARDS_KEY');
    expect(view.standardsBashExample).toContain('ENFORCE_STANDARDS:-false');
    expect(view.standardsBashExample).not.toContain('synthetic-test-check-key');
  });
  it('does not issue or display controls for a non-governance manager or a foreign environment',()=>{
    manager.set(false);
    const view=fixture.componentInstance;view.issueStandardsKey(credential);
    expect(api.createOpenApiStandardsCheckKey).not.toHaveBeenCalled();
    view.environmentId='different';view.issueStandardsKey(credential);
    expect(api.createOpenApiStandardsCheckKey).not.toHaveBeenCalled();
  });
  it('restricts management to the selected CI source and does not expose creation controls',()=>{
    const view=fixture.componentInstance;
    api.getOpenApiIngestCredentials.and.returnValue(of({success:true,data:[credential,{...credential,id:'other-cred',swaggerSourceId:'other'}]}));
    view.managedSource={id:'src-a',environmentId:'env-a',label:'Test pipeline',url:'ci-push://synthetic',baseUrl:'',isActive:true,createdAt:'',kind:'CiPush'};
    view.ngOnChanges();fixture.detectChanges();
    expect(view.credentials()).toEqual([credential]);
    expect(fixture.nativeElement.querySelector('.intake-methods')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('openApiImport.ci.create');
    view.issueStandardsKey({...credential,id:'other-cred',swaggerSourceId:'other'});
    expect(api.createOpenApiStandardsCheckKey).not.toHaveBeenCalled();
  });
  it('clears a returned key on scope change and ignores stale responses',()=>{
    const view=fixture.componentInstance;
    const pending=new Subject<any>();api.createOpenApiStandardsCheckKey.and.returnValue(pending);
    view.issueStandardsKey(credential);
    scope.next();pending.next({success:true,data:{secret:'stale-secret',expiresAtUtc:'2027-03-22T00:00:00Z'}});
    expect(view.standardsKey()).toBeNull();expect(view.credentials()).toEqual([]);
    api.getOpenApiIngestCredentials.and.returnValue(of({success:true,data:[credential]}));view.ngOnChanges();
    api.createOpenApiStandardsCheckKey.and.returnValue(of({success:true,data:{secret:'current-secret',expiresAtUtc:'2027-03-22T00:00:00Z'}}));
    view.issueStandardsKey(credential);expect(view.standardsKey()?.secret).toBe('current-secret');
    view.environmentId='env-b';view.ngOnChanges();expect(view.standardsKey()).toBeNull();
  });
});
