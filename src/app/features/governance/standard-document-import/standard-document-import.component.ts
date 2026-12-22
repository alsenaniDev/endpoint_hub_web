import { CommonModule } from '@angular/common';
import { Component, DestroyRef, EventEmitter, Output, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, takeUntil } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse, ApiStandardDto, RuleTarget, RuleType, ValidationSeverity } from '../../../core/models/models';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { LangService } from '../../../core/services/lang.service';

interface Candidate { page:number; source:string; ruleName:string; ruleType:RuleType|null; target:RuleTarget|null;
  expression:string|null; severity:ValidationSeverity; errorMessage:string; suggestedFix:string|null; reviewReason:string|null; }
interface Preview { pageCount:number; emptyPages:number[]; candidates:Candidate[]; }
interface ReviewRow { candidate:Candidate; selected:boolean; configured:boolean; name:string; type:RuleType;
  target:RuleTarget; config:string; method:string; severity:ValidationSeverity; error:string; fix:string; }
const endpoint=environment.apiUrl+'/governance/import';

@Component({
  selector:'app-standard-document-import',standalone:true,imports:[CommonModule,FormsModule],
  templateUrl:'./standard-document-import.component.html',styleUrls:['./standard-document-import.component.scss']
})
export class StandardDocumentImportComponent implements OnInit {
  private readonly http=inject(HttpClient);
  private readonly organization=inject(OrganizationContextService);
  private readonly lang=inject(LangService);
  private readonly destroy=inject(DestroyRef);
  private readonly cancel=new Subject<void>();
  private requestId=0;
  @Output() closed=new EventEmitter<void>();
  @Output() imported=new EventEmitter<ApiStandardDto>();
  preview:Preview|null=null;
  rows:ReviewRow[]=[];
  filter:'all'|'suggested'|'review'='all';
  name=''; description=''; active=true; fileName='';
  busy=false; error='';
  readonly types:RuleType[]=['RequiredField','Regex','StatusCode','HttpMethod','ResponseSchema','Pagination'];
  readonly severities:ValidationSeverity[]=['Info','Warning','Error','Critical'];
  b(en:string,ar:string):string {return this.lang.lang()==='ar'?ar:en;}
  ngOnInit():void {
    this.organization.scopeChanges$.pipe(takeUntilDestroyed(this.destroy)).subscribe(()=>{
      this.requestId++;this.cancel.next();this.reset();this.closed.emit();
    });
  }
  close():void {if(!this.busy){this.reset();this.closed.emit();}}
  private reset():void {this.preview=null;this.rows=[];this.filter='all';this.name='';this.description='';this.active=true;this.fileName='';this.busy=false;this.error='';}
  chooseFile(event:Event):void {
    if(this.busy || !this.organization.requireMutation('governance.manage'))return;
    const file=(event.target as HTMLInputElement).files?.[0];
    if(!file)return;
    this.preview=null;this.rows=[];this.error='';this.fileName=file.name;
    if(!/\.pdf$/i.test(file.name)||file.size<5||file.size>2*1024*1024){this.error=this.b('Select a PDF up to 2 MB.','اختر ملف PDF بحجم لا يتجاوز 2 ميجابايت.');return;}
    this.name=file.name.replace(/\.pdf$/i,'').slice(0,200);
    const payload=new FormData();payload.append('document',file,file.name);
    const ticket=++this.requestId;
    this.busy=true;
    this.http.post<ApiResponse<Preview>>(endpoint+'/preview',payload).pipe(takeUntil(this.cancel),takeUntilDestroyed(this.destroy)).subscribe({
      next:response=>{
        if(ticket!==this.requestId)return;
        this.busy=false;
        if(!response.success||!response.data){this.error=response.message??this.b('Could not read document.','تعذرت قراءة المستند.');return;}
        this.preview=response.data;
        const seen=new Set<string>();
        this.rows=this.preview.candidates.map(candidate=>{
          const supported=!!candidate.ruleType&&!!candidate.target&&this.types.includes(candidate.ruleType);
          const type=supported?candidate.ruleType!:'RequiredField';
          const target=supported?candidate.target!:'Summary';
          const unique=supported&&!seen.has(candidate.ruleName.toLowerCase()); if(supported)seen.add(candidate.ruleName.toLowerCase());
          return {candidate,selected:unique,configured:supported,name:supported?candidate.ruleName:'',type,target,
            config:this.toConfig(type,candidate.expression),method:this.toMethod(candidate.expression),severity:candidate.severity,error:supported?candidate.errorMessage:'',fix:candidate.suggestedFix??''};
        });
      },error:err=>this.fail(err,ticket)
    });
  }
  configure(row:ReviewRow):void {
    row.configured=true;row.selected=false;row.name='';row.error='';
    row.type='RequiredField';row.target='Summary';row.config='';row.method='GET';
  }
  targets(type:RuleType):RuleTarget[] {
    if(type==='Regex')return ['Path','Method','Summary','Description','Tag','OperationId'];
    if(type==='StatusCode')return ['StatusCode'];
    if(type==='HttpMethod')return ['Method'];
    if(type==='ResponseSchema')return ['ResponseSchema'];
    if(type==='Pagination')return ['Parameters'];
    return ['Summary','Description','Tag','OperationId','Security'];
  }
  changeType(row:ReviewRow):void {row.target=this.targets(row.type)[0];row.config='';}
  private toConfig(type:RuleType,expression:string|null):string {
    if(!expression||type==='RequiredField')return '';
    if(type==='Regex')return expression;
    try{
      const parsed=JSON.parse(expression);const key=type==='HttpMethod'?'requiredStatusCodes':type==='StatusCode'?'required':type==='ResponseSchema'?'requiredFields':'requiredParams';
      return Array.isArray(parsed[key])?parsed[key].join(', '):'';
    }catch{return '';}
  }
  private toMethod(expression:string|null):string {
    try {return JSON.parse(expression??'{}').method??'GET';}catch{return 'GET';}
  }
  private toExpression(row:ReviewRow):string|undefined {
    if(row.type==='RequiredField')return undefined;
    if(row.type==='Regex')return row.config.trim();
    if(row.type==='HttpMethod')return JSON.stringify({method:row.method,requiredStatusCodes:row.config.split(',').map(n=>n.trim()).filter(Boolean).map(Number)});
    const key=row.type==='StatusCode'?'required':row.type==='ResponseSchema'?'requiredFields':'requiredParams';
    return JSON.stringify({[key]:row.config.split(',').map(v=>v.trim()).filter(Boolean)});
  }
  get visibleRows():ReviewRow[]{ return this.filter==='all'?this.rows:this.rows.filter(row=>this.filter==='suggested'?!!row.candidate.ruleType:!row.candidate.ruleType); }
  get selectedCount():number{return this.rows.filter(r=>r.selected).length;}
  get suggestedCount():number{return this.rows.filter(r=>r.candidate.ruleType!==null).length;}
  toggleSuggested(selected:boolean):void { const seen=new Set<string>(); for(const row of this.rows)if(row.candidate.ruleType){ const name=row.name.trim().toLowerCase(); row.selected=selected&&!seen.has(name);seen.add(name); } }
  valid():boolean {
    const rows=this.rows.filter(r=>r.selected);
    if(!this.preview||!this.name.trim()||this.name.trim().length>200||rows.length<1||rows.length>100)return false;
    const names=new Set<string>();
    return rows.every(r=>{
      const name=r.name.trim().toLowerCase();
      if(!r.configured||!name||name.length>200||names.has(name)||!r.error.trim()||r.error.length>1000||
         !this.targets(r.type).includes(r.target)||r.config.length>2000||r.fix.length>2000)return false;
      names.add(name);
      if(r.type==='RequiredField')return true;
      if(r.type==='Regex')return !!r.config.trim();
      if(r.type==='HttpMethod'&&!['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','TRACE'].includes(r.method))return false;
      const values=r.config.split(',').map(v=>v.trim()).filter(Boolean);
      return values.length>0&&values.length<=30&&new Set(values.map(v=>v.toLowerCase())).size===values.length&&
        values.every(v=>(r.type==='StatusCode'||r.type==='HttpMethod')?/^[2-5]\d{2}$/.test(v):/^[a-z_][a-z0-9_.-]{0,79}$/i.test(v));
    });
  }
  approve():void {
    if(this.busy || !this.organization.requireMutation('governance.manage') || !this.valid())return;
    const payload={name:this.name.trim(),description:this.description.trim()||undefined,isActive:this.active,confirmedReview:true,
      rules:this.rows.filter(r=>r.selected).map(r=>({page:r.candidate.page,source:r.candidate.source,ruleName:r.name.trim(),
        ruleType:r.type,target:r.target,expression:this.toExpression(r),severity:r.severity,errorMessage:r.error.trim(),suggestedFix:r.fix.trim()||undefined}))};
    const ticket=++this.requestId;this.busy=true;this.error='';
    this.http.post<ApiResponse<ApiStandardDto>>(endpoint+'/approve',payload).pipe(takeUntil(this.cancel),takeUntilDestroyed(this.destroy)).subscribe({
      next:res=>{if(ticket!==this.requestId)return;this.busy=false;if(!res.success||!res.data){this.error=res.message??this.b('Could not import rules.','تعذر استيراد القواعد.');return;}this.imported.emit(res.data);},
      error:err=>this.fail(err,ticket)
    });
  }
  private fail(err:HttpErrorResponse,ticket:number):void {
    if(ticket!==this.requestId)return;
    this.busy=false;this.error=typeof err.error?.message==='string'?err.error.message:this.b('Import failed. Try again.','تعذر الاستيراد. حاول مرة أخرى.');
  }
}
