import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { LangService } from '../../core/services/lang.service';
import { OrganizationSubscription, SubscriptionUsage } from '../../core/models/models';

@Component({
  selector: 'app-subscription-dashboard', standalone: true, imports: [CommonModule],
  templateUrl: './subscription-dashboard.component.html', styleUrls: ['./subscription-dashboard.component.scss']
})
export class SubscriptionDashboardComponent implements OnInit {
  private readonly api = inject(ApiService); readonly lang = inject(LangService);
  readonly subscription = signal<OrganizationSubscription | null>(null);
  readonly usage = signal<SubscriptionUsage | null>(null);
  readonly loading = signal(true); readonly error = signal('');
  get ar(): boolean { return this.lang.lang() === 'ar'; }
  ngOnInit(): void {
    this.api.getCurrentSubscription().subscribe({ next: r => { if (r.success) this.subscription.set(r.data ?? null); else this.error.set(r.message ?? 'Unable to load subscription.'); this.finish(); }, error: () => { this.error.set('Unable to load subscription.'); this.finish(); } });
    this.api.getCurrentSubscriptionUsage().subscribe({ next: r => { if (r.success && r.data) this.usage.set(r.data); }, error: () => undefined });
  }
  private finish(): void { this.loading.set(false); }
  status(): string { const value = this.subscription()?.status; return value === 2 ? (this.ar ? 'نشط' : 'Active') : value === 5 ? (this.ar ? 'ملغى' : 'Cancelled') : (this.ar ? 'مقيّد' : 'Restricted'); }
}
