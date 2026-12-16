import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogIn, Mail } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { usePageMeta } from '../hooks/usePageMeta';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { BrandLogo } from '../components/common/BrandLogo';

export function LoginPage() {
  usePageMeta('Sign In — Python Mama');
  const navigate = useNavigate();
  const {
    signInWithEmail,
    signInWithGoogle,
    sendPasswordReset,
    loading,
    error,
    clearError,
  } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    const ok = await signInWithEmail(email, password);
    if (ok) navigate('/dashboard');
  };

  const handleReset = async () => {
    if (!email) return;
    const ok = await sendPasswordReset(email);
    if (ok) setResetSent(true);
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-3xl border border-white/10 bg-[#101C30]/85 p-6 sm:p-8 backdrop-blur-xl shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <BrandLogo size="md" />
          <h1 className="mt-4 font-display text-2xl font-bold text-white">
            Student Sign In
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            Unlock XP, streaks, verified leaderboards, and digital certificates.
          </p>
        </div>

        {!isSupabaseConfigured() && (
          <div className="mt-4 rounded-2xl border border-[#FFD343]/30 bg-[#FFD343]/10 p-3 text-xs text-amber-100">
            Supabase Auth credentials are not configured yet (`VITE_SUPABASE_URL`
            / `VITE_SUPABASE_ANON_KEY`). Guests can still browse all Notes,
            Careers, and browser Practice tools without signing in.
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {resetSent && (
          <div className="mt-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
            Password reset link sent to {email}.
          </div>
        )}

        <button
          type="button"
          onClick={() => signInWithGoogle()}
          disabled={loading}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/5 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-white/10"
        >
          Continue with Google
        </button>

        <div className="my-4 flex items-center gap-3 text-[11px] text-slate-500">
          <div className="h-px flex-1 bg-white/10" />
          OR EMAIL
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-full border border-white/15 bg-[#080F20] py-2.5 pl-10 pr-4 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-full border border-white/15 bg-[#080F20] py-2.5 pl-10 pr-4 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-[#38BDF8] hover:underline"
            >
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-full pm-btn-blue py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          New to Python Mama?{' '}
          <Link to="/register" className="font-semibold text-[#FFD343] hover:underline">
            Create Student Account
          </Link>
        </p>
      </div>
    </div>
  );
}
