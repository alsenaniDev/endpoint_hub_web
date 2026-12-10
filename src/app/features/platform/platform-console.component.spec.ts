import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { PlatformConsoleComponent } from './platform-console.component';

describe('PlatformConsoleComponent', () => {
  const getPlatformPlans = jasmine.createSpy('getPlatformPlans');
  beforeEach(() => {
    getPlatformPlans.calls.reset();
    TestBed.configureTestingModule({
      imports: [PlatformConsoleComponent],
      providers: [
        { provide: ApiService, useValue: { getPlatformPlans } },
        { provide: AuthService, useValue: { logout: jasmine.createSpy() } }
      ]
    });
  });

  it('does not render the catalog when the server denies organization owners', () => {
    getPlatformPlans.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const fixture = TestBed.createComponent(PlatformConsoleComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.catalog')).toBeNull();
  });

  it('renders the read-only catalog only after a successful server response', () => {
    getPlatformPlans.and.returnValue(of({ success: true, data: [{ nameEn: 'Sample plan', nameAr: 'باقة تجريبية', version: 2, isPublished: true, isArchived: false }] }));
    const fixture = TestBed.createComponent(PlatformConsoleComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.catalog li')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });
});
