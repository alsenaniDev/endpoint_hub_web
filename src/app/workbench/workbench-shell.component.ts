import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { organizationOwnerRoleId } from '../core/models/organization';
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
import { OnboardingTourComponent } from './onboarding-tour/onboarding-tour.component';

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
  readonly ownerRoleId = organizationOwnerRoleId;
  readonly mobileNavOpen = signal(false);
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

  isSetupVisit(): boolean {
    if (!this.organization.canMutate() || this.organization.membership()?.role.id !== organizationOwnerRoleId) return false;
    const url = this.router.parseUrl(this.router.url);
    const workbenchPage = url.root.children['primary']?.segments[1]?.path;
    return url.queryParamMap.get('from') === 'setup' &&
      ['teams', 'systems', 'environments', 'endpoints'].some(page => page === workbenchPage);
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }
}
