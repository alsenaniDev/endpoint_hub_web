import { ApiUtcPipe } from '../../../core/pipes/api-utc.pipe';
import { GovernanceNavigationComponent } from '../governance-navigation/governance-navigation.component';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { LangService } from '../../../core/services/lang.service';
import { governancePages } from '../governance-pages';
import { catchError, of, Subject, switchMap } from 'rxjs';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import {
  ApiStandardDto, Team, SystemDto, EnvironmentDto, ValidationRunDto, RunValidationRequest, ValidationPreviewDto, BatchValidationScope, BatchValidationPreview, BatchValidationResult
} from '../../../core/models/models';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { apiErrorKey } from '../../../core/models/organization';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-validation-runner',
  standalone: true,
  imports: [ApiUtcPipe, GovernanceNavigationComponent, CommonModule, FormsModule, DropdownModule, ReactiveFormsModule, RouterModule, TranslatePipe],
  templateUrl: './validation-runner.component.html',
  styleUrls: ['./validation-runner.component.scss', '../governance-workspace.scss']
})
export class ValidationRunnerComponent implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);
  private readonly lang=inject(LangService);
  b(en:string,ar:string):string{return this.lang.lang()==='ar'?ar:en;}
  readonly organization = inject(OrganizationContextService);
  readonly scopeChoices=[
    {value:'all',en:'All assigned resources',ar:'كل الموارد المخصصة',hint:'Resources linked to this standard.',hintAr:'الموارد المرتبطة بهذا المعيار.'},
    {value:'team',en:'Specific team',ar:'فريق معين',hint:'Select a team by name.',hintAr:'اختر الفريق بالاسم.'},
    {value:'system',en:'Specific system',ar:'نظام معين',hint:'Select a system by name.',hintAr:'اختر النظام بالاسم.'},
    {value:'environment',en:'Specific environment',ar:'بيئة معينة',hint:'Choose an environment.',hintAr:'اختر البيئة.'},
    {value:'source',en:'Swagger source',ar:'مصدر Swagger',hint:'Select a synced source.',hintAr:'اختر مصدرًا تمت مزامنته.'},
    {value:'endpoint',en:'Specific endpoint',ar:'نقطة نهاية معينة',hint:'Select by method and path.',hintAr:'اختر بالميثود والمسار.'}
  ];
  batchMode=false;
  batchPreview=signal<BatchValidationPreview|null>(null);
  batchResult=signal<BatchValidationResult|null>(null);
  private batchPreviewRequests=new Subject<BatchValidationScope|null>();
  private batchPreviewKey='';
  selectMode(batch:boolean):void {
    if(this.running()||batch===this.batchMode||!this.canRun())return;
    this.batchMode=batch;this.batchResult.set(null);this.result.set(null);this.errorMessage='';
    if(batch&&this.scopeType==='all'){
      const choice=['system','environment','team','endpoint','source'].find(x=>this.canSelectScope(x));
      if(choice){this.setScope(choice);return;}
    }
    this.refreshPreview();
  }
  get visibleScopes(){return this.batchMode?this.scopeChoices.filter(c=>c.value!=='all'):this.scopeChoices;}
  batchStatus(outcome:string):string {
    switch(outcome){case 'Ready':return this.b('Included','مشمول');case 'OutOfScope':return this.b('Outside scope','خارج النطاق');case 'NoActiveRules':return this.b('No active rules','لا قواعد مفعلة');case 'Completed':return this.b('Evaluated','تم الفحص');case 'Skipped':return this.b('Not evaluated','لم يُفحص');default:return this.b('Execution failed','تعذر الفحص');}
  }
  batchMessage(message?:string):string{return message==="OutOfScope"?this.batchStatus(message):message==="NoActiveRules"?this.batchStatus(message):message??'';}
  preview=signal<ValidationPreviewDto|null>(null);
  previewLoading=signal(false);
  previewError=signal(false);
  private previewRequests=new Subject<RunValidationRequest|null>();
  private previewKey='';
  lastRun=signal<ValidationRunDto|null>(null);
  private lastRunRequests=new Subject<string>();
  endpointOptions=signal<{id:string,label:string}[]>([]);
  sourceOptions=signal<{id:string,label:string}[]>([]);
  endpointSearch='';
  sourceEnvironment='';
  private endpointRequests=new Subject<string>();
  private sourceRequests=new Subject<string>();
  endpointLoading=signal(false);
  sourceLoading=signal(false);
  endpointError=signal(false);
  sourceError=signal(false);
  get scopeLabel():string{const c=this.scopeChoices.find(x=>x.value===this.scopeType);return c?this.b(c.en,c.ar):'';}
  get selectedStandard(){return this.standards().find(x=>x.id===this.form.value.standardId);}
  get scopeResourceName():string {
    const v=this.form.value;
    switch(v.scopeType){case 'team':return this.teams().find(t=>t.id===v.scopeTeamId)?.name??'';case 'system':return this.systems().find(t=>t.id===v.scopeSystemId)?.name??'';case 'environment':return this.environments().find(t=>t.id===v.scopeEnvironmentId)?.name??'';case 'source':return this.sourceOptions().find(t=>t.id===v.scopeSwaggerSourceId)?.label??'';case 'endpoint':return this.endpointOptions().find(t=>t.id===v.scopeEndpointId)?.label??'';default:return '';}
  }
  canSelectScope(type:string):boolean {
    if(type==='all')return !this.batchMode;
    const map:Record<string,string>={team:'teams.view',system:'systems.view',environment:'environments.view',source:'environments.view',endpoint:'endpoints.view'};
    return this.organization.hasPermission(map[type]??'');
  }
  setScope(type:string):void{
    if(!this.canRun()||!this.canSelectScope(type))return;
    this.form.patchValue({scopeType:type,scopeTeamId:'',scopeSystemId:'',scopeEnvironmentId:'',scopeEndpointId:'',scopeSwaggerSourceId:''});
    if(type==='endpoint')this.searchEndpoints('');
    if(type==='source'){this.sourceEnvironment='';this.sourceOptions.set([]);}
  }
  searchEndpoints(text:string):void{this.endpointSearch=text;this.endpointRequests.next(text.trim());}
  selectSourceEnvironment(id:string):void{this.sourceEnvironment=id;this.form.patchValue({scopeSwaggerSourceId:''});this.sourceOptions.set([]);if(id)this.sourceRequests.next(id);}
  private scopePayload():BatchValidationScope|null{
    const v=this.form.getRawValue();if(this.batchMode&&v.scopeType==='all')return null;
    const p:BatchValidationScope={};
    switch(v.scopeType){
      case 'team':if(!v.scopeTeamId)return null;p.scopeTeamId=v.scopeTeamId;break;
      case 'system':if(!v.scopeSystemId)return null;p.scopeSystemId=v.scopeSystemId;break;
      case 'environment':if(!v.scopeEnvironmentId)return null;p.scopeEnvironmentId=v.scopeEnvironmentId;break;
      case 'endpoint':if(!v.scopeEndpointId)return null;p.scopeEndpointId=v.scopeEndpointId;break;
      case 'source':if(!v.scopeSwaggerSourceId)return null;p.scopeSwaggerSourceId=v.scopeSwaggerSourceId;break;
    } return p;
  }
  private payload():RunValidationRequest|null {
    const standardId=this.form.getRawValue().standardId,scope=this.scopePayload();
    return standardId&&scope?{standardId,...scope}:null;
  }
  refreshPreview():void{
    if(!this.workbench||!this.canRun()||this.running())return;
    this.preview.set(null);this.batchPreview.set(null);this.previewError.set(false);this.batchResult.set(null);
    if(this.batchMode){
      this.previewRequests.next(null);
      const scope=this.scopePayload();this.batchPreviewKey=JSON.stringify(scope);this.previewLoading.set(!!scope);this.batchPreviewRequests.next(scope);
    } else {
      this.batchPreviewRequests.next(null);
      const p=this.payload();this.previewKey=JSON.stringify(p);this.previewLoading.set(!!p);this.previewRequests.next(p);
    }
  }
  get readyToRun():boolean{
    if(this.batchMode){const scope=this.scopePayload();return !!scope&&!this.previewLoading()&&!this.previewError()&&this.batchPreviewKey===JSON.stringify(scope)&&this.batchPreview()?.canRun===true;}
    const p=this.payload();return !!p&&(!this.workbench||(!this.previewLoading()&&!this.previewError()&&this.previewKey===JSON.stringify(p)&&!!this.preview()&&this.preview()!.activeRules>0&&this.preview()!.endpointCount>0));
  }
  readonly workbench = this.router.url.startsWith('/workbench');
  readonly baseRoute = this.workbench ? '/workbench/governance' : '/governance';
  readonly canRun = computed(() => this.organization.canMutate() && this.organization.hasPermission('governance.run'));
  errorKey = signal<string | null>(null);
  private fail(error?: { status?: number }): void {
    this.errorKey.set(apiErrorKey(error?.status ?? 500));
    this.loading.set(false);
    this.running.set(false);
  }

  standards = signal<ApiStandardDto[]>([]);
  teams = signal<Team[]>([]);
  systems = signal<SystemDto[]>([]);
  environments = signal<EnvironmentDto[]>([]);
  loading = signal(true);
  running = signal(false);
  result = signal<ValidationRunDto | null>(null);
  errorMessage = '';

  form = this.fb.group({
    standardId: [''],
    scopeType: ['all'],
    scopeTeamId: [''],
    scopeSystemId: [''],
    scopeEnvironmentId: [''],
    scopeEndpointId: [''], scopeSwaggerSourceId: ['']
  });

  ngOnInit(): void {
    if(this.workbench){
      this.previewRequests.pipe(switchMap(p=>p?this.api.previewValidation(p).pipe(catchError(()=>of({success:false,data:undefined}))):of({success:false,data:undefined})),takeUntilDestroyed(this.destroyRef)).subscribe(r=>{
        if(this.batchMode)return;
        this.previewLoading.set(false);this.preview.set(r.success?r.data??null:null);this.previewError.set(!!this.payload()&&!r.success);
      });
      this.batchPreviewRequests.pipe(switchMap(scope=>scope?this.api.previewBatchValidation(scope).pipe(catchError(()=>of({success:false,data:undefined}))):of({success:false,data:undefined})),takeUntilDestroyed(this.destroyRef)).subscribe(r=>{
        if(!this.batchMode)return;
        this.previewLoading.set(false);this.batchPreview.set(r.success?r.data??null:null);this.previewError.set(!!this.scopePayload()&&!r.success);
      });
      this.lastRunRequests.pipe(switchMap(id=>id?this.api.getValidationRuns(id,1,1).pipe(catchError(()=>of({success:false,data:undefined}))):of({success:false,data:undefined})),takeUntilDestroyed(this.destroyRef)).subscribe(r=>this.lastRun.set(r.success?r.data?.items?.[0]??null:null));
      this.endpointRequests.pipe(switchMap(search=>{
        this.endpointLoading.set(true);this.endpointError.set(false);
        return this.api.getEndpoints({search:search||undefined,page:1,pageSize:50}).pipe(catchError(()=>of({success:false,data:undefined})));
      }),takeUntilDestroyed(this.destroyRef)).subscribe(r=>{
        this.endpointLoading.set(false);this.endpointError.set(!r.success);
        const selected=this.endpointOptions().find(o=>o.id===this.form.value.scopeEndpointId);
        const items=(r.success?r.data?.items??[]:[]).map(e=>({id:e.id,label:e.method+' '+e.path+' · '+e.environmentName}));
        this.endpointOptions.set(selected&&!items.some(x=>x.id===selected.id)?[selected,...items]:items);
      });
      this.sourceRequests.pipe(switchMap(id=>{this.sourceLoading.set(true);this.sourceError.set(false);return this.api.getSwaggerSources(id).pipe(catchError(()=>of({success:false,data:undefined})));}),takeUntilDestroyed(this.destroyRef)).subscribe(r=>{
        this.sourceLoading.set(false);this.sourceError.set(!r.success);this.sourceOptions.set((r.success?r.data??[]:[]).map(x=>({id:x.id,label:x.label})));
      });
      this.form.controls.standardId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id=>{this.lastRun.set(null);this.lastRunRequests.next(id??'');this.result.set(null);});
      this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(()=>this.refreshPreview());
    }
    const defaultStandardId = this.route.snapshot.queryParamMap.get('standardId') ?? '';

    this.api.getStandards(undefined, true, 1, 100).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (!r.success || !r.data) { this.fail(); return; }
        this.standards.set(r.data.items);
        if (defaultStandardId) this.form.patchValue({ standardId: defaultStandardId }); else if(this.workbench && r.data.items.length===1)this.form.patchValue({standardId:r.data.items[0].id});
        if(this.workbench && this.route.snapshot.queryParamMap.get("mode")==="batch" && this.canRun())this.selectMode(true);
        this.loading.set(false);
      }, error: error => this.fail(error)
    });
    if(!this.workbench||this.organization.hasPermission('teams.view'))(this.workbench?governancePages(p=>this.api.getTeams(undefined,p,100)):this.api.getTeams()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { if (r.success) this.teams.set(r.data?.items ?? []); else this.fail(); }, error: error => this.fail(error)
    });
    if(!this.workbench||this.organization.hasPermission('systems.view'))(this.workbench?governancePages(p=>this.api.getSystems(undefined,undefined,p,100)):this.api.getSystems()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { if (r.success) this.systems.set(r.data?.items ?? []); else this.fail(); }, error: error => this.fail(error)
    });
    if(!this.workbench||this.organization.hasPermission('environments.view'))(this.workbench?governancePages(p=>this.api.getEnvironments(undefined,p)):this.api.getEnvironments()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { if (r.success) this.environments.set(r.data?.items ?? []); else this.fail(); }, error: error => this.fail(error)
    });
  }

  get scopeType(): string { return this.form.value.scopeType ?? 'all'; }

  run(): void {
    if (!this.organization.requireMutation('governance.run')) return;
    if (this.running()) return; if(this.workbench && !this.readyToRun)return;
    if(this.batchMode){this.runBatch();return;}
    const v = this.form.value;
    if (!v.standardId) { this.errorMessage = 'Please select a standard.'; return; }
    this.errorMessage = '';
    this.running.set(true);
    this.result.set(null);

    const payload: RunValidationRequest = { standardId: v.standardId };
    if (v.scopeType === 'team' && v.scopeTeamId) payload.scopeTeamId = v.scopeTeamId;
    if (v.scopeType === 'system' && v.scopeSystemId) payload.scopeSystemId = v.scopeSystemId;
    if (v.scopeType === 'environment' && v.scopeEnvironmentId) payload.scopeEnvironmentId = v.scopeEnvironmentId;
    if (v.scopeType === 'endpoint' && v.scopeEndpointId) payload.scopeEndpointId = v.scopeEndpointId;
    if (v.scopeType === 'source' && v.scopeSwaggerSourceId) payload.scopeSwaggerSourceId = v.scopeSwaggerSourceId;

    this.api.runValidation(payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.running.set(false);
        if (res.success && res.data) this.result.set(res.data);
        else if (res.success) this.fail();
        else this.errorMessage = res.message ?? 'Validation failed.';
      },
      error: error => this.fail(error)
    });
  }

  private runBatch():void {
    const scope=this.scopePayload(),preview=this.batchPreview();
    if(!scope||!preview?.canRun)return;
    this.errorMessage='';this.batchResult.set(null);this.running.set(true);this.form.disable({emitEvent:false});
    this.api.runBatchValidation(scope,preview.planKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{
        this.running.set(false);this.form.enable({emitEvent:false});
        if(r.success&&r.data)this.batchResult.set(r.data);
        else {this.errorMessage=r.message||this.b('Batch evaluation failed.','تعذر الفحص الجماعي.');this.refreshPreview();}
      },
      error:e=>{this.running.set(false);this.form.enable({emitEvent:false});this.fail(e);}
    });
  }
  viewReport(): void {
    if (this.result()?.id) this.router.navigate([this.baseRoute, 'runs', this.result()!.id, 'report']);
  }

  scoreClass(score: number | null): string {
    if (score == null) return '';
    if (score >= 80) return 'score-high';
    if (score >= 50) return 'score-mid';
    return 'score-low';
  }
}
