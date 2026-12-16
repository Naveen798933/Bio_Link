import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
import {
  formatAuthError,
  isObfuscatedExistingSignup,
  validatePasswordStrength,
} from '../utils/authHelpers';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/storage';

const PREFS_KEY = 'pm_user_prefs_v2';

interface UserPrefs {
  mascotEnabled: boolean;
  soundEnabled: boolean;
  explanationLang: 'english' | 'tenglish';
}

const defaultPrefs: UserPrefs = safeGetLocalStorage<UserPrefs>(PREFS_KEY, {
  mascotEnabled: true,
  soundEnabled: false,
  explanationLang: 'english',
});

export interface SignUpOutcome {
  ok: boolean;
  hasActiveSession: boolean;
  requiresEmailVerification: boolean;
  neutralNotice?: string;
}

interface AuthState {
  user: User | null;
  session: Session | null;
  initialized: boolean;
  loading: boolean;
  error: string | null;
  passwordRecoveryActive: boolean;
  mascotEnabled: boolean;
  soundEnabled: boolean;
  explanationLang: 'english' | 'tenglish';
  init: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string,
    certificateName?: string
  ) => Promise<SignUpOutcome>;
  resendVerificationEmail: (email: string) => Promise<boolean>;
  signInWithGoogle: (redirectPath?: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  setWebsitePassword: (newPassword: string) => Promise<boolean>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<boolean>;
  completePasswordRecovery: (newPassword: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  setMascotEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setExplanationLang: (lang: 'english' | 'tenglish') => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  initialized: false,
  loading: false,
  error: null,
  passwordRecoveryActive: false,
  mascotEnabled: defaultPrefs.mascotEnabled,
  soundEnabled: defaultPrefs.soundEnabled,
  explanationLang: defaultPrefs.explanationLang,

  init: async () => {
    if (get().initialized) return;
    const supabase = getSupabaseClient();
    if (!supabase || !isSupabaseConfigured()) {
      set({ initialized: true });
      return;
    }

    const { data } = await supabase.auth.getSession();
    set({
      session: data.session ?? null,
      user: data.session?.user ?? null,
      initialized: true,
    });

    supabase.auth.onAuthStateChange((event, nextSession) => {
      set({
        session: nextSession ?? null,
        user: nextSession?.user ?? null,
        passwordRecoveryActive:
          event === 'PASSWORD_RECOVERY'
            ? true
            : event === 'SIGNED_OUT'
              ? false
              : get().passwordRecoveryActive,
      });
    });
  },

  signInWithEmail: async (email, password) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return false;
    }
    set({ loading: true, error: null });
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.session) {
      set({
        loading: false,
        error: formatAuthError(
          error?.message || 'Unable to create authenticated session.',
          'signin'
        ),
      });
      return false;
    }
    set({
      loading: false,
      session: data.session,
      user: data.user,
    });
    return true;
  },

  signUpWithEmail: async (email, password, displayName, certificateName) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return {
        ok: false,
        hasActiveSession: false,
        requiresEmailVerification: false,
      };
    }

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      set({ error: pwCheck.error || 'Weak password.' });
      return {
        ok: false,
        hasActiveSession: false,
        requiresEmailVerification: false,
      };
    }

    set({ loading: true, error: null });
    const redirectOrigin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: redirectOrigin ? `${redirectOrigin}/dashboard` : undefined,
        data: {
          full_name: displayName,
          certificate_name: certificateName || displayName,
        },
      },
    });

    if (error) {
      // Never leak whether account exists when signup collides
      if (/user already registered|already been registered/i.test(error.message)) {
        set({ loading: false, error: null });
        return {
          ok: true,
          hasActiveSession: false,
          requiresEmailVerification: true,
          neutralNotice:
            'If this email is eligible or awaiting confirmation, check your inbox for a verification link. If you already have an account, please sign in or use Google.',
        };
      }
      set({ loading: false, error: formatAuthError(error.message, 'signup') });
      return {
        ok: false,
        hasActiveSession: false,
        requiresEmailVerification: false,
      };
    }

    if (isObfuscatedExistingSignup(data.user) || !data.session) {
      set({
        loading: false,
        session: null,
        user: null,
      });
      return {
        ok: true,
        hasActiveSession: false,
        requiresEmailVerification: true,
        neutralNotice:
          'Verification email sent if this address is eligible for registration. Please check your inbox and confirm your email before signing in.',
      };
    }

    set({
      loading: false,
      session: data.session,
      user: data.user,
    });
    return {
      ok: true,
      hasActiveSession: true,
      requiresEmailVerification: false,
    };
  },

  resendVerificationEmail: async (email) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return false;
    }
    set({ loading: true, error: null });
    const redirectOrigin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: {
        emailRedirectTo: redirectOrigin ? `${redirectOrigin}/dashboard` : undefined,
      },
    });
    if (error) {
      set({ loading: false, error: formatAuthError(error.message, 'signup') });
      return false;
    }
    set({ loading: false });
    return true;
  },

  signInWithGoogle: async (redirectPath = '/dashboard') => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return;
    }
    set({ loading: true, error: null });
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${redirectPath}`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      set({ loading: false, error: formatAuthError(error.message, 'oauth') });
    }
  },

  sendPasswordReset: async (email) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return false;
    }
    set({ loading: true, error: null });
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      set({ loading: false, error: formatAuthError(error.message, 'reset') });
      return false;
    }
    set({ loading: false });
    return true;
  },

  setWebsitePassword: async (newPassword) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return false;
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      set({ error: pwCheck.error || 'Weak password.' });
      return false;
    }
    set({ loading: true, error: null });
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      set({
        loading: false,
        error: formatAuthError(error.message, 'password_update'),
      });
      return false;
    }
    set({
      loading: false,
      user: data.user ?? get().user,
    });
    return true;
  },

  changePassword: async (currentPassword, newPassword) => {
    const supabase = getSupabaseClient();
    const currentUser = get().user;
    if (!supabase || !currentUser?.email) {
      set({ error: 'Please sign in with your account email first.' });
      return false;
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      set({ error: pwCheck.error || 'Weak password.' });
      return false;
    }
    set({ loading: true, error: null });

    // Re-authenticate current password cleanly before modifying password
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: currentUser.email,
      password: currentPassword,
    });
    if (verifyErr) {
      set({
        loading: false,
        error: 'Current password is incorrect. Please check and try again.',
      });
      return false;
    }

    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      set({
        loading: false,
        error: formatAuthError(error.message, 'password_update'),
      });
      return false;
    }
    set({
      loading: false,
      user: data.user ?? get().user,
    });
    return true;
  },

  completePasswordRecovery: async (newPassword) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return false;
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      set({ error: pwCheck.error || 'Weak password.' });
      return false;
    }
    set({ loading: true, error: null });
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      set({
        loading: false,
        error: formatAuthError(error.message, 'password_update'),
      });
      return false;
    }
    set({
      loading: false,
      passwordRecoveryActive: false,
      user: data.user ?? get().user,
    });
    return true;
  },

  signOut: async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    set({ user: null, session: null, passwordRecoveryActive: false });
  },

  setMascotEnabled: (mascotEnabled) => {
    set({ mascotEnabled });
    const s = get();
    safeSetLocalStorage(PREFS_KEY, {
      mascotEnabled,
      soundEnabled: s.soundEnabled,
      explanationLang: s.explanationLang,
    });
  },

  setSoundEnabled: (soundEnabled) => {
    set({ soundEnabled });
    const s = get();
    safeSetLocalStorage(PREFS_KEY, {
      mascotEnabled: s.mascotEnabled,
      soundEnabled,
      explanationLang: s.explanationLang,
    });
  },

  setExplanationLang: (explanationLang) => {
    set({ explanationLang });
    const s = get();
    safeSetLocalStorage(PREFS_KEY, {
      mascotEnabled: s.mascotEnabled,
      soundEnabled: s.soundEnabled,
      explanationLang,
    });
  },

  clearError: () => set({ error: null }),
}));
