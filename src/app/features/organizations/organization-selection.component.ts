import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { SubscriptionUsage } from '../../core/models/models';
import { organizationOwnerRoleId } from '../../core/models/organization';
import { ApiService } from '../../core/services/api.service';
import { OnboardingTourService } from '../../core/services/onboarding-tour.service';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { TranslatePipe } from '../../core/pipes/translate.pipe';

function parseSubscriptionTime(value: string): number {
  // SQL-backed UTC timestamps may arrive without an explicit zone.
  return Date.parse(/(?:z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : value + 'Z');
}

@Component({
  selector: 'app-organization-selection',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './organization-selection.component.html',
  styleUrls: ['./organization-selection.component.scss']
})
export class OrganizationSelectionComponent {
  readonly context = inject(OrganizationContextService);
  readonly auth = inject(AuthService);
  readonly account = this.auth.currentUser;
  private readonly router = inject(Router);
  readonly isSetupPage = inject(ActivatedRoute).snapshot.data['setupPage'] === true;
  private readonly api = inject(ApiService);
  private readonly tour = inject(OnboardingTourService);
  private readonly setupUsage = signal<{ organizationId: string; usage: SubscriptionUsage } | null>(null);
  readonly setupSteps = [
    { key: 'team', count: 'teams', route: '/workbench/teams', action: 'teams' },
    { key: 'system', count: 'systems', route: '/workbench/systems', action: 'systems' },
    { key: 'environment', count: 'environments', route: '/workbench/environments', action: 'environments' },
    { key: 'endpoint', count: 'endpoints', route: '/workbench/environments', action: 'environments' }
  ] as const;
  private readonly setupCandidate = computed(() => {
    if (!this.context.canMutate() || this.context.membership()?.role.id !== organizationOwnerRoleId ||
        !['teams.view', 'teams.manage', 'systems.view', 'systems.manage',
          'environments.view', 'environments.manage', 'endpoints.view'].every(permission => this.context.hasPermission(permission))) return null;
    return this.context.activeOrganizationId();
  });
  private readonly setupScope = computed(() => this.isSetupPage ? this.setupCandidate() : null);
  readonly setup = computed(() => {
    const snapshot = this.setupUsage();
    if (!snapshot || snapshot.organizationId !== this.setupScope()) return null;
    const index = this.setupSteps.findIndex(step => snapshot.usage[step.count] === 0);
    const next = index === -1 ? this.setupSteps.length : index;
    const step = this.setupSteps[index];
    return {
      next,
      route: step?.route ?? '/workbench/endpoints',
      action: step?.action ?? 'catalog',
      hint: step ? step.key + 'Hint' : 'browseHint'
    };
  });
  readonly search = signal('');
  readonly selectingId = signal<string | null>(null);
  readonly filteredOrganizations = computed(() => {
    const search = this.search().trim().toLocaleLowerCase();
    return this.context.organizations().filter(organization => !search ||
      `${organization.name} ${organization.type}`.toLocaleLowerCase().includes(search));
  });

  constructor() {
    effect(onCleanup => {
      const organizationId = this.setupScope();
      this.setupUsage.set(null);
      if (!organizationId) return;
      const sub = this.api.getCurrentSubscription().pipe(
        switchMap(response => {
          const plan = response.success ? response.data : null;
          // This revision defines the bundled Free journey; don't offer it on other plans.
          const supportsSetup = plan && plan.organizationId === organizationId && plan.planCode.toLowerCase() === 'free' &&
            plan.planVersion === 3 && ['active', '2'].includes(String(plan.status).toLowerCase()) &&
            parseSubscriptionTime(plan.startsAt) <= Date.now() &&
            (!plan.accessEndsAt || parseSubscriptionTime(plan.accessEndsAt) > Date.now());
          return supportsSetup ? this.api.getCurrentSubscriptionUsage() : of(null);
        }),
        catchError(() => of(null))
      ).subscribe(response => {
        if (this.setupScope() !== organizationId) return;
        const usage = response?.success ? response.data : null;
        if (usage && this.setupSteps.every(step => Number.isSafeInteger(usage[step.count]) && usage[step.count] >= 0)) {
          this.setupUsage.set({ organizationId, usage });
          if (this.tour.takeAutoStart(organizationId)) {
            const index = this.setup()?.next ?? this.setupSteps.length;
            if (!this.tour.start(index)) {
              this.tour.markSeen(organizationId);
              void this.enterWorkspace();
            }
          }
        } else {
          void this.enterWorkspace();
        }
      });
      onCleanup(() => sub.unsubscribe());
    }, { allowSignalWrites: true });
  }

  async selectOrganization(id: string): Promise<void> {
    if (this.context.loading() || this.selectingId()) return;
    this.selectingId.set(id);
    try {
      await this.context.selectOrganization(id);
    } finally {
      this.selectingId.set(null);
    }
  }

  async openOrganization(id: string): Promise<void> {
    if (this.context.loading() || this.selectingId()) return;
    this.selectingId.set(id);
    try {
      const selected = await this.context.selectOrganization(id);
      if (selected && this.context.ready()) {
        await this.continueToWorkspace();
      }
    } finally {
      this.selectingId.set(null);
    }
  }

  async continueToWorkspace(): Promise<void> {
    if (!this.context.ready()) return;
    const organizationId = this.setupCandidate();
    if (organizationId && this.tour.canAutoStart(organizationId)) {
      this.tour.arm(organizationId);
      await this.router.navigateByUrl('/start/setup');
    } else {
      await this.enterWorkspace();
    }
  }

  startTour(): void {
    const step = this.setup()?.next;
    if (step !== undefined) this.tour.start(step);
  }

  async enterWorkspace(): Promise<void> {
    if (this.context.ready()) await this.router.navigateByUrl(this.context.landingPath());
  }

  async reload(): Promise<void> {
    const user = this.account();
    if (user && !this.context.loading()) await this.context.initialize(user.userId, true);
  }

  signOut(): void {
    this.auth.logout();
  }
}
