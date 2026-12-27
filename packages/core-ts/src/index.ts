// Public API of @kgx/core-ts. packages/web may import ONLY this entry (NFR-08 gate).
import { auditInsert } from './adapters/d1/audit-writer.ts';
import { revisionMatches, runAtomic } from './adapters/d1/batch-runner.ts';
import { createCloudflareImagesAdapter, type CfImagesBinding } from './adapters/cf/cf-images.ts';
import { createResendEmailAdapter, type ResendAdapterConfig } from './adapters/cf/resend-adapter.ts';
import {
  createAdminHomepageService as createAdminHomepageServiceCore,
  type AdminHomepageDeps,
  type AdminHomepageService
} from './application/admin-homepage.ts';
import {
  processOpsInboxCommand as processOpsInboxCommandCore,
  canonicalCommandMessage,
  verifyEd25519Command,
  type OpsInboxDeps,
  type SignedDeletionCommand
} from './application/ops-inbox-deletion.ts';
import {
  ALLOWED_TASK_KINDS,
  createBackupSnapshot,
  restoreFromBackup,
  runProcessImageJobs,
  runProcessImportRowJobs,
  runT1Dispatcher,
  runT2OpsInboxCron as runT2OpsInboxCronCore,
  runT3RetentionGc,
  type ResendPort
} from './application/cron-tasks.ts';
import type { Clock, IdGenerator, R2BucketPort, SqlDatabase } from './ports/index.ts';
import {
  createLeadService as createLeadServiceCore,
  type LeadService,
  type LeadServiceDeps
} from './application/lead-service.ts';
import {
  createImportService as createImportServiceCore,
  type ImportService,
  type ImportServiceDeps
} from './application/import-service.ts';
import {
  createMediaService as createMediaServiceCore,
  type MediaService,
  type MediaServiceDeps
} from './application/media-service.ts';
import {
  createAdminProjectsService as createAdminProjectsServiceCore,
  type AdminProjectsDeps,
  type AdminProjectsService
} from './application/admin-projects.ts';
import {
  createAuthService as createAuthServiceCore,
  type AuthService,
  type AuthServiceDeps
} from './application/auth-service.ts';

export { AppError, InfrastructureError, SAFE_ERROR_STATUS, toErrorBody } from './domain/errors.ts';
export type { ErrorBody, FieldError, SafeErrorCode } from './domain/errors.ts';
export { ANONYMOUS } from './domain/principal.ts';
export type { Principal, PrincipalKind } from './domain/principal.ts';
export type {
  Clock,
  IdGenerator,
  ImageTransformPort,
  LogSink,
  PrincipalResolver,
  R2BucketPort,
  R2ObjectResult,
  RateLimitDecision,
  RateLimiter,
  SqlDatabase,
  SqlStatement,
  WriteSecurityGuard
} from './ports/index.ts';
export { createSessionCsrfOriginGuard } from './application/security-guard.ts';
export type { SessionCsrfOriginGuardDeps } from './application/security-guard.ts';
export { createD1RateLimiter, isRateLimitedPath } from './application/rate-limit.ts';
export type { D1RateLimiterDeps } from './application/rate-limit.ts';
export { createPublicReadService } from './application/public-read.ts';
export type {
  CategoryDto,
  HomepageDto,
  ProjectCardDto,
  PublicMediaDto,
  PublicMediaVariantDto,
  PublicProjectDto,
  PublicReadDeps,
  PublicReadService
} from './application/public-read.ts';
export { createLogger } from './application/logger.ts';
export type { LogEvent, Logger, Severity } from './application/logger.ts';
export { createAccessJwksVerifier } from './application/access-jwks.ts';
export type { AccessJwksOptions, AccessJwtVerifier, JwkKey, JwkSet, VerifiedAccessClaims } from './application/access-jwks.ts';
export {
  createPrincipalResolver,
  PREAUTH_CSRF_COOKIE_NAME,
  SESSION_ABSOLUTE_MS,
  SESSION_COOKIE_NAME,
  SESSION_IDLE_MS
} from './application/auth-service.ts';
export type {
  AdminInfo,
  AuthConfig,
  AuthService,
  CsrfResult,
  LoginResult,
  LogoutResult,
  PrincipalResolverDeps,
  ServiceTokenCredential
} from './application/auth-service.ts';

export type {
  AdminHomepageDeps,
  AdminHomepageService,
  HomepageSectionDto,
  HomepageSectionKey
} from './application/admin-homepage.ts';
export type {
  AdminProjectDto,
  AdminProjectsDeps,
  AdminProjectsService,
  MediaPlacementInput,
  ProjectInputDto,
  ProjectPreviewData
} from './application/admin-projects.ts';

export function createAuthService(deps: Omit<AuthServiceDeps, 'buildAuditInsert'>): AuthService {
  return createAuthServiceCore({ ...deps, buildAuditInsert: auditInsert });
}

export function createAdminHomepageService(
  deps: Omit<AdminHomepageDeps, 'runAtomic' | 'revisionMatches' | 'buildAuditInsert'>
): AdminHomepageService {
  return createAdminHomepageServiceCore({ ...deps, runAtomic, revisionMatches, buildAuditInsert: auditInsert });
}

export { MAX_IMAGE_FILE_BYTES, MAX_IMAGE_DIMENSION, MAX_IMAGE_PIXELS, inspectStaticImage } from './application/media-image-guard.ts';
export type { InspectedImage } from './application/media-image-guard.ts';
export type { MediaAssetDto, MediaService, MediaServiceDeps, VariantProfile } from './application/media-service.ts';

export { CSV_V2_COLUMNS, MAX_CSV_BYTES, MAX_CSV_ROWS, buildCsvV2Template, parseCsvV2 } from './application/csv-v2-parser.ts';
export type { ImportRowInput } from './application/csv-v2-parser.ts';
export { assertSafeRemoteUrl, fetchSafeRemoteImage } from './application/ssrf-fetch.ts';
export type { FetchLike } from './application/ssrf-fetch.ts';
export type { ImportBatchDto, ImportRowDto, ImportService, ImportServiceDeps, ImportValidationErrorDto } from './application/import-service.ts';

export {
  CONTACT_EMAIL_LAST_ERROR_CODES,
  classifyResendFailure,
  isContactEmailRetryable,
  updateContactEmailLastErrorStmt
} from './application/contact-email-last-error.ts';
export type { ContactEmailLastErrorCode } from './application/contact-email-last-error.ts';
export { LEAD_RETENTION_MS, normalizeVnPhone } from './application/lead-service.ts';
export type { LeadDto, LeadReceiptDto, LeadService, LeadServiceDeps, LeadSubmitInput } from './application/lead-service.ts';

export { canonicalCommandMessage, verifyEd25519Command } from './application/ops-inbox-deletion.ts';
export type { OpsInboxDeps, SignedDeletionCommand } from './application/ops-inbox-deletion.ts';
export { createCloudflareImagesAdapter } from './adapters/cf/cf-images.ts';
export type { CfImagesBinding } from './adapters/cf/cf-images.ts';
export { createResendEmailAdapter } from './adapters/cf/resend-adapter.ts';
export type { ResendAdapterConfig } from './adapters/cf/resend-adapter.ts';
export {
  ALLOWED_TASK_KINDS,
  createBackupSnapshot,
  restoreFromBackup,
  runProcessImageJobs,
  runProcessImportRowJobs,
  runT1Dispatcher,
  runT3RetentionGc
} from './application/cron-tasks.ts';
export type { ResendPort } from './application/cron-tasks.ts';

export function runT2OpsInboxCron(deps: {
  db: SqlDatabase;
  opsBucket: R2BucketPort;
  ownerPublicKeySpkiB64u: string;
  clock: Clock;
  ids: IdGenerator;
}) {
  return runT2OpsInboxCronCore({ ...deps, runAtomic, buildAuditInsert: auditInsert });
}

export function processOpsInboxCommand(
  deps: Omit<OpsInboxDeps, 'runAtomic' | 'buildAuditInsert'>,
  cmd: SignedDeletionCommand,
  requestId: string
) {
  return processOpsInboxCommandCore({ ...deps, runAtomic, buildAuditInsert: auditInsert }, cmd, requestId);
}

export function createLeadService(
  deps: Omit<LeadServiceDeps, 'runAtomic' | 'revisionMatches' | 'buildAuditInsert'>
): LeadService {
  return createLeadServiceCore({ ...deps, runAtomic, revisionMatches, buildAuditInsert: auditInsert });
}

export function createImportService(
  deps: Omit<ImportServiceDeps, 'runAtomic' | 'revisionMatches' | 'buildAuditInsert'>
): ImportService {
  return createImportServiceCore({ ...deps, runAtomic, revisionMatches, buildAuditInsert: auditInsert });
}

export function createMediaService(
  deps: Omit<MediaServiceDeps, 'runAtomic' | 'revisionMatches'>
): MediaService {
  return createMediaServiceCore({ ...deps, runAtomic, revisionMatches });
}

export function createAdminProjectsService(
  deps: Omit<AdminProjectsDeps, 'runAtomic' | 'revisionMatches' | 'buildAuditInsert'>
): AdminProjectsService {
  return createAdminProjectsServiceCore({ ...deps, runAtomic, revisionMatches, buildAuditInsert: auditInsert });
}

export { createMenuService } from './application/menu-service.ts';
export type {
  MenuService,
  MenuServiceDeps,
  SiteMenuDetailDto,
  SiteMenuGroupDto,
  SiteMenuItemDto,
  SiteMenuWriteInput
} from './application/menu-service.ts';
