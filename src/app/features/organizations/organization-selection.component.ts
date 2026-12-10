import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { OnboardingTourService } from '../../core/services/onboarding-tour.service';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { DisplayPreferencesComponent } from '../../shared/components/display-preferences/display-preferences.component';
import { TranslatePipe } from '../../core/pipes/translate.pipe';

@Component({
  selector: 'app-organization-selection',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe, DisplayPreferencesComponent],
  templateUrl: './organization-selection.component.html',
  styleUrls: ['./organization-selection.component.scss']
})
export class OrganizationSelectionComponent implements OnInit {
  readonly context = inject(OrganizationContextService);
  readonly auth = inject(AuthService);
  readonly account = this.auth.currentUser;
  private readonly router = inject(Router);
  private readonly tour = inject(OnboardingTourService);
  readonly search = signal('');
  readonly selectingId = signal<string | null>(null);
  readonly loadingOrganizations = computed(() => this.context.loading() && !this.context.organizations().length);
  readonly pendingOrganizationId = computed(() => this.selectingId() ??
    (this.context.loading() ? this.context.activeOrganizationId() : null));
  readonly filteredOrganizations = computed(() => {
    const search = this.search().trim().toLocaleLowerCase();
    return this.context.organizations().filter(organization => !search ||
      `${organization.name} ${organization.type}`.toLocaleLowerCase().includes(search));
  });

  ngOnInit(): void {
    const user = this.account();
    if (user) void this.context.initializePicker(user.userId);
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
    const organizationId = this.context.activeOrganizationId();
    const entered = await this.router.navigateByUrl(this.context.landingPath());
    if (entered && organizationId) void this.tour.offerWelcome(organizationId);
  }

  async reload(): Promise<void> {
    const user = this.account();
    if (user && !this.context.loading()) await this.context.initializePicker(user.userId, true);
  }

  signOut(): void {
    this.auth.logout();
  }
}
