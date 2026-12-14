import { Component, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { CommonModule } from '@angular/common';
import { AbstractControl, ReactiveFormsModule, FormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { DisplayPreferencesComponent } from '../../../shared/components/display-preferences/display-preferences.component';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslateService } from '../../../core/services/translate.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslatePipe, DisplayPreferencesComponent],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})

export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  private translations = inject(TranslateService);
  private location = inject(Location);
  private invitationReturnUrl: string | null = null;
  sessionExpired = signal(this.route.snapshot.queryParamMap.get('reason') === 'session-expired');

  constructor() {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    // Invitation links carry a one-time secret. Keep the approved return route only in memory,
    // then remove the nested token from the login URL and current browser-history entry.
    if (returnUrl && returnUrl.split('?')[0] === '/invitations/accept') {
      this.invitationReturnUrl = returnUrl;
      this.location.replaceState('/login');
    }
  }

  mode: 'login' | 'register' = this.route.snapshot.queryParamMap.get('mode') === 'register' ? 'register' : 'login';
  loading = signal(false);
  error = signal('');
  registrationValidationShown = signal(false);

  switchToRegister(): void {
    this.mode = 'register';
    this.error.set('');
    this.registrationValidationShown.set(false);
  }

  switchToLogin(): void {
    this.mode = 'login';
    this.error.set('');
  }

  loginForm = this.fb.nonNullable.group({
    usernameOrEmail: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  registerForm = this.fb.nonNullable.group({
    username: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    fullName: [''],
    password: ['', [Validators.required, Validators.minLength(6)]],
    confirmPassword: ['', Validators.required]
  }, { validators: passwordsMatch });

  login(): void {
    const email = this.loginForm.controls.usernameOrEmail;
    email.setValue(email.value.trim());
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.sessionExpired.set(false);
    const { usernameOrEmail, password } = this.loginForm.getRawValue();
    this.auth.login({ email: usernameOrEmail, password }).subscribe({
      next: result => {
        this.loading.set(false);
        if (result.success && result.data) void this.router.navigateByUrl(this.postLoginUrl(result.data.role));
        else this.error.set(result.message ?? this.translations.t('access.loginFailed'));
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.status === 401
          ? this.translations.t('access.wrongCredentials')
          : err?.error?.message ?? this.translations.t('access.loginFailed'));
      }
    });
  }

  private postLoginUrl(platformRole: string | null = null): string {
    // The platform role is issued by the server. This only selects the landing
    // route; platform endpoints still enforce authorization server-side.
    if (platformRole === 'SuperAdmin') return '/platform';

    // Only restore the expected invitation route captured before the login URL was scrubbed.
    return this.invitationReturnUrl ?? '/start';
  }

  register(): void {
    this.registrationValidationShown.set(true);
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set('');
    const { confirmPassword: _confirmPassword, ...payload } = this.registerForm.getRawValue();
    this.auth.register(payload).subscribe({
      next: result => {
        this.loading.set(false);
        if (result.success && result.data) void this.router.navigateByUrl(this.postLoginUrl());
        else this.error.set(result.message ?? this.translations.t('access.registrationFailed'));
      },
      error: (err) => { this.loading.set(false); this.error.set(err?.error?.message ?? this.translations.t('access.registrationFailed')); }
    });
  }
}

function passwordsMatch(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  return confirmPassword && password !== confirmPassword ? { passwordMismatch: true } : null;
}
