import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { PlatformPlanSummary } from '../../core/services/api.service';

export interface PlatformPlanGroup {
  code: string;
  representative: PlatformPlanSummary;
  current: PlatformPlanSummary | undefined;
  history: PlatformPlanSummary[];
}

// Mirror SubscriptionPlansController.GetPlans: select the newest eligible revision
// for each plan code, not the newest revision regardless of its lifecycle status.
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
      plan.isVisible && plan.isAvailableForAssignment);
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p>{{ label('تظهر كل باقة مرة واحدة، ويمكنك فتح سجل إصداراتها.', 'Each plan appears once with its revision history available below.') }}</p>

    @if (!groups().length) {
      <p>{{ label('لا توجد باقات.', 'No plans are configured.') }}</p>
    } @else {
      <ul class="catalog">
        @for (group of groups(); track group.code) {
          <li class="card">
            <strong>{{ planName(group.representative) }}</strong>
            @if (group.current; as revision) {
              <p class="current">{{ label('الإصدار الحالي', 'Current revision') }} {{ revision.version }}</p>
            } @else {
              <p class="status">{{ label('لا يوجد إصدار متاح حاليًا', 'No current revision available') }}</p>
            }
            @if (group.history.length) {
              <details>
                <summary>{{ label('سجل الإصدارات', 'Revision history') }} ({{ group.history.length }})</summary>
                <ul class="history">
                  @for (revision of group.history; track revision.id) {
                    <li>{{ label('الإصدار', 'Revision') }} {{ revision.version }} · {{ revisionStatus(revision) }}</li>
                  }
                </ul>
              </details>
            }
          </li>
        }
      </ul>
    }
  `,
  styles: [`
    .catalog { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: .75rem; padding: 0; list-style: none; }
    .card { padding: 1rem; border: 1px solid var(--surface-border, #dce3ef); border-radius: .75rem; }
    .current { font-size: .9rem; font-weight: 600; }
    .status, .history { font-size: .875rem; color: var(--text-color-secondary, #42516a); }
    details { border-block-start: 1px solid var(--surface-border, #dce3ef); margin-block-start: .75rem; }
    summary { padding-block: .7rem .1rem; cursor: pointer; }
    .history { padding-inline-start: 1.3rem; margin-block: .65rem 0; }
    .history li + li { margin-block-start: .4rem; }
  `]
})
export class PlatformPlanCatalogComponent {
  readonly plans = input.required<readonly PlatformPlanSummary[]>();
  readonly arabic = input.required<boolean>();
  protected readonly groups = computed(() => groupPlatformPlanRevisions(this.plans()));

  protected label(ar: string, en: string): string { return this.arabic() ? ar : en; }

  protected planName(plan: PlatformPlanSummary): string {
    return this.arabic() ? plan.nameAr : plan.nameEn;
  }

  protected revisionStatus(revision: PlatformPlanSummary): string {
    if (revision.isArchived) return this.label('مؤرشف', 'Archived');
    if (!revision.isPublished) return this.label('غير منشور', 'Unpublished');
    if (!revision.isVisible || !revision.isAvailableForAssignment) return this.label('غير متاح حاليًا', 'Not currently available');
    return this.label('منشور', 'Published');
  }
}
