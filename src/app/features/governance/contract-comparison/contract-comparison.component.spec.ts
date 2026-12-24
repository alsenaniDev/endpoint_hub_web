import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { ContractComparisonComponent } from './contract-comparison.component';
import { LangService } from '../../../core/services/lang.service';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
describe('Contract comparison workspace',()=>{
  it('supports manual compare and protects the route content across role and language changes',async()=>{
    const structural=signal(false),view=signal(true),lang=signal('en');
    await TestBed.configureTestingModule({imports:[ContractComparisonComponent],providers:[
      provideRouter([]),{provide:LangService,useValue:{lang}},
      {provide:OrganizationContextService,useValue:{structuralOnly:structural,hasPermission:(p:string)=>p==='governance.view'&&view(),canMutate:()=>false}}
    ]}).compileComponents();
    const fixture=TestBed.createComponent(ContractComparisonComponent),c=fixture.componentInstance;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.contract-comparison-entry')).not.toBeNull();
    c.contracts=[JSON.stringify({swagger:'2.0',paths:{'/users':{get:{responses:{'200':{description:'ok'}}}}}}),JSON.stringify({swagger:'2.0',paths:{}})];
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button.primary').click();fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.finding').textContent).toContain('Operation removed');
    lang.set('ar');fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('main').getAttribute('dir')).toBe('rtl');
    expect(fixture.nativeElement.querySelector('.finding').textContent).toContain('حُذفت العملية');
    structural.set(true);fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('main')).toBeNull();
    expect(fixture.nativeElement.querySelector('.contract-comparison-entry')).toBeNull();
    structural.set(false);view.set(false);fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('main')).toBeNull();
  });
});
