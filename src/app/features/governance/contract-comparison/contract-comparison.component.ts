import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../core/services/lang.service';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { GovernanceNavigationComponent } from '../governance-navigation/governance-navigation.component';
import { ContractComparison, compareContracts, MAX_COMPARISON_BYTES, Finding, Severity } from './contract-comparison';

@Component({
  standalone:true, selector:'app-contract-comparison',
  imports:[CommonModule, FormsModule, GovernanceNavigationComponent],
  template:`
    <app-governance-navigation active="comparison"></app-governance-navigation>
    <main *ngIf="allowed(); else denied" class="comparison" [attr.dir]="lang.lang()==='ar'?'rtl':'ltr'">
      <header><div><h1>{{b('Contract comparison','مقارنة العقود')}}</h1><p>{{b('Compare two versions of Swagger or OpenAPI before release.','قارن إصدارين من Swagger أو OpenAPI قبل النشر.')}}</p></div>
      <span class="privacy"><i class="pi pi-lock"></i> {{b('Local only','داخل المتصفح فقط')}}</span></header>
      <p class="notice">{{b('Contracts are never uploaded or executed. This checks selected JSON contract changes, not complete compatibility, security, or runtime behavior.','لا تُرفع العقود ولا تُنفّذ. يفحص هذا التحليل تغييرات محددة في عقود JSON، ولا يثبت التوافق الكامل أو الأمان أو سلوك التشغيل.')}}</p>
      <section class="inputs">
        <article *ngFor="let side of sides; index as i"><h2>{{i===0?b('Previous contract','العقد السابق'):b('New contract','العقد الجديد')}}</h2>
        <label class="file">{{b('Choose JSON file','اختر ملف JSON')}}<input type="file" accept=".json,application/json" (change)="load($event,i)"></label>
        <label [attr.for]="'contract-'+i">{{b('Or paste JSON','أو ألصق JSON')}}</label>
        <textarea [id]="'contract-'+i" [(ngModel)]="contracts[i]" (ngModelChange)="resetResult()" dir="ltr" spellcheck="false" placeholder="{ }"></textarea></article>
      </section>
      <p *ngIf="error" class="error" role="alert">{{error}}</p>
      <div class="actions"><button type="button" (click)="clear()">{{b('Clear','مسح')}}</button><button class="primary" type="button" [disabled]="!contracts[0].trim() || !contracts[1].trim()" (click)="compare()">{{b('Compare contracts','قارن العقود')}}</button></div>
      <section *ngIf="result as r" aria-live="polite">
        <div class="count-grid"><article *ngFor="let s of severities"><strong>{{count(s)}}</strong><span>{{severity(s)}}</span></article></div>
        <p>{{b('Previous operations','العمليات السابقة')}}: {{r.previousOperations}} · {{b('New operations','العمليات الجديدة')}}: {{r.nextOperations}} · {{b('Matched by path and method','المتطابقة بالمسار والطريقة')}}: {{r.matched}}</p>
        <p class="notice">{{b('No detected breaking changes is not proof of compatibility. Review unsupported constraints and validate the backend separately.','عدم اكتشاف تغييرات كاسرة ليس دليلاً على التوافق؛ راجع القيود غير المدعومة وتحقق من الخادم بشكل مستقل.')}}</p>
        <label>{{b('Show findings','عرض النتائج')}} <select [(ngModel)]="filter"><option value="all">{{b('All','الكل')}}</option><option *ngFor="let s of severities" [value]="s">{{severity(s)}}</option></select></label>
        <p *ngIf="!visible().length">{{b('No findings in this category.','لا توجد نتائج في هذه الفئة.')}}</p>
        <article class="finding" *ngFor="let f of visible()"><div><span [class]="'tag '+f.severity">{{severity(f.severity)}}</span><strong>{{label(f.code)}}</strong></div>
          <code dir="ltr">{{f.operation}} · {{f.location}}</code>
          <div class="values"><div><small>{{b('Previous','السابق')}}</small><code dir="ltr">{{f.before}}</code></div><div><small>{{b('New','الجديد')}}</small><code dir="ltr">{{f.after}}</code></div></div>
          <p>{{remediation(f)}}</p></article>
      </section>
    </main>
    <ng-template #denied><p role="alert">{{b('Contract comparison is unavailable for this membership.','مقارنة العقود غير متاحة لهذه العضوية.')}}</p></ng-template>
  `,
  styles:[`
    :host{display:block;color:var(--wb-ink);min-width:0}
    .comparison{display:grid;gap:16px;padding:20px;max-width:1200px;margin:auto;min-width:0}
    header,.actions{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    h1,h2,p{margin:0} h1{font-size:22px} h2{font-size:15px} header p{margin-top:5px;color:var(--wb-readable-muted)}
    .privacy,.notice{padding:12px;border-radius:8px;background:var(--wb-accent-soft);color:var(--wb-ink);line-height:1.6}
    .inputs,.values{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.inputs article,.count-grid article,.finding{border:1px solid var(--wb-border);background:var(--wb-surface);border-radius:var(--wb-radius-sm);padding:16px;min-width:0}
    .inputs article,.finding,.values div{display:grid;gap:10px} label,small{font-size:13px;color:var(--wb-readable-muted)} input{display:block;width:100%;max-width:100%;margin-top:8px}
    textarea{box-sizing:border-box;width:100%;min-height:180px;resize:vertical;font-family:monospace;background:var(--wb-canvas);color:var(--wb-ink);border:1px solid var(--wb-border);border-radius:6px;padding:10px}
    .actions{justify-content:flex-end} button,select{font:inherit;border:1px solid var(--wb-border);border-radius:6px;background:var(--wb-surface);color:var(--wb-ink);padding:10px 14px;cursor:pointer} .primary{background:var(--wb-accent);color:white} button:disabled{opacity:.5;cursor:not-allowed}
    .count-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.count-grid article{display:grid;gap:5px}.count-grid strong{font-size:26px}
    section[aria-live]{display:grid;gap:12px}.finding>div:first-child{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.tag{display:inline-block;border:1px solid currentColor;padding:4px 8px;border-radius:6px;font-size:12px}.breaking,.error{color:#b42318}.safe{color:#137447}.review{color:#9b6100}
    code{display:block;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;color:var(--wb-ink)} .values div{background:var(--wb-canvas);border-radius:6px;padding:10px;min-width:0}.finding p{line-height:1.6;color:var(--wb-readable-muted)}
    @media(max-width:650px){.comparison{padding:12px}.inputs,.values,.count-grid{grid-template-columns:minmax(0,1fr)} .actions button{flex:1}}
  `]
})
export class ContractComparisonComponent {
  readonly lang=inject(LangService);
  readonly org=inject(OrganizationContextService);
  readonly allowed=computed(()=>!this.org.structuralOnly()&&this.org.hasPermission('governance.view'));
  readonly sides=['previous','next'];
  contracts=['','']; error=''; result?:ContractComparison; filter:'all'|Severity='all';
  readonly severities:Severity[]=['breaking','safe','review'];
  b(en:string,ar:string){return this.lang.lang()==='ar'?ar:en;}
  resetResult(){this.result=undefined;this.error='';}
  clear(){this.contracts=['',''];this.resetResult();}
  async load(e:Event,index:number){
    const input=e.target as HTMLInputElement,file=input.files?.[0];
    input.value='';
    if(!file||!this.allowed())return;
    this.resetResult();
    if(file.size>MAX_COMPARISON_BYTES){this.error=this.b('Maximum file size is 2 MB.','الحد الأقصى للملف 2 ميغابايت.');return;}
    try{const contents=await file.text();if(this.allowed()){this.contracts[index]=contents;this.resetResult();}}
    catch{this.error=this.b('Could not read the file.','تعذرت قراءة الملف.');}
  }
  compare(){
    this.resetResult();if(!this.allowed())return;
    try{this.result=compareContracts(this.contracts[0],this.contracts[1]);this.filter='all';}
    catch{this.error=this.b('Could not complete comparison. Use two valid JSON Swagger 2.0 or OpenAPI 3.0/3.1 contracts under 2 MB each, with supported local path references and bounded complexity. No partial result is shown.','تعذرت إتمام المقارنة. استخدم عقدين JSON صالحين من Swagger 2.0 أو OpenAPI 3.0/3.1 بحجم أقل من 2 ميغابايت لكل منهما، مع مراجع مسارات محلية مدعومة وتعقيد محدود. لا تُعرض نتائج جزئية.');}
  }
  count(s:Severity){return this.result?.findings.filter(f=>f.severity===s).length??0;}
  visible(){return this.result?.findings.filter(f=>this.filter==='all'||f.severity===this.filter)??[];}
  severity(s:Severity){return s==='breaking'?this.b('Potential breaking','قد يكسر التكامل'):s==='safe'?this.b('Non-breaking change','تغيير غير كاسر'):this.b('Review needed','يحتاج مراجعة');}
  label(code:string){const labels:Record<string,[string,string]>={'removed-operation':['Operation removed','حُذفت العملية'],'added-operation':['Operation added','أضيفت عملية'],'removed-field':['Field removed','حُذف الحقل'],'added-field':['Field added','أضيف الحقل'],'required-field':['Required field added','أضيف حقل إلزامي'],'required':['Required status changed','تغيّرت إلزامية الحقل'],'type':['Type changed','تغيّر النوع'],'enum':['Allowed values changed','تغيّرت القيم المسموحة'],'removed-media':['Media type removed','حُذف نوع المحتوى'],'added-media':['Media type added','أضيف نوع المحتوى'],'removed-parameter':['Parameter removed','حُذف المعامل'],'added-parameter':['Parameter added','أضيف المعامل'],'removed-status':['Response status removed','حُذف رمز الاستجابة'],'added-status':['Response status added','أضيف رمز الاستجابة'],'unsupported':['Unsupported or incomplete check','فحص غير مدعوم أو غير مكتمل']}; const v=labels[code]??labels['unsupported'];return this.b(v[0],v[1]);}
  remediation(f:Finding){return f.severity==='breaking'?this.b('Preserve the previous contract or coordinate a versioned change with consumers.','احتفظ بالعقد السابق أو نسّق إصداراً جديداً مع المستهلكين.'):f.severity==='review'?this.b('Inspect both contracts and consumer expectations manually; this is not a compatibility decision.','راجع العقدين ومتطلبات المستهلك يدوياً؛ هذه ليست نتيجة توافق.'):this.b('This individual change is compatible within the supported check. Review the remaining contract separately.','هذا التغيير المحدد متوافق ضمن الفحص المدعوم. راجع بقية العقد بشكل مستقل.');}
}
