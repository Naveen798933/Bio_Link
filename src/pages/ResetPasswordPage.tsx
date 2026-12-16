import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { usePageMeta } from '../hooks/usePageMeta';
import { BrandLogo } from '../components/common/BrandLogo';

export function ResetPasswordPage() {
  usePageMeta('Reset Password — Python Mama');
  const navigate = useNavigate();
  const {
    session,
    passwordRecoveryActive,
    completePasswordRecovery,
    sendPasswordReset,
    loading,
    error,
    clearError,
  } = useAuthStore();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [resetLinkSent, setResetLinkSent] = useState(false);

  const canSetNewPassword = Boolean(session || passwordRecoveryActive);

  const handleUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);
    if (newPassword !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    const ok = await completePasswordRecovery(newPassword);
    if (ok) {
      setDoneMessage('Your password has been updated cleanly. Redirecting to your Student Dashboard...');
      window.setTimeout(() => navigate('/dashboard'), 1200);
    }
  };

  const handleRequestLink = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);
    if (!recoveryEmail.trim()) return;
    const ok = await sendPasswordReset(recoveryEmail);
    if (ok) setResetLinkSent(true);
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-3xl border border-white/10 bg-[#101C30]/85 p-6 sm:p-8 backdrop-blur-xl shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <BrandLogo size="md" />
          <h1 className="mt-4 font-display text-2xl font-bold text-white">
            {canSetNewPassword ? 'Set New Password' : 'Reset Your Password'}
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            {canSetNewPassword
              ? 'Enter a strong new password (8+ characters with letters and numbers).'
              : 'Enter your email to receive a secure password reset link.'}
          </p>
        </div>

        {(error || localError) && (
          <div className="mt-4 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-200">
            {localError || error}
          </div>
        )}

        {doneMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{doneMessage}</span>
          </div>
        )}

        {resetLinkSent && (
          <div className="mt-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
            If an account exists for {recoveryEmail}, a password reset link has been sent to your inbox.
          </div>
        )}

        {canSetNewPassword ? (
          <form onSubmit={handleUpdatePassword} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                New Password (8+ chars, letters &amp; numbers)
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-full border border-white/15 bg-[#080F20] py-2.5 pl-10 pr-4 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Confirm New Password
              </label>
              <div className="relative">
                <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-full border border-white/15 bg-[#080F20] py-2.5 pl-10 pr-4 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full pm-btn-yellow py-2.5 text-sm font-bold transition hover:brightness-105 disabled:opacity-60"
            >
              {loading ? 'Updating Password...' : 'Save New Password'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRequestLink} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Account Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-full border border-white/15 bg-[#080F20] py-2.5 pl-10 pr-4 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full pm-btn-blue py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {loading ? 'Sending Reset Link...' : 'Send Password Reset Link'}
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-slate-400">
          Remembered your password?{' '}
          <Link to="/login" className="font-semibold text-[#38BDF8] hover:underline">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
