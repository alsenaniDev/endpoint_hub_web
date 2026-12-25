import { A11yModule } from '@angular/cdk/a11y';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-governance-delete-dialog',
  standalone: true,
  imports: [CommonModule, A11yModule],
  template: `
    <div class="gov-delete-backdrop" (click)="dismiss()" (keydown.escape)="$event.preventDefault(); dismiss()">
      <section class="gov-delete-dialog" role="alertdialog" aria-modal="true"
        aria-labelledby="gov-delete-title" aria-describedby="gov-delete-description"
        cdkTrapFocus [cdkTrapFocusAutoCapture]="true" (click)="$event.stopPropagation()">
        <div class="gov-delete-icon"><i class="pi pi-trash" aria-hidden="true"></i></div>
        <h2 id="gov-delete-title">{{title}}</h2>
        <p class="gov-delete-target" *ngIf="target">{{target}}</p>
        <p id="gov-delete-description">{{body}}</p>
        <footer>
          <button type="button" class="btn-secondary" cdkFocusInitial (click)="dismiss()" [disabled]="busy">{{cancelLabel}}</button>
          <button type="button" class="btn-danger" (click)="approve()" [disabled]="busy">{{busy ? busyLabel : confirmLabel}}</button>
        </footer>
      </section>
    </div>
  `,
  styles: [`
    .gov-delete-backdrop { position:fixed; inset:0; z-index:1500; display:grid; place-items:center; padding:16px; background:rgba(16,24,40,.55); }
    .gov-delete-dialog { box-sizing:border-box; width:min(100%,460px); max-height:calc(100dvh - 32px); overflow:auto; background:var(--wb-surface); color:var(--wb-ink); border:1px solid var(--wb-border); border-radius:var(--eh-card-radius,12px); padding:24px; box-shadow:0 18px 50px rgba(0,0,0,.22); display:grid; gap:14px; }
    .gov-delete-icon { width:44px; height:44px; display:grid; place-items:center; border-radius:12px; background:var(--wb-danger-bg); color:var(--wb-danger); font-size:20px; }
    h2,p { margin:0; overflow-wrap:anywhere; }
    h2 { font-size:20px; line-height:1.4; }
    p { color:var(--wb-readable-muted); font-size:14px; line-height:1.6; }
    .gov-delete-target { color:var(--wb-ink); font-size:15px; font-weight:650; }
    footer { display:flex; justify-content:flex-end; flex-wrap:wrap; gap:10px; padding-top:8px; }
    footer button { min-height:40px; justify-content:center; }
    @media (max-width:480px) { .gov-delete-dialog { padding:18px; } footer { flex-direction:column; } footer button { width:100%; } }
  `]
})
export class GovernanceDeleteDialogComponent {
  @Input() title = '';
  @Input() target = '';
  @Input() body = '';
  @Input() cancelLabel = '';
  @Input() confirmLabel = '';
  @Input() busyLabel = '';
  @Input() busy = false;
  @Output() cancelled = new EventEmitter<void>();
  @Output() confirmed = new EventEmitter<void>();
  dismiss(): void { if (!this.busy) this.cancelled.emit(); }
  approve(): void { if (!this.busy) this.confirmed.emit(); }
}
