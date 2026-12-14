import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { OrganizationContextService } from '../core/services/organization-context.service';
import { LangService } from '../core/services/lang.service';
import { ThemeService } from '../core/services/theme.service';
import { isWorkbenchItemAvailable, workbenchNavigation, WorkbenchNavItem } from '../core/authorization/workbench-navigation';
import { NotificationBellComponent } from '../shared/components/notification-bell/notification-bell.component';
import { OrganizationSwitcherComponent } from '../shared/components/organization-switcher/organization-switcher.component';
import { TranslatePipe } from '../core/pipes/translate.pipe';
import { NotificationService } from '../core/services/notification.service';
import { OnboardingTourService } from '../core/services/onboarding-tour.service';
import { WelcomeDialogComponent } from './welcome-dialog.component';
import { OnboardingTourComponent } from './onboarding-tour/onboarding-tour.component';
import { SideDrawerComponent } from '../shared/components/side-drawer/side-drawer.component';

@Component({
  selector: 'app-workbench-shell',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    NotificationBellComponent,
    OnboardingTourComponent,
    WelcomeDialogComponent,
    SideDrawerComponent,
    OrganizationSwitcherComponent,
    TranslatePipe
  ],
  templateUrl: './workbench-shell.component.html',
  styleUrls: ['./workbench-shell.component.scss']
})
export class WorkbenchShellComponent implements OnInit {
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  readonly organization = inject(OrganizationContextService);
  readonly lang = inject(LangService);
  readonly theme = inject(ThemeService);
  private readonly notificationService = inject(NotificationService);
  readonly navigation = workbenchNavigation;
  readonly tour = inject(OnboardingTourService);
  readonly mobileNavOpen = signal(false);
  readonly helpOpen = signal(false);
  readonly helpBusy = signal(false);
  readonly helpNotice = signal<'setupTour.helpTourUnavailable' | 'setupTour.helpTourComplete' | null>(null);
  private helpAttempt = 0;
  readonly helpSteps = [
    { permission: 'teams.view', route: '/workbench/teams', label: 'workbench.nav.teams', hint: 'setupTour.helpTeams' },
    { permission: 'systems.view', route: '/workbench/systems', label: 'workbench.nav.systems', hint: 'setupTour.helpSystems' },
    { permission: 'environments.view', route: '/workbench/environments', label: 'workbench.nav.environments', hint: 'setupTour.helpEnvironments' },
    { permission: 'endpoints.view', route: '/workbench/endpoints', label: 'workbench.nav.endpoints', hint: 'setupTour.helpEndpoints' }
  ];
  readonly trackRevision = (_index: number, revision: number): number => revision;

  ngOnInit(): void {
    this.notificationService.init(false);
  }

  canVisit(item: WorkbenchNavItem): boolean {
    return this.organization.ready() &&
      isWorkbenchItemAvailable(item, key => this.organization.hasPermission(key), this.organization.canMutate());
  }

  isOrganizationOptionalRoute(): boolean {
    return this.router.url.split('?')[0] === '/workbench/profile';
  }

  openHelp(): void {
    this.closeMobileNav();
    this.helpNotice.set(null);
    this.helpOpen.set(true);
  }

  closeHelp(): void {
    this.helpAttempt++;
    if (this.helpBusy()) this.tour.cancelPendingWelcome();
    this.helpBusy.set(false);
    this.helpOpen.set(false);
  }

  async startHelpTour(): Promise<void> {
    const active = this.organization.activeOrganizationId();
    if (!active || !this.helpOpen() || this.helpBusy()) return;
    this.helpNotice.set(null);
    this.helpBusy.set(true);
    const attempt = ++this.helpAttempt;
    const result = await this.tour.offerWelcome(active, true);
    if (attempt !== this.helpAttempt || !this.helpOpen()) return;
    this.helpBusy.set(false);
    if (this.tour.welcomePrompt()) this.closeHelp();
    else this.helpNotice.set(result === 'complete' ? 'setupTour.helpTourComplete' : 'setupTour.helpTourUnavailable');
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }
}
