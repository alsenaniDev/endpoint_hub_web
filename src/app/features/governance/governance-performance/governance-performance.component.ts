import { ApiUtcPipe } from '../../../core/pipes/api-utc.pipe';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DropdownModule } from 'primeng/dropdown';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of, Subject, switchMap } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { LangService } from '../../../core/services/lang.service';
import { GovernancePerformanceEvidence } from '../../../core/models/models';

@Component({
  selector:'app-governance-performance',standalone:true,
  imports: [ApiUtcPipe, CommonModule,FormsModule,RouterModule,DropdownModule],
  templateUrl:'./governance-performance.component.html',
  styleUrls:['../governance-evidence/governance-evidence.component.scss','../governance-workspace.scss']
})
export class GovernancePerformanceComponent implements OnInit {
  private api=inject(ApiService); private org=inject(OrganizationContextService); private lang=inject(LangService); private destroy=inject(DestroyRef);
  readonly options=signal<{id:string,label:string}[]>([]);
  readonly data=signal<GovernancePerformanceEvidence|null>(null);
  readonly busy=signal(false); readonly searchBusy=signal(false); readonly error=signal(false); readonly searchError=signal(false);
  private queries=new Subject<{endpoint:string,target:number,days:number}|null>();
  private searches=new Subject<string>();
  endpoint:string|null=null; search=''; target=1000; days=7;
  readonly windows=[{label:'7',value:7},{label:'30',value:30}];
  b(en:string,ar:string):string{return this.lang.lang()==='ar'?ar:en;}
  get valid(){return !!this.endpoint&&Number.isInteger(this.target)&&this.target>=100&&this.target<=60000&&(this.days===7||this.days===30);}
  ngOnInit(){
    this.searches.pipe(switchMap(s=>{
      this.searchBusy.set(true);this.searchError.set(false);
      return this.api.getEndpoints({search:s||undefined,page:1,pageSize:50}).pipe(catchError(()=>of({success:false,data:undefined})));
    }),takeUntilDestroyed(this.destroy)).subscribe(r=>{
      this.searchBusy.set(false);this.searchError.set(!r.success);
      const saved=this.options().find(x=>x.id===this.endpoint);
      const items=(r.success?r.data?.items??[]:[]).filter(x=>['GET','HEAD'].includes(x.method)&&!/[{}?#]/.test(x.path)).map(x=>({id:x.id,label:x.method+' '+x.path+' · '+x.systemName+' / '+x.environmentName}));
      this.options.set(saved&&!items.some(x=>x.id===saved.id)?[saved,...items]:items);
    });
    this.queries.pipe(switchMap(q=>{
      if(!q)return of({success:true,data:undefined});
      return this.api.getGovernancePerformance(q.endpoint,q.target,q.days).pipe(catchError(()=>of({success:false,data:undefined})));
    }),takeUntilDestroyed(this.destroy)).subscribe(r=>{this.busy.set(false);this.error.set(!r.success);this.data.set(r.success?r.data??null:null);});
    this.org.scopeChanges$.pipe(takeUntilDestroyed(this.destroy)).subscribe(()=>{this.endpoint=null;this.options.set([]);this.search='';this.reset();this.searchNow();});
    this.searchNow();
  }
  searchNow(){this.searches.next(this.search.trim());}
  reset(){this.error.set(false);this.data.set(null);this.busy.set(false);this.queries.next(null);}
  assess(){if(!this.valid||this.org.structuralOnly()||!this.org.hasPermission('governance.view')||!this.org.hasPermission('endpoints.view'))return;this.data.set(null);this.error.set(false);this.busy.set(true);this.queries.next({endpoint:this.endpoint!,target:this.target,days:this.days});}
  ms(v:number|null){return v==null?'—':v.toLocaleString(this.lang.lang())+' ms';}
}
