import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DropdownModule } from 'primeng/dropdown';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, Subject, takeUntil } from 'rxjs';
import { LangService } from '../../core/services/lang.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { ApiResponse } from '../../core/models/models';
import { MockApi, MockEnvironment, MockNamedScenario, MockOperation, MockRequestLog, MockRevision, MockScenario, MockUsage, MockCreationAvailability, MockPaginationOptions, MockScenarioContract, Pagination } from './mock-api.service';
import { copy } from './mock-labels';
import { newMockContractDraft } from './mock-contract-draft';
import { buildVisualResponses, buildIndependentScenario, buildCustomResponseContract, visualFromScenarioContract, newField, newParameter, newVisualDraft, VisualField, VisualDraft, AdditionalVisualResponse } from './mock-visual-draft';

const pageDefaults = (): Pagination => ({
  items: '', pageParameter: '', sizeParameter: '', totalRecords: 30,
  defaultPage: 1, defaultPageSize: 10, itemSchemaPointer: ''
});
const MAX_FILE = 2 * 1024 * 1024;
const valueOf = <T>(response: ApiResponse<T>): T => {
  if (!response.success || response.data == null) throw new Error('Invalid response');
  return response.data;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule],
  templateUrl: './mock-environments.component.html',
  styleUrls: ['./mock-environments.component.scss']
})
export class MockEnvironmentsComponent implements OnInit {
  private readonly api = inject(MockApi);
  private readonly org = inject(OrganizationContextService);
  private readonly lang = inject(LangService);
  private readonly destroy = inject(DestroyRef);
  private readonly cancel = new Subject<void>();
  private generation = 0;
  private loadedScope: string | null = null;
  private fileTicket = 0;

  readonly revisions = signal<MockRevision[]>([]);
  readonly logs = signal<MockRequestLog[]>([]);
  readonly usage = signal<MockUsage | null>(null);
  readonly creationAvailability=signal<MockCreationAvailability|null>(null);
  readonly creationLoading=signal(false);
  readonly createErrorDetail=signal<string|null>(null);
  private fileOperationCount=0;
  panel: 'operations' | 'revisions' | 'logs' = 'operations';
  usageOpen = false;
  revisionFileName = signal('');
  selectedRevision: number | null = null;
  editingScenario = '';
  newScenario = false;
  newScenarioName = '';
  activateNewScenario = false;
  confirmDeleteScenario = false;
  confirmRevisionUpload = false;
  private revisionUpload: File | null = null;

  readonly environments = signal<MockEnvironment[]>([]);
  readonly details = signal<MockEnvironment | null>(null);
  readonly operation = signal<MockOperation | null>(null);
  readonly credentials = signal<{schemeName: string; secret: string} | null>(null);
  readonly error = signal<keyof typeof copy | null>(null);
  readonly scenarioSaveIssue = signal<keyof typeof copy | null>(null);
  readonly notice = signal<keyof typeof copy | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly fileName = signal('');
  selectedId = '';
  contractMode: 'manual' | 'paste' | 'file' = 'manual';
  draft = newMockContractDraft();
  visual = newVisualDraft();
  additionalResponses: AdditionalVisualResponse[] = [];
  primaryScenarioName = '';
  responseIndex = 0;
  get responseEditor() { return this.responseIndex === 0 ? this.visual : this.additionalResponses[this.responseIndex-1].visual; }
  get selectedResponseStatus():number { return this.responseIndex === 0 ? this.draft.responseStatus : this.additionalResponses[this.responseIndex-1].status; }
  set selectedResponseStatus(value:number) { if(this.responseIndex===0) this.draft.responseStatus=value; else this.additionalResponses[this.responseIndex-1].status=value; }
  get selectedScenarioName():string { return this.responseIndex === 0 ? this.primaryScenarioName : this.additionalResponses[this.responseIndex-1].name; }
  set selectedScenarioName(value:string) { if(this.responseIndex===0) this.primaryScenarioName=value; else this.additionalResponses[this.responseIndex-1].name=value; }
  addResponse():void {
    if(this.additionalResponses.length>=9) return;
    const used=new Set([this.draft.responseStatus,...this.additionalResponses.map(r=>r.status)]);
    const status=[400,404,401,403,500,422,409,503,201,204,429,202].find(code=>!used.has(code))!;
    const visual=newVisualDraft(); visual.response=[newField('message')];
    this.additionalResponses.push({status,name:'',visual});
    this.responseIndex=this.additionalResponses.length;
  }
  removeResponse():void {
    if(this.responseIndex===0) return;
    this.additionalResponses.splice(this.responseIndex-1,1);
    this.responseIndex=0;
  }

  readonly isActiveScenario=(item:MockNamedScenario)=>item.isActive;
  readonly scenarioTabs = [{value:'request',en:'Request',ar:'الطلب'},{value:'response',en:'Response',ar:'الاستجابة'},{value:'behavior',en:'Behavior',ar:'السلوك'}] as const;
  readonly independentSourceChoices=computed(()=>this.sourceChoices().filter(item=>item.value!=='ContractExample'));
  private fallbackName(op:MockOperation):string {
    if(!op.scenarios?.some(item=>item.name.toLowerCase()==='default'))return 'Default';
    let name='Original contract';
    for(let n=2;op.scenarios.some(item=>item.name.toLowerCase()===name.toLowerCase());n++)name='Original contract '+n;
    return name;
  }
  scenarioTab:'request'|'response'|'behavior'='response';
  readonly operationChoices = computed(() => (this.details()?.operations??[]).map(op=>({label:op.method+'  '+op.path,value:op.method+' '+op.path})));
  operationKey(op:MockOperation|null):string { return op ? op.method+' '+op.path : ''; }
  selectOperation(key:string):void {
    const op=this.details()?.operations?.find(item=>this.operationKey(item)===key);
    if(op)this.pickOperation(op);
  }
  fallbackScenario(op:MockOperation):MockScenario {
    if(op.fallbackScenario)return {...op.fallbackScenario};
    if(!op.scenarios?.some(item=>item.isActive)&&op.scenario)return {...op.scenario};
    const statuses=op.documentedStatuses??[];
    const exact=statuses.filter(code=>/^[2-5]\d\d$/.test(code)).map(Number).sort((a,b)=>a-b);
    let code=exact.find(value=>value<300)??(statuses.includes('2XX')?200:0);
    code ||= exact[0]??(statuses.includes('default')?200:0);
    if(!code)for(const range of ['3XX','4XX','5XX'])if(statuses.includes(range)){code=Number(range[0])*100;break;}
    return {statusCode:code,source:'Generated',delayMilliseconds:0};
  }
  showFallback(op:MockOperation):boolean {
    return !!op;
  }
  async activateNamed(name:string):Promise<void> {
    const m=this.details(),op=this.operation();
    if(!m||!op||this.busy())return;
    const selected=op.scenarios?.find(item=>item.name===name);
    if(!selected||selected.isActive)return;
    await this.submit('scenarioActionError',async current=>{
      const updated=valueOf(await this.scoped(this.api.activateScenario(m.id,op,name)));
      if(current!==this.generation)return;
      this.updateOperation(updated,op,name);this.notice.set('scenarioActivated');
    });
  }
  async activateFallback():Promise<void> {
    const m=this.details(),op=this.operation();
    if(!m||!op||!op.scenarios?.some(item=>item.isActive)||this.busy())return;
    await this.submit('scenarioActionError',async current=>{
      const updated=valueOf(await this.scoped(this.api.activateFallback(m.id,op)));
      if(current!==this.generation)return;
      this.updateOperation(updated,op);this.notice.set('scenarioActivated');
    });
  }
  pendingScenarioTransition:(()=>void)|null=null;
  private scenarioSnapshot='';
  private fingerprint():string {
    return JSON.stringify([this.scenario,this.independentScenario,this.scenarioVisual,this.usePagination,this.pagination]);
  }
  private guardScenarioTransition(action:()=>void):void{
    if(this.scenario&&(this.newScenario||this.scenarioSnapshot!==this.fingerprint())){
      this.pendingScenarioTransition=action;
    }else action();
  }
  requestScenario(name:string):void {
    if(!this.newScenario&&this.editingScenario===name)return;
    this.guardScenarioTransition(()=>this.chooseScenario(name));
  }
  requestActivation(name:string):void{
    this.guardScenarioTransition(()=>{void(name?this.activateNamed(name):this.activateFallback());});
  }
  requestNewScenario():void { this.guardScenarioTransition(()=>this.startScenario()); }
  requestDuplicate():void { this.guardScenarioTransition(()=>this.duplicateScenario()); }
  discardScenarioChanges():void {
    const action=this.pendingScenarioTransition;this.pendingScenarioTransition=null;action?.();
  }
  duplicateScenario():void {
    const op=this.operation(),chosen=this.namedScenario();
    if(!op||!chosen||(op.scenarios?.length??0)>=10)return;
    this.setScenarioDraft(op,structuredClone(chosen.scenario),chosen.contract?structuredClone(chosen.contract):null);
    this.newScenario=true;this.activateNewScenario=false;this.confirmDeleteScenario=false;this.scenarioTab='response';
    const stem=chosen.name.slice(0,68)+' copy';
    let name=stem;
    for(let n=2;op.scenarios?.some(item=>item.name.toLowerCase()===name.toLowerCase());n++)name=stem+' '+n;
    this.newScenarioName=name;
  }
  scenarioSummary(s:MockScenario):string {
    if(s.source==='CustomJson')return this.t('custom');
    if(s.source==='ContractExample')return this.t('example');
    if(s.pagination)return this.b('Paginated list','قائمة مع ترقيم الصفحات')+' · '+s.pagination.totalRecords;
    if(s.arrayItems!=null)return this.b('List','قائمة')+' · '+s.arrayItems;
    return s.delayMilliseconds?this.b('Delay','تأخير')+' '+s.delayMilliseconds/1000+' s':this.t('generated');
  }
  customPreview():string {
    try{return JSON.stringify(JSON.parse(this.scenario?.customJson??''),null,2);}catch{return '';}
  }

  readonly standalone = {standalone:true};
  readonly parameterLocations = [{label:'Query',value:'query'},{label:'Path',value:'path'},{label:'Header',value:'header'}];
  readonly contractModes = computed(() => [{label:this.t('manualEndpoint'),value:'manual'},{label:this.t('pasteContract'),value:'paste'},{label:this.t('uploadContract'),value:'file'}]);
  readonly authenticationOptions = computed(() => [{label:this.t('noAuth'),value:'none'},{label:'Bearer token',value:'bearer'},{label:'Basic',value:'basic'},{label:'API key',value:'apiKey'}]);
  readonly responseShapes = computed(() => [{label:this.b('Single object','عنصر واحد'),value:'object'},{label:this.b('List','قائمة'),value:'list'},{label:this.b('Paginated list','قائمة مع Pagination'),value:'paginated'}]);
  readonly serverChoices = computed(() => [{label:this.t('chooseEnvironment'),value:''},...this.shownEnvironments().map(env=>({label:env.name,value:env.id}))]);
  // PrimeNG tracks option objects by identity. Preserve them across hover/change detection,
  // including options that depend on non-signal form fields.
  private readonly optionCache = new Map<string, {signature:string; options: {label:string; value:string|number; disabled?:boolean}[]}>();
  private stableOptions<T extends {label:string; value:string|number; disabled?:boolean}>(key:string, options:T[]):T[] {
    const signature=JSON.stringify(options);
    const previous=this.optionCache.get(key);
    if(previous?.signature===signature) return previous.options as T[];
    this.optionCache.set(key,{signature,options});
    return options;
  }
  scenarioChoices() { const op=this.operation(); return this.stableOptions('scenarios',[...(!op?.scenarios?.length || !this.editingScenario ? [{label:this.t('contractFallback'),value:''}] : []),...(op?.scenarios??[]).map(item=>({label:item.name+(item.isActive?' · '+this.t('activeScenario'):''),value:item.name}))]); }
  statusChoices(op:MockOperation) { return this.stableOptions('statuses',[{label:this.t('chooseStatus'),value:0},...this.statusOptions(op).map(code=>({label:String(code),value:code}))]); }
  readonly sourceChoices = computed(() => [{label:this.t('generated'),value:'Generated'},{label:this.t('example'),value:'ContractExample'},{label:this.t('custom'),value:'CustomJson'}]);
  readonly paginationListChoices = computed(() => [{label:this.t('paginationChooseList'),value:''},...(this.paginationOptions()?.listFields??[]).map(field=>({label:this.paginationFieldLabel(field),value:field}))]);
  paginationQueryChoices(other:string, field:'page'|'size') { return this.stableOptions(field,[{label:this.t('paginationChooseParameter'),value:'',disabled:false},...(this.paginationOptions()?.queryParameters??[]).map(field=>({label:field,value:field,disabled:field===other}))]); }
  readonly paginationMetadataChoices = computed(() => [{label:this.t('paginationNone'),value:''},...(this.paginationOptions()?.integerFields??[]).map(field=>({label:this.paginationFieldLabel(field),value:field}))]);
  readonly parameterTypes = ['string','integer','number','boolean'];
  readonly fieldTypes = ['string','integer','number','boolean','null','object','array'];
  readonly arrayTypes = ['string','integer','number','boolean','null','object'];
  pastedContract = '';
  quickActivate = false;
  readonly methods = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','TRACE'];
  newName = '';
  showCreate = false;
  search = '';
  publicConsent = false;
  origins = '';
  confirmDelete = false;
  credsConfirm = '';
  scenario: MockScenario | null = null;
  independentScenario = false;
  scenarioVisual = newVisualDraft();
  private selectedScenarioContract:MockScenarioContract|null=null;
  independentEditorError=false;
  usePagination = false;
  pagination = pageDefaults();
  readonly paginationOptions = signal<MockPaginationOptions|null>(null);
  readonly paginationLoading = signal(false);
  readonly paginationLoadFailed = signal(false);
  private paginationRequest = 0;
  private paginationAutoDefaults = false;
  private paginationContext: string|null = null;
  private upload: File | null = null;

  t(key: keyof typeof copy): string { return copy[key][this.lang.lang() === 'ar' ? 1 : 0]; }

  b(en:string, ar:string):string { return this.lang.lang() === 'ar' ? ar : en; }
  MathRoundDelay(seconds:number):number { return Math.round(seconds*1000); }
  addParameter(visual:VisualDraft=this.responseEditor):void { if (visual.parameters.length < 100) visual.parameters.push(newParameter()); }
  addField(fields:VisualField[]):void { if(fields.length < 100) fields.push(newField()); }
  hasResponseBody():boolean { return this.draft.method !== 'HEAD' && ![204,205,304].includes(Number(this.selectedResponseStatus)); }
  visualPreview():string {
    try { return JSON.stringify(buildVisualResponses(this.newName,this.draft,this.visual,this.additionalResponses,this.primaryScenarioName).contract,null,2); }
    catch { return this.b('Complete or correct the fields to preview.','أكمل الحقول أو صححها لعرض العقد.'); }
  }
  async refreshCreationAvailability():Promise<void> {
    if(!this.allowed() || this.creationLoading())return;
    const current=this.generation;this.creationLoading.set(true);this.creationAvailability.set(null);
    try {
      const result=valueOf(await this.scoped(this.api.creationAvailability()));
      if(current===this.generation)this.creationAvailability.set(result);
    } catch {
      // Fail closed only for creation; existing servers remain visible and manageable.
    } finally {if(current===this.generation)this.creationLoading.set(false);}
  }
  canStartCreate():boolean {return this.allowed() && this.creationAvailability()?.canCreate===true && !this.creationLoading();}
  creationBlockReason():string {
    if(this.creationLoading())return this.b('Checking your plan before creation…','جارٍ التحقق من الباقة قبل الإنشاء…');
    const x=this.creationAvailability();
    if(!x)return this.b('Creation eligibility could not be verified. Refresh plan limits and try again.','تعذر التحقق من إمكانية الإنشاء. حدّث حدود الباقة وحاول مرة أخرى.');
    if(x.canCreate)return '';
    if(x.reason==='subscription.inactive'||x.reason==='subscription.expired')return this.b('Your organization subscription is inactive or expired. Ask the platform administrator.','اشتراك المؤسسة غير نشط أو منتهٍ. راجع مسؤول المنصة.');
    if(x.reason==='subscription.unavailable')return this.b('Plan information is temporarily unavailable. Retry shortly.','معلومات الباقة غير متاحة مؤقتًا. حاول مجددًا.');
    if(x.blocker==='feature')return this.b('Mock Server is not enabled in your organization’s current plan. Ask the platform administrator to enable it.','ميزة Mock Server غير مفعّلة في باقة مؤسستك الحالية. اطلب من مسؤول المنصة تفعيلها.');
    if(x.blocker==='servers'){
      if(x.serverLimit===0)return this.b('This plan allows zero Mock servers. Ask the platform administrator to increase the limit.','هذه الباقة تسمح بصفر من خوادم Mock. اطلب رفع الحد من مسؤول المنصة.');
      if(x.serverLimit!==null&&x.serversUsed>=x.serverLimit)return this.b('Your organization reached its Mock server limit ('+x.serversUsed+'/'+x.serverLimit+'). Delete an unused server or increase the plan limit.','وصلت مؤسستك إلى حد خوادم Mock ('+x.serversUsed+'/'+x.serverLimit+'). احذف خادمًا غير مستخدم أو اطلب رفع حد الباقة.');
      return this.b('The Mock server limit is not configured or is disabled in this plan.','حد إنشاء خوادم Mock غير مهيأ أو غير مفعّل في هذه الباقة.');
    }
    return this.b('The permitted endpoints per Mock server are not configured or are disabled in this plan.','حد الـEndpoints لكل خادم Mock غير مهيأ أو غير مفعّل في هذه الباقة.');
  }
  runtimeBlockReason():string {
    const x=this.creationAvailability();
    if(!x||!x.featureEnabled||x.canActivate||(x.dailyLimit!==null&&x.dailyLimit>0))return '';
    return this.b('You can create the server, but its daily request allowance is not enabled. It cannot be activated until the plan is configured.','تقدر تنشئ الخادم، لكن حد الطلبات اليومية غير مفعّل. لن تتمكن من تشغيله حتى يتم ضبط الباقة.');
  }
  private countOperations(data:any):number {
    if(!data||!data.paths||typeof data.paths!=='object'||Array.isArray(data.paths))return 0;
    const methods=new Set(this.methods.map(m=>m.toLowerCase()));
    return Object.values(data.paths).reduce<number>((count,path)=>count+(path&&typeof path==='object'&&!Array.isArray(path)?Object.keys(path).filter(key=>methods.has(key)).length:0),0);
  }
  operationCount():number {
    if(this.contractMode==='manual')return 1;
    if(this.contractMode==='file')return this.fileOperationCount;
    try{return this.countOperations(JSON.parse(this.pastedContract));}catch{return 0;}
  }
  contractQuotaMessage():string {
    const limit=this.creationAvailability()?.operationLimit,count=this.operationCount();
    if(limit==null||count<=limit)return '';
    return this.b('This contract contains '+count+' endpoints; your plan allows '+limit+' per Mock server.','العقد يحتوي '+count+' Endpoint، وباقتك تسمح بـ '+limit+' لكل خادم Mock.');
  }
  private updateServerCount(delta:number):void {
    const current=this.creationAvailability();
    if(!current)return;
    const serversUsed=Math.max(0,current.serversUsed+delta);
    const full=current.serverLimit!==null&&serversUsed>=current.serverLimit;
    if(current.canCreate&&full)this.creationAvailability.set({...current,serversUsed,canCreate:false,blocker:'servers',reason:'entitlement.quota_exceeded'});
    else if(delta<0&&current.blocker==='servers'&&current.reason==='entitlement.quota_exceeded'&&current.serverLimit!==null&&current.serverLimit>serversUsed){
      // The remaining operation allowance was already checked during load.
      void this.refreshCreationAvailability();
    }else this.creationAvailability.set({...current,serversUsed});
  }
  private async createRejected(raw:unknown,current:number):Promise<void> {
    if(current!==this.generation)return;
    const err=raw as {status?:number;error?:{errors?:string[];message?:string}};
    const codes=Array.isArray(err?.error?.errors)?err.error!.errors!:[];
    if(codes.includes('mock.feature')||codes.includes('mock.servers')||codes.includes('mock.operations')){
      this.error.set('createPlanError');
      const detail=codes.includes('mock.feature')?this.b('Mock Server is not included or enabled in your current plan.','ميزة Mock Server غير مفعّلة أو غير مشمولة في باقتك.'):
        codes.includes('mock.servers')?this.b('The server limit is unavailable or exhausted.','حد خوادم Mock غير متاح أو تم استنفاده.'):
        this.b('The endpoints limit in your plan does not allow this contract.','حد الـEndpoints في باقتك لا يسمح بهذا العقد.');
      this.createErrorDetail.set(detail);
      await this.refreshCreationAvailability();
    }else if(err?.status===403){
      this.error.set('createForbidden');this.createErrorDetail.set(null);
      await this.refreshCreationAvailability();
    }else if(err?.status===400||codes.includes('mock.invalid_contract')){
      this.error.set('createContractError');
      this.createErrorDetail.set(typeof err.error?.message==='string'?err.error.message.slice(0,500):null);
    }else if(err?.status===409){
      this.error.set('createConflict');this.createErrorDetail.set(null);await this.refreshCreationAvailability();
    }else this.error.set('createError');
  }

  ngOnInit(): void {
    this.org.scopeChanges$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.resetScope());
    this.org.changes$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.loadScope());
    this.destroy.onDestroy(() => this.resetScope());
    this.loadScope();
  }

  canView(): boolean {
    return this.org.ready() && this.org.hasPermission('mock.view');
  }

  canManage(): boolean {
    return this.canView() && this.org.canMutate() && this.org.hasPermission('mock.manage');
  }

  private allowed(): boolean { return this.canManage(); }

  private loadScope(): void {
    const id = this.org.activeOrganizationId();
    if (!this.canView() || !id) {
      if(this.loadedScope) this.resetScope();
      return;
    }
    const scopeKey = id + ':' + this.canManage();
    if(scopeKey === this.loadedScope) return;
    if(this.loadedScope) this.resetScope();
    this.loadedScope = scopeKey;
    void this.load();
  }

  private resetScope(): void {
    this.generation++;
    this.fileTicket++;
    this.cancel.next();
    this.loadedScope = null;
    this.details.set(null); this.operation.set(null);
    this.environments.set([]);
    this.credentials.set(null); this.error.set(null); this.notice.set(null);
    this.loading.set(false); this.busy.set(false); this.creationAvailability.set(null); this.creationLoading.set(false); this.createErrorDetail.set(null);
    this.resetDetailPanels(); this.usage.set(null); this.usageOpen = false;
    this.editingScenario = ''; this.newScenario = false; this.newScenarioName = ''; this.confirmDeleteScenario = false;
    this.selectedId = ''; this.search = '';
    this.resetCreateDraft(); this.newName = ''; this.fileName.set(''); this.upload = null;
    this.showCreate = false; this.confirmDelete = false; this.credsConfirm = '';
    this.publicConsent = false; this.origins = '';
    this.scenario = null; this.usePagination = false; this.pagination = pageDefaults(); this.scenarioSaveIssue.set(null);
    this.independentScenario=false;this.scenarioVisual=newVisualDraft();this.selectedScenarioContract=null;this.independentEditorError=false;
    this.clearPaginationOptions();
  }

  async load(): Promise<void> {
    if (!this.canView() || this.loading() || this.busy()) return;
    const current = this.generation;
    this.loading.set(true); this.error.set(null); if(this.canManage()) void this.refreshCreationAvailability();
    try {
      const environments = await firstValueFrom(this.api.list().pipe(takeUntil(this.cancel), takeUntilDestroyed(this.destroy)));
      if (current !== this.generation) return;
      this.environments.set(valueOf(environments));
    } catch {
      if (current === this.generation) this.error.set('loadError');
    } finally {
      if (current === this.generation) this.loading.set(false);
    }
  }

  async select(id: string): Promise<void> {
    if (this.busy() || !this.allowed()) return;
    this.selectedId = id; this.details.set(null); this.search = ''; this.resetDetailPanels();
    this.pickOperation(null); this.confirmDelete = false;
    if (!id) return;
    await this.submit('loadError', async (current) => {
      const result = valueOf(await this.scoped(this.api.get(id)));
      if (current !== this.generation) return;
      this.showDetails(result);
      if(result.operations?.length===1)this.pickOperation(result.operations[0]);
    });
  }

  toggleCreate(): void {
    if(!this.showCreate&&!this.canStartCreate())return; this.showCreate = !this.showCreate; this.createErrorDetail.set(null);
    this.fileTicket++;
    this.upload = null; this.fileOperationCount=0;
    this.fileName.set('');
    this.error.set(null);
  }

  shownEnvironments(): MockEnvironment[] { return this.environments(); }
  private resetCreateDraft(): void {
    this.contractMode = 'manual'; this.draft = newMockContractDraft(); this.visual = newVisualDraft(); this.additionalResponses=[]; this.primaryScenarioName=''; this.responseIndex=0; this.pastedContract = ''; this.quickActivate = false;
    this.upload = null; this.fileOperationCount=0; this.fileName.set('');
  }
  shownOperations(): MockOperation[] {
    const query = this.search.trim().toLocaleLowerCase();
    return (this.details()?.operations ?? []).filter(op =>
      !query || `${op.method} ${op.path} ${op.summary ?? ''}`.toLocaleLowerCase().includes(query));
  }

  async selectFile(event: Event, revision = false): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    const ticket = ++this.fileTicket;
    this.error.set(null);
    if (revision) { this.revisionUpload = null; this.revisionFileName.set(''); this.confirmRevisionUpload = false; }
    else { this.upload = null; this.fileOperationCount=0; this.fileName.set(''); }
    if (!file) return;
    if (!/\.json$/i.test(file.name) || !file.size || file.size > MAX_FILE) { this.error.set('invalidFile'); return; }
    try {
      const data = JSON.parse(await file.text());
      if (ticket !== this.fileTicket) return;
      if (!data || Array.isArray(data) || (!data.openapi && data.swagger !== '2.0') ||
          !data.paths || typeof data.paths !== 'object' || Array.isArray(data.paths)) throw new Error('Not OpenAPI');
      if (revision) { this.revisionUpload = file; this.revisionFileName.set(file.name); }
      else { this.fileOperationCount=this.countOperations(data); if(!this.fileOperationCount)throw new Error('No operations'); this.upload = file; this.fileName.set(file.name); }
    } catch { if (ticket === this.fileTicket) this.error.set('invalidFile'); }
  }

  private createDocument(): File | null {
    if (this.contractMode === 'file') return this.upload;
    try {
      if (this.pastedContract.length > MAX_FILE) return null;
      const json = this.contractMode === 'manual'
        ? JSON.stringify(buildVisualResponses(this.newName,this.draft,this.visual,this.additionalResponses,this.primaryScenarioName).contract)
        : this.pastedContract.trim();
      const file = new File([json], 'contract.json', {type: 'application/json'});
      if (!file.size || file.size > MAX_FILE) return null;
      const data = JSON.parse(json);
      if (!data || Array.isArray(data) || (!data.openapi && data.swagger !== '2.0') ||
          !data.paths || typeof data.paths !== 'object' || Array.isArray(data.paths)) return null;
      return file;
    } catch { return null; }
  }

  validCreate(): boolean {
    return this.canStartCreate() && this.operationCount()>0 && !this.contractQuotaMessage() && this.newName.trim().length > 0 && this.newName.trim().length <= 120 && !!this.createDocument();
  }

  async create(): Promise<void> {
    const file = this.createDocument();
    if (!file || !this.validCreate()) return;
    const initial = this.contractMode === 'manual'
      ? buildVisualResponses(this.newName,this.draft,this.visual,this.additionalResponses,this.primaryScenarioName).initial : [];
    const quick = this.contractMode === 'manual' && this.draft.auth === 'none' && this.quickActivate && this.creationAvailability()?.canActivate===true;
    await this.submit('createError', async (current) => {
      this.createErrorDetail.set(null);
      let result:MockEnvironment;
      try {
        const response=await this.scoped(this.api.create(this.newName.trim(),file));
        if(!response.success||!response.data){await this.createRejected({status:400,error:response},current);return;}
        result=response.data;
      } catch(err){await this.createRejected(err,current);return;}
      if (current !== this.generation) return;
      this.environments.update(items => [...items, result]); this.updateServerCount(1);
      this.showCreate = false; this.newName = ''; this.resetCreateDraft();
      this.selectedId = result.id; this.resetDetailPanels(); this.pickOperation(null);
      this.notice.set('created');
      const detail = Array.isArray(result.operations) ? result : valueOf(await this.scoped(this.api.get(result.id)));
      if (current !== this.generation) return;
      this.showDetails(detail);
      if (detail.operations?.length === 1) this.pickOperation(detail.operations[0]);
      if (initial.length) {
        const op = detail.operations?.[0];
        if (!op || detail.operations?.length !== 1) { this.error.set('initialScenarioError'); return; }
        for(const entry of initial) {
          if (current !== this.generation) return;
          try {
            const configured = valueOf(await this.scoped(this.api.scenario(detail.id,op,entry.scenario,entry.name,entry.activate,entry.contract)));
            if (current !== this.generation) return;
            this.environments.update(items => items.map(item => item.id === configured.id ? configured : item));
            this.showDetails(configured);
            if(configured.operations?.length === 1) this.pickOperation(configured.operations[0]);
          } catch {
            if (current === this.generation) {
              this.error.set('initialScenarioError');
              this.setScenarioDraft(op,entry.scenario,entry.contract);
              if(entry.name) {
                this.newScenario=true; this.newScenarioName=entry.name; this.activateNewScenario=entry.activate ?? true;
              }
            }
            return;
          }
        }
      }
      if (quick) {
        try {
          const active = valueOf(await this.scoped(this.api.activation(detail.id,true,true,[])));
          if (current !== this.generation) return;
          this.environments.update(items => items.map(item => item.id === active.id ? active : item));
          this.showDetails(active);
          if (active.operations?.length === 1) this.pickOperation(active.operations[0]);
          this.notice.set('enabledNotice');
        } catch { if (current === this.generation) this.error.set('quickActivationError'); }
      }
    });
  }

  pickOperation(op: MockOperation | null): void {
    this.operation.set(op); this.credentials.set(null); this.credsConfirm = '';
    this.scenarioTab='response'; this.chooseScenario(op?.scenarios?.find(item => item.isActive)?.name ?? '');
  }

  chooseScenario(name: string): void {
    this.editingScenario = name;
    this.newScenario = false; this.newScenarioName = ''; this.activateNewScenario = false;
    this.confirmDeleteScenario = false;
    const op = this.operation();
    const selected = op?.scenarios?.find(item => item.name === name);
    this.scenarioTab="response"; this.setScenarioDraft(op, selected?.scenario ?? (op?this.fallbackScenario(op):null),selected?.contract);
    this.pendingScenarioTransition=null; this.scenarioSnapshot=this.fingerprint();
  }

  startScenario(): void {
    const op = this.operation();
    if (!op || (op.scenarios?.length ?? 0) >= 10) return;
    this.chooseScenario('');
    this.newScenario = true;
    if(this.scenario)this.scenario.source='Generated';
    if(this.canDefineScenario())this.openIndependentScenario();
  }

  namedScenario(): MockNamedScenario | undefined {
    return this.operation()?.scenarios?.find(item => item.name === this.editingScenario);
  }

  private visualForScenario(contract:MockScenarioContract, scenario:MockScenario):VisualDraft|null{
    if(scenario.source!=='CustomJson')return visualFromScenarioContract(contract,scenario);
    const requestOnly:MockScenarioContract={...contract,responses:{[scenario.statusCode]:{description:'Custom response',content:{'application/json':{schema:{type:'object',properties:{}}}}}}};
    return visualFromScenarioContract(requestOnly,{statusCode:scenario.statusCode,source:'Generated',delayMilliseconds:scenario.delayMilliseconds});
  }
  private setScenarioDraft(op: MockOperation | null, scenario?: MockScenario | null,contract?:MockScenarioContract|null): void {
    this.scenarioSaveIssue.set(null);this.independentEditorError=false;
    this.selectedScenarioContract=contract??null;
    const first=op?this.statusOptions(op)[0]:undefined;
    this.scenario=op?{statusCode:first??0,source:'Generated',delayMilliseconds:0,...scenario}:null;
    this.usePagination=!!scenario?.pagination;
    this.pagination=this.usePagination?{...scenario!.pagination!}:pageDefaults();
    this.paginationAutoDefaults=false;
    const visual=contract&&this.scenario?this.visualForScenario(contract,this.scenario):null;
    this.independentScenario=!!visual;this.scenarioVisual=visual??newVisualDraft();
    if(this.independentScenario)this.clearPaginationOptions();
    else if(this.usePagination)void this.refreshPaginationOptions();
    else if(this.paginationLoading())this.clearPaginationOptions();
  }

  canDefineScenario():boolean {
    return this.details()?.contractVersion?.startsWith('3.')===true;
  }
  openIndependentScenario():void {
    if(!this.canDefineScenario()||!this.scenario||!this.operation())return;
    this.independentEditorError=false;this.scenarioSaveIssue.set(null);
    if(this.newScenario){
      this.scenarioVisual=newVisualDraft();
      if(this.scenario.statusCode===0)this.scenario.statusCode=200;
    }else{
      const contract=this.selectedScenarioContract??this.operation()?.baseContract;
      const visual=contract?this.visualForScenario(contract,this.scenario):null;
      if(!visual){this.independentEditorError=true;return;}
      this.scenarioVisual=visual;
    }
    this.independentScenario=true;this.clearPaginationOptions();
  }
  useExistingScenarioContract():void{
    if(!this.newScenario)return;
    this.independentScenario=false;this.independentEditorError=false;
    const op=this.operation();
    if(op&&!this.statusOptions(op).includes(this.scenario?.statusCode??0)&&this.scenario)this.scenario.statusCode=this.statusOptions(op)[0]??0;
    if(this.usePagination)void this.refreshPaginationOptions();
  }
  scenarioHasResponseBody():boolean{return this.operation()?.method!=='HEAD'&&![204,205,304].includes(Number(this.scenario?.statusCode));}
  private buildCurrentIndependentScenario():ReturnType<typeof buildIndependentScenario>{
    const op=this.operation(),scenario=this.scenario;
    if(!op||!scenario)throw new Error('No endpoint');
    const visual=this.scenarioVisual;
    if(scenario.source!=='CustomJson')return buildIndependentScenario(op.method,op.path,Number(scenario.statusCode),visual);
    if(!this.scenarioHasResponseBody())throw new Error('No response body');
    const built=buildIndependentScenario(op.method,op.path,Number(scenario.statusCode),{...visual,shape:'object',response:[]});
    const custom:MockScenario={statusCode:Number(scenario.statusCode),source:'CustomJson',delayMilliseconds:visual.delay,
      mediaType:scenario.mediaType?.trim()||undefined,customJson:scenario.customJson};
    return {scenario:custom,contract:buildCustomResponseContract({...built.contract,responses:this.selectedScenarioContract?.responses??built.contract.responses},custom,this.details()?.contractVersion??'3.1')};
  }

  async switchScenario(action: 'activate' | 'delete'): Promise<void> {
    const m = this.details(), op = this.operation(), selected = this.namedScenario();
    if (!m || !op || !selected || (action === 'activate' && selected.isActive) ||
        (action === 'delete' && !this.confirmDeleteScenario)) return;
    await this.submit('scenarioActionError', async current => {
      const response = await this.scoped(action === 'activate'
        ? this.api.activateScenario(m.id, op, selected.name) : this.api.deleteScenario(m.id, op, selected.name));
      if (current !== this.generation) return;
      this.updateOperation(valueOf(response), op, action === 'activate' ? selected.name : undefined);
      this.notice.set(action === 'activate' ? 'scenarioActivated' : 'scenarioDeleted');
    });
  }

  private updateOperation(env: MockEnvironment, operation: MockOperation, name?: string): void {
    this.details.set(env);
    const current = env.operations?.find(item => item.method === operation.method && item.path === operation.path) ?? null;
    this.pickOperation(current);
    if (name && current?.scenarios?.some(item => item.name === name)) this.chooseScenario(name);
  }
  statusOptions(op: MockOperation): number[] {
    const statuses = this.selectedScenarioContract?Object.keys(this.selectedScenarioContract.responses):(op.documentedStatuses??[]);
    const accepted = Array.from({length: 400}, (_, i) => i + 200)
      .filter(code => statuses.some(item => item === String(code) || item.toUpperCase() === `${Math.floor(code / 100)}XX` || item.toLowerCase() === 'default'));
    return [...accepted.filter(code => statuses.includes(String(code))), ...accepted.filter(code => !statuses.includes(String(code)))];
  }

  private clearPaginationOptions():void {
    this.paginationRequest++;
    this.paginationContext=null;
    this.paginationOptions.set(null);this.paginationLoading.set(false);this.paginationLoadFailed.set(false);
  }
  private paginationContextKey():string|null {
    const m=this.details(),op=this.operation(),s=this.scenario;
    return m&&op&&s?JSON.stringify([m.id,m.revision,op.method,op.path,s.statusCode,s.mediaType?.trim()||'',this.editingScenario]):null;
  }
  setPagination(enabled:boolean):void {
    this.paginationAutoDefaults=enabled&&!this.usePagination;
    this.usePagination=enabled;this.scenarioSaveIssue.set(null);
    if(enabled)void this.refreshPaginationOptions();
    else if(this.paginationLoading())this.clearPaginationOptions();
  }
  scenarioStatusChanged(status:number):void {
    if(!this.scenario)return;
    this.scenario.statusCode=status;
    this.scenarioSaveIssue.set(null);
    if(this.usePagination&&this.scenario.source==='Generated')void this.refreshPaginationOptions();
  }
  scenarioSourceChanged(source:MockScenario['source']):void {
    if(!this.scenario)return;
    this.scenario.source=source;
    this.scenarioSaveIssue.set(null);
    if(source==='Generated'&&this.usePagination)void this.refreshPaginationOptions();
  }
  paginationMessage():keyof typeof copy|null {
    if(this.paginationLoading())return 'paginationLoadingOptions';
    if(this.paginationLoadFailed())return 'paginationOptionsFailed';
    if(this.paginationContext!==this.paginationContextKey()||!this.paginationOptions())return 'paginationLoadingOptions';
    switch(this.paginationOptions()?.unavailableReason){
      case 'query-parameters-required':return 'paginationMissingParameters';
      case 'response-list-required':
      case 'response-object-required':
      case 'status-not-documented':return 'paginationMissingList';
      case 'contract-too-complex':return 'paginationComplexContract';
      default:return null;
    }
  }
  async refreshPaginationOptions(force=false):Promise<void> {
    const m=this.details(),op=this.operation(),s=this.scenario,key=this.paginationContextKey();
    if(!m||!op||!s||!key||this.independentScenario||!this.usePagination||s.source!=='Generated'||!this.allowed())return;
    if(!force&&key===this.paginationContext){
      if(this.paginationLoading())return;
      const cached=this.paginationOptions();
      if(cached){this.applyPaginationOptions(cached);return;}
    }
    const current=this.generation,request=++this.paginationRequest;
    this.paginationContext=key;this.paginationOptions.set(null);this.paginationLoading.set(true);this.paginationLoadFailed.set(false);
    try{
      const options=valueOf(await this.scoped(this.api.paginationOptions(m.id,op,s.statusCode,s.mediaType?.trim()||undefined,this.editingScenario||undefined)));
      if(current!==this.generation||request!==this.paginationRequest||key!==this.paginationContextKey())return;
      if(options.revision!==m.revision||!Array.isArray(options.queryParameters)||!Array.isArray(options.listFields)||!Array.isArray(options.integerFields))throw new Error('Contract revision changed');
      this.paginationOptions.set(options);this.applyPaginationOptions(options);
    }catch{
      if(current===this.generation&&request===this.paginationRequest)this.paginationLoadFailed.set(true);
    }finally{
      if(current===this.generation&&request===this.paginationRequest)this.paginationLoading.set(false);
    }
  }
  private applyPaginationOptions(options:MockPaginationOptions):void {
    const p=this.pagination;
    const choose=(values:string[],current:string|undefined,preferred:string[]):string=>{
      if(current&&values.includes(current))return current;
      for(const name of preferred){
        const matches=values.filter(value=>value.toLowerCase()===name.toLowerCase());
        if(matches.length===1)return matches[0];
      }
      return '';
    };
    const oldItems=this.responsePointer(p.items);
    p.items=choose(options.listFields,oldItems,options.listFields.length===1?options.listFields:['/items','/data','/records','/results']);
    p.itemSchemaPointer=undefined; // Derived by the backend from the selected response array.
    p.pageParameter=choose(options.queryParameters,p.pageParameter,['pageNumber','page']);
    p.sizeParameter=choose(options.queryParameters,p.sizeParameter,['pageSize','size','limit']);
    if(p.pageParameter===p.sizeParameter&&p.pageParameter)p.sizeParameter='';
    const used=new Set<string>();
    for(const [field,names] of [
      ['totalCount',['/totalCount','/totalRecords','/total']],['pageNumber',['/pageNumber','/page']],
      ['pageSize',['/pageSize','/size']],['totalPages',['/totalPages']]
    ] as const){
      const value=choose(options.integerFields.filter(item=>!used.has(item)),this.responsePointer(p[field]),this.paginationAutoDefaults?[...names]:[]);
      p[field]=value||undefined;if(value)used.add(value);
    }
    this.paginationAutoDefaults=false;
  }
  selectPaginationList(value:string):void {this.pagination.items=value;this.pagination.itemSchemaPointer=undefined;}
  paginationFieldLabel(pointer:string):string {
    return pointer.slice(1).split('/').map(part=>part.replace(/~1/g,'/').replace(/~0/g,'~')).join(' / ');
  }

  private responsePointer(value?: string): string | undefined {
    const text = value?.trim();
    if (!text) return undefined;
    // A simple root-level field name is equivalent to its JSON pointer.
    if (/^[\p{L}\p{N}_][\p{L}\p{N}_.-]*$/u.test(text)) return '/' + text;
    return text.startsWith('/') ? text : undefined;
  }

  scenarioIssues(): Array<{field: keyof typeof copy; reason: keyof typeof copy}> {
    const s = this.scenario, op = this.operation();
    const issues: Array<{field: keyof typeof copy; reason: keyof typeof copy}> = [];
    const add = (field: keyof typeof copy, reason: keyof typeof copy) => issues.push({field, reason});
    if (!s || !op) return [{field: 'status', reason: 'scenarioStatusError'}];
    if(!this.newScenario&&!this.namedScenario()&&(op.scenarios?.length??0)>=10)add('scenarioName','scenarioNameConflict');
    if (this.newScenario) {
      const name = this.newScenarioName.trim();
      if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name))
        add('scenarioName', 'scenarioNameError');
      else if ((op.scenarios?.length ?? 0) >= 10 || op.scenarios?.some(item => item.name.toLowerCase() === name.toLowerCase()))
        add('scenarioName', 'scenarioNameConflict');
    }
    if(this.independentScenario){
      try{this.buildCurrentIndependentScenario();}catch{add(s.source==='CustomJson'?'custom':'scenario',s.source==='CustomJson'?'scenarioJsonError':'independentScenarioInvalid');}
      return issues;
    }
    if (!this.statusOptions(op).includes(s.statusCode)) add('status', 'scenarioStatusError');
    if (!Number.isInteger(s.delayMilliseconds) || s.delayMilliseconds < 0 || s.delayMilliseconds > 60000)
      add('delay', 'scenarioDelayError');
    if (s.source === 'CustomJson') {
      if (!s.customJson || s.customJson.length > 262144) add('custom', 'scenarioJsonError');
      else { try { JSON.parse(s.customJson); } catch { add('custom', 'scenarioJsonError'); } }
    }
    if (s.source === 'Generated' && !this.usePagination && s.arrayItems != null &&
      (!Number.isInteger(s.arrayItems) || s.arrayItems < 0 || s.arrayItems > 100)) add('count', 'scenarioCountError');
    if (s.source === 'Generated' && this.usePagination) {
      const blocker=this.paginationMessage();
      const options=this.paginationOptions();
      if(blocker||!options){add('paginate',blocker||'paginationOptionsFailed');return issues;}
      const p = this.pagination;
      if(!options.listFields.includes(this.responsePointer(p.items)??''))add('items','paginationChooseList');
      if(!options.queryParameters.includes(p.pageParameter.trim()))add('pageParameter','paginationChooseParameter');
      if(!options.queryParameters.includes(p.sizeParameter.trim()))add('sizeParameter','paginationChooseParameter');
      const page = p.pageParameter.trim(), size = p.sizeParameter.trim();
      if (page && page === size) add('sizeParameter', 'scenarioDistinctQueryError');
      if (!Number.isInteger(p.totalRecords) || p.totalRecords < 0 || p.totalRecords > 10000) add('totalRecords', 'scenarioRecordsError');
      if (!Number.isInteger(p.defaultPage) || p.defaultPage < 1) add('defaultPage', 'scenarioPageError');
      if (!Number.isInteger(p.defaultPageSize) || p.defaultPageSize < 1 || p.defaultPageSize > 100) add('defaultPageSize', 'scenarioSizeError');
      const selectedFields=new Set<string>();
      for (const field of ['totalCount', 'pageNumber', 'pageSize', 'totalPages'] as const) {
        const pointer=this.responsePointer(p[field]);
        if(p[field]?.trim() && (!pointer||!options.integerFields.includes(pointer)||selectedFields.has(pointer)))
          add(field,'paginationChooseMetadata');
        if(pointer)selectedFields.add(pointer);
      }
    }
    return issues;
  }

  validScenario(): boolean { return this.scenarioIssues().length === 0; }

  async saveScenario(): Promise<void> {
    const m = this.details(), op = this.operation(), s = this.scenario;
    if (!m || !op || !s || !this.validScenario()) return;
    const p = this.pagination;
    const independent=this.independentScenario?this.buildCurrentIndependentScenario():null;
    const payload: MockScenario = independent?.scenario ?? {
      statusCode: s.statusCode, source: s.source, delayMilliseconds: s.delayMilliseconds,
      mediaType: s.mediaType?.trim() || undefined,
      customJson: s.source === 'CustomJson' ? s.customJson : undefined,
      arrayItems: s.source === 'Generated' && !this.usePagination ? s.arrayItems ?? undefined : undefined,
      pagination: s.source === 'Generated' && this.usePagination ? {
        ...p, items: this.responsePointer(p.items)!, pageParameter: p.pageParameter.trim(), sizeParameter: p.sizeParameter.trim(),
        itemSchemaPointer: p.itemSchemaPointer?.trim() || undefined,
        totalCount: this.responsePointer(p.totalCount), pageNumber: this.responsePointer(p.pageNumber),
        pageSize: this.responsePointer(p.pageSize), totalPages: this.responsePointer(p.totalPages)
      } : undefined
    };
    const baseContract=this.selectedScenarioContract??op.baseContract;
    let contract=independent?.contract??this.selectedScenarioContract??undefined;
    if(!independent && payload.source==='CustomJson' && this.canDefineScenario() && baseContract){
      try{contract=buildCustomResponseContract(baseContract,payload,this.details()!.contractVersion!);}
      catch{this.scenarioSaveIssue.set('scenarioJsonError');return;}
    }
    const named = this.namedScenario();
    const name = this.newScenario ? this.newScenarioName.trim() : named?.name ?? ((op.scenarios?.length??0)>0?this.fallbackName(op):undefined);
    const activate = this.newScenario ? this.activateNewScenario : named?.isActive ?? !op.scenarios?.some(item=>item.isActive);
    this.scenarioSaveIssue.set(null);
    await this.submit('saveError', async (current) => {
      let result: ApiResponse<MockEnvironment>;
      try { result = await this.scoped(this.api.scenario(m.id, op, payload, name, activate,contract)); }
      catch (err: any) {
        if (current !== this.generation) return;
        if (err?.status === 400 && payload.pagination && typeof err.error?.message === 'string') {
          const message: string = err.error.message;
          if (message.includes('distinct documented query parameters')) this.scenarioSaveIssue.set('paginationContractQueryError');
          else if (message.includes('documented array') || message.includes('Pagination items must be a JSON pointer'))
            this.scenarioSaveIssue.set('paginationContractArrayError');
          else if (message.includes('documented response object')) this.scenarioSaveIssue.set('paginationContractObjectError');
          if (this.scenarioSaveIssue()) return;
        }
        if(err?.status===400 && payload.source==='CustomJson'){this.scenarioSaveIssue.set('customContractError');return;}
        throw err;
      }
      if (!result.success) throw new Error('Failed');
      if (current !== this.generation) return;
      if (result.data && Array.isArray(result.data.operations)) {
        this.updateOperation(result.data, op, name);
      } else if (!name) {
        if(independent)throw new Error('Scenario response is missing contract details.');
        this.updateOperation({ ...m, operations: m.operations?.map(item => item === op ? { ...item, scenario: payload } : item) }, op);
      } else throw new Error('Scenario response is missing operation details.');
      this.notice.set('saved');
    });
  }

  hasAnonymousOperation(): boolean {
    return this.details()?.operations?.some(operation => operation.allowsAnonymous) ?? false;
  }

  allowedOrigins(): string[] | null {
    const values = [...new Set(this.origins.split(/\r?\n/).map(line => line.trim()).filter(Boolean))];
    if (values.length > 5) return null;
    try {
      return values.every(value => {
        const url = new URL(value);
        return url.origin === value && !url.username && !url.password &&
          (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost' && !!url.port));
      }) ? values : null;
    } catch { return null; }
  }

  async setEnabled(enabled: boolean): Promise<void> {
    const m = this.details();
    const allowedOrigins = this.allowedOrigins();
    if (!m || (enabled && (!allowedOrigins || !this.canActivate()))) return;
    await this.submit('activationError', async (current) => {
      const allowAnonymous = enabled && this.hasAnonymousOperation() && this.publicConsent;
      const result = await this.scoped(this.api.activation(m.id, enabled, allowAnonymous, enabled ? allowedOrigins! : m.allowedOrigins ?? []));
      if (!result.success) throw new Error('Failed');
      if (current !== this.generation) return;
      const updated = { ...m, ...(result.data ?? {}), isEnabled: enabled, allowAnonymous, allowedOrigins: enabled ? allowedOrigins! : m.allowedOrigins ?? [], baseUrl: enabled ? result.data?.baseUrl ?? m.baseUrl : null };
      this.details.set(updated);
      this.environments.update(items => items.map(item => item.id === m.id ? updated : item));
      this.publicConsent = false;
      this.notice.set(enabled ? 'enabledNotice' : 'disabledNotice');
    });
  }

  canActivate(): boolean {
    return this.creationAvailability()?.canActivate===true && (this.details()?.operationCount??0)<=(this.creationAvailability()?.operationLimit??0) && this.allowedOrigins() !== null && (!this.hasAnonymousOperation() || this.publicConsent);
  }

  async generateCredential(scheme: string): Promise<void> {
    const m = this.details();
    if (!m || this.credsConfirm !== scheme) return;
    this.credentials.set(null); this.credsConfirm = '';
    await this.submit('credentialError', async (current) => {
      const result = valueOf(await this.scoped(this.api.credential(m.id, scheme)));
      if (current === this.generation) this.credentials.set(result);
    });
  }

  async remove(): Promise<void> {
    const m = this.details();
    if (!m || !this.confirmDelete) return;
    await this.submit('deleteError', async (current) => {
      const result = await this.scoped(this.api.remove(m.id));
      if (!result.success) throw new Error('Failed');
      if (current !== this.generation) return;
      this.environments.update(items => items.filter(item => item.id !== m.id)); this.updateServerCount(-1);
      this.details.set(null); this.selectedId = ''; this.pickOperation(null); this.confirmDelete = false; this.resetDetailPanels();
      this.notice.set('deleted');
    });
  }

  async toggleUsage(): Promise<void> {
    this.usageOpen = !this.usageOpen;
    if (!this.usageOpen) return;
    this.usage.set(null);
    await this.submit('usageError', async current => {
      const usage = valueOf(await this.scoped(this.api.usage()));
      if (current === this.generation) this.usage.set(usage);
    });
  }

  async openPanel(panel: 'operations' | 'revisions' | 'logs'): Promise<void> {
    const m = this.details();
    if (!m || this.busy()) return;
    this.panel = panel; this.credentials.set(null); this.credsConfirm = '';
    this.selectedRevision = null;
    if (panel === 'operations') return;
    if (panel === 'revisions') this.revisions.set([]);
    else this.logs.set([]);
    await this.submit(panel === 'revisions' ? 'revisionsError' : 'logsError', async current => {
      if (panel === 'revisions') {
        const records = valueOf(await this.scoped(this.api.revisions(m.id)));
        if (current === this.generation) this.revisions.set(records);
      } else {
        const records = valueOf(await this.scoped(this.api.logs(m.id)));
        if (current === this.generation) this.logs.set(records);
      }
    });
  }

  async saveRevision(): Promise<void> {
    const m = this.details(), upload = this.revisionUpload;
    if (!m || !upload || !this.confirmRevisionUpload) return;
    await this.submit('revisionUploadError', async current => {
      const updated = valueOf(await this.scoped(this.api.addRevision(m.id, upload)));
      if (current !== this.generation) return;
      this.showDetails(updated); this.pickOperation(null); this.revisionUpload = null; this.revisionFileName.set(''); this.confirmRevisionUpload = false;
      this.notice.set('revisionUploaded');
      const records = valueOf(await this.scoped(this.api.revisions(m.id)));
      if (current === this.generation) this.revisions.set(records);
    });
  }

  async selectRevision(): Promise<void> {
    const m = this.details(), revision = this.selectedRevision;
    if (!m || revision === null || revision === m.revision ||
        !this.revisions().some(row => row.revision === revision)) return;
    await this.submit('revisionSelectError', async current => {
      const updated = valueOf(await this.scoped(this.api.selectRevision(m.id, revision)));
      if (current !== this.generation) return;
      this.showDetails(updated); this.pickOperation(null); this.selectedRevision = null;
      this.notice.set('revisionSelected');
    });
  }

  private resetDetailPanels(): void {
    this.panel = 'operations'; this.revisions.set([]); this.logs.set([]); this.selectedRevision = null;
    this.revisionUpload = null; this.revisionFileName.set(''); this.confirmRevisionUpload = false; this.fileTicket++;
  }


  async downloadContract(): Promise<void> {
    const m = this.details();
    if (!m?.isEnabled) return;
    await this.submit('contractError', async (current) => {
      const blob = await this.scoped(this.api.contract(m.id));
      if (current !== this.generation) return;
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url; link.download = 'mock-openapi.json'; link.rel = 'noopener';
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });
  }

  endpointUrl(op: MockOperation): string | null {
    const env = this.details();
    const base = env?.isEnabled ? this.usableUrl(env.baseUrl) : null;
    return base && op.path.startsWith('/') ? base.replace(/\/$/, '') + op.path : null;
  }

  usableUrl(url?: string | null): string | null {
    if (!url) return null;
    try { const parsed = new URL(url); return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? url : null; }
    catch { return null; }
  }

  async copyValue(value: string): Promise<void> {
    const current = this.generation;
    try {
      await navigator.clipboard.writeText(value);
      if (current === this.generation) this.notice.set('copied');
    } catch {
      if (current === this.generation) this.error.set('copyError');
    }
  }

  private scoped<T>(stream: import('rxjs').Observable<T>): Promise<T> {
    return firstValueFrom(stream.pipe(takeUntil(this.cancel), takeUntilDestroyed(this.destroy)));
  }

  private showDetails(details: MockEnvironment): void {
    this.details.set(details); this.publicConsent = false;
    this.origins = (details.allowedOrigins ?? []).join('\n');
  }

  private async submit(errorKey: keyof typeof copy, work: (current: number) => Promise<void>): Promise<void> {
    if (!this.allowed() || this.busy()) return;
    const current = this.generation;
    this.busy.set(true); this.error.set(null); this.notice.set(null);
    try { await work(current); }
    catch { if (current === this.generation) this.error.set(errorKey); }
    finally { if (current === this.generation) this.busy.set(false); }
  }
}
