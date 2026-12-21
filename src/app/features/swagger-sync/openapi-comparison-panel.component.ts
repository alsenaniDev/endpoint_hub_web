import { CommonModule } from '@angular/common';
import { Component, OnDestroy, computed, signal } from '@angular/core';
import { TranslatePipe } from '../../core/pipes/translate.pipe';
import { compareOpenApiOperations, MAX_COMPARISON_BYTES } from './openapi-operation-comparison';
import type { ComparisonError, OpenApiOperationResult } from './openapi-operation-comparison';

type Side = 'previous' | 'next';
type PanelError = { side: Side; error: ComparisonError | 'readFailed' };

@Component({
  standalone: true,
  selector: 'app-openapi-comparison-panel',
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="comparison">
      <p>{{ 'openApiComparison.privacy' | t }}</p>
      <div class="file-fields">
        <label>
          <span>{{ 'openApiComparison.previous' | t }}</span>
          <input type="file" accept=".json,application/json" (change)="choose('previous', $event)" />
        </label>
        <label>
          <span>{{ 'openApiComparison.next' | t }}</span>
          <input type="file" accept=".json,application/json" (change)="choose('next', $event)" />
        </label>
      </div>
      <button type="button" class="api-button primary" [disabled]="!previous() || !next() || busy()"
        (click)="compare()">
        {{ (busy() ? 'common.loading' : 'openApiComparison.compare') | t }}
      </button>
      <p *ngIf="error() as issue" role="alert">
        <strong>{{ ('openApiComparison.' + issue.side) | t }}:</strong>
        {{ ('openApiComparison.error.' + issue.error) | t }}
      </p>
      <ng-container *ngIf="result() as report">
        <div *ngIf="report.ok">
          <p role="status">
            {{ 'openApiComparison.added' | t }}: {{ report.added.length }} ·
            {{ 'openApiComparison.removed' | t }}: {{ report.removed.length }} ·
            {{ 'openApiComparison.sameOperations' | t }}: {{ report.unchanged }}
          </p>
          <p *ngIf="!report.added.length && !report.removed.length">{{ 'openApiComparison.noOperationChanges' | t }}</p>
          <p>{{ 'openApiComparison.scope' | t }}</p>
          <div *ngFor="let group of groups()">
            <ng-container *ngIf="group.items.length">
              <h3>{{ group.title | t }}</h3>
              <ul class="operations" dir="ltr">
                <li *ngFor="let op of group.items"><code>{{ op.method }} {{ op.path }}</code></li>
              </ul>
              <p *ngIf="group.truncated">{{ 'openApiComparison.truncated' | t }}</p>
            </ng-container>
          </div>
        </div>
      </ng-container>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .comparison { display: grid; gap: 1rem; padding: 1rem; }
    p, h3, ul { margin: 0; }
    h3 { font-size: 1rem; margin-block-end: .35rem; }
    .file-fields { display: grid; gap: .75rem; }
    label { display: grid; gap: .35rem; min-width: 0; font-weight: 600; }
    input { width: 100%; max-width: 100%; }
    button { justify-self: start; padding: .55rem .85rem; border-radius: .65rem;
      color: var(--wb-ink, #172033); background: var(--wb-surface, #fff);
      border: 1px solid var(--wb-border, #9aa7b5); font: inherit; font-weight: 650; cursor: pointer; }
    button:disabled { opacity: .55; cursor: not-allowed; }
    .operations { padding-inline-start: 1.4rem; overflow-wrap: anywhere; }
  `]
})
export class OpenApiComparisonPanelComponent implements OnDestroy {
  readonly previous = signal<File | null>(null);
  readonly next = signal<File | null>(null);
  readonly busy = signal(false);
  readonly error = signal<PanelError | null>(null);
  readonly result = signal<OpenApiOperationResult | null>(null);
  private generation = 0;

  readonly groups = computed(() => {
    const report = this.result();
    if (!report?.ok) return [];
    return [
      { title: 'openApiComparison.removed', items: report.removed.slice(0, 100), truncated: report.removed.length > 100 },
      { title: 'openApiComparison.added', items: report.added.slice(0, 100), truncated: report.added.length > 100 },
    ];
  });

  choose(side: Side, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0] ?? null;
    this.generation++;
    this.busy.set(false);
    this.result.set(null);
    this.error.set(null);
    const target = side === 'previous' ? this.previous : this.next;
    if (file && file.size > MAX_COMPARISON_BYTES) {
      target.set(null);
      input.value = '';
      this.error.set({ side, error: 'tooLarge' });
    } else {
      target.set(file);
    }
  }

  ngOnDestroy(): void { this.generation++; }

  async compare(): Promise<void> {
    const previous = this.previous();
    const next = this.next();
    if (!previous || !next || this.busy()) return;
    const generation = ++this.generation;
    this.busy.set(true);
    this.error.set(null);
    this.result.set(null);
    let side: Side = 'previous';
    try {
      const previousContent = await previous.text();
      if (generation !== this.generation) return;
      side = 'next';
      const nextContent = await next.text();
      if (generation !== this.generation) return;
      const report = compareOpenApiOperations(previousContent, nextContent);
      if (report.ok) this.result.set(report);
      else this.error.set(report);
    } catch {
      if (generation === this.generation) this.error.set({ side, error: 'readFailed' });
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }
}
