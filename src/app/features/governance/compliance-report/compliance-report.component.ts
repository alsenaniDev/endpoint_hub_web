import { ApiUtcPipe } from '../../../core/pipes/api-utc.pipe';
import { governanceRunDocument, downloadEvidenceCsv, downloadEvidenceHtml } from '../governance-report-export';
import { GovernanceNavigationComponent } from '../governance-navigation/governance-navigation.component';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { LangService } from '../../../core/services/lang.service';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import {
  ComplianceReportDto, EndpointComplianceSummaryDto,
  ValidationResultDto, ValidationSeverity, ValidationStatus
} from '../../../core/models/models';
import { LoadingComponent } from '../../../shared/components/loading/loading.component';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { apiErrorKey } from '../../../core/models/organization';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-compliance-report',
  standalone: true,
  imports: [ApiUtcPipe, GovernanceNavigationComponent, CommonModule, FormsModule, DropdownModule, RouterModule, LoadingComponent, TranslatePipe],
  templateUrl: './compliance-report.component.html',
  styleUrls: ['./compliance-report.component.scss', '../governance-workspace.scss']
})
export class ComplianceReportComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private lang=inject(LangService);
  b(en:string,ar:string):string{return this.lang.lang()==='ar'?ar:en;}
  readonly organization = inject(OrganizationContextService);
  selectedFindingId='';
  findingFilter:'all'|'failed'|'unverified'|'passed'='all';
  methodFilter='';
  readonly findingTabs=[{key:'all',en:'All endpoints',ar:'جميع النقاط'},{key:'failed',en:'Violations',ar:'المخالفات'},{key:'unverified',en:'Unverified',ar:'لم يكتمل فحصها'},{key:'passed',en:'Compliant',ar:'مطابقة'}] as const;
  readonly severityOptions=['','Info','Warning','Error','Critical'];
  readonly methodOptions=['','GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','TRACE'];
  get unverifiedCount(){const r=this.report();return r?Math.max(0,r.totalEndpoints-r.passedEndpoints-r.failedEndpoints):0;}
  get verifiedCount(){return (this.report()?.endpointSummaries??[]).filter(e=>e.passedRules+e.failedRules>0&&e.skippedRules===0).length;}
  get coverage(){const total=this.report()?.totalEndpoints??0;return total?Math.min(100,100*this.verifiedCount/total):0;}
  tabCount(key:string):number{const r=this.report();return !r?0:key==='all'?r.totalEndpoints:key==='failed'?r.failedEndpoints:key==='passed'?r.passedEndpoints:this.unverifiedCount;}
  category(e:EndpointComplianceSummaryDto):'failed'|'unverified'|'passed'{return e.failedRules>0?'failed':e.passedRules>0&&e.skippedRules===0?'passed':'unverified';}
  selectFilter(key:'all'|'failed'|'unverified'|'passed'):void{this.findingFilter=key;this.filterSeverity='';this.selectedFindingId='';}
  selectFinding(id:string):void{this.selectedFindingId=id;}
  get selectedFinding(){return this.filteredSummaries.find(e=>e.endpointId===this.selectedFindingId)??this.filteredSummaries[0]??null;}
  highestSeverity(e:EndpointComplianceSummaryDto):ValidationSeverity|'' {
    return [...this.severities].reverse().find(s=>e.violations.some(v=>v.severity===s))??'';
  }
  readonly structuralOnly = this.organization.structuralOnly;
  readonly workbench = inject(Router).url.startsWith('/workbench');
  readonly baseRoute = this.workbench ? '/workbench/governance' : '/governance';
  errorKey = signal<string | null>(null);

  readonly exportError=signal(false);
  private reportTenantId:string|null=null;
  get canExport():boolean{
    return !!this.reportTenantId&&this.reportTenantId===this.organization.activeOrganization()?.id&&
      !this.structuralOnly()&&this.organization.hasPermission('governance.view')&&this.organization.hasPermission('export.view');
  }
  exportReport(format:'csv'|'html'):void{
    const report=this.report();if(!report||this.loading()||!this.canExport)return;
    const doc=governanceRunDocument(report,this.organization.activeOrganization()?.name??'',this.lang.lang()==='ar'?'ar':'en');
    this.exportError.set(false);
    try{if(format==='csv')downloadEvidenceCsv(doc);else downloadEvidenceHtml(doc);}catch{this.exportError.set(true);}
  }
  runId = '';
  report = signal<ComplianceReportDto | null>(null);
  loading = signal(true);
  expandedEndpoints = new Set<string>();
  filterSeverity: ValidationSeverity | '' = '';
  searchPath = '';

  ngOnInit(): void {
    this.reportTenantId=this.organization.activeOrganization()?.id??null;
    this.runId = this.route.snapshot.paramMap.get('runId') ?? '';
    this.api.getComplianceReport(this.runId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => { if (res.success && res.data) {this.report.set(res.data); if(this.workbench)this.findingFilter=res.data.failedEndpoints>0?'failed':this.unverifiedCount>0?'unverified':'all';} else this.errorKey.set(apiErrorKey(500)); this.loading.set(false); },
      error: error => { this.errorKey.set(apiErrorKey(error.status ?? 500)); this.loading.set(false); }
    });
  }

  get hasEvaluatedRules(): boolean {
    return this.report()?.overallScore != null && (this.report()?.endpointSummaries ?? []).some(ep => ep.passedRules + ep.failedRules > 0);
  }

  get hasSkippedRules(): boolean {
    return (this.report()?.endpointSummaries ?? []).some(ep => ep.skippedRules > 0);
  }

  get filteredSummaries(): EndpointComplianceSummaryDto[] {
    let items = this.report()?.endpointSummaries ?? [];
        if(this.workbench && this.findingFilter!=='all')items=items.filter(e=>this.category(e)===this.findingFilter);
    if(this.methodFilter)items=items.filter(e=>e.method.toUpperCase()===this.methodFilter);
    if (!this.structuralOnly() && this.searchPath) items = items.filter(e => (e.path+' '+e.method+' '+e.violations.map(v=>v.ruleName).join(' ')).toLowerCase().includes(this.searchPath.toLowerCase()));
    if (this.filterSeverity) items = items.filter(e => e.violations.some(v => v.severity === this.filterSeverity));
    return items;
  }

  toggleEndpoint(id: string): void {
    if(this.workbench)this.selectFinding(id);if (this.expandedEndpoints.has(id)) this.expandedEndpoints.delete(id);
    else this.expandedEndpoints.add(id);
  }

  isExpanded(id: string): boolean { return this.expandedEndpoints.has(id); }

  scoreClass(score: number | null): string {
    if (score == null) return '';
    if (score >= 80) return 'score-high';
    if (score >= 50) return 'score-mid';
    return 'score-low';
  }

  severityClass(s: ValidationSeverity): string {
    return { Info: 'badge-info', Warning: 'badge-warning', Error: 'badge-error', Critical: 'badge-critical' }[s] ?? '';
  }

  statusIcon(s: ValidationStatus): string {
    return { Passed: '✓', Failed: '✗', Skipped: '-', NotApplicable: '-' }[s] ?? '';
  }

  readonly severities: ValidationSeverity[] = ['Info', 'Warning', 'Error', 'Critical'];
}
