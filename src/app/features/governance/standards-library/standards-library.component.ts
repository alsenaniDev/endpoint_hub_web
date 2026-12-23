import { CommonModule } from '@angular/common';
import { Component, DestroyRef, EventEmitter, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiStandardDto, CatalogPack, CatalogRule } from '../../../core/models/models';
import { ApiService } from '../../../core/services/api.service';
import { LangService } from '../../../core/services/lang.service';
import { OrganizationContextService } from '../../../core/services/organization-context.service';

@Component({
  selector: 'app-standards-library',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './standards-library.component.html',
  styleUrls: ['./standards-library.component.scss']
})
export class StandardsLibraryComponent implements OnInit {
  private api = inject(ApiService);
  private lang = inject(LangService);
  private organization = inject(OrganizationContextService);
  private destroy = inject(DestroyRef);
  private closedScope = false;
  @Output() closed = new EventEmitter<void>();
  @Output() installed = new EventEmitter<ApiStandardDto>();
  packs: CatalogPack[] = [];
  pack?: CatalogPack;
  selected = new Set<string>();
  name = '';
  loading = true;
  saving = false;
  error = '';
  b(en: string, ar: string) { return this.lang.lang() === 'ar' ? ar : en; }
  ngOnInit() {
    this.organization.scopeChanges$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
      this.closedScope = true;
      this.closed.emit();
    });
    this.load();
  }
  load() {
    this.loading = true; this.error = '';
    this.api.getGovernanceCatalog().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: r => { this.loading = false; if (this.closedScope) return; if (r.success && r.data) this.packs = r.data; else this.error = r.message || this.b('Could not load library.','تعذر تحميل المكتبة.'); },
      error: () => { this.loading = false; this.error = this.b('Could not load library.','تعذر تحميل المكتبة.'); }
    });
  }
  choose(pack: CatalogPack) {
    if (this.saving) return;
    this.pack = pack; this.name = this.b(pack.nameEn,pack.nameAr); this.selected = new Set(pack.rules.map(r=>r.id)); this.error = '';
  }
  toggle(rule: CatalogRule, checked: boolean) { if (checked) this.selected.add(rule.id); else this.selected.delete(rule.id); }
  selectAll(value: boolean) { this.selected = new Set(value ? this.pack?.rules.map(r=>r.id) : []); }
  back() { if(!this.saving){this.pack=undefined;this.error='';} }
  get valid() { return !!this.pack && !!this.name.trim() && this.name.trim().length<=200 && this.selected.size>0 && !this.saving; }
  save() {
    if(!this.valid || !this.pack || this.closedScope || !this.organization.requireMutation('governance.manage')) return;
    this.saving=true;this.error='';
    this.api.installGovernancePack({packId:this.pack.id,name:this.name.trim(),ruleIds:[...this.selected],language:this.lang.lang()})
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next:r=>{this.saving=false;if(this.closedScope)return;if(r.success&&r.data)this.installed.emit(r.data);else this.error=r.message||this.b('Could not create standard.','تعذر إنشاء المعيار.');},
        error:e=>{this.saving=false;if(this.closedScope)return;this.error=e.status===409?this.b('A standard with this name already exists. Choose another name.','يوجد معيار بهذا الاسم. اختر اسمًا آخر.'):this.b('Could not create standard. Check your permissions and selection.','تعذر إنشاء المعيار. تحقق من الصلاحيات والتحديد.');}
      });
  }
}
