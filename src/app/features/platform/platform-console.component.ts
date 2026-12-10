import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, PlatformPlanSummary } from '../../core/services/api.service';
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
          <p>{{ label('عرض فقط. لا تظهر هنا بيانات المؤسسات أو مفاتيحها.', 'Read-only. No organization resources or secrets are shown here.') }}</p>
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
  constructor() { this.load(); }

  protected label(ar: string, en: string): string { return this.arabic ? ar : en; }
  protected load(): void {
    this.plans.set([]);
    this.state.set('loading');
    this.api.getPlatformPlans().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => {
        if (!result.success || !Array.isArray(result.data)) { this.state.set('failed'); return; }
        this.plans.set(result.data);
        this.state.set('ready');
      },
      error: (error: HttpErrorResponse) => this.state.set([401, 403].includes(error.status) ? 'denied' : 'failed')
    });
  }
}

