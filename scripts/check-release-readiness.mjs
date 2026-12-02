#!/usr/bin/env node
// D-1 release gate: fails (exit 1) while any contract operation or SSR route of the production composition
// still answers 501 NOT_IMPLEMENTED. Intended for WP-10 release checks (expected to FAIL until then).
import { unimplementedRoutes } from '../packages/web/src/app.ts';
import { productionDeps } from '../packages/web/src/worker.ts';

const missing = unimplementedRoutes(productionDeps);
console.log(JSON.stringify({ status: missing.length ? 'FAIL' : 'PASS', unimplemented: missing.length, routes: missing }, null, 2));
process.exit(missing.length ? 1 : 0);
