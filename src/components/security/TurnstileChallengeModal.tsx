import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import {
  getTurnstileSiteKey,
  useTurnstileStore,
} from '../../stores/useTurnstileStore';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'dark' | 'light' | 'auto';
          callback?: (token: string) => void;
          'error-callback'?: () => void;
          'expired-callback'?: () => void;
        }
      ) => string;
      remove?: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptLoadPromise: Promise<void> | null = null;

function ensureTurnstileScriptLoaded(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (!scriptLoadPromise) {
    scriptLoadPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${TURNSTILE_SCRIPT_URL}"]`
      );
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener(
          'error',
          () => reject(new Error('Failed to load Cloudflare Turnstile script.')),
          { once: true }
        );
        return;
      }
      const script = document.createElement('script');
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptLoadPromise = null;
        reject(new Error('Failed to load Cloudflare Turnstile script.'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptLoadPromise;
}

export function TurnstileChallengeModal() {
  const isOpen = useTurnstileStore((s) => s.isOpen);
  const reason = useTurnstileStore((s) => s.reason);
  const resolveChallenge = useTurnstileStore((s) => s.resolveChallenge);
  const cancelChallenge = useTurnstileStore((s) => s.cancelChallenge);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoadError(null);
    const siteKey = getTurnstileSiteKey();

    ensureTurnstileScriptLoaded()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile || !siteKey) {
          return;
        }
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'dark',
          callback: (token) => {
            if (!cancelled) resolveChallenge(token);
          },
          'error-callback': () => {
            if (!cancelled) {
              setLoadError('Verification widget encountered an issue. Please close and retry.');
            }
          },
          'expired-callback': () => {
            if (!cancelled) {
              setLoadError('Verification expired. Please verify again.');
            }
          },
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Unable to load security verification widget.'
          );
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Safe cleanup when DOM node is already unmounted
        }
      }
      widgetIdRef.current = null;
    };
  }, [isOpen, resolveChallenge]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pm-turnstile-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-md"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-white/15 bg-[#0F1B33] p-6 shadow-2xl">
        <button
          type="button"
          onClick={() => cancelChallenge()}
          aria-label="Close security verification"
          className="absolute right-4 top-4 rounded-full border border-white/15 bg-white/5 p-1.5 text-slate-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#38BDF8]/15 text-[#38BDF8]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2
              id="pm-turnstile-title"
              className="font-display text-lg font-bold text-white"
            >
              Quick Security Check
            </h2>
            <p className="text-xs text-slate-300">{reason}</p>
          </div>
        </div>

        <div className="mt-5 flex min-h-[72px] items-center justify-center rounded-2xl border border-white/10 bg-[#080F20] p-3">
          <div ref={containerRef} />
        </div>

        {loadError && (
          <p className="mt-3 text-xs text-rose-300" role="alert">
            {loadError}
          </p>
        )}

        <p className="mt-3 text-center text-[11px] text-slate-400">
          Protected by Cloudflare Turnstile to keep Python Mama fast for students.
        </p>
      </div>
    </div>
  );
}
