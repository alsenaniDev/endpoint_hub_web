import { Component, computed, ElementRef, HostListener, inject, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslateService } from '../../../core/services/translate.service';
import { workbenchLandingRoute } from '../../../core/authorization/workbench-navigation';
import { Dropdown, DropdownModule } from 'primeng/dropdown';

@Component({
  selector: 'app-organization-switcher',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, DropdownModule],
  template: `
    <div class="switcher">
      <span>{{ 'org.active' | t }}</span>
      <p-dropdown class="organization-select" [options]="organizationOptions()" optionLabel="label" optionValue="id"
        [ngModel]="context.activeOrganizationId() ?? ''" (ngModelChange)="switchOrganization($event)" [disabled]="context.loading()"
        [ariaLabel]="('org.active' | t) + ': ' + selectedOrganizationName"
        [attr.title]="selectedOrganizationName" [placeholder]="'org.select' | t"
        [panelStyle]="{ maxWidth: 'calc(100vw - 24px)' }" panelStyleClass="organization-switcher-panel" appendTo="body">
        <ng-template pTemplate="selectedItem" let-option>
          <bdi class="organization-selected-name" dir="auto">{{ selectedOrganizationName || ('org.select' | t) }}</bdi>
        </ng-template>
        <ng-template pTemplate="item" let-option>
          <span class="organization-option">
            <bdi class="organization-option-name" dir="auto">{{ option.label ?? (('access.restrictedOrganization' | t) + ' ' + option.restrictedIndex) }}</bdi>
            <small *ngIf="option.typeKey" class="organization-option-type">{{ option.typeKey | t }}</small>
          </span>
        </ng-template>
      </p-dropdown>
    </div>
    <span class="membership-role" *ngIf="context.activeOrganization()?.membership?.role?.name as roleName" [attr.title]="'org.myRole' | t">
      <i class="pi pi-shield" aria-hidden="true"></i>
      {{ roleName }}
    </span>
    <a class="settings-link" [routerLink]="settingsRoute" [attr.aria-label]="'org.settings' | t">
      <i class="pi pi-cog" aria-hidden="true"></i><span>{{ 'org.settings' | t }}</span>
    </a>
  `,
  styles: [`
    :host { display:flex; min-width:0; flex:1; align-items:center; flex-wrap:nowrap; gap:.75rem; }
    .switcher { display:flex; min-width:0; flex:1; align-items:center; gap:.5rem; }
    .organization-select { display:block; min-width:0; max-width:100%; width:clamp(8rem,18vw,20rem); }
    :host ::ng-deep .organization-select .p-dropdown { width:100%; min-width:0; border:1px solid var(--wb-border); border-radius:5px; background:var(--wb-surface); color:var(--wb-ink); box-shadow:none; }
    :host ::ng-deep .organization-select .p-dropdown-label { min-width:0; overflow:hidden; padding:.5rem .65rem; font-size:12px; }
    .organization-selected-name { display:block; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:start; }
    .organization-option { display:flex; min-width:0; align-items:baseline; gap:.5rem; font-size:13px; white-space:normal; }
    .organization-option-name { min-width:0; overflow-wrap:anywhere; }
    .organization-option-type { color:var(--text-secondary); background:var(--bg-hover2); border-radius:99px; padding:.1rem .45rem; white-space:nowrap; }
    :host ::ng-deep .organization-select .p-dropdown-trigger { width:2rem; color:var(--wb-muted); }
    :host ::ng-deep .organization-select .p-dropdown:not(.p-disabled):hover { border-color:var(--wb-accent); }
    .membership-role, .settings-link { display:inline-flex; align-items:center; gap:.35rem; min-width:0; color:var(--text-secondary); white-space:nowrap; }
    .settings-link { min-height:2.5rem; padding:0 .65rem; border:1px solid var(--border); border-radius:.65rem; color:var(--text); text-decoration:none; }
    .settings-link:focus-visible { outline:3px solid var(--accent); outline-offset:2px; }
    @media (max-width:560px) {
      .switcher > span, .membership-role, .settings-link > span { display:none; }
      .settings-link { padding:0; justify-content:center; width:2.5rem; }
      .organization-select { width:100%; }
    }
  `]
})
export class OrganizationSwitcherComponent {
  readonly context = inject(OrganizationContextService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  @ViewChild(Dropdown) private dropdown?: Dropdown;
  readonly organizationOptions = computed(() => this.context.organizations().map((organization, index) => ({
    id: organization.id,
    label: organization.membership.isReadOnly ? null : organization.name,
    restrictedIndex: index + 1,
    typeKey: organization.membership.isReadOnly ? null
      : organization.type === 'Personal' ? 'org.typePersonal'
      : organization.type === 'Shared' ? 'org.typeShared' : null
  })));
  get selectedOrganizationName(): string {
    const organization = this.context.activeOrganization();
    return organization
      ? organization.membership.isReadOnly
        ? this.translate.t('access.restrictedOrganization')
        : organization.name
      : '';
  }

  get settingsRoute(): string {
    return this.router.url.startsWith('/workbench') ? '/workbench/settings/members' : '/organizations';
  }

  @HostListener('document:click', ['$event.target'])
  closeMenuOnOutsideClick(target: EventTarget | null): void {
    if (!this.dropdown?.overlayVisible || !(target instanceof Element) ||
        this.host.nativeElement.contains(target) || target.closest('.organization-switcher-panel')) return;
    this.dropdown.hide();
  }

  async switchOrganization(id: string): Promise<void> {
    if (id === this.context.activeOrganizationId() && this.context.ready()) return;
    const fromWorkbench = this.router.url.startsWith('/workbench');
    this.context.prepareOrganizationSwitch();
    const resetRoute = fromWorkbench ? '/workbench/settings/members' : '/organizations';
    if (!await this.router.navigate([resetRoute])) {
      this.context.invalidate('org.requestFailed');
      return;
    }
    const selected = await this.context.selectOrganization(id);
    if (selected && id === this.context.activeOrganizationId()) {
      const workbenchDestination = workbenchLandingRoute(
        this.context.canMutate(),
        permission => this.context.hasPermission(permission)
      );
      const destination = fromWorkbench
        ? workbenchDestination === '/access-denied' ? '/workbench/settings/members' : workbenchDestination
        : this.context.landingPath();
      await this.router.navigate([destination]);
    }
  }
}
