import { describe, expect, it, vi } from 'vitest';
import { AdminApiError } from '../lib/adminApi';
import {
  classifyAdminAuthError,
  parseOAuthCallbackError,
  resolveAdminOAuthRedirectUrl,
  triggerAdminGoogleOAuth,
  verifyAndEnforceSuperAdminSession,
  type MinimalSupabaseAuthClient,
} from '../lib/adminAuth';

function makeMockSupabase(options?: {
  hasSession?: boolean;
  oauthError?: string | null;
}) {
  const signOut = vi.fn().mockResolvedValue({});
  const signInWithOAuth = vi.fn().mockResolvedValue({
    error: options?.oauthError ? { message: options.oauthError } : null,
  });
  const getSession = vi.fn().mockResolvedValue({
    data: {
      session:
        options?.hasSession === false ? null : { access_token: 'mock-jwt-token' },
    },
    error: null,
  });

  const client: MinimalSupabaseAuthClient = {
    auth: {
      getSession,
      signOut,
      signInWithOAuth,
    },
  };

  return { client, signOut, signInWithOAuth, getSession };
}

describe('Super Admin Google OAuth & RBAC Session Enforcement', () => {
  it('redirects Google OAuth to https://python-mama-admin.vercel.app in production and localhost in dev', () => {
    expect(
      resolveAdminOAuthRedirectUrl({
        origin: 'https://python-mama-admin.vercel.app',
        hostname: 'python-mama-admin.vercel.app',
      })
    ).toBe('https://python-mama-admin.vercel.app');

    expect(
      resolveAdminOAuthRedirectUrl({
        origin: 'http://localhost:5174',
        hostname: 'localhost',
      })
    ).toBe('http://localhost:5174');
  });

  it('triggers Supabase Google OAuth with production redirect URL and account selector', async () => {
    const { client, signInWithOAuth } = makeMockSupabase();
    const res = await triggerAdminGoogleOAuth({
      supabase: client,
      locationLike: {
        origin: 'https://python-mama-admin.vercel.app',
        hostname: 'python-mama-admin.vercel.app',
      },
    });

    expect(res.started).toBe(true);
    expect(res.redirectTo).toBe('https://python-mama-admin.vercel.app');
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: 'https://python-mama-admin.vercel.app',
        queryParams: { prompt: 'select_account' },
      },
    });
  });

  it('allows dashboard access ONLY when backend returns authorized super_admin user', async () => {
    const { client, signOut } = makeMockSupabase({ hasSession: true });
    const outcome = await verifyAndEnforceSuperAdminSession({
      supabase: client,
      fetchSession: async () => ({
        authorized: true,
        user: {
          id: 'super-1',
          email: 'owner@pythonmama.in',
          displayName: 'Python Mama Owner',
          roles: ['super_admin'],
        },
      }),
    });

    expect(outcome.authorized).toBe(true);
    expect(outcome.user?.email).toBe('owner@pythonmama.in');
    expect(outcome.error).toBeNull();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('rejects unauthorized students on 403 AND immediately signs them out', async () => {
    const { client, signOut } = makeMockSupabase({ hasSession: true });
    const outcome = await verifyAndEnforceSuperAdminSession({
      supabase: client,
      fetchSession: async () => {
        throw new AdminApiError(
          'FORBIDDEN',
          'Access denied: Your account does not have Super Admin permissions. You have been signed out of the Admin Panel.',
          403
        );
      },
    });

    expect(outcome.authorized).toBe(false);
    expect(outcome.user).toBeNull();
    expect(outcome.error).toContain('Super Admin permissions');
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('rejects Google/Email user missing super_admin role even if authorized flag is malformed', async () => {
    const { client, signOut } = makeMockSupabase({ hasSession: true });
    const outcome = await verifyAndEnforceSuperAdminSession({
      supabase: client,
      fetchSession: async () => ({
        authorized: true,
        user: {
          id: 'stud-1',
          email: 'student@gmail.com',
          displayName: 'Student User',
          roles: ['student'],
        },
      }),
    });

    expect(outcome.authorized).toBe(false);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(outcome.error).toContain('super_admin');
  });

  it('surfaces clear error diagnostics for CORS/network failures, OAuth callback errors, and invalid credentials', async () => {
    const { client, signOut } = makeMockSupabase({ hasSession: true });
    const networkOutcome = await verifyAndEnforceSuperAdminSession({
      supabase: client,
      fetchSession: async () => {
        throw new AdminApiError(
          'NETWORK_OR_CORS',
          'Unable to connect to the backend API. Check CORS settings (ADMIN_ORIGIN).'
        );
      },
    });
    expect(networkOutcome.authorized).toBe(false);
    expect(networkOutcome.error).toContain('CORS');
    // Network error shouldn't wipe valid local session unexpectedly
    expect(signOut).not.toHaveBeenCalled();

    expect(
      parseOAuthCallbackError('?error=access_denied&error_description=User+cancelled+login')
    ).toBe('User cancelled login');

    expect(classifyAdminAuthError(new Error('Invalid login credentials'))).toContain(
      'Invalid administrator email or password'
    );
  });
});
