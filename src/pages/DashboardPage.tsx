import { PracticeStats } from '../components/practice/PracticeStats';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  Flame,
  History,
  KeyRound,
  Lock,
  LogOut,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  apiRequest,
  downloadAuthenticatedFile,
  isBackendApiConfigured,
} from '../services/apiClient';
import { useAuthStore } from '../stores/useAuthStore';
import {
  hasEmailPasswordIdentity,
  hasGoogleIdentity,
} from '../utils/authHelpers';
import { useLearningProgress } from '../hooks/useLearningProgress';
import { useSavedJobs } from '../hooks/useSavedItems';
import { usePageMeta } from '../hooks/usePageMeta';
import { useLiveNotes } from '../hooks/useLiveContent';
import { CertificateRevealModal } from '../components/achievements/CertificateRevealModal';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { CourseRoadmapPanel } from '../components/course/CourseRoadmapPanel';
import { PythonMascot } from '../components/mascot/PythonMascot';

interface DashboardPayload {
  profile: {
    displayName: string;
    totalXp: number;
    currentLevel: number;
    levelTitle: string;
    currentStreak: number;
    longestStreak: number;
    activityDates: string[];
    roles: string[];
  };
  nextLevel: { level: number; title: string; minXp: number } | null;
  stats: {
    notesCompleted: number;
    quizzesCompleted: number;
    averageAccuracy: number;
    badgesEarned: number;
    totalBadges: number;
  };
  revision: {
    summary: string;
    weakTopics: Array<{ topicId: string; conceptId: string; incorrectCount: number }>;
    improvedTopics: string[];
    recommendedNotes: number[];
    recommendedQuizDays: number[];
  };
  recentResults: Array<{
    attemptId: string;
    quizTitle: string;
    percentage: number;
    accuracy: number;
    xpEarned: number;
    submittedAt: string;
  }>;
}

interface V3WalletPayload {
  certificateName: string | null;
  certificateNameConfirmedAt: string | null;
  shouldTriggerReveal?: boolean;
  lockedMessage?: string;
  activeCertificate: {
    id: string;
    certificateCode: string;
    certificateNameSnapshot: string;
    issuanceType?: 'course_completion' | 'admin_special_award';
    awardTitle?: string;
    assessmentApplicable?: boolean;
    badgeTier: 'bronze' | 'silver' | 'gold' | 'platinum';
    totalCoursePoints: number;
    maxCoursePoints: number;
    grandTestScore: number;
    grandTestMax: number;
    grandTestPercentage: number;
    issuedAt: string;
  } | null;
}

export function DashboardPage() {
  usePageMeta('Student Dashboard — Python Mama');
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    user,
    signOut,
    setWebsitePassword,
    changePassword,
    loading: authLoading,
    error: authError,
    clearError,
    mascotEnabled,
    setMascotEnabled,
    explanationLang,
    setExplanationLang,
  } = useAuthStore();
  const { completedDays, bookmarkedDays, lastVisitedDay } =
    useLearningProgress();
  const { savedJobIds } = useSavedJobs();
  const { data: allNotes = [] } = useLiveNotes();

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [badges, setBadges] = useState<
    Array<{
      id: string;
      title: string;
      description: string;
      rarity: string;
      unlocked: boolean;
    }>
  >([]);
  const [wallet, setWallet] = useState<V3WalletPayload | null>(null);
  const [certName, setCertName] = useState('');
  const [certConfirmedCheck, setCertConfirmedCheck] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [certStatusMsg, setCertStatusMsg] = useState<string | null>(null);
  const [walletRevealOpen, setWalletRevealOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwLocalError, setPwLocalError] = useState<string | null>(null);
  const [pwSuccessMsg, setPwSuccessMsg] = useState<string | null>(null);

  const loadV3Wallet = useCallback(() => {
    if (!user || !isBackendApiConfigured()) return;
    apiRequest<V3WalletPayload>('/api/v3/certificates/me')
      .then((res) => {
        setWallet(res);
        const fallbackMetaName = user.user_metadata?.certificate_name as
          | string
          | undefined;
        if (res.certificateName) {
          setCertName((prev) => prev || res.certificateName!);
        } else if (fallbackMetaName) {
          setCertName((prev) => prev || fallbackMetaName);
        }
        if (res.shouldTriggerReveal && res.activeCertificate) {
          setWalletRevealOpen(true);
          apiRequest(
            `/api/v3/certificates/${res.activeCertificate.certificateCode}/mark-reveal-seen`,
            { method: 'POST' }
          ).catch(() => {});
        }
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user || !isBackendApiConfigured()) return;
    apiRequest<DashboardPayload>('/api/student/dashboard')
      .then(setData)
      .catch(() => {});
    apiRequest<{
      badges: Array<{
        id: string;
        title: string;
        description: string;
        rarity: string;
        unlocked: boolean;
      }>;
    }>('/api/student/badges')
      .then((res) => setBadges(res.badges))
      .catch(() => {});
    loadV3Wallet();
  }, [user, loadV3Wallet]);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setPwLocalError(null);
    setPwSuccessMsg(null);

    if (newPassword !== confirmNewPassword) {
      setPwLocalError('New passwords do not match.');
      return;
    }

    const emailLinked = hasEmailPasswordIdentity(user);
    const ok = emailLinked
      ? await changePassword(currentPassword, newPassword)
      : await setWebsitePassword(newPassword);

    if (ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwSuccessMsg(
        emailLinked
          ? 'Your password was updated successfully.'
          : 'Website password set! You can now sign in with email & password or Google on any device with your exact same account.'
      );
    }
  };

  const handleConfirmCertName = async () => {
    if (!certName.trim() || !certConfirmedCheck) {
      setCertStatusMsg('Enter your full name and check the confirmation box.');
      return;
    }
    try {
      await apiRequest('/api/course/certificate-name', {
        method: 'POST',
        body: JSON.stringify({
          certificateName: certName.trim(),
          confirmed: true,
        }),
      });
      setCertStatusMsg('Certificate name confirmed cleanly.');
      loadV3Wallet();
    } catch (err) {
      setCertStatusMsg(err instanceof Error ? err.message : 'Unable to update name.');
    }
  };

  const handleSubmitCorrection = async () => {
    if (!certName.trim() || correctionReason.trim().length < 5) {
      setCertStatusMsg('Enter corrected name and reason (>= 5 chars).');
      return;
    }
    try {
      await apiRequest('/api/course/correction-requests', {
        method: 'POST',
        body: JSON.stringify({
          requestedName: certName.trim(),
          reason: correctionReason.trim(),
        }),
      });
      setCorrectionReason('');
      setCertStatusMsg('Correction request submitted for Super Admin review.');
    } catch (err) {
      setCertStatusMsg(err instanceof Error ? err.message : 'Submission failed.');
    }
  };

  const chartData =
    data?.recentResults
      ?.slice()
      .reverse()
      .map((r, i) => ({
        name: `Q${i + 1}`,
        accuracy: r.accuracy,
        score: r.percentage,
      })) ?? [];

  const activeSection = pathname.split('/')[2] || 'overview';

  return (
    <div className="space-y-6">
      {/* Student Profile Header */}
      <section className="rounded-3xl border border-white/10 bg-[#101C30]/85 p-5 sm:p-8 backdrop-blur-xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FFD343]">
              {user ? 'Registered Student' : 'Local Browser Workspace'}
            </span>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
              {data?.profile.displayName ||
                (user?.user_metadata?.full_name as string | undefined) ||
                user?.email ||
                'Python Learner'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              {data
                ? `Level ${data.profile.currentLevel} • ${data.profile.levelTitle} • ${data.profile.totalXp} XP`
                : 'Sign in to sync XP, verified streaks, badges, and certificates across devices.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-full pm-btn-blue px-5 py-2 text-xs font-semibold text-white"
              >
                Sign In / Register
              </Link>
            )}
          </div>
        </div>

        {/* Sub-navigation Pills */}
        <div className="mt-5 flex flex-wrap gap-2">
          {[
            { label: 'Overview', to: '/dashboard', key: 'overview' },
            { label: 'Progress', to: '/dashboard/progress', key: 'progress' },
            { label: 'History', to: '/dashboard/history', key: 'history' },
            { label: 'Achievements', to: '/dashboard/achievements', key: 'achievements' },
            { label: 'Smart Revision', to: '/dashboard/revision', key: 'revision' },
            { label: 'Certificates', to: '/dashboard/certificates', key: 'certificates' },
            { label: 'Saved', to: '/saved', key: 'saved' },
          ].map((tab) => (
            <Link
              key={tab.key}
              to={tab.to}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeSection === tab.key
                  ? 'pm-btn-blue text-white'
                  : 'border border-white/10 bg-[#080F20]/70 text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      </section>

      {/* Core Metrics Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-4">
          <span className="text-[11px] text-slate-400">Notes Completed</span>
          <strong className="mt-1 block font-display text-2xl text-white">
            {data?.stats.notesCompleted ?? completedDays.length}/{allNotes.length}
          </strong>
        </div>
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-4">
          <span className="text-[11px] text-slate-400">Quizzes Taken</span>
          <strong className="mt-1 block font-display text-2xl text-[#38BDF8]">
            {data?.stats.quizzesCompleted ?? 0}
          </strong>
        </div>
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-4">
          <span className="flex items-center gap-1 text-[11px] text-slate-400">
            <Flame className="h-3.5 w-3.5 text-[#FFD343]" />
            Learning Streak
          </span>
          <strong className="mt-1 block font-display text-2xl text-[#FFD343]">
            {data?.profile.currentStreak ?? 0} Days
          </strong>
        </div>
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-4">
          <span className="text-[11px] text-slate-400">Avg Accuracy</span>
          <strong className="mt-1 block font-display text-2xl text-emerald-400">
            {data?.stats.averageAccuracy ?? 0}%
          </strong>
        </div>
      </section>

      {/* 100-Day Official Course Progress & Roadmap */}
      <PracticeStats user={user?.id} />
      <CourseRoadmapPanel />

      {/* Continue Learning & Smart Revision */}
      <section className="grid gap-4 md:grid-cols-2">
        <CylindricalCard
          to={lastVisitedDay ? `/notes/day/${lastVisitedDay}` : '/notes'}
          accent="blue"
          compact
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                Continue Learning
              </span>
              <h2 className="mt-1 font-display text-base font-bold text-white">
                {lastVisitedDay
                  ? `Resume Day ${String(lastVisitedDay).padStart(2, '0')}`
                  : 'Start Day 01 — Introduction to Python'}
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Bookmarked Notes: {bookmarkedDays.length} • Saved Jobs:{' '}
                {savedJobIds.length}
              </p>
            </div>
            <BookOpen className="h-6 w-6 text-[#38BDF8]" />
          </div>
        </CylindricalCard>

        <div className="rounded-3xl border border-[#A78BFA]/30 bg-[#101C30]/85 p-5 space-y-2">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Sparkles className="h-4 w-4 text-[#A78BFA]" />
            Smart Revision Recommendations
          </h2>
          <p className="text-xs leading-relaxed text-slate-300">
            {data?.revision.summary ||
              'Complete Day 01–04 notes and attempt your first topic quiz to generate personalized weak-topic recommendations.'}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {(data?.revision.recommendedNotes ?? [1, 2]).map((d) => (
              <Link
                key={d}
                to={`/notes/day/${d}`}
                className="rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-3 py-1 text-[11px] font-semibold text-[#38BDF8]"
              >
                Revise Day {String(d).padStart(2, '0')}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Recharts Accuracy Trend */}
      {chartData.length > 0 && (
        <section className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <History className="h-4 w-4 text-[#38BDF8]" />
            Quiz Performance Trend
          </h2>
          <div className="mt-4 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F20',
                    border: '1px solid rgba(255,255,255,0.15)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="accuracy"
                  stroke="#38BDF8"
                  fill="#3776AB"
                  fillOpacity={0.35}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Achievement Badges & Certificates */}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-3">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Award className="h-4 w-4 text-[#FFD343]" />
            Achievement Badges ({badges.filter((b) => b.unlocked).length}/
            {badges.length || 14})
          </h2>
          {badges.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {badges.slice(0, 6).map((b) => (
                <div
                  key={b.id}
                  className={`rounded-2xl border p-3 text-xs ${
                    b.unlocked
                      ? 'border-[#FFD343]/45 bg-[#FFD343]/10 text-white'
                      : 'border-white/10 bg-[#080F20]/70 text-slate-400 opacity-70'
                  }`}
                >
                  <strong className="block">{b.title}</strong>
                  <span className="mt-0.5 block text-[11px]">
                    {b.description}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-300">
              Sign in and complete lessons or quizzes to unlock collectible 3D
              badges (`First Steps`, `Hello Python`, `Quiz Rookie`, `Perfect
              Score`).
            </p>
          )}
        </div>

        {/* Digital Certificate Wallet & Name Confirmation */}
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-3">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Trophy className="h-4 w-4 text-[#A78BFA]" />
            Certificate Wallet &amp; Transcripts
          </h2>

          {wallet?.activeCertificate ? (
            <div className="space-y-3 rounded-2xl border border-[#FFD343]/35 bg-[#080F20]/80 p-4 text-xs">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold uppercase text-[#FFD343]">
                    {wallet.activeCertificate.badgeTier.toUpperCase()} TIER CERTIFIED
                  </span>
                  {wallet.activeCertificate.issuanceType === 'admin_special_award' && (
                    <span className="ml-2 rounded-full bg-[#A78BFA]/20 px-2 py-0.5 text-[10px] font-semibold text-[#A78BFA]">
                      Special Award
                    </span>
                  )}
                  <h3 className="text-sm font-bold text-white">
                    {wallet.activeCertificate.certificateNameSnapshot}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {wallet.activeCertificate.awardTitle || '100 Days of Python Completion'}
                  </p>
                  <p className="font-mono text-[11px] text-[#38BDF8]">
                    {wallet.activeCertificate.certificateCode} • {wallet.activeCertificate.totalCoursePoints}/1000 pts
                    {wallet.activeCertificate.assessmentApplicable !== false
                      ? ` • ${wallet.activeCertificate.grandTestPercentage}%`
                      : ''}
                  </p>
                </div>
                <img
                  src={`/assets/certificates/badges/${wallet.activeCertificate.badgeTier}.png`}
                  alt="Badge Tier"
                  className="h-14 w-auto object-contain"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedFile(
                      `/api/v3/certificates/${wallet.activeCertificate!.certificateCode}/pdf`,
                      `${wallet.activeCertificate!.certificateCode}.pdf`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full pm-btn-yellow px-3 py-1.5 text-[11px] font-bold"
                >
                  <Download className="h-3 w-3" /> PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedFile(
                      `/api/v3/certificates/${wallet.activeCertificate!.certificateCode}/png`,
                      `${wallet.activeCertificate!.certificateCode}.png`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full pm-btn-blue px-3 py-1.5 text-[11px] font-bold text-white"
                >
                  <Download className="h-3 w-3" /> PNG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedFile(
                      `/api/v3/certificates/${wallet.activeCertificate!.certificateCode}/transcript`,
                      `${wallet.activeCertificate!.certificateCode}-transcript.pdf`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Download className="h-3 w-3" /> Official Record PDF
                </button>
                <button
                  type="button"
                  onClick={() => setWalletRevealOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#FFD343]/40 px-3 py-1.5 text-[11px] font-semibold text-[#FFD343]"
                >
                  <Award className="h-3 w-3" /> Celebrate Award
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}/certificate/verify/${wallet.activeCertificate!.certificateCode}`;
                    if (navigator.share) {
                      navigator.share({ title: 'Python Mama Certificate', url }).catch(() => {});
                    } else {
                      navigator.clipboard?.writeText(url).catch(() => {});
                      setCertStatusMsg('Verification link copied to clipboard.');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Share2 className="h-3 w-3" /> Share
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/certificate/verify/${wallet.activeCertificate!.certificateCode}`)
                  }
                  className="rounded-full border border-[#38BDF8]/40 px-3 py-1.5 text-[11px] font-semibold text-[#38BDF8]"
                >
                  Verify Link
                </button>
              </div>
              <div className="pt-2 border-t border-white/10 space-y-2">
                <p className="text-[11px] text-slate-400">
                  Need a spelling correction on this issued certificate?
                </p>
                <div className="flex flex-col gap-1.5 sm:flex-row">
                  <input
                    type="text"
                    value={certName}
                    onChange={(e) => setCertName(e.target.value)}
                    placeholder="Requested Full Name"
                    className="flex-1 rounded-full border border-white/15 bg-[#101C30] px-3 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                    placeholder="Reason for correction"
                    className="flex-1 rounded-full border border-white/15 bg-[#101C30] px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleSubmitCorrection}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    Request
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-xs text-amber-100">
                <Lock className="h-4 w-4 shrink-0 mt-0.5 text-[#FFD343]" />
                <div>
                  <p className="font-bold text-[#FFD343]">Certificate Locked</p>
                  <p className="mt-0.5 leading-relaxed">
                    {wallet?.lockedMessage ||
                      'Complete the 100 Days of Python Challenge and pass the Grand Test to unlock your certificate.'}
                  </p>
                </div>
              </div>
              {user && (
                <div className="space-y-2 rounded-2xl border border-white/10 bg-[#080F20]/70 p-3.5 text-xs">
                  <p className="font-semibold text-[#FFD343]">
                    {wallet?.certificateNameConfirmedAt
                      ? `Confirmed Certificate Name: ${wallet.certificateName}`
                      : 'Confirm Your Exact Certificate Name (Required for Grand Test)'}
                  </p>
                  <input
                    type="text"
                    value={certName}
                    onChange={(e) => setCertName(e.target.value)}
                    placeholder="Full Name for Certificate"
                    className="w-full rounded-full border border-white/15 bg-[#101C30] px-4 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
                  />
                  <label className="flex items-start gap-2 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={certConfirmedCheck}
                      onChange={(e) => setCertConfirmedCheck(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>I verify this exact name spelling for official Python Mama certificates.</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleConfirmCertName}
                    className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-4 py-1.5 text-xs font-bold"
                  >
                    Save &amp; Confirm Name
                  </button>
                </div>
              )}
            </div>
          )}

          {certStatusMsg && (
            <p className="text-xs text-amber-300">{certStatusMsg}</p>
          )}
        </div>
      </section>

      {/* Account Security & Cross-Device Password Management */}
      {user && (
        <section className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
                <KeyRound className="h-4 w-4 text-[#FFD343]" />
                {hasEmailPasswordIdentity(user)
                  ? 'Account Security — Change Password'
                  : 'Set Website Password (Google Sign-In Linked)'}
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                {hasEmailPasswordIdentity(user)
                  ? `Signed in as ${user.email}. Update your password without changing your certificates or course points.`
                  : `You signed in via Google (${user.email}). Set a password to also log in with Email & Password across devices while preserving the exact same Account UUID, XP, notes, and certificates.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {hasGoogleIdentity(user) && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" /> Google Linked
                </span>
              )}
              {hasEmailPasswordIdentity(user) && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/15 px-3 py-1 font-semibold text-[#38BDF8]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Password Enabled
                </span>
              )}
            </div>
          </div>

          {(pwLocalError || authError) && (
            <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-200">
              {pwLocalError || authError}
            </div>
          )}

          {pwSuccessMsg && (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
              {pwSuccessMsg}
            </div>
          )}

          <form
            onSubmit={handlePasswordSubmit}
            className="grid gap-3 sm:grid-cols-3 items-end"
          >
            {hasEmailPasswordIdentity(user) && (
              <label className="block text-xs text-slate-300">
                Current Password
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="mt-1 w-full rounded-full border border-white/15 bg-[#080F20] px-4 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
                />
              </label>
            )}
            <label className="block text-xs text-slate-300">
              New Password (8+ chars, letters &amp; numbers)
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password"
                className="mt-1 w-full rounded-full border border-white/15 bg-[#080F20] px-4 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </label>
            <label className="block text-xs text-slate-300">
              Confirm New Password
              <input
                type="password"
                required
                minLength={8}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Confirm password"
                className="mt-1 w-full rounded-full border border-white/15 bg-[#080F20] px-4 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
              <button
                type="submit"
                disabled={authLoading}
                className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-5 py-2 text-xs font-bold disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {authLoading
                  ? 'Saving...'
                  : hasEmailPasswordIdentity(user)
                    ? 'Change Password'
                    : 'Set Website Password'}
              </button>
              <Link
                to="/reset-password"
                className="text-xs text-[#38BDF8] hover:underline"
              >
                Forgot / Reset via Email
              </Link>
            </div>
          </form>
        </section>
      )}

      {/* Preferences & Quick Links */}
      <section className="rounded-3xl border border-white/10 bg-[#101C30]/75 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <h2 className="flex items-center gap-2 font-display text-sm font-bold text-white">
            <Settings className="h-4 w-4 text-[#38BDF8]" />
            Learning Preferences
          </h2>
          <div className="flex flex-wrap gap-3 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={mascotEnabled}
                onChange={(e) => setMascotEnabled(e.target.checked)}
              />
              Enable Python Mascot
            </label>
            <button
              type="button"
              onClick={() =>
                setExplanationLang(
                  explanationLang === 'english' ? 'tenglish' : 'english'
                )
              }
              className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-slate-200"
            >
              Default Explanations: <strong className="text-[#FFD343]">{explanationLang}</strong>
            </button>
            <Link
              to="/leaderboard"
              className="inline-flex items-center gap-1 rounded-full border border-[#A78BFA]/35 bg-[#A78BFA]/10 px-3 py-1 text-[#A78BFA]"
            >
              <Swords className="h-3.5 w-3.5" />
              View Leaderboard
            </Link>
          </div>
        </div>
        <PythonMascot state="idle" compact />
      </section>

      {wallet?.activeCertificate && (
        <CertificateRevealModal
          open={walletRevealOpen}
          onClose={() => setWalletRevealOpen(false)}
          certificateCode={wallet.activeCertificate.certificateCode}
          certificateName={wallet.activeCertificate.certificateNameSnapshot}
          badgeTier={wallet.activeCertificate.badgeTier}
          totalCoursePoints={wallet.activeCertificate.totalCoursePoints}
          grandTestPercentage={wallet.activeCertificate.grandTestPercentage}
          issuanceType={wallet.activeCertificate.issuanceType}
          awardTitle={wallet.activeCertificate.awardTitle}
          assessmentApplicable={wallet.activeCertificate.assessmentApplicable}
          onDownloadPng={() =>
            downloadAuthenticatedFile(
              `/api/v3/certificates/${wallet.activeCertificate!.certificateCode}/png`,
              `${wallet.activeCertificate!.certificateCode}.png`
            )
          }
          onDownloadPdf={() =>
            downloadAuthenticatedFile(
              `/api/v3/certificates/${wallet.activeCertificate!.certificateCode}/pdf`,
              `${wallet.activeCertificate!.certificateCode}.pdf`
            )
          }
          onDownloadTranscript={() =>
            downloadAuthenticatedFile(
              `/api/v3/certificates/${wallet.activeCertificate!.certificateCode}/transcript`,
              `${wallet.activeCertificate!.certificateCode}-transcript.pdf`
            )
          }
        />
      )}
    </div>
  );
}
