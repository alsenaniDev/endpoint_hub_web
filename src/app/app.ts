import { DOCUMENT } from '@angular/common';
import { Component, HostListener, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/services/theme.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: '<router-outlet></router-outlet>'
})
export class App {
  // Inject here so ThemeService initializes on every page (including login)
  // and applies the stored theme class to <body> before anything renders.

  private _theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);

  @HostListener('document:keydown', ['$event'])
  onKeyboardNavigation(event: KeyboardEvent): void {
    if (event.key === 'Tab' || event.key.startsWith('Arrow')) {
      this.document.documentElement.classList.add('eh-keyboard-navigation');
    }
  }

  @HostListener('document:pointerdown')
  onPointerInteraction(): void {
    this.document.documentElement.classList.remove('eh-keyboard-navigation');
  }
}
