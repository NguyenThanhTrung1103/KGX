import type { Principal } from '../domain/principal.ts';

export interface Clock {
  now(): number;
}

export interface IdGenerator {
  uuid(): string;
}

export interface LogSink {
  write(line: string): void;
}

export interface PrincipalResolver {
  resolve(request: Request): Promise<Principal>;
}

export interface WriteSecurityGuard {
  verify(params: {
    operationId: string;
    method: string;
    principal: Principal;
    origin: string | null;
    csrfHeader: string | null;
  }): Promise<void>;
}

export type RateLimitDecision =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterSec: number };

export interface RateLimiter {
  check(request: Request, pathname: string): Promise<RateLimitDecision>;
}

// Minimal D1-compatible SQL port (structural subset of D1Database / D1PreparedStatement).
export interface SqlStatement {
  bind(...values: unknown[]): SqlStatement;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  run(): Promise<unknown>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

export interface SqlDatabase {
  prepare(sql: string): SqlStatement;
  batch(statements: SqlStatement[]): Promise<unknown[]>;
}

export interface R2ObjectResult {
  arrayBuffer(): Promise<ArrayBuffer>;
  httpMetadata?: { contentType?: string };
}

export interface R2ListResult {
  objects: { key: string }[];
  truncated: boolean;
}

export interface R2BucketPort {
  put(key: string, value: Uint8Array | ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<void>;
  get(key: string): Promise<R2ObjectResult | null>;
  delete(keys: string | string[]): Promise<void>;
  list?(options?: { prefix?: string; limit?: number }): Promise<R2ListResult>;
}

export interface ImageTransformPort {
  transformToWebp(
    source: Uint8Array,
    options: { width: number; quality: number }
  ): Promise<{ bytes: Uint8Array; width: number; height: number }>;
}

export interface ResendPort {
  sendContactEmail(params: { idempotencyKey: string; leadId: string; receiptCode: string }): Promise<{ ok: boolean; status: number; hasErrorBody: boolean; providerId?: string }>;
  sendDigestEmail?(params: { idempotencyKey: string; backupKey: string; digest: string }): Promise<{ ok: boolean; status: number; hasErrorBody: boolean; providerId?: string }>;
}
