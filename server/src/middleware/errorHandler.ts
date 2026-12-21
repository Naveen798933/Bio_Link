import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  status: number;
  retryAfterSeconds?: number;
  constructor(status: number, message: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(err);
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  if (err instanceof ZodError) {
    const details = err.issues.map((e) => ({
      path: e.path.join('.'),
      message: e.message,
    }));
    const summary = details
      .map((d) => (d.path ? `${d.path}: ${d.message}` : d.message))
      .join('; ');
    res.status(400).json({
      error: summary ? `Validation failed: ${summary}` : 'Validation failed',
      details,
    });
    return;
  }

  if (err instanceof HttpError) {
    if (err.retryAfterSeconds && err.retryAfterSeconds > 0) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }
    res.status(err.status).json({
      error: err.status >= 500 && err.status !== 503 && err.status !== 504 ? 'Internal server error. Please retry later.' : err.message,
      ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
    });
    return;
  }

  // Express' JSON parser attaches a status/type to invalid or oversized bodies.
  // Never echo malformed request contents or raw database/upstream errors.
  const bodyError = err as { status?: number; type?: string } | null;
  if (bodyError?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body' });
    return;
  }
  if (bodyError?.status === 413) {
    res.status(413).json({ error: 'Request body too large' });
    return;
  }
  if (bodyError?.status === 415) {
    res.status(415).json({ error: 'Unsupported request encoding' });
    return;
  }
  res.status(500).json({ error: 'Internal server error. Please retry later.' });
}
