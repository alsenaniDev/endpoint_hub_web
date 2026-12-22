import { Component, EventEmitter, OnDestroy, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, Subscription } from 'rxjs';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { OrganizationCustomRole, SaveOrganizationCustomRoleRequest, apiErrorKey, organizationOwnerRoleId } from '../../core/models/organization';
import { TranslatePipe } from '../../core/pipes/translate.pipe';


export const organizationAssignablePermissionOptions = [
    { key: 'teams.view', label: 'org.customRolePermissions.teamsView' },
    { key: 'teams.manage', label: 'org.customRolePermissions.teamsManage' },
    { key: 'systems.view', label: 'org.customRolePermissions.systemsView' },
    { key: 'systems.manage', label: 'org.customRolePermissions.systemsManage' },
    { key: 'environments.view', label: 'org.customRolePermissions.environmentsView' },
    { key: 'environments.manage', label: 'org.customRolePermissions.environmentsManage' },
    { key: 'endpoints.view', label: 'org.customRolePermissions.endpointsView' },
    { key: 'endpoints.manage', label: 'org.customRolePermissions.endpointsManage' },
    { key: 'endpoints.run', label: 'org.customRolePermissions.endpointsRun' },
    { key: 'swaggersync.view', label: 'org.customRolePermissions.swaggerSyncView' },
    { key: 'swaggersync.run', label: 'org.customRolePermissions.swaggerSyncRun' },
    { key: 'swaggersync.manageschedule', label: 'org.customRolePermissions.swaggerSyncManageSchedule' },
    { key: 'export.view', label: 'org.customRolePermissions.exportView' },
    { key: 'governance.view', label: 'org.customRolePermissions.governanceView' },
    { key: 'governance.manage', label: 'org.customRolePermissions.governanceManage' },
    { key: 'governance.run', label: 'org.customRolePermissions.governanceRun' },
    { key: 'mock.view', label: 'org.customRolePermissions.mockView' },
    { key: 'mock.manage', label: 'org.customRolePermissions.mockManage' }
  ] as const;

@Component({
  selector: 'app-organization-custom-roles',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <section class="custom-role-manager" *ngIf="canManage()" aria-labelledby="custom-role-manager-title">
      <div class="custom-role-heading">
        <div>
          <h3 id="custom-role-manager-title">{{ 'org.customRolesTitle' | t }}</h3>
          <p>{{ 'org.customRolesHint' | t }}</p>
        </div>
        <button type="button" class="members-button" (click)="startCreate()"
          [disabled]="saving() || loading()">{{ 'org.customRoleCreate' | t }}</button>
      </div>

      <p *ngIf="loading()" role="status">{{ 'common.loading' | t }}</p>
      <p *ngIf="errorKey()" class="custom-role-error" role="alert">{{ errorKey()! | t }}</p>
      <p *ngIf="messageKey()" class="custom-role-message" role="status">{{ messageKey()! | t }}</p>

      <div class="custom-role-list" *ngIf="!loading()">
        <article class="custom-role-card" *ngFor="let role of customRoles(); trackBy: trackRole">
          <div class="custom-role-card-heading">
            <div>
              <h4>{{ role.name }}</h4>
              <p>{{ role.description || ('members.notProvided' | t) }}</p>
            </div>
            <div class="custom-role-actions">
              <button type="button" class="members-button" (click)="startEdit(role)"
                [disabled]="saving() || deletingRoleId() === role.id">{{ 'org.customRoleEdit' | t }}</button>
              <button type="button" class="members-button danger" (click)="requestDelete(role)"
                [disabled]="saving() || deletingRoleId() === role.id">{{ 'org.customRoleDelete' | t }}</button>
            </div>
          </div>
          <p class="custom-role-permission-count">
            {{ role.permissionKeys.length }} {{ 'org.customRolePermissionCount' | t }}
          </p>
          <div class="custom-role-permission-tags" *ngIf="role.permissionKeys.length">
            <span *ngFor="let key of role.permissionKeys">{{ permissionLabel(key) | t }}</span>
          </div>
          <div class="custom-role-delete-confirmation" *ngIf="deleteConfirmationId() === role.id">
            <p>{{ 'org.customRoleDeleteConfirm' | t }}</p>
            <div class="custom-role-actions">
              <button type="button" class="members-button danger" (click)="confirmDelete(role)"
                [disabled]="deletingRoleId() === role.id">
                {{ (deletingRoleId() === role.id ? 'common.loading' : 'org.customRoleConfirmDelete') | t }}
              </button>
              <button type="button" class="members-button" (click)="cancelDelete()"
                [disabled]="deletingRoleId() === role.id">{{ 'org.customRoleCancel' | t }}</button>
            </div>
          </div>
        </article>
        <p class="custom-role-empty" *ngIf="!customRoles().length">{{ 'org.customRoleNoRoles' | t }}</p>
      </div>

      <form class="custom-role-editor" *ngIf="editorOpen()" (ngSubmit)="save()">
        <h4>{{ (editingRoleId ? 'org.customRoleEdit' : 'org.customRoleCreate') | t }}</h4>
        <label>
          {{ 'org.customRoleName' | t }}
          <input type="text" name="customRoleName" [(ngModel)]="draftName"
            minlength="2" maxlength="80" required autocomplete="off">
        </label>
        <p *ngIf="isReservedName(draftName)" class="custom-role-error" role="alert">
          {{ 'org.customRoleReservedName' | t }}
        </p>
        <label>
          {{ 'org.customRoleDescription' | t }}
          <textarea name="customRoleDescription" [(ngModel)]="draftDescription" rows="3"></textarea>
        </label>
        <fieldset>
          <legend>{{ 'org.customRolePermissions' | t }}</legend>
          <div class="custom-role-permission-grid">
            <label *ngFor="let option of permissionOptions">
              <input type="checkbox" [checked]="hasPermission(option.key)"
                (change)="togglePermission(option.key, $any($event.target).checked)">
              <span>{{ option.label | t }}</span>
            </label>
          </div>
        </fieldset>
        <p *ngIf="formErrorKey()" class="custom-role-error" role="alert">{{ formErrorKey()! | t }}</p>
        <div class="custom-role-actions">
          <button type="submit" class="members-button primary"
            [disabled]="saving() || !isDraftValid()">
            {{ (saving() ? 'common.loading' : 'org.customRoleSave') | t }}
          </button>
          <button type="button" class="members-button" (click)="cancelEdit()"
            [disabled]="saving()">{{ 'org.customRoleCancel' | t }}</button>
        </div>
      </form>
    </section>
  `,
  styleUrls: ['./organization-custom-roles.component.scss']
})
export class OrganizationCustomRolesComponent implements OnInit, OnDestroy {
  readonly context = inject(OrganizationContextService);
  readonly customRoles = signal<OrganizationCustomRole[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorKey = signal<string | null>(null);
  readonly formErrorKey = signal<string | null>(null);
  readonly messageKey = signal<string | null>(null);
  readonly editorOpen = signal(false);
  readonly deleteConfirmationId = signal<string | null>(null);
  readonly deletingRoleId = signal<string | null>(null);
  readonly canManage = computed(() => this.context.canMutate() &&
    this.context.hasPermission('organizations.members.manage') &&
    this.context.membership()?.role.id === organizationOwnerRoleId);

  @Output() readonly changed = new EventEmitter<void>();

  readonly permissionOptions = organizationAssignablePermissionOptions;

  draftName = '';
  draftDescription = '';
  draftPermissionKeys: string[] = [];
  editingRoleId: string | null = null;

  private rolesChangedSubscription: Subscription | null = null;

  ngOnInit(): void {
    if (!this.canManage()) return;
    void this.load();
    this.rolesChangedSubscription = this.context.rolesChanged$.subscribe(() => void this.load());
  }

  ngOnDestroy(): void {
    this.rolesChangedSubscription?.unsubscribe();
  }

  trackRole(_: number, role: OrganizationCustomRole): string { return role.id; }

  permissionLabel(key: string): string {
    return this.permissionOptions.find(option => option.key === key)?.label ?? 'org.rolePermissionUnlisted';
  }

  hasPermission(key: string): boolean { return this.draftPermissionKeys.includes(key); }

  togglePermission(key: string, checked: boolean): void {
    if (key === 'mock.manage' && checked) {
      this.draftPermissionKeys = [...new Set([...this.draftPermissionKeys, 'mock.view'])];
    }
    if (key === 'mock.view' && !checked) {
      this.draftPermissionKeys = this.draftPermissionKeys.filter(value => value !== 'mock.manage');
    }
    this.draftPermissionKeys = checked
      ? [...new Set([...this.draftPermissionKeys, key])]
      : this.draftPermissionKeys.filter(value => value !== key);
  }

  isReservedName(value: string): boolean {
    return ['owner', 'admin', 'developer', 'viewer'].includes(value.trim().toLocaleLowerCase());
  }

  isDraftValid(): boolean {
    const name = this.draftName.trim();
    return name.length >= 2 && name.length <= 80 && !this.isReservedName(name);
  }

  startCreate(): void {
    this.editingRoleId = null;
    this.draftName = '';
    this.draftDescription = '';
    this.draftPermissionKeys = [];
    this.formErrorKey.set(null);
    this.errorKey.set(null);
    this.messageKey.set(null);
    this.editorOpen.set(true);
    this.deleteConfirmationId.set(null);
  }

  startEdit(role: OrganizationCustomRole): void {
    this.editingRoleId = role.id;
    this.draftName = role.name;
    this.draftDescription = role.description ?? '';
    this.draftPermissionKeys = [...role.permissionKeys];
    this.formErrorKey.set(null);
    this.errorKey.set(null);
    this.messageKey.set(null);
    this.editorOpen.set(true);
    this.deleteConfirmationId.set(null);
  }

  cancelEdit(): void {
    if (this.saving()) return;
    this.editorOpen.set(false);
    this.editingRoleId = null;
    this.formErrorKey.set(null);
  }

  requestDelete(role: OrganizationCustomRole): void {
    this.errorKey.set(null);
    this.messageKey.set(null);
    this.deleteConfirmationId.set(role.id);
    this.editorOpen.set(false);
  }

  cancelDelete(): void {
    if (!this.deletingRoleId()) this.deleteConfirmationId.set(null);
  }

  async save(): Promise<void> {
    if (!this.canManage() || !this.isDraftValid() || this.saving()) return;
    const editing = !!this.editingRoleId;
    const request: SaveOrganizationCustomRoleRequest = {
      name: this.draftName.trim(),
      description: this.draftDescription.trim() || null,
      permissionKeys: [...new Set(this.draftPermissionKeys)]
    };
    this.saving.set(true);
    this.errorKey.set(null);
    this.formErrorKey.set(null);
    this.messageKey.set(null);
    try {
      const response = editing
        ? await firstValueFrom(this.context.updateCustomRole(this.editingRoleId!, request))
        : await firstValueFrom(this.context.createCustomRole(request));
      if (!response.success || !response.data) throw new Error('org.requestFailed');
      this.messageKey.set(editing ? 'org.customRoleUpdated' : 'org.customRoleCreated');
      this.editorOpen.set(false);
      this.editingRoleId = null;
      this.context.notifyRolesChanged();
      this.changed.emit();
    } catch (error) {
      this.formErrorKey.set(this.errorKeyFor(error));
    } finally {
      this.saving.set(false);
    }
  }

  async confirmDelete(role: OrganizationCustomRole): Promise<void> {
    if (!this.canManage() || this.deletingRoleId() || this.deleteConfirmationId() !== role.id) return;
    this.deletingRoleId.set(role.id);
    this.errorKey.set(null);
    this.messageKey.set(null);
    try {
      const response = await firstValueFrom(this.context.deleteCustomRole(role.id));
      if (!response.success || response.data !== true) throw new Error('org.requestFailed');
      this.deleteConfirmationId.set(null);
      this.messageKey.set('org.customRoleDeleted');
      this.context.notifyRolesChanged();
      this.changed.emit();
    } catch (error) {
      this.errorKey.set(this.errorKeyFor(error));
    } finally {
      this.deletingRoleId.set(null);
    }
  }

  private async load(): Promise<void> {
    if (!this.canManage()) return;
    this.loading.set(true);
    this.errorKey.set(null);
    try {
      const response = await firstValueFrom(this.context.getCustomRoles());
      if (!response.success || !Array.isArray(response.data)) {
        this.errorKey.set('org.customRoleLoadFailed');
        this.customRoles.set([]);
        return;
      }
      this.customRoles.set([...response.data]);
    } catch (error) {
      this.errorKey.set(this.errorKeyFor(error));
      this.customRoles.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  private errorKeyFor(error: unknown): string {
    if (error instanceof HttpErrorResponse) return apiErrorKey(error.status, error.error?.message);
    if (error instanceof Error && error.message.startsWith('org.')) return error.message;
    return 'org.requestFailed';
  }
}
