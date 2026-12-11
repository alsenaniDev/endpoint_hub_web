import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { Dropdown } from 'primeng/dropdown';
import { By } from '@angular/platform-browser';
import { OrganizationSwitcherComponent } from './organization-switcher.component';
import { OrganizationContextService } from '../../../core/services/organization-context.service';
import { TranslateService } from '../../../core/services/translate.service';

describe('OrganizationSwitcherComponent mobile accessibility', () => {
  let fixture: ComponentFixture<OrganizationSwitcherComponent>;
  const organization = {
    id: 'org-long-id',
    name: 'Northstar Commerce International Workspace',
    type: 'Shared',
    membership: { isReadOnly: false }
  };
  const organizationB = {
    id: 'org-b',
    name: 'Workspace B',
    type: 'Shared',
    membership: { isReadOnly: false }
  };
  const activeOrganizationId = signal(organization.id);
  let contextStub: {
    activeOrganizationId: typeof activeOrganizationId;
    activeOrganization: ReturnType<typeof signal<typeof organization>>;
    organizations: ReturnType<typeof signal<typeof organization[]>>;
    loading: ReturnType<typeof signal<boolean>>;
    ready: ReturnType<typeof signal<boolean>>;
    canMutate: ReturnType<typeof signal<boolean>>;
    prepareOrganizationSwitch: jasmine.Spy;
    selectOrganization: jasmine.Spy;
    landingPath: jasmine.Spy;
    hasPermission: jasmine.Spy;
  };

  beforeEach(async () => {
    activeOrganizationId.set(organization.id);
    contextStub = {
      activeOrganizationId,
      activeOrganization: signal(organization),
      organizations: signal([organization, organizationB]),
      loading: signal(false),
      ready: signal(true),
      canMutate: signal(false),
      prepareOrganizationSwitch: jasmine.createSpy('prepareOrganizationSwitch'),
      selectOrganization: jasmine.createSpy('selectOrganization').and.callFake(async (id: string) => {
        activeOrganizationId.set(id);
        return true;
      }),
      landingPath: jasmine.createSpy('landingPath').and.returnValue('/workbench/overview'),
      hasPermission: jasmine.createSpy('hasPermission').and.callFake((permission: string) => permission === 'teams.view')
    };
    await TestBed.configureTestingModule({
      imports: [OrganizationSwitcherComponent],
      providers: [
        provideRouter([
          { path: 'workbench/systems', component: OrganizationSwitcherComponent },
          { path: 'workbench/settings/members', component: OrganizationSwitcherComponent },
          { path: 'workbench/teams', component: OrganizationSwitcherComponent },
          { path: 'organizations', component: OrganizationSwitcherComponent },
          { path: 'profile', component: OrganizationSwitcherComponent },
          { path: 'workbench/overview', component: OrganizationSwitcherComponent }
        ]),
        { provide: OrganizationContextService, useValue: contextStub },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(OrganizationSwitcherComponent);
    fixture.detectChanges();
  });

  it('ellipsizes the selected organization visually but exposes its full name accessibly', () => {
    const select = fixture.nativeElement.querySelector('p-dropdown') as HTMLElement;
    expect(select).not.toBeNull();
    expect(select.querySelector('[role="combobox"]')?.getAttribute('aria-label')).toBe(
      'org.active: Northstar Commerce International Workspace'
    );
    expect(select.title).toBe('Northstar Commerce International Workspace');
    const name = select.querySelector('.organization-selected-name');
    expect(name?.getAttribute('dir')).toBe('auto');
    expect(name?.textContent?.trim()).toBe(organization.name);
    expect(fixture.componentInstance.organizationOptions()[0].typeKey).toBe('org.typeShared');
    expect((fixture.nativeElement as HTMLElement).querySelector('.settings-link')?.getAttribute('aria-label'))
      .toBe('org.settings');
  });

  it('keeps a restricted organization masked in the label and omits its type', () => {
    const restricted = { ...organization, membership: { isReadOnly: true } };
    contextStub.organizations.set([restricted, organizationB]);
    contextStub.activeOrganization.set(restricted);
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector('.organization-selected-name') as HTMLElement;
    expect(label.textContent?.trim()).not.toContain(organization.id);
    expect(fixture.componentInstance.organizationOptions()[0].typeKey).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain(organization.name);
  });

  it('closes on an outside click without treating portaled options as outside', () => {
    const dropdown = fixture.debugElement.query(By.directive(Dropdown)).componentInstance as Dropdown;
    dropdown.overlayVisible = true;
    const hide = spyOn(dropdown, 'hide');
    const option = document.createElement('span');
    const panel = document.createElement('div');
    panel.className = 'organization-switcher-panel';
    panel.append(option);
    fixture.componentInstance.closeMenuOnOutsideClick(option);
    fixture.componentInstance.closeMenuOnOutsideClick(fixture.nativeElement.querySelector('p-dropdown'));
    expect(hide).not.toHaveBeenCalled();
    fixture.componentInstance.closeMenuOnOutsideClick(document.body);
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('keeps a Workbench organization switch in the Workbench and uses its permission-aware destination', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/workbench/systems');

    await fixture.componentInstance.switchOrganization(organizationB.id);

    expect(contextStub.prepareOrganizationSwitch).toHaveBeenCalledOnceWith();
    expect(contextStub.selectOrganization).toHaveBeenCalledOnceWith(organizationB.id);
    expect(contextStub.landingPath).not.toHaveBeenCalled();
    expect(router.url).toBe('/workbench/teams');
  });

  it('moves identity-shell users into the Workbench after switching organizations', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/profile');

    await fixture.componentInstance.switchOrganization(organizationB.id);

    expect(contextStub.landingPath).toHaveBeenCalledOnceWith();
    expect(router.url).toBe('/workbench/overview');
  });
});
