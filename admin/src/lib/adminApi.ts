import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';
export const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:4000'
).replace(/\/$/, '');

export const ADMIN_PRODUCTION_REDIRECT_URL =
  import.meta.env?.VITE_ADMIN_REDIRECT_URL || 'https://python-mama-admin.vercel.app';

export type AdminApiErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NETWORK_OR_CORS'
  | 'SERVER_ERROR'
  | 'HTTP_ERROR';

export class AdminApiError extends Error {
  code: AdminApiErrorCode;
  status?: number;

  constructor(code: AdminApiErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'AdminApiError';
    this.code = code;
    this.status = status;
  }
}

export const adminSupabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;

async function getAccessToken(): Promise<string | null> {
  if (!adminSupabase) return null;
  const { data } = await adminSupabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function buildHttpError(status: number, bodyMessage?: string): AdminApiError {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'this origin';
  if (status === 401) {
    return new AdminApiError(
      'UNAUTHORIZED',
      bodyMessage || 'Your authentication session is invalid or expired. Please sign in again.',
      401
    );
  }
  if (status === 403) {
    return new AdminApiError(
      'FORBIDDEN',
      'Access denied: Your account does not have Super Admin permissions. You have been signed out of the Admin Panel.',
      403
    );
  }
  if (status >= 500) {
    return new AdminApiError(
      'SERVER_ERROR',
      bodyMessage ||
        `Backend API returned server error (${status}). Verify the Render backend and Supabase service status.`,
      status
    );
  }
  return new AdminApiError(
    'HTTP_ERROR',
    bodyMessage || `Request to ${origin} failed (${status}).`,
    status
  );
}

function buildNetworkOrCorsError(apiBaseUrl: string): AdminApiError {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'this domain';
  return new AdminApiError(
    'NETWORK_OR_CORS',
    `Unable to connect to the backend API (${apiBaseUrl}). This may be caused by a backend connection outage or CORS policy rejecting ${origin} (ensure ADMIN_ORIGIN allows this URL).`
  );
}

export async function adminFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw buildNetworkOrCorsError(API_BASE_URL);
  }

  if (!res.ok) {
    const body = (await res
      .json()
      .catch(() => ({ error: res.statusText }))) as {
      error?: string;
      details?: Array<{ path?: string; message?: string }>;
    };
    const detailText = Array.isArray(body.details) && body.details.length > 0
      ? body.details
          .map((d) => (d.path ? `${d.path}: ${d.message}` : d.message))
          .filter(Boolean)
          .join('; ')
      : '';
    const msg =
      detailText && body.error && !body.error.includes(detailText)
        ? `${body.error}: ${detailText}`
        : body.error || detailText;
    throw buildHttpError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export async function adminFetchBlob(
  path: string,
  options: RequestInit = {}
): Promise<Blob> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw buildNetworkOrCorsError(API_BASE_URL);
  }

  if (!res.ok) {
    const body = (await res
      .json()
      .catch(() => ({ error: res.statusText }))) as {
      error?: string;
      details?: Array<{ path?: string; message?: string }>;
    };
    const detailText = Array.isArray(body.details) && body.details.length > 0
      ? body.details
          .map((d) => (d.path ? `${d.path}: ${d.message}` : d.message))
          .filter(Boolean)
          .join('; ')
      : '';
    const msg =
      detailText && body.error && !body.error.includes(detailText)
        ? `${body.error}: ${detailText}`
        : body.error || detailText;
    throw buildHttpError(res.status, msg);
  }
  return res.blob();
}

export function downloadBlobSafely(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delayed revoke ensures mobile Safari / Chrome complete the blob download before cleanup
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export type AdminMediaBucket =
  | 'notes-assets'
  | 'company-logos'
  | 'website-assets'
  | 'certificate-assets';

function uploadWithXhrProgress(
  url: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Storage upload failed (HTTP ${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during file upload'));
    xhr.send(file);
  });
}

export async function uploadFileViaSignedUrl(params: {
  bucket: AdminMediaBucket;
  storagePath: string;
  file: File;
  folder: string;
  title?: string;
  altText?: string;
  onProgress?: (pct: number) => void;
}): Promise<string> {
  if (!adminSupabase) throw new Error('Supabase client is not configured');

  const signed = await adminFetch<{ token: string; path: string; signedUrl: string }>(
    '/api/admin/storage/signed-upload',
    {
      method: 'POST',
      body: JSON.stringify({
        bucket: params.bucket,
        path: params.storagePath,
        mimeType: params.file.type || undefined,
        sizeBytes: params.file.size,
      }),
    }
  );

  if (params.onProgress && signed.signedUrl) {
    await uploadWithXhrProgress(signed.signedUrl, params.file, params.onProgress);
  } else {
    const { error } = await adminSupabase.storage
      .from(params.bucket)
      .uploadToSignedUrl(signed.path, signed.token, params.file, {
        contentType: params.file.type || 'image/webp',
      });
    if (error) throw new Error(error.message);
  }

  const { data: pubData } = adminSupabase.storage
    .from(params.bucket)
    .getPublicUrl(signed.path);

  await adminFetch('/api/admin/media/register', {
    method: 'POST',
    body: JSON.stringify({
      bucket: params.bucket,
      storagePath: signed.path,
      publicUrl: pubData.publicUrl,
      fileName: params.file.name,
      mimeType: params.file.type || 'image/webp',
      sizeBytes: params.file.size,
      folder: params.folder,
      title: params.title ?? null,
      altText: params.altText ?? null,
    }),
  });

  return pubData.publicUrl;
}
