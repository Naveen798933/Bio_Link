import { useEffect, useState, type FormEvent } from 'react';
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

  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const verifySuperAdmin = async () => {
    setCheckingAuth(true);
    setAuthError(null);
    try {
      if (!adminSupabase) {
        setAuthorizedUser(null);
        setAuthError('Supabase environment variables are missing in admin/.env.');
        return;
      }
      const { data } = await adminSupabase.auth.getSession();
      if (!data.session) {
        setAuthorizedUser(null);
        return;
      }
      const res = await adminFetch<{
        authorized: boolean;
        user: { email: string | null; displayName: string };
      }>('/api/admin/session');
      setAuthorizedUser(res.user);
    } catch (e) {
      setAuthorizedUser(null);
      setAuthError(
        e instanceof Error
          ? e.message
          : 'Super Admin role verification failed.'
      );
    } finally {
      setCheckingAuth(false);
    }
  };

  useEffect(() => {
    verifySuperAdmin();
  }, []);

  useEffect(() => {
    if (!authorizedUser || tab !== 'overview') return;
    adminFetch<OverviewStats>('/api/admin/overview')
      .then(setOverview)
      .catch((e) => showToast(e.message));
  }, [authorizedUser, tab]);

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
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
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
            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-3">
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
              disabled={signingIn}
              className="mt-2 w-full rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] py-2.5 text-sm font-bold text-[#080F20] disabled:opacity-60"
            >
              {signingIn ? 'Verifying...' : 'Sign in as Super Admin'}
            </button>
          </form>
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
          <div className="mb-4 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
            {toast}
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
