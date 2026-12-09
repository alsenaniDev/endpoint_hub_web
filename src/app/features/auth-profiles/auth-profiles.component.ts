import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormArray, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { ApiService } from '../../core/services/api.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { AuthProfile, AuthProfileDetails, EnvironmentDto, SystemDto, AuthProfileType, TestAuthProfileResult } from '../../core/models/models';
import { LoadingComponent } from '../../shared/components/loading/loading.component';
import { JsonViewerComponent } from '../../shared/components/json-viewer/json-viewer.component';
import { SideDrawerComponent } from '../../shared/components/side-drawer/side-drawer.component';
import { TranslatePipe } from '../../core/pipes/translate.pipe';

@Component({
  selector: 'app-auth-profiles',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, DropdownModule, LoadingComponent, JsonViewerComponent, TranslatePipe, SideDrawerComponent],
  templateUrl: './auth-profiles.component.html',
  styleUrls: ['./auth-profiles.component.scss']
})
export class AuthProfilesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly organization = inject(OrganizationContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  readonly canCreateProfiles = computed(() =>
    this.organization.canMutate() && this.organization.hasPermission('authprofiles.create'));
  readonly canUpdateProfiles = computed(() =>
    this.organization.canMutate() && this.organization.hasPermission('authprofiles.update'));
  readonly canDeleteProfiles = computed(() =>
    this.organization.canMutate() && this.organization.hasPermission('authprofiles.delete'));
  readonly canTestProfiles = computed(() =>
    this.organization.canMutate() && this.organization.hasPermission('authprofiles.test'));

  profiles = signal<AuthProfile[]>([]);
  systems = signal<SystemDto[]>([]);
  profileEnvironments = signal<EnvironmentDto[]>([]);
  private environmentRequestVersion = 0;
  loading = signal(true);
  readonly loadFailed = signal(false);
  saving = signal(false);
  showForm = false;
  editingId: string | null = null;
  hasStoredAuthSettings = false;
  selectedSystemId = '';

  // Test auth state can contain credentials and login response data.
  testingId = signal<string | null>(null);
  showTestModal = signal(false);
  testResult = signal<TestAuthProfileResult | null>(null);
  testingProfileName = signal('');
  copiedToken = signal(false);

  private profilesRequestVersion = 0;
  private systemsRequestVersion = 0;
  private profileDetailsRequestVersion = 0;
  private testRequestVersion = 0;

  authTypes: AuthProfileType[] = ['NoAuth', 'BearerToken', 'ApiKey', 'BasicAuth', 'CustomHeader', 'AutoLoginToken'];

  form = this.fb.group({
    systemId: [''],
    environmentId: [null as string | null],
    name: ['', Validators.required],
    type: ['BearerToken', Validators.required],
    description: [''],
    token: [''],
    apiKeyHeaderName: [''],
    username: [''],
    password: [''],
    customHeaderName: [''],
    customHeaderValue: [''],
    loginUrl: [''],
    loginMethod: ['POST'],
    loginRequestBodyTemplate: [''],
    tokenJsonPath: [''],
    tokenPrefix: ['Bearer'],
    tokenExpirySeconds: [null as number | null],
    isDefault: [false],
    preAuthProfileId: [null as string | null],
    extraHeaders: this.fb.array([]),
    loginQueryParams: this.fb.array([])
  });

  constructor() {
    this.organization.changes$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.organization.ready()) {
          this.invalidateTenantRequests();
          this.profiles.set([]);
          this.systems.set([]);
          this.selectedSystemId = '';
          this.loading.set(false);
          this.closeForm();
          this.saving.set(false);
          this.closeTestModal();
          return;
        }

        if (this.showForm && !this.canSaveProfile()) {
          this.closeForm();
          this.saving.set(false);
        }
        if (!this.canTestProfiles()) this.closeTestModal();

        this.loadSystems();
        this.loadProfiles();
      });
  }

  get extraHeadersArray(): FormArray { return this.form.get('extraHeaders') as FormArray; }
  get loginQueryParamsArray(): FormArray { return this.form.get('loginQueryParams') as FormArray; }

  get isGetLogin(): boolean { return this.form.get('loginMethod')?.value === 'GET'; }

  canSaveProfile(): boolean {
    return this.organization.canMutate() &&
      this.organization.hasPermission(this.editingId ? 'authprofiles.update' : 'authprofiles.create');
  }

  addExtraHeader(): void {
    this.extraHeadersArray.push(this.fb.group({ key: [''], value: [''] }));
  }

  removeExtraHeader(i: number): void {
    this.extraHeadersArray.removeAt(i);
  }

  addLoginQueryParam(): void {
    this.loginQueryParamsArray.push(this.fb.group({ key: [''], value: [''] }));
  }

  removeLoginQueryParam(i: number): void {
    this.loginQueryParamsArray.removeAt(i);
  }

  ngOnInit(): void {
    if (!this.organization.ready()) {
      this.loading.set(false);
      return;
    }

    this.loadSystems();
    this.loadProfiles();
  }

  private invalidateTenantRequests(): void {
    this.profilesRequestVersion++;
    this.systemsRequestVersion++;
    this.profileDetailsRequestVersion++;
    this.testRequestVersion++;
  }

  private loadSystems(): void {
    const organizationId = this.organization.activeOrganizationId();
    if (!this.organization.ready() || !organizationId) {
      this.systems.set([]);
      return;
    }

    const requestVersion = ++this.systemsRequestVersion;
    this.api.getSystems(undefined, undefined, 1, 100).subscribe({
      next: response => {
        if (requestVersion !== this.systemsRequestVersion ||
            organizationId !== this.organization.activeOrganizationId()) return;
        this.systems.set(response.success ? response.data?.items ?? [] : []);
      },
      error: () => {
        if (requestVersion === this.systemsRequestVersion &&
            organizationId === this.organization.activeOrganizationId()) this.systems.set([]);
      }
    });
  }

  loadProfiles(): void {
    const organizationId = this.organization.activeOrganizationId();
    if (!this.organization.ready() || !organizationId) {
      this.profiles.set([]);
      this.loading.set(false);
      return;
    }

    this.loadFailed.set(false);
    this.loading.set(true);
    const requestVersion = ++this.profilesRequestVersion;
    this.api.getAuthProfiles(this.selectedSystemId || undefined).subscribe({
      next: response => {
        if (requestVersion !== this.profilesRequestVersion ||
            organizationId !== this.organization.activeOrganizationId()) return;
        this.profiles.set(response.success ? response.data ?? [] : []);
        this.loadFailed.set(!response.success);
        this.loading.set(false);
      },
      error: () => {
        if (requestVersion === this.profilesRequestVersion &&
            organizationId === this.organization.activeOrganizationId()) this.loading.set(false);
      }
    });
  }

  onSysFilter(val: string | null): void {
    this.selectedSystemId = val ?? '';
    this.loadProfiles();
  }

  openForm(profile?: AuthProfile): void {
    const permission = profile ? 'authprofiles.update' : 'authprofiles.create';
    if (!this.organization.requireMutation(permission)) return;

    const requestVersion = ++this.profileDetailsRequestVersion;
    if (!profile) {
      this.populateForm();
      return;
    }

    // Configuration is fetched only after the active membership is authorized to update it.
    const organizationId = this.organization.activeOrganizationId();
    this.api.getAuthProfile(profile.id).subscribe({
      next: response => {
        if (requestVersion !== this.profileDetailsRequestVersion ||
            organizationId !== this.organization.activeOrganizationId() ||
            !this.organization.requireMutation(permission)) return;
        if (response.success && response.data) this.populateForm(profile, response.data);
      }
    });
  }

  private populateForm(profile?: AuthProfile, details?: AuthProfileDetails): void {
    this.editingId = profile?.id ?? null;
    this.hasStoredAuthSettings = !!(details?.hasStoredCredential || details?.hasStoredLoginSettings);
    this.form.reset({
      systemId: profile?.systemId ?? '', environmentId: profile?.environmentId ?? null, name: profile?.name ?? '', type: profile?.type ?? 'BearerToken',
      description: profile?.description ?? '', token: '', apiKeyHeaderName: details?.apiKeyHeaderName ?? '',
      username: '', password: '',
      customHeaderName: details?.customHeaderName ?? '', customHeaderValue: '',
      loginUrl: '', loginMethod: details?.loginMethod ?? 'POST', loginRequestBodyTemplate: '',
      tokenJsonPath: details?.tokenJsonPath ?? '', tokenPrefix: details?.tokenPrefix ?? 'Bearer',
      tokenExpirySeconds: details?.tokenExpirySeconds ?? null, isDefault: profile?.isDefault ?? false,
      preAuthProfileId: profile?.preAuthProfileId ?? null
    });

    while (this.extraHeadersArray.length) this.extraHeadersArray.removeAt(0);
    while (this.loginQueryParamsArray.length) this.loginQueryParamsArray.removeAt(0);

    this.showForm = true;
    this.loadProfileEnvironments(profile?.systemId ?? null, !!profile?.environmentId);
  }

  onProfileSystemChanged(systemId: string | null): void {
    this.form.controls.environmentId.setValue(null);
    this.loadProfileEnvironments(systemId, false);
  }

  private loadProfileEnvironments(systemId: string | null, includeExisting: boolean): void {
    const version = ++this.environmentRequestVersion;
    this.profileEnvironments.set([]);
    const organizationId = this.organization.activeOrganizationId();
    if ((!systemId && !includeExisting) || !organizationId) return;
    this.api.getEnvironments(systemId || undefined).subscribe({
      next: result => {
        if (version === this.environmentRequestVersion && organizationId === this.organization.activeOrganizationId())
          this.profileEnvironments.set(result.success ? result.data?.items ?? [] : []);
      },
      error: () => { /* Keep the stored selection until the user chooses a change. */ }
    });
  }

  closeForm(): void {
    this.profileDetailsRequestVersion++;
    this.showForm = false;
    this.editingId = null;
    this.hasStoredAuthSettings = false;
    this.environmentRequestVersion++;
    this.profileEnvironments.set([]);
    this.form.reset({
      systemId: '', environmentId: null, name: '', type: 'BearerToken', description: '', token: '',
      apiKeyHeaderName: '', username: '', password: '', customHeaderName: '',
      customHeaderValue: '', loginUrl: '', loginMethod: 'POST', loginRequestBodyTemplate: '',
      tokenJsonPath: '', tokenPrefix: 'Bearer', tokenExpirySeconds: null,
      isDefault: false, preAuthProfileId: null
    });
    while (this.extraHeadersArray.length) this.extraHeadersArray.removeAt(0);
    while (this.loginQueryParamsArray.length) this.loginQueryParamsArray.removeAt(0);
  }

  submit(): void {
    const permission = this.editingId ? 'authprofiles.update' : 'authprofiles.create';
    if (!this.organization.requireMutation(permission) || this.form.invalid) return;

    const organizationId = this.organization.activeOrganizationId();
    this.saving.set(true);
    const value = this.form.value as any;

    const extraHeadersObject: Record<string, string> = {};
    (value.extraHeaders as { key: string; value: string }[] ?? []).forEach(header => {
      if (header.key?.trim()) extraHeadersObject[header.key.trim()] = header.value ?? '';
    });

    let loginRequestBodyTemplate = value.loginRequestBodyTemplate;
    if (value.loginMethod === 'GET') {
      const paramsObject: Record<string, string> = {};
      (value.loginQueryParams as { key: string; value: string }[] ?? []).forEach(param => {
        if (param.key?.trim()) paramsObject[param.key.trim()] = param.value ?? '';
      });
      loginRequestBodyTemplate = Object.keys(paramsObject).length ? JSON.stringify(paramsObject) : null;
    }

    const payload = {
      ...value,
      systemId: value.systemId || null,
      environmentId: value.environmentId || null,
      preAuthProfileId: value.preAuthProfileId || null,
      loginRequestBodyTemplate,
      extraHeaders: Object.keys(extraHeadersObject).length ? JSON.stringify(extraHeadersObject) : null
    };

    const request = this.editingId
      ? this.api.updateAuthProfile(this.editingId, payload)
      : this.api.createAuthProfile(payload);

    request.subscribe({
      next: () => {
        if (organizationId !== this.organization.activeOrganizationId() ||
            !this.organization.requireMutation(permission)) return;
        this.closeForm();
        this.loadProfiles();
        this.saving.set(false);
      },
      error: () => {
        if (organizationId === this.organization.activeOrganizationId()) this.saving.set(false);
      }
    });
  }

  delete(id: string): void {
    if (!this.organization.requireMutation('authprofiles.delete') || !confirm('Delete this auth profile?')) return;

    const organizationId = this.organization.activeOrganizationId();
    if (!this.organization.requireMutation('authprofiles.delete')) return;

    this.api.deleteAuthProfile(id).subscribe({
      next: () => {
        if (organizationId === this.organization.activeOrganizationId() &&
            this.organization.requireMutation('authprofiles.delete')) this.loadProfiles();
      }
    });
  }

  getSystemName(systemId: string): string {
    return this.systems().find(system => system.id === systemId)?.name ?? '';
  }

  testAuth(profile: AuthProfile): void {
    if (!this.organization.requireMutation('authprofiles.test')) return;

    const organizationId = this.organization.activeOrganizationId();
    const requestVersion = ++this.testRequestVersion;
    this.testingId.set(profile.id);
    this.testingProfileName.set(profile.name);
    this.testResult.set(null);
    this.copiedToken.set(false);
    this.showTestModal.set(true);

    this.api.testAuthProfile(profile.id).subscribe({
      next: response => {
        if (requestVersion !== this.testRequestVersion ||
            organizationId !== this.organization.activeOrganizationId()) return;
        if (!this.organization.requireMutation('authprofiles.test')) {
          this.closeTestModal();
          return;
        }
        this.testResult.set(response.data ?? null);
        this.testingId.set(null);
      },
      error: () => {
        if (requestVersion === this.testRequestVersion &&
            organizationId === this.organization.activeOrganizationId()) this.testingId.set(null);
      }
    });
  }

  closeTestModal(): void {
    this.testRequestVersion++;
    this.showTestModal.set(false);
    this.testResult.set(null);
    this.testingId.set(null);
    this.testingProfileName.set('');
    this.copiedToken.set(false);
  }

  copyToken(): void {
    if (!this.organization.requireMutation('authprofiles.test')) return;
    const token = this.testResult()?.extractedToken;
    if (!token) return;

    navigator.clipboard.writeText(token).then(() => {
      if (!this.organization.requireMutation('authprofiles.test')) {
        this.copiedToken.set(false);
        return;
      }
      this.copiedToken.set(true);
      setTimeout(() => this.copiedToken.set(false), 2000);
    });
  }

  get testHeaderEntries(): { key: string; value: string }[] {
    const headers = this.testResult()?.generatedHeaders ?? {};
    return Object.entries(headers).map(([key, value]) => ({ key, value }));
  }
}
