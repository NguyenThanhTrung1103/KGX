import type { CfImagesBinding, ImageTransformPort, Logger, Principal, R2BucketPort, ResendPort, SqlDatabase } from '../../core-ts/src/index.ts';
import type { Operation } from './generated/contract.ts';

export type WorkerBindings = {
  DB?: SqlDatabase;
  MEDIA_BUCKET?: R2BucketPort;
  OPS_INBOX_BUCKET?: R2BucketPort;
  RECOVERY_BUCKET?: R2BucketPort;
  IMAGES?: CfImagesBinding | ImageTransformPort;
  RESEND?: ResendPort;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  RESEND_TO_EMAIL?: string;
  OWNER_ED25519_PUBLIC_KEY?: string;
  ACCESS_ISSUER?: string;
  ACCESS_AUDIENCE?: string;
  ACCESS_JWKS_URL?: string;
  TRUSTED_ORIGIN?: string;
  CSRF_SECRET?: string;
  CURSOR_SECRET?: string;
  RATE_LIMIT_SECRET?: string;
  ADMIN_SUBJECT_ALLOWLIST?: string;
  SERVICE_TOKENS_JSON?: string;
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
