// Public API of @kgx/core-ts. packages/web may import ONLY this entry (NFR-08 gate).
import { auditInsert } from './adapters/d1/audit-writer.ts';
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
  LogSink,
  PrincipalResolver,
  RateLimitDecision,
  RateLimiter,
  SqlDatabase,
  SqlStatement,
  WriteSecurityGuard
} from './ports/index.ts';
export { createSessionCsrfOriginGuard } from './application/security-guard.ts';
export type { SessionCsrfOriginGuardDeps } from './application/security-guard.ts';
export { createD1RateLimiter } from './application/rate-limit.ts';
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

export function createAuthService(deps: Omit<AuthServiceDeps, 'buildAuditInsert'>): AuthService {
  return createAuthServiceCore({ ...deps, buildAuditInsert: auditInsert });
}
