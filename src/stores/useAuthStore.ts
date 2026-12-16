import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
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

interface AuthState {
  user: User | null;
  session: Session | null;
  initialized: boolean;
  loading: boolean;
  error: string | null;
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
  ) => Promise<boolean>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<boolean>;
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

    supabase.auth.onAuthStateChange((_event, nextSession) => {
      set({
        session: nextSession ?? null,
        user: nextSession?.user ?? null,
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
      email,
      password,
    });
    if (error) {
      set({ loading: false, error: error.message });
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
      return false;
    }
    set({ loading: true, error: null });
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: displayName,
          certificate_name: certificateName || displayName,
        },
      },
    });
    if (error) {
      set({ loading: false, error: error.message });
      return false;
    }
    set({
      loading: false,
      session: data.session,
      user: data.user,
    });
    return true;
  },

  signInWithGoogle: async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return;
    }
    set({ loading: true, error: null });
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) {
      set({ loading: false, error: error.message });
    }
  },

  sendPasswordReset: async (email) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      set({ error: 'Supabase Authentication is not configured yet.' });
      return false;
    }
    set({ loading: true, error: null });
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) {
      set({ loading: false, error: error.message });
      return false;
    }
    set({ loading: false });
    return true;
  },

  signOut: async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    set({ user: null, session: null });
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
