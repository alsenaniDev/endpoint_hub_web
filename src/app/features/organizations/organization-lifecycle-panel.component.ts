import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom, Subscription } from 'rxjs';
import { OrganizationInvitation, OrganizationMember, OrganizationRole, apiErrorKey, invitationErrorKey } from '../../core/models/organization';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { TranslatePipe } from '../../core/pipes/translate.pipe';

type LifecyclePanelMode = 'organization' | 'members' | 'invitations';

@Component({
  selector: 'app-organization-lifecycle-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <section class="lifecycle-panel" [class.invitation-workspace]="mode === 'invitations'" [class.organization-lifecycle]="mode === 'organization'" [class.member-action-workspace]="mode === 'members' && memberAction !== 'both'">
      <div *ngIf="error()" class="lifecycle-message error" role="alert">{{ error()! | t }}</div>
      <div *ngIf="message()" class="lifecycle-message" role="status">{{ message()! | t }}</div>

      <ng-container *ngIf="mode === 'organization'">
        <form *ngIf="canManageOrganization(); else organizationReadOnly" class="organization-name-form" (ngSubmit)="saveOrganization()">
          <label>{{ 'common.name' | t }}
            <input name="organizationName" [(ngModel)]="organizationName" maxlength="200" required autocomplete="off">
          </label>
          <button type="submit" class="organization-save" [disabled]="busy() || !organizationName.trim()">{{ 'org.saveName' | t }}</button>
        </form>
        <ng-template #organizationReadOnly>
          <p>{{ 'org.organizationNameReadOnly' | t }}</p>
        </ng-template>
        <div class="organization-leave-row">
          <button type="button" class="danger" (click)="leave()" [disabled]="busy()">{{ 'org.leaveOrganization' | t }}</button>
        </div>
        <section *ngIf="isOwnerActor()" class="danger-zone" aria-labelledby="organization-danger-zone-title">
          <div>
            <h3 id="organization-danger-zone-title">{{ 'org.dangerZone' | t }}</h3>
            <p>{{ 'org.deleteOrganizationHint' | t }}</p>
          </div>
          <button *ngIf="!deletingOrganization()" type="button" class="danger" (click)="openDeleteOrganization()" [disabled]="busy()">
            {{ 'org.deleteOrganization' | t }}
          </button>
          <form *ngIf="deletingOrganization()" (ngSubmit)="deleteOrganization()" class="delete-confirmation">
            <label>{{ 'org.deleteConfirmationLabel' | t }} <strong>{{ activeOrganizationName() }}</strong>
              <input name="deleteOrganizationName" [(ngModel)]="deleteOrganizationName" required autocomplete="off">
            </label>
            <div class="delete-actions">
              <button type="button" (click)="closeDeleteOrganization()" [disabled]="busy()">{{ 'common.cancel' | t }}</button>
              <button type="submit" class="danger-solid" [disabled]="busy() || deleteOrganizationName !== activeOrganizationName()">
                {{ busy() ? ('common.loading' | t) : ('org.deleteOrganization' | t) }}
              </button>
            </div>
          </form>
        </section>
      </ng-container>

      <ng-container *ngIf="mode === 'members'">
        <p *ngIf="!canManageMembers()">{{ 'org.memberActionsUnsupported' | t }}</p>
        <ng-container *ngIf="canManageMembers()">
          <p *ngIf="memberAction !== 'remove' && !assignableRoles().length" role="note">{{ 'org.assignableRolesUnavailable' | t }}</p>
          <div class="lifecycle-member" *ngFor="let member of members; trackBy: trackMember">
            <span><strong>{{ member.fullName || member.username }}</strong><small>{{ member.role.name }}</small></span>
            <ng-container *ngIf="canChangeMemberRole(member); else readOnlyMember">
            <label *ngIf="memberAction !== 'remove'">
              <span>{{ 'org.role' | t }}</span>
              <select [ngModel]="roleSelections()[member.id] || member.role.id"
                (ngModelChange)="setRoleSelection(member.id, $event)" [disabled]="busy() || !assignableRoles().length">
                <option *ngFor="let role of assignableRoles()" [value]="role.id">{{ role.name }}</option>
              </select>
            </label>
            <button *ngIf="memberAction !== 'remove'" type="button" class="member-save-action" (click)="changeRole(member)" [disabled]="busy() || !assignableRoles().length || (roleSelections()[member.id] || member.role.id) === member.role.id">
              {{ 'org.changeRole' | t }}
            </button>
            <p *ngIf="memberAction === 'remove'" class="member-removal-notice">{{ 'members.confirmRemoval' | t }}</p>
            <button *ngIf="memberAction !== 'role'" type="button" class="danger member-remove-action" (click)="remove(member)"
              [disabled]="busy() || !canChangeMemberRole(member)">
              {{ (memberAction === 'remove' ? 'members.confirmRemoveAction' : 'org.removeMember') | t }}
            </button>
            </ng-container>
            <ng-template #readOnlyMember>
              <small *ngIf="member.userId === currentUserId()" class="own-role-note">{{ 'org.cannotChangeOwnRole' | t }}</small>
            </ng-template>
          </div>
        </ng-container>
      </ng-container>

      <ng-container *ngIf="mode === 'invitations'">
        <ng-container *ngIf="canManageInvitations(); else invitationsReadOnly">
          <form class="invitation-form" (ngSubmit)="invite()">
            <label>{{ 'org.inviteEmail' | t }}
              <input type="email" class="wb-filter-select" name="inviteEmail" [(ngModel)]="inviteEmail" required maxlength="200" autocomplete="off">
            </label>
            <label>{{ 'org.role' | t }}
              <select class="wb-filter-select" name="inviteRole" [(ngModel)]="inviteRoleId" required [disabled]="busy() || !invitableRoles().length">
                <option value="">{{ 'org.selectInvitationRole' | t }}</option>
                <option *ngFor="let role of invitableRoles()" [value]="role.id">{{ role.name }}</option>
              </select>
            </label>
            <button type="submit" class="eh-action-link invitation-primary" [disabled]="busy() || !inviteEmail.trim() || !inviteRoleId">{{ 'org.invite' | t }}</button>
          </form>
          <p *ngIf="!invitableRoles().length" role="note">{{ 'org.assignableRolesUnavailable' | t }}</p>

          <p class="invitation-note">{{ 'org.deliveryNotice' | t }}</p>
          <section class="invitation-group" aria-labelledby="pending-invites">
            <h3 id="pending-invites">{{ 'org.pendingInvitations' | t }}</h3>
            <p class="invitation-note" *ngIf="!pendingInvitations().length">{{ 'org.noPendingInvitations' | t }}</p>
            <div class="invitation-rows">
              <ng-container *ngFor="let invitation of pendingInvitations(); trackBy: trackInvitation">
                <ng-container *ngTemplateOutlet="invitationRow; context: { $implicit: invitation }"></ng-container>
              </ng-container>
            </div>
          </section>
          <section class="invitation-group" *ngIf="pastInvitations().length" aria-labelledby="past-invites">
            <h3 id="past-invites">{{ 'org.invitationHistory' | t }}</h3>
            <div class="invitation-rows">
              <ng-container *ngFor="let invitation of pastInvitations(); trackBy: trackInvitation">
                <ng-container *ngTemplateOutlet="invitationRow; context: { $implicit: invitation }"></ng-container>
              </ng-container>
            </div>
          </section>
          <ng-template #invitationRow let-invitation>
            <div class="lifecycle-invitation">
              <span class="invitation-identity"><strong><bdi>{{ invitation.email }}</bdi></strong>
                <small>{{ invitation.roleName }} · {{ (invitation.acceptedAt || invitation.createdAt) | date:'mediumDate' }}</small>
              </span>
              <span class="wb-admin-badge" [class.wb-admin-badge-success]="invitation.status === 'Accepted'">
                {{ invitationStatusKey(invitation.status) | t }}
              </span>
              <button *ngIf="invitation.status === 'Pending'" type="button" class="eh-action-link" (click)="cancelInvitation(invitation)" [disabled]="busy()">
                {{ 'org.cancelInvitation' | t }}
              </button>
            </div>
          </ng-template>
        </ng-container>
        <ng-template #invitationsReadOnly>
          <p>{{ 'org.invitationsUnsupported' | t }}</p>
          <p>{{ 'org.pendingUnsupported' | t }}</p>
        </ng-template>
      </ng-container>
    </section>
  `,
  styles: [`
    .lifecycle-panel { display:flex; flex-direction:column; gap:.75rem; margin-block:1rem; }
    .lifecycle-panel form, .lifecycle-member, .lifecycle-invitation { display:flex; align-items:end; gap:.75rem; flex-wrap:wrap; }
    .lifecycle-member, .lifecycle-invitation { justify-content:space-between; padding:.75rem; border:1px solid var(--border); border-radius:.5rem; }
    .lifecycle-panel label { display:flex; flex-direction:column; gap:.25rem; }
    .lifecycle-panel input, .lifecycle-panel select, .lifecycle-panel button { padding:.5rem; }
    .lifecycle-panel small { display:block; opacity:.75; }
    .lifecycle-message { padding:.5rem; }
    .lifecycle-message.error, .danger { color:var(--danger, #a11); }
    .danger-zone { border:1px solid var(--wb-danger, #b42318); border-radius:.65rem; padding:1rem; display:grid; gap:.75rem; background:var(--wb-danger-bg, #fff1f0); }
    .danger-zone h3, .danger-zone p { margin:0; }
    .delete-confirmation { align-items:end; }
    .delete-actions { display:flex; gap:.5rem; flex-wrap:wrap; }
    .danger-solid { background:var(--wb-danger, #b42318); color:#fff; border:0; border-radius:.35rem; }

    .organization-lifecycle { margin: 0; display: grid; gap: 12px; min-inline-size: 0; }
    .organization-lifecycle button, .organization-lifecycle input { font: inherit; margin: 0; }
    .organization-lifecycle button { min-block-size: 44px; padding: 8px 14px; border: 1px solid var(--wb-border); border-radius: 8px; color: var(--wb-ink); background: var(--wb-surface); cursor: pointer; }
    .organization-lifecycle button:disabled { opacity: .55; cursor: not-allowed; }
    .organization-lifecycle :is(button, input):focus-visible { outline: 2px solid var(--wb-accent); outline-offset: 2px; }
    .organization-lifecycle .organization-name-form, .organization-leave-row { padding: 14px; border: 1px solid var(--wb-border); border-radius: var(--eh-card-radius); background: var(--wb-surface); }
    .organization-lifecycle .organization-name-form { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; }
    .organization-lifecycle label { min-inline-size: 0; gap: 6px; }
    .organization-lifecycle input { min-inline-size: 0; inline-size: 100%; min-block-size: 44px; box-sizing: border-box; border: 1px solid var(--wb-border); border-radius: 8px; padding: 8px 12px; color: var(--wb-ink); background: var(--wb-surface); }
    .organization-lifecycle .organization-save { background: var(--wb-accent); color: var(--accent-fg); border-color: var(--wb-accent); font-weight: 600; }
    .organization-lifecycle .danger { color: var(--wb-danger, #b42318); border-color: color-mix(in srgb, var(--wb-danger, #b42318) 45%, var(--wb-border)); }
    .organization-lifecycle .danger-solid { background: var(--wb-danger, #b42318); border-color: var(--wb-danger, #b42318); color: #fff; }
    .organization-lifecycle .danger-zone { border-radius: var(--eh-card-radius); padding: 14px; gap: 12px; background: var(--wb-surface); border-color: color-mix(in srgb, var(--wb-danger, #b42318) 35%, var(--wb-border)); }
    .organization-lifecycle .danger-zone h3 { font-size: 14px; color: var(--wb-danger, #b42318); }
    .organization-lifecycle .danger-zone p { margin-block-start: 5px; color: var(--wb-readable-muted); line-height: 1.5; }
    .organization-lifecycle .danger-zone > button { justify-self: start; }
    .organization-lifecycle .delete-confirmation { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
    .organization-lifecycle .delete-actions { justify-content: flex-end; }
    @media (max-width: 560px) {
      .organization-lifecycle .organization-name-form { grid-template-columns: minmax(0, 1fr); }
      .organization-lifecycle .organization-save, .organization-leave-row button, .organization-lifecycle .danger-zone > button { inline-size: 100%; }
      .organization-lifecycle .delete-actions > button { flex: 1 1 120px; }
    }

    .invitation-workspace { padding: 14px; margin: 0; gap: 14px; min-inline-size: 0; }
    .invitation-workspace .invitation-form { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) auto; gap: 10px; }
    .invitation-form label { font-size: 12px; font-weight: 600; min-inline-size: 0; }
    .invitation-form .wb-filter-select { width: 100%; }
    .invitation-primary.eh-action-link { min-block-size: 40px; background: var(--wb-accent); color: var(--accent-fg); border-color: transparent; }
    .invitation-primary:disabled { opacity: .5; cursor: not-allowed; }
    .invitation-group { display: grid; gap: 8px; }
    .invitation-group h3 { margin: 0; font-size: 14px; }
    .invitation-note { color: var(--wb-readable-muted); margin: 0; line-height: 1.5; }
    .invitation-rows { display: grid; gap: 6px; }
    .invitation-rows:empty { display: none; }
    .lifecycle-invitation { align-items: center; justify-content: flex-start; border-radius: var(--eh-card-radius); }
    .invitation-identity { min-inline-size: 0; flex: 1 1 120px; overflow-wrap: anywhere; }
    @media (max-width: 620px) { .invitation-workspace .invitation-form { grid-template-columns: minmax(0, 1fr); } .invitation-form button { width: 100%; } }
    .member-action-workspace { margin:0; gap:12px; }
    .member-action-workspace .lifecycle-member { display:grid; grid-template-columns:minmax(0,1fr); align-items:start; padding:0; border:0; gap:16px; }
    .member-action-workspace .lifecycle-member > span { display:grid; gap:4px; padding-block-end:12px; border-bottom:1px solid var(--wb-border); overflow-wrap:anywhere; }
    .member-action-workspace label { font-weight:600; gap:8px; }
    .member-action-workspace select,.member-action-workspace button { font:inherit; min-block-size:44px; padding:10px 14px; border:1px solid var(--wb-border); border-radius:8px; background:var(--wb-surface); color:var(--wb-ink); }
    .member-action-workspace select { inline-size:100%; }
    .member-action-workspace button { cursor:pointer; font-weight:650; }
    .member-action-workspace button:disabled { opacity:.5; cursor:not-allowed; }
    .member-action-workspace .member-save-action { background:var(--wb-accent); color:var(--accent-fg); border-color:var(--wb-accent); }
    .member-action-workspace .member-remove-action { background:var(--wb-danger,#b42318); color:#fff; border-color:var(--wb-danger,#b42318); }
    .member-removal-notice { margin:0; color:var(--wb-readable-muted); line-height:1.6; }
    .member-action-workspace :is(select,button):focus-visible { outline:2px solid var(--wb-accent); outline-offset:2px; }
    .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); }
  `]
})
export class OrganizationLifecyclePanelComponent implements OnInit, OnChanges, OnDestroy {
  @Input() mode: LifecyclePanelMode = 'members';
  @Input() members: readonly OrganizationMember[] = [];
  @Input() memberAction: 'both' | 'role' | 'remove' = 'both';
  @Output() changed = new EventEmitter<void>();

  readonly context = inject(OrganizationContextService);
  private rolesChangedSubscription: Subscription | null = null;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly assignableRoles = signal<OrganizationRole[]>([]);

  readonly invitations = signal<OrganizationInvitation[]>([]);
  readonly pendingInvitations = computed(() => this.invitations().filter(item => item.status === 'Pending'));
  readonly pastInvitations = computed(() => this.invitations().filter(item => item.status !== 'Pending'));
  invitationStatusKey(status: string): string {
    const labels: Record<string, string> = { Pending: 'org.invitePending', Accepted: 'org.inviteAccepted', Expired: 'org.inviteExpired', Cancelled: 'org.inviteCancelled', Canceled: 'org.inviteCancelled', Revoked: 'org.inviteCancelled' };
    return labels[status] ?? status;
  }
  readonly roleSelections = signal<Record<string, string>>({});
  inviteEmail = '';
  inviteRoleId = '';
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly canManageOrganization = computed(() => this.context.canMutate() && this.context.hasPermission('organizations.manage'));
  readonly canManageMembers = computed(() => this.context.canMutate() && this.context.hasPermission('organizations.members.manage'));
  readonly canManageInvitations = computed(() => this.context.canMutate() && this.context.hasPermission('organizations.invitations.manage'));
  readonly isOwnerActor = computed(() => this.context.membership()?.role.name === 'Owner');
  readonly currentUserId = computed(() => this.context.membership()?.userId ?? this.auth.currentUser()?.userId ?? null);
  canChangeMemberRole(member: OrganizationMember): boolean {
    const actorId = this.currentUserId();
    return this.canManageMembers() && !!actorId && member.userId !== actorId && (member.role.name !== 'Owner' || this.isOwnerActor());
  }
  readonly invitableRoles = computed(() => this.assignableRoles().filter(role => role.name !== 'Owner'));
  readonly deletingOrganization = signal(false);
  readonly activeOrganizationName = computed(() => this.context.activeOrganization()?.name ?? '');
  deleteOrganizationName = '';

  private nameDraft = signal('');

  set organizationName(value: string) { this.nameDraft.set(value); }
  get organizationName(): string { return this.nameDraft(); }

  ngOnInit(): void {
    this.nameDraft.set(this.context.activeOrganization()?.name ?? '');
    this.syncRoleSelections();
    this.rolesChangedSubscription = this.context.rolesChanged$.subscribe(() => {
      if ((this.mode === 'members' && this.memberAction !== 'remove' && this.canManageMembers()) ||
          (this.mode === 'invitations' && this.canManageInvitations())) void this.loadAssignableRoles();
    });
    if (this.mode === 'members' && this.memberAction !== 'remove' && this.canManageMembers()) void this.loadAssignableRoles();
    if (this.mode === 'invitations' && this.canManageInvitations()) {
      void this.loadAssignableRoles();
      void this.loadInvitations();
    }
  }

  ngOnDestroy(): void { this.rolesChangedSubscription?.unsubscribe(); }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['members']) this.syncRoleSelections();
  }

  private syncRoleSelections(): void {
    const values: Record<string, string> = {};
    for (const member of this.members) values[member.id] = member.role.id;
    this.roleSelections.set(values);
  }

  setRoleSelection(memberId: string, roleId: string): void {
    this.roleSelections.update(values => ({ ...values, [memberId]: roleId }));
  }

  trackMember(_: number, member: OrganizationMember): string { return member.id; }
  trackInvitation(_: number, invitation: OrganizationInvitation): string { return invitation.id; }

  private errorKey(error: unknown): string {
    return error instanceof HttpErrorResponse
      ? apiErrorKey(error.status, error.error?.message)
      : 'org.requestFailed';
  }

  private async loadAssignableRoles(): Promise<void> {
    try {
      const response = await firstValueFrom(this.context.getAssignableRoles());
      this.assignableRoles.set(response.success && response.data ? [...response.data] : []);
    } catch (error) {
      this.error.set(this.errorKey(error));
    }
  }

  private async loadInvitations(): Promise<void> {
    try {
      const response = await firstValueFrom(this.context.getInvitations());
      this.invitations.set(response.success && response.data ? [...response.data] : []);
    } catch (error) {
      this.error.set(this.errorKey(error));
    }
  }

  async saveOrganization(): Promise<void> {
    const name = this.organizationName.trim();
    if (!name || !this.canManageOrganization()) return;
    this.busy.set(true); this.error.set(null); this.message.set(null);
    try {
      const response = await firstValueFrom(this.context.updateOrganizationName(name));
      if (!response.success) throw new Error('org.requestFailed');
      this.message.set('org.organizationUpdated');
      await this.context.refreshDiscoveryWithoutSwitching(false);
      this.changed.emit();
    } catch (error) { this.error.set(this.errorKey(error)); }
    finally { this.busy.set(false); }
  }

  async invite(): Promise<void> {
    if (!this.canManageInvitations() || !this.inviteEmail.trim() || !this.inviteRoleId) return;
    this.busy.set(true); this.error.set(null); this.message.set(null);
    try {
      const response = await firstValueFrom(this.context.createInvitation(this.inviteEmail.trim(), this.inviteRoleId));
      if (!response.success) {
        this.error.set(invitationErrorKey(409, response.message));
        return;
      }
      this.inviteEmail = ''; this.inviteRoleId = '';
      this.message.set('org.invitationCreated');
      await this.loadInvitations();
    } catch (error) {
      this.error.set(error instanceof HttpErrorResponse
        ? invitationErrorKey(error.status, error.error?.message)
        : 'org.requestFailed');
      // The API persists before sending. Surface the undelivered Pending row so
      // the manager can cancel it before attempting a replacement invitation.
      if (error instanceof HttpErrorResponse && error.error?.message === 'InvitationDeliveryFailed')
        await this.loadInvitations();
    }
    finally { this.busy.set(false); }
  }

  async cancelInvitation(invitation: OrganizationInvitation): Promise<void> {
    if (!this.canManageInvitations() || invitation.status !== 'Pending') return;
    this.busy.set(true); this.error.set(null); this.message.set(null);
    try {
      await firstValueFrom(this.context.cancelInvitation(invitation.id));
      this.message.set('org.invitationCancelledSuccess');
      await this.loadInvitations();
    } catch (error) { this.error.set(this.errorKey(error)); }
    finally { this.busy.set(false); }
  }

  async changeRole(member: OrganizationMember): Promise<void> {
    const roleId = this.roleSelections()[member.id];
    if (this.busy() || !this.canChangeMemberRole(member) || !roleId || roleId === member.role.id) return;
    this.busy.set(true); this.error.set(null); this.message.set(null);
    try {
      const response = await firstValueFrom(this.context.changeMemberRole(member.id, roleId));
      if (!response.success) throw new Error('org.requestFailed');
      this.message.set('org.memberRoleChanged');
      this.changed.emit();
    } catch (error) { this.error.set(this.errorKey(error)); }
    finally { this.busy.set(false); }
  }

  async remove(member: OrganizationMember): Promise<void> {
    if (this.busy() || !this.canChangeMemberRole(member)) return;
    this.busy.set(true); this.error.set(null); this.message.set(null);
    try {
      const response = await firstValueFrom(this.context.removeMember(member.id));
      if (!response.success) throw new Error('org.requestFailed');
      this.message.set('org.memberRemoved');
      this.changed.emit();
    } catch (error) { this.error.set(this.errorKey(error)); }
    finally { this.busy.set(false); }
  }

  async leave(): Promise<void> {
    if (!this.context.ready()) return;
    this.busy.set(true); this.error.set(null); this.message.set(null);
    try {
      const response = await firstValueFrom(this.context.leaveOrganization());
      if (!response.success) throw new Error('org.requestFailed');
      const user = this.auth.currentUser();
      if (user) await this.context.refreshDiscoveryWithoutSwitching(true);
      await this.router.navigate(['/organizations']);
    } catch (error) { this.error.set(this.errorKey(error)); }
    finally { this.busy.set(false); }
  }

  openDeleteOrganization(): void {
    this.deleteOrganizationName = '';
    this.error.set(null);
    this.message.set(null);
    this.deletingOrganization.set(true);
  }

  closeDeleteOrganization(): void {
    if (!this.busy()) this.deletingOrganization.set(false);
  }

  async deleteOrganization(): Promise<void> {
    const confirmationName = this.deleteOrganizationName.trim();
    if (!this.isOwnerActor() || !confirmationName || confirmationName !== this.activeOrganizationName()) return;
    this.busy.set(true); this.error.set(null); this.message.set(null);
    try {
      const response = await firstValueFrom(this.context.deleteOrganization(confirmationName));
      if (!response.success) throw new Error('org.requestFailed');
      this.context.invalidate('org.organizationDeleted');
      await this.router.navigate(['/organizations']);
    } catch (error) { this.error.set(this.errorKey(error)); }
    finally { this.busy.set(false); }
  }
}
