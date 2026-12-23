import { CommonModule } from '@angular/common';
import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { finalize, Observable, of, switchMap } from 'rxjs';
import { ApiService, PlatformPlanDetails, PlatformPlanEntitlement, PlatformPlanSummary, PlatformQuotaState } from '../../core/services/api.service';
import type { ApiResponse } from '../../core/models/models';
import { SideDrawerComponent } from '../../shared/components/side-drawer/side-drawer.component';

const DAILY_TEST_REQUESTS = 'test-requests.daily.max';
const MAX_DAILY_TEST_REQUESTS = 1000;

const QUOTAS = [
  ['mock-environments.max', 'بيئات المحاكاة', 'Mock environments'],
  ['mock-requests.daily.max', 'طلبات المحاكاة اليومية', 'Daily mock requests'],
  ['mock-operations.max', 'عمليات المحاكاة لكل عقد', 'Mock operations per contract'],
  [DAILY_TEST_REQUESTS, 'طلبات الاختبار اليومية', 'Daily test requests'],
  ['members.max', 'الأعضاء', 'Members'],
  ['invitations.pending.max', 'الدعوات المعلقة', 'Pending invitations'],
  ['teams.max', 'الفرق', 'Teams'],
  ['systems.max', 'الأنظمة', 'Systems'],
  ['environments.max', 'البيئات', 'Environments'],
  ['endpoints.max', 'نقاط النهاية', 'Endpoints'],
  ['scheduled-jobs.max', 'عمليات المزامنة المجدولة يوميًا', 'Scheduled sync runs per day']
] as const;

const MANUAL_SYNC = 'manual-swagger-sync';
type ManualSyncSetting = 'inherit' | 'enabled' | 'disabled';

export function applyManualSyncSetting(entitlements: readonly PlatformPlanEntitlement[], setting: ManualSyncSetting): PlatformPlanEntitlement[] {
  const values = new Map(entitlements.map(item => [item.key, item]));
  if (setting === 'inherit') values.delete(MANUAL_SYNC);
  else values.set(MANUAL_SYNC, {
    key: MANUAL_SYNC, enabled: setting === 'enabled', quotaState: 'Unconfigured', limit: null
  });
  return [...values.values()];
}


const MOCK_SERVER = 'mock-server';
const FINITE_QUOTA_MAX: Readonly<Record<string, number>> = {
  [DAILY_TEST_REQUESTS]: MAX_DAILY_TEST_REQUESTS,
  'mock-environments.max': 1000,
  'mock-requests.daily.max': 1000,
  'mock-operations.max': 500
};

export function applyMockServerSetting(entitlements: readonly PlatformPlanEntitlement[], setting: ManualSyncSetting): PlatformPlanEntitlement[] {
  const values = new Map(entitlements.map(item => [item.key, item]));
  if (setting === 'inherit') values.delete(MOCK_SERVER);
  else values.set(MOCK_SERVER, { key: MOCK_SERVER, enabled: setting === 'enabled', quotaState: 'Unconfigured', limit: null });
  return [...values.values()];
}

interface QuotaRow { key: string; ar: string; en: string; state: PlatformQuotaState; limit: number | null; }

export function applyPlatformQuotaEdits(baseline: readonly PlatformPlanEntitlement[], rows: readonly QuotaRow[]): PlatformPlanEntitlement[] {
  const values = new Map(baseline.map(item => [item.key, item]));
  for (const row of rows) {
    const max = FINITE_QUOTA_MAX[row.key];
    if (max !== undefined && (row.state === 'Unlimited' ||
        (row.state === 'Limited' && (row.limit ?? 0) > max))) throw new Error('Invalid finite quota');
    if (!QUOTAS.some(([key]) => key === row.key)) throw new Error('Unknown plan quota');
    const previous = values.get(row.key);
    if (row.state === 'Unconfigured' && !previous) continue;
    const limit = row.state === 'Limited' ? row.limit : row.state === 'Disabled' ? 0 : null;
    if (row.state === 'Limited' && (limit === null || !Number.isSafeInteger(limit) || limit < 1))
      throw new Error('Invalid plan quota');
    const enabled = row.state === 'Limited' || row.state === 'Unlimited';
    if (previous?.quotaState === row.state && previous.limit === limit && previous.enabled === enabled) continue;
    values.set(row.key, { key: row.key, enabled, quotaState: row.state, limit });
  }
  return [...values.values()];
}

@Component({
  selector: 'eh-platform-plan-limits',
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule, SideDrawerComponent],
  templateUrl: './platform-plan-limits.component.html',
  styleUrls: ['./platform-plan-limits.component.scss']
})
export class PlatformPlanLimitsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  @Input({ required: true }) source!: PlatformPlanSummary;
  @Input() published: PlatformPlanSummary | null = null;
  @Input() arabic = false;
  @Output() closed = new EventEmitter<void>();
  @Output() changed = new EventEmitter<PlatformPlanDetails>();

  readonly model = signal<PlatformPlanDetails | null>(null);
  readonly rows = signal<QuotaRow[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly confirm = signal(false);
  readonly manualSync = signal<ManualSyncSetting>('inherit');
  readonly mockServer = signal<ManualSyncSetting>('inherit');
  readonly inheritedManualSync = computed(() =>
    this.model()?.entitlements.find(item => item.key === 'swagger-sync')?.enabled === true);
  private readonly original = signal('');
  readonly dirty = computed(() => this.original() !== this.editorState());

  private editorState(): string { return JSON.stringify([this.rows(), this.manualSync(), this.mockServer()]); }

  setManualSync(setting: ManualSyncSetting): void {
    this.confirm.set(false);
    this.notice.set('');
    this.manualSync.set(setting);
  }
  setMockServer(setting: ManualSyncSetting): void {
    this.confirm.set(false);
    this.notice.set('');
    this.mockServer.set(setting);
  }
  quotaMax(key: string): number | null { return FINITE_QUOTA_MAX[key] ?? null; }
  readonly invalid = computed(() => this.rows().some(row =>
    row.state === 'Limited' && (row.limit === null || !Number.isSafeInteger(row.limit) || row.limit < 1 ||
      row.limit > (FINITE_QUOTA_MAX[row.key] ?? Number.MAX_SAFE_INTEGER)) ||
    this.quotaMax(row.key) !== null && row.state === 'Unlimited'));
  readonly firstPrivateTrial = computed(() => !!this.model() &&
    this.model()!.code.startsWith('pilot-') && this.model()!.version === 1 && !this.published);
  readonly publishReady = computed(() => !!this.model() && !this.model()!.isPublished &&
    !this.model()!.isArchived && !this.dirty() && !this.invalid() && (!!this.published || this.firstPrivateTrial()));

  ngOnInit(): void { this.load(this.source.id); }

  label(ar: string, en: string): string { return this.arabic ? ar : en; }
  private readonly statesArabic = this.buildStates(true);
  private readonly statesEnglish = this.buildStates(false);
  get states(): { value: PlatformQuotaState; label: string }[] {
    return this.arabic ? this.statesArabic : this.statesEnglish;
  }
  statesFor(key: string): { value: PlatformQuotaState; label: string }[] {
    return this.quotaMax(key) !== null ? this.states.filter(option => option.value !== 'Unlimited') : this.states;
  }
  private buildStates(arabic: boolean): { value: PlatformQuotaState; label: string }[] {
    return [
      { value: 'Limited', label: arabic ? 'حد محدد' : 'Limited' },
      { value: 'Disabled', label: arabic ? 'معطّل (٠)' : 'Disabled (0)' },
      { value: 'Unlimited', label: arabic ? 'غير محدود' : 'Unlimited' },
      { value: 'Unconfigured', label: arabic ? 'غير مضبوط' : 'Not configured' }
    ];
  }

  setRow(key: string, change: Partial<Pick<QuotaRow, 'state' | 'limit'>>): void {
    this.confirm.set(false);
    this.notice.set('');
    this.rows.update(rows => rows.map(row => row.key === key ? { ...row, ...change } : row));
  }

  trackRow(_: number, row: QuotaRow): string { return row.key; }

  load(id: string): void {
    this.error.set('');
    this.busy.set(true);
    this.api.getPlatformPlanDetails(id).pipe(takeUntilDestroyed(this.destroy),
      finalize(() => this.busy.set(false))).subscribe({
      next: r => {
        if (r.success && r.data) this.setModel(r.data);
        else this.fail('load');
      },
      error: () => this.fail('load')
    });
  }

  save(): void {
    const plan = this.model();
    if (!plan || this.busy() || !this.dirty() || this.invalid() || plan.isArchived) return;
    const entitlements = applyMockServerSetting(applyManualSyncSetting(applyPlatformQuotaEdits(plan.entitlements, this.rows()), this.manualSync()), this.mockServer());
    this.error.set(''); this.notice.set(''); this.confirm.set(false); this.busy.set(true);
    const editable: Observable<ApiResponse<PlatformPlanDetails>> = plan.isPublished ? this.api.createPlatformPlanDraft(plan.id)
      : of({ success: true, data: plan });
    editable.pipe(switchMap(r => {
      if (!r.success || !r.data || r.data.isPublished || r.data.code !== plan.code) throw new Error('Draft unavailable');
      this.model.set(r.data);
      if (r.data.id !== plan.id) this.changed.emit(r.data);
      return this.api.savePlatformPlanLimits(r.data, entitlements);
    }), takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: r => {
        if (!r.success || !r.data) { this.fail('save'); return; }
        this.setModel(r.data);
        this.changed.emit(r.data);
        this.notice.set(this.label('انحفظت المسودة. ما تغيّرت الحدود المطبقة.', 'Draft saved. Live limits have not changed.'));
      },
      error: error => this.fail('save', error?.status)
    });
  }

  publish(): void {
    const plan = this.model();
    if (!plan || this.busy() || !this.confirm() || !this.publishReady()) return;
    this.error.set(''); this.notice.set(''); this.confirm.set(false); this.busy.set(true);
    this.api.publishPlatformPlanLimits(plan, this.published).pipe(takeUntilDestroyed(this.destroy),
      finalize(() => this.busy.set(false))).subscribe({
      next: r => {
        if (!r.success || !r.data) { this.fail('publish'); return; }
        this.setModel(r.data);
        this.changed.emit(r.data);
        this.notice.set(this.label('نُشرت الحدود للنسخة الجديدة. المساحات الحالية باقية على إصدارها.', 'New revision published. Existing workspaces keep their assigned revision.'));
      },
      error: error => this.fail('publish', error?.status)
    });
  }

  private setModel(plan: PlatformPlanDetails): void {
    const byKey = new Map(plan.entitlements.map(item => [item.key, item]));
    const rows = QUOTAS.map(([key, ar, en]) => {
      const item = byKey.get(key);
      const disabledSchedule = key === 'scheduled-jobs.max' && item?.enabled === false && item.quotaState === 'Limited';
      return { key, ar, en, state: disabledSchedule ? 'Disabled' : item?.quotaState ?? 'Unconfigured',
        limit: disabledSchedule ? null : item?.limit ?? null } as QuotaRow;
    });
    this.model.set(plan);
    this.rows.set(rows);
    const manual = byKey.get(MANUAL_SYNC);
    this.manualSync.set(!manual ? 'inherit' : manual.enabled ? 'enabled' : 'disabled');
    const mock = byKey.get(MOCK_SERVER);
    this.mockServer.set(!mock ? 'inherit' : mock.enabled ? 'enabled' : 'disabled');
    this.original.set(this.editorState());
  }

  private fail(action: 'load' | 'save' | 'publish', status?: number): void {
    this.error.set(status === 409 ? this.label('تغيّرت المسودة من جلسة ثانية. اقفل المحرر وافتحه من جديد.', 'This draft changed in another session. Close and reopen the editor.')
      : action === 'load' ? this.label('تعذّر تحميل حدود الخطة.', 'Could not load plan limits.')
      : action === 'save' ? this.label('تعذّر حفظ المسودة. ما تغيّرت الحدود المنشورة.', 'Could not save the draft. Live limits are unchanged.')
      : this.label('لم يتأكد النشر. افتح الخطة من جديد للتحقق قبل إعادة المحاولة.', 'Publication was not confirmed. Reopen the plan to verify before retrying.'));
  }
}
