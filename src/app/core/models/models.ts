// ── Auth ──────────────────────────────────────────────────────────────────────
export interface LoginRequest { email: string; password: string; }
export interface RegisterRequest { username: string; email: string; password: string; fullName?: string; teamId?: string; }
export interface TeamPublicItem { id: string; name: string; }
export interface AuthResult { accessToken: string; refreshToken: string; username: string; role: string | null; userId: string; teamId?: string; teamName?: string; permissions: string[]; }
export interface UserProfile { id: string; username: string; email: string; fullName?: string; role: string | null; lastLoginAt?: string; createdAt: string; teamId?: string; teamName?: string; permissions: string[]; }
export interface UpdateProfileRequest { username: string; fullName?: string; }
export interface ChangePasswordRequest { currentPassword: string; newPassword: string; }
export interface OrganizationSubscription { organizationId: string; planCode: string; planVersion: number; planNameEn?: string; planNameAr?: string; status: number | string; activationSource: number; startsAt: string; accessEndsAt?: string; createdAt: string; updatedAt?: string; }
export interface SubscriptionUsageLimits { members?: number; environments?: number; endpoints?: number; teams?: number; systems?: number; }
export interface SubscriptionUsage { members: number; teams: number; systems: number; environments: number; endpoints: number; scheduledJobs: number | null; endpointExecutionsThisMonthlyPeriod?: number; usagePeriodStartsAt?: string; usagePeriodEndsAt?: string; limits?: SubscriptionUsageLimits; testRequests?: { limit: number; remaining: number; resetsAtUtc: string; isDaily?: boolean } | null; }
export interface AssignSubscriptionRequest { planCode: string; accessEndsAt: string; reason: string; }
export interface ChangeSubscriptionStatusRequest { status: number; reason?: string; }
export interface RenewSubscriptionRequest { accessEndsAt: string; reason: string; }

// ── Pagination ────────────────────────────────────────────────────────────────
export interface ApiResponse<T> { success: boolean; message?: string; data?: T; errors?: string[]; }
export interface PagedResult<T> { items: T[]; totalCount: number; pageNumber: number; pageSize: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean; }

// ── Teams ─────────────────────────────────────────────────────────────────────
export interface Team { id: string; name: string; description?: string; contactEmail?: string; slackChannel?: string; systemCount: number; createdAt: string; }
export interface CreateTeamRequest { name: string; description?: string; contactEmail?: string; slackChannel?: string; }

// ── Systems ───────────────────────────────────────────────────────────────────
export interface SystemDto { id: string; teamId: string; teamName: string; name: string; description?: string; ownerName: string; ownerEmail?: string; ownerContact?: string; repositoryUrl?: string; environmentCount: number; createdAt: string; }
export interface CreateSystemRequest { teamId: string; name: string; description?: string; ownerName: string; ownerEmail?: string; ownerContact?: string; repositoryUrl?: string; }

// ── Environments ──────────────────────────────────────────────────────────────
export type EnvironmentType = 'Local' | 'Development' | 'Test' | 'Staging' | 'Production';
export type SyncStatus = 'Success' | 'Failed' | 'Partial';
export interface EnvironmentDto { id: string; systemId: string; systemName: string; name: string; environmentType: EnvironmentType; swaggerUrl?: string; baseUrl: string; isActive: boolean; endpointCount: number; lastSyncedAt?: string; lastSyncStatus?: SyncStatus; createdAt: string; canImportBuiltInDemo?: boolean; }
export interface CreateEnvironmentRequest { systemId: string; name: string; environmentType: EnvironmentType; swaggerUrl?: string; baseUrl: string; isActive: boolean; }

// ── Endpoints ─────────────────────────────────────────────────────────────────
export type HttpMethodType = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';
export type ChangeStatus = 'New' | 'Deleted' | 'Modified' | 'Unchanged';
export type ParameterLocation = 'Query' | 'Path' | 'Header' | 'Cookie';

export interface EndpointListItem {
  id: string; path: string; method: HttpMethodType; tag?: string; summary?: string;
  isDeprecated: boolean; changeStatus: ChangeStatus; lastSyncedAt?: string;
  environmentId: string; environmentName: string; systemId: string; systemName: string;
  teamId: string; teamName: string; isFavorite: boolean; isShared: boolean; isNew: boolean;
}

export interface ParameterDto { id: string; name: string; location: ParameterLocation; description?: string; required: boolean; schema?: string; example?: string; }
export interface HeaderDto { id: string; name: string; description?: string; required: boolean; schema?: string; defaultValue?: string; }
export interface RequestBodyDto { id: string; contentType: string; schema?: string; example?: string; required: boolean; }
export interface ResponseDto { id: string; statusCode: string; description?: string; contentType?: string; schema?: string; example?: string; }

export interface EndpointDetail {
  id: string; path: string; method: HttpMethodType; tag?: string; summary?: string;
  description?: string; operationId?: string; isDeprecated: boolean; changeStatus: ChangeStatus;
  lastSyncedAt?: string; environmentId: string; environmentName: string; baseUrl: string;
  systemId: string; systemName: string; teamId: string; teamName: string;
  parameters: ParameterDto[]; headers: HeaderDto[]; requestBodies: RequestBodyDto[]; responses: ResponseDto[];
  defaultAuthProfileId?: string; notes?: string; usedInPages?: string;
}

// ── Auth Profiles ─────────────────────────────────────────────────────────────
export type AuthProfileType = 'NoAuth' | 'BearerToken' | 'ApiKey' | 'BasicAuth' | 'CustomHeader' | 'AutoLoginToken';
export interface AuthProfile { id: string; name: string; description?: string; type: AuthProfileType; systemId?: string; environmentId?: string; isDefault: boolean; preAuthProfileId?: string; preAuthProfileName?: string; createdAt: string; }
export interface AuthProfileDetails extends AuthProfile { apiKeyHeaderName?: string; customHeaderName?: string; loginMethod?: string; tokenJsonPath?: string; tokenPrefix?: string; tokenExpirySeconds?: number; hasStoredCredential?: boolean; hasStoredLoginSettings?: boolean; }
export interface CreateAuthProfileRequest { name: string; description?: string; type: AuthProfileType; systemId?: string; environmentId?: string; token?: string; apiKeyHeaderName?: string; apiKeyValue?: string; username?: string; password?: string; customHeaderName?: string; customHeaderValue?: string; loginUrl?: string; loginMethod?: string; loginRequestBodyTemplate?: string; tokenJsonPath?: string; tokenPrefix?: string; tokenExpirySeconds?: number; preAuthProfileId?: string; isDefault: boolean; }
export interface TestAuthProfileResult { isSuccess: boolean; generatedHeaders: Record<string, string>; extractedToken?: string; loginResponseBody?: string; loginStatusCode?: number; loginResponseTimeMs?: number; error?: string; }

// ── Notifications ─────────────────────────────────────────────────────────────
export interface AppNotification { id: string; message: string; type: string; isRead: boolean; createdAt: string; relatedEntityId?: string | null; }

// ── Swagger Sources ──────────────────────────────────────────────────────────
export type OpenApiSourceKind = 'Url' | 'ManualUpload' | 'CiPush';
export interface SwaggerSourceDto { id: string; environmentId: string; label: string; url: string; baseUrl: string; isActive: boolean; createdAt: string; kind?: OpenApiSourceKind; }
export interface CreateSwaggerSourceRequest { label: string; url: string; baseUrl: string; isActive: boolean; }
export interface OpenApiOperationPreview { method: string; path: string; summary?: string; }
export interface OpenApiImportPreview { openApiVersion?: string; operationCount: number; duplicateOperationKeys: string[]; operations: OpenApiOperationPreview[]; }
export interface OpenApiIngestCredential { id: string; environmentId: string; systemId: string; swaggerSourceId: string; label: string; createdAt: string; revokedAt?: string; secret?: string; }

// ── Swagger Sync ──────────────────────────────────────────────────────────────
export interface SyncResult { syncLogId: string; status: SyncStatus; totalEndpoints: number; newEndpoints: number; modifiedEndpoints: number; deletedEndpoints: number; error?: string; syncedAt: string; }
export interface SyncLog { id: string; environmentId: string; environmentName: string; status: SyncStatus; totalEndpoints: number; newEndpoints: number; modifiedEndpoints: number; deletedEndpoints: number; errorMessage?: string; swaggerVersion?: string; syncedAt: string; }
export type SwaggerBatchState = 'queued' | 'running' | 'completed' | 'failed' | 'skipped' | 'unavailable';
export interface SwaggerBatchStatus { state: SwaggerBatchState; terminal: boolean; }
export interface SyncSchedule { isEnabled: boolean; cronExpression: string; label: string; unavailableReason?: string | null; dailyLimit?: number | null; usedToday?: number | null; resetsAtUtc?: string | null; unlimited?: boolean; }
export interface EnvironmentSyncStatus { environmentId: string; environmentName: string; systemName: string; swaggerUrl?: string; swaggerSourceId?: string; lastStatus?: SyncStatus; newEndpoints?: number; modifiedEndpoints?: number; deletedEndpoints?: number; totalEndpoints?: number; lastSyncedAt?: string; errorMessage?: string; }

// ── Favorites ────────────────────────────────────────────────────────────────
export interface ShareFavoritesRequest { targetUser?: string; teamIds?: string[]; shareWithMyTeam?: boolean; endpointIds?: string[]; }

// ── Request Runner ────────────────────────────────────────────────────────────
export interface RunRequestPayload { endpointId: string; authProfileId?: string; headers: Record<string, string>; queryParams: Record<string, string>; routeParams: Record<string, string>; body?: string; baseUrlOverride?: string; }
export interface RunRequestResult { isSuccess: boolean; statusCode?: number; responseHeaders: Record<string, string>; responseBody?: string; responseTimeMs: number; error?: string; historyId?: string; }
export interface RequestHistoryItem { id: string; method: string; url: string; statusCode?: number; responseTimeMs?: number; isSuccess: boolean; createdAt: string; executedAt?: string; maskedRequestHeaderNames?: string[]; }

// ── Change History ────────────────────────────────────────────────────────────
export interface ChangeHistoryItem { id: string; changeType: ChangeStatus; previousSnapshot?: string; newSnapshot?: string; changeSummary?: string; createdAt: string; }

// ── Code Generation ───────────────────────────────────────────────────────────
export interface GeneratedCode { typeScriptInterfaces: string; angularServiceMethod: string; }

// ── Dashboard ─────────────────────────────────────────────────────────────────
export interface DashboardStats { totalTeams: number; totalSystems: number; totalEnvironments: number; totalEndpoints: number; uniqueEndpoints: number; newEndpoints: number; modifiedEndpoints: number; deletedEndpoints: number; brokenSwaggerUrls: number; endpointsByEnvironment: EnvironmentEndpointsStatsDto[]; recentSyncs: RecentSync[]; }
export interface SwaggerSourceStats { sourceId?: string; label?: string; url?: string; totalEndpoints: number; }
export interface EnvironmentEndpointsStatsDto { environmentId: string; environmentName: string; systemId: string; systemName: string; totalEndpoints: number; swaggerSources: SwaggerSourceStats[]; }
export interface RecentSync { environmentId: string; environmentName: string; systemName: string; swaggerSourceLabel?: string; swaggerSourceUrl?: string; status: SyncStatus; syncedAt: string; errorMessage?: string; }

export interface AppUserListItem { id: string; username: string; email: string; fullName?: string; role: string | null; roleId: string | null; teamId?: string; teamName?: string; lastLoginAt?: string; createdAt: string; }
export interface AppRole { id: string; name: string; }
export interface CreateUserRequest { username: string; email: string; password: string; fullName?: string; roleId: string; teamId?: string; }

// ── Embedded Saved Tests ──────────────────────────────────────────────────────
export interface EmbeddedSavedTest { id: string; name: string; method: string; url: string; token: string; body?: string; createdAt: string; }
export interface SaveEmbeddedTestRequest { name: string; method: string; url: string; token: string; body?: string; }

// ── Governance ────────────────────────────────────────────────────────────────
export type RuleType = 'Regex' | 'RequiredField' | 'ResponseSchema' | 'HttpMethod' | 'StatusCode' | 'CustomExpression' | 'Pagination' | 'CatalogCheck';
export type RuleTarget = 'Path' | 'Method' | 'Summary' | 'Description' | 'Tag' | 'OperationId' | 'ResponseSchema' | 'StatusCode' | 'Parameters' | 'Security' | 'Headers';
export type ValidationSeverity = 'Info' | 'Warning' | 'Error' | 'Critical';
export type ValidationStatus = 'Passed' | 'Failed' | 'Skipped' | 'NotApplicable';
export type AssignmentScope = 'Team' | 'System' | 'Environment' | 'SwaggerSource';
export type ValidationRunStatus = 'Pending' | 'Running' | 'Completed' | 'Failed';

export type BatchValidationScope = Omit<RunValidationRequest, 'standardId'>;
export interface BatchStandardPreview { standardId:string; standardName:string; activeRules:number; endpointCount:number; assignmentCount:number; outcome:'Ready'|'NoActiveRules'|'OutOfScope'; }
export interface BatchValidationPreview { planKey:string; standards:BatchStandardPreview[]; totalChecks:number; eligibleStandards:number; canRun:boolean; message?:string; }
export interface BatchStandardResult { standardId:string; standardName:string; outcome:'Completed'|'Failed'|'Skipped'; run?:ValidationRunDto; message?:string; }
export interface BatchValidationResult { standards:BatchStandardResult[]; completed:number; failed:number; skipped:number; plannedChecks:number; }
export interface ApiStandardDto { id: string; name: string; description?: string; isActive: boolean; ruleCount: number; assignmentCount: number; createdAt: string; updatedAt?: string; }
export interface CreateStandardRequest { name: string; description?: string; isActive: boolean; }

export interface CatalogRule { id: string; nameEn: string; nameAr: string; descriptionEn: string; descriptionAr: string; reference: string; sourceUrl: string; target: RuleTarget; severity: ValidationSeverity; fixEn: string; fixAr: string; }
export interface CatalogInstallationState { installedRuleIds: string[]; enabledRuleIds: string[]; organizationWideRuleIds: string[]; assignedRuleIds: string[]; }
export interface CatalogPack { id: string; nameEn: string; nameAr: string; descriptionEn: string; descriptionAr: string; kind: string; version: string; rules: CatalogRule[]; installation?: CatalogInstallationState | null; }
export interface CatalogInstallRequest { packId: string; name: string; ruleIds: string[]; language: "ar"|"en"; }
export interface ApiStandardRuleDto { sourceReference?: string; sourceUrl?: string; id: string; standardId: string; ruleName: string; ruleDescription?: string; ruleType: RuleType; target: RuleTarget; expression?: string; severity: ValidationSeverity; errorMessage: string; suggestedFix?: string; isActive: boolean; createdAt: string; }
export interface CreateRuleRequest { ruleName: string; ruleDescription?: string; ruleType: RuleType; target: RuleTarget; expression?: string; severity: ValidationSeverity; errorMessage: string; suggestedFix?: string; isActive: boolean; }

export interface ApiStandardAssignmentDto { id: string; standardId: string; standardName: string; scope: AssignmentScope; scopeId: string; scopeName: string; }
export interface CreateAssignmentRequest { scope: AssignmentScope; scopeId: string; }

export interface ValidationRunDto { id: string; standardId: string; standardName: string; status: ValidationRunStatus; totalEndpoints: number; passedEndpoints: number; failedEndpoints: number; overallComplianceScore: number | null; createdAt: string; completedAt?: string; errorMessage?: string; }
export interface GovernanceHistoryRow { runId:string; standardName:string; scopeType:string; scopeName?:string; status:ValidationRunStatus; startedAt:string; completedAt?:string; totalEndpoints:number; passedEndpoints:number; failedEndpoints:number; unverifiedEndpoints:number; complianceScore:number|null; }
export interface GovernanceEvidenceCounts { applicable:number; passed:number; failed:number; missing:number; stale:number; unverified:number; notApplicable:number; verified:number; coverage:number|null; compliance:number|null; }
export interface GovernanceEvidenceResource { teamId:string; teamName:string; systemId:string; systemName:string; environmentId:string; environmentName:string; endpoints:number; counts:GovernanceEvidenceCounts; }
export interface GovernanceEvidenceFinding { runId:string; standardName:string; ruleName:string; path:string; method:string; systemName:string; environmentName:string; severity:ValidationSeverity; evaluatedAt:string; }
export interface GovernancePerformanceEvidence { asOf:string; since:string; targetMs:number; samples:number; limited:boolean; successfulResponses:number; httpErrors:number; noHttpResponse:number; unmeasured:number; withinTarget:number; overTarget:number; latestSuccessfulMs:number|null; medianMs:number|null; p95Ms:number|null; maxMs:number|null; outcome:'NotEvaluated'|'Exceeded'|'WithinSampleTarget'; }
export interface GovernanceEvidenceDashboard { asOf:string; windowStart:string; endpoints:number; uncoveredEndpoints:number; counts:GovernanceEvidenceCounts; resources:GovernanceEvidenceResource[]; findings:GovernanceEvidenceFinding[]; totalFindings:number; }

export interface GovernanceOverviewDto { standards:number; activeStandards:number; activeRules:number; assignedEndpoints:number; latestComplianceScore:number|null; latestTotalEndpoints:number|null; latestPassedEndpoints:number|null; }
export interface ValidationPreviewDto { activeRules:number; assignmentCount:number; endpointCount:number; systemCount:number; environmentCount:number; organizationWide:boolean; }
export interface RunValidationRequest { standardId: string; scopeTeamId?: string; scopeSystemId?: string; scopeEnvironmentId?: string; scopeSwaggerSourceId?: string; scopeEndpointId?: string; }

export interface ValidationResultDto { id: string; endpointId: string; endpointPath: string; endpointMethod: string; endpointTag?: string; ruleId: string; ruleName: string; ruleType: RuleType; status: ValidationStatus; severity: ValidationSeverity; message?: string; suggestedFix?: string; }

export interface SeverityBreakdownDto { severity: ValidationSeverity; failedCount: number; }
export interface EndpointComplianceSummaryDto { endpointId: string; path: string; method: string; tag?: string; complianceScore: number | null; passedRules: number; failedRules: number; skippedRules: number; errors: number; warnings: number; violations: ValidationResultDto[]; notApplicableRules?: number; skippedDetails?: ValidationResultDto[]; }
export interface ComplianceReportDto { runId: string; standardId: string; standardName: string; runDate: string; totalEndpoints: number; passedEndpoints: number; failedEndpoints: number; overallScore: number | null; severityBreakdown: SeverityBreakdownDto[]; endpointSummaries: EndpointComplianceSummaryDto[]; }

export interface EndpointRunComplianceDto { runId: string; standardId: string; standardName: string; complianceScore: number | null; passedRules: number; failedRules: number; runDate: string; results: ValidationResultDto[]; }
export interface EndpointComplianceDto { endpointId: string; path: string; method: string; tag?: string; runHistory: EndpointRunComplianceDto[]; }
