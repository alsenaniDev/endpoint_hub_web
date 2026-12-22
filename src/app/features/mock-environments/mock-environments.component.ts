import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, forkJoin, of, Subject, takeUntil } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { LangService } from '../../core/services/lang.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { ApiResponse, SystemDto } from '../../core/models/models';
import { MockApi, MockEnvironment, MockOperation, MockScenario, Pagination } from './mock-api.service';
import { copy } from './mock-labels';

const pageDefaults = (): Pagination => ({
  items: '', pageParameter: '', sizeParameter: '', totalRecords: 30,
  defaultPage: 1, defaultPageSize: 10, itemSchemaPointer: ''
});
const MAX_FILE = 2 * 1024 * 1024;
const valueOf = <T>(response: ApiResponse<T>): T => {
  if (!response.success || response.data == null) throw new Error('Invalid response');
  return response.data;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './mock-environments.component.html',
  styleUrls: ['./mock-environments.component.scss']
})
export class MockEnvironmentsComponent implements OnInit {
  private readonly api = inject(MockApi);
  private readonly directory = inject(ApiService);
  private readonly org = inject(OrganizationContextService);
  private readonly lang = inject(LangService);
  private readonly destroy = inject(DestroyRef);
  private readonly cancel = new Subject<void>();
  private generation = 0;
  private loadedScope: string | null = null;
  private fileTicket = 0;

  readonly systems = signal<SystemDto[]>([]);
  readonly environments = signal<MockEnvironment[]>([]);
  readonly details = signal<MockEnvironment | null>(null);
  readonly operation = signal<MockOperation | null>(null);
  readonly credentials = signal<{schemeName: string; secret: string} | null>(null);
  readonly error = signal<keyof typeof copy | null>(null);
  readonly notice = signal<keyof typeof copy | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly fileName = signal('');
  filterSystem = '';
  selectedId = '';
  newSystem = '';
  newName = '';
  showCreate = false;
  search = '';
  publicConsent = false;
  origins = '';
  confirmDelete = false;
  credsConfirm = '';
  scenario: MockScenario | null = null;
  usePagination = false;
  pagination = pageDefaults();
  private upload: File | null = null;

  t(key: keyof typeof copy): string { return copy[key][this.lang.lang() === 'ar' ? 1 : 0]; }

  ngOnInit(): void {
    this.org.scopeChanges$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.resetScope());
    this.org.changes$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.loadScope());
    this.destroy.onDestroy(() => this.resetScope());
    this.loadScope();
  }

  private allowed(): boolean {
    return this.org.ready() && this.org.canMutate() && this.org.hasPermission('environments.manage');
  }

  private loadScope(): void {
    const id = this.org.activeOrganizationId();
    if (!this.allowed() || !id || id === this.loadedScope) return;
    this.loadedScope = id;
    void this.load();
  }

  private resetScope(): void {
    this.generation++;
    this.fileTicket++;
    this.cancel.next();
    this.loadedScope = null;
    this.details.set(null); this.operation.set(null);
    this.environments.set([]); this.systems.set([]);
    this.credentials.set(null); this.error.set(null); this.notice.set(null);
    this.loading.set(false); this.busy.set(false);
    this.filterSystem = ''; this.selectedId = ''; this.search = '';
    this.newSystem = ''; this.newName = ''; this.fileName.set(''); this.upload = null;
    this.showCreate = false; this.confirmDelete = false; this.credsConfirm = '';
    this.publicConsent = false; this.origins = '';
    this.scenario = null; this.usePagination = false; this.pagination = pageDefaults();
  }

  async load(): Promise<void> {
    if (!this.allowed() || this.loading() || this.busy()) return;
    const current = this.generation;
    this.loading.set(true); this.error.set(null);
    try {
      const [systems, environments] = await firstValueFrom(forkJoin([
        this.org.hasPermission('systems.view')
          ? this.directory.getSystems(undefined, undefined, 1, 100)
          : of({success: true, data: {items: [] as SystemDto[]}}), this.api.list()
      ]).pipe(takeUntil(this.cancel), takeUntilDestroyed(this.destroy)));
      if (current !== this.generation) return;
      this.systems.set(valueOf(systems).items);
      this.environments.set(valueOf(environments));
    } catch {
      if (current === this.generation) this.error.set('loadError');
    } finally {
      if (current === this.generation) this.loading.set(false);
    }
  }

  async select(id: string): Promise<void> {
    if (this.busy() || !this.allowed()) return;
    this.selectedId = id; this.details.set(null); this.search = '';
    this.pickOperation(null); this.confirmDelete = false;
    if (!id) return;
    await this.submit('loadError', async (current) => {
      const result = valueOf(await this.scoped(this.api.get(id)));
      if (current !== this.generation) return;
      this.showDetails(result);
    });
  }

  toggleCreate(): void {
    this.showCreate = !this.showCreate;
    this.fileTicket++;
    this.upload = null;
    this.fileName.set('');
    this.error.set(null);
  }

  filterChanged(): void { void this.select(''); }
  systemName(id: string): string { return this.systems().find(system => system.id === id)?.name ?? this.t('system'); }
  shownEnvironments(): MockEnvironment[] {
    return this.environments().filter(item => !this.filterSystem || item.systemId === this.filterSystem);
  }
  shownOperations(): MockOperation[] {
    const query = this.search.trim().toLocaleLowerCase();
    return (this.details()?.operations ?? []).filter(op =>
      !query || `${op.method} ${op.path} ${op.summary ?? ''}`.toLocaleLowerCase().includes(query));
  }

  async selectFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    const ticket = ++this.fileTicket;
    this.upload = null; this.fileName.set(''); this.error.set(null);
    if (!file) return;
    if (!/\.json$/i.test(file.name) || !file.size || file.size > MAX_FILE) { this.error.set('invalidFile'); return; }
    try {
      const data = JSON.parse(await file.text());
      if (ticket !== this.fileTicket) return;
      if (!data || Array.isArray(data) || (!data.openapi && data.swagger !== '2.0') ||
          !data.paths || typeof data.paths !== 'object' || Array.isArray(data.paths)) throw new Error('Not OpenAPI');
      this.upload = file; this.fileName.set(file.name);
    } catch { if (ticket === this.fileTicket) this.error.set('invalidFile'); }
  }

  validCreate(): boolean {
    return !!this.upload && this.newName.trim().length > 0 && this.newName.trim().length <= 120 &&
      this.systems().some(system => system.id === this.newSystem);
  }

  async create(): Promise<void> {
    const file = this.upload;
    if (!file || !this.validCreate()) return;
    await this.submit('createError', async (current) => {
      const result = valueOf(await this.scoped(this.api.create(this.newSystem, this.newName.trim(), file)));
      if (current !== this.generation) return;
      this.environments.update(items => [...items, result]);
      this.showCreate = false; this.newName = ''; this.upload = null; this.fileName.set('');
      this.filterSystem = '';
      this.selectedId = result.id;
      this.notice.set('created');
      const detail = Array.isArray(result.operations) ? result : valueOf(await this.scoped(this.api.get(result.id)));
      if (current === this.generation) this.showDetails(detail);
    });
  }

  pickOperation(op: MockOperation | null): void {
    this.operation.set(op); this.credentials.set(null); this.credsConfirm = '';
    const first = op ? this.statusOptions(op)[0] : undefined;
    this.scenario = op ? { statusCode: first ?? 0, source: 'Generated', delayMilliseconds: 0, ...op.scenario } : null;
    this.usePagination = !!op?.scenario?.pagination;
    this.pagination = this.usePagination ? { ...op!.scenario!.pagination! } : pageDefaults();
  }

  statusOptions(op: MockOperation): number[] {
    const statuses = op.documentedStatuses ?? [];
    const accepted = Array.from({length: 400}, (_, i) => i + 200)
      .filter(code => statuses.some(item => item === String(code) || item.toUpperCase() === `${Math.floor(code / 100)}XX` || item.toLowerCase() === 'default'));
    return [...accepted.filter(code => statuses.includes(String(code))), ...accepted.filter(code => !statuses.includes(String(code)))];
  }

  validScenario(): boolean {
    const s = this.scenario, op = this.operation();
    if (!s || !op || !this.statusOptions(op).includes(s.statusCode) ||
        !Number.isInteger(s.delayMilliseconds) || s.delayMilliseconds < 0 || s.delayMilliseconds > 60000) return false;
    if (s.source === 'CustomJson') {
      if (!s.customJson || s.customJson.length > 262144) return false;
      try { JSON.parse(s.customJson); } catch { return false; }
    }
    if (s.source === 'Generated' && !this.usePagination && s.arrayItems != null &&
      (!Number.isInteger(s.arrayItems) || s.arrayItems < 0 || s.arrayItems > 100)) return false;
    if (s.source === 'Generated' && this.usePagination) {
      const p = this.pagination;
      if (!p.items.startsWith('/') || (p.itemSchemaPointer && !p.itemSchemaPointer.startsWith('#/')) || !p.pageParameter.trim() || !p.sizeParameter.trim() ||
          p.pageParameter.trim() === p.sizeParameter.trim() ||
          !Number.isInteger(p.totalRecords) || p.totalRecords < 0 || p.totalRecords > 10000 ||
          !Number.isInteger(p.defaultPage) || p.defaultPage < 1 ||
          !Number.isInteger(p.defaultPageSize) || p.defaultPageSize < 1 || p.defaultPageSize > 100) return false;
      if ([p.totalCount, p.pageNumber, p.pageSize, p.totalPages].some(value => value && !value.startsWith('/'))) return false;
    }
    return true;
  }

  async saveScenario(): Promise<void> {
    const m = this.details(), op = this.operation(), s = this.scenario;
    if (!m || !op || !s || !this.validScenario()) return;
    const p = this.pagination;
    const payload: MockScenario = {
      statusCode: s.statusCode, source: s.source, delayMilliseconds: s.delayMilliseconds,
      mediaType: s.mediaType?.trim() || undefined,
      customJson: s.source === 'CustomJson' ? s.customJson : undefined,
      arrayItems: s.source === 'Generated' && !this.usePagination ? s.arrayItems ?? undefined : undefined,
      pagination: s.source === 'Generated' && this.usePagination ? {
        ...p, pageParameter: p.pageParameter.trim(), sizeParameter: p.sizeParameter.trim(),
        totalCount: p.totalCount?.trim() || undefined, pageNumber: p.pageNumber?.trim() || undefined,
        pageSize: p.pageSize?.trim() || undefined, totalPages: p.totalPages?.trim() || undefined
      } : undefined
    };
    await this.submit('saveError', async (current) => {
      const result = await this.scoped(this.api.scenario(m.id, op, payload));
      if (!result.success) throw new Error('Failed');
      if (current !== this.generation) return;
      this.details.set(result.data && Array.isArray(result.data.operations) ? result.data :
        { ...m, operations: m.operations?.map(item => item === op ? { ...item, scenario: payload } : item) });
      this.pickOperation(this.details()?.operations?.find(item => item.method === op.method && item.path === op.path) ?? null);
      this.notice.set('saved');
    });
  }

  hasAnonymousOperation(): boolean {
    return this.details()?.operations?.some(operation => operation.allowsAnonymous) ?? false;
  }

  allowedOrigins(): string[] | null {
    const values = [...new Set(this.origins.split(/\r?\n/).map(line => line.trim()).filter(Boolean))];
    if (values.length > 5) return null;
    try {
      return values.every(value => {
        const url = new URL(value);
        return url.origin === value && !url.username && !url.password &&
          (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost' && !!url.port));
      }) ? values : null;
    } catch { return null; }
  }

  async setEnabled(enabled: boolean): Promise<void> {
    const m = this.details();
    const allowedOrigins = this.allowedOrigins();
    if (!m || (enabled && (!allowedOrigins || !this.canActivate()))) return;
    await this.submit('activationError', async (current) => {
      const allowAnonymous = enabled && this.hasAnonymousOperation() && this.publicConsent;
      const result = await this.scoped(this.api.activation(m.id, enabled, allowAnonymous, enabled ? allowedOrigins! : m.allowedOrigins ?? []));
      if (!result.success) throw new Error('Failed');
      if (current !== this.generation) return;
      const updated = { ...m, ...(result.data ?? {}), isEnabled: enabled, allowAnonymous, allowedOrigins: enabled ? allowedOrigins! : m.allowedOrigins ?? [], baseUrl: enabled ? result.data?.baseUrl ?? m.baseUrl : null };
      this.details.set(updated);
      this.environments.update(items => items.map(item => item.id === m.id ? updated : item));
      this.publicConsent = false;
      this.notice.set(enabled ? 'enabledNotice' : 'disabledNotice');
    });
  }

  canActivate(): boolean {
    return this.allowedOrigins() !== null && (!this.hasAnonymousOperation() || this.publicConsent);
  }

  async generateCredential(scheme: string): Promise<void> {
    const m = this.details();
    if (!m || this.credsConfirm !== scheme) return;
    this.credentials.set(null); this.credsConfirm = '';
    await this.submit('credentialError', async (current) => {
      const result = valueOf(await this.scoped(this.api.credential(m.id, scheme)));
      if (current === this.generation) this.credentials.set(result);
    });
  }

  async remove(): Promise<void> {
    const m = this.details();
    if (!m || !this.confirmDelete) return;
    await this.submit('deleteError', async (current) => {
      const result = await this.scoped(this.api.remove(m.id));
      if (!result.success) throw new Error('Failed');
      if (current !== this.generation) return;
      this.environments.update(items => items.filter(item => item.id !== m.id));
      this.details.set(null); this.selectedId = ''; this.pickOperation(null); this.confirmDelete = false;
      this.notice.set('deleted');
    });
  }

  async downloadContract(): Promise<void> {
    const m = this.details();
    if (!m?.isEnabled) return;
    await this.submit('contractError', async (current) => {
      const blob = await this.scoped(this.api.contract(m.id));
      if (current !== this.generation) return;
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url; link.download = 'mock-openapi.json'; link.rel = 'noopener';
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });
  }

  usableUrl(url?: string | null): string | null {
    if (!url) return null;
    try { const parsed = new URL(url); return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? url : null; }
    catch { return null; }
  }

  async copyValue(value: string): Promise<void> {
    const current = this.generation;
    try {
      await navigator.clipboard.writeText(value);
      if (current === this.generation) this.notice.set('copied');
    } catch {
      if (current === this.generation) this.error.set('copyError');
    }
  }

  private scoped<T>(stream: import('rxjs').Observable<T>): Promise<T> {
    return firstValueFrom(stream.pipe(takeUntil(this.cancel), takeUntilDestroyed(this.destroy)));
  }

  private showDetails(details: MockEnvironment): void {
    this.details.set(details); this.publicConsent = false;
    this.origins = (details.allowedOrigins ?? []).join('\n');
  }

  private async submit(errorKey: keyof typeof copy, work: (current: number) => Promise<void>): Promise<void> {
    if (!this.allowed() || this.busy()) return;
    const current = this.generation;
    this.busy.set(true); this.error.set(null); this.notice.set(null);
    try { await work(current); }
    catch { if (current === this.generation) this.error.set(errorKey); }
    finally { if (current === this.generation) this.busy.set(false); }
  }
}
