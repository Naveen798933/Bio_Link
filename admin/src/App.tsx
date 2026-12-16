import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  FileCheck,
  FolderOpen,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Users,
} from 'lucide-react';
import { adminFetch, adminSupabase } from './lib/adminApi';
import {
  classifyAdminAuthError,
  triggerAdminGoogleOAuth,
  verifyAndEnforceSuperAdminSession,
  type AdminSessionResponse,
} from './lib/adminAuth';
import { NotesManagerSection } from './components/NotesManagerSection';
import { CertificateStudioSection } from './components/CertificateStudioSection';
import { StudentsAndCertsSection } from './components/StudentsAndCertsSection';
import { QuestionsCareersEmailsSection } from './components/QuestionsCareersEmailsSection';

type AdminTab =
  | 'overview'
  | 'notes'
  | 'media'
  | 'questions'
  | 'careers'
  | 'students'
  | 'studio'
  | 'certificates'
  | 'corrections'
  | 'emails'
  | 'announcements'
  | 'settings'
  | 'logs';

interface OverviewStats {
  totalStudents: number;
  publishedNoteDays: number[];
  totalQuestions: number;
  publishedQuestions: number;
  completedAttempts: number;
  certificatesIssued: number;
  v3CertificatesIssued: number;
  pendingCorrections: number;
  failedEmails: number;
}

export function App() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authorizedUser, setAuthorizedUser] = useState<{
    email: string | null;
    displayName: string;
  } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const verifyingRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const verifySuperAdmin = useCallback(async () => {
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    setCheckingAuth(true);

    try {
      const outcome = await verifyAndEnforceSuperAdminSession({
        supabase: adminSupabase,
        fetchSession: () => adminFetch<AdminSessionResponse>('/api/admin/session'),
      });

      if (
        typeof window !== 'undefined' &&
        (window.location.search.includes('code=') ||
          window.location.search.includes('error') ||
          window.location.hash.includes('access_token=') ||
          window.location.hash.includes('error'))
      ) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      if (outcome.authorized && outcome.user) {
        setAuthorizedUser(outcome.user);
        setAuthError(null);
      } else {
        setAuthorizedUser(null);
        if (outcome.error) {
          setAuthError(outcome.error);
        }
      }
    } finally {
      verifyingRef.current = false;
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    verifySuperAdmin();
    if (!adminSupabase) return;

    const { data: authListener } = adminSupabase.auth.onAuthStateChange(
      (event) => {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          verifySuperAdmin();
        } else if (event === 'SIGNED_OUT') {
          setAuthorizedUser(null);
        }
      }
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [verifySuperAdmin]);

  useEffect(() => {
    if (!authorizedUser || tab !== 'overview') return;
    adminFetch<OverviewStats>('/api/admin/overview')
      .then(setOverview)
      .catch((e) => showToast(e instanceof Error ? e.message : 'Failed to load metrics'));
  }, [authorizedUser, tab, showToast]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminSupabase) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      const { error } = await adminSupabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      await verifySuperAdmin();
    } catch (err) {
      setAuthError(classifyAdminAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setAuthError(null);
    try {
      const res = await triggerAdminGoogleOAuth({
        supabase: adminSupabase,
      });
      if (!res.started && res.error) {
        setAuthError(res.error);
        setGoogleLoading(false);
      }
    } catch (err) {
      setAuthError(classifyAdminAuthError(err));
      setGoogleLoading(false);
    }
  };

  const handleLogout = async () => {
    setAuthError(null);
    if (adminSupabase) await adminSupabase.auth.signOut();
    setAuthorizedUser(null);
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080F20] text-sm text-slate-300">
        Verifying Super Admin credentials...
      </div>
    );
  }

  if (!authorizedUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080F20] px-4">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#101C30]/90 p-7 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <img
              src="/python-mama-logo.jpg"
              alt="Python Mama"
              className="h-16 w-16 rounded-full border-2 border-[#FFD343]/60 object-cover"
            />
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#3776AB]/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
              <ShieldCheck className="h-3.5 w-3.5" /> Super Admin Only
            </span>
            <h1 className="mt-3 text-2xl font-bold text-white">
              Python Mama Control Center
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Restricted administrative console. Only verified super_admin accounts may sign in.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200"
            >
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={signingIn || googleLoading}
            className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-white py-2.5 px-4 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>
              {googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}
            </span>
          </button>

          <div className="my-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <div className="h-px flex-1 bg-white/10" />
            OR ADMIN EMAIL
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <label className="block text-xs text-slate-300">
              Administrator Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </label>
            <label className="block text-xs text-slate-300">
              Password
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3.5 py-2.5 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={signingIn || googleLoading}
              className="mt-2 w-full rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] py-2.5 text-sm font-bold text-[#080F20] disabled:opacity-60"
            >
              {signingIn ? 'Verifying...' : 'Sign in as Super Admin'}
            </button>
          </form>
          <p className="mt-4 text-center text-[11px] text-slate-400">
            Google sign-in never auto-grants admin rights. Only existing{' '}
            <span className="font-semibold text-[#FFD343]">super_admin</span>{' '}
            accounts are authorized.
          </p>
        </div>
      </div>
    );
  }

  const NAV: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'notes', label: '100-Day Notes', icon: BookOpen },
    { id: 'media', label: 'Media Library', icon: FolderOpen },
    { id: 'questions', label: 'Question Bank', icon: HelpCircle },
    { id: 'careers', label: 'Companies & Jobs', icon: Briefcase },
    { id: 'students', label: 'Students & Roles', icon: Users },
    { id: 'studio', label: 'Certificate Studio', icon: Sliders },
    { id: 'certificates', label: 'Issued Certificates', icon: Award },
    { id: 'corrections', label: 'Name Corrections', icon: FileCheck },
    { id: 'emails', label: 'Resend Emails', icon: Mail },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'settings', label: 'Site Settings', icon: Settings },
    { id: 'logs', label: 'Audit Logs', icon: ShieldCheck },
  ];

  return (
    <div className="flex min-h-screen bg-[#080F20] text-slate-100">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-white/10 bg-[#0A1328] p-4">
        <div className="flex items-center gap-3 pb-4 border-b border-white/10">
          <img
            src="/python-mama-logo.jpg"
            alt="Python Mama"
            className="h-10 w-10 rounded-full border border-[#FFD343]/60"
          />
          <div>
            <p className="text-sm font-bold text-white">Python Mama</p>
            <p className="text-[11px] font-semibold text-[#FFD343]">Super Admin V3</p>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-1 overflow-y-auto">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#3776AB]/30 text-[#FFD343] border border-[#38BDF8]/30'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 border-t border-white/10 pt-3">
          <p className="truncate text-[11px] text-slate-400">
            {authorizedUser.email || authorizedUser.displayName}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
        <div className="mb-4 flex md:hidden flex-wrap gap-1.5">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                tab === item.id
                  ? 'bg-[#3776AB] text-white'
                  : 'bg-[#101C30] text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:right-5 sm:max-w-md z-[60] flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/50 bg-[#0A192F]/95 px-4 py-3 text-xs font-semibold text-emerald-100 shadow-2xl backdrop-blur-md"
          >
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[11px] text-white hover:bg-white/20"
            >
              Close
            </button>
          </div>
        )}

        {tab === 'overview' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-bold text-white">Platform Overview</h1>
            {overview ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Total Students', val: overview.totalStudents },
                  {
                    label: 'Published Note Days',
                    val: `${overview.publishedNoteDays.length} / 100`,
                  },
                  {
                    label: 'Published Questions',
                    val: `${overview.publishedQuestions} / ${overview.totalQuestions}`,
                  },
                  {
                    label: 'V3 Certificates Issued',
                    val: overview.v3CertificatesIssued,
                  },
                  {
                    label: 'Completed Quiz Attempts',
                    val: overview.completedAttempts,
                  },
                  {
                    label: 'Pending Name Corrections',
                    val: overview.pendingCorrections,
                  },
                  {
                    label: 'Failed Emails',
                    val: overview.failedEmails,
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4"
                  >
                    <p className="text-xs text-slate-400">{k.label}</p>
                    <p className="mt-1 text-2xl font-bold text-white">{k.val}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">Loading platform metrics...</p>
            )}
          </div>
        )}

        {tab === 'notes' && <NotesManagerSection onToast={showToast} />}
        {tab === 'studio' && <CertificateStudioSection onToast={showToast} />}
        {(tab === 'students' || tab === 'certificates' || tab === 'corrections') && (
          <StudentsAndCertsSection mode={tab} onToast={showToast} />
        )}
        {(tab === 'questions' ||
          tab === 'careers' ||
          tab === 'emails' ||
          tab === 'media' ||
          tab === 'announcements' ||
          tab === 'settings' ||
          tab === 'logs') && (
          <QuestionsCareersEmailsSection tab={tab} onToast={showToast} />
        )}
      </main>
    </div>
  );
}
