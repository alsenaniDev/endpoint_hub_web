import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../../core/services/api.service';
import { SideDrawerComponent } from '../../shared/components/side-drawer/side-drawer.component';
import { PlatformPlanLimitsComponent } from './platform-plan-limits.component';
import type { PlatformPlanDetails, PlatformPlanSummary } from '../../core/services/api.service';

export interface PlatformPlanGroup {
  code: string;
  representative: PlatformPlanSummary;
  current: PlatformPlanSummary | undefined;
  history: PlatformPlanSummary[];
}

// Administrative catalog includes hidden pilot plans, but never other hidden plans.
// Public visibility remains separate from administrative assignment.
export const isPrivateTrial = (code: string): boolean => code.startsWith('pilot-');
export function groupPlatformPlanRevisions(plans: readonly PlatformPlanSummary[]): PlatformPlanGroup[] {
  const byCode = new Map<string, PlatformPlanSummary[]>();
  for (const plan of plans) {
    const revisions = byCode.get(plan.code) ?? [];
    revisions.push(plan);
    byCode.set(plan.code, revisions);
  }

  return [...byCode.entries()].map(([code, revisions]) => {
    revisions.sort((a, b) => b.version - a.version);
    const current = revisions.find(plan => plan.isPublished && !plan.isArchived &&
      (plan.isVisible || isPrivateTrial(plan.code)) && plan.isAvailableForAssignment);
    return {
      code,
      current,
      representative: current ?? revisions[0],
      history: revisions.filter(plan => plan.id !== current?.id)
    };
  }).sort((a, b) => a.representative.displayOrder - b.representative.displayOrder ||
      a.representative.nameEn.localeCompare(b.representative.nameEn) || a.code.localeCompare(b.code));
}

@Component({
  selector: 'eh-platform-plan-catalog',
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule, SideDrawerComponent, PlatformPlanLimitsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="catalog-heading">
      <h2 id="plans-heading">{{ label('كتالوج الباقات', 'Plan catalog') }}</h2>
      <span *ngIf="groups.length" class="count wb-admin-badge" [attr.aria-label]="label('عدد الباقات:', 'Plan count:') + ' ' + groups.length">{{ groups.length }}</span>
      <button type="button" class="btn-primary create-trial-button" [disabled]="!templates.length" (click)="openCreate()">
        <i class="pi pi-plus" aria-hidden="true"></i>{{ label('إنشاء خطة خاصة', 'Create private plan') }}
      </button>
    </div>
    <p class="catalog-description">{{ label('استعرض الإصدارات الحالية وأدر حدود الموارد.', 'View current revisions and manage resource limits.') }}</p>
    <p *ngIf="!groups.length">{{ label('لا توجد باقات.', 'No plans are configured.') }}</p>
    <ul *ngIf="groups.length" class="catalog">
      <li *ngFor="let group of groups; trackBy: trackGroup" class="card wb-admin-card" [class.card-current]="group.current">
        <div class="card-body">
          <div class="card-heading">
            <span class="plan-icon" [class.internal-icon]="group.code === 'private-beta'">
              <i class="pi" [class.pi-box]="group.code === 'private-beta'" [class.pi-credit-card]="group.code !== 'private-beta'" aria-hidden="true"></i>
            </span>
            <div class="plan-copy">
              <h3>{{ planName(group.representative) }}</h3>
              <span *ngIf="group.current as revision; else unavailable" class="status wb-admin-badge wb-admin-badge-success">
                {{ label('الإصدار الحالي', 'Current revision') }} {{ revision.version }}
              </span>
              <ng-template #unavailable>
                <span class="status wb-admin-badge">{{ label('لا يوجد إصدار حالي', 'No current revision') }}</span>
              </ng-template>
            </div>
          </div>
          <button *ngIf="editorSource(group)" type="button" class="btn-primary plan-limits-button" (click)="openLimits(group)">
            <i class="pi pi-sliders-h" aria-hidden="true"></i>{{ label('تعديل الحدود', 'Edit limits') }}
          </button>
          <p *ngIf="isPrivateTrial(group.code)" class="internal-note">{{ label('خطة خاصة · تعيين إداري فقط', 'Private plan · admin assignment only') }}</p>
          <p *ngIf="group.code === 'private-beta'" class="internal-note">{{ label('باقة اختبار داخلية', 'Internal testing plan') }}</p>
        </div>
        <details *ngIf="group.history.length">
          <summary>
            <span class="history-label"><i class="pi pi-history" aria-hidden="true"></i>{{ label('سجل الإصدارات', 'Revision history') }}
              <span class="history-count">{{ group.history.length }}</span></span>
            <i class="pi history-chevron" [class.pi-angle-left]="arabic" [class.pi-angle-right]="!arabic" aria-hidden="true"></i>
          </summary>
          <ul class="history">
            <li *ngFor="let revision of group.history; trackBy: trackRevision">
              {{ label('الإصدار', 'Revision') }} {{ revision.version }} · {{ revisionStatus(revision) }}
            </li>
          </ul>
        </details>
      </li>
    </ul>
    <app-side-drawer *ngIf="creating" [title]="label('إنشاء خطة خاصة', 'Create private plan')"
      [closeLabel]="label('إغلاق', 'Close')" [busy]="createBusy()" (dismissed)="creating = false">
      <div class="trial-editor">
        <p>{{ label('انسخ حدود خطة موجودة ثم عدّلها. لن تظهر هذه الخطة في صفحة الباقات العامة.', 'Copy an existing plan, then customize its limits. It stays out of the public pricing page.') }}</p>
        <label for="trial-name-ar">{{ label('اسم الخطة بالعربية *', 'Arabic plan name *') }}</label>
        <input id="trial-name-ar" maxlength="100" [(ngModel)]="nameAr" [disabled]="createBusy()">
        <label for="trial-name-en">{{ label('اسم الخطة بالإنجليزية (اختياري)', 'English plan name (optional)') }}</label>
        <input id="trial-name-en" maxlength="100" [(ngModel)]="nameEn" [disabled]="createBusy()">
        <label for="trial-template">{{ label('نسخ من خطة *', 'Copy settings from *') }}</label>
        <p-dropdown inputId="trial-template" appendTo="body" styleClass="wb-toolbar-dropdown"
          [options]="templates" optionLabel="label" optionValue="id" [(ngModel)]="templateId" [disabled]="createBusy()"></p-dropdown>
        <p *ngIf="createError()" role="alert">{{ createError() }}</p>
        <button type="button" class="btn-primary" [disabled]="createBusy() || !nameAr.trim() || !templateId" (click)="createTrial()">
          {{ label('إنشاء مسودة وتعديل الحدود', 'Create draft and edit limits') }}
        </button>
      </div>
    </app-side-drawer>
    <eh-platform-plan-limits *ngIf="editing as record" [source]="record.source" [published]="record.published"
      [arabic]="arabic" (closed)="editing = null" (changed)="planChanged.emit($event)"></eh-platform-plan-limits>
  `,
  styles: [`
    :host { display:block; min-inline-size:0; }
    .catalog-heading { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.75rem; }
    .create-trial-button { margin-inline-start:auto; min-block-size:44px; }
    .trial-editor { display:grid; gap:.75rem; }
    .trial-editor p { font-size:.85rem; line-height:1.5; }
    .trial-editor label { font-size:.85rem; font-weight:600; }
    .trial-editor input { width:100%; min-block-size:42px; border:1px solid var(--wb-border,var(--border)); border-radius:var(--eh-card-radius); color:var(--text); background:var(--wb-surface,var(--bg-surface)); padding:.55rem; }
    h2, h3, p { margin:0; }
    h2 { font-size:1.3rem; }
    h3 { font-size:1rem; line-height:1.4; overflow-wrap:anywhere; }
    .catalog-description, .internal-note, .history { color:var(--wb-readable-muted,var(--text-secondary)); font-size:.8rem; }
    .catalog-description { margin-block:.3rem .85rem; }
    .catalog { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr)); gap:.75rem; padding:0; margin:0; list-style:none; align-items:start; }
    .card { padding:0; box-shadow:0 2px 5px rgb(23 45 90 / 5%); }
    .card-current { border-color:color-mix(in srgb,var(--accent) 27%,var(--wb-border,var(--border))); }
    .card-body { padding:.95rem; }
    .card-heading { display:flex; align-items:flex-start; gap:.65rem; }
    .plan-copy { min-inline-size:0; }
    .plan-icon { display:grid; place-items:center; flex:none; inline-size:42px; block-size:42px; border-radius:calc(var(--eh-card-radius) - 2px); color:var(--accent); background:color-mix(in srgb,var(--accent) 11%,var(--wb-surface,var(--bg-surface))); }
    .internal-icon { color:var(--wb-readable-muted,var(--text-secondary)); background:var(--bg-hover); }
    .status { margin-block-start:.3rem; }
    .status::before { content:''; inline-size:5px; block-size:5px; border-radius:50%; background:currentColor; flex:none; }
    .plan-limits-button { margin-block-start:.75rem; min-block-size:44px; justify-content:center; background:var(--accent); color:var(--accent-fg); border-color:var(--accent); }
    .plan-limits-button:hover:not(:disabled) { background:var(--accent-hover); border-color:var(--accent-hover); }
    .internal-note { margin-block-start:.6rem; }
    details { border-block-start:1px solid var(--wb-border,var(--border)); }
    summary { list-style:none; display:flex; align-items:center; justify-content:space-between; gap:.5rem; min-block-size:44px; padding:.4rem .95rem; cursor:pointer; font-size:.8rem; font-weight:650; color:var(--text); background:color-mix(in srgb,var(--bg-base) 25%,var(--wb-surface,var(--bg-surface))); border-end-start-radius:var(--eh-card-radius); border-end-end-radius:var(--eh-card-radius); }
    summary::-webkit-details-marker { display:none; }
    summary:hover { background:var(--bg-hover); }
    summary:focus-visible, .plan-limits-button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    .history-label { display:flex; align-items:center; gap:.45rem; }
    .history-count { background:var(--bg-hover); border-radius:20px; padding:.15rem .4rem; font-size:.7rem; }
    details[open] .history-chevron { transform:rotate(90deg); }
    :host-context([dir=rtl]) details[open] .history-chevron { transform:rotate(-90deg); }
    details[open] summary { border-radius:0; }
    .history { padding-inline-start:2.2rem; margin:.55rem 0 .75rem; }
    .history li + li { margin-block-start:.4rem; }
    @media (max-width:620px) { .plan-limits-button { inline-size:100%; } }
  `]
})
export class PlatformPlanCatalogComponent {
  protected groups: PlatformPlanGroup[] = [];
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  protected readonly isPrivateTrial = isPrivateTrial;
  protected readonly createBusy = signal(false);
  protected readonly createError = signal('');
  protected creating = false;
  protected nameAr = '';
  protected nameEn = '';
  protected templateId = '';

  protected get templates(): { id: string; label: string; code: string }[] {
    return this.groups.flatMap(g => g.current && g.code !== 'private-beta'
      ? [{ id: g.current.id, label: this.planName(g.current), code: g.code }] : []);
  }

  protected openCreate(): void {
    this.nameAr = ''; this.nameEn = ''; this.createError.set('');
    this.templateId = this.templates.find(t => t.code === 'free')?.id ?? this.templates[0]?.id ?? '';
    this.creating = true;
  }

  protected createTrial(): void {
    const nameAr = this.nameAr.trim(), nameEn = this.nameEn.trim() || nameAr;
    if (!nameAr || !this.templates.some(t => t.id === this.templateId) || this.createBusy()) return;
    this.createBusy.set(true); this.createError.set('');
    this.api.createPrivateTrialPlan(this.templateId, nameEn, nameAr).pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.createBusy.set(false))).subscribe({
      next: result => {
        const draft = result.data;
        if (!result.success || !draft || !isPrivateTrial(draft.code) || draft.isPublished || draft.isVisible || draft.isAvailableForAssignment) {
          this.createError.set(this.label('تعذر إنشاء الخطة الخاصة.', 'Could not create the private plan.')); return;
        }
        this.creating = false;
        this.planChanged.emit(draft);
        this.editing = { source: draft, published: null };
        this.changeDetector.markForCheck();
      },
      error: () => this.createError.set(this.label('تعذر إنشاء الخطة. أعد فتح القائمة للتحقق قبل المحاولة مجددًا.', 'Creation was not confirmed. Reopen the catalog to verify before retrying.'))
    });
  }

  @Input({ required: true }) set plans(plans: readonly PlatformPlanSummary[]) {
    this.groups = groupPlatformPlanRevisions(plans);
  }

  @Input({ required: true }) arabic = false;
  @Output() planChanged = new EventEmitter<PlatformPlanDetails>();
  protected editing: { source: PlatformPlanSummary; published: PlatformPlanSummary | null } | null = null;

  protected editorSource(group: PlatformPlanGroup): PlatformPlanSummary | undefined {
    if (group.code === 'private-beta') return undefined;
    const published = group.current ?? group.history.find(plan => plan.isPublished && !plan.isArchived);
    return group.history.find(plan => !plan.isArchived && !plan.isPublished && plan.version > (published?.version ?? 0)) ?? published;
  }

  protected openLimits(group: PlatformPlanGroup): void {
    const source = this.editorSource(group);
    if (!source) return;
    this.editing = { source, published: group.current ?? group.history.find(plan => plan.isPublished && !plan.isArchived) ?? null };
  }

  protected trackGroup(_: number, group: PlatformPlanGroup): string { return group.code; }
  protected trackRevision(_: number, revision: PlatformPlanSummary): string { return revision.id; }

  protected label(ar: string, en: string): string { return this.arabic ? ar : en; }

  protected planName(plan: PlatformPlanSummary): string {
    return this.arabic ? plan.nameAr : plan.nameEn;
  }

  protected revisionStatus(revision: PlatformPlanSummary): string {
    if (revision.isArchived) return this.label('مؤرشف', 'Archived');
    if (!revision.isPublished) return this.label('غير منشور', 'Unpublished');
    if ((!revision.isVisible && !isPrivateTrial(revision.code)) || !revision.isAvailableForAssignment) return this.label('غير متاح حاليًا', 'Not currently available');
    return this.label('منشور', 'Published');
  }
}
