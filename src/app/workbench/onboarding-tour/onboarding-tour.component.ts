import { CommonModule, DOCUMENT } from '@angular/common';
import { AfterViewInit, Component, ElementRef, HostListener, inject, Input, NgZone, OnDestroy, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { OnboardingTourService, TOUR_STEPS, TourStep } from '../../core/services/onboarding-tour.service';
import { TranslatePipe } from '../../core/pipes/translate.pipe';
import { LangService } from '../../core/services/lang.service';

interface Box { left: number; top: number; width: number; height: number; }
export interface TourPosition extends Box { maxHeight: number; side: 'left' | 'right' | 'below' | 'above'; arrow: number; }

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

export function positionTour(anchor: Box, viewportWidth: number, viewportHeight: number): TourPosition {
  const margin = 12, gap = 20, targetHeight = 220;
  const width = Math.min(348, viewportWidth - margin * 2);
  const centerY = anchor.top + anchor.height / 2;
  const centerX = anchor.left + anchor.width / 2;
  const rightSpace = viewportWidth - anchor.left - anchor.width;
  if (viewportWidth >= 700 && (rightSpace >= width + gap + margin || anchor.left >= width + gap + margin)) {
    const right = rightSpace >= width + gap + margin;
    const top = clamp(centerY - 41, margin, viewportHeight - targetHeight - margin);
    return { left: right ? anchor.left + anchor.width + gap : anchor.left - gap - width, top, width, height: targetHeight,
      maxHeight: viewportHeight - top - margin, side: right ? 'right' : 'left',
      arrow: clamp(centerY - top, 19, targetHeight - 19) };
  }
  const left = clamp(centerX - width / 2, margin, viewportWidth - margin - width);
  const belowTop = anchor.top + anchor.height + gap;
  const belowHeight = viewportHeight - belowTop - margin;
  const aboveHeight = anchor.top - gap - margin;
  const below = belowHeight >= 175 || belowHeight >= aboveHeight;
  const maxHeight = Math.max(0, below ? belowHeight : aboveHeight);
  return { left, top: below ? belowTop : anchor.top - gap, width, height: targetHeight,
    maxHeight, side: below ? 'below' : 'above', arrow: clamp(centerX - left, 18, width - 18) };
}

const REPLAY_ANCHORS: Record<TourStep, string> = {
  team: '#teams-heading', system: '#systems-heading', environment: '#environments-heading',
  demo: '.unified-endpoint-workspace .console-heading'
};

const TEXT: Record<TourStep, { title: string; body: string }> = {
  team: { title: 'setupTour.teamTitle', body: 'setupTour.teamBody' },
  system: { title: 'setupTour.systemTitle', body: 'setupTour.systemBody' },
  environment: { title: 'setupTour.environmentTitle', body: 'setupTour.environmentBody' },
  demo: { title: 'setupTour.demoTitle', body: 'setupTour.demoBody' }
};

@Component({
  selector: 'app-onboarding-tour',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './onboarding-tour.component.html',
  styleUrls: ['./onboarding-tour.component.scss']
})
export class OnboardingTourComponent implements AfterViewInit, OnDestroy {
  @Input() set step(value: TourStep) { this.current = value; this.queue(); }
  @Input() replay = false;
  current: TourStep = 'team';
  readonly steps = TOUR_STEPS;
  readonly text = TEXT;
  readonly layout = signal<{ anchor: Box; tip: TourPosition; vw: number; vh: number } | null>(null);
  readonly tour = inject(OnboardingTourService);
  readonly lang = inject(LangService);
  private readonly doc = inject(DOCUMENT);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private observer?: MutationObserver;
  private sizeObserver?: ResizeObserver;
  private routes?: Subscription;
  private anchor: HTMLElement | null = null;
  private previous = '';
  private frame = 0;
  private sampler = 0;
  private destroyed = false;

  get stepNumber(): number { return TOUR_STEPS.findIndex(step => step.key === this.current) + 1; }
  number(value: number): string {
    return this.lang.lang() === 'ar' ? value.toLocaleString('ar-SA-u-nu-arab') : String(value);
  }

  ngAfterViewInit(): void {
    const win = this.doc.defaultView;
    if (!win) return;
    this.zone.runOutsideAngular(() => {
      this.observer = new MutationObserver(this.queue);
      this.observer.observe(this.doc.body, { childList: true, subtree: true });
      this.observer.observe(this.doc.documentElement, { attributes: true, attributeFilter: ['dir', 'lang'] });
      // Responsive CSS can move an anchor without resizing it; sample only while this tour is mounted.
      this.sampler = win.setInterval(this.queue, 120);
      this.sizeObserver = new ResizeObserver(this.queue);
      win.addEventListener('resize', this.queue);
      this.doc.addEventListener('scroll', this.queue, true);
      this.doc.addEventListener('pointerdown', this.limitPointer, true);
      this.routes = this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(this.queue);
      this.queue();
    });
  }

  private readonly queue = (): void => {
    const win = this.doc.defaultView;
    if (!win || this.destroyed || this.frame) return;
    this.zone.runOutsideAngular(() => {
      this.frame = win.requestAnimationFrame(() => {
        this.frame = 0;
        this.measure(win);
      });
    });
  };

  private measure(win: Window): void {
    const page = this.tour.isStepPage(this.current);
    const drawer = this.doc.querySelector('.wb-drawer-backdrop, .workbench-sidebar.mobile-open');
    const selector = this.replay ? REPLAY_ANCHORS[this.current] : '[data-tour-target="' + this.current + '"]';
    const candidate = page && !drawer ? this.doc.querySelector<HTMLElement>(selector) : null;
    const rect = candidate?.getBoundingClientRect();
    const vw = this.doc.documentElement.clientWidth, vh = win.innerHeight;
    if (candidate !== this.anchor) {
      this.sizeObserver?.disconnect();
      if (candidate) {
        this.sizeObserver?.observe(candidate);
        if (rect && (rect.top < 14 || rect.bottom > vh - 14)) candidate.scrollIntoView({ block: 'center', behavior: 'auto' });
        if (!this.replay && !candidate.matches(':disabled')) candidate.focus({ preventScroll: true });
      }
      this.anchor = candidate;
    }
    if (!candidate || !rect || rect.width < 1 || rect.height < 1 || rect.bottom <= 1 ||
        rect.top >= vh || rect.right <= 1 || rect.left >= vw) {
      this.setLayout(null);
      return;
    }
    const left = Math.max(0, rect.left - 6), top = Math.max(0, rect.top - 6);
    const anchor = { left, top, width: Math.min(vw, rect.right + 6) - left, height: Math.min(vh, rect.bottom + 6) - top };
    const tip = positionTour(anchor, vw, vh);
    this.setLayout(tip.maxHeight >= 90 ? { anchor, tip, vw, vh } : null);
  }

  private setLayout(layout: ReturnType<typeof this.layout>): void {
    const key = JSON.stringify(layout);
    if (this.previous !== key) {
      this.previous = key;
      this.zone.run(() => this.layout.set(layout));
    }
  }

  private readonly limitPointer = (event: PointerEvent): void => {
    if (!this.layout() || !(event.target instanceof Node)) return;
    if (this.anchor?.contains(event.target) || this.host.nativeElement.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (!this.layout()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.skip();
    } else if (event.key === 'Tab') {
      const skip = this.host.nativeElement.querySelector<HTMLButtonElement>('.tour-skip');
      event.preventDefault();
      const action = this.host.nativeElement.querySelector<HTMLButtonElement>('.tour-primary');
      const items = [this.replay || this.anchor?.matches(':disabled') ? null : this.anchor, action, skip]
        .filter((item): item is HTMLElement => !!item);
      if (items.length) {
        const current = items.indexOf(this.doc.activeElement as HTMLElement);
        const next = current < 0 ? (event.shiftKey ? items.length - 1 : 0) :
          (current + (event.shiftKey ? -1 : 1) + items.length) % items.length;
        items[next].focus({ preventScroll: true });
      }
    }
  }

  activateSystemAction(): void {
    if (!this.replay && this.current === 'system' && this.tour.isStepPage('system') &&
        this.anchor?.isConnected && !this.anchor.matches(':disabled')) this.anchor.click();
  }

  skip(): void {
    if (!this.replay && this.anchor && !this.anchor.matches(':disabled')) this.anchor.focus({ preventScroll: true });
    this.tour.stop();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    const win = this.doc.defaultView;
    if (this.frame) win?.cancelAnimationFrame(this.frame);
    if (this.sampler) win?.clearInterval(this.sampler);
    this.observer?.disconnect();
    this.sizeObserver?.disconnect();
    this.routes?.unsubscribe();
    win?.removeEventListener('resize', this.queue);
    this.doc.removeEventListener('scroll', this.queue, true);
    this.doc.removeEventListener('pointerdown', this.limitPointer, true);
  }
}
