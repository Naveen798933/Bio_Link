import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, KeyRound, Mail, RefreshCw, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { apiRequest, isBackendApiConfigured } from '../services/apiClient';
import { validatePasswordStrength } from '../utils/authHelpers';
import { usePageMeta } from '../hooks/usePageMeta';
import { BrandLogo } from '../components/common/BrandLogo';

function sanitizePreviewName(raw: string): string {
  return raw.replace(/<[^>]*>/g, '').trim().replace(/\s+/g, ' ');
}

export function RegisterPage() {
  usePageMeta('Create Account — Python Mama');
  const navigate = useNavigate();
  const {
    signUpWithEmail,
    resendVerificationEmail,
    signInWithGoogle,
    loading,
    error,
    clearError,
  } = useAuthStore();

  const [certificateName, setCertificateName] = useState('');
  const [nameConfirmed, setNameConfirmed] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [commOptIn, setCommOptIn] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [resendStatus, setResendStatus] = useState<string | null>(null);

  const previewName = sanitizePreviewName(certificateName);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);
    setResendStatus(null);

    if (previewName.length < 2) {
      setLocalError('Please enter your valid full name for certificates.');
      return;
    }
    if (!nameConfirmed) {
      setLocalError('Please confirm that your certificate name spelling is exact.');
      return;
    }
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      setLocalError(pwCheck.error || 'Please choose a stronger password.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    if (!termsAccepted) {
      setLocalError('Please accept the Privacy Policy and Terms to continue.');
      return;
    }

    const outcome = await signUpWithEmail(
      email,
      password,
      previewName,
      previewName
    );
    if (!outcome.ok) return;

    // Only redirect to /dashboard when Supabase issued an active authenticated session
    if (outcome.hasActiveSession) {
      if (isBackendApiConfigured()) {
        await apiRequest('/api/course/certificate-name', {
          method: 'POST',
          body: JSON.stringify({
            certificateName: previewName,
            confirmed: true,
          }),
        }).catch(() => {});
      }
      navigate('/dashboard');
      return;
    }

    setVerificationNotice(
      outcome.neutralNotice ||
        'Please verify your email address before accessing your Student Dashboard.'
    );
  };

  const handleResend = async () => {
    if (!email.trim()) return;
    setResendStatus(null);
    const ok = await resendVerificationEmail(email);
    if (ok) {
      setResendStatus('If this email awaits confirmation, a new verification link has been sent.');
    }
  };

  return (
    <div className="mx-auto max-w-lg py-6">
      <div className="rounded-3xl border border-white/10 bg-[#101C30]/85 p-6 sm:p-8 backdrop-blur-xl shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <BrandLogo size="md" />
          <h1 className="mt-4 font-display text-2xl font-bold text-white">
            Join Python Mama
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            Learn. Practice. Get Hired. Earn official verified 100-Day certificates.
          </p>
        </div>

        {(error || localError) && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{localError || error}</span>
          </div>
        )}

        {verificationNotice ? (
          <div className="mt-5 space-y-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-5 text-xs text-slate-200">
            <h2 className="font-display text-base font-bold text-emerald-300">
              Email Verification Required
            </h2>
            <p className="leading-relaxed">{verificationNotice}</p>
            {resendStatus && (
              <p className="text-[#FFD343] font-medium">{resendStatus}</p>
            )}
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={handleResend}
                className="inline-flex items-center gap-1.5 rounded-full pm-btn-yellow px-4 py-2 text-xs font-bold disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Resend Confirmation Email
              </button>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Go to Sign In
              </Link>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => signInWithGoogle('/dashboard')}
              disabled={loading}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/5 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Sign up with Google
            </button>

            <div className="my-4 flex items-center gap-3 text-[11px] text-slate-500">
              <div className="h-px flex-1 bg-white/10" />
              OR EMAIL REGISTRATION
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-200">
                  Full Name for Certificate
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={72}
                    value={certificateName}
                    onChange={(e) => setCertificateName(e.target.value)}
                    placeholder="e.g., Kota Naveen Kumar"
                    className="w-full rounded-full border border-white/15 bg-[#080F20] py-2.5 pl-10 pr-4 text-sm text-white focus:border-[#FFD343] focus:outline-none"
                  />
                </div>
                <p className="mt-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100">
                  <strong>Important:</strong> Your name will be printed exactly as entered on your Python Mama certificates. Please enter the correct full name and verify its spelling before continuing.
                </p>
                {previewName && (
                  <div className="mt-2 rounded-2xl border border-[#38BDF8]/30 bg-[#080F20]/80 px-4 py-2.5 text-center">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">
                      Your certificate will be issued to:
                    </p>
                    <p className="mt-0.5 font-serif text-base font-bold italic text-[#FFD343]">
                      {previewName}
                    </p>
                  </div>
                )}
                <label className="mt-2.5 flex items-start gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={nameConfirmed}
                    onChange={(e) => setNameConfirmed(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>I confirm my certificate name spelling and capitalization are exact.</span>
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Email Address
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

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Password (8+ chars, letters &amp; numbers)
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-full border border-white/15 bg-[#080F20] py-2.5 pl-10 pr-4 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Confirm Password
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
              </div>

              <div className="space-y-2 text-xs text-slate-300">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I accept the{' '}
                    <Link to="/privacy" className="text-[#38BDF8] underline">
                      Privacy Policy
                    </Link>{' '}
                    and{' '}
                    <Link to="/terms" className="text-[#38BDF8] underline">
                      Terms
                    </Link>
                    .
                  </span>
                </label>
                <label className="flex items-start gap-2 text-slate-400">
                  <input
                    type="checkbox"
                    checked={commOptIn}
                    onChange={(e) => setCommOptIn(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Receive official certificate &amp; course milestone notifications via email.</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-full pm-btn-yellow py-2.5 text-sm font-bold transition hover:brightness-105 disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                {loading ? 'Creating account...' : 'Create Account'}
              </button>
            </form>
          </>
        )}

        <p className="mt-5 text-center text-xs text-slate-400">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#38BDF8] hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
