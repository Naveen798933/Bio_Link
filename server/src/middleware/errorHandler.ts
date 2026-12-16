import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  void next;
  if (err instanceof ZodError) {
    const details = err.errors.map((e) => ({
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
    res.status(err.status).json({ error: err.message });
    return;
  }

  const message =
    err instanceof Error ? err.message : 'Internal server error';
  res.status(500).json({ error: message });
}
