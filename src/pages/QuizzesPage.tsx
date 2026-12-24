import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Code2,
  Flame,
  Layers,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  Terminal,
  Trophy,
} from 'lucide-react';
import { type CourseRoadmapData } from '../components/course/CourseRoadmapPanel';
import { apiRequest, isBackendApiConfigured } from '../services/apiClient';
import { useLiveNotes } from '../hooks/useLiveContent';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/storage';
import { usePageMeta } from '../hooks/usePageMeta';
import { useAuthStore } from '../stores/useAuthStore';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import {demo,sharedSource} from '../utils/playground';
import { PythonMascot } from '../components/mascot/PythonMascot';
import type { AttemptResponse, Difficulty, QuizCategory } from '../types/quiz';

// The editor (CodeMirror + Pyodide glue) only loads once the playground is opened.
const PythonCodeEditor = lazy(() =>
  import('../components/coding/PythonCodeEditor').then((m) => ({ default: m.PythonCodeEditor })),
);

const GUEST_SESSION_KEY = 'pm_guest_session_v2';

function getOrCreateGuestSessionId(): string {
  const existing = safeGetLocalStorage<string | null>(GUEST_SESSION_KEY, null);
  if (existing) return existing;
  const fresh = `guest-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  safeSetLocalStorage(GUEST_SESSION_KEY, fresh);
  return fresh;
}

function topicFormats(day: number, fallback: string) {
  if (day === 1) return 'Introduction to Python • Theory only (10 MCQs)';
  if (day === 2) return 'Python Installation & VS Code Setup • Theory only (10 MCQs)';
  if (day === 3) return 'Write Hello, World! with print() • 9 MCQs and 1 Python program';
  const tasks = ['Variables and reassignment', 'Text and numbers', 'Convert and add',
    'Read and format input', 'Comments and indentation', 'Hours and minutes',
    'Check a passing score', 'Combine marks and attendance', 'Update a running balance'];
  if (day >= 4 && day <= 12) return tasks[day - 4] + ' • 9 MCQs and 1 Python program';
  return fallback;
}

interface PendingQuizConfig {
  title: string;
  category: QuizCategory;
  dayNumber?: number;
  difficulty?: Difficulty;
  questionCount: number;
  timeLimitLabel: string;
  xpReward: number;
  questionTypes: string;
}

export function QuizzesPage() {
  usePageMeta(
    'Python Quiz Zone — Python Mama',
    'Practice Python with daily quizzes, mixed challenges and a browser-based code editor.'
  );

  const { dayNumber } = useParams();
  const { pathname,hash } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const { data: liveNotes = [] } = useLiveNotes();
  const publishedDays = liveNotes.filter((n) => n.status === 'published');
  const [selectedDay, setSelectedDay] = useState<number>(() =>
    dayNumber ? Number(dayNumber) : 1
  );
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<Difficulty>('beginner');
  const shared=sharedSource(hash);
  const [showPlayground, setShowPlayground] = useState(shared!==null||hash==='#playground');
  const [opened,setOpened]=useState(showPlayground);
  useEffect(()=>{
    if(shared===null&&hash!=='#playground')return;
    setOpened(true);setShowPlayground(true);
    const timer=setTimeout(()=>document.getElementById('playground')?.scrollIntoView(),300);
    return ()=>clearTimeout(timer);
  },[hash,shared]);
  const [pendingConfig, setPendingConfig] =
    useState<PendingQuizConfig | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [dailyInfo, setDailyInfo] = useState<{
    dateIst: string;
    secondsUntilNextReset: number;
    completedToday: boolean;
    xpReward: number;
    participantCount: number;
  } | null>(null);

  const [friendChallengeLink, setFriendChallengeLink] = useState<string | null>(
    null
  );
  const [roadmap, setRoadmap] = useState<CourseRoadmapData | null>(null);

  useEffect(() => {
    if (!isBackendApiConfigured()) return;
    apiRequest<CourseRoadmapData>('/api/course/roadmap')
      .then(setRoadmap)
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (dayNumber) {
      const parsed = Number(dayNumber);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 100) {
        setSelectedDay(parsed);
        setPendingConfig({
          title: `Day ${String(parsed).padStart(2, '0')} Topic Quiz`,
          category: 'topic',
          dayNumber: parsed,
          questionCount: 10,
          timeLimitLabel: 'Untimed Practice / Official',
          xpReward: 15,
          questionTypes: topicFormats(parsed, 'MCQs, Predict Output, Fill Blank, Coding'),
        });
      }
    } else if (pathname === '/quizzes/daily') {
      setPendingConfig({
        title: 'Daily Python Challenge',
        category: 'daily',
        questionCount: 10,
        timeLimitLabel: '10 Minutes (Server Timer)',
        xpReward: 30,
        questionTypes: 'Balanced questions from published topics',
      });
    } else if (pathname === '/quizzes/mixed') {
      setPendingConfig({
        title: 'Mixed Python Challenge',
        category: 'mixed',
        questionCount: 15,
        timeLimitLabel: 'Untimed',
        xpReward: 15,
        questionTypes: 'Randomized Mix across Published Lessons',
      });
    } else if (pathname === '/quizzes/mock') {
      setPendingConfig({
        title: 'Quick Mock Python Test',
        category: 'mock_quick',
        questionCount: 25,
        timeLimitLabel: '30 Minutes (Server Timer)',
        xpReward: 40,
        questionTypes: 'Comprehensive Exam Blueprint',
      });
    }
  }, [dayNumber, pathname]);

  useEffect(() => {
    if (!isBackendApiConfigured()) return;
    apiRequest<{
      dateIst: string;
      secondsUntilNextReset: number;
      completedToday: boolean;
      xpReward: number;
      participantCount: number;
    }>('/api/challenges/daily')
      .then(setDailyInfo)
      .catch(() => {});
  }, []);

  const handleLaunchQuiz = async (
    config: PendingQuizConfig,
    overrideMode?: 'official' | 'practice'
  ) => {
    setStarting(true);
    setStartError(null);
    try {
      const guestSessionId = user ? undefined : getOrCreateGuestSessionId();
      const attempt = await apiRequest<AttemptResponse>('/api/quizzes/start', {
        method: 'POST',
        body: JSON.stringify({
          category: config.category,
          dayNumber: config.dayNumber,
          difficulty: config.difficulty,
          questionCount: config.questionCount,
          mode: overrideMode ?? (user ? 'official' : 'practice'),
          guestSessionId,
        }),
      });
      navigate(`/quiz/attempt/${attempt.attemptId}`);
    } catch (err) {
      setStartError(
        err instanceof Error
          ? err.message
          : 'Unable to start quiz. Ensure Backend API (VITE_API_BASE_URL) is running.'
      );
    } finally {
      setStarting(false);
    }
  };

  const handleCreateFriendChallenge = async () => {
    setStartError(null);
    try {
      const res = await apiRequest<{ shareUrl: string }>(
        '/api/challenges/friend',
        {
          method: 'POST',
          body: JSON.stringify({
            topicDay: selectedDay,
            difficulty: selectedDifficulty,
            questionCount: 10,
            timeLimitSeconds: 600,
          }),
        }
      );
      setFriendChallengeLink(`${window.location.origin}${res.shareUrl}`);
    } catch (err) {
      setStartError(
        err instanceof Error
          ? err.message
          : 'Sign in and connect Backend API to create a Friend Challenge.'
      );
    }
  };

  const formatCountdown = (secs: number) => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    return `${hrs}h ${mins}m`;
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 sm:p-8 backdrop-blur-xl">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#A78BFA]/20 blur-3xl" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
              <Trophy className="h-3.5 w-3.5" />
              Interactive Assessment Zone
            </span>
            <h1 className="mt-3 font-display text-2xl sm:text-4xl font-bold text-white">
              Python Quiz Zone
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-300">
              Learn. Test. Improve. Repeat.
            </p>
          </div>
          <PythonMascot state="learning" compact />
        </div>

        {!isBackendApiConfigured() && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FFD343]/30 bg-[#FFD343]/10 px-4 py-3 text-xs text-amber-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD343]" />
            <p>
              Server-verified quizzes require <code>VITE_API_BASE_URL</code>{' '}
              pointing to the Python Mama Express API (keeps answer keys and
              hidden test cases protected off the frontend bundle). You can open
              the <strong>Browser Python Playground</strong> below right now via
              Pyodide!
            </p>
          </div>
        )}
      </section>

      {startError && (
        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          {startError}
        </div>
      )}

      {/* Pre-Start Quiz Confirmation Briefing Card */}
      {pendingConfig && (
        <section className="rounded-3xl border border-[#A78BFA]/40 bg-[#101C30]/95 p-5 sm:p-6 shadow-2xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FFD343]">
                Ready to Begin
              </span>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
                {pendingConfig.title}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                Formats: {pendingConfig.questionTypes}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-slate-200">
                {pendingConfig.questionCount} Questions
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-slate-200">
                {pendingConfig.timeLimitLabel}
              </span>
              <span className="rounded-full border border-[#FFD343]/35 bg-[#FFD343]/10 px-3 py-1.5 font-semibold text-[#FFD343]">
                +{pendingConfig.xpReward} Base XP
              </span>
            </div>
          </div>

          <ul className="mt-4 space-y-1 text-xs text-slate-300">
            <li>
              • Questions and answer options are randomized uniquely for your
              attempt.
            </li>
            <li>
              • Answers save automatically and restore cleanly if the page
              refreshes.
            </li>
            <li>
              • Every question includes English &amp; Tenglish explanations after
              submission.
            </li>
          </ul>

          <div className="mt-5 flex flex-wrap gap-3">
            {(() => {
              const dayInfo =
                pendingConfig.category === 'topic' && pendingConfig.dayNumber
                  ? roadmap?.days.find((d) => d.day === pendingConfig.dayNumber)
                  : undefined;

              if (pendingConfig.category === 'topic' && user && dayInfo?.status === 'passed_locked') {
                return (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4" />
                      Official Score Locked: {dayInfo.officialScore}/10
                    </span>
                    <button
                      type="button"
                      disabled={starting}
                      onClick={() => handleLaunchQuiz(pendingConfig, 'practice')}
                      className="inline-flex items-center gap-2 rounded-full pm-btn-blue px-6 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
                    >
                      <Play className="h-4 w-4" />
                      Practice Again
                    </button>
                  </>
                );
              }

              if (pendingConfig.category === 'topic' && user) {
                const canTakeOfficial = dayInfo?.status === 'available';
                return (
                  <>
                    {canTakeOfficial ? (
                      <button
                        type="button"
                        disabled={starting}
                        onClick={() => handleLaunchQuiz(pendingConfig, 'official')}
                        className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-6 py-2.5 text-sm font-bold transition hover:brightness-105 disabled:opacity-60"
                      >
                        <Play className="h-4 w-4" />
                        {starting ? 'Preparing...' : 'Start Official Quiz (10 Qs • >= 6/10 Locks Score)'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-200">
                        <Lock className="h-3.5 w-3.5" />
                        Pass Day {Math.max(1, (pendingConfig.dayNumber ?? 2) - 1)} Official (&gt;= 6/10) to unlock Official Mode
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={starting}
                      onClick={() => handleLaunchQuiz(pendingConfig, 'practice')}
                      className="inline-flex items-center gap-2 rounded-full pm-btn-purple px-5 py-2.5 text-xs sm:text-sm font-semibold text-white"
                    >
                      Practice Mode (No Official Points)
                    </button>
                  </>
                );
              }

              return (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => handleLaunchQuiz(pendingConfig)}
                  className="inline-flex items-center gap-2 rounded-full pm-btn-purple px-6 py-2.5 text-sm font-semibold transition hover:brightness-110 disabled:opacity-60"
                >
                  <Play className="h-4 w-4" />
                  {starting ? 'Preparing Randomized Attempt...' : 'Start Quiz Now'}
                </button>
              );
            })()}
            <button
              type="button"
              onClick={() => setPendingConfig(null)}
              className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Choose Another Category
            </button>
          </div>
        </section>
      )}

      {/* Grand Final Assessment Banner */}
      <section className="rounded-3xl border border-[#FFD343]/30 bg-gradient-to-r from-[#101C30]/95 to-[#162344]/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FFD343]">
            <ShieldCheck className="h-3.5 w-3.5" /> Official 100-Day Certification
          </span>
          <h2 className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
            Grand Final Assessment (40 Questions • Pass &gt;= 24/40)
          </h2>
          <p className="text-xs text-slate-300">
            Unlocks after passing all 100 official daily quizzes (&gt;= 600 points) to earn Bronze, Silver, Gold, or Platinum certificates &amp; transcripts.
          </p>
        </div>
        <Link
          to="/quizzes/grand-test"
          className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-5 py-2.5 text-xs font-bold"
        >
          <Trophy className="h-4 w-4" />
          Open Grand Final Assessment
        </Link>
      </section>

      {/* Primary Quiz Categories */}
      <section className="grid gap-4 md:grid-cols-2">
        {/* Day-wise Topic Quiz Selector */}
        <CylindricalCard accent="blue" compact>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Layers className="h-5 w-5 text-[#38BDF8]" />
                <h2 className="font-display text-lg font-bold text-white">
                  Day-wise Topic Quiz
                </h2>
              </div>
              <span className="rounded-full bg-[#38BDF8]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                {publishedDays.length} days published
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Choose a lesson to practise the skills in its notes.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedDay}
                onChange={(e) => setSelectedDay(Number(e.target.value))}
                aria-label="Select topic day"
                className="flex-1 rounded-full border border-white/15 bg-[#080F20] px-4 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              >
                {publishedDays.map((n) => (
                  <option key={n.day} value={n.day}>
                    Day {String(n.day).padStart(2, '0')} — {n.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  setPendingConfig({
                    title: `Day ${String(selectedDay).padStart(2, '0')} Topic Quiz`,
                    category: 'topic',
                    dayNumber: selectedDay,
                    questionCount: 10,
                    timeLimitLabel: 'Untimed',
                    xpReward: 15,
                    questionTypes: topicFormats(selectedDay, 'Topic-appropriate conceptual & coding questions'),
                  })
                }
                className="rounded-full pm-btn-blue px-4 py-2 text-xs font-semibold text-white"
              >
                Configure
              </button>
            </div>
          </div>
        </CylindricalCard>

        {/* Daily Python Challenge */}
        <CylindricalCard
          accent="purple"
          compact
          onClick={() =>
            setPendingConfig({
              title: 'Daily Python Challenge',
              category: 'daily',
              questionCount: 10,
              timeLimitLabel: '10 Minutes (IST Reset)',
              xpReward: 30,
              questionTypes: '10 Mixed Published Questions',
            })
          }
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-[#A78BFA]" />
                <h2 className="font-display text-lg font-bold text-white">
                  Daily Python Challenge
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {dailyInfo
                  ? `Next IST reset in ${formatCountdown(
                      dailyInfo.secondsUntilNextReset
                    )} • ${
                      dailyInfo.completedToday
                        ? 'Completed Today ✓'
                        : 'Not Completed'
                    }`
                  : '10 curated mixed questions • Resets midnight IST'}
              </p>
              {dailyInfo && dailyInfo.participantCount > 0 && (
                <p className="mt-1 text-[11px] text-[#FFD343]">
                  {dailyInfo.participantCount} attempts today
                </p>
              )}
            </div>
            <span className="shrink-0 rounded-full pm-btn-purple px-4 py-2 text-xs font-semibold">
              +30 XP
            </span>
          </div>
        </CylindricalCard>

        {/* Mixed Challenge */}
        <CylindricalCard
          accent="yellow"
          compact
          onClick={() =>
            setPendingConfig({
              title: 'Mixed Python Challenge',
              category: 'mixed',
              questionCount: 15,
              timeLimitLabel: 'Untimed',
              xpReward: 15,
              questionTypes: '15 mixed questions from published topics',
            })
          }
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Sparkles className="h-5 w-5 text-[#FFD343]" />
                Mixed Python Challenge
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                15 randomized questions spanning all published topics.
              </p>
            </div>
            <span className="rounded-full pm-btn-yellow px-4 py-2 text-xs font-bold">
              15 Qs
            </span>
          </div>
        </CylindricalCard>

        {/* Mock Python Test */}
        <CylindricalCard
          accent="blue"
          compact
          onClick={() =>
            setPendingConfig({
              title: 'Quick Mock Python Test',
              category: 'mock_quick',
              questionCount: 25,
              timeLimitLabel: '30 Minutes',
              xpReward: 40,
              questionTypes: '25 Questions • Exam Timer • Topic Breakdown',
            })
          }
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Clock className="h-5 w-5 text-[#38BDF8]" />
                Mock Python Test
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                25-question Quick Mock (30 mins) or 50-question Full Mock.
              </p>
            </div>
            <span className="rounded-full pm-btn-blue px-4 py-2 text-xs font-semibold text-white">
              Mock Exam
            </span>
          </div>
        </CylindricalCard>
      </section>

      {/* Difficulty & Coding & Friend Challenge Row */}
      <section className="grid gap-4 md:grid-cols-3">
        {/* Difficulty Selector */}
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-3">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Award className="h-4 w-4 text-[#FFD343]" />
            By Difficulty Level
          </h3>
          <div className="flex gap-1.5">
            {(['beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setSelectedDifficulty(lvl)}
                className={`flex-1 rounded-full py-1.5 text-[11px] font-semibold capitalize transition ${
                  selectedDifficulty === lvl
                    ? 'pm-btn-blue text-white'
                    : 'border border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              setPendingConfig({
                title: `${selectedDifficulty.toUpperCase()} Python Quiz`,
                category: selectedDifficulty,
                difficulty: selectedDifficulty,
                questionCount: 10,
                timeLimitLabel: 'Untimed',
                xpReward: 15,
                questionTypes: `Published ${selectedDifficulty} questions`,
              })
            }
            className="w-full rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/10 py-2 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20"
          >
            Start {selectedDifficulty} Quiz
          </button>
        </div>

        {/* Coding Challenges */}
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-3">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Code2 className="h-4 w-4 text-[#38BDF8]" />
            Coding Challenges
          </h3>
          <p className="text-xs text-slate-300">
            Write and complete real Python programs from published coding topics.
          </p>
          <button
            type="button"
            onClick={() =>
              setPendingConfig({
                title: 'Python Coding Challenge',
                category: 'coding',
                questionCount: 5,
                timeLimitLabel: 'Untimed',
                xpReward: 20,
                questionTypes: 'Write Program & Complete Code',
              })
            }
            className="w-full rounded-full pm-btn-yellow py-2 text-xs font-bold"
          >
            Launch Coding Set
          </button>
        </div>

        {/* Challenge a Friend */}
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-3">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Swords className="h-4 w-4 text-[#A78BFA]" />
            Challenge Your Friend
          </h3>
          <p className="text-xs text-slate-300">
            Generate a shared blueprint link and compare scores head-to-head.
          </p>
          <button
            type="button"
            onClick={handleCreateFriendChallenge}
            className="w-full rounded-full pm-btn-purple py-2 text-xs font-semibold"
          >
            Create Challenge Link
          </button>
          {friendChallengeLink && (
            <p className="break-all rounded-xl bg-[#080F20] p-2 font-mono text-[11px] text-[#FFD343]">
              {friendChallengeLink}
            </p>
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-3xl border border-teal-300/20 bg-[#101C30] p-5">
        <h2 className="font-display text-lg font-bold text-white">Find the Bug &amp; Predict the Output</h2>
        <p className="text-sm text-slate-300">Pick a day for two quick practice challenges. No official score changes.</p>
        <div className="flex flex-wrap gap-2">{publishedDays.filter(n=>n.day>=3 && n.day<=12).map(n=>
          <Link key={n.day} to={'/notes/day/'+n.day+'#practice'} className="rounded-xl bg-teal-400/10 px-3 py-2 text-sm text-teal-200">Day {n.day}</Link>)}</div>
      </section>
      {/* Browser Python Playground Toggle */}
      <section id="playground" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-white/10 bg-[#101C30]/75 p-5">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <Terminal className="h-5 w-5 text-[#38BDF8]" />
              Python Playground
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Run your Python or choose Visualize to follow each line. The first run downloads Python.
              {shared!==null&&' Shared program. Read the code before running it.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {setOpened(true);setShowPlayground((s) => !s)}}
            className="rounded-full pm-btn-blue px-5 py-2 text-xs font-semibold text-white"
          >
            {showPlayground ? 'Hide Editor' : 'Open Python Editor'}
          </button>
        </div>

        {opened&&<div hidden={!showPlayground}><Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-white/[0.04]" aria-label="Loading editor" />}><PythonCodeEditor key={hash} playground initialCode={shared??demo} /></Suspense></div>}
      </section>
    </div>
  );
}
