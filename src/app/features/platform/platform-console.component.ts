import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ApiService, PlatformPlanDetails, PlatformPlanSummary, PlatformQaGrant } from '../../core/services/api.service';
import { PlatformPlanCatalogComponent } from './platform-plan-catalog.component';
import { PlatformOrganizationsComponent } from './platform-organizations.component';
import { LangService } from '../../core/services/lang.service';
import { DisplayPreferencesComponent } from '../../shared/components/display-preferences/display-preferences.component';
import { AuthService } from '../../core/services/auth.service';

@Component({
  standalone: true,
  imports: [CommonModule, PlatformPlanCatalogComponent, PlatformOrganizationsComponent, DisplayPreferencesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="console wb-admin-surface wb-admin-stack" [attr.dir]="arabic ? 'rtl' : 'ltr'">
      <header class="wb-admin-heading">
        <div class="brand-heading">
          <img src="assets/brand/endpoints-hub-favicon.svg" width="38" height="38" alt="">
          <div>
            <span class="wb-admin-eyebrow">Endpoints Hub</span>
            <h1>{{ label('إدارة المنصة', 'Platform administration') }}</h1>
            <p>{{ label('إدارة الباقات والاشتراكات على مستوى المنصة.', 'Manage plans and workspace subscriptions across the platform.') }}</p>
          </div>
        </div>
        <div class="actions">
          <eh-display-preferences></eh-display-preferences>
          <button type="button" class="btn-secondary" (click)="auth.logout()"><i class="pi pi-sign-out" aria-hidden="true"></i>{{ label('خروج', 'Sign out') }}</button>
        </div>
      </header>
      <nav *ngIf="state() === 'ready'" class="actions console-nav wb-admin-card" [attr.aria-label]="label('إدارة المنصة', 'Platform administration')">
        <button type="button" [class.btn-primary]="page() === 'catalog'" [class.btn-secondary]="page() !== 'catalog'" [attr.aria-pressed]="page() === 'catalog'" (click)="page.set('catalog')">
          <i class="pi pi-credit-card" aria-hidden="true"></i>{{ label('الباقات', 'Plans') }}
        </button>
        <button type="button" [class.btn-primary]="page() === 'organizations'" [class.btn-secondary]="page() !== 'organizations'" [attr.aria-pressed]="page() === 'organizations'" (click)="page.set('organizations')">
          <i class="pi pi-building" aria-hidden="true"></i>{{ label('المساحات والمؤسسات', 'Workspaces and organizations') }}
        </button>
      </nav>
      <section *ngIf="page() === 'catalog'" class="wb-admin-card panel" aria-labelledby="plans-heading">
        <h2 id="plans-heading">{{ label('كتالوج الباقات', 'Plan catalog') }}</h2>
        
        <p *ngIf="state() === 'loading'" role="status">{{ label('جاري التحقق من صلاحية الوصول…', 'Checking access…') }}</p>
        <p *ngIf="state() === 'denied'" role="alert">{{ label('هذه اللوحة لحساب مسؤول المنصة فقط.', 'This console is for platform administrators only.') }}</p>
        <div *ngIf="state() === 'failed'" role="alert">
          <p>{{ label('تعذر تحميل الباقات.', 'Could not load the plan catalog.') }}</p>
          <button type="button" class="btn-secondary" (click)="load()">{{ label('حاول مرة أخرى', 'Try again') }}</button>
        </div>
        <eh-platform-plan-catalog *ngIf="state() === 'ready'" [plans]="plans()" [arabic]="arabic" (planChanged)="applyPlan($event)"></eh-platform-plan-catalog>
      </section>

      <eh-platform-organizations *ngIf="page() === 'organizations' && state() === 'ready'"
        [plans]="plans()" [arabic]="arabic"
        [qaWorkspaceSlug]="grant()?.workspaceSlug ?? null" [qaCanRenew]="grant()?.canRenew === true"
        [qaRenewing]="submitting()" [qaRenewStatus]="grantMessage()" [qaRenewError]="grantError()"
        (qaRenew)="renewFromCard($event)"></eh-platform-organizations>

      <section *ngIf="grant()?.canGrant && grant() as qa" class="wb-admin-card panel grant" aria-labelledby="qa-heading">
        <h2 id="qa-heading">{{ label('مساحة الاختبار', 'QA workspace') }}</h2>
        <p>{{ label('المساحة:', 'Target workspace:') }} <strong>{{ qa.workspaceName }}</strong></p>
        <p *ngIf="qa.isExpired" role="status">{{ label('انتهت منحة الاختبار. التجديد يمنحك ٢٤ ساعة على نفس المساحة، بدون رسوم أو حذف بيانات.', 'The QA grant expired. Renew for 24 hours on the same workspace without charges or data loss.') }}</p>
        <p *ngIf="qa.accessEndsAt">{{ (qa.isExpired ? label('انتهت في:', 'Expired on:') : label('ينتهي الوصول:', 'Access ends:')) }} {{ qa.accessEndsAt | date:'medium' }}</p>
        <form *ngIf="qa.canGrant" (submit)="submitGrant($event, confirmWorkspace.value, reason.value)">
          <label for="qa-confirm">{{ label('اكتب معرّف المساحة للتأكيد:', 'Enter the workspace slug to confirm:') }} <code>{{ qa.workspaceSlug }}</code></label>
          <input id="qa-confirm" #confirmWorkspace required autocomplete="off">
          <label for="qa-reason">{{ label('السبب (يُحفظ في سجل التدقيق)', 'Reason (saved in the audit history)') }}</label>
          <textarea id="qa-reason" #reason required maxlength="200"></textarea>
          <button type="submit" class="btn-primary" [disabled]="submitting()">{{ label('فعّل مساحة الاختبار', 'Activate QA trial') }}</button>
        </form>
        <p *ngIf="grantMessage()" role="status">{{ grantMessage() }}</p>
        <p *ngIf="grantError()" role="alert">{{ grantError() }}</p>
      </section>
    </main>
  `,
  styles: [`
    :host { display: block; min-block-size: 100dvh; background: var(--bg-base); }
    .console { max-inline-size: 75rem; padding: clamp(1rem, 4vw, 2.25rem); margin-inline: auto; }
    .brand-heading, .actions { display: flex; align-items: center; gap: .65rem; }
    .brand-heading { align-items: flex-start; }
    .brand-heading img { flex: 0 0 auto; margin-block-start: .2rem; }
    .actions { flex-wrap: wrap; }
    .actions button { min-block-size: 40px; }
    .console-nav { padding: .55rem; }
    .panel h2 { margin: 0; font-size: 1.1rem; }
    .panel p { color: var(--wb-readable-muted, var(--text-secondary)); }
    form { display: grid; gap: .65rem; max-inline-size: 32rem; }
    form button { justify-self: start; }
    input, textarea { inline-size: 100%; box-sizing: border-box; font: inherit; padding: .65rem; border: 1px solid var(--wb-border, var(--border)); border-radius: var(--eh-filter-radius); background: var(--bg-base); color: var(--text); }
    @media (max-width: 500px) {
      .console-nav button { flex: 1 1 auto; justify-content: center; }
      .actions button { min-block-size: 44px; }
    }
  `]
})
export class PlatformConsoleComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  protected readonly lang = inject(LangService);
  protected get arabic(): boolean { return this.lang.lang() === 'ar'; }
  protected readonly state = signal<'loading' | 'ready' | 'denied' | 'failed'>('loading');
  protected readonly page = signal<'catalog' | 'organizations'>('catalog');
  protected readonly plans = signal<PlatformPlanSummary[]>([]);
  protected readonly grant = signal<PlatformQaGrant | null>(null);
  protected readonly grantError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly grantMessage = signal('');
  @ViewChild(PlatformOrganizationsComponent) private organizations?: PlatformOrganizationsComponent;
  constructor() { this.load(); }

  private loadGrant(): void {
    this.api.getPlatformQaGrant().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { if (result.success && result.data) this.grant.set(result.data); },
      error: () => this.grant.set(null)
    });
  }

  protected submitGrant(event: Event, workspace: string, input: string): void {
    event.preventDefault();
    const target = this.grant();
    if (!target?.canGrant || this.submitting()) return;
    this.grantError.set(null);
    this.grantMessage.set('');
    const reason = input.trim();
    if (workspace.trim() !== target.workspaceSlug || !reason || reason.length > 200) {
      this.grantError.set(this.label('أكد معرّف المساحة واكتب سببًا من ١ إلى ٢٠٠ حرف.', 'Confirm the workspace slug and enter a reason of 1–200 characters.'));
      return;
    }
    this.saveQaGrant(false, { confirmWorkspace: workspace.trim(), reason });
  }

  protected renewFromCard(workspaceSlug: string): void {
    const target = this.grant();
    if (!target?.canRenew || this.submitting() || workspaceSlug !== target.workspaceSlug) return;
    this.grantError.set(null);
    this.grantMessage.set('');
    this.saveQaGrant(true, { confirmWorkspace: target.workspaceSlug, reason: 'Manual QA renewal from platform console' });
  }

  private saveQaGrant(renew: boolean, body: { confirmWorkspace: string; reason: string }): void {
    this.submitting.set(true);
    const save = renew ? this.api.renewPlatformQaGrant(body) : this.api.activatePlatformQaGrant(body);
    save
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.submitting.set(false))).subscribe({
        next: result => {
          if (result.success && result.data) {
            this.grant.set(result.data);
            if (renew) this.grantMessage.set(this.label('تم التجديد لمدة ٢٤ ساعة.', 'Renewed for 24 hours.'));
            this.organizations?.refresh();
          }
          else this.grantError.set(this.label('تعذر تفعيل التجربة.', 'The trial could not be activated.'));
        },
        error: (error: HttpErrorResponse) => {
          this.grantError.set(this.label('لم تُفعّل التجربة. تحقق من حالة المساحة قبل المحاولة مجددًا.', 'The trial was not confirmed. Check the workspace status before retrying.'));
          if ([403, 404, 409].includes(error.status)) this.loadGrant();
        }
      });
  }


  protected applyPlan(updated: PlatformPlanDetails): void {
    this.plans.update(plans => [
      ...plans.filter(plan => plan.id !== updated.id).map(plan =>
        updated.isPublished && plan.code === updated.code && plan.isPublished && !plan.isArchived
          ? { ...plan, isPublished: false, isAvailableForAssignment: false }
          : plan),
      updated
    ]);
  }

  protected label(ar: string, en: string): string { return this.arabic ? ar : en; }
  protected load(): void {
    this.plans.set([]);
    this.state.set('loading');
    this.api.getPlatformPlans().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => {
        if (!result.success || !Array.isArray(result.data)) { this.state.set('failed'); return; }
        this.plans.set(result.data);
        this.state.set('ready'); this.loadGrant();
      },
      error: (error: HttpErrorResponse) => this.state.set([401, 403].includes(error.status) ? 'denied' : 'failed')
    });
  }
}

