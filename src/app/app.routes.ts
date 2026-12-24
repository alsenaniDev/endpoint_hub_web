import { Routes } from '@angular/router';
import { MANUAL_CONTRACT_COMPARISON_ENABLED } from './features/governance/contract-comparison/manual-contract-comparison.feature';
import { authGuard } from './core/guards/auth.guard';
import { ShellComponent } from './layout/shell/shell.component';
import { organizationGuard } from './core/guards/organization.guard';
import { managementPermissions } from './core/authorization/organization-navigation';
import { WorkbenchShellComponent } from './workbench/workbench-shell.component';
import { WorkbenchLandingComponent } from './workbench/workbench-landing.component';

export const routes: Routes = [
    {
        path: 'platform',
        canActivate: [authGuard],
        loadComponent: () => import('./features/platform/platform-console.component').then(m => m.PlatformConsoleComponent)
    },
    {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./features/public-landing/public-landing.component').then(m => m.PublicLandingComponent)
    },
    {
        path: 'login',
        loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent)
    },
    {
        path: 'access-denied',
        canActivate: [authGuard],
        canActivateChild: [organizationGuard],
        children: [{
            path: '',
            data: { organizationOptional: true },
            loadComponent: () => import('./features/organizations/access-denied.component').then(m => m.AccessDeniedComponent)
        }]
    },
    {
        path: 'workbench',
        component: WorkbenchShellComponent,
        canActivate: [authGuard],
        canActivateChild: [organizationGuard],
        children: [
            { path: '', pathMatch: 'full', component: WorkbenchLandingComponent },
            {
                path: 'manage',
                data: { anyPermissions: managementPermissions, effect: 'Mutation' },
                loadComponent: () => import('./features/management/management.component').then(m => m.ManagementComponent)
            },
            {
                path: 'overview',
                data: { permission: 'endpoints.view', dashboard: true },
                loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent)
            },
            {
                path: 'teams',
                data: { permission: 'teams.view' },
                loadComponent: () => import('./features/teams/teams.component').then(m => m.TeamsComponent)
            },
            {
                path: 'systems',
                data: { permission: 'systems.view' },
                loadComponent: () => import('./features/systems/systems.component').then(m => m.SystemsComponent)
            },
            {
                path: 'environments',
                data: { permission: 'environments.view' },
                loadComponent: () => import('./features/environments/environments.component').then(m => m.EnvironmentsComponent)
            },
            {
                path: 'endpoints',
                data: { permission: 'endpoints.view' },
                loadComponent: () => import('./features/endpoints/endpoint-list/endpoint-list.component').then(m => m.EndpointListComponent)
            },
            {
                path: 'endpoints/:id',
                data: { permission: 'endpoints.view' },
                loadComponent: () => import('./features/endpoints/endpoint-detail/endpoint-detail.component').then(m => m.EndpointDetailComponent)
            },
            {
                path: 'endpoints/:id/run',
                data: { permission: 'endpoints.run' },
                loadComponent: () => import('./features/endpoints/endpoint-runner/endpoint-runner.component').then(m => m.EndpointRunnerComponent)
            },
            {
                path: 'endpoints/:id/history',
                data: { permission: 'endpoints.view', effect: 'CredentialAccess' },
                loadComponent: () => import('./features/endpoints/change-history/change-history.component').then(m => m.ChangeHistoryComponent)
            },
            {
                path: 'endpoints/:id/code',
                data: { permission: 'endpoints.view', effect: 'CredentialAccess' },
                loadComponent: () => import('./features/endpoints/code-generator/code-generator.component').then(m => m.CodeGeneratorComponent)
            },
            {
                path: 'swagger',
                data: { permission: 'swaggersync.view' },
                loadComponent: () => import('./features/swagger-sync/swagger-sync.component').then(m => m.SwaggerSyncComponent)
            },
            {
                path: 'mock-environments',
                data: { permission: 'mock.view' },
                loadComponent: () => import('./features/mock-environments/mock-environments.component').then(m => m.MockEnvironmentsComponent)
            },
            {
                path: 'auth-profiles',
                data: { permission: 'authprofiles.view' },
                loadComponent: () => import('./features/auth-profiles/auth-profiles.component').then(m => m.AuthProfilesComponent)
            },
            {
                path: 'profile',
                data: { organizationOptional: true },
                loadComponent: () => import('./features/profile/profile.component').then(m => m.ProfileComponent)
            },
            {
                path: 'settings/members',
                data: { organizationOptional: true },
                loadComponent: () => import('./features/organizations/organizations.component').then(m => m.OrganizationsComponent)
            },
            {
                path: 'settings/subscription',
                data: { organizationOptional: false, subscriptionAccess: true },
                loadComponent: () => import('./features/subscriptions/subscription-dashboard.component').then(m => m.SubscriptionDashboardComponent)
            },
            {
                path: 'settings/management',
                data: { anyPermissions: managementPermissions, effect: 'Mutation' },
                loadComponent: () => import('./features/management/management.component').then(m => m.ManagementComponent)
            },
            {
                path: 'notifications',
                loadComponent: () => import('./features/notifications/notification-workspace.component').then(m => m.NotificationWorkspaceComponent)
            },
            {
                path: 'governance',
                data: { permission: 'governance.view' },
                loadComponent: () => import('./features/governance/governance-standards/governance-standards.component').then(m => m.GovernanceStandardsComponent)
            },
            {
                path: 'governance/library',
                data: { permission: 'governance.manage', effect: 'Mutation', governanceSection: 'library' },
                loadComponent: () => import('./features/governance/governance-standards/governance-standards.component').then(m => m.GovernanceStandardsComponent)
            },
            {
                path: 'governance/comparison',
                ...(MANUAL_CONTRACT_COMPARISON_ENABLED ? {
                    data: { permission: 'governance.view', nonStructuralOnly: true },
                    loadComponent: () => import('./features/governance/contract-comparison/contract-comparison.component').then(m => m.ContractComparisonComponent)
                } : { redirectTo: 'governance', pathMatch: 'full' as const })
            },
            {
                path: 'governance/evidence',
                data: { permission: 'governance.view', governanceSection: 'evidence' },
                loadComponent: () => import('./features/governance/governance-standards/governance-standards.component').then(m => m.GovernanceStandardsComponent)
            },
            {
                path: 'governance/standards/:id',
                data: { permission: 'governance.view' },
                loadComponent: () => import('./features/governance/governance-detail/governance-detail.component').then(m => m.GovernanceDetailComponent)
            },
            {
                path: 'governance/runs/:runId/report',
                data: { permission: 'governance.view' },
                loadComponent: () => import('./features/governance/compliance-report/compliance-report.component').then(m => m.ComplianceReportComponent)
            },
            {
                path: 'governance/validate',
                data: { permission: 'governance.run' },
                loadComponent: () => import('./features/governance/validation-runner/validation-runner.component').then(m => m.ValidationRunnerComponent)
            },
            { path: '**', redirectTo: '/workbench' }
        ]
    },
    { path: 'organizations', redirectTo: '/workbench/settings/members', pathMatch: 'full' },
    {
        path: 'invitations/accept',
        data: { organizationOptional: true },
        loadComponent: () => import('./features/organizations/invitation-accept.component').then(m => m.InvitationAcceptComponent)
    },
    // Backward-compatible URLs now open the new Workbench screens instead of the legacy shell.
    { path: 'management', redirectTo: '/workbench/settings/management', pathMatch: 'full' },
    { path: 'dashboard', redirectTo: '/workbench/overview', pathMatch: 'full' },
    { path: 'teams', redirectTo: '/workbench/teams', pathMatch: 'full' },
    { path: 'systems', redirectTo: '/workbench/systems', pathMatch: 'full' },
    { path: 'environments', redirectTo: '/workbench/environments', pathMatch: 'full' },
    { path: 'endpoints/:id/run', redirectTo: '/workbench/endpoints/:id/run', pathMatch: 'full' },
    { path: 'endpoints/:id/history', redirectTo: '/workbench/endpoints/:id/history', pathMatch: 'full' },
    { path: 'endpoints/:id/code', redirectTo: '/workbench/endpoints/:id/code', pathMatch: 'full' },
    { path: 'endpoints/:id', redirectTo: '/workbench/endpoints/:id', pathMatch: 'full' },
    { path: 'endpoints', redirectTo: '/workbench/endpoints', pathMatch: 'full' },
    { path: 'swagger-sync', redirectTo: '/workbench/swagger', pathMatch: 'full' },
    { path: 'auth-profiles', redirectTo: '/workbench/auth-profiles', pathMatch: 'full' },
    { path: 'profile', redirectTo: '/workbench/profile', pathMatch: 'full' },
    { path: 'embedded-test', redirectTo: '/workbench/endpoints', pathMatch: 'full' },
    { path: 'governance/standards/:id', redirectTo: '/workbench/governance/standards/:id', pathMatch: 'full' },
    { path: 'governance/runs/:runId/report', redirectTo: '/workbench/governance/runs/:runId/report', pathMatch: 'full' },
    { path: 'governance/validate', redirectTo: '/workbench/governance/validate', pathMatch: 'full' },
    { path: 'governance', redirectTo: '/workbench/governance', pathMatch: 'full' },
    { path: 'notifications', redirectTo: '/workbench/notifications', pathMatch: 'full' },

    {
        path: '',
        component: ShellComponent,
        canActivate: [authGuard],
        canActivateChild: [organizationGuard],
        children: [
            {
                path: 'organizations', data: { organizationOptional: true },
                loadComponent: () => import('./features/organizations/organizations.component').then(m => m.OrganizationsComponent)
            },
            { path: '', redirectTo: 'start', pathMatch: 'full' },
            { path: 'start/setup', redirectTo: 'start', pathMatch: 'full' },
            {
                path: 'start', data: { organizationOptional: true, organizationPicker: true },
                loadComponent: () => import('./features/organizations/organization-selection.component').then(m => m.OrganizationSelectionComponent)
            },
            {
                path: 'management', data: { anyPermissions: managementPermissions, effect: 'Mutation' },
                loadComponent: () => import('./features/management/management.component').then(m => m.ManagementComponent)
            },
            {
                path: 'dashboard',
                data: { permission: 'endpoints.view', dashboard: true },
                loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent)
            },
            {
                path: 'teams',
                data: { permission: 'teams.view' },
                loadComponent: () => import('./features/teams/teams.component').then(m => m.TeamsComponent)
            },
            {
                path: 'systems',
                data: { permission: 'systems.view' },
                loadComponent: () => import('./features/systems/systems.component').then(m => m.SystemsComponent)
            },
            {
                path: 'environments',
                data: { permission: 'environments.view' },
                loadComponent: () => import('./features/environments/environments.component').then(m => m.EnvironmentsComponent)
            },
            {
                path: 'endpoints',
                data: { permission: 'endpoints.view' },
                loadComponent: () => import('./features/endpoints/endpoint-list/endpoint-list.component').then(m => m.EndpointListComponent)
            },
            {
                path: 'endpoints/:id',
                data: { permission: 'endpoints.view' },
                loadComponent: () => import('./features/endpoints/endpoint-detail/endpoint-detail.component').then(m => m.EndpointDetailComponent)
            },
            {
                path: 'endpoints/:id/run',
                data: { permission: 'endpoints.run' },
                loadComponent: () => import('./features/endpoints/endpoint-runner/endpoint-runner.component').then(m => m.EndpointRunnerComponent)
            },
            {
                path: 'endpoints/:id/history',
                data: { permission: 'endpoints.view', effect: 'CredentialAccess' },
                loadComponent: () => import('./features/endpoints/change-history/change-history.component').then(m => m.ChangeHistoryComponent)
            },
            {
                path: 'endpoints/:id/code',
                data: { permission: 'endpoints.view', effect: 'CredentialAccess' },
                loadComponent: () => import('./features/endpoints/code-generator/code-generator.component').then(m => m.CodeGeneratorComponent)
            },
            {
                path: 'auth-profiles',
                data: { permission: 'authprofiles.view' },
                loadComponent: () => import('./features/auth-profiles/auth-profiles.component').then(m => m.AuthProfilesComponent)
            },
            {
                path: 'swagger-sync',
                data: { permission: 'swaggersync.view' },
                loadComponent: () => import('./features/swagger-sync/swagger-sync.component').then(m => m.SwaggerSyncComponent)
            },
            {
                path: 'users',
                data: { organizationOptional: true, permission: 'users.manage' },
                loadComponent: () => import('./features/users/users.component').then(m => m.UsersComponent)
            },
            {
                path: 'governance',
                data: { permission: 'governance.view' },
                loadComponent: () => import('./features/governance/governance-standards/governance-standards.component').then(m => m.GovernanceStandardsComponent)
            },
            {
                path: 'governance/standards/:id',
                data: { permission: 'governance.view' },
                loadComponent: () => import('./features/governance/governance-detail/governance-detail.component').then(m => m.GovernanceDetailComponent)
            },
            {
                path: 'governance/runs/:runId/report',
                data: { permission: 'governance.view' },
                loadComponent: () => import('./features/governance/compliance-report/compliance-report.component').then(m => m.ComplianceReportComponent)
            },
            {
                path: 'governance/validate',
                data: { permission: 'governance.run' },
                loadComponent: () => import('./features/governance/validation-runner/validation-runner.component').then(m => m.ValidationRunnerComponent)
            }
        ]
    },
    { path: '**', redirectTo: '/start' }
];
