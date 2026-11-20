import { createApp } from './core.mjs';
import { createReadinessRuntime } from './readiness/integration.mjs';
import { createWorkerEnvComposition } from './readiness/cloud-adapters.mjs';
import { DomainError, ReadinessService } from './readiness/service.mjs';
import { createBoundedOrchestrator } from './readiness/orchestrator.mjs';
import { verifyAndReplayRestore } from './readiness/ledger-recovery.mjs';
import { parseStreamingMultipartUpload, inspectImageHeader } from './readiness/multipart.mjs';
import { readinessProfile } from './readiness/profile.mjs';

const L = readinessProfile.limits;
const apps = new WeakMap();

function database(env) {
  return {
    all: async (q, a = []) => (await env.DB.prepare(q).bind(...a).all()).results,
    get: (q, a = []) => env.DB.prepare(q).bind(...a).first(),
    exec: (q, a = []) => env.DB.prepare(q).bind(...a).run(),
    batch: s => env.DB.batch(s.map(([q, a = []]) => env.DB.prepare(q).bind(...a))),
    atomic: s => env.DB.batch(s.map(([q, a = []]) => env.DB.prepare(q).bind(...a)))
  };
}

function mountStagingDrills(app, { db, comp, readiness }) {
  if (!comp?.stagingDrillEnabled) return;

  const assertDrillAuth = c => {
    if (!comp.verifyDrillKey(c.req.header('x-staging-drill-key'))) {
      throw new DomainError(403, 'DRILL_FORBIDDEN');
    }
  };

  app.post('/lab/w3w4/tick', async c => {
    assertDrillAuth(c);
    const body = await c.req.json().catch(() => ({}));
    const now = Number.isSafeInteger(body?.clockNow) ? body.clockNow : Date.now();
    const clock = { now: () => now };
    if (body?.mode === 'full-runtime') {
      const result = await readiness.tick({
        pageSize: body?.pageSize ?? L.pageSize,
        externalUnits: body?.externalUnits ?? L.externalUnits
      });
      return c.json({ ok: true, mode: 'full-runtime', result });
    }
    const orch = createBoundedOrchestrator(db, {
      service: new ReadinessService(db, clock),
      clock,
      ports: comp.ports
    });
    const result = await orch.runTick({
      pageSize: body?.pageSize ?? L.pageSize,
      externalUnits: body?.externalUnits ?? L.externalUnits
    });
    return c.json({ ok: true, mode: 'staging-orchestrator', result });
  });

  app.post('/lab/w3w4/restore-drill', async c => {
    assertDrillAuth(c);
    const body = await c.req.json().catch(() => ({}));
    const now = Number.isSafeInteger(body?.clockNow) ? body.clockNow : Date.now();
    const clock = { now: () => now };
    const service = new ReadinessService(db, clock);

    if (body?.action === 'verify-rollback-rejected') {
      const badEpochAnchor = {
        getCurrent: async () => ({
          epoch: 0,
          eventCount: 0,
          manifestSha256: 'tampered-0',
          signature: 'tampered-rollback-anchor',
          keyVersion: comp.ports.activeKeyVersion
        })
      };
      try {
        await verifyAndReplayRestore(db, {
          service,
          ledgerStore: comp.ports.ledger,
          trustAnchor: badEpochAnchor,
          keyRegistry: comp.ports.keyRegistry,
          quotaFeed: body.quotaFeed,
          clock
        });
        return c.json({ ok: false, error: 'EXPECTED_ROLLBACK_REJECTION' }, 500);
      } catch (err) {
        await db.batch([["DELETE FROM restore_barriers WHERE state='FAILED'", []]]);
        return c.json({ ok: true, rejected: true, status: err.status ?? 500, code: err.code ?? 'INTERNAL_ERROR' });
      }
    }

    if (body?.action === 'replay-restore') {
      const result = await verifyAndReplayRestore(db, {
        service,
        ledgerStore: comp.ports.ledger,
        trustAnchor: comp.ports.trustAnchor,
        keyRegistry: comp.ports.keyRegistry,
        quotaFeed: body.quotaFeed,
        clock
      });
      return c.json({ ok: true, result });
    }

    throw new DomainError(422, 'VALIDATION_FAILED');
  });

  app.post('/lab/w3w4/multipart-guard', async c => {
    assertDrillAuth(c);
    const parsed = await parseStreamingMultipartUpload(c.req.raw, {
      maxFileBytes: L.fileBytes,
      maxEnvelopeBytes: L.envelopeBytes,
      maxHeaderBytes: L.partHeaderBytes,
      maxFilenameBytes: L.filenameBytes,
      maxBoundaryChars: L.boundaryChars,
      idleTimeoutMs: L.idleMs,
      wallTimeoutMs: L.uploadMs
    });
    const info = inspectImageHeader(parsed.bytes, { maxPixels: L.pixels, maxAxis: L.axis });
    return c.json({
      ok: true,
      filename: parsed.filename,
      fileBytes: parsed.fileBytes,
      format: info.format,
      mime: info.mime,
      width: info.width,
      height: info.height
    });
  });
}

function buildWorkerApp(env, db) {
  const prodEnabled = env.PRODUCTION_COMPOSITION_ENABLED === 'true';
  if (!prodEnabled) {
    const rateLimitConfig = env.RATE_LIMIT_HMAC_KEY
      ? {
          hmacKey: env.RATE_LIMIT_HMAC_KEY,
          trustCloudflareHeader: env.TRUST_CF_CONNECTING_IP !== 'false',
          allowLocalFallback: env.ALLOW_LOCAL_IP_FALLBACK === 'true'
        }
      : null;
    const readiness = env.READINESS_ENABLED === 'true'
      ? createReadinessRuntime(db, { rateLimitConfig })
      : null;
    return createApp(db, { key: env.LAB_KEY, architecture: env.ARCH, readiness });
  }

  const comp = createWorkerEnvComposition(env);
  const readiness = env.READINESS_ENABLED === 'true'
    ? createReadinessRuntime(db, {
        rateLimitConfig: comp.rateLimitConfig,
        ports: comp.ports,
        productionConfig: comp.productionConfig
      })
    : null;
  const app = createApp(db, { key: env.LAB_KEY, architecture: env.ARCH, readiness });
  if (readiness && comp.stagingDrillEnabled) {
    mountStagingDrills(app, { db, comp, readiness });
  }
  return app;
}

export default {
  async fetch(request, env) {
    const db = database(env);
    let app = apps.get(env);
    if (!app) {
      try {
        app = buildWorkerApp(env, db);
      } catch (error) {
        const status = error instanceof DomainError ? error.status : 500;
        const code = error instanceof DomainError ? error.code : 'INTERNAL_ERROR';
        return Response.json(
          {
            error: {
              code,
              message: 'Yêu cầu chưa thể hoàn tất.',
              requestId: crypto.randomUUID()
            }
          },
          {
            status,
            headers: {
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
              'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'"
            }
          }
        );
      }
      apps.set(env, app);
    }
    return app.fetch(request);
  },

  async scheduled(_event, env) {
    if (env.READINESS_ENABLED !== 'true') return;
    const db = database(env);
    if (env.PRODUCTION_COMPOSITION_ENABLED === 'true') {
      const comp = createWorkerEnvComposition(env);
      const runtime = createReadinessRuntime(db, {
        rateLimitConfig: comp.rateLimitConfig,
        ports: comp.ports,
        productionConfig: comp.productionConfig
      });
      return runtime.tick();
    }
    return createReadinessRuntime(db).tick();
  }
};
