import { isWorkbenchItemAvailable, workbenchLandingRoute, workbenchNavigation } from './workbench-navigation';

describe('workbench navigation', () => {
  const permissions = (...keys: string[]) => (key: string) => keys.includes(key);
  const availableLabels = (keys: string[], canMutate: boolean) =>
    workbenchNavigation.filter(item => isWorkbenchItemAvailable(item, permissions(...keys), canMutate))
      .map(item => item.label);

  it('keeps resource management commands out of primary navigation while exposing authorized Mock Server', () => {
    expect(availableLabels([
      'teams.manage', 'systems.manage', 'environments.manage', 'endpoints.manage'
    ], true)).toEqual([]);
    expect(availableLabels(['mock.view'], false)).toEqual(['Mock Server']);
    expect(workbenchLandingRoute(false, permissions('mock.view'))).toBe('/workbench/mock-environments');
    expect(workbenchLandingRoute(true, permissions(
      'teams.manage', 'systems.manage', 'environments.manage', 'endpoints.manage'
    ))).toBe('/workbench/settings/management');
  });

  it('uses organization management when the only grants are mutation permissions', () => {
    expect(availableLabels(['endpoints.manage'], true)).toEqual([]);
    expect(workbenchLandingRoute(true, permissions('endpoints.manage'))).toBe('/workbench/settings/management');
  });

  it('lands on a normal readable Workbench page before considering mutation-only capabilities', () => {
    expect(workbenchLandingRoute(true, permissions('systems.manage', 'endpoints.view'))).toBe('/workbench/endpoints');
    expect(workbenchLandingRoute(true, permissions('endpoints.manage', 'teams.view'))).toBe('/workbench/teams');
  });

  it('shows the structural Viewer read destinations and no management destination', () => {
    const viewerPermissions = [
      'teams.view', 'systems.view', 'environments.view',
      'endpoints.view', 'swaggersync.view', 'authprofiles.view', 'governance.view'
    ];
    expect(availableLabels(viewerPermissions, false)).toEqual([
      'Overview', 'Teams', 'Systems', 'Environments', 'Endpoints', 'Swagger', 'Auth Profiles', 'Endpoint Standards'
    ]);
    expect(workbenchLandingRoute(false, permissions(...viewerPermissions))).toBe('/workbench/overview');
  });

  it('uses translation keys for every shared Workbench destination while retaining English labels', () => {
    expect(workbenchNavigation.map(item => [item.label, item.translationKey])).toEqual([
      ['Overview', 'workbench.nav.overview'],
      ['Teams', 'workbench.nav.teams'],
      ['Systems', 'workbench.nav.systems'],
      ['Environments', 'workbench.nav.environments'],
      ['Endpoints', 'workbench.nav.endpoints'],
      ['Swagger', 'workbench.nav.swagger'],
      ['Mock Server', 'workbench.nav.mockServer'],
      ['Auth Profiles', 'workbench.nav.authProfiles'],
      ['Endpoint Standards', 'workbench.nav.governance']
    ]);
  });

  it('does not present manage navigation without a mutable live membership', () => {
    expect(availableLabels(['teams.manage'], false)).toEqual([]);
    expect(availableLabels(['environments.manage'], false)).toEqual([]);
    expect(workbenchLandingRoute(false, permissions('teams.manage'))).toBe('/access-denied');
  });

  it('chooses the first individually authorized read destination when overview is incomplete', () => {
    expect(workbenchLandingRoute(false, permissions('governance.view'))).toBe('/workbench/governance');
  });
});
