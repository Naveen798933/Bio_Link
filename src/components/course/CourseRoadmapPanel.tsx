import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiRequest, isBackendApiConfigured } from '../../services/apiClient';
import { useAuthStore } from '../../stores/useAuthStore';

export interface CourseRoadmapData {
  courseId: string;
  totalDays: number;
  publishedDaysCount: number;
  completedDaysCount: number;
  totalOfficialPoints: number;
  maxCoursePoints: number;
  grandTestUnlocked: boolean;
  grandTestPassed: boolean;
  hasConfirmedCertificateName: boolean;
  unlockBlockers: string[];
  nextUnlockedDay: number | null;
  milestones: Array<{ day: number; reached: boolean; label: string }>;
  days: Array<{
    day: number;
    title: string;
    status:
      | 'unpublished'
      | 'coming_soon'
      | 'locked'
      | 'available'
      | 'passed_locked';
    officialScore: number | null;
    maxScore: number;
  }>;
}

export function CourseRoadmapPanel() {
  const { user } = useAuthStore();
  const [roadmap, setRoadmap] = useState<CourseRoadmapData | null>(null);
  const [showAllDays, setShowAllDays] = useState(false);

  useEffect(() => {
    if (!isBackendApiConfigured()) return;
    apiRequest<CourseRoadmapData>('/api/course/roadmap')
      .then(setRoadmap)
      .catch(() => {});
  }, [user]);

  if (!roadmap) return null;

  const pct = Math.min(
    100,
    Math.round((roadmap.totalOfficialPoints / roadmap.maxCoursePoints) * 100)
  );
  const visibleDays = showAllDays
    ? roadmap.days
    : roadmap.days.filter((d) => d.day <= Math.max(10, roadmap.publishedDaysCount + 2));

  return (
    <section className="rounded-3xl border border-white/10 bg-[#101C30]/85 p-5 sm:p-7 backdrop-blur-xl space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3776AB]/25 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
            <Sparkles className="h-3.5 w-3.5" /> 100 Days of Python Official Progress
          </span>
          <h2 className="mt-2 font-display text-xl sm:text-2xl font-bold text-white">
            {roadmap.totalOfficialPoints} / {roadmap.maxCoursePoints} Course Points
          </h2>
          <p className="text-xs text-slate-300">
            {roadmap.completedDaysCount} / {roadmap.totalDays} official daily quizzes passed ({roadmap.publishedDaysCount} days currently published • Pass &gt;= 6/10 locks score)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {roadmap.nextUnlockedDay && (
            <Link
              to={`/quizzes/day/${roadmap.nextUnlockedDay}`}
              className="inline-flex items-center gap-1.5 rounded-full pm-btn-yellow px-4 py-2 text-xs font-bold"
            >
              <Play className="h-3.5 w-3.5" /> Start Day {String(roadmap.nextUnlockedDay).padStart(2, '0')} Quiz
            </Link>
          )}
          <Link
            to="/quizzes/grand-test"
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold ${
              roadmap.grandTestUnlocked
                ? 'pm-btn-purple text-white'
                : 'border border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            {roadmap.grandTestUnlocked ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            Grand Final Assessment (40 Qs)
          </Link>
        </div>
      </div>

      {/* Course Points Progress Bar */}
      <div>
        <div className="h-2.5 overflow-hidden rounded-full bg-[#080F20]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#3776AB] via-[#38BDF8] to-[#FFD343]"
            style={{ width: `${Math.max(2, pct)}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {roadmap.milestones.map((m) => (
            <span
              key={m.day}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                m.reached
                  ? 'border-[#FFD343]/50 bg-[#FFD343]/15 text-[#FFD343]'
                  : 'border-white/10 bg-[#080F20]/60 text-slate-400'
              }`}
            >
              <Award className="h-3 w-3" /> {m.label}
            </span>
          ))}
        </div>
      </div>

      {/* Grand Test Unlock Status */}
      {!roadmap.grandTestUnlocked && roadmap.unlockBlockers.length > 0 && (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-xs text-amber-100">
          <p className="font-bold text-[#FFD343]">
            Grand Final Assessment Unlock Requirements:
          </p>
          <ul className="mt-1.5 list-disc list-inside space-y-1 text-slate-200">
            {roadmap.unlockBlockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Day Grid */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {visibleDays.map((d) => {
          const isPassed = d.status === 'passed_locked';
          const isAvailable = d.status === 'available';
          const isComing = d.status === 'coming_soon';
          return (
            <div
              key={d.day}
              className={`rounded-2xl border p-3 text-xs transition ${
                isPassed
                  ? 'border-emerald-400/35 bg-emerald-500/10'
                  : isAvailable
                    ? 'border-[#38BDF8]/40 bg-[#3776AB]/15'
                    : 'border-white/10 bg-[#080F20]/70 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#FFD343]">
                  DAY {String(d.day).padStart(2, '0')}
                </span>
                {isPassed ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> {d.officialScore}/10 Locked
                  </span>
                ) : isAvailable ? (
                  <Link
                    to={`/quizzes/day/${d.day}`}
                    className="rounded-full bg-[#38BDF8] px-2.5 py-0.5 text-[10px] font-bold text-[#080F20]"
                  >
                    Take Official
                  </Link>
                ) : (
                  <span className="text-[10px] uppercase text-slate-400">
                    {isComing
                      ? 'Coming Soon'
                      : d.status === 'locked'
                        ? 'Pass Prev Day'
                        : 'Unpublished'}
                  </span>
                )}
              </div>
              <p className="mt-1.5 font-medium text-white line-clamp-1">
                {d.title}
              </p>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setShowAllDays((v) => !v)}
        className="text-xs font-semibold text-[#38BDF8] hover:underline"
      >
        {showAllDays ? 'Show Current Published Roadmap' : 'Expand Full 100-Day Roadmap'}
      </button>
    </section>
  );
}
