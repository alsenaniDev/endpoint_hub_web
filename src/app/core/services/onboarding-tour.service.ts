import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { OrganizationContextService } from './organization-context.service';

export const TOUR_STEPS = [
  { key: 'team', route: '/workbench/teams' },
  { key: 'system', route: '/workbench/systems' },
  { key: 'environment', route: '/workbench/environments' },
  { key: 'demo', route: '/workbench/environments' }
] as const;
export type TourStep = typeof TOUR_STEPS[number]['key'];

interface TourSession {
  readonly step: TourStep;
  readonly userId: string;
  readonly organizationId: string;
  readonly revision: number;
}

@Injectable({ providedIn: 'root' })
export class OnboardingTourService {
  private readonly auth = inject(AuthService);
  private readonly context = inject(OrganizationContextService);
  private readonly router = inject(Router);
  private readonly state = signal<TourSession | null>(null);
  private completion: { session: TourSession; endpointId: string } | null = null;
  readonly feedback = signal<string | null>(null);
  private readonly seenInSession = new Set<string>();
  private armedOrganization: string | null = null;

  readonly active = computed(() => {
    const session = this.state();
    if (!session || !this.context.canMutate() || this.context.activeOrganizationId() !== session.organizationId ||
        this.auth.currentUser()?.userId !== session.userId || this.context.revision() !== session.revision) return null;
    return session;
  });

  arm(organizationId: string): void {
    // Only an explicit choice on the organization picker can auto-start a tour.
    this.armedOrganization = organizationId;
    this.stop();
  }

  takeAutoStart(organizationId: string): boolean {
    const armed = this.armedOrganization === organizationId;
    this.armedOrganization = null;
    return armed && this.canAutoStart(organizationId);
  }

  canAutoStart(organizationId: string): boolean {
    const userId = this.auth.currentUser()?.userId;
    if (!userId) return false;
    const key = this.storageKey(userId, organizationId);
    if (this.seenInSession.has(key)) return false;
    try { return localStorage.getItem(key) !== 'seen'; }
    catch { return true; }
  }

  start(index: number): boolean {
    const step = TOUR_STEPS[index];
    const userId = this.auth.currentUser()?.userId;
    const organizationId = this.context.activeOrganizationId();
    if (!step || !userId || !organizationId || !this.context.canMutate()) return false;
    this.markSeen(organizationId);
    this.feedback.set(null);
    this.state.set({ step: step.key, organizationId, userId, revision: this.context.revision() });
    this.openStep(step.route);
    return true;
  }

  markSeen(organizationId: string): void {
    const userId = this.auth.currentUser()?.userId;
    if (!userId) return;
    const key = this.storageKey(userId, organizationId);
    this.seenInSession.add(key);
    try { localStorage.setItem(key, 'seen'); } catch { /* Retain the in-memory marker. */ }
  }

  isStepPage(step: TourStep): boolean {
    return TOUR_STEPS.find(item => item.key === step)?.route === this.router.url.split(/[?#]/)[0];
  }

  capture(step: TourStep): TourSession | null {
    const session = this.active();
    return session?.step === step && this.isStepPage(step) ? session : null;
  }

  advance(submitted: TourSession | null, demoEndpoint?: string): void {
    if (!submitted || this.active() !== submitted || !this.isStepPage(submitted.step)) return;
    const index = TOUR_STEPS.findIndex(item => item.key === submitted.step);
    const next = TOUR_STEPS[index + 1];
    if (next) {
      this.state.set({ ...submitted, step: next.key });
      if (!this.isStepPage(next.key)) this.openStep(next.route);
    } else if (demoEndpoint) {
      this.stop();
      const completion = { session: submitted, endpointId: demoEndpoint };
      this.completion = completion;
      const clear = (): void => { if (this.completion === completion) this.completion = null; };
      void this.router.navigate(['/workbench/endpoints'], { queryParams: { demoEndpoint } })
        .then(opened => { if (!opened) clear(); }).catch(clear);
    }
  }

  consumeCompletion(endpointId: string): boolean {
    const completion = this.completion;
    if (!completion || completion.endpointId !== endpointId ||
        this.router.url.split(/[?#]/)[0] !== '/workbench/endpoints' ||
        this.auth.currentUser()?.userId !== completion.session.userId ||
        this.context.activeOrganizationId() !== completion.session.organizationId ||
        this.context.revision() !== completion.session.revision ||
        !this.context.canMutate()) return false;
    this.completion = null;
    return true;
  }

  report(submitted: TourSession | null, message: string | null): void {
    if (submitted && this.active() === submitted && this.isStepPage(submitted.step)) this.feedback.set(message);
  }

  stop(): void {
    this.completion = null;
    this.feedback.set(null);
    this.state.set(null);
  }

  private openStep(route: string): void {
    const navigation = this.state();
    void this.router.navigate([route], { queryParams: { from: 'tour' } }).then(opened => {
      if (!opened && this.state() === navigation && !this.activeOnCurrentPage()) this.stop();
    }).catch(() => { if (this.state() === navigation) this.stop(); });
  }

  private activeOnCurrentPage(): boolean {
    const session = this.active();
    return !!session && this.isStepPage(session.step);
  }

  private storageKey(userId: string, organizationId: string): string {
    return ['endpoints-hub', 'setup-tour-v1', userId, organizationId].join(':');
  }
}
