import type { PlatformPlanSummary } from '../../core/services/api.service';
import { groupPlatformPlanRevisions } from './platform-plan-catalog.component';

function revision(code: string, version: number, flags: Partial<PlatformPlanSummary> = {}): PlatformPlanSummary {
  return {
    id: code + '-' + version,
    code,
    version,
    nameAr: 'باقة',
    nameEn: 'Plan',
    displayOrder: 0,
    isPublished: true,
    isArchived: false,
    isVisible: true,
    isAvailableForAssignment: true,
    ...flags
  };
}

describe('platform plan catalog revisions', () => {
  it('matches the customer catalog eligibility and keeps history in descending version order', () => {
    const revisions = [
      revision('free', 3),
      revision('free', 2),
      revision('free', 8, { isArchived: true }),
      revision('free', 5, { isVisible: false }),
      revision('free', 4),
      revision('free', 7, { isPublished: false }),
      revision('free', 6, { isAvailableForAssignment: false })
    ];

    const groups = groupPlatformPlanRevisions(revisions);
    expect(groups.length).toBe(1);
    expect(groups[0].current?.version).toBe(4);
    expect(groups[0].history.map(plan => plan.version)).toEqual([8, 7, 6, 5, 3, 2]);
    expect(revisions.map(plan => plan.version)).toEqual([3, 2, 8, 5, 4, 7, 6]);
  });

  it('groups by plan code, not the localized name', () => {
    const groups = groupPlatformPlanRevisions([revision('free', 2), revision('starter', 1)]);
    expect(groups.map(group => group.code)).toEqual(['free', 'starter']);
  });

  it('keeps retired and draft-only plans without selecting a current revision', () => {
    const [group] = groupPlatformPlanRevisions([
      revision('retired', 1, { isArchived: true }), revision('retired', 2, { isPublished: false })
    ]);
    expect(group.current).toBeUndefined();
    expect(group.history.map(plan => plan.version)).toEqual([2, 1]);
  });
});
