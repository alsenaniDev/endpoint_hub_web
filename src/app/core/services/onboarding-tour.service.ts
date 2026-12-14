import { computed, inject, Injectable, Injector, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { organizationOwnerRoleId } from '../models/organization';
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
  readonly replay: boolean;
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
  private readonly injector = inject(Injector);
  private readonly welcome = signal<{ userId: string; organizationId: string; revision: number; index: number; replay: boolean } | null>(null);
  private welcomeRequest = 0;
  readonly welcomePrompt = computed(() => {
    const pending = this.welcome();
    return pending && this.sameWelcomeContext(pending) ? pending : null;
  });

  readonly active = computed(() => {
    const session = this.state();
    if (!session || !this.context.canMutate() || this.context.activeOrganizationId() !== session.organizationId ||
        this.auth.currentUser()?.userId !== session.userId || this.context.revision() !== session.revision) return null;
    return session;
  });

  canOfferWelcome(organizationId: string | null): boolean {
    return !!organizationId && this.context.activeOrganizationId() === organizationId && this.context.canMutate() &&
      this.context.membership()?.role.id === organizationOwnerRoleId &&
      ['teams.view', 'teams.manage', 'systems.view', 'systems.manage', 'environments.view',
        'environments.manage', 'endpoints.view'].every(permission => this.context.hasPermission(permission));
  }

  async offerWelcome(organizationId: string, requested = false): Promise<void> {
    const userId = this.auth.currentUser()?.userId;
    if (!userId || this.active() || (this.welcomePrompt() && this.welcomePrompt()?.organizationId === organizationId) ||
        !this.canOfferWelcome(organizationId) || (!requested && !this.canAutoStart(organizationId))) return;
    const scope = { userId, organizationId, revision: this.context.revision() };
    if (!this.sameWelcomeContext(scope)) return;
    const request = ++this.welcomeRequest;
    const stillCurrent = () => request === this.welcomeRequest && this.sameWelcomeContext(scope);
    const utcTime = (date: string) => Date.parse(/(?:z|[+-]\d{2}:?\d{2})$/i.test(date) ? date : date + 'Z');
    try {
      const api = this.injector.get(ApiService);
      // Automatic onboarding is limited to the Free starter experience.
      // Opening Help explicitly does not change access to any underlying action.
      if (!requested) {
        const reply = await firstValueFrom(api.getCurrentSubscription());
        const plan = reply.success ? reply.data : null;
        if (!stillCurrent() || !plan || plan.organizationId !== organizationId || plan.planCode.toLowerCase() !== 'free' ||
            !Number.isInteger(plan.planVersion) || plan.planVersion < 3 || !['active', '2'].includes(String(plan.status).toLowerCase()) ||
            !(utcTime(plan.startsAt) <= Date.now()) || (plan.accessEndsAt && !(utcTime(plan.accessEndsAt) > Date.now()))) return;
      }
      const usageReply = await firstValueFrom(api.getCurrentSubscriptionUsage());
      if (!stillCurrent() || !usageReply.success || !usageReply.data) return;
      const usage = usageReply.data;
      const counts = [usage.teams, usage.systems, usage.environments, usage.endpoints];
      if (!counts.every(count => Number.isSafeInteger(count) && count >= 0)) return;
      const index = counts.findIndex(count => count === 0);
      if (index < 0 && !requested) { this.markSeen(organizationId); return; }
      this.welcome.set({ ...scope, index: Math.max(0, index), replay: index < 0 });
    } catch { /* Optional onboarding must not block entry to the workspace. */ }
  }

  cancelPendingWelcome(): void { this.welcomeRequest++; }

  dismissWelcome(): void {
    const prompt = this.welcomePrompt();
    if (prompt) this.markSeen(prompt.organizationId);
    this.welcome.set(null);
  }

  startWelcome(): void {
    const prompt = this.welcomePrompt();
    if (!prompt) return;
    this.dismissWelcome();
    this.start(prompt.index, prompt.replay);
  }

  private sameWelcomeContext(scope: { userId: string; organizationId: string; revision: number }): boolean {
    return this.router.url.startsWith('/workbench/') && this.auth.currentUser()?.userId === scope.userId &&
      this.context.revision() === scope.revision && this.canOfferWelcome(scope.organizationId);
  }

  canAutoStart(organizationId: string): boolean {
    const userId = this.auth.currentUser()?.userId;
    if (!userId) return false;
    const key = this.storageKey(userId, organizationId);
    if (this.seenInSession.has(key)) return false;
    try { return localStorage.getItem(key) !== 'seen'; }
    catch { return true; }
  }

  start(index: number, replay = false): boolean {
    const step = TOUR_STEPS[index];
    const userId = this.auth.currentUser()?.userId;
    const organizationId = this.context.activeOrganizationId();
    if (!step || !userId || !organizationId || !this.context.canMutate()) return false;
    this.markSeen(organizationId);
    this.feedback.set(null);
    this.state.set({ step: step.key, organizationId, userId, revision: this.context.revision(), replay });
    this.openStep(this.stepRoute(step.key));
    return true;
  }

  markSeen(organizationId: string): void {
    const userId = this.auth.currentUser()?.userId;
    if (!userId) return;
    const key = this.storageKey(userId, organizationId);
    this.seenInSession.add(key);
    try { localStorage.setItem(key, 'seen'); } catch { /* Retain the in-memory marker. */ }
  }

  private stepRoute(step: TourStep): string {
    return this.active()?.replay && step === 'demo' ? '/workbench/endpoints' : TOUR_STEPS.find(item => item.key === step)!.route;
  }

  isStepPage(step: TourStep): boolean {
    return this.stepRoute(step) === this.router.url.split(/[?#]/)[0];
  }

  nextReplayStep(): void {
    const session = this.active();
    if (!session?.replay || !this.isStepPage(session.step)) return;
    const index = TOUR_STEPS.findIndex(item => item.key === session.step);
    const next = TOUR_STEPS[index + 1];
    if (!next) { this.stop(); return; }
    this.state.set({ ...session, step: next.key });
    this.openStep(this.stepRoute(next.key));
  }

  capture(step: TourStep): TourSession | null {
    const session = this.active();
    return session?.step === step && !session.replay && this.isStepPage(step) ? session : null;
  }

  advance(submitted: TourSession | null, demoEndpoint?: string): void {
    if (!submitted || submitted.replay || this.active() !== submitted || !this.isStepPage(submitted.step)) return;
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
