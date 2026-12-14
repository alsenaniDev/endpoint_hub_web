import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

interface JsonNode {
  key: string;
  id: string;
  close?: string;
  display: string;
  children?: JsonNode[];
}

@Component({
  selector: 'eh-json-response-tree',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="json-toolbar">
      <div class="json-format"><strong>{{ 'runner.body' | t }}</strong><span>JSON</span></div>
      <label class="json-search">
        <i class="pi pi-search" aria-hidden="true"></i>
        <input type="search" [value]="query" (input)="search($any($event.target).value)"
          [attr.aria-label]="'workspace.responseJsonSearch' | t" [placeholder]="'workspace.responseJsonSearch' | t">
      </label>
    </div>
    <div *ngIf="visible as node; else noMatch" class="json-response" dir="ltr">
      <ng-container *ngTemplateOutlet="branch; context: { $implicit: node }"></ng-container>
    </div>
    <ng-template #noMatch><p class="no-match" role="status">{{ 'workspace.responseJsonNoMatch' | t }}</p></ng-template>
    <ng-template #branch let-node>
      <ng-container *ngIf="node.children?.length; else leaf">
        <div *ngIf="!node.key; else toggleNode" class="json-row punctuation">{{ node.display }}</div>
        <ng-template #toggleNode>
          <button type="button" class="json-toggle" [attr.aria-expanded]="isExpanded(node)" (click)="toggle(node)">
            <i [class]="isExpanded(node) ? 'pi pi-angle-down' : 'pi pi-angle-right'" aria-hidden="true"></i>
            <span class="key">{{ node.key }}:</span> <span class="punctuation">{{ node.display }}</span>
            <span *ngIf="!isExpanded(node)" class="muted">… {{ node.close }} <small>{{ node.children.length }}</small></span>
          </button>
        </ng-template>
        <ng-container *ngIf="isExpanded(node)">
          <div class="children">
            <ng-container *ngFor="let child of node.children">
              <ng-container *ngTemplateOutlet="branch; context: { $implicit: child }"></ng-container>
            </ng-container>
          </div>
          <div class="json-row punctuation" [class.indented-close]="node.key">{{ node.close }}</div>
        </ng-container>
      </ng-container>
      <ng-template #leaf><div class="json-row"><span class="key" *ngIf="node.key">{{ node.key }}: </span><span class="value">{{ node.display }}{{ node.close ?? '' }}</span></div></ng-template>
    </ng-template>
  `,
  styles: [`
    :host { display:block; min-inline-size:0; }
    .json-toolbar { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:.5rem; margin-block-end:.6rem; }
    .json-format { display:inline-flex; align-items:center; gap:.45rem; color:var(--wb-ink,var(--text)); font-size:.83rem; }
    .json-format span { padding:.3rem .45rem; border-radius:.35rem; background:var(--wb-canvas); color:var(--wb-readable-muted); font: .72rem ui-monospace, Consolas, monospace; }
    .json-search {
      display:flex; align-items:center; gap:.5rem; flex:0 1 clamp(8.5rem, 50%, 14rem); min-inline-size:7.4rem; padding-inline:.6rem; min-block-size:34px;
      border:1px solid var(--wb-border,var(--border)); border-radius:var(--eh-filter-radius,.45rem);
      color:var(--wb-readable-muted,var(--text-secondary)); background:var(--wb-canvas);
    }
    .json-search:focus-within { border-color:var(--wb-accent,var(--accent)); }
    .json-search i { font-size:.8rem; }
    input { flex:1; min-inline-size:0; box-sizing:border-box; min-height:34px; font:inherit; font-size:.84rem;
      color:var(--text); background:transparent; border:0; padding:0; outline:none; }
    .json-response {
      position:relative; counter-reset:jsonline; padding:.65rem .75rem .65rem 2.25rem; max-block-size:22rem; overflow:auto; border:1px solid var(--wb-border,var(--border));
      border-radius:.55rem; background:var(--wb-canvas); color:var(--wb-ink,var(--text)); text-align:left;
      font:.82rem/1.55 ui-monospace, Consolas, monospace; overflow-wrap:anywhere;
    }
    .json-toggle {
      display:flex; align-items:baseline; gap:.28rem; text-align:left; width:100%; min-height:26px; border:0; border-radius:.22rem;
      padding:0 .1rem; background:transparent; color:inherit; font:inherit; cursor:pointer; overflow-wrap:anywhere;
    }
    .json-toggle:hover, .json-toggle:focus-visible { background:var(--wb-accent-soft); }
    .json-toggle i { font-size:.68rem; }
    .json-response::before {
      content:''; position:absolute; inset:0 auto 0 1.8rem; border-inline-end:1px solid var(--wb-border,var(--border)); pointer-events:none;
    }
    .json-row::before, .json-toggle::before {
      counter-increment:jsonline; content:counter(jsonline); position:absolute; left:.35rem;
      inline-size:1.15rem; text-align:center; font-size:.7rem; color:var(--wb-readable-muted,var(--text-secondary));
    }
    .json-row { min-height:22px; padding-inline:.15rem; }
    .children { border-inline-start:1px solid var(--wb-border,var(--border)); margin-inline-start:.42rem; padding-inline-start:.65rem; }
    .indented-close { padding-inline-start:.85rem; }
    .key { color:var(--wb-accent,var(--accent)); }
    .value { white-space:pre-wrap; color:var(--green-text,var(--wb-ink)); }
    .punctuation, .muted, .no-match { color:var(--wb-readable-muted,var(--text-secondary)); }
    .no-match { font-size:.85rem; margin:.85rem .25rem; }
  `]
})
export class JsonResponseTreeComponent implements OnChanges {
  @Input() data: unknown;
  query = '';
  private collapsed = new Set<string>();
  private root: JsonNode | null = null;
  visible: JsonNode | null = null;

  ngOnChanges(): void {
    this.query = '';
    this.collapsed.clear();
    this.root = this.node('', this.data, 'root');
    this.visible = this.root;
  }

  search(value: string): void {
    this.query = value;
    this.collapsed.clear();
    const term = value.trim().toLowerCase();
    this.visible = term && this.root ? this.match(this.root, term) : this.root;
  }

  isExpanded(node: JsonNode): boolean { return !this.collapsed.has(node.id); }

  toggle(node: JsonNode): void {
    if (this.collapsed.has(node.id)) this.collapsed.delete(node.id);
    else this.collapsed.add(node.id);
  }

  private node(key: string, value: unknown, id: string): JsonNode {
    if (value !== null && typeof value === 'object') {
      const array = Array.isArray(value);
      const children = Object.entries(value).map(([k, v]) => this.node(array ? '[' + k + ']' : JSON.stringify(k), v, id + '/' + JSON.stringify(k)));
      return { key, id, display: array ? '[' : '{', close: array ? ']' : '}', children };
    }
    return { key, id, display: JSON.stringify(value) ?? 'null' };
  }

  private match(node: JsonNode, term: string): JsonNode | null {
    if (node.key.toLowerCase().includes(term) || (!node.children && node.display.toLowerCase().includes(term))) return node;
    const children = node.children?.map(child => this.match(child, term)).filter((x): x is JsonNode => x !== null);
    return children?.length ? { ...node, children } : null;
  }
}