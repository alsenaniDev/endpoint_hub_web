import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { TranslatePipe } from '../../core/pipes/translate.pipe';
import { LangService } from '../../core/services/lang.service';
import { OrganizationSubscription, SubscriptionUsage } from '../../core/models/models';

@Component({
  selector: 'app-subscription-dashboard', standalone: true, imports: [CommonModule, TranslatePipe],
  templateUrl: './subscription-dashboard.component.html', styleUrls: ['./subscription-dashboard.component.scss']
})
export class SubscriptionDashboardComponent implements OnInit {
  private readonly api = inject(ApiService); readonly lang = inject(LangService);
  readonly subscription = signal<OrganizationSubscription | null>(null);
  readonly usage = signal<SubscriptionUsage | null>(null);
  readonly loading = signal(true); readonly error = signal('');
  get ar(): boolean { return this.lang.lang() === 'ar'; }
  ngOnInit(): void {
    this.api.getCurrentSubscription().subscribe({ next: r => { if (r.success) this.subscription.set(r.data ?? null); else this.error.set(r.message ?? 'Unable to load subscription.'); this.finish(); }, error: error => { this.error.set(error?.status === 403 ? 'org.forbidden' : 'subscriptionWorkspace.error'); this.finish(); } });
    this.api.getCurrentSubscriptionUsage().subscribe({ next: r => { if (r.success && r.data) this.usage.set(r.data); }, error: () => undefined });
  }
  readonly metrics = ['members', 'teams', 'systems', 'environments', 'endpoints', 'scheduledJobs'] as const;
  private finish(): void { this.loading.set(false); }
  statusKey(): string {
    const sub = this.subscription();
    const value = String(sub?.status ?? '').toLowerCase();
    if (value === '5' || value === 'canceled') return 'subscriptionWorkspace.cancelled';
    if (value === '2' || value === 'active') {
      return sub?.accessEndsAt && Date.parse(sub.accessEndsAt) <= Date.now()
        ? 'subscriptionWorkspace.expired' : 'subscriptionWorkspace.active';
    }
    return 'subscriptionWorkspace.restricted';
  }
}
