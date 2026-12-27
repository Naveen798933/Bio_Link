import { useAuthStore } from '../stores/useAuthStore';
import { requestTurnstileToken } from '../stores/useTurnstileStore';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(
  /\/$/,
  ''
);

const DEFAULT_TIMEOUT_MS = 25_000;
const COLD_START_STATUSES = new Set([502, 503, 504]);

export function isBackendApiConfigured(): boolean {
  return Boolean(API_BASE);
}

export class ApiError extends Error {
  status: number;
  retryAfterSeconds?: number;
  constructor(status: number, message: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function parseRetryAfterSeconds(res: Response): number | undefined {
  const raw = res.headers.get('retry-after');
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.ceil(parsed) : undefined;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  if (!API_BASE) {
    throw new ApiError(
      503,
      'Backend API URL (VITE_API_BASE_URL) is not configured yet.'
    );
  }

  const method = (options.method || 'GET').toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD';
  const maxRetries = isIdempotent ? 2 : 0;

  // Public lists need no credentials or CORS preflight.
  const publicList = method === 'GET' && (
    ['/api/notes','/api/companies','/api/opportunities','/api/settings/public','/api/course/announcements','/api/quizzes'].includes(path) ||
    /^\/api\/(?:companies|opportunities)\/[^/?#]+$/.test(path) ||
    /^\/api\/notes\/\d+$/.test(path)
  );
  const token = publicList ? undefined : useAuthStore.getState().session?.access_token;
  const headers: Record<string, string> = {
    ...(!publicList ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await fetchWithTimeout(`${API_BASE}${path}`, {
        ...options,
        headers,
      }, timeoutMs);

      if (
        isIdempotent &&
        attempt < maxRetries &&
        COLD_START_STATUSES.has(response.status)
      ) {
        const retryAfterSec = parseRetryAfterSeconds(response);
        const backoffMs = retryAfterSec
          ? Math.min(retryAfterSec * 1000, 6000)
          : 900 * Math.pow(2, attempt);
        await sleep(backoffMs);
        continue;
      }

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const turnstileFlagged =
          response.status === 403 &&
          ((payload as { turnstileRequired?: boolean }).turnstileRequired === true ||
            response.headers.get('x-turnstile-required') === 'true') &&
          !headers['x-turnstile-token'];

        if (turnstileFlagged) {
          const baseMsg = (payload as { error?: string }).error;
          const turnstileToken = await requestTurnstileToken(baseMsg);
          const replayRes = await fetchWithTimeout(`${API_BASE}${path}`, {
            ...options,
            headers: {
              ...headers,
              'x-turnstile-token': turnstileToken,
            },
          }, timeoutMs);
          const replayPayload = await replayRes.json().catch(() => ({}));
          if (replayRes.ok) {
            return replayPayload as T;
          }
          const replayRetry = parseRetryAfterSeconds(replayRes);
          throw new ApiError(
            replayRes.status,
            (replayPayload as { error?: string }).error ||
              `Request failed (${replayRes.status})`,
            replayRetry
          );
        }

        const retryAfterSeconds = parseRetryAfterSeconds(response);
        const baseError =
          (payload as { error?: string }).error ||
          `Request failed (${response.status})`;
        const formatted =
          response.status === 429 && retryAfterSeconds
            ? `${baseError} Please wait ${retryAfterSeconds}s and retry.`
            : baseError;
        throw new ApiError(response.status, formatted, retryAfterSeconds);
      }

      return payload as T;
    } catch (err) {
      lastError = err;
      if (err instanceof ApiError) throw err;
      if (
        err instanceof DOMException &&
        err.name === 'AbortError' &&
        options.signal?.aborted
      ) {
        throw err;
      }
      if (isIdempotent && attempt < maxRetries) {
        await sleep(900 * Math.pow(2, attempt));
        continue;
      }
      const message =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'Server request timed out. If the backend is waking up, please try again in a few seconds.'
          : err instanceof Error
            ? err.message
            : 'Network error while connecting to server';
      throw new ApiError(503, message);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new ApiError(503, 'Service temporarily unavailable');
}

export async function downloadAuthenticatedFile(
  path: string,
  filename: string
): Promise<void> {
  if (!API_BASE) {
    throw new ApiError(503, 'Backend API URL is not configured.');
  }
  const token = useAuthStore.getState().session?.access_token;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetchWithTimeout(`${API_BASE}${path}`, { headers }, 45_000);
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new ApiError(
      res.status,
      body.error || 'Download failed',
      parseRetryAfterSeconds(res)
    );
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  // Keep blob URL alive briefly so iOS Safari / Android Chrome finish reading stream
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 5000);
}
