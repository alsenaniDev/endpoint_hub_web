import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/models';
import { PlatformPlanSummary } from '../../core/services/api.service';
import { groupPlatformPlanRevisions } from './platform-plan-catalog.component';

interface OrganizationSummary {
  organizationId: string;
  name: string;
  slug: string;
  organizationType: string;
  planRevisionId: string | null;
  planKey: string | null;
  planNameAr: string | null;
  planNameEn: string | null;
  planVersion: number | null;
  subscriptionStatus: string | null;
  subscriptionRowVersion: string | null;
  accessEndsAt: string | null;
  activationSource?: string | null;
}

interface OrganizationPage {
  items: OrganizationSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
}

@Component({
  selector: 'eh-platform-organizations',
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule],
  template: `
    <section class="wb-admin-card panel" aria-labelledby="platform-org-heading">
      <h2 id="platform-org-heading">{{ label('مساحات العمل والمؤسسات', 'Workspaces and organizations') }}</h2>
      <p>{{ label('اعرض الاشتراكات وغيّر باقة مؤسسة إداريًا دون تحصيل أو إنشاء دفعة.',
        'Review subscriptions and assign a plan administratively without collecting payment.') }}</p>
      <form class="search" (submit)="search($event, searchBox.value)">
        <label for="platform-org-search">{{ label('اسم المؤسسة أو معرّفها', 'Organization name or slug') }}</label>
        <div class="actions">
          <div class="wb-filter-search search-field">
            <i class="pi pi-search" aria-hidden="true"></i>
            <input id="platform-org-search" #searchBox type="search" maxlength="100" [disabled]="saving()">
          </div>
          <button type="submit" class="btn-secondary" [disabled]="loading() || saving()">{{ label('بحث', 'Search') }}</button>
        </div>
      </form>
      <p *ngIf="loading()" role="status">{{ label('جاري تحميل المؤسسات…', 'Loading organizations…') }}</p>
      <div *ngIf="listError()" role="alert">
        <p>{{ label('تعذر تحميل المؤسسات.', 'Could not load organizations.') }}</p>
        <button type="button" class="btn-secondary" [disabled]="loading() || saving()" (click)="load(page())">{{ label('حاول مرة أخرى', 'Try again') }}</button>
      </div>
      <p *ngIf="!loading() && !listError() && !rows().length">{{ label('لا توجد مؤسسات مطابقة.', 'No matching organizations.') }}</p>
      <p *ngIf="success()" role="status">{{ success() }}</p>
      <ul *ngIf="rows().length" class="organizations">
        <li *ngFor="let org of rows(); trackBy: trackOrganization" class="wb-admin-card">
          <div class="organization-row">
            <div>
              <strong>{{ org.name }}</strong>
              <small *ngIf="typeLabel(org.organizationType) as type">{{ type }}</small>
              <p>{{ label('الباقة الحالية:', 'Current plan:') }} {{ planName(org) }}
                <span *ngIf="org.planVersion"> · {{ label('الإصدار', 'Revision') }} {{ org.planVersion }}</span>
              </p>
              <small *ngIf="statusLabel(effectiveStatus(org)) as status" class="wb-admin-badge" [class.wb-admin-badge-success]="effectiveStatus(org) === 'Active'">{{ status }}<ng-container *ngIf="org.activationSource === 'ComplimentaryManualGrant'"> · {{ label('منح إداري', 'Complimentary grant') }}</ng-container></small>
              <small *ngIf="org.accessEndsAt">{{ label('نهاية الوصول:', 'Access ends:') }} {{ org.accessEndsAt | date:'mediumDate' }}</small>
            </div>
            <button *ngIf="org.planKey !== 'private-beta'" type="button" class="btn-secondary" [disabled]="saving()" [attr.aria-expanded]="selected()?.organizationId === org.organizationId"
              (click)="open(org)">{{ label('تغيير الباقة', 'Change plan') }}</button>
          </div>
          <div *ngIf="org.slug === qaWorkspaceSlug && org.planKey === 'private-beta'">
            <button *ngIf="qaCanRenew" type="button" class="btn-primary qa-renew"
              [disabled]="qaRenewing" (click)="qaRenew.emit(org.slug)">
              {{ qaRenewing ? label('جارٍ التجديد…', 'Renewing…') : label('جدّد ٢٤ ساعة', 'Renew for 24 hours') }}
            </button>
            <p *ngIf="qaRenewStatus" role="status">{{ qaRenewStatus }}</p>
            <p *ngIf="qaRenewError" role="alert">{{ qaRenewError }}</p>
          </div>
          <form *ngIf="selected()?.organizationId === org.organizationId" class="edit"
            (submit)="assign($event, org, selectedPlanId(), reason.value)">
            <label for="platform-org-plan">{{ label('الباقة الجديدة', 'New plan') }}</label>
            <p-dropdown inputId="platform-org-plan" styleClass="wb-toolbar-dropdown plan-dropdown"
              appendTo="body" [options]="planOptions()" optionLabel="label" optionValue="id"
              [ngModel]="selectedPlanId()" (ngModelChange)="selectedPlanId.set($event || '')"
              [ngModelOptions]="{ standalone: true }" [placeholder]="label('اختر باقة', 'Select a plan')"
              [disabled]="saving() || !planOptions().length">
            </p-dropdown>
            <p *ngIf="!planOptions().length">{{ label('لا توجد باقة أخرى جاهزة للتعيين.', 'No other plan is available for assignment.') }}</p>
            <label for="platform-org-reason">{{ label('السبب (يُحفظ في سجل التدقيق)', 'Reason (saved in the audit log)') }}</label>
            <textarea id="platform-org-reason" #reason rows="2" required maxlength="200" [disabled]="saving() || !planOptions().length"></textarea>
            <p>{{ label('التعيين لا ينشئ دفعة أو تجديدًا تلقائيًا. تُراجع حدود الاستخدام قبل الحفظ.',
              'Assignment does not create a payment or automatic renewal. Usage limits are checked before saving.') }}</p>
            <p>{{ label('منح باقة غير مجانية لأول مرة مدته شهر. تغيير المنح الساري لا يمدّد مدته.',
              'A new complimentary paid-tier grant lasts one month. Changing an active grant keeps its end date.') }}</p>
            <p *ngIf="saveError()" role="alert">{{ saveError() }}</p>
            <div class="actions">
              <button class="btn-primary" type="submit" [disabled]="saving() || !selectedPlanId() || !planOptions().length">
                {{ saving() ? label('جاري الحفظ…', 'Saving…') : label('تأكيد التغيير', 'Confirm change') }}
              </button>
              <button type="button" class="btn-secondary" [disabled]="saving()" (click)="selected.set(null)">{{ label('إلغاء', 'Cancel') }}</button>
            </div>
          </form>
        </li>
      </ul>
      <nav class="actions paging" *ngIf="total() > pageSize" [attr.aria-label]="label('صفحات المؤسسات', 'Organization pages')">
        <button type="button" class="btn-secondary" [disabled]="page() === 1 || loading() || saving()" (click)="load(page() - 1)">{{ label('السابق', 'Previous') }}</button>
        <span>{{ label('صفحة', 'Page') }} {{ page() }}</span>
        <button type="button" class="btn-secondary" [disabled]="page() * pageSize >= total() || loading() || saving()" (click)="load(page() + 1)">{{ label('التالي', 'Next') }}</button>
      </nav>
    </section>
  `,
  styles: [`
    h2, .organization-row p { margin: 0; }
    h2 { font-size: 1.1rem; }
    .panel > p, small, .edit p { color: var(--wb-readable-muted, var(--text-secondary)); }
    .search, .edit { display: grid; gap: .55rem; }
    .actions, .organization-row { display: flex; align-items: center; flex-wrap: wrap; gap: .65rem; }
    .organization-row { justify-content: space-between; }
    small { display: block; margin-block: .25rem .45rem; }
    .search-field { flex: 1; min-inline-size: min(16rem, 100%); }
    textarea { box-sizing: border-box; inline-size: 100%; min-block-size: 4.5rem; border: 1px solid var(--wb-border); border-radius: var(--eh-filter-radius); background: var(--bg-base); color: inherit; font: inherit; padding: .55rem .75rem; }
    :host ::ng-deep .plan-dropdown { inline-size: 100%; }
    .organizations { list-style: none; display: grid; gap: .65rem; padding: 0; }
    .organizations > li { overflow-wrap: anywhere; background: var(--bg-base); }
    .edit { margin-block-start: 1rem; border-block-start: 1px solid var(--wb-border); padding-block-start: .85rem; }
    .edit p { margin: .2rem 0; }
    @media (pointer: coarse) { button { min-block-size: 44px; } }
  `]
})
export class PlatformOrganizationsComponent implements OnInit {
  private readonly arabicValue = signal(false);
  private readonly catalog = signal<readonly PlatformPlanSummary[]>([]);
  @Input({ required: true }) set arabic(value: boolean) { this.arabicValue.set(value); }
  @Input({ required: true }) set plans(value: readonly PlatformPlanSummary[]) { this.catalog.set(value); }
  @Input() qaWorkspaceSlug: string | null = null;
  @Input() qaCanRenew = false;
  @Input() qaRenewing = false;
  @Input() qaRenewStatus = '';
  @Input() qaRenewError: string | null = null;
  @Output() readonly qaRenew = new EventEmitter<string>();

  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly url = environment.apiUrl + '/platform/organizations';
  private query = '';
  protected readonly pageSize = 25;
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly rows = signal<OrganizationSummary[]>([]);
  protected readonly loading = signal(false);
  protected readonly listError = signal(false);
  protected readonly saving = signal(false);
  protected readonly selectedPlanId = signal('');
  protected readonly selected = signal<OrganizationSummary | null>(null);
  protected readonly success = signal('');
  protected readonly saveError = signal('');

  ngOnInit(): void { this.load(1); }

  protected label(ar: string, en: string): string { return this.arabicValue() ? ar : en; }
  protected trackOrganization(_: number, org: OrganizationSummary): string { return org.organizationId; }
  protected typeLabel(type: string): string {
    if (type === 'Personal') return this.label('مساحة شخصية', 'Personal workspace');
    if (type === 'Shared') return this.label('مؤسسة مشتركة', 'Shared organization');
    return '';
  }
  refresh(): void { this.load(this.page()); }

  protected effectiveStatus(org: OrganizationSummary): string | null {
    if ((org.subscriptionStatus === 'Active' || org.subscriptionStatus === 'Trialing') &&
        org.accessEndsAt && Date.parse(org.accessEndsAt) <= Date.now()) return 'Expired';
    return org.subscriptionStatus;
  }

  protected statusLabel(status: string | null): string {
    switch (status) {
      case 'Expired': return this.label('منتهية', 'Expired');
      case 'Active': return this.label('نشط', 'Active');
      case 'Trialing': return this.label('تجربة', 'Trial');
      case 'PastDue': return this.label('متأخر', 'Past due');
      case 'Suspended': return this.label('موقوف', 'Suspended');
      case 'Canceled': return this.label('ملغي', 'Canceled');
      default: return '';
    }
  }
  protected planName(org: OrganizationSummary): string {
    return (this.arabicValue() ? org.planNameAr : org.planNameEn) || this.label('غير معيّنة', 'Not assigned');
  }
  protected alternatives(org: OrganizationSummary): PlatformPlanSummary[] {
    return groupPlatformPlanRevisions(this.catalog())
      .flatMap(group => group.current && group.current.code !== 'private-beta' && group.current.id !== org.planRevisionId ? [group.current] : []);
  }

  // Keep the overlay's option nodes mounted between pointer down and click.
  protected readonly planOptions = computed(() => {
    const org = this.selected();
    return org ? this.alternatives(org).map(plan => ({
      id: plan.id, label: (this.arabicValue() ? plan.nameAr : plan.nameEn) + ' · ' + this.label('الإصدار', 'Revision') + ' ' + plan.version
    })) : [];
  });

  protected search(event: Event, value: string): void {
    event.preventDefault();
    if (this.loading() || this.saving()) return;
    this.query = value.trim();
    this.load(1);
  }

  protected load(page: number): void {
    if (this.loading() || this.saving()) return;
    this.selected.set(null);
    this.success.set('');
    this.loading.set(true);
    this.listError.set(false);
    const params = new HttpParams().set('search', this.query).set('page', page).set('pageSize', this.pageSize);
    this.http.get<ApiResponse<OrganizationPage>>(this.url, { params })
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          const data = result.data;
          if (!result.success || !data || !Array.isArray(data.items)) {
            this.listError.set(true); this.rows.set([]); this.total.set(0); return;
          }
          this.rows.set(data.items); this.total.set(data.totalCount); this.page.set(data.page);
        },
        error: () => { this.listError.set(true); this.rows.set([]); this.total.set(0); }
      });
  }

  protected open(org: OrganizationSummary): void {
    this.success.set(''); this.saveError.set(''); this.selectedPlanId.set('');
    this.selected.set(this.selected()?.organizationId === org.organizationId ? null : org);
  }

  protected assign(event: Event, org: OrganizationSummary, planRevisionId: string, value: string): void {
    event.preventDefault();
    if (this.saving() || this.selected()?.organizationId !== org.organizationId) return;
    const reason = value.trim();
    if (!reason || reason.length > 200 || !this.alternatives(org).some(plan => plan.id === planRevisionId)) {
      this.saveError.set(this.label('اختر باقة وأدخل سببًا صحيحًا.', 'Select a plan and enter a valid reason.'));
      return;
    }
    this.saveError.set(''); this.saving.set(true);
    this.http.post<ApiResponse<OrganizationSummary>>(this.url + '/' + encodeURIComponent(org.organizationId) + '/subscription-plan',
      { planRevisionId, reason, expectedSubscriptionRowVersion: org.subscriptionRowVersion })
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving.set(false)))
      .subscribe({
        next: result => {
          if (!result.success || !result.data) {
            this.saveError.set(this.label('لم يُحفظ التغيير.', 'The change was not saved.'));
            return;
          }
          const updated = result.data;
          this.rows.update(rows => rows.map(row => row.organizationId === org.organizationId ? updated : row));
          this.selected.set(null);
          this.success.set(this.label('تم تغيير الباقة دون تحصيل.', 'Plan changed without collecting payment.'));
        },
        error: (error: HttpErrorResponse) => {
          this.saveError.set(error.status === 409
            ? this.label('لم يتم التغيير. حدّث القائمة وراجع حدود الباقة وحالة الاشتراك.', 'No change was made. Refresh the list and review plan limits and subscription status.')
            : this.label('تعذّر تأكيد حفظ التغيير. حدّث القائمة قبل إعادة المحاولة.', 'Could not confirm the change. Refresh the list before retrying.'));
        }
      });
  }
}
