import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { adminFetch, adminSupabase } from './lib/adminApi';
import {
  classifyAdminAuthError,
  triggerAdminGoogleOAuth,
  verifyAndEnforceSuperAdminSession,
  type AdminSessionResponse,
} from './lib/adminAuth';
import {
  AdminErrorBoundary,
  ConfirmModal,
  SectionSkeleton,
} from './components/common/CmsPrimitives';
import { AdminShell } from './components/layout/AdminShell';
import type { AdminTab, QuickActionKind } from './types/cms';

const OverviewDashboardSection = lazy(() =>
  import('./components/OverviewDashboardSection').then((m) => ({
    default: m.OverviewDashboardSection,
  }))
);
const NotesManagerSection = lazy(() =>
  import('./components/NotesManagerSection').then((m) => ({
    default: m.NotesManagerSection,
  }))
);
const MediaLibrarySection = lazy(() =>
  import('./components/MediaLibrarySection').then((m) => ({
    default: m.MediaLibrarySection,
  }))
);
const QuestionBankSection = lazy(() =>
  import('./components/QuestionBankSection').then((m) => ({
    default: m.QuestionBankSection,
  }))
);
const CareersManagerSection = lazy(() =>
  import('./components/CareersManagerSection').then((m) => ({
    default: m.CareersManagerSection,
  }))
);
const StudentsRolesSection = lazy(() =>
  import('./components/StudentsRolesSection').then((m) => ({
    default: m.StudentsRolesSection,
  }))
);
const CertificateStudioSection = lazy(() =>
  import('./components/CertificateStudioSection').then((m) => ({
    default: m.CertificateStudioSection,
  }))
);
const IssuedCertsSection = lazy(() =>
  import('./components/IssuedCertsSection').then((m) => ({
    default: m.IssuedCertsSection,
  }))
);
const NameCorrectionsSection = lazy(() =>
  import('./components/NameCorrectionsSection').then((m) => ({
    default: m.NameCorrectionsSection,
  }))
);
const EmailsManagerSection = lazy(() =>
  import('./components/EmailsManagerSection').then((m) => ({
    default: m.EmailsManagerSection,
  }))
);
const AnnouncementsManagerSection = lazy(() =>
  import('./components/AnnouncementsManagerSection').then((m) => ({
    default: m.AnnouncementsManagerSection,
  }))
);
const WebsiteSettingsSection = lazy(() =>
  import('./components/WebsiteSettingsSection').then((m) => ({
    default: m.WebsiteSettingsSection,
  }))
);
const AuditLogsSection = lazy(() =>
  import('./components/AuditLogsSection').then((m) => ({
    default: m.AuditLogsSection,
  }))
);

export function App() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authorizedUser, setAuthorizedUser] = useState<
    AdminSessionResponse['user'] | null
  >(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [pendingQuickAction, setPendingQuickAction] =
    useState<QuickActionKind | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingTabSwitch, setPendingTabSwitch] = useState<AdminTab | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const checkSession = useCallback(async () => {
    setCheckingAuth(true);
    setAuthError(null);
    const result = await verifyAndEnforceSuperAdminSession({
      supabase: adminSupabase,
      fetchSession: () => adminFetch<AdminSessionResponse>('/api/admin/session'),
    });

    if (result.authorized && result.user) {
      setAuthorizedUser(result.user);
      setAuthError(null);
    } else {
      setAuthorizedUser(null);
      if (result.error) {
        setAuthError(result.error);
      }
    }
    setCheckingAuth(false);
    setGoogleLoading(false);
  }, []);

  useEffect(() => {
    void checkSession();

    if (!adminSupabase) return;
    const { data: sub } = adminSupabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        void checkSession();
      } else if (event === 'SIGNED_OUT') {
        setAuthorizedUser(null);
        setGoogleLoading(false);
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [checkSession]);

  // Warn before browser refresh/close if unsaved CMS edits exist
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminSupabase) {
      setAuthError('Supabase client is not configured.');
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      const { error } = await adminSupabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setAuthError(classifyAdminAuthError(error));
        return;
      }
      await checkSession();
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
    setIsDirty(false);
    if (adminSupabase) await adminSupabase.auth.signOut();
    setAuthorizedUser(null);
  };

  const requestTabChange = (nextTab: AdminTab) => {
    if (nextTab === tab) return;
    if (isDirty) {
      setPendingTabSwitch(nextTab);
      return;
    }
    setTab(nextTab);
  };

  const handleQuickAction = (action: QuickActionKind) => {
    setPendingQuickAction(action);
    const targetMap: Record<QuickActionKind, AdminTab> = {
      'add-job': 'careers',
      'add-internship': 'careers',
      'add-company': 'careers',
      'add-question': 'questions',
      'add-notes': 'notes',
      'upload-media': 'media',
      'create-announcement': 'announcements',
      'issue-certificate': 'studio',
    };
    const nextTab = targetMap[action];
    if (isDirty && nextTab !== tab) {
      setPendingTabSwitch(nextTab);
      return;
    }
    setIsDirty(false);
    setTab(nextTab);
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
            className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/20 bg-white py-2.5 px-4 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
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
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3.5 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </label>
            <label className="block text-xs text-slate-300">
              Password
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3.5 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={signingIn || googleLoading}
              className="mt-2 min-h-[46px] w-full rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] py-2.5 text-sm font-bold text-[#080F20] disabled:opacity-60"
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

  return (
    <>
      <AdminShell
        activeTab={tab}
        onSelectTab={requestTabChange}
        onQuickAction={handleQuickAction}
        authorizedUser={authorizedUser}
        onLogout={() => void handleLogout()}
        isDirty={isDirty}
        toast={toast}
        onDismissToast={() => setToast(null)}
      >
        <AdminErrorBoundary sectionKey={tab}>
          <Suspense fallback={<SectionSkeleton />}>
            {tab === 'overview' && (
              <OverviewDashboardSection
                onQuickAction={handleQuickAction}
                onToast={showToast}
              />
            )}
            {tab === 'notes' && (
              <NotesManagerSection
                pendingQuickAction={pendingQuickAction}
                onClearQuickAction={() => setPendingQuickAction(null)}
                onDirtyChange={setIsDirty}
                onToast={showToast}
              />
            )}
            {tab === 'media' && (
              <MediaLibrarySection
                pendingQuickAction={pendingQuickAction}
                onClearQuickAction={() => setPendingQuickAction(null)}
                onToast={showToast}
              />
            )}
            {tab === 'questions' && (
              <QuestionBankSection
                pendingQuickAction={pendingQuickAction}
                onClearQuickAction={() => setPendingQuickAction(null)}
                onDirtyChange={setIsDirty}
                onToast={showToast}
              />
            )}
            {tab === 'careers' && (
              <CareersManagerSection
                pendingQuickAction={pendingQuickAction}
                onClearQuickAction={() => setPendingQuickAction(null)}
                onDirtyChange={setIsDirty}
                onToast={showToast}
              />
            )}
            {tab === 'students' && <StudentsRolesSection onToast={showToast} />}
            {tab === 'studio' && <CertificateStudioSection onToast={showToast} />}
            {tab === 'certificates' && <IssuedCertsSection onToast={showToast} />}
            {tab === 'corrections' && (
              <NameCorrectionsSection onToast={showToast} />
            )}
            {tab === 'emails' && <EmailsManagerSection onToast={showToast} />}
            {tab === 'announcements' && (
              <AnnouncementsManagerSection
                pendingQuickAction={pendingQuickAction}
                onClearQuickAction={() => setPendingQuickAction(null)}
                onToast={showToast}
              />
            )}
            {tab === 'settings' && (
              <WebsiteSettingsSection
                onDirtyChange={setIsDirty}
                onToast={showToast}
              />
            )}
            {tab === 'audit' && <AuditLogsSection onToast={showToast} />}
          </Suspense>
        </AdminErrorBoundary>
      </AdminShell>

      <ConfirmModal
        open={Boolean(pendingTabSwitch)}
        title="Discard Unsaved Changes?"
        message="You have unsaved edits in the current CMS section. Switching tabs now will discard your draft inputs."
        confirmLabel="Discard & Switch"
        danger
        onConfirm={() => {
          const target = pendingTabSwitch;
          setPendingTabSwitch(null);
          setIsDirty(false);
          if (target) setTab(target);
        }}
        onCancel={() => setPendingTabSwitch(null)}
      />
    </>
  );
}

export default App;
