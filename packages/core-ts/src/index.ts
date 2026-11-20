// Public API of @kgx/core-ts. packages/web may import ONLY this entry (NFR-08 gate).
export { AppError, InfrastructureError, SAFE_ERROR_STATUS, toErrorBody } from './domain/errors.ts';
export type { ErrorBody, FieldError, SafeErrorCode } from './domain/errors.ts';
export { ANONYMOUS } from './domain/principal.ts';
export type { Principal, PrincipalKind } from './domain/principal.ts';
export type { Clock, IdGenerator, LogSink, PrincipalResolver } from './ports/index.ts';
export { createLogger } from './application/logger.ts';
export type { LogEvent, Logger, Severity } from './application/logger.ts';
