import { CommonModule, Location } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { OrganizationInvitationDetails, apiErrorKey } from '../../core/models/organization';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/models';
import { AuthService } from '../../core/services/auth.service';
import { LangService } from '../../core/services/lang.service';
import { DisplayPreferencesComponent } from '../../shared/components/display-preferences/display-preferences.component';
import { TranslatePipe } from '../../core/pipes/translate.pipe';

interface InvitePreview {
  organizationName: string;
  roleName: string;
  maskedEmail: string;
  requiresExistingAccountSignIn: boolean;
}

@Component({
  selector: 'app-invitation-accept',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe, DisplayPreferencesComponent],
  styleUrls: ['./invitation-accept.component.scss'],
  template: `
    <main class="invitation-page">
      <section class="invitation-accept" aria-labelledby="invitation-title">
        <div class="invitation-preferences"><eh-display-preferences></eh-display-preferences></div>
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

        <ng-container *ngIf="preview() as info">
          <form class="guided-form" *ngIf="info.requiresExistingAccountSignIn; else newAccount" (ngSubmit)="loginAndAccept()">
            <p>{{ 'org.invitationLoginHelp' | t }}</p>
            <label for="invite-login-email">{{ 'org.invitationEmailLabel' | t }}</label>
            <input id="invite-login-email" name="loginEmail" type="email" autocomplete="username"
              [(ngModel)]="loginEmail" maxlength="200" required>
            <label for="invite-login-password">{{ 'org.invitationPassword' | t }}</label>
            <input id="invite-login-password" name="loginPassword" type="password" autocomplete="current-password"
              [(ngModel)]="loginPassword" required>
            <button class="accept-action" type="submit" [disabled]="loading() || !loginEmail.trim() || !loginPassword">
              {{ 'org.invitationLoginAndAccept' | t }}
            </button>
          </form>
          <ng-template #newAccount>
            <form class="guided-form" (ngSubmit)="registerAndAccept()">
              <label for="invite-name">{{ 'org.invitationFullName' | t }}</label>
              <input id="invite-name" name="name" autocomplete="name" [(ngModel)]="fullName" maxlength="160" required>
              <label for="invite-password">{{ 'org.invitationPassword' | t }}</label>
              <input id="invite-password" name="password" type="password" autocomplete="new-password"
                [(ngModel)]="newPassword" minlength="8" maxlength="72" required>
              <button type="button" class="code-action" [disabled]="loading()" (click)="requestCode()">
                {{ (codeSent() ? 'org.invitationResendCode' : 'org.invitationSendCode') | t }}
              </button>
              <div *ngIf="codeSent()" class="code-fields">
                <p role="status">{{ 'org.invitationCodeSent' | t }}</p>
                <label for="invite-code">{{ 'org.invitationCode' | t }}</label>
                <input id="invite-code" name="code" inputmode="numeric" autocomplete="one-time-code"
                  dir="ltr" maxlength="8" [(ngModel)]="code" required>
              </div>
              <button type="submit" class="accept-action"
                [disabled]="loading() || !codeSent() || !fullName.trim() || newPassword.length < 8 || !validCode()">
                {{ 'org.invitationRegisterAndAccept' | t }}
              </button>
            </form>
          </ng-template>
        </ng-container>
        <button *ngIf="legacySignIn()" class="accept-action" type="button" (click)="openLegacySignIn()">
          {{ 'org.invitationLegacySignIn' | t }}
        </button>
        <button class="accept-action" *ngIf="pending() && !terminal()" type="button" (click)="accept()"
          [disabled]="!token() || loading() || !!outcome() || terminal()">
          {{ 'org.acceptInvitationAction' | t }}
        </button>
      </section>
    </main>
  `
})
export class InvitationAcceptComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly context = inject(OrganizationContextService);
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly language = inject(LangService);
  private readonly onboarding = `${environment.apiUrl}/organization-invitations/onboarding`;

  readonly preview = signal<InvitePreview | null>(null);
  readonly codeSent = signal(false);
  readonly legacySignIn = signal(false);
  loginEmail = '';
  loginPassword = '';
  fullName = '';
  newPassword = '';
  code = '';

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
    if (this.token()) {
      if (this.auth.isAuthenticated()) void this.inspect();
      else void this.loadPreview();
    }
  }

  private async loadPreview(): Promise<void> {
    const token = this.token();
    if (!token) return;
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.http.post<ApiResponse<InvitePreview>>(`${this.onboarding}/preview`, { token }));
      if (!res.success || !res.data) throw new Error('org.requestFailed');
      this.preview.set(res.data);
      this.details.set({ organizationName: res.data.organizationName, roleName: res.data.roleName,
        invitedEmail: res.data.maskedEmail });
    } catch (error) {
      this.error.set(this.onboardingError(error));
      if (error instanceof HttpErrorResponse && error.status === 404) this.legacySignIn.set(true);
    } finally { this.loading.set(false); }
  }

  openLegacySignIn(): void {
    const token = this.token();
    if (!token) return;
    void this.router.navigate(['/login'], { replaceUrl: true,
      queryParams: { returnUrl: `/invitations/accept?token=${encodeURIComponent(token)}` } });
  }

  validCode(): boolean { return /^[0-9]{8}$/.test(this.code.trim()); }

  async requestCode(): Promise<void> {
    const token = this.token();
    if (!token || this.loading() || !this.preview() || this.preview()?.requiresExistingAccountSignIn) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.http.post<void>(`${this.onboarding}/request-code`, { token, language: this.language.lang() }));
      this.code = '';
      this.codeSent.set(true);
    } catch (error) { this.error.set(this.onboardingError(error)); }
    finally { this.loading.set(false); }
  }

  async registerAndAccept(): Promise<void> {
    const token = this.token();
    if (!token || this.loading() || !this.preview() || this.preview()?.requiresExistingAccountSignIn ||
        !this.fullName.trim() || this.newPassword.length < 8 || !this.codeSent() || !this.validCode()) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await firstValueFrom(this.auth.registerFromInvitation({
        token, code: this.code.trim(), fullName: this.fullName.trim(), password: this.newPassword
      }));
      if (!result.success || !result.data) throw new Error('org.requestFailed');
      this.token.set(null);
      this.preview.set(null);
      this.details.set(null);
      this.newPassword = '';
      this.code = '';
      this.outcome.set('org.invitationJoined');
      await this.openOrganization(result.data.organizationId);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.error?.message === 'InvitationRequiresExistingAccountSignIn') {
        this.newPassword = '';
        this.code = '';
        this.preview.update(info => info && ({ ...info, requiresExistingAccountSignIn: true }));
      }
      this.error.set(this.onboardingError(error));
    } finally { this.loading.set(false); }
  }

  async loginAndAccept(): Promise<void> {
    if (this.loading() || !this.preview()?.requiresExistingAccountSignIn || !this.loginEmail.trim() || !this.loginPassword) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await firstValueFrom(this.auth.login({ email: this.loginEmail.trim(), password: this.loginPassword }));
      if (!result.success || !result.data) throw new Error('org.invitationLoginFailed');
      this.preview.set(null);
      this.details.set(null);
      await this.inspect();
      if (this.pending() && !this.terminal()) await this.accept();
    } catch (error) { this.error.set(this.onboardingError(error)); }
    finally { this.loginPassword = ''; this.loading.set(false); }
  }

  private onboardingError(error: unknown): string {
    const codes: Record<string, string> = {
      InvitationCodeInvalid: 'org.invitationCodeInvalid',
      InvitationCodeExpired: 'org.invitationCodeExpired',
      InvitationCodeRateLimited: 'org.invitationCodeRateLimited',
      InvitationInvalidName: 'org.invitationInvalidName',
      InvitationInvalidPassword: 'org.invitationInvalidPassword',
      InvitationRequiresExistingAccountSignIn: 'org.invitationLoginHelp'
    };
    if (error instanceof HttpErrorResponse) {
      if (error.status === 429) return 'org.invitationCodeRateLimited';
      if (error.status === 401) return 'org.invitationLoginFailed';
      return codes[error.error?.message] ?? this.acceptanceErrorKey(error);
    }
    return error instanceof Error && error.message.startsWith('org.') ? error.message : 'org.requestFailed';
  }

  private acceptanceErrorKey(error: HttpErrorResponse): string {
    if (error.status === 409) {
      switch (error.error?.message) {
        case 'entitlement.quota_exceeded': return 'org.invitationMemberLimit';
        case 'entitlement.not_included':
        case 'entitlement.disabled':
        case 'entitlement.limit_not_configured':
        case 'entitlement.configuration_invalid': return 'org.invitationMembershipUnavailable';
      }
    }
    return apiErrorKey(error.status, error.error?.message);
  }

  private async openOrganization(organizationId: string): Promise<void> {
    const userId = this.auth.currentUser()?.userId;
    if (userId && await this.context.initializePicker(userId, true) &&
        await this.context.selectOrganization(organizationId)) {
      await this.router.navigateByUrl('/workbench', { replaceUrl: true });
    }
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
        await this.openOrganization(response.data.organizationId);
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
      await this.openOrganization(response.data.organizationId);
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        const key = this.acceptanceErrorKey(error);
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
