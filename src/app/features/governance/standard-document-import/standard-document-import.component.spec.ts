import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Subject } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { LangService } from '../../../core/services/lang.service';
import { StandardDocumentImportComponent } from './standard-document-import.component';

describe('StandardDocumentImportComponent',()=>{
  const base=environment.apiUrl+'/governance/import';
  let fixture:ComponentFixture<StandardDocumentImportComponent>, http:HttpTestingController;
  let scope:Subject<void>, allowed:boolean;
  const suggestion={page:1,source:'All endpoints must include a summary.',ruleName:'Summary is required',
    ruleType:'RequiredField',target:'Summary',expression:null,severity:'Error',errorMessage:'Summary required',suggestedFix:'Add a summary',reviewReason:null};
  const unknown={page:2,source:'Use our internal business rules.',ruleName:'Review source passage',ruleType:null,
    target:null,expression:null,severity:'Error',errorMessage:'',suggestedFix:null,reviewReason:'Review this manually.'};
  const choose=(view:StandardDocumentImportComponent)=>view.chooseFile({target:{files:[new File(['%PDF-fixture'],'policy.pdf',{type:'application/pdf'})]}} as unknown as Event);
  beforeEach(async()=>{
    allowed=true;scope=new Subject<void>();
    await TestBed.configureTestingModule({imports:[HttpClientTestingModule,StandardDocumentImportComponent],providers:[
      {provide:OrganizationContextService,useValue:{scopeChanges$:scope,requireMutation:()=>allowed}},
      {provide:LangService,useValue:{lang:()=> 'en'}}
    ]}).compileComponents();
    fixture=TestBed.createComponent(StandardDocumentImportComponent);http=TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });
  afterEach(()=>http.verify());
  it('previews PDF and keeps ambiguous passages unselected, then submits only explicitly approved rules',()=>{
    const v=fixture.componentInstance;choose(v);
    const req=http.expectOne(base+'/preview');expect(req.request.body.get('document').name).toBe('policy.pdf');
    req.flush({success:true,data:{pageCount:2,emptyPages:[],candidates:[suggestion,unknown]}});
    expect(v.selectedCount).toBe(1);
    expect(v.rows[1].selected).toBeFalse();expect(v.rows[1].configured).toBeFalse();
    http.expectNone(base+'/approve');
    fixture.detectChanges();expect(fixture.nativeElement.textContent).toContain('Needs review');
    const imported=jasmine.createSpy();v.imported.subscribe(imported);
    v.approve();const save=http.expectOne(base+'/approve');expect(save.request.body.confirmedReview).toBeTrue();
    expect(save.request.body.rules.length).toBe(1);expect(save.request.body.rules[0]).toEqual(jasmine.objectContaining({page:1,source:suggestion.source,ruleType:'RequiredField',target:'Summary'}));
    save.flush({success:true,data:{id:'new',name:'policy',isActive:true,ruleCount:1,assignmentCount:0,createdAt:'2026-12-22'}});
    expect(imported).toHaveBeenCalled();
  });
  it('supports explicit manual conversion of an unrecognized passage and rejects incomplete reviewed rows',()=>{
    const v=fixture.componentInstance;choose(v);http.expectOne(base+'/preview').flush({success:true,data:{pageCount:2,emptyPages:[],candidates:[unknown]}});
    expect(v.valid()).toBeFalse();const row=v.rows[0];v.configure(row);row.selected=true;
    expect(v.valid()).toBeFalse();row.name='Document failures';row.error='Missing statuses';row.type='StatusCode';v.changeType(row);row.config='200, nope';
    expect(v.valid()).toBeFalse();row.config='200, 400';expect(v.valid()).toBeTrue();
    v.approve();const save=http.expectOne(base+'/approve');expect(JSON.parse(save.request.body.rules[0].expression)).toEqual({required:['200','400']});
    save.flush({success:false,message:'Review required'});expect(v.error).toBe('Review required');
  });
  it('renders method-specific suggestions with numeric status codes and sends the chosen method',()=>{
    const v=fixture.componentInstance;choose(v);
    http.expectOne(base+'/preview').flush({success:true,data:{pageCount:1,emptyPages:[],candidates:[{
      ...suggestion,source:'POST endpoints must document status code 201.',ruleName:'POST status',
      ruleType:'HttpMethod',target:'Method',expression:'{"method":"POST","requiredStatusCodes":[201]}'
    }]}});
    fixture.detectChanges();expect(v.rows[0].method).toBe('POST');expect(v.rows[0].config).toBe('201');expect(v.valid()).toBeTrue();
    v.approve();const req=http.expectOne(base+'/approve');
    expect(JSON.parse(req.request.body.rules[0].expression)).toEqual({method:'POST',requiredStatusCodes:[201]});
    req.flush({success:false,message:'Not saved'});
  });
  it('rejects unpermitted actions and clears/cancels review on organization change',()=>{
    const v=fixture.componentInstance;allowed=false;choose(v);http.expectNone(base+'/preview');
    allowed=true;choose(v);const pending=http.expectOne(base+'/preview');const close=jasmine.createSpy();v.closed.subscribe(close);
    scope.next();expect(pending.cancelled).toBeTrue();expect(v.rows).toEqual([]);expect(v.preview).toBeNull();expect(close).toHaveBeenCalled();
  });
  it('does not select duplicate named suggestions for bulk approval',()=>{
    const v=fixture.componentInstance;choose(v);http.expectOne(base+'/preview').flush({success:true,data:{pageCount:1,emptyPages:[],candidates:[suggestion,suggestion]}});
    expect(v.selectedCount).toBe(1);v.toggleSuggested(true);expect(v.selectedCount).toBe(1);expect(v.valid()).toBeTrue();
  });
});
