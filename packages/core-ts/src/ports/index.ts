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
