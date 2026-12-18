import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Languages,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { safeGetLocalStorage } from '../utils/storage';
import { usePageMeta } from '../hooks/usePageMeta';
import { useAuthStore } from '../stores/useAuthStore';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { BrandLogo } from '../components/common/BrandLogo';
import { PythonMascot } from '../components/mascot/PythonMascot';
import { ShareResultCardModal } from '../components/achievements/ShareResultCardModal';
import type { AttemptResponse, QuizResultSummary } from '../types/quiz';

const GUEST_SESSION_KEY = 'pm_guest_session_v2';

export function QuizResultPage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const { user, explanationLang, setExplanationLang } = useAuthStore();
  const guestSessionId = safeGetLocalStorage<string | null>(
    GUEST_SESSION_KEY,
    null
  );

  const [result, setResult] = useState<QuizResultSummary | null>(null);
  const [displayScore, setDisplayScore] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  usePageMeta('Quiz Result — Python Mama');

  useEffect(() => {
    if (!attemptId) return;
    const qs = guestSessionId
      ? `?guestSessionId=${encodeURIComponent(guestSessionId)}`
      : '';
    apiRequest<QuizResultSummary>(`/api/quizzes/attempt/${attemptId}/result${qs}`)
      .then((data) => {
        setResult(data);
        if (!reducedMotion && data.percentage >= 60) {
          confetti({
            particleCount: 70,
            spread: 65,
            origin: { y: 0.6 },
          });
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Unable to load quiz result.'
        );
      });
  }, [attemptId, guestSessionId, reducedMotion]);

  // Score count-up animation
  useEffect(() => {
    if (!result) return;
    if (reducedMotion) {
      setDisplayScore(result.percentage);
      return;
    }
    let current = 0;
    const step = Math.max(1, result.percentage / 24);
    const timer = window.setInterval(() => {
      current += step;
      if (current >= result.percentage) {
        setDisplayScore(result.percentage);
        window.clearInterval(timer);
      } else {
        setDisplayScore(Math.round(current));
      }
    }, 24);
    return () => window.clearInterval(timer);
  }, [result, reducedMotion]);

  const handleRetryWrong = async () => {
    if (!result || retrying) return;
    const wrongIds = result.review
      .filter((item) => !item.isCorrect)
      .map((item) => item.questionId);
    if (wrongIds.length === 0) return;

    setRetrying(true);
    setRetryError('');
    try {
      const attempt = await apiRequest<AttemptResponse>('/api/quizzes/start', {
        method: 'POST',
        body: JSON.stringify({
          category: 'retry_mistakes',
          questionCount: wrongIds.length,
          mistakeQuestionIds: wrongIds,
          mode: 'practice',
          guestSessionId: user ? undefined : guestSessionId ?? undefined,
        }),
      });
      navigate(`/quiz/attempt/${attempt.attemptId}`);
    } catch (err) {
      setRetryError(err instanceof Error ? err.message : 'Unable to start practice. Please try again.');
      setRetrying(false);
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-rose-400/30 bg-[#101C30] p-6 text-center">
        <p className="text-sm text-rose-200">{error}</p>
        <Link
          to="/quizzes"
          className="mt-4 inline-flex rounded-full pm-btn-blue px-5 py-2 text-xs font-semibold text-white"
        >
          Back to Quizzes
        </Link>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="py-12 text-center text-sm text-slate-300">
        Calculating your score &amp; explanations...
      </div>
    );
  }

  const wrongCount = result.review.filter((r) => !r.isCorrect).length;
  const encouragement =
    result.percentage >= 80
      ? 'Outstanding work, Mama! You crushed this assessment.'
      : result.percentage >= 50
        ? 'Solid progress! Review the explanations below to lock in 100%.'
        : 'Keep going, Mama! Every mistake reviewed makes your Python stronger.';

  return (
    <div className="space-y-6">
      {/* Animated Celebration Header */}
      <section className="relative overflow-hidden rounded-3xl border border-[#FFD343]/30 bg-gradient-to-br from-[#101C30] via-[#0C1730] to-[#080F20] p-6 sm:p-8 text-center">
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#FFD343]/50 bg-[#FFD343]/15 text-[#FFD343] shadow-[0_0_28px_rgba(255,211,67,0.3)]">
              <Trophy className="h-7 w-7" />
            </div>
          </div>

          <h1 className="mt-4 font-display text-2xl sm:text-3xl font-bold text-white">
            {result.quizTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-300">{encouragement}</p>

          {/* Circular Percentage Ring */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-6">
            <div className="relative flex h-32 w-32 items-center justify-center rounded-full border-4 border-[#FFD343]/70 bg-[#080F20] shadow-[0_0_32px_rgba(255,211,67,0.22)]">
              <div>
                <span className="font-display text-3xl font-bold text-white">
                  {displayScore}%
                </span>
                <span className="block text-[11px] text-[#38BDF8]">
                  {result.marksObtained}/{result.maxMarks} Marks
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-left text-xs">
              <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 px-4 py-2.5">
                <span className="text-slate-400">Accuracy</span>
                <strong className="block text-sm text-emerald-400">
                  {result.accuracy}%
                </strong>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 px-4 py-2.5">
                <span className="text-slate-400">Correct / Wrong</span>
                <strong className="block text-sm text-white">
                  {result.correctCount} / {result.incorrectCount}
                </strong>
                {result.partialCount > 0 && <div className="text-amber-200">Partial credit: {result.partialCount}</div>}
                {result.unansweredCount > 0 && <div>Unanswered: {result.unansweredCount}</div>}
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 px-4 py-2.5">
                <span className="text-slate-400">Time Taken</span>
                <strong className="block text-sm text-white">
                  {result.timeTakenSeconds}s
                </strong>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 px-4 py-2.5">
                <span className="text-slate-400">XP Earned</span>
                <strong className="block text-sm text-[#FFD343]">
                  +{result.xpEarned} XP
                </strong>
              </div>
            </div>
          </div>

          {result.newBadges.length > 0 && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#A78BFA]/45 bg-[#A78BFA]/15 px-4 py-1.5 text-xs font-semibold text-[#A78BFA]">
              <Award className="h-4 w-4" />
              New Badge Unlocked: {result.newBadges.join(', ')}
            </div>
          )}

          <div className="mt-5">
            <PythonMascot
              state={
                result.officialOutcome
                  ? result.officialOutcome.passed
                    ? 'official_pass'
                    : 'official_fail'
                  : result.percentage >= 60
                    ? 'quiz_complete'
                    : 'incorrect'
              }
              compact
            />
          </div>

          {/* V3 Official Daily Assessment Outcome Banner */}
          {result.mode === 'official' && result.officialOutcome && (
            <div
              className={`mt-5 rounded-2xl border p-4 text-xs ${
                result.officialOutcome.passed
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                  : 'border-amber-400/40 bg-amber-500/15 text-amber-100'
              }`}
            >
              {result.officialOutcome.passed ? (
                <div className="space-y-1">
                  <p className="font-bold text-emerald-300 text-sm">
                    Official Daily Quiz Passed — Score Locked: {result.officialOutcome.officialScore} / 10
                  </p>
                  <p>
                    Total Official Course Points: <strong>{result.officialOutcome.totalOfficialPoints} / 1000</strong>
                    {result.officialOutcome.unlockedNextDay
                      ? ` • Day ${String(result.officialOutcome.unlockedNextDay).padStart(2, '0')} Official Quiz is now unlocked!`
                      : ''}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-bold text-[#FFD343] text-sm">
                    Scored {result.officialOutcome.officialScore} / 10 — Minimum 6/10 Needed to Pass
                  </p>
                  <p>
                    Failed attempts never subtract points or lock your score. Revise the handwritten notes below and retry with fresh randomized questions!
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Result Actions */}
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            {result.mode === 'official' && result.officialOutcome && !result.officialOutcome.passed ? (
              <Link
                to={`/quizzes/day/${result.review[0]?.dayNumber ?? 1}`}
                className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-5 py-2.5 text-xs font-bold"
              >
                <RotateCcw className="h-4 w-4" />
                Retry Official Quiz
              </Link>
            ) : result.mode === 'official' && result.officialOutcome?.passed ? (
              <Link
                to={`/quizzes/day/${result.review[0]?.dayNumber ?? 1}`}
                className="inline-flex items-center gap-2 rounded-full pm-btn-blue px-5 py-2.5 text-xs font-bold text-white"
              >
                Practice Again
              </Link>
            ) : null}
            {retryError && <p role="alert" className="text-amber-200">{retryError}</p>}
            {wrongCount > 0 && (
              <button
                type="button"
                disabled={retrying}
                onClick={handleRetryWrong}
                className="inline-flex items-center gap-2 rounded-full pm-btn-purple px-5 py-2.5 text-xs font-semibold text-white"
              >
                <RotateCcw className="h-4 w-4" />
                Practice Your Mistakes ({wrongCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-5 py-2.5 text-xs font-bold"
            >
              <Share2 className="h-4 w-4" />
              Share My Result
            </button>
            <Link
              to="/quizzes"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-semibold text-white"
            >
              Try Another Quiz
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-5 py-2.5 text-xs font-semibold text-[#38BDF8]"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </section>

      {/* Detailed Python Mama Explanation Engine */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-lg sm:text-xl font-bold text-white">
            <Sparkles className="h-5 w-5 text-[#FFD343]" />
            Python Mama Detailed Review
          </h2>

          {/* English | Tenglish Explanation Switch */}
          <div className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#101C30] p-1 text-xs">
            <Languages className="ml-2 h-3.5 w-3.5 text-[#38BDF8]" />
            <button
              type="button"
              onClick={() => setExplanationLang('english')}
              className={`rounded-full px-3 py-1 font-semibold transition ${
                explanationLang === 'english'
                  ? 'pm-btn-blue text-white'
                  : 'text-slate-300'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setExplanationLang('tenglish')}
              className={`rounded-full px-3 py-1 font-semibold transition ${
                explanationLang === 'tenglish'
                  ? 'pm-btn-yellow font-bold'
                  : 'text-slate-300'
              }`}
            >
              Tenglish
            </button>
          </div>
        </div>

        {result.reviewHiddenReason ? (
          <div className="rounded-3xl border border-white/10 bg-[#101C30] p-6 text-sm text-slate-300">
            {result.reviewHiddenReason}
          </div>
        ) : (
          result.review.map((item, idx) => (
            <div
              key={item.attemptQuestionId}
              className="rounded-3xl border border-white/10 bg-[#101C30]/85 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-400">
                  Q{idx + 1} • Day {String(item.dayNumber).padStart(2, '0')}
                </span>
                {item.isCorrect ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Correct (+{item.marksAwarded})
                  </span>
                ) : item.isPartial ? (
                  <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
                    Partial credit ({item.marksAwarded}/{item.maxMarks})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-3 py-0.5 text-xs font-semibold text-rose-300">
                    <XCircle className="h-3.5 w-3.5" />
                    {item.isAttempted ? 'Incorrect' : 'Unanswered'}
                  </span>
                )}
              </div>

              <h3 className="font-display text-sm sm:text-base font-bold text-white whitespace-pre-line">
                {item.questionText}
              </h3>

              {item.codingFeedback && (
                <p className="text-sm text-amber-200">{item.codingFeedback}</p>
              )}
              {item.codeSnippet && (
                <pre className="overflow-x-auto rounded-2xl bg-[#080F20] p-3 font-mono text-xs text-sky-200">
                  <code>{item.codeSnippet}</code>
                </pre>
              )}

              <div className="grid gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Your Answer
                  </span>
                  <span className="mt-1 block whitespace-pre-wrap break-words font-mono text-white">
                    {item.studentAnswer.textAnswer ||
                      item.studentAnswer.submittedCode ||
                      (item.studentAnswer.selectedOptionIds?.length
                        ? item.studentAnswer.selectedOptionIds
                            .map(
                              (id) =>
                                item.options?.find((o) => o.id === id)?.text ||
                                id
                            )
                            .join(', ')
                        : item.studentAnswer.lineOrder?.join(' → ') ||
                          '(Not answered)')}
                  </span>
                </div>

                <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-emerald-400">
                    Correct Answer
                  </span>
                  <span className="mt-1 block whitespace-pre-wrap break-words font-mono text-emerald-200">
                    {item.correctAnswer.acceptedTextAnswers?.join(' / ') ||
                      item.correctAnswer.referenceSolution ||
                      item.correctAnswer.correctOptionIds
                        ?.map(
                          (id) =>
                            item.options?.find((o) => o.id === id)?.text || id
                        )
                        .join(', ') ||
                      item.correctAnswer.lineOrderIds?.join(' → ')}
                  </span>
                </div>
              </div>

              {/* Python Mama Explanation */}
              <div className="rounded-2xl border border-[#38BDF8]/25 bg-[#3776AB]/10 p-4 text-xs sm:text-sm leading-relaxed text-slate-200">
                <strong className="block text-xs uppercase tracking-wider text-[#FFD343]">
                  Python Mama Explanation ({explanationLang})
                </strong>
                <p className="mt-1">
                  {explanationLang === 'tenglish'
                    ? item.explanationTenglish
                    : item.explanationEnglish}
                </p>
                {item.exampleCode && (
                  <pre className="mt-2 overflow-x-auto rounded-xl bg-[#080F20] p-2.5 font-mono text-xs text-sky-200">
                    <code>{item.exampleCode}</code>
                  </pre>
                )}
              </div>

              <div className="flex justify-end">
                <Link
                  to={`/notes/day/${item.relatedNoteDay}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8] hover:underline"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Revise Day {String(item.relatedNoteDay).padStart(2, '0')} Notes
                </Link>
              </div>
            </div>
          ))
        )}
      </section>

      <ShareResultCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        quizTitle={result.quizTitle}
        displayName={result.displayName}
        marksObtained={result.marksObtained}
        maxMarks={result.maxMarks}
        accuracy={result.accuracy}
        correctCount={result.correctCount}
        totalQuestions={result.totalQuestions}
        isVerified={result.isVerified}
      />
    </div>
  );
}
