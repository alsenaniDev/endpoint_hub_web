import { ApiUtcPipe } from '../../../core/pipes/api-utc.pipe';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DropdownModule } from 'primeng/dropdown';
import { catchError, EMPTY, Subject, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../../../core/services/api.service';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { LangService } from '../../../core/services/lang.service';
import { GovernanceHistoryRow, PagedResult } from '../../../core/models/models';

@Component({
  selector:'app-governance-history',standalone:true,imports: [ApiUtcPipe, CommonModule,FormsModule,RouterModule,DropdownModule],
  templateUrl:'./governance-history.component.html',
  styleUrls:['./governance-history.component.scss','../governance-workspace.scss']
})
export class GovernanceHistoryComponent implements OnInit{
  private readonly api=inject(ApiService);
  private readonly org=inject(OrganizationContextService);
  private readonly lang=inject(LangService);
  private readonly destroy=inject(DestroyRef);
  private readonly request=new Subject<void>();
  readonly loading=signal(false);readonly error=signal(false);
  readonly page=signal(1);readonly result=signal<PagedResult<GovernanceHistoryRow>|null>(null);
  readonly options=[7,30,90];days=30;
  b(en:string,ar:string):string{return this.lang.lang()==='ar'?ar:en;}
  ngOnInit():void{
    this.request.pipe(switchMap(()=>{
      this.loading.set(true);this.error.set(false);this.result.set(null);
      return this.api.getGovernanceHistory(this.days,this.page(),20).pipe(catchError(()=>{
        this.error.set(true);this.loading.set(false);return EMPTY;
      }));
    }),takeUntilDestroyed(this.destroy)).subscribe(r=>{
      this.loading.set(false);
      if(r.success&&r.data)this.result.set(r.data);else this.error.set(true);
    });
    this.org.scopeChanges$.pipe(takeUntilDestroyed(this.destroy)).subscribe(()=>{
      this.result.set(null);this.page.set(1);this.load();
    });
    this.load();
  }
  load():void{if(!this.org.structuralOnly()&&this.org.hasPermission('governance.view'))this.request.next();}
  changeDays():void{this.page.set(1);this.load();}
  move(delta:number):void{
    const result=this.result();if(!result||this.loading()||delta<0&&!result.hasPreviousPage||delta>0&&!result.hasNextPage)return;
    this.page.update(p=>p+delta);this.load();
  }
  scope(r:GovernanceHistoryRow):string{
    const names:Record<string,string>={Team:this.b('Team','فريق'),System:this.b('System','نظام'),Environment:this.b('Environment','بيئة'),SwaggerSource:this.b('Swagger source','مصدر Swagger'),Endpoint:this.b('Endpoint','نقطة نهاية'),Default:this.b('Default scope','النطاق الافتراضي')};
    return (names[r.scopeType]??r.scopeType)+(r.scopeName?' · '+r.scopeName:r.scopeType==='Default'?'':' · '+this.b('Resource unavailable','المورد غير متاح'));
  }
  status(s:string):string{
    const names:Record<string,string>={Completed:this.b('Completed','مكتمل'),Failed:this.b('Failed','فشل التنفيذ'),Running:this.b('Running','جارٍ التنفيذ'),Pending:this.b('Pending','قيد الانتظار')};
    return names[s]??s;
  }
}
