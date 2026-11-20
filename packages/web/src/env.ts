import type { Logger, Principal } from '../../core-ts/src/index.ts';
import type { Operation } from './generated/contract.ts';

export type AppEnv = {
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
