import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ApiService, PlatformPlanSummary, PlatformQaGrant } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="console" [attr.dir]="arabic ? 'rtl' : 'ltr'">
      <header>
        <div>
          <p class="eyebrow">ENDPOINTS HUB</p>
          <h1>{{ label('إدارة المنصة', 'Platform administration') }}</h1>
        </div>
        <div class="actions">
          <button type="button" (click)="arabic = !arabic">{{ arabic ? 'English' : 'العربية' }}</button>
          <button type="button" (click)="auth.logout()">{{ label('خروج', 'Sign out') }}</button>
        </div>
      </header>
      <section class="panel" aria-labelledby="plans-heading">
        <h2 id="plans-heading">{{ label('كتالوج الباقات', 'Plan catalog') }}</h2>
        
        <p *ngIf="state() === 'loading'" role="status">{{ label('جاري التحقق من صلاحية الوصول…', 'Checking access…') }}</p>
        <p *ngIf="state() === 'denied'" role="alert">{{ label('هذه اللوحة لحساب مسؤول المنصة فقط.', 'This console is for platform administrators only.') }}</p>
        <div *ngIf="state() === 'failed'" role="alert">
          <p>{{ label('تعذر تحميل الباقات.', 'Could not load the plan catalog.') }}</p>
          <button type="button" (click)="load()">{{ label('حاول مرة أخرى', 'Try again') }}</button>
        </div>
        <ng-container *ngIf="state() === 'ready'">
          <p>{{ label('عرض الباقات فقط. لا تظهر هنا موارد المؤسسات أو مفاتيحها.', 'Catalog preview only. No organization resources or secrets are shown here.') }}</p>
          <p *ngIf="!plans().length">{{ label('لا توجد باقات.', 'No plans are configured.') }}</p>
          <ul class="catalog">
            <li *ngFor="let plan of plans()">
              <strong>{{ arabic ? plan.nameAr : plan.nameEn }}</strong>
              <span class="status">{{ label('الإصدار', 'Revision') }} {{ plan.version }} ·
                {{ plan.isArchived ? label('مؤرشفة', 'Archived') : plan.isPublished ? label('منشورة', 'Published') : label('مسودة', 'Draft') }}</span>
            </li>
          </ul>
        </ng-container>
      </section>

      <section *ngIf="grant() as qa" class="panel grant" aria-labelledby="qa-heading">
        <h2 id="qa-heading">{{ label('منح تجربة لمؤسسة QA', 'Grant a QA trial') }}</h2>
        <p>{{ label('المؤسسة المستهدفة:', 'Target workspace:') }} <strong>{{ qa.workspaceName }}</strong></p>
        <p>{{ label('المنح لمدة ٢٤ ساعة وبدون رسوم. لا يستبدل اشتراكًا موجودًا.', 'The grant lasts 24 hours with no charge and never replaces an existing subscription.') }}</p>
        <form *ngIf="qa.canGrant" (submit)="submitGrant($event, confirmWorkspace.value, reason.value)">
          <label for="qa-confirm">{{ label('اكتب معرّف المساحة للتأكيد:', 'Enter the workspace slug to confirm:') }} <code>{{ qa.workspaceSlug }}</code></label>
          <input id="qa-confirm" #confirmWorkspace required autocomplete="off">
          <label for="qa-reason">{{ label('سبب المنح (يُحفظ في سجل التدقيق)', 'Reason (saved in the audit history)') }}</label>
          <textarea id="qa-reason" #reason required maxlength="200"></textarea>
          <button type="submit" [disabled]="submitting()">{{ label('فعّل تجربة الاختبار', 'Activate QA trial') }}</button>
        </form>
        <p *ngIf="!qa.canGrant && !qa.accessEndsAt">{{ label('المساحة لديها اشتراك مسبقًا ولا يمكن استبداله من هنا.', 'This workspace already has a subscription and cannot be replaced here.') }}</p>
        <p *ngIf="!qa.canGrant && qa.accessEndsAt" role="status">{{ label('نهاية الوصول:', 'Access ends:') }} {{ qa.accessEndsAt | date:'medium' }}</p>
        <p *ngIf="grantError()" role="alert">{{ grantError() }}</p>
      </section>
    </main>
  `,
  styles: [`
    :host { display: block; min-height: 100vh; background: var(--surface-ground, #f5f7fb); color: var(--text-color, #17233d); }
    .console { max-width: 72rem; padding: clamp(1rem, 5vw, 3rem); margin: auto; }
    header, .actions { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; }
    header { justify-content: space-between; margin-bottom: 1.5rem; }
    .eyebrow { font-size: .75rem; letter-spacing: .09em; font-weight: 700; }
    h1, h2 { margin: 0; }
    .panel { background: var(--surface-card, #fff); border: 1px solid var(--surface-border, #dce3ef); border-radius: 1rem; padding: clamp(1rem, 3vw, 2rem); }
    button { color: inherit; background: var(--surface-card, #fff); border: 1px solid var(--surface-border, #dce3ef); border-radius: .65rem; min-height: 2.5rem; padding-inline: .9rem; font: inherit; cursor: pointer; }
    .catalog { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: .75rem; padding: 0; list-style: none; }
    .catalog li { padding: .9rem; border: 1px solid var(--surface-border, #dce3ef); border-radius: .75rem; }
    .grant { margin-top: 1rem; }
    form { display: grid; gap: .65rem; max-width: 32rem; }
    input, textarea { width: 100%; box-sizing: border-box; font: inherit; padding: .65rem; border: 1px solid var(--surface-border, #dce3ef); border-radius: .65rem; background: var(--surface-card, #fff); color: inherit; }
    .status { display: block; margin-top: .45rem; color: var(--text-color-secondary, #42516a); font-size: .88rem; }
  `]
})
export class PlatformConsoleComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  protected arabic = document.documentElement.lang === 'ar';
  protected readonly state = signal<'loading' | 'ready' | 'denied' | 'failed'>('loading');
  protected readonly plans = signal<PlatformPlanSummary[]>([]);
  protected readonly grant = signal<PlatformQaGrant | null>(null);
  protected readonly grantError = signal<string | null>(null);
  protected readonly submitting = signal(false);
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
    const reason = input.trim();
    if (workspace.trim() !== target.workspaceSlug || !reason || reason.length > 200) {
      this.grantError.set(this.label('أكد معرّف المساحة واكتب سببًا من ١ إلى ٢٠٠ حرف.', 'Confirm the workspace slug and enter a reason of 1–200 characters.'));
      return;
    }
    this.submitting.set(true);
    this.api.activatePlatformQaGrant({ confirmWorkspace: workspace.trim(), reason })
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.submitting.set(false))).subscribe({
        next: result => {
          if (result.success && result.data) this.grant.set(result.data);
          else this.grantError.set(this.label('تعذر تفعيل التجربة.', 'The trial could not be activated.'));
        },
        error: (error: HttpErrorResponse) => {
          this.grantError.set(this.label('لم تُفعّل التجربة. تحقق من حالة المساحة قبل المحاولة مجددًا.', 'The trial was not confirmed. Check the workspace status before retrying.'));
          if ([403, 404, 409].includes(error.status)) this.loadGrant();
        }
      });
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

