import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { TranslateService } from '../../core/services/translate.service';
import { SwaggerDomainProofComponent } from './swagger-domain-proof.component';

describe('Swagger domain proof', () => {
  let http: HttpTestingController;
  let canManage: boolean;
  const base = `${environment.apiUrl}/swaggersync/domain-proof`;

  beforeEach(() => {
    canManage = true;
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, SwaggerDomainProofComponent],
      providers: [
        { provide: OrganizationContextService, useValue: { hasPermission: (key: string) => canManage && key === 'organizations.manage' } },
        { provide: TranslateService, useValue: { t: (key: string) => key, translations$: of({}) } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('keeps the feature hidden without the management permission', () => {
    canManage = false;
    const fixture = TestBed.createComponent(SwaggerDomainProofComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section')).toBeNull();
    http.expectNone(base + '/availability');
  });

  it('keeps the feature hidden when disabled on the server', () => {
    const fixture = TestBed.createComponent(SwaggerDomainProofComponent);
    fixture.detectChanges();
    http.expectOne(base + '/availability').flush({success: true, data: false});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section')).toBeNull();
  });

  it('issues a TXT challenge, allows a retry after DNS propagation, and clears the result when the hostname changes', () => {
    const fixture = TestBed.createComponent(SwaggerDomainProofComponent);
    const panel = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(base + '/availability').flush({success: true, data: true});
    fixture.detectChanges();
    const safety = fixture.nativeElement.querySelector('aside.proof-safety')!;
    expect(safety.textContent).toContain('swaggerDomainProof.safetyBody');
    expect(safety.textContent).toContain('swaggerDomainProof.privateSafety');
    expect(fixture.nativeElement.textContent).toContain('swaggerDomainProof.stepHost');
    expect(fixture.nativeElement.textContent).not.toContain('swaggerDomainProof.stepPublish');
    panel.editHost(' api.example.com ');
    panel.prepare();
    const challenge = http.expectOne(base + '/challenge');
    expect(challenge.request.body).toEqual({host: 'api.example.com'});
    challenge.flush({success: true, data: {host: 'api.example.com', recordName: '_endpointshub.api.example.com', recordValue: 'eh-v1-test'}});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('_endpointshub.api.example.com');
    expect(fixture.nativeElement.textContent).toContain('swaggerDomainProof.stepPublish');
    expect(fixture.nativeElement.textContent).toContain('swaggerDomainProof.stepVerify');
    expect(fixture.nativeElement.textContent).not.toContain('swaggerDomainProof.stepLink');

    panel.verify();
    http.expectOne(base + '/verify').flush({success: true, data: false});
    expect(panel.status()).toBe('swaggerDomainProof.pending');
    panel.verify();
    http.expectOne(base + '/verify').flush({success: true, data: true});
    expect(panel.status()).toBe('swaggerDomainProof.verified');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('swaggerDomainProof.stepLink');
    expect(fixture.nativeElement.textContent).toContain('swaggerDomainProof.removeRecord');
    panel.editHost('another.example.com');
    expect(panel.challenge()).toBeNull();
    expect(panel.status()).toBe('');
    panel.verify();
    http.expectNone(base + '/verify');
  });
});
