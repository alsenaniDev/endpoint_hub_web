import { Directive, ElementRef, HostListener, inject } from '@angular/core';

/** Keeps native action menus keyboard-safe without replacing their semantics. */
@Directive({ selector: 'details[appDismissibleDetails]', standalone: true })
export class DismissibleDetailsDirective {
  private readonly details = inject(ElementRef<HTMLDetailsElement>);

  @HostListener('document:click', ['$event'])
  dismissOnOutsideClick(event: MouseEvent): void {
    if (this.details.nativeElement.open && !this.details.nativeElement.contains(event.target as Node)) {
      this.details.nativeElement.open = false;
    }
  }

  @HostListener('document:keydown.escape', ['$event'])
  dismissOnEscape(event: KeyboardEvent): void {
    if (this.details.nativeElement.open) {
      event.preventDefault();
      this.details.nativeElement.open = false;
    }
  }
}
