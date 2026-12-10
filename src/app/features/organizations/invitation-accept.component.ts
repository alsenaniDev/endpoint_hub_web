import { CommonModule, Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { OrganizationInvitationDetails, apiErrorKey } from '../../core/models/organization';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { TranslatePipe } from '../../core/pipes/translate.pipe';

@Component({
  selector: 'app-invitation-accept',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  styleUrls: ['./invitation-accept.component.scss'],
  template: `
    <main class="invitation-page">
      <section class="invitation-accept" aria-labelledby="invitation-title">
        <a class="brand" href="/" aria-label="Endpoints Hub">
          <img src="assets/brand/endpoints-hub-favicon.svg" width="32" height="32" alt="">
          <span dir="ltr">Endpoints <b>Hub</b></span>
        </a>
        <p class="eyebrow">{{ 'org.invitations' | t }}</p>
        <h1 id="invitation-title">
          <ng-container *ngIf="details() as invitation; else defaultTitle">{{ 'org.invitationJoinTitle' | t }} <bdi>{{ invitation.organizationName }}</bdi></ng-container>
          <ng-template #defaultTitle>{{ 'org.acceptInvitation' | t }}</ng-template>
        </h1>
        <ng-container *ngIf="details() as invitation">
          <p class="description">{{ 'org.invitationReviewDetails' | t }}</p>
          <dl class="invitation-details">
            <div><dt>{{ 'org.invitationOrganizationLabel' | t }}</dt><dd><bdi>{{ invitation.organizationName }}</bdi></dd></div>
            <div><dt>{{ 'org.invitationRoleLabel' | t }}</dt><dd><bdi>{{ invitation.roleName }}</bdi></dd></div>
            <div class="invitation-email">
              <dt>{{ 'org.invitationEmailLabel' | t }}</dt>
              <dd><bdi dir="ltr">{{ invitation.invitedEmail }}</bdi></dd>
            </div>
          </dl>
        </ng-container>

        <div class="status loading" *ngIf="loading()" role="status" aria-live="polite">
          <span class="spinner" aria-hidden="true"></span>{{ 'common.loading' | t }}
        </div>
        <div class="status error" *ngIf="error()" role="alert">{{ error()! | t }}</div>
        <div class="status success" *ngIf="outcome()" role="status" aria-live="polite">{{ outcome()! | t }}</div>
        <div class="status neutral" *ngIf="!token() && !outcome() && !loading() && !error()" role="note">
          {{ 'org.invitationTokenMissing' | t }}
        </div>

        <button class="accept-action" *ngIf="pending() && !terminal()" type="button" (click)="accept()"
          [disabled]="!token() || loading() || !!outcome() || terminal()">
          {{ 'org.acceptInvitationAction' | t }}
        </button>
        <a class="secondary-action" href="/start">{{ 'org.settings' | t }}</a>
      </section>
    </main>
  `
})
export class InvitationAcceptComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly context = inject(OrganizationContextService);

  readonly token = signal<string | null>(null);
  readonly loading = signal(false);
  readonly terminal = signal(false);
  readonly pending = signal(false);
  readonly details = signal<OrganizationInvitationDetails | null>(null);
  readonly error = signal<string | null>(null);
  readonly outcome = signal<string | null>(null);

  constructor() {
    const supplied = this.route.snapshot.queryParamMap.get('token');
    if (supplied && supplied.length <= 256 && supplied.trim()) this.token.set(supplied);
    // Keep the secret only in component memory; remove it from the visible URL/history immediately.
    if (supplied !== null) this.location.replaceState(this.router.url.split('?')[0]);
    if (this.token()) void this.inspect();
  }

  private async inspect(): Promise<void> {
    const token = this.token();
    if (!token) return;
    this.loading.set(true);
    try {
      const response = await firstValueFrom(this.context.inspectInvitation(token));
      if (!response.success || !response.data) throw new Error('org.requestFailed');
      if (response.data.outcome === 'AlreadyAccepted') {
        this.token.set(null);
        this.terminal.set(true);
        this.outcome.set('org.invitationAlreadyAccepted');
        if (await this.context.refreshDiscoveryWithoutSwitching(false) &&
            await this.context.selectOrganization(response.data.organizationId)) {
          await this.router.navigateByUrl('/workbench', { replaceUrl: true });
        }
      } else if (response.data.outcome === 'Pending') {
        this.details.set(response.data.invitationDetails ?? null);
        this.pending.set(true);
      } else {
        this.error.set('org.requestFailed');
      }
    } catch (error) {
      this.error.set(error instanceof HttpErrorResponse
        ? apiErrorKey(error.status, error.error?.message) : 'org.requestFailed');
      this.terminal.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  async accept(): Promise<void> {
    const token = this.token();
    if (!token || this.loading() || !this.pending() || this.terminal()) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const response = await firstValueFrom(this.context.acceptInvitation(token));
      if (!response.success || !response.data) throw new Error('org.requestFailed');
      const outcomeKey: Record<string, string> = {
        Joined: 'org.invitationJoined',
        AlreadyMember: 'org.invitationAlreadyMember',
        Rejoined: 'org.invitationRejoined'
      };
      this.outcome.set(outcomeKey[response.data.outcome] ?? 'org.invitationAccepted');
      this.details.set(null);
      this.token.set(null);
      if (await this.context.refreshDiscoveryWithoutSwitching(false) &&
          await this.context.selectOrganization(response.data.organizationId)) {
        await this.router.navigateByUrl("/workbench", { replaceUrl: true });
      }
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        const key = apiErrorKey(error.status, error.error?.message);
        this.error.set(key);
        if (["org.invitationAlreadyAccepted", "org.invitationExpired", "org.invitationCancelled", "org.unavailable"].includes(key)) {
          this.terminal.set(true);
          this.details.set(null);
          this.token.set(null);
        }
      } else {
        this.error.set(error instanceof Error && error.message.startsWith('org.')
          ? error.message : 'org.requestFailed');
      }
    } finally {
      this.loading.set(false);
    }
  }
}
