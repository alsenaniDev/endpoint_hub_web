import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LangService } from '../../../core/services/lang.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'eh-display-preferences',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="preferences" role="group" [attr.aria-label]="ar ? 'تفضيلات العرض' : 'Display preferences'">
      <button type="button" class="language btn-secondary" (click)="lang.toggle()"
        [attr.aria-label]="ar ? 'Switch to English' : 'التبديل إلى العربية'">
        <i class="pi pi-globe" aria-hidden="true"></i><span [attr.lang]="ar ? 'en' : 'ar'">{{ ar ? 'EN' : 'عربي' }}</span>
      </button>
      <button type="button" class="theme btn-secondary" (click)="theme.toggle()"
        [attr.aria-label]="themeLabel" [attr.title]="themeLabel">
        <i class="pi" [class.pi-moon]="theme.theme() === 'light'" [class.pi-sun]="theme.theme() === 'dark'" aria-hidden="true"></i>
      </button>
    </div>
  `,
  styles: [`
    :host { display: inline-flex; flex: none; }
    .preferences { display: flex; align-items: center; gap: .375rem; }
    .preferences button { justify-content: center; min-inline-size: 44px; min-block-size: 44px; padding: .4rem .55rem; white-space: nowrap; }
    .preferences button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .preferences .pi { font-size: .93rem; }
  `]
})
export class DisplayPreferencesComponent {
  protected readonly lang = inject(LangService);
  protected readonly theme = inject(ThemeService);
  protected get ar(): boolean { return this.lang.lang() === 'ar'; }
  protected get themeLabel(): string {
    return this.theme.theme() === 'light' ? (this.ar ? 'تفعيل المظهر الداكن' : 'Use dark theme') :
      (this.ar ? 'تفعيل المظهر الفاتح' : 'Use light theme');
  }
}
