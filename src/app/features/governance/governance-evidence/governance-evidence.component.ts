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
import { GovernanceEvidenceDashboard, SystemDto } from '../../../core/models/models';

@Component({
  selector:'app-governance-evidence',
  standalone:true,
  imports:[CommonModule,FormsModule,RouterModule,DropdownModule],
  templateUrl:'./governance-evidence.component.html',
  styleUrls:['./governance-evidence.component.scss','../governance-workspace.scss']
})
export class GovernanceEvidenceComponent implements OnInit {
  private readonly api=inject(ApiService);
  private readonly org=inject(OrganizationContextService);
  private readonly lang=inject(LangService);
  private readonly destroy=inject(DestroyRef);
  private readonly refresh=new Subject<string|null>();
  readonly data=signal<GovernanceEvidenceDashboard|null>(null);
  readonly loading=signal(false);
  readonly error=signal(false);
  readonly systems=signal<SystemDto[]>([]);
  readonly moreSystems=signal(false);
  readonly systemPage=signal(1);
  systemId:string|null=null;
  b(en:string,ar:string):string{return this.lang.lang()==='ar'?ar:en;}
  ngOnInit():void{
    this.refresh.pipe(switchMap(id=>{
      this.error.set(false);this.data.set(null);this.loading.set(true);
      return this.api.getGovernanceEvidence(id??undefined).pipe(catchError(()=>{
        this.error.set(true);this.loading.set(false);return EMPTY;
      }));
    }),takeUntilDestroyed(this.destroy)).subscribe(r=>{
      this.loading.set(false);if(r.success&&r.data)this.data.set(r.data);else this.error.set(true);
    });
    this.org.scopeChanges$.pipe(takeUntilDestroyed(this.destroy)).subscribe(()=>{
      this.systemId=null;this.systemPage.set(1);this.systems.set([]);this.loadSystems();this.load();
    });
    this.loadSystems();this.load();
  }
  loadSystems(append=false):void{
    const tenant=this.org.activeOrganizationId();
    this.api.getSystems(undefined,undefined,this.systemPage(),100).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:r=>{if(tenant!==this.org.activeOrganizationId()||!r.success||!r.data)return;
        this.systems.set(append?[...this.systems(),...r.data.items]:r.data.items);
        this.moreSystems.set(r.data.hasNextPage);},error:()=>this.moreSystems.set(false)
    });
  }
  nextSystems():void{this.systemPage.update(p=>p+1);this.loadSystems(true);}
  load():void{if(!this.org.structuralOnly())this.refresh.next(this.systemId);}
  percent(value:number|null):string{return value==null?'—':value.toLocaleString(this.lang.lang(),{maximumFractionDigits:1})+'%';}
  severityLabel(value:string):string{
    const labels:Record<string,string>={Critical:'حرج',Error:'خطأ',Warning:'تحذير',Info:'معلومة'};
    return this.b(value,labels[value]??value);
  }
}
