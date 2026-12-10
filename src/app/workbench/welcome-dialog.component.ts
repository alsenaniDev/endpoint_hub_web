import { AfterViewInit, Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';

@Component({
  selector: 'app-welcome-dialog',
  standalone: true,
  template: `
    <dialog #dialog [attr.dir]="direction" aria-labelledby="welcome-title" aria-describedby="welcome-message" (cancel)="cancel($event)">
      <div class="welcome-icon"><i class="pi pi-compass" aria-hidden="true"></i></div>
      <p class="welcome-context"><bdi>{{ eyebrow }}</bdi></p>
      <h2 id="welcome-title">{{ title }}</h2>
      <p id="welcome-message">{{ description }}</p>
      <footer>
        <button data-eh-action="standard" type="button" class="welcome-primary" autofocus (click)="accepted.emit()">{{ actionLabel }}</button>
        <button data-eh-action="standard" type="button" (click)="dismissed.emit()">{{ dismissLabel }}</button>
      </footer>
    </dialog>
  `,
  styles: [`
    dialog { position:fixed; width:min(29rem,calc(100% - 2rem)); max-height:min(85dvh,44rem); padding:clamp(1.25rem,5vw,2rem); box-sizing:border-box; overflow:auto; border:1px solid var(--wb-border,var(--border)); border-radius:20px; background:var(--wb-surface,var(--bg-surface)); color:var(--wb-ink,var(--text)); box-shadow:0 22px 65px #101a4050; }
    dialog::backdrop { background:#111b34a8; }
    .welcome-icon { display:grid; place-items:center; width:48px; height:48px; border-radius:15px; background:var(--blue-bg); color:var(--wb-accent,var(--accent)); font-size:1.28rem; }
    .welcome-context { font-size:.82rem; font-weight:700; margin:1rem 0 .35rem; overflow-wrap:anywhere; color:var(--wb-accent,var(--accent)); }
    h2 { font-size:clamp(1.35rem,5vw,1.7rem); line-height:1.25; margin:0; }
    #welcome-message { line-height:1.7; color:var(--wb-readable-muted,var(--text-secondary)); margin:.75rem 0 0; }
    footer { display:flex; flex-wrap:wrap; gap:.65rem; margin-block-start:1.4rem; }
    button { min-height:44px; padding:.55rem .95rem; border:1px solid var(--wb-border,var(--border)); border-radius:9px; background:var(--bg-base); color:inherit; font:inherit; font-weight:650; cursor:pointer; }
    .welcome-primary { background:#174fbb; color:white; border-color:transparent; }
    button:focus-visible { outline:2px solid var(--wb-accent,var(--accent)); outline-offset:2px; }
  `]
})
export class WelcomeDialogComponent implements AfterViewInit {
  @Input({ required: true }) title = '';
  @Input({ required: true }) description = '';
  @Input() eyebrow = '';
  @Input() direction: 'ltr' | 'rtl' = 'ltr';
  @Input({ required: true }) actionLabel = '';
  @Input({ required: true }) dismissLabel = '';
  @Output() accepted = new EventEmitter<void>();
  @Output() dismissed = new EventEmitter<void>();
  @ViewChild('dialog', { static: true }) dialog!: ElementRef<HTMLDialogElement>;

  ngAfterViewInit(): void { this.dialog.nativeElement.showModal(); }
  cancel(event: Event): void { event.preventDefault(); this.dismissed.emit(); }
}
