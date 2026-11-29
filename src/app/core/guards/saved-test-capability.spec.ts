import { routes } from '../../app.routes';

describe('Endpoint execution authorization and retired route contract', () => {
  it('requires the separate execution capability on the endpoint runner route', () => {
    const workbench = routes.find(route => route.path === 'workbench' && route.children);
    const runner = workbench?.children?.find(route => route.path === 'endpoints/:id/run');
    expect(runner?.data?.['permission']).toBe('endpoints.run');
  });

  it('does not register an embedded-test page in the legacy shell', () => {
    const shell = routes.find(route => route.path === '' && route.children);
    const embeddedTest = shell?.children?.find(route => route.path === 'embedded-test');
    expect(embeddedTest).toBeUndefined();
  });

  it('redirects the retired embedded-test URL into the Workbench endpoint workspace', () => {
    const redirect = routes.find(route => route.path === 'embedded-test');
    expect(redirect?.redirectTo).toBe('/workbench/endpoints');
  });
});
