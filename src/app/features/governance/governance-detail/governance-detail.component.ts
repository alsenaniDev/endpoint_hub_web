import { GovernanceDeleteDialogComponent } from '../governance-delete-dialog.component';
import { ApiUtcPipe } from '../../../core/pipes/api-utc.pipe';
import { GovernanceNavigationComponent } from '../governance-navigation/governance-navigation.component';
import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { DropdownModule } from 'primeng/dropdown';
import { MultiSelectModule } from 'primeng/multiselect';
import { LangService } from '../../../core/services/lang.service';
import { governancePages } from '../governance-pages';
import { GuidedCheck, GuidedConfig, initialGuided, buildGuided, hydrateGuided, httpMethods, requiredTargets, regexTargets } from '../guided-rule';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import {
  ApiStandardDto, ApiStandardRuleDto, ApiStandardAssignmentDto,
  ValidationRunDto, RuleType, RuleTarget, ValidationSeverity, AssignmentScope,
  Team, SystemDto, EnvironmentDto
} from '../../../core/models/models';
import { LoadingComponent } from '../../../shared/components/loading/loading.component';
import { PermissionDirective } from '../../../core/directives/permission.directive';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { apiErrorKey } from '../../../core/models/organization';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-governance-detail',
  standalone: true,
  imports: [GovernanceDeleteDialogComponent, ApiUtcPipe, GovernanceNavigationComponent, CommonModule, DropdownModule, MultiSelectModule, FormsModule, ReactiveFormsModule, RouterModule, LoadingComponent, PermissionDirective, TranslatePipe],
  templateUrl: './governance-detail.component.html',
  styleUrls: ['./governance-detail.component.scss', '../governance-workspace.scss']
})
export class GovernanceDetailComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  private organization = inject(OrganizationContextService);
  private destroyRef = inject(DestroyRef);
  @Input() sourceStandardId?: string;
  @Input() embedded = false;
  @Output() standardChanged = new EventEmitter<void>();
  @Output() editStandard = new EventEmitter<ApiStandardDto>();
  @Output() deleteStandard = new EventEmitter<string>();
  readonly workbench = inject(Router).url.startsWith('/workbench');
  readonly structuralOnly = this.organization.structuralOnly;
  readonly canRun = computed(() => this.organization.canMutate() && this.organization.hasPermission('governance.run'));
  readonly baseRoute = this.workbench ? '/workbench/governance' : '/governance';
  selectedRuleId = signal<string | null>(null);
  selectedRule = computed(() => this.rules().find(rule => rule.id === this.selectedRuleId()) ?? null);
  private lang = inject(LangService);
  b(en:string,ar:string):string { return this.lang.lang()==='ar'?ar:en; }
  statusOptions=[{label:'gov.allStatuses',value:''},{label:'gov.active',value:'active'},{label:'gov.inactive',value:'inactive'}];
  policyType:RuleType|''='';
  policySeverity:ValidationSeverity|''='';
  typeOptions=['','Regex','RequiredField','ResponseSchema','HttpMethod','StatusCode','CustomExpression','Pagination','CatalogCheck'];
  severityOptions=['','Info','Warning','Error','Critical'];
  policySearch ='';
  policyStatus = '';
  runsPage = 1;
  runsTotal = 0;
  get filteredRules(): ApiStandardRuleDto[] {
    return this.rules().filter(rule => (!this.policyType || rule.ruleType === this.policyType) && (!this.policySeverity || rule.severity === this.policySeverity) && (!this.policyStatus || rule.isActive === (this.policyStatus === 'active'))
      && (this.structuralOnly() || !this.policySearch
        || `${rule.ruleName} ${rule.target} ${rule.ruleType}`.toLowerCase().includes(this.policySearch.toLowerCase())));
  }
  readonly canManage = computed(() => this.organization.canMutate() && this.organization.hasPermission('governance.manage'));
  readonly canDeleteRun = computed(() => this.organization.canMutate() && this.organization.hasPermission('governance.manage'));
  errorKey = signal<string | null>(null);
  private fail(error?: { status?: number }): void {
    this.errorKey.set(apiErrorKey(error?.status ?? 500));
    this.loading.set(false);
    this.saving.set(false);
  }

  standardId = '';
  standard = signal<ApiStandardDto | null>(null);
  rules = signal<ApiStandardRuleDto[]>([]);
  assignments = signal<ApiStandardAssignmentDto[]>([]);
  runs = signal<ValidationRunDto[]>([]);
  loading = signal(true);
  saving = signal(false);
  pendingRemoval = signal<{kind:'rule'|'assignment'|'run'; id:string; standardId:string; target:string; title:string; body:string} | null>(null);
  removing = signal(false);
  activeTab: 'rules' | 'assignments' | 'runs' = 'rules';

  // Rule form
  ruleStep:1|2=1;
  guided:GuidedConfig=initialGuided('status');
  ruleChoice:GuidedCheck|null=null;
  ruleTypeSearch='';
  newValue='';
  readonly statusCodes=Array.from({length:500},(_,i)=>String(i+100));
  readonly httpMethods=httpMethods;
  readonly methodOptions=['',...httpMethods];
  readonly requiredTargets=requiredTargets;
  readonly regexTargets=regexTargets;
  readonly supportedAdvancedTypes:RuleType[]=['Regex','RequiredField','ResponseSchema','HttpMethod','StatusCode','Pagination'];
  readonly namingOptions=[{label:'Lowercase',value:'lowercase'},{label:'kebab-case',value:'kebab'},{label:'snake_case',value:'snake'}];
  readonly checkCards:{kind:GuidedCheck;en:string;ar:string;hintEn:string;hintAr:string;icon:string}[]=[
    {kind:'naming',en:'Naming convention',ar:'اتفاقية التسمية',hintEn:'Lowercase, kebab-case or snake_case paths',hintAr:'نمط تسمية مسارات نقاط النهاية',icon:'pi pi-tag'},
    {kind:'required',en:'Required field',ar:'حقل إلزامي',hintEn:'Require summary, description, tags or security header',hintAr:'التحقق من وجود حقل توثيق أو ترويسة المصادقة',icon:'pi pi-list'},
    {kind:'status',en:'Status code',ar:'رمز الاستجابة',hintEn:'Require HTTP response codes, optionally by method',hintAr:'تحديد رموز الاستجابة المطلوبة لكل ميثود',icon:'pi pi-check-circle'},
    {kind:'schema',en:'Response schema',ar:'بنية الاستجابة',hintEn:'Check documented success-schema fields',hintAr:'التحقق من حقول الاستجابة الناجحة',icon:'pi pi-file'},
    {kind:'methods',en:'HTTP method',ar:'نوع الطلب',hintEn:'Allow specific HTTP methods',hintAr:'تحديد أنواع الطلبات المسموحة',icon:'pi pi-server'},
    {kind:'pagination',en:'Pagination',ar:'ترقيم الصفحات',hintEn:'Check query parameters on GET list-like paths',hintAr:'التحقق من معلمات ترقيم الصفحات لمسارات GET',icon:'pi pi-table'},
    {kind:'advanced',en:'Advanced configuration',ar:'إعداد متقدم',hintEn:'Edit a supported rule expression directly',hintAr:'تحرير قواعد مدعومة بصيغة متقدمة',icon:'pi pi-cog'}
  ];
  get filteredCards(){const q=this.ruleTypeSearch.trim().toLowerCase();return this.checkCards.filter(c=>!q||[c.en,c.ar,c.hintEn,c.hintAr].some(v=>v.toLowerCase().includes(q)));}
  get choiceLabel(){const c=this.checkCards.find(c=>c.kind===this.ruleChoice);return c?this.b(c.en,c.ar):'';}
  selectCheck(kind:GuidedCheck):void {this.ruleChoice=kind;this.guided=initialGuided(kind);this.newValue='';}
  configureCheck():void {
    if(!this.ruleChoice)return;
    this.ruleStep=2;
    if(this.ruleChoice!=='advanced'){
      const c=buildGuided(this.guided);
      if(c)this.ruleForm.patchValue(c);
      if(!this.ruleForm.value.ruleName)this.ruleForm.patchValue({ruleName:this.choiceLabel});
            if(!this.ruleForm.value.errorMessage)this.ruleForm.patchValue({errorMessage:this.b('Endpoint does not meet this rule.','نقطة النهاية لا تتوافق مع القاعدة.')});
      if(!this.ruleForm.value.suggestedFix)this.ruleForm.patchValue({suggestedFix:this.b('Update the documented API contract to satisfy this rule.','حدّث عقد API الموثق ليتوافق مع هذه القاعدة.')});
    }
  }
  updateGuided():void {const c=buildGuided(this.guided);if(c)this.ruleForm.patchValue(c);}
  addValue():void {const v=this.newValue.trim();if(v&&!this.guided.values.includes(v)&&this.guided.values.length<50){this.guided.values=[...this.guided.values,v];this.newValue='';this.updateGuided();}}
  removeValue(v:string):void {this.guided.values=this.guided.values.filter(x=>x!==v);this.updateGuided();}
  get guidedValid():boolean {
    if(!this.workbench)return true;
    if(this.ruleStep!==2||!this.ruleChoice)return false;
    if(this.ruleChoice!=='advanced')return !!buildGuided(this.guided);
    const v=this.ruleForm.getRawValue(),type=v.ruleType,target=v.target,expression=v.expression??'';
    if(!type||!target||!this.supportedAdvancedTypes.includes(type))return false;
    if(type==='Regex')return regexTargets.includes(target)&&!!expression.trim();
    if(type==='RequiredField')return requiredTargets.includes(target);
    if(hydrateGuided(type,target,expression))return true;
    try{
      const c=JSON.parse(expression);
      if(type==='HttpMethod'&&target==='Method'&&httpMethods.includes(c.method)){
        const required=c.requiredStatusCodes??[],forbidden=c.forbiddenStatusCodes??[];
        return Array.isArray(required)&&Array.isArray(forbidden)&&required.length+forbidden.length>0&&
          [...required,...forbidden].every(n=>Number.isInteger(n)&&n>=100&&n<=599)&&!required.some((n:number)=>forbidden.includes(n));
      }
    }catch{}
    return false;
  }
  get previewText():string {
    const g=this.guided;const values=g.values.join(', ');
    switch(this.ruleChoice){
      case 'status':return this.b((g.method||'All')+' endpoints must document HTTP '+values+'.','يجب توثيق رموز الاستجابة '+values+' لطلبات '+(g.method||'جميع الأنواع')+'.');
      case 'required':return this.b('The '+g.target+' field must be present.','يجب توفر حقل '+g.target+'.');
      case 'naming':return this.b('Paths must follow '+g.naming+' naming.','يجب أن تتبع المسارات نمط '+g.naming+'.');
      case 'schema':return this.b('Document these fields in success response schemas: '+values+'.','يجب توثيق هذه الحقول في بنية الاستجابة: '+values+'.');
      case 'methods':return this.b('Only these HTTP methods are allowed: '+values+'.','أنواع الطلبات المسموحة: '+values+'.');
      case 'pagination':return this.b('GET list-like paths must include query parameters: '+values+'.','يجب أن تشمل مسارات GET للقوائم المعلمات: '+values+'.');
      default:return this.b('Advanced expressions are evaluated only by supported rule types.','تُفحص التعبيرات المتقدمة بأنواع القواعد المدعومة فقط.');
    }
  }
  get examplePass():string {
    const g=this.guided;
    return g.kind==='status'?(g.method||'GET')+' /orders → '+g.values.join(', '):g.kind==='naming'?(g.naming==='snake'?'/api/order_items':'/api/order-items'):g.kind==='required'?g.target+': Order details':g.kind==='schema'?g.values.join(', '):g.kind==='methods'?(g.values[0]||'GET')+' /orders':'GET /orders?'+g.values.map(v=>v+'=1').join('&');
  }
  get exampleFail():string {
    const g=this.guided;return g.kind==='status'?(g.method||'GET')+' /orders → '+this.b('missing '+(g.values[0]||'code'),'ينقص '+(g.values[0]||'الرمز')):g.kind==='naming'?'/api/OrderItems':g.kind==='required'?g.target+': —':g.kind==='schema'?this.b('Missing ','ينقص ')+(g.values[0]||'field'):g.kind==='methods'?this.b('Method outside allowed list','نوع خارج القائمة'):'GET /orders (missing query parameter)';
  }
  showRuleForm = false;
  editingCatalogRule:ApiStandardRuleDto|null=null;
  editingRuleId: string | null = null;
  ruleForm = this.fb.group({
    ruleName: ['', [Validators.required, Validators.maxLength(200)]],
    ruleDescription: [''],
    ruleType: ['Regex' as RuleType, Validators.required],
    target: ['Path' as RuleTarget, Validators.required],
    expression: [''],
    severity: ['Error' as ValidationSeverity, Validators.required],
    errorMessage: ['', Validators.required],
    suggestedFix: [''],
    isActive: [true]
  });

  // Assignment form
  showAssignmentForm = false;
  assignmentForm = this.fb.group({
    scope: ['Team' as AssignmentScope, Validators.required],
    scopeId: ['', Validators.required]
  });
  scopeOptions: { id: string; name: string }[] = [];
  sourceEnvironment='';
  loadAssignmentSources(id:string):void {
    this.sourceEnvironment=id;this.assignmentForm.patchValue({scopeId:''});this.scopeOptions=[];
    if(!id||!this.canManage())return;
    this.api.getSwaggerSources(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{if(this.sourceEnvironment===id&&this.assignmentForm.value.scope==='SwaggerSource')this.scopeOptions=(r.data??[]).map(s=>({id:s.id,name:s.label}));},error:e=>this.fail(e)
    });
  }
  teams: Team[] = [];
  systems: SystemDto[] = [];
  environments: EnvironmentDto[] = [];

  readonly ruleTypes: RuleType[] = ['Regex', 'RequiredField', 'ResponseSchema', 'HttpMethod', 'StatusCode', 'CustomExpression', 'Pagination'];
  readonly ruleTargets: RuleTarget[] = ['Path', 'Method', 'Summary', 'Description', 'Tag', 'OperationId', 'ResponseSchema', 'StatusCode', 'Parameters', 'Security', 'Headers'];
  readonly severities: ValidationSeverity[] = ['Info', 'Warning', 'Error', 'Critical'];
  readonly scopes: AssignmentScope[] = ['Team', 'System', 'Environment', 'SwaggerSource'];

  ngOnInit(): void {
    this.standardId = this.sourceStandardId ?? this.route.snapshot.paramMap.get('id') ?? '';
    this.organization.scopeChanges$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(()=>this.pendingRemoval.set(null));
    this.loadAll();
    this.loadScopeData();
  }

  loadAll(): void {
    this.loading.set(true);
    this.errorKey.set(null);
    forkJoin({
      standard: this.api.getStandard(this.standardId),
      rules: this.api.getRules(this.standardId),
      assignments: this.api.getAssignments(this.standardId),
      runs: this.api.getValidationRuns(this.standardId, this.runsPage)
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!res.standard.success || !res.standard.data || !res.rules.success || !res.assignments.success || !res.runs.success) { this.fail(); return; }
        this.standard.set(res.standard.data ?? null);
        this.rules.set(res.rules.data ?? []);
        if (!this.rules().some(rule => rule.id === this.selectedRuleId())) this.selectedRuleId.set(this.rules()[0]?.id ?? null);
        this.assignments.set(res.assignments.data ?? []);
        this.runs.set(res.runs.data?.items ?? []);
        this.runsTotal = res.runs.data?.totalCount ?? 0;
        this.loading.set(false);
      },
      error: error => this.fail(error)
    });
  }

  loadScopeData(): void {
    if (!this.canManage()) return;
        forkJoin({teams:this.workbench?governancePages(p=>this.api.getTeams(undefined,p,100)):this.api.getTeams(),
      systems:this.workbench?governancePages(p=>this.api.getSystems(undefined,undefined,p,100)):this.api.getSystems(),
      environments:this.workbench?governancePages(p=>this.api.getEnvironments(undefined,p)):this.api.getEnvironments()})
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!res.teams.success || !res.systems.success || !res.environments.success) { this.fail(); return; }
        this.teams = res.teams.data?.items ?? [];
        this.systems = res.systems.data?.items ?? [];
        this.environments = res.environments.data?.items ?? [];
      },
      error: error => this.fail(error)
    });
  }

  // ── Rules ──────────────────────────────────────────────────────────────────
  openRuleForm(rule?: ApiStandardRuleDto): void {
    if (rule?.ruleType === 'CatalogCheck') { this.selectedRuleId.set(rule.id); return; }
    if (!this.organization.requireMutation('governance.manage')) return;
    this.editingRuleId = rule?.id ?? null;
    this.editingCatalogRule = null;
    this.ruleForm.reset({
      ruleName: rule?.ruleName ?? '',
      ruleDescription: rule?.ruleDescription ?? '',
      ruleType: rule?.ruleType ?? 'Regex',
      target: rule?.target ?? 'Path',
      expression: rule?.expression ?? '',
      severity: rule?.severity ?? 'Error',
      errorMessage: rule?.errorMessage ?? '',
      suggestedFix: rule?.suggestedFix ?? '',
      isActive: rule?.isActive ?? true
    });
    this.ruleTypeSearch='';this.newValue='';
    if(this.workbench){
      const hydrated=rule?hydrateGuided(rule.ruleType,rule.target,rule.expression??''):null;
      this.guided=hydrated??initialGuided(rule?'advanced':'status');
      this.ruleChoice=rule?this.guided.kind:null;
      this.ruleStep=rule?2:1;
    }
    this.showRuleForm = true;
  }

  closeRuleForm(): void { this.showRuleForm = false; this.editingRuleId = null; this.editingCatalogRule=null; }

  submitRule(): void {
    if (!this.organization.requireMutation('governance.manage')) return;
    if(this.workbench && !this.editingCatalogRule && !this.guidedValid)return;
    if(this.workbench && !this.editingCatalogRule && this.ruleChoice!=='advanced')this.updateGuided();
    if (this.ruleForm.invalid) return;
    this.saving.set(true);
    const v = this.ruleForm.getRawValue();
    const payload = { ruleName: v.ruleName!, ruleDescription: v.ruleDescription ?? undefined,
      ruleType: v.ruleType!, target: v.target!, expression: v.expression ?? undefined, severity: v.severity!,
      errorMessage: v.errorMessage!, suggestedFix: v.suggestedFix ?? undefined, isActive: v.isActive === true };
    const obs = this.editingRuleId
      ? this.api.updateRule(this.editingRuleId, payload)
      : this.api.createRule(this.standardId, payload);
    obs.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => { if (!res.success) { this.fail(); return; } this.closeRuleForm(); this.loadAll(); this.standardChanged.emit(); this.saving.set(false); },
      error: error => this.fail(error)
    });
  }

  deleteRule(id: string): void {
    if (this.removing() || !this.organization.requireMutation('governance.manage')) return;
    const rule=this.rules().find(r=>r.id===id && r.ruleType!=='CatalogCheck');
    if(!rule) return;
    this.pendingRemoval.set({kind:'rule',id,standardId:this.standardId,target:rule.ruleName,
      title:this.b('Delete rule?','حذف القاعدة؟'),body:this.b('This rule will be removed from the standard. This cannot be undone.','ستُحذف هذه القاعدة من المعيار. لا يمكن التراجع عن هذا الإجراء.')});
  }

  // ── Assignments ────────────────────────────────────────────────────────────
  openAssignmentForm(): void {
    if (!this.organization.requireMutation('governance.manage')) return;
    this.assignmentForm.reset({ scope: 'Team', scopeId: '' });
    this.updateScopeOptions('Team');
    this.showAssignmentForm = true;
  }

  closeAssignmentForm(): void { this.showAssignmentForm = false; }

  onScopeChange(scope: AssignmentScope): void {
    this.sourceEnvironment=''; this.assignmentForm.patchValue({ scopeId: '' });
    this.updateScopeOptions(scope);
  }

  updateScopeOptions(scope: AssignmentScope): void {
    switch (scope) {
      case 'Team': this.scopeOptions = this.teams.map(t => ({ id: t.id, name: t.name })); break;
      case 'System': this.scopeOptions = this.systems.map(s => ({ id: s.id, name: `${s.teamName} / ${s.name}` })); break;
      case 'Environment': this.scopeOptions = this.environments.map(e => ({ id: e.id, name: `${e.systemName} / ${e.name}` })); break;
      default: this.scopeOptions = [];
    }
  }

  submitAssignment(): void {
    if (!this.organization.requireMutation('governance.manage')) return;
    if (this.assignmentForm.invalid) return;
    this.saving.set(true);
    const v = this.assignmentForm.getRawValue();
    this.api.createAssignment(this.standardId, { scope: v.scope!, scopeId: v.scopeId! }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!res.success) { this.fail(); return; }
        this.closeAssignmentForm();
        this.loadAll();
        this.standardChanged.emit();
        this.saving.set(false);
      },
      error: error => this.fail(error)
    });
  }

  removeAssignment(id: string): void {
    if (this.removing() || !this.organization.requireMutation('governance.manage')) return;
    const assignment=this.assignments().find(a=>a.id===id);
    if(!assignment) return;
    this.pendingRemoval.set({kind:'assignment',id,standardId:this.standardId,target:assignment.scopeName,
      title:this.b('Remove scope assignment?','إزالة تخصيص النطاق؟'),body:this.b('This resource will no longer be explicitly assigned to the standard. Removing the last assignment makes an enabled standard organization-wide.','لن يبقى هذا المورد مخصصًا صراحةً للمعيار. إزالة آخر تخصيص تجعل المعيار المفعّل يشمل المؤسسة.')});
  }

  deleteRun(id: string): void {
    if (this.removing() || !this.organization.requireMutation('governance.manage')) return;
    const run=this.runs().find(r=>r.id===id);
    if(!run) return;
    const timestamp=new ApiUtcPipe().transform(run.createdAt);
    const target=run.standardName+(timestamp?' · '+new Date(timestamp).toLocaleString(this.lang.lang()):'');
    this.pendingRemoval.set({kind:'run',id,standardId:this.standardId,target,
      title:this.b('Delete evaluation?','حذف الفحص؟'),body:this.b('The saved evaluation and all of its results will be removed. This cannot be undone.','سيُحذف الفحص المحفوظ وجميع نتائجه. لا يمكن التراجع عن هذا الإجراء.')});
  }

  cancelRemoval():void { if(!this.removing()) this.pendingRemoval.set(null); }

  confirmRemoval():void {
    const target=this.pendingRemoval();
    if(!target||this.removing()||target.standardId!==this.standardId||!this.organization.requireMutation('governance.manage')) return;
    if(target.kind==='rule'&&!this.rules().some(r=>r.id===target.id&&r.ruleType!=='CatalogCheck')
      ||target.kind==='assignment'&&!this.assignments().some(a=>a.id===target.id)
      ||target.kind==='run'&&!this.runs().some(r=>r.id===target.id)){this.pendingRemoval.set(null);return;}
    this.removing.set(true);
    const request=target.kind==='rule'?this.api.deleteRule(target.id)
      :target.kind==='assignment'?this.api.removeAssignment(target.id):this.api.deleteValidationRun(target.id);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:res=>{
        this.removing.set(false);this.pendingRemoval.set(null);
        if(res.success){this.loadAll();if(target.kind!=='run')this.standardChanged.emit();}else this.fail();
      },
      error:error=>{this.removing.set(false);this.pendingRemoval.set(null);this.fail(error);}
    });
  }

  changeRunsPage(delta: number): void {
    const page = this.runsPage + delta;
    if (page < 1 || page > Math.ceil(this.runsTotal / 20)) return;
    this.runsPage = page;
    this.loadAll();
  }

  severityClass(s: ValidationSeverity): string {
    return { Info: 'badge-info', Warning: 'badge-warning', Error: 'badge-error', Critical: 'badge-critical' }[s] ?? '';
  }

  statusClass(s: string): string {
    return { Completed: 'badge-active', Failed: 'badge-error', Running: 'badge-warning', Pending: 'badge-info' }[s] ?? '';
  }
}
