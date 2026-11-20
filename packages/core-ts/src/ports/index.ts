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
