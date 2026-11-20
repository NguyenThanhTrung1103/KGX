import type { Clock, LogSink } from '../ports/index.ts';

// Structured logger (NFR-06 / TDD §OWASP #7): emits ONLY allowlisted fields whose values match strict
// shapes, so PII/secrets cannot be logged even if a caller passes them.
export type Severity = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export interface LogEvent {
  severity: Severity;
  module: string;
  action: string;
  requestId?: string;
  jobId?: string;
  durationMs?: number;
  code?: string;
}

export interface Logger {
  log(event: LogEvent): void;
}

const SEVERITIES = new Set<string>(['DEBUG', 'INFO', 'WARN', 'ERROR']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME = /^[a-z][a-z0-9._-]{0,63}$/;
const CODE = /^[A-Z][A-Z0-9_]{0,79}$/;

export function createLogger(sink: LogSink, clock: Clock): Logger {
  return {
    log(e: LogEvent): void {
      const rec: Record<string, string | number> = {
        timestamp: new Date(clock.now()).toISOString(),
        severity: SEVERITIES.has(e.severity) ? e.severity : 'INFO',
        module: typeof e.module === 'string' && NAME.test(e.module) ? e.module : 'invalid',
        action: typeof e.action === 'string' && NAME.test(e.action) ? e.action : 'invalid'
      };
      if (typeof e.requestId === 'string' && UUID.test(e.requestId)) rec.requestId = e.requestId;
      if (typeof e.jobId === 'string' && UUID.test(e.jobId)) rec.jobId = e.jobId;
      if (typeof e.durationMs === 'number' && Number.isFinite(e.durationMs) && e.durationMs >= 0) rec.durationMs = Math.round(e.durationMs);
      if (typeof e.code === 'string' && CODE.test(e.code)) rec.code = e.code;
      sink.write(JSON.stringify(rec));
    }
  };
}
