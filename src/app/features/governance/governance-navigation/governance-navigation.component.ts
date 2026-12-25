import { CommonModule } from '@angular/common';
import { Component, Input, computed, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MANUAL_CONTRACT_COMPARISON_ENABLED } from '../contract-comparison/manual-contract-comparison.feature';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { LangService } from '../../../core/services/lang.service';

export type GovernanceSection = 'standards'|'library'|'evaluate'|'evidence'|'comparison';
@Component({
  selector:'app-governance-navigation', standalone:true, imports:[CommonModule,RouterModule],
  template:`
    <nav class="gov-journey" [attr.aria-label]="b('API Standards sections','أقسام معايير API')">
      <a routerLink="/workbench/governance" [class.active]="active==='standards'" [attr.aria-current]="active==='standards'?'page':null">
        <i class="pi pi-shield" aria-hidden="true"></i><span>{{b('My standards','معايير المؤسسة')}}</span>
      </a>
      <a *ngIf="canManage()" class="standards-library-button" routerLink="/workbench/governance/library" [class.active]="active==='library'" [attr.aria-current]="active==='library'?'page':null">
        <i class="pi pi-book" aria-hidden="true"></i><span>{{b('Standards library','مكتبة المعايير')}}</span>
      </a>
      <a *ngIf="canRun()" class="batch-validate-entry" routerLink="/workbench/governance/validate" [queryParams]="{mode:'batch'}" [class.active]="active==='evaluate'" [attr.aria-current]="active==='evaluate'?'page':null">
        <i class="pi pi-check-square" aria-hidden="true"></i><span>{{b('Run evaluation','تشغيل الفحص')}}</span>
      </a>
      <a *ngIf="!org.structuralOnly() && org.hasPermission('governance.view')" class="evidence-dashboard-entry" routerLink="/workbench/governance/evidence" [class.active]="active==='evidence'" [attr.aria-current]="active==='evidence'?'page':null">
        <i class="pi pi-chart-bar" aria-hidden="true"></i><span>{{b('Results & evidence','النتائج والأدلة')}}</span>
      </a>
      <a *ngIf="comparisonEnabled && !org.structuralOnly() && org.hasPermission('governance.view')" class="contract-comparison-entry" routerLink="/workbench/governance/comparison" [class.active]="active==='comparison'" [attr.aria-current]="active==='comparison'?'page':null">
        <i class="pi pi-file-edit" aria-hidden="true"></i><span>{{b('Contract comparison','مقارنة العقود')}}</span>
      </a>
    </nav>
  `,
  styles:[`
    :host{display:block;container-type:inline-size;margin-block-end:16px}
    .gov-journey{display:flex;gap:4px;flex-wrap:wrap;align-items:stretch;padding:8px 20px;border:1px solid var(--wb-border);border-radius:10px;background:var(--wb-surface)}
    .gov-journey a{display:flex;gap:7px;align-items:center;justify-content:center;border:1px solid transparent;color:var(--wb-readable-muted);padding:10px 13px;min-height:38px;border-radius:var(--wb-radius-sm);text-decoration:none;font-size:12px;font-weight:550;min-width:0;overflow-wrap:anywhere}
    .gov-journey a:hover{background:var(--wb-canvas);color:var(--wb-ink)}
    .gov-journey a.active{background:var(--wb-accent-soft);color:var(--wb-accent);border-color:var(--wb-border);font-weight:650}
    .gov-journey a:focus-visible{outline:2px solid var(--wb-accent);outline-offset:2px}
    @media(min-width:1440px){.gov-journey a{font-size:14px;min-height:42px}}
    @container(max-width:600px){.gov-journey{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:8px 12px}.gov-journey a{justify-content:flex-start;text-align:start;padding:8px 10px;min-height:42px}.gov-journey i{flex-shrink:0}}
  `]
})
export class GovernanceNavigationComponent {
  @Input() active:GovernanceSection='standards';
  readonly comparisonEnabled=MANUAL_CONTRACT_COMPARISON_ENABLED;
  readonly org=inject(OrganizationContextService);
  private readonly lang=inject(LangService);
  readonly canManage=computed(()=>this.org.canMutate()&&this.org.hasPermission('governance.manage'));
  readonly canRun=computed(()=>this.org.canMutate()&&this.org.hasPermission('governance.run'));
  b(en:string,ar:string):string{return this.lang.lang()==='ar'?ar:en;}
}
