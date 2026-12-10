import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, EventEmitter, Output, inject, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/models';
import { TranslatePipe } from '../../core/pipes/translate.pipe';
import { OrganizationContextService } from '../../core/services/organization-context.service';

type Challenge = { host: string; recordName: string; recordValue: string };

@Component({
  selector: 'app-swagger-domain-proof',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <section *ngIf="available()" class="proof wb-form-section" [attr.aria-label]="'swaggerDomainProof.title' | t">
      <h4>{{ 'swaggerDomainProof.title' | t }}</h4>
      <p>{{ 'swaggerDomainProof.context' | t }}</p>
      <aside class="proof-safety" [attr.aria-label]="'swaggerDomainProof.safetyTitle' | t">
        <strong>{{ 'swaggerDomainProof.safetyTitle' | t }}</strong>
        <p>{{ 'swaggerDomainProof.safetyBody' | t }}</p>
        <p>{{ 'swaggerDomainProof.privateSafety' | t }}</p>
      </aside>
      <p class="proof-step">{{ 'swaggerDomainProof.stepHost' | t }}</p>
      <form class="wb-form-section" (ngSubmit)="prepare()">
        <label class="wb-form-field">
          <span class="wb-form-label">{{ 'swaggerDomainProof.host' | t }}</span>
          <input name="proofHost" autocomplete="off" autocapitalize="none" spellcheck="false" dir="ltr"
            maxlength="253" placeholder="api.example.com" [ngModel]="host" (ngModelChange)="editHost($event)" [disabled]="busy()">
        </label>
        <div><button type="submit" class="eh-action-link" [disabled]="busy() || !host.trim()">{{ 'swaggerDomainProof.getRecord' | t }}</button></div>
      </form>
      <ng-container *ngIf="challenge() as txt">
        <p class="proof-step">{{ 'swaggerDomainProof.stepPublish' | t }}</p>
        <p>{{ 'swaggerDomainProof.publish' | t }}</p>
        <dl>
          <dt>{{ 'swaggerDomainProof.recordType' | t }}</dt><dd><code dir="ltr">TXT</code></dd>
          <dt>{{ 'swaggerDomainProof.recordName' | t }}</dt><dd><code dir="ltr">{{ txt.recordName }}</code></dd>
          <dt>{{ 'swaggerDomainProof.recordValue' | t }}</dt><dd><code dir="ltr">{{ txt.recordValue }}</code></dd>
        </dl>
        <p>{{ 'swaggerDomainProof.dnsSuffix' | t }}</p>
        <p class="proof-step">{{ 'swaggerDomainProof.stepVerify' | t }}</p>
        <p>{{ 'swaggerDomainProof.waitForDns' | t }}</p>
        <div><button type="button" class="eh-action-link" (click)="verify()" [disabled]="busy()">{{ 'swaggerDomainProof.checkRecord' | t }}</button></div>
        <ng-container *ngIf="status() === 'swaggerDomainProof.verified'">
          <p class="proof-step">{{ 'swaggerDomainProof.stepLink' | t }}</p>
          <p>{{ 'swaggerDomainProof.linkAfterVerify' | t }}</p>
          <p>{{ 'swaggerDomainProof.removeRecord' | t }}</p>
        </ng-container>
      </ng-container>
      <p *ngIf="busy()" role="status">{{ 'swaggerDomainProof.checking' | t }}</p>
      <p *ngIf="status()" role="status">{{ status() | t }}</p>
    </section>`,
  styles: [`
    .proof { min-inline-size:0; grid-template-columns:minmax(0,1fr); margin-block:1rem; padding-block-start:1rem; border-top:1px solid var(--wb-border); }
    h4,p,dl,dd { margin:0; } p { color:var(--wb-readable-muted); font-size:.86rem; }
    .proof-step { font-weight:700; color:var(--wb-ink); }
    .proof-safety { display:grid; gap:.35rem; padding:.7rem; border:1px solid var(--wb-border); border-inline-start:3px solid var(--wb-accent); border-radius:var(--eh-card-radius); background:var(--wb-accent-soft); }
    .proof-safety strong { font-size:.86rem; }
    dl { display:grid; gap:.35rem; padding:.6rem; border:1px solid var(--wb-border); border-radius:var(--eh-card-radius); }
    dt { font-size:.75rem; color:var(--wb-readable-muted); }
    dd { min-inline-size:0; overflow-wrap:anywhere; } code { user-select:all; }
  `]
})
export class SwaggerDomainProofComponent implements OnInit {
  @Output() readonly availability = new EventEmitter<boolean>();
  private readonly client = inject(HttpClient);
  private readonly scope = inject(OrganizationContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly endpoint = `${environment.apiUrl}/swaggersync/domain-proof`;
  readonly available = signal(false);
  readonly busy = signal(false);
  readonly challenge = signal<Challenge | null>(null);
  readonly status = signal('');
  host = '';

  ngOnInit(): void {
    if (!this.scope.hasPermission('organizations.manage')) return;
    this.client.get<ApiResponse<boolean>>(`${this.endpoint}/availability`).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: response => {
        this.available.set(response.success && response.data === true);
        this.availability.emit(this.available());
      }, error: () => this.availability.emit(false) });
  }

  editHost(value: string): void {
    this.host = value;
    this.challenge.set(null);
    this.status.set('');
  }

  prepare(): void {
    if (!this.available() || this.busy() || !this.host.trim()) return;
    this.busy.set(true);
    this.challenge.set(null);
    this.status.set('');
    this.client.post<ApiResponse<Challenge>>(`${this.endpoint}/challenge`, {host: this.host.trim()})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: response => {
        this.busy.set(false);
        if (response.success && response.data) this.challenge.set(response.data);
        else this.status.set('swaggerDomainProof.invalidOrUnavailable');
      }, error: error => this.failed(error) });
  }

  verify(): void {
    const challenge = this.challenge();
    if (!challenge || !this.available() || this.busy()) return;
    this.busy.set(true);
    this.status.set('');
    this.client.post<ApiResponse<boolean>>(`${this.endpoint}/verify`, {host: challenge.host})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: response => {
        this.busy.set(false);
        this.status.set(!response.success ? 'swaggerDomainProof.resolverUnavailable' : response.data === true
          ? 'swaggerDomainProof.verified' : 'swaggerDomainProof.pending');
      }, error: error => this.failed(error) });
  }

  private failed(error: HttpErrorResponse): void {
    this.busy.set(false);
    this.status.set(error.status === 429 ? 'swaggerDomainProof.tryLater'
      : error.status >= 500 || error.status === 0 ? 'swaggerDomainProof.resolverUnavailable'
      : 'swaggerDomainProof.invalidOrUnavailable');
  }
}
