import { Component, HostListener, OnDestroy, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, Validators, AbstractControl, ValidationErrors, FormArray, FormGroup } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { OnboardingTourService } from '../../core/services/onboarding-tour.service';
import { AuthService } from '../../core/services/auth.service';
import { EnvironmentDto, SystemDto, EnvironmentType, SwaggerSourceDto } from '../../core/models/models';
import { LoadingComponent } from '../../shared/components/loading/loading.component';
import { SideDrawerComponent } from '../../shared/components/side-drawer/side-drawer.component';
import { TranslatePipe } from '../../core/pipes/translate.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { apiErrorKey, subscriptionRestrictionKey, swaggerSyncRestrictionKey } from '../../core/models/organization';
import { TranslateService } from '../../core/services/translate.service';

@Component({
  selector: 'app-environments',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, DropdownModule, RouterModule, LoadingComponent, SideDrawerComponent, TranslatePipe],
  templateUrl: './environments.component.html',
  styleUrls: ['./environments.component.scss']
})
export class EnvironmentsComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private readonly translate = inject(TranslateService);
  auth = inject(AuthService);
  readonly organization = inject(OrganizationContextService);
  readonly readError = signal<string | null>(null);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  readonly isWorkbench = inject(Router).url.startsWith('/workbench');

  environments = signal<EnvironmentDto[]>([]);
  systems = signal<SystemDto[]>([]);
  loading = signal(true);
  saving = signal(false);
  readonly mutationError = signal<string | null>(null);
  showForm = false;
  editingId: string | null = null;
  syncing = signal<Record<string, boolean>>({});
  syncResults = signal<Record<string, string>>({});
  selectedEnvironmentId = signal<string | null>(null);
  readonly pendingDeleteId = signal<string | null>(null);
  readonly selectedEnvironment = computed(() =>
    this.filteredEnvs().find(environment => environment.id === this.selectedEnvironmentId()) ?? null
  );
  readonly selectedSystem = computed(() => {
    const environment = this.selectedEnvironment();
    return environment ? this.systems().find(system => system.id === environment.systemId) ?? null : null;
  });
  private scopeChangesSubscription?: Subscription;
  private workbenchLoadSubscription?: Subscription;

  filterSystemId = signal('');
  filterEnvType = signal('');
  filterStatus = signal('');
  searchTerm = signal('');
  existingSourceIds = signal<string[]>([]);
  activeTab = signal<'single' | 'multi'>('single');


  hasActiveFilters = computed(() =>
    !!this.filterSystemId() || !!this.filterEnvType() || !!this.filterStatus() || !!this.searchTerm()
  );

  filteredEnvs = computed(() => {
    const sysId = this.filterSystemId();
    const type = this.filterEnvType();
    const status = this.filterStatus();
    const q = this.searchTerm().toLowerCase().trim();
    return this.environments().filter(env => {
      if (sysId && env.systemId !== sysId) return false;
      if (type && env.environmentType !== type) return false;
      if (status === 'active' && !env.isActive) return false;
      if (status === 'inactive' && env.isActive) return false;
      if (q && !env.systemName.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  filteredCount = computed(() => this.filteredEnvs().length);

  systemGroups = computed(() => {
    const map = new Map<string, { systemName: string; envs: EnvironmentDto[] }>();
    for (const env of this.filteredEnvs()) {
      if (!map.has(env.systemId)) map.set(env.systemId, { systemName: env.systemName, envs: [] });
      map.get(env.systemId)!.envs.push(env);
    }
    return Array.from(map.values()).sort((a, b) => a.systemName.localeCompare(b.systemName));
  });

  readonly envTypes = computed(() => [
    { value: 'Local', label: this.translate.t('environments.type.local') },
    { value: 'Development', label: this.translate.t('environments.type.development') },
    { value: 'Staging', label: this.translate.t('environments.type.staging') },
    { value: 'UAT', label: this.translate.t('environments.type.uat') },
    { value: 'Production', label: this.translate.t('environments.type.production') }
  ]);

  publicUrlValidator = (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    if (!value) return null;
    if (!/^https:\/\//i.test(value) || value.length > 500) return { publicUrl: true };
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase().replace(/\.+$/, '');
      if (url.protocol !== 'https:' || url.port && url.port !== '443' || url.username || url.password ||
          url.search || url.hash || !host || host === 'endpointshub.com' || host.endsWith('.endpointshub.com') ||
          host === 'web-staging-b9846788.up.railway.app' || host === 'localhost' ||
          host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') ||
          /^(?:0|10|127)\.|^192\.168\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\./.test(host)) return { publicUrl: true };
      return null;
    } catch { return { publicUrl: true }; }
  };

  swaggerUrlValidator = (control: AbstractControl): ValidationErrors | null => {
    const invalid = this.publicUrlValidator(control);
    if (invalid) return invalid;
    const url: string = (control.value ?? '').trim();
    return !url || url.toLowerCase().endsWith('.json') ? null : { swaggerJson: true };
  };

  // Ignore hidden legacy single-version fields while editing version-specific sources.
  singleBaseUrlValidator = (control: AbstractControl): ValidationErrors | null =>
    this.activeTab() === 'single' ? this.publicUrlValidator(control) : null;

  singleSwaggerUrlValidator = (control: AbstractControl): ValidationErrors | null =>
    this.activeTab() === 'single' ? this.swaggerUrlValidator(control) : null;

  selectConnectivityTab(tab: 'single' | 'multi'): void {
    this.activeTab.set(tab);
    this.form.controls.swaggerUrl.updateValueAndValidity();
    this.form.controls.baseUrl.updateValueAndValidity();
    this.form.updateValueAndValidity();
  }

  form = this.fb.group({
    systemId: ['', Validators.required],
    name: ['', Validators.required],
    environmentType: ['Development', Validators.required],
    swaggerUrl: ['', [this.singleSwaggerUrlValidator]],
    baseUrl: ['', [this.singleBaseUrlValidator]],
    isActive: [true],
    sources: this.fb.array([])
  }, {
    validators: (form: AbstractControl) =>
      this.activeTab() === 'single' && form.get('swaggerUrl')?.value?.trim() && !form.get('baseUrl')?.value?.trim()
        ? { baseUrlRequired: true } : null
  });

  get sourcesArray(): FormArray { return this.form.get('sources') as FormArray; }

  newSourceGroup(s?: SwaggerSourceDto): FormGroup {
    return this.fb.group({
      id: [s?.id ?? null],
      label: [s?.label ?? '', Validators.required],
      url: [s?.url ?? '', [Validators.required, this.swaggerUrlValidator]],
      baseUrl: [s?.baseUrl ?? '', [Validators.required, this.publicUrlValidator]],
      isActive: [s?.isActive ?? true]
    });
  }

  addSource(): void { this.sourcesArray.push(this.newSourceGroup()); }

  removeSource(i: number): void { this.sourcesArray.removeAt(i); }

  ngOnInit(): void {
    if (this.isWorkbench) {
      this.scopeChangesSubscription = this.organization.changes$.subscribe(() => this.loadWorkbenchData());
      this.loadWorkbenchData();
      return;
    }
    this.api.getSystems(undefined, undefined, 1, 100).subscribe(res => { if (res.success) this.systems.set(res.data?.items ?? []); });
    this.loadEnvironments();
  }

  ngOnDestroy(): void {
    this.scopeChangesSubscription?.unsubscribe();
    this.workbenchLoadSubscription?.unsubscribe();
  }

  loadWorkbenchData(): void {
    this.workbenchLoadSubscription?.unsubscribe();
    this.environments.set([]);
    this.systems.set([]);
    this.selectedEnvironmentId.set(null);
    this.readError.set(null);
    this.syncResults.set({});
    if (!this.organization.ready()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.workbenchLoadSubscription = forkJoin({
      systems: this.api.getSystems(undefined, undefined, 1, 100),
      environments: this.api.getEnvironments()
    }).subscribe({
      next: result => {
        if (!result.systems.success || !result.systems.data || !result.environments.success || !result.environments.data) {
          this.readError.set('org.requestFailed');
          this.loading.set(false);
          return;
        }
        this.systems.set(result.systems.data.items);
        this.environments.set(result.environments.data.items);
        this.loading.set(false);
        this.syncWorkbenchSelection();
        const targetId = this.route.snapshot.queryParamMap.get('configureSwagger');
        const target = targetId && this.environments().find(e => e.id === targetId && e.isActive);
        if (target && this.organization.canMutate() && this.organization.hasPermission('environments.manage')) {
          this.selectEnvironment(target.id);
          this.openForm(target);
          void this.router.navigate([], {relativeTo: this.route, queryParams: {configureSwagger: null}, queryParamsHandling: 'merge', replaceUrl: true});
        }
      },
      error: (error: HttpErrorResponse) => {
        this.readError.set(apiErrorKey(error.status));
        this.loading.set(false);
      }
    });
  }

  selectEnvironment(id: string | null): void {
    this.selectedEnvironmentId.set(id);
  }

  private syncWorkbenchSelection(): void {
    const selectedId = this.selectedEnvironmentId();
    const selected = this.filteredEnvs().find(environment => environment.id === selectedId);
    if (!selected) this.selectedEnvironmentId.set(this.filteredEnvs()[0]?.id ?? null);
  }

  loadEnvironments(): void {
    this.readError.set(null);
    this.loading.set(true);
    this.api.getEnvironments().subscribe({
      next: res => {
        if (res.success && res.data) {
          this.environments.set(res.data.items);
          if (this.isWorkbench) this.syncWorkbenchSelection();
        }
        else this.readError.set('org.requestFailed');
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => { this.readError.set(apiErrorKey(error.status)); this.loading.set(false); }
    });
  }

  readonly statusOptions = computed(() => [
    { label: this.translate.t('environments.filter.active'), value: 'active' },
    { label: this.translate.t('environments.filter.inactive'), value: 'inactive' }
  ]);

  getEnvLabel(type: EnvironmentType): string { return type; }
  onSearch(e: Event): void {
    this.searchTerm.set((e.target as HTMLInputElement).value);
    if (this.isWorkbench) this.syncWorkbenchSelection();
  }
  onSysFilter(val: string | null): void {
    this.filterSystemId.set(val ?? '');
    if (this.isWorkbench) this.syncWorkbenchSelection();
  }
  onTypeFilter(val: string | null): void {
    this.filterEnvType.set(val ?? '');
    if (this.isWorkbench) this.syncWorkbenchSelection();
  }
  onStatusFilter(val: string | null): void {
    this.filterStatus.set(val ?? '');
    if (this.isWorkbench) this.syncWorkbenchSelection();
  }
  clearFilters(): void {
    this.filterSystemId.set(''); this.filterEnvType.set(''); this.filterStatus.set(''); this.searchTerm.set('');
    if (this.isWorkbench) this.syncWorkbenchSelection();
  }

  openForm(env?: EnvironmentDto): void {
    if (!this.organization.requireMutation('environments.manage')) return;
    this.editingId = env?.id ?? null;
    this.mutationError.set(null);
    this.sourcesArray.clear();
    this.existingSourceIds.set([]);
    this.activeTab.set('single');
    this.form.reset({ systemId: env?.systemId ?? '', name: env?.name ?? '', environmentType: env?.environmentType ?? 'Development', swaggerUrl: env?.swaggerUrl ?? '', baseUrl: env?.baseUrl ?? '', isActive: env?.isActive ?? true });
    if (env?.id) {
      this.api.getSwaggerSources(env.id).subscribe(res => {
        if (res.success && res.data && res.data.length > 0) {
          this.existingSourceIds.set(res.data.map(s => s.id));
          res.data.forEach(s => this.sourcesArray.push(this.newSourceGroup(s)));
          this.selectConnectivityTab('multi');
        }
      });
    }
    this.showForm = true;
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event?: KeyboardEvent): void {
    if (event?.defaultPrevented || this.hasOpenOverlay()) return;
    if (this.pendingDeleteId()) {
      this.cancelDelete();
      return;
    }
    if (this.showForm && !this.saving()) this.closeForm();
  }

  private hasOpenOverlay(): boolean {
    return !!document.querySelector('.p-dropdown-panel:not(.p-hidden), .p-multiselect-panel:not(.p-hidden), .p-menu-overlay:not(.p-hidden)');
  }

  closeForm(): void { this.showForm = false; this.mutationError.set(null); }

  private readonly tour = inject(OnboardingTourService);

  submit(): void {
    if (!this.organization.requireMutation('environments.manage')) return;
    this.form.controls.swaggerUrl.updateValueAndValidity();
    this.form.controls.baseUrl.updateValueAndValidity();
    this.form.updateValueAndValidity();
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const tourStep = !this.editingId && this.isWorkbench ? this.tour.capture('environment') : null;
    this.saving.set(true);
    this.mutationError.set(null);
    const { sources, ...envPayload } = this.form.value as any;
    // In multi-version mode, clear the legacy swaggerUrl since sources take over
    if (this.activeTab() === 'multi') {
      envPayload.swaggerUrl = null;
      envPayload.baseUrl = '';
    }
    const obs = this.editingId ? this.api.updateEnvironment(this.editingId, envPayload) : this.api.createEnvironment(envPayload);
    obs.subscribe({
      next: res => {
        if (!res.success || !res.data) {
          this.mutationError.set(subscriptionRestrictionKey(res.message));
          this.saving.set(false);
          return;
        }
        const envId = res.data.id;
        this.saveSources(envId, sources ?? [], () => {
          this.closeForm();
          this.loadEnvironments();
          this.saving.set(false);
          this.tour.advance(tourStep);
        });
      },
      error: (error: HttpErrorResponse) => {
        this.mutationError.set(subscriptionRestrictionKey(error.error?.message));
        this.saving.set(false);
      }
    });
  }

  private saveSources(envId: string, sources: any[], done: () => void): void {
    const ops: any[] = [];
    const originalIds = new Set(this.existingSourceIds());
    const formIds = new Set(sources.filter(s => s.id).map((s: any) => s.id));

    // Delete removed sources
    originalIds.forEach(id => {
      if (!formIds.has(id)) ops.push(this.api.deleteSwaggerSource(envId, id));
    });

    // Create or update
    sources.forEach((s: any) => {
      const payload = { label: s.label, url: s.url, baseUrl: s.baseUrl, isActive: s.isActive };
      if (s.id) {
        ops.push(this.api.updateSwaggerSource(envId, s.id, payload));
      } else {
        ops.push(this.api.createSwaggerSource(envId, payload));
      }
    });

    if (ops.length === 0) { done(); return; }

    let remaining = ops.length;
    ops.forEach(op => op.subscribe({ next: () => { if (--remaining === 0) done(); }, error: () => { if (--remaining === 0) done(); } }));
  }

  importBuiltInDemo(environment: EnvironmentDto): void {
    if (!environment.canImportBuiltInDemo || !environment.isActive ||
        !this.organization.requireMutation('environments.manage')) return;
    const id = environment.id;
    const organizationId = this.organization.activeOrganizationId();
    this.syncing.update(state => ({ ...state, [id]: true }));
    this.syncResults.update(state => ({ ...state, [id]: '' }));
    const complete = (message: string, success: boolean) => {
      this.syncing.update(state => ({ ...state, [id]: false }));
      if (this.organization.activeOrganizationId() !== organizationId) return;
      this.syncResults.update(state => ({ ...state, [id]: message }));
      if (success) this.loadEnvironments();
    };
    const tourStep = this.isWorkbench ? this.tour.capture('demo') : null;
    this.tour.report(tourStep, null);
    this.api.importBuiltInSwaggerDemo(id).subscribe({
      next: response => {
        if (response.success) {
          complete(this.translate.t('environments.demoImported'), true);
          if (response.data) this.tour.advance(tourStep, response.data);
        } else {
          const message = this.translate.t(subscriptionRestrictionKey(response.message));
          complete(message, false);
          this.tour.report(tourStep, message);
        }
      },
      error: (error: HttpErrorResponse) => {
        const message = this.translate.t(error.status === 403 ? 'org.forbidden' : subscriptionRestrictionKey(error.error?.message));
        complete(message, false);
        this.tour.report(tourStep, message);
      }
    });
  }

  sync(envId: string): void {
    if (!this.organization.requireMutation('swaggersync.run')) return;
    this.syncing.update(s => ({ ...s, [envId]: true }));
    this.syncResults.update(s => ({ ...s, [envId]: '' }));
    this.api.syncSwagger(envId).subscribe({
      next: res => {
        this.syncing.update(s => ({ ...s, [envId]: false }));
        if (res.success && res.data) {
          const d = res.data;
          this.syncResults.update(s => ({ ...s, [envId]: `✓ Synced: ${d.totalEndpoints} endpoints — +${d.newEndpoints} new, ~${d.modifiedEndpoints} modified, -${d.deletedEndpoints} deleted` }));
          this.loadEnvironments();
        } else {
          this.syncResults.update(s => ({ ...s, [envId]: `✗ ${this.syncFailureMessage(res.message)}` }));
        }
      },
      error: err => {
        this.syncing.update(s => ({ ...s, [envId]: false }));
        this.syncResults.update(s => ({ ...s, [envId]: `✗ ${this.syncFailureMessage(err?.error?.message)}` }));
      }
    });
  }

  /** Do not expose a rejected source URL; explain the approved-source policy instead. */
  syncResultText(result: string): string {
    return result.replace(/^[\u2713\u2717]\s*/, '');
  }

  private syncFailureMessage(message: unknown): string {
    const value = typeof message === 'string' ? message : '';
    const restriction = swaggerSyncRestrictionKey(value);
    if (restriction) return this.translate.t(restriction);
    return value.includes('Swagger destination is not approved')
      ? this.translate.t('swagger.destinationNotApproved')
      : (value || this.translate.t('swagger.syncFailed'));
  }

  delete(id: string): void {
    if (!this.organization.requireMutation('environments.manage')) return;
    this.pendingDeleteId.set(id);
  }

  cancelDelete(): void {
    this.pendingDeleteId.set(null);
  }

  confirmDelete(): void {
    const id = this.pendingDeleteId();
    if (!id || !this.organization.requireMutation('environments.manage')) return;
    this.api.deleteEnvironment(id).subscribe({
      next: result => {
        if (result.success) this.loadEnvironments();
        this.pendingDeleteId.set(null);
      },
      error: () => this.pendingDeleteId.set(null)
    });
  }
}
