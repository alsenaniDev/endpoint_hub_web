import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { EndpointDetail } from '../models/models';
import { ApiService } from './api.service';
import { ExportDocService, ExportScope } from './export-doc.service';

const long = 'VeryLongIntegrationResource'.repeat(12);
const endpoint: EndpointDetail = {
  id: 'ep-a', method: 'GET', path: '/users/' + long + '/{id}', tag: 'Users',
  summary: 'Find a user', description: long, isDeprecated: true, changeStatus: 'Unchanged',
  environmentId: 'env-a', environmentName: 'Development', baseUrl: 'https://example.invalid/' + long,
  systemId: 'sys-a', systemName: 'Users API', teamId: 'team-a', teamName: 'API',
  parameters: [{ id: 'p', name: long, location: 'Path', required: true, schema: '{"type":"string"}', example: long }],
  headers: [{ id: 'h', name: 'X-Request-Id', required: false, defaultValue: long }],
  requestBodies: [{ id: 'b', contentType: 'application/json', required: true, example: JSON.stringify({ value: long }) }],
  responses: [{ id: 'r', statusCode: '200', contentType: 'application/json', description: long, example: JSON.stringify({ data: long }) }],
  notes: long
};
const second: EndpointDetail = { ...endpoint, id: 'ep-b', method: 'POST', path: '/orders', tag: 'Orders', environmentId: 'env-b', environmentName: 'QA' };

describe('exported integration guide', () => {
  let api: jasmine.SpyObj<ApiService>;
  let service: ExportDocService;
  let blob: Blob;
  let frame: HTMLIFrameElement | undefined;
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['exportDocumentation']);
    api.exportDocumentation.and.returnValue(of({ success: true, data: [endpoint, second] }));
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    service = TestBed.inject(ExportDocService);
    spyOn(URL, 'createObjectURL').and.callFake(value => { blob = value as Blob; return 'blob:guide-test'; });
    spyOn(HTMLAnchorElement.prototype, 'click');
  });

  afterEach(() => frame?.remove());

  async function openGuide(width: number, scope: ExportScope = { type: 'endpoints', label: 'All Endpoints' }) {
    service.export(scope);
    const html = await blob.text();
    frame = document.createElement('iframe');
    frame.style.cssText = 'position:absolute;left:-3000px;top:0;border:0;width:' + width + 'px;height:900px';
    const loaded = new Promise<void>(resolve => frame!.addEventListener('load', () => resolve(), { once: true }));
    frame.srcdoc = html;
    document.body.appendChild(frame);
    await loaded;
    return frame.contentDocument!;
  }

  for (const width of [320, 390, 768, 900, 1280]) {
    it('renders the downloaded HTML without page overflow at ' + width + 'px', async () => {
      const doc = await openGuide(width);
      const viewport = doc.documentElement.clientWidth;
      const cover = doc.querySelector('.cover')!.getBoundingClientRect();
      const nav = doc.querySelector('.sidebar')!.getBoundingClientRect();
      expect(doc.documentElement.scrollWidth).toBeLessThanOrEqual(viewport + 1);
      expect(doc.body.scrollWidth).toBeLessThanOrEqual(viewport + 1);
      expect(cover.right).toBeLessThanOrEqual(viewport + 1);
      expect(doc.querySelector('.ep-path')!.textContent).toContain(long);
      if (width <= 900) {
        expect(cover.width).toBeCloseTo(viewport, 0);
        expect(nav.top).toBeGreaterThanOrEqual(cover.bottom - 1);
        expect(doc.querySelector<HTMLDetailsElement>('#contents')!.open).toBeFalse();
        doc.querySelector<HTMLElement>('#contents summary')!.click();
        expect(doc.querySelector<HTMLDetailsElement>('#contents')!.open).toBeTrue();
        expect(doc.querySelector('.toc-list a[href="#ep-ep-a"]')).not.toBeNull();
        const table = doc.querySelector<HTMLElement>('.table-scroll')!;
        if (width <= 390) {
          expect(table.scrollWidth).toBeLessThanOrEqual(table.clientWidth + 1);
          expect(doc.querySelector('.field-table td[data-label="Description"]')).not.toBeNull();
        }
      } else {
        expect(nav.width).toBeCloseTo(280, 0);
        expect(cover.left).toBeCloseTo(nav.right, 0);
        expect(doc.querySelector<HTMLDetailsElement>('#contents')!.open).toBeTrue();
      }
      doc.querySelector<HTMLButtonElement>('.mf-post')!.click();
      expect(doc.querySelector<HTMLElement>('#ep-ep-a')!.style.display).toBe('none');
      expect(doc.querySelector<HTMLElement>('#ep-ep-b')!.style.display).not.toBe('none');
      expect(doc.querySelector('#result-count')!.textContent).toBe('1 endpoint');
    });
  }

  it('preserves endpoint selection and controller-scoped export requests', () => {
    service.export({ type: 'endpoints', label: 'Selected', endpointIds: ['ep-a'] });
    expect(api.exportDocumentation).toHaveBeenCalledWith({ endpointIds: ['ep-a'] });
    service.export({ type: 'tag', label: 'Users', systemId: 'sys-a', environmentId: 'env-a', tag: 'Users' });
    expect(api.exportDocumentation).toHaveBeenCalledWith({ systemId: 'sys-a', environmentId: 'env-a', tag: 'Users' });
  });
});
