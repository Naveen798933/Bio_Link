import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';

/**
 * Prefer authenticated user ID when verified so students behind shared campus/carrier
 * NAT IPs do not starve each other; fall back cleanly to trusted proxy IP.
 */
export function buildClientRateKey(req: Request): string {
  if (req.authUser?.id) {
    return `user:${req.authUser.id}`;
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `ip:${ip}`;
}

export function buildIpRateKey(req: Request): string {
  return `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
}

function createRateLimitHandler(windowMs: number, message: string) {
  const retrySeconds = Math.max(1, Math.ceil(windowMs / 1000));
  return (_req: Request, res: Response) => {
    res.setHeader('Retry-After', String(retrySeconds));
    res.status(429).json({
      error: message,
      retryAfterSeconds: retrySeconds,
    });
  };
}

/**
 * Fast pre-authentication IP flood guard mounted BEFORE `optionalAuth` so
 * anonymous bursts or forged Bearer tokens never hammer Supabase Auth or Postgres.
 */
export const preAuthIpLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: buildIpRateKey,
  skip: (req) => req.path === '/health' || req.path === '/api/health',
  handler: createRateLimitHandler(
    60 * 1000,
    'Too many requests from this IP address. Please wait a minute before retrying.'
  ),
});

export const standardApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: buildClientRateKey,
  skip: (req) => req.path === '/health' || req.path === '/api/health',
  handler: createRateLimitHandler(
    60 * 1000,
    'Too many requests. Please slow down and try again shortly.'
  ),
});

export const quizMutationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: buildClientRateKey,
  handler: createRateLimitHandler(
    60 * 1000,
    'Too many quiz attempts or submissions in a short window. Please wait a minute.'
  ),
});

export const codeExecutionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: buildClientRateKey,
  handler: createRateLimitHandler(
    60 * 1000,
    'Code execution rate limit reached. Please wait a moment before running again.'
  ),
});

export const certificateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: buildClientRateKey,
  handler: createRateLimitHandler(
    60 * 1000,
    'Too many certificate generation or verification requests. Please retry shortly.'
  ),
});

export const adminApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: buildClientRateKey,
  handler: createRateLimitHandler(
    60 * 1000,
    'Admin API rate limit reached. Please wait a moment.'
  ),
});

// ============================================================================
// Adaptive Cloudflare Turnstile Verification
// ============================================================================

const BURST_WINDOW_MS = 30 * 1000;
const PASS_TTL_MS = 5 * 60 * 1000;
const MAX_TRACKER_KEYS = 2500;

const suspiciousBurstTracker = new Map<
  string,
  { count: number; resetAt: number }
>();
const verifiedTurnstilePasses = new Map<string, number>();

export function resetAdaptiveTurnstileState(): void {
  suspiciousBurstTracker.clear();
  verifiedTurnstilePasses.clear();
}

function getTurnstileBurstThreshold(): number {
  const parsed = Number(process.env.TURNSTILE_BURST_THRESHOLD || 6);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 6;
}

function pruneBoundedMap<V>(map: Map<string, V>, isExpired: (v: V) => boolean) {
  if (map.size < MAX_TRACKER_KEYS) return;
  for (const [k, v] of map.entries()) {
    if (isExpired(v)) map.delete(k);
  }
  if (map.size >= MAX_TRACKER_KEYS) {
    const first = map.keys().next().value;
    if (first) map.delete(first);
  }
}

export function extractTurnstileToken(req: Request): string {
  return String(
    req.headers['x-turnstile-token'] ||
      (req.body as { turnstileToken?: string } | undefined)?.turnstileToken ||
      ''
  ).trim();
}

/**
 * Server-side Cloudflare Turnstile token verification.
 * When TURNSTILE_SECRET_KEY is configured, verifies `token` against Cloudflare siteverify.
 */
export async function verifyTurnstileToken(
  token: string,
  remoteIp?: string
): Promise<{ success: boolean; errorCodes?: string[] }> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { success: true };
  }
  if (!token || token.length < 10) {
    return { success: false, errorCodes: ['missing-input-response'] };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token);
    if (remoteIp) form.set('remoteip', remoteIp);

    const resp = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: form,
        signal: controller.signal,
      }
    );
    if (!resp.ok) {
      return { success: false, errorCodes: [`http-${resp.status}`] };
    }
    const payload = (await resp.json()) as {
      success?: boolean;
      'error-codes'?: string[];
    };
    return {
      success: Boolean(payload.success),
      errorCodes: payload['error-codes'],
    };
  } catch {
    return { success: false, errorCodes: ['siteverify-network-error'] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Strict Turnstile guard (requires valid token whenever TURNSTILE_SECRET_KEY is set).
 */
export async function requireTurnstileIfConfigured(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    next();
    return;
  }
  const token = extractTurnstileToken(req);
  const verified = await verifyTurnstileToken(token, req.ip);
  if (!verified.success) {
    res.setHeader('X-Turnstile-Required', 'true');
    res.status(403).json({
      error:
        'Security verification failed. Please complete the Cloudflare Turnstile check and try again.',
      turnstileRequired: true,
      codes: verified.errorCodes,
    });
    return;
  }
  next();
}

/**
 * Adaptive Turnstile guard: normal legitimate traffic proceeds with zero CAPTCHA friction.
 * Only enforces Turnstile challenge when a client exhibits suspicious high-frequency bursts
 * (or when explicitly flagged) and `TURNSTILE_SECRET_KEY` is configured.
 */
export async function adaptiveTurnstileGuard(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    next();
    return;
  }

  const key = buildClientRateKey(req);
  const now = Date.now();
  const existingPass = verifiedTurnstilePasses.get(key);
  if (existingPass && existingPass > now) {
    next();
    return;
  }

  const forceChallengeInTest =
    process.env.NODE_ENV === 'test' && req.headers['x-force-turnstile'] === '1';

  const current = suspiciousBurstTracker.get(key);
  const activeBucket =
    current && current.resetAt > now
      ? { count: current.count + 1, resetAt: current.resetAt }
      : { count: 1, resetAt: now + BURST_WINDOW_MS };

  pruneBoundedMap(suspiciousBurstTracker, (v) => v.resetAt <= now);
  suspiciousBurstTracker.set(key, activeBucket);

  const token = extractTurnstileToken(req);
  const needsChallenge =
    forceChallengeInTest ||
    activeBucket.count > getTurnstileBurstThreshold() ||
    token.length > 0;

  if (!needsChallenge) {
    next();
    return;
  }

  if (!token) {
    res.setHeader('X-Turnstile-Required', 'true');
    res.status(403).json({
      error:
        'Unusual traffic pace detected. Please complete the quick Cloudflare Turnstile verification to continue.',
      turnstileRequired: true,
      codes: ['missing-input-response'],
    });
    return;
  }

  const verified = await verifyTurnstileToken(token, req.ip);
  if (!verified.success) {
    res.setHeader('X-Turnstile-Required', 'true');
    res.status(403).json({
      error:
        'Security check could not be verified. Please retry the Cloudflare Turnstile verification.',
      turnstileRequired: true,
      codes: verified.errorCodes,
    });
    return;
  }

  pruneBoundedMap(verifiedTurnstilePasses, (exp) => exp <= now);
  verifiedTurnstilePasses.set(key, now + PASS_TTL_MS);
  suspiciousBurstTracker.delete(key);
  next();
}
