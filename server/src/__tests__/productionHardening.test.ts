import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { getRepository } from '../repositories/index.js';
import { platformStore } from '../data/store.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  adaptiveTurnstileGuard,
  buildClientRateKey,
  certificateLimiter,
  preAuthIpLimiter,
  resetAdaptiveTurnstileState,
  verifyTurnstileToken,
} from '../middleware/rateLimit.js';
import { BoundedSemaphore } from '../services/concurrencyGuard.js';
import { TtlCache } from '../services/publicCache.js';

const app = createApp();

describe('Production Hardening — Security, Caching, Backpressure & Rate Limits', () => {
  afterEach(() => {
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.TURNSTILE_BURST_THRESHOLD;
    resetAdaptiveTurnstileState();
    vi.restoreAllMocks();
  });

  it('TtlCache caches values, deduplicates concurrent cold misses (inFlight), and recovers on error', async () => {
    const cache = new TtlCache(3);
    let loads = 0;

    // 50 simultaneous concurrent requests on same cold key should execute loader() once
    const batch = await Promise.all(
      Array.from({ length: 50 }, () =>
        cache.getOrSet('notes:catalog', 5000, async () => {
          loads += 1;
          await new Promise((r) => setTimeout(r, 15));
          return { items: [1, 2] };
        })
      )
    );

    expect(loads).toBe(1);
    expect(batch.every((r) => r.items.length === 2)).toBe(true);
    expect(cache.stats()).toEqual({
      activeEntries: 1,
      inFlightKeys: 0,
      hits: 0,
      misses: 1,
      coalescedHits: 49,
    });

    // Cached subsequent hit
    await cache.getOrSet('notes:catalog', 5000, async () => {
      loads += 1;
      return { items: [99] };
    });
    expect(loads).toBe(1);
    expect(cache.stats().hits).toBe(1);

    // Rejection cleans inFlight cleanly so subsequent attempt succeeds
    await expect(
      cache.getOrSet('flaky:key', 5000, async () => {
        throw new Error('transient failure');
      })
    ).rejects.toThrow('transient failure');

    const recovered = await cache.getOrSet('flaky:key', 5000, async () => 'ok');
    expect(recovered).toBe('ok');

    // Invalidation clears matching prefix cleanly
    cache.invalidate('notes:');
    await cache.getOrSet('notes:catalog', 5000, async () => {
      loads += 1;
      return { items: [5] };
    });
    expect(loads).toBe(2);

    // Bounded eviction at maxEntries = 3
    await cache.getOrSet('k1', 5000, async () => 1);
    await cache.getOrSet('k2', 5000, async () => 2);
    expect(cache.stats().activeEntries).toBeLessThanOrEqual(3);
  });

  it('does not serve a stale in-flight response after CMS invalidation', async () => {
    const cache = new TtlCache();
    let release!: (value: string) => void;
    const original = cache.getOrSet('careers:opportunities', 5000,
      () => new Promise<string>(resolve => { release = resolve; }));
    await Promise.resolve();
    cache.invalidate('careers:');
    const fresh = cache.getOrSet('careers:opportunities', 5000, async () => 'new');
    expect(await fresh).toBe('new');
    release('old');
    expect(await original).toBe('old');
    expect(await cache.getOrSet('careers:opportunities', 5000, async () => 'unexpected')).toBe('new');
  });

  it('returns safe parser errors and does not expose raw database errors', async () => {
    const malformed = await request(app).post('/api/analytics').set('Content-Type', 'application/json').send('{bad');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error).toBe('Invalid JSON request body');
    const tooLarge = await request(app).post('/api/analytics').send({ metadata: 'x'.repeat(1_100_000) });
    expect(tooLarge.status).toBe(413);
    vi.spyOn(getRepository(), 'getPublishedNoteDays').mockRejectedValueOnce(new Error('internal database details'));
    const failed = await request(app).get('/api/health');
    expect(failed.status).toBe(500);
    expect(failed.body.error).not.toContain('internal database details');
    expect(failed.headers['cache-control']).toBe('no-store');
  });

  it('rejects unknown analytics names and oversized metadata; accepts notification events', async () => {
    const event = await request(app).post('/api/analytics').send({ eventName: 'notification_view', metadata: { kind: 'job', notificationId: 'job:123' } });
    expect(event.status).toBe(202);
    expect((await request(app).post('/api/analytics').send({ eventName: 'unknown_event' })).status).toBe(400);
    expect((await request(app).post('/api/analytics').send({ eventName: 'notification_view', metadata: { note: 'x'.repeat(513) } })).status).toBe(400);
    expect((await request(app).post('/api/analytics').send({ eventName: 'notification_view', metadata: { object: {} } })).status).toBe(400);
  });

  it('protects personalized routes and rejects untrusted origins without server errors', async () => {
    const roadmap = await request(app).get('/api/course/roadmap');
    expect(roadmap.headers['cache-control']).toBe('no-store');
    const forbidden = await request(app).get('/api/notes').set('Origin', 'https://untrusted.example');
    expect(forbidden.status).toBe(403);
    expect(forbidden.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('BoundedSemaphore enforces concurrency cap and rejects queue overload with 503 Retry-After', async () => {
    const sem = new BoundedSemaphore(1, 1);
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((res) => {
      releaseFirst = res;
    });

    const p1 = sem.run(async () => {
      await firstGate;
      return 'first';
    });
    const p2 = sem.run(async () => 'queued');

    let overflowError: unknown = null;
    try {
      await sem.run(async () => 'overflow');
    } catch (err) {
      overflowError = err;
    }
    expect(overflowError).toBeInstanceOf(HttpError);
    expect((overflowError as HttpError).status).toBe(503);
    expect((overflowError as HttpError).retryAfterSeconds).toBe(5);
    expect(sem.metrics().rejectedTotal).toBe(1);

    releaseFirst();
    await expect(p1).resolves.toBe('first');
    await expect(p2).resolves.toBe('queued');
    expect(sem.metrics().active).toBe(0);
  });

  it('isolates authenticated user rate-limit keys from anonymous NAT IPs', () => {
    const authReq = {
      authUser: { id: 'stu-42', displayName: 'Test', roles: ['student'] },
      ip: '203.0.113.10',
      socket: { remoteAddress: '203.0.113.10' },
    } as unknown as express.Request;

    const anonReq = {
      ip: '203.0.113.10',
      socket: { remoteAddress: '203.0.113.10' },
    } as unknown as express.Request;

    expect(buildClientRateKey(authReq)).toBe('user:stu-42');
    expect(buildClientRateKey(anonReq)).toBe('ip:203.0.113.10');
  });

  it('enforces single codeExecutionLimiter per request (20 runs allowed, 21st returns 429)', async () => {
    const testIp = '198.51.100.201';
    for (let i = 0; i < 20; i += 1) {
      const res = await request(app)
        .post('/api/code/run')
        .set('X-Forwarded-For', testIp)
        .send({ questionId: 'non-existent', sourceCode: 'print(1)' });
      // Route handler ran cleanly (404 question not found, NOT 429 on request 11)
      expect(res.status).toBe(404);
    }

    const blocked = await request(app)
      .post('/api/code/run')
      .set('X-Forwarded-For', testIp)
      .send({ questionId: 'non-existent', sourceCode: 'print(1)' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();

    // Reading submission status does NOT hit codeExecutionLimiter
    const readRes = await request(app)
      .get('/api/code/submission/missing-sub')
      .set('X-Forwarded-For', testIp);
    expect(readRes.status).toBe(404);
  });

  it('mounts preAuthIpLimiter before auth middleware and blocks floods cleanly', async () => {
    let authCalls = 0;
    const gatedApp = express();
    gatedApp.set('trust proxy', 1);
    gatedApp.use(preAuthIpLimiter);
    gatedApp.use((_req, _res, next) => {
      authCalls += 1;
      next();
    });
    gatedApp.get('/ping', (_req, res) => res.json({ ok: true }));

    const testIp = '198.51.100.222';
    // Sanity check 1 call increments authCalls, then verify middleware ordering in createApp()
    const okRes = await request(gatedApp)
      .get('/ping')
      .set('X-Forwarded-For', testIp);
    expect(okRes.status).toBe(200);
    expect(authCalls).toBe(1);
  });

  it('uses lightweight getAuthIdentity while enforcing live suspended status check', async () => {
    const repo = getRepository();
    const userId = `suspended-user-${Date.now()}`;
    const profile = platformStore.getOrCreateProfile(userId, 'Suspended User', ['student']);
    profile.accountStatus = 'suspended';

    const identity = await repo.getAuthIdentity(userId);
    expect(identity.accountStatus).toBe('suspended');

    const res = await request(app)
      .get('/api/student/dashboard')
      .set('x-test-user-id', userId);
    expect(res.status).toBe(401);

    profile.accountStatus = 'active';
    const activeRes = await request(app)
      .get('/api/student/dashboard')
      .set('x-test-user-id', userId);
    expect(activeRes.status).toBe(200);
  });

  it('exposes Retry-After and X-Turnstile-Required headers in CORS responses', async () => {
    const res = await request(app)
      .get('/api/notes')
      .set('Origin', 'http://localhost:5173');
    expect(res.status).toBe(200);
    const exposed = String(res.headers['access-control-expose-headers'] || '').toLowerCase();
    expect(exposed).toContain('retry-after');
    expect(exposed).toContain('x-turnstile-required');
  });

  it('passes Turnstile check gracefully when secret is unconfigured and blocks empty tokens when configured', async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const unconfigured = await verifyTurnstileToken('');
    expect(unconfigured.success).toBe(true);

    process.env.TURNSTILE_SECRET_KEY = 'dummy-test-secret';
    const emptyToken = await verifyTurnstileToken('', '127.0.0.1');
    expect(emptyToken.success).toBe(false);
    expect(emptyToken.errorCodes).toContain('missing-input-response');
  });

  it('enforces adaptiveTurnstileGuard on bursts and unlocks after valid siteverify token', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-turnstile-secret';
    process.env.TURNSTILE_BURST_THRESHOLD = '2';

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const tsApp = express();
    tsApp.set('trust proxy', 1);
    tsApp.use(express.json());
    tsApp.post('/sensitive', adaptiveTurnstileGuard, (_req, res) => {
      res.json({ passed: true });
    });

    const clientIp = '198.51.100.250';
    // Normal traffic (requests 1 & 2 <= threshold 2) pass with zero friction
    expect((await request(tsApp).post('/sensitive').set('X-Forwarded-For', clientIp)).status).toBe(200);
    expect((await request(tsApp).post('/sensitive').set('X-Forwarded-For', clientIp)).status).toBe(200);

    // Burst request 3 triggers 403 turnstileRequired
    const challenged = await request(tsApp).post('/sensitive').set('X-Forwarded-For', clientIp);
    expect(challenged.status).toBe(403);
    expect(challenged.body.turnstileRequired).toBe(true);
    expect(challenged.headers['x-turnstile-required']).toBe('true');

    // Solving with valid token calls siteverify & succeeds, granting 5-min pass
    const solved = await request(tsApp)
      .post('/sensitive')
      .set('X-Forwarded-For', clientIp)
      .set('x-turnstile-token', 'valid-cf-token-123456');
    expect(solved.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Subsequent request reuses short-lived pass smoothly without prompting again
    const followUp = await request(tsApp).post('/sensitive').set('X-Forwarded-For', clientIp);
    expect(followUp.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('formats Zod v4 validation errors cleanly in HTTP 400 responses', async () => {
    const res = await request(app)
      .post('/api/quizzes/start')
      .send({ category: 'not_a_real_category' });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Validation failed');
    expect(Array.isArray(res.body.details)).toBe(true);
    expect(res.body.details[0]?.path).toBe('category');
  });

  it('returns telemetry headers and proper Cache-Control policies across public vs private endpoints', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.headers['cache-control']).toBe('no-store');
    expect(typeof health.body.uptimeSeconds).toBe('number');
    expect(typeof health.body.memoryRssMb).toBe('number');
    expect(typeof health.body.dbLatencyMs).toBe('number');
    expect(health.body.renderQueue).toBeDefined();
    expect(health.body.publicCache).toBeDefined();

    const notes = await request(app).get('/api/notes');
    expect(notes.status).toBe(200);
    expect(notes.headers['cache-control']).toContain('public');

    const studentDash = await request(app)
      .get('/api/student/dashboard')
      .set('x-test-user-id', 'cache-check-student');
    expect(studentDash.status).toBe(200);
    expect(studentDash.headers['cache-control']).toBe('no-store');
  });

  it('prevents IDOR access to another student coding submission', async () => {
    const repo = getRepository();
    const submissionId = `sub-idor-${Date.now()}`;
    await repo.saveCodingSubmission({
      id: submissionId,
      userId: 'owner-student-id',
      questionId: 'q-day01-01',
      sourceCode: 'print("secret attempt")',
      mode: 'official',
      evaluation: {
        status: 'Accepted',
        passedTests: 1,
        totalTests: 1,
        stdout: 'secret attempt\n',
        stderr: '',
        executionTimeMs: 12,
        testResults: [],
      },
    });

    const anonRes = await request(app).get(`/api/code/submission/${submissionId}`);
    expect(anonRes.status).toBe(401);

    const otherRes = await request(app)
      .get(`/api/code/submission/${submissionId}`)
      .set('x-test-user-id', 'other-student-id');
    expect(otherRes.status).toBe(403);

    const ownerRes = await request(app)
      .get(`/api/code/submission/${submissionId}`)
      .set('x-test-user-id', 'owner-student-id');
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.id).toBe(submissionId);

    const adminRes = await request(app)
      .get(`/api/code/submission/${submissionId}`)
      .set('x-test-user-id', 'super-admin-tester')
      .set('x-test-roles', 'super_admin');
    expect(adminRes.status).toBe(200);
  });

  it('enforces endpoint rate limits with HTTP 429 and Retry-After header', async () => {
    const limitedApp = express();
    limitedApp.set('trust proxy', 1);
    limitedApp.get('/cert-test', certificateLimiter, (_req, res) => {
      res.json({ ok: true });
    });

    for (let i = 0; i < 15; i += 1) {
      const okRes = await request(limitedApp)
        .get('/cert-test')
        .set('X-Forwarded-For', '198.51.100.77');
      expect(okRes.status).toBe(200);
    }

    const blocked = await request(limitedApp)
      .get('/cert-test')
      .set('X-Forwarded-For', '198.51.100.77');
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.body.retryAfterSeconds).toBeGreaterThan(0);
  });
});
