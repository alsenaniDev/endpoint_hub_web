import { EMPTY, NEVER, Subscription, TimeoutError, exhaustMap, expand, reduce, take, takeUntil, timeout, timer } from 'rxjs';
import { Component, OnInit, OnDestroy, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { EnvironmentDto, EnvironmentSyncStatus, SwaggerSourceDto, SyncSchedule, SwaggerBatchState, SyncLog } from '../../core/models/models';
import { LoadingComponent } from '../../shared/components/loading/loading.component';
import { TranslatePipe } from '../../core/pipes/translate.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { apiErrorKey, subscriptionRestrictionKey, swaggerSyncRestrictionKey } from '../../core/models/organization';
import { SideDrawerComponent } from '../../shared/components/side-drawer/side-drawer.component';
import { OpenApiIntakePanelComponent } from './openapi-intake-panel.component';

// ── Quick presets ─────────────────────────────────────────────────────────────
const PRESETS = [
  { key: 'swaggerSync.presetHourly', label: 'Every hour', cron: '0 * * * *', desc: 'Runs at the start of every hour' },
  { key: 'swaggerSync.presetSixHours', label: 'Every 6 hours', cron: '0 */6 * * *', desc: 'Runs every 6 hours' },
  { key: 'swaggerSync.presetDailyTwo', label: 'Daily at 2 AM', cron: '0 2 * * *', desc: 'Every day at 02:00 AM' },
  { key: 'swaggerSync.presetDailySix', label: 'Daily at 6 AM', cron: '0 6 * * *', desc: 'Every day at 06:00 AM' },
  { key: 'swaggerSync.presetWeekly', label: 'Weekly (Monday)', cron: '0 2 * * 1', desc: 'Every Monday at 02:00 AM' },
  { key: 'swaggerSync.presetCustom', label: 'Custom', cron: '', desc: 'Build your own schedule' },
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 30, 45];
const INTERVALS_HOUR = [1, 2, 3, 4, 6, 8, 12];
const MONTH_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

type Frequency = 'hourly' | 'every-n-hours' | 'daily' | 'weekly' | 'monthly';
type BatchTrackingState = SwaggerBatchState | 'starting' | 'timeout';
const BATCH_POLL_MS = 1500;
const BATCH_STATUS_TIMEOUT_MS = 10000;
const BATCH_TRACKING_TIMEOUT_MS = 120000;
const BATCH_MESSAGES: Record<BatchTrackingState, string> = {
  starting: 'swaggerSync.batchStarting',
  queued: 'swaggerSync.batchQueued',
  running: 'swaggerSync.batchRunning',
  completed: 'swaggerSync.batchCompleted',
  failed: 'swaggerSync.batchFailed',
  skipped: 'swaggerSync.batchSkipped',
  unavailable: 'swaggerSync.batchUnavailable',
  timeout: 'swaggerSync.batchTimeout'
};

@Component({
  selector: 'app-swagger-sync',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterModule, DropdownModule, LoadingComponent, TranslatePipe, SideDrawerComponent, OpenApiIntakePanelComponent],
  templateUrl: './swagger-sync.component.html',
  styleUrls: ['./swagger-sync.component.scss', './swagger-workspace.scss']
})
export class SwaggerSyncComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  auth = inject(AuthService);
  readonly organization = inject(OrganizationContextService);
  readonly readError = signal<string | null>(null);
  readonly isWorkbench = inject(Router).url.startsWith('/workbench');
  private readonly destroyRef = inject(DestroyRef);
  readonly selectedKey = signal<string | null>(null);
  readonly activeTab = signal<'source' | 'synchronization'>('source');
  readonly showSchedule = signal(false);
  readonly sourceSearch = signal('');
  readonly sourceMetadata = signal<SwaggerSourceDto | null>(null);
  readonly sourceError = signal<string | null>(null);
  readonly sourceLoading = signal(false);

  readonly pendingUrlAction = signal<{kind: 'sync' | 'pause'; environmentId: string; sourceId?: string; url: string} | null>(null);
  readonly urlActionBusy = signal(false);
  readonly pausedEnvironmentId = signal<string | null>(null);
  readonly urlActionNotice = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly intakeOpen = signal(false);
  readonly managedSource = signal<SwaggerSourceDto | null>(null);
  readonly deleteSourcePending = signal(false);
  readonly manageBusy = signal(false);
  readonly manageError = signal<string | null>(null);
  readonly intakeLoading = signal(false);
  readonly intakeError = signal<string | null>(null);
  readonly intakeEnvironmentId = signal<string | null>(null);
  readonly intakeTarget = computed(() => { const id = this.intakeEnvironmentId(); return id ? [id] : []; });
  readonly intakeEnvironments = signal<Array<{id: string; label: string}>>([]);
  readonly hasUrlSources = computed(() => this.statusList().some(source => this.isUrlSource(source)));
  isUrlSource(source: EnvironmentSyncStatus): boolean {
    const url = source.swaggerUrl?.trim().toLowerCase() ?? '';
    return url.startsWith('https://') || url.startsWith('http://');
  }
  openIntake(): void {
    if (!this.canConfigureSources() || this.intakeLoading()) return;
    this.intakeOpen.set(true);
    this.intakeLoading.set(true);
    this.intakeError.set(null);
    this.managedSource.set(null);
    const preferredEnvironmentId = this.selectedSource()?.environmentId;
    this.intakeEnvironmentId.set(null);
    this.intakeEnvironments.set([]);
    let page = 1;
    this.api.getEnvironments(undefined, page).pipe(
      expand(result => result.success && result.data?.hasNextPage ? this.api.getEnvironments(undefined, ++page) : EMPTY),
      reduce((all, result) => {
        if (!result.success || !result.data) throw new Error('Environment directory unavailable.');
        return [...all, ...result.data.items];
      }, [] as EnvironmentDto[]),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: items => {
        const environments = items.filter(e => e.isActive).map(e => ({ id: e.id, label: e.systemName + ' / ' + e.name }));
        this.intakeEnvironments.set(environments);
        if (this.intakeOpen() && environments.some(e => e.id === preferredEnvironmentId))
          this.intakeEnvironmentId.set(preferredEnvironmentId!);
        this.intakeLoading.set(false);
      },
      error: () => { this.intakeError.set('swaggerWorkspace.intakeLoadFailed'); this.intakeLoading.set(false); }
    });
  }
  closeIntake(): void {
    this.intakeOpen.set(false);
    this.intakeEnvironmentId.set(null);
    this.loadStatus();
  }
  openManageSource(): void {
    const source = this.sourceMetadata();
    const selected = this.selectedSource();
    if (!this.canConfigureSources() || !source || source.id !== selected?.swaggerSourceId || source.environmentId !== selected.environmentId) return;
    this.managedSource.set(source);
    this.deleteSourcePending.set(false);
    this.manageError.set(null);
  }

  closeManageSource(): void {
    if (this.manageBusy()) return;
    this.managedSource.set(null);
    this.deleteSourcePending.set(false);
    this.manageError.set(null);
    this.loadStatus();
  }

  deleteManagedSource(): void {
    const source = this.managedSource();
    if (!source || !this.deleteSourcePending() || this.manageBusy() || !this.canConfigureSources() ||
        !this.organization.requireMutation('environments.manage')) return;
    this.manageBusy.set(true);
    this.manageError.set(null);
    this.api.deleteSwaggerSource(source.environmentId, source.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.manageBusy.set(false);
        if (!result.success) { this.manageError.set(subscriptionRestrictionKey(result.message)); return; }
        this.closeManageSource();
      },
      error: (error: HttpErrorResponse) => {
        this.manageBusy.set(false);
        this.manageError.set(apiErrorKey(error.status));
      }
    });
  }

  readonly syncLogs = signal<SyncLog[]>([]);
  readonly logsLoading = signal(false);
  readonly logsError = signal<string | null>(null);
  readonly logsTotal = signal(0);
  private sourceGeneration = 0;
  readonly canRun = computed(() => this.organization.canMutate() && this.auth.hasPermission('swaggersync.run'));
  readonly canSchedule = computed(() => this.organization.canMutate() && this.auth.hasPermission('swaggersync.manageschedule'));
  readonly canReadSources = computed(() => this.auth.hasPermission('environments.view'));
  readonly canConfigureSources = computed(() => this.organization.canMutate() &&
    this.auth.hasPermission('environments.view') && this.auth.hasPermission('environments.manage'));
  readonly visibleSources = computed(() => {
    const query = this.sourceSearch().trim().toLowerCase();
    return this.statusList().filter(source => !query ||
      (this.organization.structuralOnly() ? `${source.environmentId} ${source.swaggerSourceId ?? ''}`
        : `${source.systemName} ${source.environmentName}`).toLowerCase().includes(query));
  });
  readonly selectedSource = computed<EnvironmentSyncStatus | null>(() =>
    this.statusList().find(source => this.sourceKey(source) === this.selectedKey()) ?? null);
  readonly sourceScopes = computed(() => {
    const selected = this.selectedSource();
    return selected ? [selected] : [];
  });
  readonly sourceKey = (source: EnvironmentSyncStatus): string =>
    `${source.environmentId}:${source.swaggerSourceId ?? 'legacy'}`;
  readonly trackSource = (_index: number, source: EnvironmentSyncStatus): string => this.sourceKey(source);

  selectSource(source: EnvironmentSyncStatus): void {
    this.selectedKey.set(this.sourceKey(source));
    this.sourceMetadata.set(null);
    this.sourceError.set(null);
    this.sourceLoading.set(false);
    this.syncLogs.set([]);
    this.logsError.set(null);
    this.logsTotal.set(0);
    this.logsLoading.set(false);
    const generation = ++this.sourceGeneration;
    if (this.activeTab() === 'synchronization') this.loadSyncLogs();
    if (!source.swaggerSourceId || !this.canReadSources()) return;
    this.sourceLoading.set(true);
    this.api.getSwaggerSources(source.environmentId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (generation !== this.sourceGeneration) return;
        if (response.success && response.data) {
          const metadata = response.data.find(item => item.id === source.swaggerSourceId);
          if (metadata) this.sourceMetadata.set(metadata);
          else this.sourceError.set('org.unavailable');
        } else this.sourceError.set('org.requestFailed');
        this.sourceLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (generation !== this.sourceGeneration) return;
        this.sourceError.set(apiErrorKey(error.status));
        this.sourceLoading.set(false);
      }
    });
  }

  openSynchronization(): void {
    this.activeTab.set('synchronization');
    this.loadSyncLogs();
  }

  loadSyncLogs(): void {
    const source = this.selectedSource();
    if (!source || !this.auth.hasPermission('swaggersync.view')) return;
    const generation = this.sourceGeneration;
    this.logsLoading.set(true);
    this.logsError.set(null);
    this.api.getSyncLogs(source.environmentId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (generation !== this.sourceGeneration) return;
        if (response.success && response.data) {
          this.syncLogs.set(response.data.items);
          this.logsTotal.set(response.data.totalCount);
        } else this.logsError.set('org.requestFailed');
        this.logsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (generation !== this.sourceGeneration) return;
        this.logsError.set(apiErrorKey(error.status));
        this.logsLoading.set(false);
      }
    });
  }

  presets = PRESETS;

  // Schedule state
  scheduleEnabled = false;
  readonly scheduleLoading = signal(true);
  readonly scheduleUnavailable = signal<string | null>(null);
  readonly scheduleAllowance = signal<SyncSchedule | null>(null);
  selectedPreset = 'Daily at 2 AM';
  cronExpression = '0 2 * * *';
  cronLabel = 'Every day at 02:00';
  savingSchedule = signal(false);
  scheduleSaved = signal(false);
  scheduleError = signal<string | null>(null);

  // Custom builder state
  frequency: Frequency = 'daily';
  customHour = 2;
  customMinute = 0;
  customWeekday = 1;       // Monday
  customMonthDay = 1;
  customIntervalH = 6;

  // Data arrays for template
  weekdays = WEEKDAYS;
  hours = HOURS;
  hourOptions = HOURS.map(h => ({ label: String(h).padStart(2, '0') + ':00', value: h }));
  monthDayOptions = MONTH_DAYS.map(d => ({ label: String(d), value: d }));
  minutes = MINUTES;
  intervalHours = INTERVALS_HOUR;
  monthDays = MONTH_DAYS;

  // Status state
  statusList = signal<EnvironmentSyncStatus[]>([]);
  loadingStatus = signal(true);
  running = signal(false);
  syncingEnvId = signal<string | null>(null);

  readonly batchState = signal<BatchTrackingState | null>(null);
  readonly batchMessage = computed(() => {
    const state = this.batchState();
    return state ? BATCH_MESSAGES[state] : null;
  });
  private batchTracking: Subscription | null = null;
  private batchOrganizationId: string | null = null;
  private batchGeneration = 0;

  ngOnInit(): void {
    this.organization.scopeChanges$?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.resetBatchTracking());
    this.organization.changes$?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.batchOrganizationId && !this.hasBatchScope(this.batchOrganizationId)) this.resetBatchTracking();
    });
    if (this.canSchedule()) this.loadSchedule();
    this.loadStatus();
  }

  ngOnDestroy(): void {
    this.resetBatchTracking();
  }

  openSchedule(): void {
    this.showSchedule.set(true);
    this.loadSchedule();
  }

  loadSchedule(): void {
    this.scheduleLoading.set(true);
    this.api.getSyncSchedule().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: res => {
      this.scheduleLoading.set(false);
      if (!res.success || !res.data) { this.scheduleError.set(this.scheduleErrorKey(res.message)); return; }
      this.scheduleUnavailable.set(res.data.unavailableReason ? this.scheduleErrorKey(res.data.unavailableReason) : null);
      this.scheduleAllowance.set(res.data);
      this.scheduleEnabled = res.data.isEnabled;
      this.cronExpression = res.data.cronExpression;
      this.cronLabel = res.data.label;
      const preset = PRESETS.find(p => p.cron === res.data!.cronExpression);
      this.selectedPreset = preset?.label ?? 'Custom';
      if (!preset) this.parseCronIntoBuilder(res.data.cronExpression);
    }, error: (error: HttpErrorResponse) => {
      this.scheduleLoading.set(false);
      this.scheduleError.set(apiErrorKey(error.status));
    } });
  }

  loadStatus(): void {
    this.readError.set(null);
    this.loadingStatus.set(true);
    const organizationId = this.organization.activeOrganization()?.id;
    this.api.getAllSyncStatus().pipe(takeUntil(this.organization.scopeChanges$ ?? NEVER), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (this.organization.activeOrganization()?.id !== organizationId) return;
        if (res.success && res.data) {
          this.statusList.set(res.data);
          if (this.isWorkbench && !this.selectedSource()) {
            this.selectedKey.set(null);
            this.sourceMetadata.set(null);
            ++this.sourceGeneration;
            this.sourceLoading.set(false);
            if (res.data.length) this.selectSource(res.data[0]);
          }
        }
        else this.readError.set('org.requestFailed');
        this.loadingStatus.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (this.organization.activeOrganization()?.id !== organizationId) return;
        this.readError.set(apiErrorKey(error.status)); this.loadingStatus.set(false);
      }
    });
  }

  onEnabledToggle(event: Event): void {
    const input = event.target as HTMLInputElement;
    const enabled = input.checked;
    input.checked = this.scheduleEnabled;
    if (this.scheduleLoading() || this.savingSchedule() || enabled === this.scheduleEnabled ||
      (enabled && this.scheduleUnavailable())) return;
    this.saveSchedule(enabled);
  }

  private reportScheduleSaveError(message?: string): void {
    const key = this.scheduleErrorKey(message);
    if (message && /entitlement\.|subscription\.|scheduler\.unavailable/.test(message)) this.scheduleUnavailable.set(key);
    else this.scheduleError.set(key);
  }

  selectedPresetKey(): string | undefined {
    return PRESETS.find(p => p.cron && p.label === this.selectedPreset)?.key;
  }

  private scheduleErrorKey(message?: string): string {
    if (message?.includes('scheduler.unavailable')) return 'swaggerSync.scheduleServiceUnavailable';
    if (/entitlement\.(not_included|disabled)/.test(message ?? ""))
      return "swaggerSync.schedulePlanUnavailable";
    return subscriptionRestrictionKey(message);
  }

  selectPreset(p: typeof PRESETS[0]): void {
    this.selectedPreset = p.label;
    if (p.cron) {
      this.cronExpression = p.cron;
      this.cronLabel = p.desc;
    } else {
      // Entering Custom — build from current builder state
      this.buildCron();
    }
  }

  setFrequency(f: Frequency): void {
    this.frequency = f;
    this.buildCron();
  }

  buildCron(): void {
    const h = this.customHour;
    const m = this.customMinute;
    const pad = (n: number) => String(n).padStart(2, '0');
    const timeStr = `${pad(h)}:${pad(m)}`;

    switch (this.frequency) {
      case 'hourly':
        this.cronExpression = '0 * * * *';
        this.cronLabel = 'Every hour';
        break;
      case 'every-n-hours':
        this.cronExpression = `0 */${this.customIntervalH} * * *`;
        this.cronLabel = `Every ${this.customIntervalH} hours`;
        break;
      case 'daily':
        this.cronExpression = `${m} ${h} * * *`;
        this.cronLabel = `Every day at ${timeStr}`;
        break;
      case 'weekly': {
        const day = WEEKDAYS[this.customWeekday];
        this.cronExpression = `${m} ${h} * * ${this.customWeekday}`;
        this.cronLabel = `Every ${day} at ${timeStr}`;
        break;
      }
      case 'monthly':
        this.cronExpression = `${m} ${h} ${this.customMonthDay} * *`;
        this.cronLabel = `Every month on day ${this.customMonthDay} at ${timeStr}`;
        break;
    }
  }

  /** Try to reverse-map a stored cron into builder controls (best-effort). */
  private parseCronIntoBuilder(cron: string): void {
    const parts = cron.trim().split(/\s+/);
    if (parts.length !== 5) return;
    const [min, hour, dom, , dow] = parts;

    if (hour === '*' && min === '0') { this.frequency = 'hourly'; }
    else if (hour.startsWith('*/')) { this.frequency = 'every-n-hours'; this.customIntervalH = parseInt(hour.slice(2)) || 6; }
    else if (dom !== '*') { this.frequency = 'monthly'; this.customMonthDay = parseInt(dom) || 1; this.customHour = parseInt(hour) || 0; this.customMinute = parseInt(min) || 0; }
    else if (dow !== '*') { this.frequency = 'weekly'; this.customWeekday = parseInt(dow) || 1; this.customHour = parseInt(hour) || 0; this.customMinute = parseInt(min) || 0; }
    else { this.frequency = 'daily'; this.customHour = parseInt(hour) || 0; this.customMinute = parseInt(min) || 0; }
  }

  saveSchedule(enabled = this.scheduleEnabled): void {
    if (!this.organization.requireMutation('swaggersync.manageschedule') || this.scheduleLoading() ||
      this.savingSchedule() || (enabled && this.scheduleUnavailable())) return;
    this.savingSchedule.set(true);
    this.scheduleSaved.set(false);
    this.scheduleError.set(null);

    const payload: SyncSchedule = {
      isEnabled: enabled,
      cronExpression: this.cronExpression,
      label: this.cronLabel
    };

    this.api.updateSyncSchedule(payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.savingSchedule.set(false);
        if (res.success) {
          this.scheduleEnabled = res.data?.isEnabled ?? enabled;
          this.scheduleSaved.set(true);
          setTimeout(() => this.scheduleSaved.set(false), 3000);
        } else {
          this.reportScheduleSaveError(res.message);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.savingSchedule.set(false);
        const message = error.error?.message;
        if (typeof message === 'string' && /entitlement\.|subscription\.|scheduler\.unavailable/.test(message)) this.reportScheduleSaveError(message);
        else this.scheduleError.set(apiErrorKey(error.status));
      }
    });
  }

  runNow(): void {
    if (!this.organization.requireMutation('swaggersync.run') || this.running()) return;
    if (!this.hasUrlSources()) {
      this.actionError.set('swaggerWorkspace.noUrlSourcesToRun');
      return;
    }
    const organizationId = this.organization.activeOrganization()?.id;
    if (!organizationId || !this.hasBatchScope(organizationId)) return;
    this.resetBatchTracking();
    const generation = this.batchGeneration;
    const tracking = new Subscription();
    this.batchTracking = tracking;
    this.batchOrganizationId = organizationId;
    this.running.set(true);
    this.batchState.set('starting');
    this.actionError.set(null);

    // Enqueue once; the returned job ID is only used for read-only status requests.
    tracking.add(this.api.triggerAllSync().pipe(take(1), timeout({ first: 30000 })).subscribe({
      next: response => {
        if (!this.isCurrentBatch(generation, organizationId)) return;
        if (!response.success) {
          this.resetBatchTracking();
          this.actionError.set(swaggerSyncRestrictionKey(response.message) ??
            (response.message?.startsWith('Subscription restriction:') ? 'subscription.featureUnavailable' : 'org.requestFailed'));
          return;
        }
        if (typeof response.data !== 'string' || !response.data.trim()) {
          this.finishBatch('unavailable', false);
          return;
        }
        this.batchState.set('queued');
        this.pollBatchStatus(response.data, generation, organizationId, tracking);
      },
      error: error => {
        if (!this.isCurrentBatch(generation, organizationId)) return;
        // A timed out/disconnected enqueue may have reached the server. Never replay it.
        if (error instanceof TimeoutError || error.status === 0) {
          this.finishBatch('unavailable', false);
          return;
        }
        this.resetBatchTracking();
        this.actionError.set(swaggerSyncRestrictionKey(error.error?.message) ??
          (error.status === 409 || error.status === 503
            ? 'swaggerWorkspace.bulkUnavailable' : apiErrorKey(error.status, error.error?.message)));
      },
      complete: () => {
        if (this.isCurrentBatch(generation, organizationId) && this.batchState() === 'starting')
          this.finishBatch('unavailable', false);
      }
    }));
  }

  private pollBatchStatus(jobId: string, generation: number, organizationId: string, tracking: Subscription): void {
    tracking.add(timer(0, BATCH_POLL_MS).pipe(
      // Do not overlap calls if a status request takes longer than the polling interval.
      exhaustMap(() => this.isCurrentBatch(generation, organizationId)
        ? this.api.getRunAllSyncStatus(jobId).pipe(take(1), timeout({ first: BATCH_STATUS_TIMEOUT_MS }))
        : EMPTY),
      takeUntil(timer(BATCH_TRACKING_TIMEOUT_MS))
    ).subscribe({
      next: response => {
        if (!this.isCurrentBatch(generation, organizationId)) return;
        const status = response.success ? response.data : null;
        if (status?.terminal === false && (status.state === 'queued' || status.state === 'running')) {
          this.batchState.set(status.state);
          return;
        }
        if (status?.terminal === true &&
            (status.state === 'completed' || status.state === 'failed' || status.state === 'skipped')) {
          this.finishBatch(status.state, true);
          return;
        }
        // An unavailable/invalid status does not prove that the queued work has ended.
        this.finishBatch('unavailable', false);
      },
      error: () => {
        if (this.isCurrentBatch(generation, organizationId)) this.finishBatch('unavailable', false);
      },
      complete: () => {
        if (this.isCurrentBatch(generation, organizationId)) this.finishBatch('timeout', false);
      }
    }));
  }

  private hasBatchScope(organizationId: string): boolean {
    return this.organization.activeOrganization()?.id === organizationId &&
      this.organization.canMutate() && this.auth.hasPermission('swaggersync.run');
  }

  private isCurrentBatch(generation: number, organizationId: string): boolean {
    if (generation !== this.batchGeneration || !this.running()) return false;
    if (!this.hasBatchScope(organizationId)) {
      this.resetBatchTracking();
      return false;
    }
    return true;
  }

  private resetBatchTracking(): void {
    ++this.batchGeneration;
    this.batchTracking?.unsubscribe();
    this.batchTracking = null;
    this.batchOrganizationId = null;
    this.running.set(false);
    this.batchState.set(null);
  }

  private finishBatch(state: BatchTrackingState, refresh: boolean): void {
    ++this.batchGeneration;
    this.batchTracking?.unsubscribe();
    this.batchTracking = null;
    this.running.set(false);
    this.batchState.set(state);
    if (refresh) this.loadStatus();
  }

  openUrlAction(source: EnvironmentSyncStatus, kind: 'sync' | 'pause'): void {
    if (this.urlActionBusy() || !this.isUrlSource(source) || !source.swaggerUrl) return;
    if (kind === 'sync' ? !this.canRun() : !this.canConfigureSources() || !source.swaggerSourceId) return;
    this.actionError.set(null);
    this.urlActionNotice.set(null);
    this.pausedEnvironmentId.set(null);
    this.pendingUrlAction.set({kind, environmentId: source.environmentId, sourceId: source.swaggerSourceId, url: source.swaggerUrl});
  }

  closeUrlAction(): void {
    if (!this.urlActionBusy()) this.pendingUrlAction.set(null);
  }

  confirmUrlAction(): void {
    const pending = this.pendingUrlAction();
    if (!pending || this.urlActionBusy()) return;
    const permission = pending.kind === 'sync' ? 'swaggersync.run' : 'environments.manage';
    if (!this.organization.requireMutation(permission)) return;
    this.urlActionBusy.set(true);

    if (pending.kind === 'pause' && pending.sourceId) {
      this.api.pauseSwaggerUrlSource(pending.environmentId, pending.sourceId, pending.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => this.finishUrlAction(response.success, response.message, 'swaggerWorkspace.sourcePaused'),
        error: (error: HttpErrorResponse) => this.failUrlAction(error)
      });
      return;
    }
    this.api.syncReviewedSwagger(pending.environmentId, pending.sourceId, pending.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => this.finishUrlAction(response.success, response.message),
      error: (error: HttpErrorResponse) => this.failUrlAction(error)
    });
  }

  private finishUrlAction(success: boolean, message?: string, notice?: string): void {
    const action = this.pendingUrlAction();
    this.urlActionBusy.set(false);
    this.pendingUrlAction.set(null);
    if (success) {
      if (notice && action?.kind === 'pause') {
        this.urlActionNotice.set(notice);
        this.pausedEnvironmentId.set(action.environmentId);
      }
    } else {
      this.actionError.set(message === 'swaggerWorkspace.reviewedSourceChanged' ? message : (swaggerSyncRestrictionKey(message) ?? 'org.requestFailed'));
    }
    this.loadStatus();
  }

  private failUrlAction(error: HttpErrorResponse): void {
    this.urlActionBusy.set(false);
    this.pendingUrlAction.set(null);
    this.actionError.set(swaggerSyncRestrictionKey(error.error?.message) ?? (error.status === 409 ? 'swaggerWorkspace.reviewedSourceChanged' : apiErrorKey(error.status)));
    if (error.status === 409) this.loadStatus();
  }

  syncEnv(s: EnvironmentSyncStatus): void {
    if (!this.organization.requireMutation('swaggersync.run')) return;
    this.syncingEnvId.set(s.environmentId);
    this.actionError.set(null);
    this.api.syncSwagger(s.environmentId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.syncingEnvId.set(null);
        if (response.success) this.loadStatus();
        else this.actionError.set(swaggerSyncRestrictionKey(response.message) ?? 'org.requestFailed');
      },
      error: (error: HttpErrorResponse) => { this.syncingEnvId.set(null); this.actionError.set(swaggerSyncRestrictionKey(error.error?.message) ?? apiErrorKey(error.status)); }
    });
  }
}
