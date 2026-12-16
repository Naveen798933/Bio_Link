import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'
).replace(/\/$/, '');

export const adminSupabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true },
      })
    : null;

async function getAccessToken(): Promise<string | null> {
  if (!adminSupabase) return null;
  const { data } = await adminSupabase.auth.getSession();
  return data.session?.access_token ?? null;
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

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `Request failed (${res.status})`);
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

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `Download failed (${res.status})`);
  }
  return res.blob();
}

export async function uploadFileViaSignedUrl(params: {
  bucket: 'notes-assets' | 'company-logos';
  storagePath: string;
  file: File;
  folder: string;
}): Promise<string> {
  if (!adminSupabase) throw new Error('Supabase client is not configured');

  const signed = await adminFetch<{ token: string; path: string; signedUrl: string }>(
    '/api/admin/storage/signed-upload',
    {
      method: 'POST',
      body: JSON.stringify({
        bucket: params.bucket,
        path: params.storagePath,
      }),
    }
  );

  const { error } = await adminSupabase.storage
    .from(params.bucket)
    .uploadToSignedUrl(signed.path, signed.token, params.file, {
      contentType: params.file.type || 'image/webp',
    });

  if (error) throw new Error(error.message);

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
    }),
  });

  return pubData.publicUrl;
}
