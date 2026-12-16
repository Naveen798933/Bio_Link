import { create } from 'zustand';

interface PendingChallenge {
  resolve: (token: string) => void;
  reject: (err: Error) => void;
}

interface TurnstileState {
  isOpen: boolean;
  reason: string;
  waiters: PendingChallenge[];
  recentToken: { value: string; expiresAt: number } | null;
  openChallenge: (reason?: string) => Promise<string>;
  resolveChallenge: (token: string) => void;
  cancelChallenge: (message?: string) => void;
}

const TOKEN_REUSE_TTL_MS = 30_000;

export function getTurnstileSiteKey(): string {
  return String(
    (import.meta.env as Record<string, string | undefined>)
      .VITE_TURNSTILE_SITE_KEY || ''
  ).trim();
}

export const useTurnstileStore = create<TurnstileState>((set, get) => ({
  isOpen: false,
  reason: 'Quick security check required to continue.',
  waiters: [],
  recentToken: null,

  openChallenge: (reason) => {
    const now = Date.now();
    const cached = get().recentToken;
    if (cached && cached.expiresAt > now) {
      return Promise.resolve(cached.value);
    }

    const siteKey = getTurnstileSiteKey();
    if (!siteKey) {
      return Promise.reject(
        new Error(
          'Security verification required by server, but Turnstile site key is not configured.'
        )
      );
    }

    return new Promise<string>((resolve, reject) => {
      set((state) => ({
        isOpen: true,
        reason:
          reason ||
          'Unusual traffic pace detected. Please verify below to continue safely.',
        waiters: [...state.waiters, { resolve, reject }],
      }));
    });
  },

  resolveChallenge: (token) => {
    const waiters = get().waiters;
    set({
      isOpen: false,
      waiters: [],
      recentToken: {
        value: token,
        expiresAt: Date.now() + TOKEN_REUSE_TTL_MS,
      },
    });
    for (const w of waiters) w.resolve(token);
  },

  cancelChallenge: (message) => {
    const waiters = get().waiters;
    set({ isOpen: false, waiters: [] });
    const err = new Error(message || 'Security verification was cancelled.');
    for (const w of waiters) w.reject(err);
  },
}));

/**
 * Triggers the interactive adaptive Turnstile challenge modal (or reuses a valid
 * recent token if already completed within 30s) and resolves with the token.
 */
export async function requestTurnstileToken(reason?: string): Promise<string> {
  return useTurnstileStore.getState().openChallenge(reason);
}
