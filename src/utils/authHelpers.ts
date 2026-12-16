import type { User } from '@supabase/supabase-js';

export function validatePasswordStrength(password: string): {
  valid: boolean;
  error?: string;
} {
  if (typeof password !== 'string' || password.length < 8) {
    return {
      valid: false,
      error: 'Password must be at least 8 characters long.',
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      error: 'Password must be 128 characters or fewer.',
    };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      error: 'Password must include both letters and numbers.',
    };
  }
  return { valid: true };
}

export function hasEmailPasswordIdentity(user: User | null | undefined): boolean {
  if (!user) return false;
  const providers = Array.isArray(user.app_metadata?.providers)
    ? (user.app_metadata.providers as string[])
    : [];
  if (providers.includes('email')) return true;
  const identities = Array.isArray(user.identities) ? user.identities : [];
  return identities.some((id) => id.provider === 'email');
}

export function hasGoogleIdentity(user: User | null | undefined): boolean {
  if (!user) return false;
  const providers = Array.isArray(user.app_metadata?.providers)
    ? (user.app_metadata.providers as string[])
    : [];
  if (providers.includes('google')) return true;
  const identities = Array.isArray(user.identities) ? user.identities : [];
  return identities.some((id) => id.provider === 'google');
}

export function isObfuscatedExistingSignup(user: User | null | undefined): boolean {
  // Supabase Auth returns user with empty identities array when email already exists and confirmation is enabled
  return Boolean(user && Array.isArray(user.identities) && user.identities.length === 0);
}

export function formatAuthError(
  rawMessage: string,
  context: 'signin' | 'signup' | 'reset' | 'password_update' | 'oauth' = 'signin'
): string {
  const msg = rawMessage.trim();
  if (!msg) return 'Authentication could not be completed. Please try again.';

  if (/invalid login credentials/i.test(msg)) {
    return 'Incorrect email or password. If you previously signed in with Google, use Continue with Google or click Forgot Password to set a website password.';
  }
  if (/email not confirmed/i.test(msg)) {
    return 'Your email address is not verified yet. Please check your inbox or resend the verification email below.';
  }
  if (/user already registered|already been registered/i.test(msg)) {
    if (context === 'signup') {
      return 'We processed your request. If this email is new or unverified, check your inbox for a verification link — or try Sign In / Continue with Google if you already registered.';
    }
  }
  if (/rate limit|too many requests|for security purposes/i.test(msg)) {
    return 'Too many requests in a short time. Please wait a minute before trying again.';
  }
  if (/new password should be different/i.test(msg)) {
    return 'Your new password must be different from your current password.';
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Network error while contacting authentication services. Please check your internet connection and retry.';
  }
  return msg;
}
