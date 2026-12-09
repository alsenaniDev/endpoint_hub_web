import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, ElementRef, HostListener, NgZone, inject } from '@angular/core';

/** Keeps native action menus keyboard-safe without replacing their semantics. */
@Directive({ selector: 'details[appDismissibleDetails]', standalone: true })
export class DismissibleDetailsDirective {
  private readonly details = inject(ElementRef<HTMLDetailsElement>);

  constructor() {
    const document = inject(DOCUMENT);
    const zone = inject(NgZone);
    const dismiss = (event: MouseEvent) => {
      const menu = this.details.nativeElement;
      if (menu.open && !event.composedPath().includes(menu)) menu.open = false;
    };
    // Nested controls can stop bubbling (e.g. a table action). Dismiss in capture
    // without interfering with the target action or the native summary toggle.
    zone.runOutsideAngular(() => document.addEventListener('click', dismiss, true));
    inject(DestroyRef).onDestroy(() => document.removeEventListener('click', dismiss, true));
  }

  @HostListener('document:keydown.escape', ['$event'])
  dismissOnEscape(event: KeyboardEvent): void {
    if (this.details.nativeElement.open) {
      event.preventDefault();
      this.details.nativeElement.open = false;
    }
  }
}
