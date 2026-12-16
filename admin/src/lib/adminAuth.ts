import { ADMIN_PRODUCTION_REDIRECT_URL, AdminApiError } from './adminApi';

export interface AdminSessionUser {
  id: string;
  email: string | null;
  displayName: string;
  roles: string[];
}

export interface AdminSessionResponse {
  authorized: boolean;
  user: AdminSessionUser;
}

export interface MinimalSupabaseAuthClient {
  auth: {
    getSession: () => Promise<{
      data: { session: { access_token: string } | null };
      error?: { message: string } | null;
    }>;
    signOut: () => Promise<unknown>;
    signInWithOAuth: (params: {
      provider: 'google';
      options?: { redirectTo?: string; queryParams?: Record<string, string> };
    }) => Promise<{ error: { message: string } | null }>;
  };
}

/**
 * Resolves the Google OAuth callback redirect URL.
 * Always targets https://python-mama-admin.vercel.app in production, while
 * allowing local dev origins (localhost / 127.0.0.1) during development.
 */
export function resolveAdminOAuthRedirectUrl(
  locationLike?: { origin?: string; hostname?: string }
): string {
  const loc =
    locationLike ??
    (typeof window !== 'undefined' ? window.location : undefined);
  const host = loc?.hostname || '';
  if (host === 'localhost' || host === '127.0.0.1') {
    return loc?.origin || 'http://localhost:5174';
  }
  return ADMIN_PRODUCTION_REDIRECT_URL;
}

/**
 * Extracts Supabase OAuth callback error descriptions if redirected back with ?error=... or #error=...
 */
export function parseOAuthCallbackError(
  search = typeof window !== 'undefined' ? window.location.search : '',
  hash = typeof window !== 'undefined' ? window.location.hash : ''
): string | null {
  const sources = [search.replace(/^\?/, ''), hash.replace(/^#/, '')];
  for (const raw of sources) {
    if (!raw) continue;
    const params = new URLSearchParams(raw);
    const desc = params.get('error_description') || params.get('error');
    if (desc) {
      return desc.replace(/\+/g, ' ');
    }
  }
  return null;
}

export function classifyAdminAuthError(err: unknown): string {
  if (err instanceof AdminApiError) {
    return err.message;
  }
  if (err instanceof Error) {
    const msg = err.message || '';
    if (/invalid login credentials/i.test(msg)) {
      return 'Invalid administrator email or password. Please check your credentials and try again.';
    }
    if (/email not confirmed/i.test(msg)) {
      return 'Administrator email is not confirmed yet. Confirm your email in Supabase Auth first.';
    }
    if (/failed to fetch|networkerror|load failed/i.test(msg)) {
      return 'Connection failed while reaching authentication or backend API (check CORS ADMIN_ORIGIN or server status).';
    }
    return msg;
  }
  return 'Super Admin authentication failed.';
}

/**
 * Validates the current Supabase session with the backend (/api/admin/session).
 * Automatically signs out non-super_admin or invalid sessions so unauthorized students
 * cannot remain signed in to the Admin Panel.
 */
export async function verifyAndEnforceSuperAdminSession(params: {
  supabase: MinimalSupabaseAuthClient | null;
  fetchSession: () => Promise<AdminSessionResponse>;
  callbackSearch?: string;
  callbackHash?: string;
}): Promise<{
  authorized: boolean;
  user: AdminSessionUser | null;
  error: string | null;
}> {
  const oauthError = parseOAuthCallbackError(
    params.callbackSearch,
    params.callbackHash
  );

  if (!params.supabase) {
    return {
      authorized: false,
      user: null,
      error:
        oauthError ||
        'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are missing.',
    };
  }

  const { data, error: sessionErr } = await params.supabase.auth.getSession();
  if (sessionErr) {
    return {
      authorized: false,
      user: null,
      error: classifyAdminAuthError(sessionErr),
    };
  }

  if (!data.session) {
    return {
      authorized: false,
      user: null,
      error: oauthError,
    };
  }

  try {
    const res = await params.fetchSession();
    const roles = Array.isArray(res.user?.roles) ? res.user.roles : [];
    if (!res.authorized || !roles.includes('super_admin')) {
      await params.supabase.auth.signOut();
      return {
        authorized: false,
        user: null,
        error:
          'Access denied: Only verified super_admin accounts may access the Admin Panel. Your session has been signed out.',
      };
    }
    return {
      authorized: true,
      user: res.user,
      error: null,
    };
  } catch (err) {
    if (
      err instanceof AdminApiError &&
      (err.code === 'FORBIDDEN' || err.code === 'UNAUTHORIZED')
    ) {
      await params.supabase.auth.signOut();
    }
    return {
      authorized: false,
      user: null,
      error: classifyAdminAuthError(err),
    };
  }
}

export async function triggerAdminGoogleOAuth(params: {
  supabase: MinimalSupabaseAuthClient | null;
  locationLike?: { origin?: string; hostname?: string };
}): Promise<{ started: boolean; redirectTo: string; error: string | null }> {
  if (!params.supabase) {
    return {
      started: false,
      redirectTo: ADMIN_PRODUCTION_REDIRECT_URL,
      error: 'Supabase Authentication is not configured.',
    };
  }

  const redirectTo = resolveAdminOAuthRedirectUrl(params.locationLike);
  const { error } = await params.supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: { prompt: 'select_account' },
    },
  });

  if (error) {
    return {
      started: false,
      redirectTo,
      error: classifyAdminAuthError(error),
    };
  }
  return { started: true, redirectTo, error: null };
}
