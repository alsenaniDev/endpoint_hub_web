import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, EventEmitter, Input, OnChanges, Output, computed, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/services/api.service';
import { OrganizationContextService } from '../../core/services/organization-context.service';
import { OpenApiImportPreview, OpenApiIngestCredential, SwaggerSourceDto } from '../../core/models/models';
import { TranslatePipe } from '../../core/pipes/translate.pipe';

@Component({
  selector: 'app-openapi-intake-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TranslatePipe],
  template: `
    <section class="openapi-intake" [attr.aria-label]="'openApiImport.title' | t">
      <header *ngIf="!managedSource"><div><span class="eyebrow">{{ 'openApiImport.eyebrow' | t }}</span><h3>{{ 'openApiImport.title' | t }}</h3>
        <p>{{ 'openApiImport.description' | t }}</p></div></header>
      <div *ngIf="!managedSource" class="intake-methods" role="group" [attr.aria-label]="'openApiImport.title' | t">
        <button type="button" *ngFor="let option of methods" class="eh-action-link" [class.selected]="method() === option"
          [attr.aria-pressed]="method() === option" (click)="method.set(option)">{{ ('openApiImport.' + option + '.title') | t }}</button>
      </div>
      <div class="intake-options">
        <section class="intake-option" [hidden]="method() !== 'manual'"><h4>{{ (managedSource ? 'swaggerWorkspace.reuploadSource' : 'openApiImport.manual.title') | t }}</h4><p>{{ 'openApiImport.manual.description' | t }}</p>
          <div class="wb-form-section">
            <label class="wb-form-field">
              <span class="wb-form-label">{{ 'openApiImport.sourceLabel' | t }}</span>
              <input [(ngModel)]="label" maxlength="100" [disabled]="uploadBusy() || !!managedSource" [placeholder]="'openApiImport.sourceLabelPlaceholder' | t">
            </label>
            <div class="upload-file wb-form-field">
              <span class="wb-form-label">{{ 'openApiImport.file' | t }}</span>
              <div class="upload-picker">
                <input #fileInput hidden type="file" accept="application/json,.json" [disabled]="uploadBusy()" (change)="selectFile($event)">
                <button type="button" class="eh-action-link" [disabled]="uploadBusy()" aria-describedby="openapi-file-hint" (click)="fileInput.click()">
                  <i class="pi pi-upload" aria-hidden="true"></i>{{ 'openApiImport.chooseFile' | t }}
                </button>
                <span class="upload-filename" [attr.dir]="selectedFile() ? 'auto' : null" [title]="selectedFile()?.name">{{ selectedFile()?.name || ('openApiImport.noFile' | t) }}</span>
              </div>
              <small id="openapi-file-hint" class="upload-hint">{{ 'openApiImport.fileHint' | t }}</small>
            </div>
            <p *ngIf="error()" class="wb-form-error" role="alert">{{ error()! | t }}</p>
            <div class="intake-actions">
              <button type="button" class="eh-action-link" [disabled]="!selectedFile() || uploadBusy()" (click)="preview()">{{ (previewing() ? 'openApiImport.checking' : 'openApiImport.preview') | t }}</button>
              <button type="button" class="eh-action-link intake-primary" [disabled]="!canImport()" (click)="import()">{{ (importing() ? 'openApiImport.importing' : 'openApiImport.import') | t }}</button>
            </div>
          </div>
          <p *ngIf="imported()" class="intake-note" role="status">{{ 'openApiImport.saved' | t }}</p>
          <div *ngIf="previewData() as preview" class="import-preview" role="status"><strong *ngIf="preview.operationCount && !preview.duplicateOperationKeys.length">{{ 'openApiImport.operationsReady' | t }}: {{ preview.operationCount }}</strong>
            <span *ngIf="preview.openApiVersion">OpenAPI {{ preview.openApiVersion }}</span>
            <p *ngIf="preview.duplicateOperationKeys.length" class="api-inline-error">{{ 'openApiImport.duplicates' | t }}: {{ preview.duplicateOperationKeys.join(', ') }}</p>
            <ul><li *ngFor="let operation of preview.operations.slice(0, 8)"><code>{{ operation.method }}</code> {{ operation.path }}<span *ngIf="operation.summary"> — {{ operation.summary }}</span></li></ul>
          </div>
        </section>
        <section class="intake-option" [hidden]="method() !== 'url'"><h4>{{ 'openApiImport.url.title' | t }}</h4><p>{{ 'openApiImport.url.description' | t }}</p>
          <ol class="url-steps">
            <li>{{ 'openApiImport.url.directLink' | t }}</li>
            <li>{{ 'openApiImport.url.configureSource' | t }}</li>
          </ol>
          <p class="intake-note">{{ 'openApiImport.url.privateAlternative' | t }}</p>
          <a class="eh-action-link" routerLink="/workbench/environments" [queryParams]="{configureSwagger: environmentId}">{{ 'openApiImport.url.openEnvironment' | t }}</a></section>
        <section class="intake-option" [hidden]="method() !== 'ci'"><h4>{{ 'openApiImport.ci.title' | t }}</h4><p>{{ 'openApiImport.ci.description' | t }}</p>
          <label *ngIf="!managedSource">{{ 'openApiImport.sourceLabel' | t }}<input [(ngModel)]="credentialLabel" maxlength="100" [placeholder]="'openApiImport.ci.labelPlaceholder' | t"></label>
          <button *ngIf="!managedSource" type="button" class="api-button" [disabled]="!credentialLabel.trim() || credentialBusy()" (click)="createCredential()">{{ 'openApiImport.ci.create' | t }}</button>
          <p *ngIf="secret()" class="secret-once" role="alert"><strong>{{ 'openApiImport.ci.copyNow' | t }}</strong><code>{{ secret() }}</code><code *ngIf="createdCredentialId() as credentialId" dir="ltr">{{ ingestUrl(credentialId) }}</code></p>
          <p class="intake-note">{{ 'openApiImport.ci.scope' | t }}</p>
          <pre><code>curl --fail --request POST "$ENDPOINTS_HUB_OPENAPI_INGEST_URL" \
  --header "X-OpenAPI-Ingest-Key: $ENDPOINTS_HUB_OPENAPI_INGEST_KEY" \
  --header "Content-Type: application/json" \
  --data-binary @openapi.json</code></pre>
          <p class="intake-note">{{ 'openApiImport.ci.azureDevOps' | t }}</p>
          <pre><code>- task: PowerShell@2
  inputs:
    targetType: inline
    script: |
      $headers = @&#123; 'X-OpenAPI-Ingest-Key' = $env:ENDPOINTS_HUB_OPENAPI_INGEST_KEY &#125;
      Invoke-WebRequest -Method Post -ContentType 'application/json' -Headers $headers -InFile '$(Build.SourcesDirectory)/openapi.json' -Uri $env:ENDPOINTS_HUB_OPENAPI_INGEST_URL -ErrorAction Stop
  env:
    ENDPOINTS_HUB_OPENAPI_INGEST_URL: $(EndpointsHub.OpenApiIngestUrl)
    ENDPOINTS_HUB_OPENAPI_INGEST_KEY: $(EndpointsHub.OpenApiIngestKey)</code></pre>
          <details *ngIf="canIssueStandardsKey()" class="intake-note">
            <summary>{{ 'openApiImport.ci.standardsTitle' | t }}</summary>
            <p>{{ 'openApiImport.ci.standardsDescription' | t }}</p>
            <p>{{ 'openApiImport.ci.standardsKeyNote' | t }}</p>
            <pre dir="ltr"><code>{{ standardsBashExample }}</code></pre>
            <p>{{ 'openApiImport.ci.azureDevOps' | t }}</p><pre dir="ltr"><code>{{ standardsPwshExample }}</code></pre>
          </details>
          <div *ngIf="canIssueStandardsKey() && standardsKey() as check" class="secret-once" role="alert">
            <strong>{{ 'openApiImport.ci.standardsCopyNow' | t }}</strong>
            <p>{{ check.label }} · {{ 'openApiImport.ci.standardsExpires' | t }} {{ check.expiresAtUtc | date:'medium':'UTC' }} UTC</p>
            <code dir="ltr">{{ check.secret }}</code>
            <code dir="ltr">{{ standardsCheckUrl(check.id) }}</code>
          </div>
          <p *ngIf="managedSource && !credentials().length" role="status">{{ 'swaggerWorkspace.noActiveCiKey' | t }}</p>
          <ul *ngIf="!creationOnly" class="credential-list"><li *ngFor="let credential of credentials()"><span>{{ credential.label }}</span><small>{{ 'openApiImport.ci.sendOnly' | t }}</small>
            <code class="credential-url" dir="ltr">{{ ingestUrl(credential.id) }}</code>
            <button *ngIf="canIssueStandardsKey()" type="button" class="eh-action-link" [disabled]="credentialBusy()" (click)="issueStandardsKey(credential)">{{ 'openApiImport.ci.standardsIssue' | t }}</button>
            <button type="button" class="eh-action-link" [disabled]="credentialBusy()" (click)="rotate(credential)">{{ 'openApiImport.ci.rotate' | t }}</button>
            <button type="button" class="eh-action-link intake-danger" [disabled]="credentialBusy()" (click)="revoke(credential)">{{ 'openApiImport.ci.revoke' | t }}</button></li></ul>
        </section>
      </div>
    </section>`,
  styles: [`
    .openapi-intake{margin:1rem 0;padding:1rem;border:1px solid var(--wb-border,#dbe3ef);border-radius:var(--eh-card-radius);background:var(--wb-surface,#fff)}
    header h3,.intake-option h4{margin:.2rem 0;font-size:1rem}.eyebrow{font-size:.72rem;font-weight:700;letter-spacing:.06em;color:var(--wb-accent,#2563eb);text-transform:uppercase} header p,.intake-option p{margin:.35rem 0;color:var(--wb-muted,#62748c);font-size:.86rem}
    .intake-options{display:grid;grid-template-columns:minmax(0,1fr);gap:.75rem}.intake-methods{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:.8rem 0}.intake-methods button{min-width:0;white-space:normal;text-align:center;font-size:.76rem;line-height:1.3}.intake-methods .selected{border-color:var(--wb-accent);background:var(--wb-accent-soft);color:var(--wb-accent)}.intake-option[hidden]{display:none!important}@media(max-width:440px){.intake-methods{grid-template-columns:minmax(0,1fr)}}.intake-option{padding:.9rem;border:1px solid var(--wb-border,#dbe3ef);border-radius:10px}.intake-option.active{border-color:var(--wb-accent,#2563eb)}
    .url-steps{padding-inline-start:1.25rem;margin:.8rem 0;display:grid;gap:.55rem;font-size:.86rem;color:var(--wb-ink)}
    label:not(.wb-form-field){display:grid;gap:.3rem;margin:.7rem 0;font-size:.82rem;font-weight:600}label:not(.wb-form-field) input{min-width:0;padding:.55rem;border:1px solid var(--wb-border,#dbe3ef);border-radius:6px;background:var(--wb-surface,#fff)}input:focus-visible{outline:2px solid color-mix(in srgb,var(--wb-accent,#2563eb) 35%,transparent);outline-offset:1px}.upload-picker{display:flex;align-items:center;flex-wrap:wrap;gap:.5rem;padding:.65rem;border:1px solid var(--wb-border);border-radius:.4375rem;background:var(--wb-page)}.upload-filename{min-width:0;max-width:100%;overflow-wrap:anywhere;font-size:.8125rem;color:var(--wb-ink)}.upload-hint{font-size:.75rem;color:var(--wb-readable-muted)}.intake-option p.wb-form-error{margin:0;color:var(--wb-danger)}.intake-actions{display:flex;gap:.5rem;flex-wrap:wrap}.import-preview,.secret-once{margin-top:.75rem;padding:.65rem;background:color-mix(in srgb,var(--wb-accent,#2563eb) 8%,transparent);border-radius:7px}.import-preview > span{display:block;margin-block-start:.25rem;color:var(--wb-readable-muted);font-size:.75rem}.import-preview ul{margin:.5rem 0 0;padding-inline-start:1.2rem}.import-preview code,.secret-once code,pre{overflow:auto;white-space:pre-wrap;word-break:break-word}.secret-once code{display:block;margin-top:.35rem;user-select:all}.intake-note{padding:.55rem;border-inline-start:3px solid var(--wb-accent,#2563eb);background:color-mix(in srgb,var(--wb-accent,#2563eb) 6%,transparent)}pre{font-size:.72rem;padding:.65rem;background:var(--wb-page,#f6f8fb);border-radius:6px}.credential-list{list-style:none;margin:.75rem 0 0;padding:0}.credential-list li{display:flex;align-items:center;gap:.45rem;flex-wrap:wrap;padding:.5rem 0;border-top:1px solid var(--wb-border,#dbe3ef)}.credential-list small{color:var(--wb-muted,#62748c)}.intake-danger{color:var(--red,#b42318)}.credential-url{flex-basis:100%;overflow-wrap:anywhere}.intake-option .intake-primary:not(:disabled){background:var(--wb-accent);border-color:var(--wb-accent);color:#fff}.intake-option button:disabled{opacity:.5;cursor:not-allowed}@media(max-width:900px){.intake-options{grid-template-columns:1fr}}
  `]
})
export class OpenApiIntakePanelComponent implements OnChanges {
  @Input({ required: true }) environmentId = '';
  @Input() creationOnly = false;
  @Input() managedSource: SwaggerSourceDto | null = null;
  readonly createdCredentialId = signal<string | null>(null);
  @Output() readonly sourceChanged = new EventEmitter<void>();
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly methods = ['manual', 'url', 'ci'] as const;
  readonly method = signal<'manual' | 'url' | 'ci'>('manual');
  readonly selectedFile = signal<File | null>(null);
  readonly previewData = signal<OpenApiImportPreview | null>(null);
  readonly previewing = signal(false); readonly importing = signal(false);
  readonly uploadBusy = computed(() => this.previewing() || this.importing());
  readonly canImport = computed(() => {
    const result = this.previewData();
    return !!this.selectedFile() && !this.uploadBusy() && !!result &&
      result.operationCount > 0 && result.duplicateOperationKeys.length === 0;
  });
  readonly credentialBusy = signal(false); readonly credentials = signal<OpenApiIngestCredential[]>([]);
  readonly error = signal<string | null>(null); readonly secret = signal<string | null>(null);
  readonly imported = signal(false);
  label = ''; credentialLabel = '';
  ingestUrl(id: string): string {
    return new URL(environment.apiUrl.replace(/\/$/, '') + '/openapi-ingest/' + encodeURIComponent(id), window.location.origin).href;
  }

  private readonly org=inject(OrganizationContextService);
  private standardsGeneration=0;
  private credentialScopeGeneration=0;
  readonly standardsKey=signal<{id:string;label:string;secret:string;expiresAtUtc:string}|null>(null);
  readonly canIssueStandardsKey=computed(()=>this.org.canMutate()&&this.org.hasPermission('governance.manage')&&this.org.hasPermission('environments.manage'));
  readonly standardsBashExample="if ! curl --silent --show-error --fail-with-body --max-time 120 --request POST \"$ENDPOINTS_HUB_OPENAPI_INGEST_URL/standards/check\" --header \"X-OpenAPI-Ingest-Key: $ENDPOINTS_HUB_OPENAPI_INGEST_KEY\" --header \"X-EndpointsHub-Standards-Key: $ENDPOINTS_HUB_STANDARDS_KEY\" --header \"Content-Type: application/json\" --data-binary @openapi.json --output standards-report.json; then\n  echo \"Standards check could not run.\"\n  [ \"${ENDPOINTS_HUB_ENFORCE_STANDARDS:-false}\" != \"true\" ] || exit 1\n  exit 0\nfi\nif ! jq -r '.data.gateStatus' standards-report.json; then\n  echo \"Standards report could not be read.\"\n  [ \"${ENDPOINTS_HUB_ENFORCE_STANDARDS:-false}\" != \"true\" ] || exit 1\n  exit 0\nfi\nif [ \"${ENDPOINTS_HUB_ENFORCE_STANDARDS:-false}\" = \"true\" ]; then\n  jq -e '.success and .data.gatePassed == true' standards-report.json > /dev/null\nfi";
  readonly standardsPwshExample="$headers = @{ \"X-OpenAPI-Ingest-Key\" = $env:ENDPOINTS_HUB_OPENAPI_INGEST_KEY; \"X-EndpointsHub-Standards-Key\" = $env:ENDPOINTS_HUB_STANDARDS_KEY }\ntry {\n  $report = Invoke-RestMethod -Method Post -ContentType \"application/json\" -Headers $headers -InFile \"openapi.json\" -Uri ($env:ENDPOINTS_HUB_OPENAPI_INGEST_URL + \"/standards/check\") -TimeoutSec 120 -ErrorAction Stop\n  $report | ConvertTo-Json -Depth 30 | Set-Content standards-report.json\n  Write-Host (\"Standards: \" + $report.data.gateStatus)\n  if ($env:ENDPOINTS_HUB_ENFORCE_STANDARDS -eq \"true\" -and (-not $report.success -or -not $report.data.gatePassed)) { throw \"Standards check did not pass.\" }\n} catch {\n  if ($env:ENDPOINTS_HUB_ENFORCE_STANDARDS -eq \"true\") { throw }\n  Write-Warning \"Standards check did not complete (report-only mode).\"\n}";
  constructor(){
    this.org.scopeChanges$?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(()=>{this.credentialScopeGeneration++;this.clearStandardsKey();this.secret.set(null);this.createdCredentialId.set(null);this.credentials.set([]);this.credentialBusy.set(false);});
  }
  private clearStandardsKey():void {this.standardsGeneration++;this.standardsKey.set(null);}
  standardsCheckUrl(id:string):string{return this.ingestUrl(id)+'/standards/check';}
  issueStandardsKey(credential:OpenApiIngestCredential):void {
    if(this.creationOnly||this.credentialBusy()||!this.canIssueStandardsKey()||credential.environmentId!==this.environmentId||(this.managedSource&&credential.swaggerSourceId!==this.managedSource.id))return;
    this.clearStandardsKey();this.secret.set(null);this.error.set(null);this.credentialBusy.set(true);
    const generation=this.standardsGeneration;
    this.api.createOpenApiStandardsCheckKey(credential.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{if(generation!==this.standardsGeneration)return;this.credentialBusy.set(false);if(r.success&&r.data&&this.canIssueStandardsKey()){this.standardsKey.set({id:credential.id,label:credential.label,...r.data});}
        else this.error.set(this.errorKey(r.message));},
      error:err=>{if(generation!==this.standardsGeneration)return;this.credentialBusy.set(false);this.error.set(typeof err.error?.message==="string"&&err.error.message.startsWith("Subscription restriction:")?"openApiImport.errors.plan":this.uploadErrorKey(err));}
    });
  }
  ngOnChanges(): void { this.credentialScopeGeneration++; this.clearStandardsKey();this.credentials.set([]); this.credentialBusy.set(false); this.imported.set(false); this.previewData.set(null); this.selectedFile.set(null); this.secret.set(null); this.createdCredentialId.set(null);
    if (this.managedSource) {
      this.label = this.managedSource.label;
      this.method.set(this.managedSource.kind === 'CiPush' || this.managedSource.url.startsWith('ci-push://') ? 'ci' : 'manual');
    }
    if (!this.creationOnly) this.loadCredentials(); }
  selectFile(event: Event): void {
    if (this.uploadBusy()) return;
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    input.value = '';
    if (!file) return;
    this.imported.set(false);
    this.previewData.set(null);
    const issue = !/\.json$/i.test(file.name) ? 'type' : file.size === 0 ? 'empty'
      : file.size > 8 * 1024 * 1024 ? 'size' : null;
    this.selectedFile.set(issue ? null : file);
    this.error.set(issue ? 'openApiImport.errors.' + issue : null);
  }

  preview(): void {
    const file = this.selectedFile();
    if (!file || this.uploadBusy()) return;
    this.previewing.set(true);
    this.previewData.set(null);
    this.error.set(null);
    this.api.previewOpenApiFile(this.environmentId, file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        const result = response.success ? response.data : null;
        if (!result) this.error.set(this.errorKey(response.message));
        else if (!result.operationCount && !result.duplicateOperationKeys.length)
          this.error.set('openApiImport.errors.operations');
        else this.previewData.set(result);
        this.previewing.set(false);
      },
      error: error => { this.error.set(this.uploadErrorKey(error)); this.previewing.set(false); }
    });
  }

  import(): void {
    const file = this.selectedFile();
    if (!file || !this.canImport()) return;
    this.importing.set(true);
    this.error.set(null);
    this.api.importOpenApiFile(this.environmentId, file, this.managedSource?.label ?? this.label).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (!response.success) this.error.set(this.errorKey(response.message));
        else {
          this.imported.set(true);
          this.previewData.set(null);
          this.selectedFile.set(null);
          this.sourceChanged.emit();
        }
        this.importing.set(false);
      },
      error: error => { this.error.set(this.uploadErrorKey(error)); this.importing.set(false); }
    });
  }

  createCredential(): void {
    if (this.managedSource) return;
    this.clearStandardsKey();this.credentialBusy.set(true);this.secret.set(null);
    const generation=this.credentialScopeGeneration;
    this.api.createOpenApiIngestCredential(this.environmentId,this.credentialLabel.trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{if(generation!==this.credentialScopeGeneration)return;if(r.success&&r.data){this.secret.set(r.data.secret??null);this.createdCredentialId.set(r.data.id);this.credentialLabel='';if(!this.creationOnly)this.loadCredentials();this.sourceChanged.emit();}else this.error.set(this.errorKey(r.message));this.credentialBusy.set(false);},
      error:()=>{if(generation!==this.credentialScopeGeneration)return;this.error.set('openApiImport.errors.unavailable');this.credentialBusy.set(false);}
    });
  }
  rotate(credential:OpenApiIngestCredential):void {
    if (this.creationOnly || credential.environmentId !== this.environmentId || (this.managedSource && credential.swaggerSourceId !== this.managedSource.id)) return;
    this.clearStandardsKey();this.credentialBusy.set(true);this.secret.set(null);
    const generation=this.credentialScopeGeneration;
    this.api.rotateOpenApiIngestCredential(credential.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{if(generation!==this.credentialScopeGeneration)return;if(r.success&&r.data){this.secret.set(r.data.secret??null);this.loadCredentials();}else this.error.set(this.errorKey(r.message));this.credentialBusy.set(false);},
      error:()=>{if(generation!==this.credentialScopeGeneration)return;this.error.set('openApiImport.errors.unavailable');this.credentialBusy.set(false);}
    });
  }
  revoke(credential:OpenApiIngestCredential):void {
    if (this.creationOnly || credential.environmentId !== this.environmentId || (this.managedSource && credential.swaggerSourceId !== this.managedSource.id)) return;
    this.clearStandardsKey();this.credentialBusy.set(true);
    const generation=this.credentialScopeGeneration;
    this.api.revokeOpenApiIngestCredential(credential.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{if(generation!==this.credentialScopeGeneration)return;if(r.success){this.loadCredentials();this.sourceChanged.emit();}else this.error.set(this.errorKey(r.message));this.credentialBusy.set(false);},
      error:()=>{if(generation!==this.credentialScopeGeneration)return;this.error.set('openApiImport.errors.unavailable');this.credentialBusy.set(false);}
    });
  }
  private loadCredentials():void {
    if(!this.environmentId)return;
    const generation=this.credentialScopeGeneration;
    this.api.getOpenApiIngestCredentials().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:r=>{if(generation!==this.credentialScopeGeneration)return;const credentials=Array.isArray(r.data)?r.data:[];this.credentials.set(credentials.filter(item=>item.environmentId===this.environmentId&&!item.revokedAt&&(!this.managedSource||item.swaggerSourceId===this.managedSource.id)));},
      error:()=>{if(generation===this.credentialScopeGeneration)this.credentials.set([]);}
    });
  }
  private uploadErrorKey(error: HttpErrorResponse): string {
    if (error.status === 413) return 'openApiImport.errors.size';
    if (error.status === 401 || error.status === 403) return 'openApiImport.errors.permission';
    return typeof error.error?.message === 'string'
      ? this.errorKey(error.error.message)
      : 'openApiImport.errors.unavailable';
  }

  private errorKey(message?: string): string { if (message?.includes('entitlement.quota_exceeded')) return 'openApiImport.errors.quota'; if (message?.startsWith('Subscription restriction:')) return 'openApiImport.errors.plan'; const reason = message?.toLowerCase() ?? '';
    if (reason.includes('supported openapi version')) return 'openApiImport.errors.version';
    if (reason.includes('no importable http operations')) return 'openApiImport.errors.operations';
    if (reason.includes('structure is invalid') || reason.includes('must be a json object') ||
      reason.includes('must start with')) return 'openApiImport.errors.structure';
    if (reason.includes('non-empty') || reason.includes('document is empty')) return 'openApiImport.errors.empty';
    if (reason.includes('must be json files')) return 'openApiImport.errors.type';
    if (reason.includes('duplicate')) return 'openApiImport.errors.duplicate'; if (message?.toLowerCase().includes('size')) return 'openApiImport.errors.size'; if (message?.toLowerCase().includes('json') || message?.toLowerCase().includes('parse')) return 'openApiImport.errors.json'; return 'openApiImport.errors.failed'; }
}
