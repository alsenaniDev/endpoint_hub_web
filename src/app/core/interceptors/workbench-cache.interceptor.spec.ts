import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { WorkbenchCacheService } from '../services/workbench-cache.service';
import { workbenchCacheInterceptor } from './workbench-cache.interceptor';
import { environment } from '../../../environments/environment';

describe('workbenchCacheInterceptor', () => {
  let http: ReturnType<typeof TestBed.inject> extends never ? never : import('@angular/common/http').HttpClient;
  let httpTesting: HttpTestingController;
  let cache: jasmine.SpyObj<WorkbenchCacheService>;
  const apiUrl = environment.apiUrl.replace(/\/$/, '');

  beforeEach(() => {
    cache = jasmine.createSpyObj<WorkbenchCacheService>('WorkbenchCacheService', ['createKey', 'get', 'set', 'clear']);
    cache.createKey.and.returnValue('tenant-scope|/api/endpoints?page=1');
    cache.get.and.returnValue(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([workbenchCacheInterceptor])),
        provideHttpClientTesting(),
        { provide: WorkbenchCacheService, useValue: cache }
      ]
    });
    http = TestBed.inject(import('@angular/common/http').HttpClient as never) as never;
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('caches successful GET responses for supported API resources', () => {
    http.get(`${apiUrl}/endpoints?page=1`).subscribe();
    const request = httpTesting.expectOne(`${apiUrl}/endpoints?page=1`);
    request.flush({ items: [{ id: 'endpoint-1' }] });
    expect(cache.createKey).toHaveBeenCalledWith(`${apiUrl}/endpoints?page=1`);
    expect(cache.set).toHaveBeenCalled();
  });

  it('serves a fresh cached response without making another API request', () => {
    const body = { items: [{ id: 'endpoint-1' }] };
    cache.get.and.returnValue({ response: new (requireHttpResponse())({ body }), fresh: true });

    let result: unknown;
    http.get(`${apiUrl}/endpoints?page=1`).subscribe(value => result = value);

    expect(result).toEqual(body);
    httpTesting.expectNone(`${apiUrl}/endpoints?page=1`);
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('does not cache unsupported resources or requests outside the configured API origin', () => {
    http.get(`${apiUrl}/organizations/current`).subscribe();
    httpTesting.expectOne(`${apiUrl}/organizations/current`).flush({ id: 'org-1' });
    expect(cache.createKey).not.toHaveBeenCalled();

    http.get('/assets/config.json').subscribe();
    httpTesting.expectOne('/assets/config.json').flush({ enabled: true });
    expect(cache.createKey).not.toHaveBeenCalled();
  });

  it('clears cache before and after a successful mutation', () => {
    http.post(`${apiUrl}/endpoints`, { name: 'new' }).subscribe();
    expect(cache.clear).toHaveBeenCalledTimes(1);
    httpTesting.expectOne(`${apiUrl}/endpoints`).flush({ id: 'endpoint-2' });
    expect(cache.clear).toHaveBeenCalledTimes(2);
  });

  it('clears cache when a cacheable GET receives an authorization error', () => {
    http.get(`${apiUrl}/endpoints`).subscribe({ error: () => undefined });
    httpTesting.expectOne(`${apiUrl}/endpoints`).flush(
      { message: 'Forbidden' },
      { status: 403, statusText: 'Forbidden' }
    );
    expect(cache.clear).toHaveBeenCalled();
  });
});
