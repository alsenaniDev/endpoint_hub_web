import { GovernanceDeleteDialogComponent } from '../governance-delete-dialog.component';
import { ApiUtcPipe } from '../../../core/pipes/api-utc.pipe';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, switchMap, Subject, takeUntil } from 'rxjs';
import { CommonModule } from '@angular/common';
import { DropdownModule } from 'primeng/dropdown';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { ApiStandardDto } from '../../../core/models/models';
import { LoadingComponent } from '../../../shared/components/loading/loading.component';
import { PermissionDirective } from '../../../core/directives/permission.directive';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { apiErrorKey } from '../../../core/models/organization';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { GovernanceDetailComponent } from '../governance-detail/governance-detail.component';
import { GovernanceNavigationComponent, GovernanceSection } from '../governance-navigation/governance-navigation.component';
import { GovernanceEvidenceComponent } from '../governance-evidence/governance-evidence.component';
import { StandardsLibraryComponent } from '../standards-library/standards-library.component';
import { LangService } from '../../../core/services/lang.service';
import { StandardDocumentImportComponent } from '../standard-document-import/standard-document-import.component';

@Component({
  selector: 'app-governance-standards',
  standalone: true,
  imports: [GovernanceDeleteDialogComponent, ApiUtcPipe, CommonModule, FormsModule, DropdownModule, ReactiveFormsModule, RouterModule, LoadingComponent, PermissionDirective, TranslatePipe, GovernanceDetailComponent, StandardDocumentImportComponent, StandardsLibraryComponent, GovernanceEvidenceComponent, GovernanceNavigationComponent],
  templateUrl: './governance-standards.component.html',
  styleUrls: ['./governance-standards.component.scss', '../governance-workspace.scss']
})
export class GovernanceStandardsComponent implements OnInit {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);
  private reload = new Subject<void>();
  readonly organization = inject(OrganizationContextService);
  private readonly router=inject(Router);
  private readonly route=inject(ActivatedRoute);
  readonly workbench = this.router.url.startsWith('/workbench');
  readonly section:GovernanceSection = this.workbench ? this.route.snapshot.data['governanceSection'] ?? 'standards' : 'standards';
  readonly structuralOnly = this.organization.structuralOnly;
  readonly canManage = computed(() => this.organization.canMutate() && this.organization.hasPermission('governance.manage'));
  readonly canRun = computed(() => this.organization.canMutate() && this.organization.hasPermission('governance.run'));
  // Paused until assisted document analysis is ready. Keep the existing importer intact.
  readonly pdfImportEnabled: boolean = false;
  readonly canImportPdf = computed(() => this.pdfImportEnabled && this.canManage());
  errorKey = signal<string | null>(null);
  selectedId = signal<string | null>(null);
  private focusedStandard = signal<ApiStandardDto | null>(null);
  // Focus an installed standard without silently applying a name filter to all standards.
  visibleStandards = computed(() => {
    const items = this.standards();
    const focused = this.focusedStandard();
    return !this.structuralOnly() && focused && !items.some(s => s.id === focused.id) ? [focused, ...items] : items;
  });
  selectedStandards = computed(() => this.visibleStandards().filter(s => s.id === this.selectedId()));
  isPinned(id: string): boolean {
    return this.focusedStandard()?.id === id && !this.standards().some(s => s.id === id);
  }
  statusFilter: boolean | undefined;

  standards = signal<ApiStandardDto[]>([]);
  statusOptions = [{label:'gov.allStatuses',value:''},{label:'gov.active',value:'true'},{label:'gov.inactive',value:'false'}];
  loading = signal(true);
  saving = signal(false);
  pendingDelete = signal<ApiStandardDto | null>(null);
  deleting = signal(false);
  showForm = false;
  showImport = false;
  showLibrary = false;

  private readonly lang = inject(LangService);
  b(en:string,ar:string):string { return this.lang.lang()==="ar"?ar:en; }
  openLibrary():void {
    if(!this.canManage() || !this.organization.requireMutation("governance.manage"))return;
    this.closeForm();this.showImport=false;
    if(this.workbench){void this.router.navigate(['/workbench/governance/library']);return;}
    this.showLibrary=true;
  }
  closeLibrary():void {
    this.showLibrary=false;
    if(this.workbench)void this.router.navigate(['/workbench/governance']);
  }
  installedStandard(standard:ApiStandardDto):void {
    if(this.workbench){void this.router.navigate(['/workbench/governance'],{queryParams:{standardId:standard.id}});return;}
    this.showLibrary=false;this.importedStandard(standard);
  }
  editingId: string | null = null;
  search = '';
  totalCount = 0;
  page = 1;
  pageSize = 20;

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    description: [''],
    isActive: [true]
  });

  ngOnInit(): void {
    if(this.section!=='standards')return;
    this.organization.scopeChanges$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(()=>{this.focusedStandard.set(null);this.selectedId.set(null);this.standards.set([]);this.totalCount=0;this.pendingDelete.set(null);});
    const selected=this.route.snapshot.queryParamMap.get('standardId');
    if(selected)this.selectedId.set(selected);
    this.reload.pipe(
      switchMap(() => this.api.getStandards(this.structuralOnly() ? undefined : this.search || undefined,
        this.statusFilter, this.page, this.pageSize).pipe(takeUntil(this.organization.scopeChanges$),
          catchError(error => { this.fail(error); return EMPTY; }))),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: res => {
        this.loading.set(false);
        if (!res.success || !res.data) { this.fail(); return; }
        this.standards.set(res.data.items);
        this.totalCount = res.data.totalCount;
        if (!this.visibleStandards().some(s => s.id === this.selectedId())) this.selectedId.set(this.visibleStandards()[0]?.id ?? null);
      },
      error: error => this.fail(error)
    });
    // Keep the first unfiltered page; pin the authorized selected standard only when it is outside that page.
    if(selected && !this.structuralOnly()) this.loadFocused(selected);
    else this.load();
  }

  private loadFocused(id: string): void {
    this.api.getStandard(id).pipe(takeUntil(this.organization.scopeChanges$),takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{this.focusedStandard.set(!this.search && this.statusFilter===undefined && this.page===1 && this.selectedId()===id && r.success && r.data?.id===id ? r.data : null);this.load();},
      error:()=>{this.focusedStandard.set(null);this.load();}
    });
  }

  load(): void {
    this.loading.set(true);
    this.errorKey.set(null);
    this.reload.next();

  }

  refreshList(): void {
    const focused=this.focusedStandard();
    if(focused) this.loadFocused(focused.id);
    else this.load();
  }

  openImport(): void {
    if(!this.canImportPdf() || !this.organization.requireMutation('governance.manage'))return;
    this.closeForm();this.showImport=true;
  }
  importedStandard(standard:ApiStandardDto): void {
    this.showImport=false;this.search='';this.statusFilter=undefined;this.page=1;this.focusedStandard.set(standard);
    this.selectedId.set(standard.id);this.load();
  }
  openForm(std?: ApiStandardDto): void {
    if (!this.organization.requireMutation('governance.manage')) return;
    this.showImport=false;
    this.editingId = std?.id ?? null;
    this.form.reset({ name: std?.name ?? '', description: std?.description ?? '', isActive: std?.isActive ?? true });
    this.showForm = true;
  }

  closeForm(): void { this.showForm = false; this.editingId = null; }

  submit(): void {
    if (!this.organization.requireMutation('governance.manage')) return;
    if (this.form.invalid) return;
    this.saving.set(true);
    const values = this.form.getRawValue();
    const payload = { name: values.name!, description: values.description ?? undefined, isActive: values.isActive === true };
    const obs = this.editingId
      ? this.api.updateStandard(this.editingId, payload)
      : this.api.createStandard(payload);
    obs.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => { if (!res.success) { this.fail(); return; } this.closeForm(); this.refreshList(); this.saving.set(false); },
      error: error => this.fail(error)
    });
  }

  delete(id: string): void {
    if (this.deleting() || !this.organization.requireMutation('governance.manage')) return;
    const target = this.visibleStandards().find(s=>s.id===id);
    if (target) this.pendingDelete.set(target);
  }

  cancelDelete(): void {
    if(!this.deleting()) this.pendingDelete.set(null);
  }

  confirmDelete(): void {
    const target=this.pendingDelete();
    if(!target || this.deleting() || !this.organization.requireMutation('governance.manage')) return;
    if(!this.visibleStandards().some(s=>s.id===target.id)){this.pendingDelete.set(null);return;}
    const id=target.id;
    this.deleting.set(true);
    this.api.deleteStandard(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.deleting.set(false);this.pendingDelete.set(null);
        if (res.success) { if(this.focusedStandard()?.id===id)this.focusedStandard.set(null); this.load(); } else this.fail();
      }, error: error => { this.deleting.set(false);this.pendingDelete.set(null);this.fail(error); }
    });
  }

  private fail(error?: { status?: number }): void {
    this.errorKey.set(apiErrorKey(error?.status ?? 500));
    this.loading.set(false);
    this.saving.set(false);
  }

  onStatusChange(value: string): void {
    this.focusedStandard.set(null);
    this.statusFilter = value === '' ? undefined : value === 'true';
    this.page = 1;
    this.load();
  }

  trackStandard(_: number, standard: ApiStandardDto): string { return standard.id; }

  onSearch(e: Event): void {
    this.focusedStandard.set(null);
    this.search = (e.target as HTMLInputElement).value;
    this.page = 1;
    this.load();
  }

  get totalPages(): number { return Math.ceil(this.totalCount / this.pageSize); }
  prev(): void { if (this.page > 1) { this.focusedStandard.set(null); this.page--; this.load(); } }
  next(): void { if (this.page < this.totalPages) { this.focusedStandard.set(null); this.page++; this.load(); } }
}
