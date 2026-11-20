import { createApp } from './app.ts';

// Production entrypoint. Principal resolution is fail-closed (ANONYMOUS) until WP-03.
// Logs go to console as single-line JSON (allowlisted fields only).
const app = createApp({ logSink: { write: line => console.log(line) } });

export default { fetch: app.fetch };
