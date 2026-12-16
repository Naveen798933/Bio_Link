import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { getRepository } from '../repositories/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { buildClientRateKey, certificateLimiter, verifyTurnstileToken } from '../middleware/rateLimit.js';
import { BoundedSemaphore } from '../services/concurrencyGuard.js';
import { TtlCache } from '../services/publicCache.js';

const app = createApp();

describe('Production Hardening — Security, Caching, Backpressure & Rate Limits', () => {
  it('TtlCache caches values, counts hits/misses, evicts cleanly, and invalidates by prefix', async () => {
    const cache = new TtlCache(3);
    let loads = 0;

    const first = await cache.getOrSet('notes:catalog', 5000, async () => {
      loads += 1;
      return { items: [1, 2] };
    });
    const second = await cache.getOrSet('notes:catalog', 5000, async () => {
      loads += 1;
      return { items: [3, 4] };
    });

    expect(first).toEqual({ items: [1, 2] });
    expect(second).toEqual({ items: [1, 2] });
    expect(loads).toBe(1);
    expect(cache.stats()).toEqual({ activeEntries: 1, hits: 1, misses: 1 });

    await cache.getOrSet('careers:companies', 5000, async () => ['a']);
    cache.invalidate('notes:');

    const reloaded = await cache.getOrSet('notes:catalog', 5000, async () => {
      loads += 1;
      return { items: [5] };
    });
    expect(reloaded).toEqual({ items: [5] });
    expect(loads).toBe(2);

    // Bounded capacity eviction at maxEntries = 3
    await cache.getOrSet('k1', 5000, async () => 1);
    await cache.getOrSet('k2', 5000, async () => 2);
    expect(cache.stats().activeEntries).toBeLessThanOrEqual(3);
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

    // Queue already has 1 active and 1 waiting (maxConcurrent=1, maxQueue=1) -> next rejects with 503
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

  it('passes Turnstile check gracefully when secret is unconfigured and blocks empty tokens when configured', async () => {
    const prev = process.env.TURNSTILE_SECRET_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
    const unconfigured = await verifyTurnstileToken('');
    expect(unconfigured.success).toBe(true);

    process.env.TURNSTILE_SECRET_KEY = 'dummy-test-secret';
    const emptyToken = await verifyTurnstileToken('', '127.0.0.1');
    expect(emptyToken.success).toBe(false);
    expect(emptyToken.errorCodes).toContain('missing-input-response');

    if (prev !== undefined) process.env.TURNSTILE_SECRET_KEY = prev;
    else delete process.env.TURNSTILE_SECRET_KEY;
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
