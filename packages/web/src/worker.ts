import { createApp, type AppDeps } from './app.ts';

// Production composition. Principal resolution is fail-closed (ANONYMOUS) until WP-03.
// Logs go to console as single-line JSON (allowlisted fields only).
export const productionDeps: AppDeps = { logSink: { write: line => console.log(line) } };

const app = createApp(productionDeps);

export default { fetch: app.fetch };
