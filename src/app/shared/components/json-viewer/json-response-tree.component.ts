import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

interface JsonNode {
  key: string;
  display: string;
  children?: JsonNode[];
}

@Component({
  selector: 'eh-json-response-tree',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    <label class="json-search">
      <span>{{ 'workspace.responseJsonSearch' | t }}</span>
      <input type="search" [value]="query" (input)="search($any($event.target).value)"
        [placeholder]="'workspace.responseJsonSearchHint' | t">
    </label>
    <div *ngIf="visible as node; else noMatch" class="json-response" dir="ltr">
      <ng-container *ngTemplateOutlet="branch; context: { $implicit: node }"></ng-container>
    </div>
    <ng-template #noMatch><p class="no-match" role="status">{{ 'workspace.responseJsonNoMatch' | t }}</p></ng-template>
    <ng-template #branch let-node>
      <details *ngIf="node.children?.length; else leaf" open>
        <summary><span class="key" *ngIf="node.key">{{ node.key }}: </span>{{ node.display }}</summary>
        <div class="children">
          <ng-container *ngFor="let child of node.children">
            <ng-container *ngTemplateOutlet="branch; context: { $implicit: child }"></ng-container>
          </ng-container>
        </div>
      </details>
      <ng-template #leaf><div class="value"><span class="key" *ngIf="node.key">{{ node.key }}: </span>{{ node.display }}</div></ng-template>
    </ng-template>
  `,
  styles: [`
    :host { display:block; min-inline-size:0; }
    .json-search { display:grid; gap:.35rem; margin-block:.75rem; font-size:.875rem; color:var(--wb-readable-muted,var(--text-secondary)); }
    input { width:100%; box-sizing:border-box; min-height:40px; padding:.5rem .7rem; font:inherit; color:var(--text); background:var(--bg-base);
      border:1px solid var(--wb-border,var(--border)); border-radius:var(--eh-filter-radius); }
    .json-response { padding:.7rem; max-block-size:22rem; overflow:auto; border:1px solid var(--wb-border,var(--border));
      border-radius:.65rem; background:var(--bg-base); color:var(--text); text-align:left;
      font: .875rem/1.55 ui-monospace, Consolas, monospace; overflow-wrap:anywhere; }
    summary { cursor:pointer; min-block-size:28px; }
    .children { border-inline-start:1px solid var(--wb-border,var(--border)); margin-inline-start:.4rem; padding-inline-start:.6rem; }
    .key { color:var(--accent); }
    .value { white-space:pre-wrap; }
    .no-match { color:var(--wb-readable-muted,var(--text-secondary)); }
  `]
})
export class JsonResponseTreeComponent implements OnChanges {
  @Input() data: unknown;
  query = '';
  private root: JsonNode | null = null;
  visible: JsonNode | null = null;

  ngOnChanges(): void {
    this.query = '';
    this.root = this.node('', this.data);
    this.visible = this.root;
  }

  search(value: string): void {
    this.query = value;
    const term = value.trim().toLowerCase();
    this.visible = term && this.root ? this.match(this.root, term) : this.root;
  }

  private node(key: string, value: unknown): JsonNode {
    if (value !== null && typeof value === 'object') {
      const array = Array.isArray(value);
      const children = Object.entries(value).map(([k, v]) => this.node(array ? '[' + k + ']' : JSON.stringify(k), v));
      return { key, display: array ? '[' + children.length + ']' : '{' + children.length + '}', children };
    }
    return { key, display: JSON.stringify(value) ?? 'null' };
  }

  private match(node: JsonNode, term: string): JsonNode | null {
    if (node.key.toLowerCase().includes(term) || (!node.children && node.display.toLowerCase().includes(term))) return node;
    const children = node.children?.map(child => this.match(child, term)).filter((x): x is JsonNode => x !== null);
    return children?.length ? { ...node, children } : null;
  }
}