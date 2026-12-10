import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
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
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p>{{ label('تظهر كل باقة مرة واحدة، ويمكنك فتح سجل إصداراتها.', 'Each plan appears once with its revision history available below.') }}</p>

    <p *ngIf="!groups.length">{{ label('لا توجد باقات.', 'No plans are configured.') }}</p>
    <ul *ngIf="groups.length" class="catalog">
      <li *ngFor="let group of groups; trackBy: trackGroup" class="card wb-admin-card">
        <strong>{{ planName(group.representative) }}</strong>
        <p *ngIf="group.current as revision; else unavailable" class="current wb-admin-badge wb-admin-badge-success">
          {{ label('الإصدار الحالي', 'Current revision') }} {{ revision.version }}
        </p>
        <ng-template #unavailable>
          <p class="status">{{ label('لا يوجد إصدار متاح حاليًا', 'No current revision available') }}</p>
        </ng-template>
        <details *ngIf="group.history.length">
          <summary>{{ label('سجل الإصدارات', 'Revision history') }} ({{ group.history.length }})</summary>
          <ul class="history">
            <li *ngFor="let revision of group.history; trackBy: trackRevision">
              {{ label('الإصدار', 'Revision') }} {{ revision.version }} · {{ revisionStatus(revision) }}
            </li>
          </ul>
        </details>
      </li>
    </ul>
  `,
  styles: [`
    .catalog { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: .75rem; padding: 0; list-style: none; }
    .card { background: var(--bg-base); }
    .current { font-size: .9rem; font-weight: 600; }
    .status, .history { font-size: .875rem; color: var(--wb-readable-muted, var(--text-secondary)); }
    details { border-block-start: 1px solid var(--wb-border, var(--border)); margin-block-start: .75rem; }
    summary { padding-block: .7rem .1rem; cursor: pointer; }
    .history { padding-inline-start: 1.3rem; margin-block: .65rem 0; }
    .history li + li { margin-block-start: .4rem; }
  `]
})
export class PlatformPlanCatalogComponent {
  protected groups: PlatformPlanGroup[] = [];

  @Input({ required: true }) set plans(plans: readonly PlatformPlanSummary[]) {
    this.groups = groupPlatformPlanRevisions(plans);
  }

  @Input({ required: true }) arabic = false;

  protected trackGroup(_: number, group: PlatformPlanGroup): string { return group.code; }
  protected trackRevision(_: number, revision: PlatformPlanSummary): string { return revision.id; }

  protected label(ar: string, en: string): string { return this.arabic ? ar : en; }

  protected planName(plan: PlatformPlanSummary): string {
    return this.arabic ? plan.nameAr : plan.nameEn;
  }

  protected revisionStatus(revision: PlatformPlanSummary): string {
    if (revision.isArchived) return this.label('مؤرشف', 'Archived');
    if (!revision.isPublished) return this.label('غير منشور', 'Unpublished');
    if (!revision.isVisible || !revision.isAvailableForAssignment) return this.label('غير متاح حاليًا', 'Not currently available');
    return this.label('منشور', 'Published');
  }
}
