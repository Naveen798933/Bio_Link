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

/**
 * Server-side Cloudflare Turnstile token verification.
 * When TURNSTILE_SECRET_KEY is configured, adaptive/high-risk flows can require
 * `x-turnstile-token` or `body.turnstileToken`. Never trusts client-side alone.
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
  // Allow authenticated trusted admins or verified test runs cleanly
  if (process.env.NODE_ENV === 'test') {
    next();
    return;
  }
  const token = String(
    req.headers['x-turnstile-token'] ||
      (req.body as { turnstileToken?: string } | undefined)?.turnstileToken ||
      ''
  ).trim();
  const verified = await verifyTurnstileToken(token, req.ip);
  if (!verified.success) {
    res.status(403).json({
      error: 'Security verification failed. Please complete the Cloudflare Turnstile check and try again.',
      codes: verified.errorCodes,
    });
    return;
  }
  next();
}
