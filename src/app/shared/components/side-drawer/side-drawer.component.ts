import { AfterViewInit, Component, EventEmitter, Input, Output, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Shared workbench drawer for create and edit flows.  It intentionally leaves
 * the form body projected so feature forms retain their existing validation
 * and business-error behaviour.
 */
@Component({
  selector: 'app-side-drawer',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './side-drawer.component.html',
  styleUrls: ['./side-drawer.component.scss']
})
export class SideDrawerComponent implements AfterViewInit {
  @Input({ required: true }) title = '';
  @Input() closeLabel = 'Close';
  @Input() busy = false;
  @Output() dismissed = new EventEmitter<void>();
  @ViewChild('closeButton') private readonly closeButton?: ElementRef<HTMLButtonElement>;

  ngAfterViewInit(): void { queueMicrotask(() => this.closeButton?.nativeElement.focus()); }

  close(): void { if (!this.busy) this.dismissed.emit(); }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || this.busy) return;
    event.preventDefault();
    this.dismissed.emit();
  }
}
