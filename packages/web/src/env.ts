import type { Logger, Principal, SqlDatabase } from '../../core-ts/src/index.ts';
import type { Operation } from './generated/contract.ts';

export type WorkerBindings = {
  DB?: SqlDatabase;
  ACCESS_ISSUER?: string;
  ACCESS_AUDIENCE?: string;
  TRUSTED_ORIGIN?: string;
  CSRF_SECRET?: string;
  ADMIN_SUBJECT_ALLOWLIST?: string;
};

export type AppEnv = {
  Bindings: WorkerBindings;
  Variables: {
    requestId: string;
    principal: Principal;
    logger: Logger;
    operation?: Operation;
    query?: Record<string, string | string[]>;
    body?: unknown;
    errorCode?: string;
  };
};
