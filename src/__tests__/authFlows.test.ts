import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import {
  formatAuthError,
  hasEmailPasswordIdentity,
  hasGoogleIdentity,
  isObfuscatedExistingSignup,
  validatePasswordStrength,
} from '../utils/authHelpers';

const mockSignInWithPassword = vi.fn();
const mockSignUp = vi.fn();
const mockResend = vi.fn();
const mockUpdateUser = vi.fn();
const mockResetPasswordForEmail = vi.fn();
const mockGetSession = vi.fn();
const mockSignOut = vi.fn();

vi.mock('../services/supabaseClient', () => ({
  isSupabaseConfigured: () => true,
  getSupabaseClient: () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      resend: mockResend,
      updateUser: mockUpdateUser,
      resetPasswordForEmail: mockResetPasswordForEmail,
      getSession: mockGetSession,
      signOut: mockSignOut,
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
    },
  }),
}));

// Import store after mocking supabaseClient
import { useAuthStore } from '../stores/useAuthStore';

describe('Python Mama V3 — Authentication, Password Management & Identity Safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: null,
      session: null,
      loading: false,
      error: null,
      passwordRecoveryActive: false,
    });
    vi.stubGlobal('window', {
      location: { origin: 'https://python-mama.vercel.app' },
    });
  });

  it('validates strong passwords and formats non-enumerating auth errors cleanly', () => {
    expect(validatePasswordStrength('short1').valid).toBe(false);
    expect(validatePasswordStrength('onlyletters').valid).toBe(false);
    expect(validatePasswordStrength('12345678').valid).toBe(false);
    expect(validatePasswordStrength('Python2026!').valid).toBe(true);

    expect(formatAuthError('Invalid login credentials', 'signin')).toContain(
      'Continue with Google'
    );
    expect(formatAuthError('Email not confirmed', 'signin')).toContain(
      'resend the verification email'
    );
    expect(formatAuthError('User already registered', 'signup')).not.toContain(
      'already exists'
    );
  });

  it('accurately detects linked Google vs Email identities for the same user', () => {
    const googleOnly = {
      id: 'uuid-123',
      app_metadata: { providers: ['google'] },
      identities: [{ provider: 'google' }],
    } as unknown as User;

    const linkedUser = {
      id: 'uuid-123',
      app_metadata: { providers: ['google', 'email'] },
      identities: [{ provider: 'google' }, { provider: 'email' }],
    } as unknown as User;

    expect(hasGoogleIdentity(googleOnly)).toBe(true);
    expect(hasEmailPasswordIdentity(googleOnly)).toBe(false);
    expect(hasGoogleIdentity(linkedUser)).toBe(true);
    expect(hasEmailPasswordIdentity(linkedUser)).toBe(true);
    expect(
      isObfuscatedExistingSignup({ identities: [] } as unknown as User)
    ).toBe(true);
  });

  it('prevents unauthenticated dashboard redirect when signup requires email confirmation', async () => {
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: 'uuid-new-1', identities: [{ id: '1' }] },
        session: null,
      },
      error: null,
    });

    const outcome = await useAuthStore
      .getState()
      .signUpWithEmail('new@example.com', 'Python2026', 'Aarav Sharma');

    expect(outcome.ok).toBe(true);
    expect(outcome.hasActiveSession).toBe(false);
    expect(outcome.requiresEmailVerification).toBe(true);
    expect(useAuthStore.getState().session).toBeNull();
  });

  it('handles existing account registration neutrally without creating duplicate session or leaking account existence', async () => {
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: 'uuid-dup-masked', identities: [] },
        session: null,
      },
      error: null,
    });

    const outcome = await useAuthStore
      .getState()
      .signUpWithEmail('existing@example.com', 'Python2026', 'Existing User');

    expect(outcome.ok).toBe(true);
    expect(outcome.hasActiveSession).toBe(false);
    expect(outcome.requiresEmailVerification).toBe(true);
    expect(outcome.neutralNotice?.toLowerCase()).not.toContain('already registered');
  });

  it('allows Google OAuth user to set a website password while preserving the exact same Supabase UUID', async () => {
    const googleUser = {
      id: 'uuid-same-999',
      email: 'learner@gmail.com',
      app_metadata: { providers: ['google'] },
      identities: [{ provider: 'google' }],
    } as unknown as User;

    useAuthStore.setState({ user: googleUser });
    mockUpdateUser.mockResolvedValueOnce({
      data: {
        user: {
          ...googleUser,
          app_metadata: { providers: ['google', 'email'] },
        },
      },
      error: null,
    });

    const ok = await useAuthStore.getState().setWebsitePassword('MyPython99');
    expect(ok).toBe(true);
    expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'MyPython99' });
    expect(useAuthStore.getState().user?.id).toBe('uuid-same-999');
  });

  it('verifies current password before updating during Change Password flow', async () => {
    useAuthStore.setState({
      user: {
        id: 'uuid-email-1',
        email: 'student@example.com',
        app_metadata: { providers: ['email'] },
      } as unknown as User,
    });

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'Invalid login credentials' },
    });

    const bad = await useAuthStore
      .getState()
      .changePassword('WrongOld1', 'NewPass2026');
    expect(bad).toBe(false);
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(useAuthStore.getState().error).toContain('Current password is incorrect');

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { session: { access_token: 'ok' } },
      error: null,
    });
    mockUpdateUser.mockResolvedValueOnce({
      data: { user: { id: 'uuid-email-1', email: 'student@example.com' } },
      error: null,
    });

    const good = await useAuthStore
      .getState()
      .changePassword('CorrectOld1', 'NewPass2026');
    expect(good).toBe(true);
    expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'NewPass2026' });
  });

  it('supports Resend Confirmation Email and Forgot / Complete Password Recovery flows', async () => {
    mockResend.mockResolvedValueOnce({ error: null });
    const resent = await useAuthStore
      .getState()
      .resendVerificationEmail('pending@example.com');
    expect(resent).toBe(true);
    expect(mockResend).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'signup',
        email: 'pending@example.com',
      })
    );

    mockResetPasswordForEmail.mockResolvedValueOnce({ error: null });
    const resetRequested = await useAuthStore
      .getState()
      .sendPasswordReset('recover@example.com');
    expect(resetRequested).toBe(true);
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
      'recover@example.com',
      { redirectTo: 'https://python-mama.vercel.app/reset-password' }
    );

    useAuthStore.setState({ passwordRecoveryActive: true });
    mockUpdateUser.mockResolvedValueOnce({
      data: { user: { id: 'uuid-rec-1' } },
      error: null,
    });
    const completed = await useAuthStore
      .getState()
      .completePasswordRecovery('Recovered2026');
    expect(completed).toBe(true);
    expect(useAuthStore.getState().passwordRecoveryActive).toBe(false);
  });
});
