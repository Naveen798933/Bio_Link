import { QuizWrites } from '../utils/quizWrites';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Flag,
  Maximize2,
  Minimize2,
  Send,
} from 'lucide-react';
import { ApiError, apiRequest } from '../services/apiClient';
import { safeGetLocalStorage } from '../utils/storage';
import { usePageMeta } from '../hooks/usePageMeta';
import { PythonCodeEditor } from '../components/coding/PythonCodeEditor';
import { PythonMascot } from '../components/mascot/PythonMascot';
import type { AttemptResponse, SavedQuizAnswer } from '../types/quiz';

const GUEST_SESSION_KEY = 'pm_guest_session_v2';

export function QuizAttemptPage() {
  const { attemptId } = useParams();
  return <AttemptSession key={attemptId} attemptId={attemptId} />;
}

function AttemptSession({ attemptId }: { attemptId?: string }) {
  const navigate = useNavigate();
  const guestSessionId = safeGetLocalStorage<string | null>(
    GUEST_SESSION_KEY,
    null
  );

  const [attempt, setAttempt] = useState<AttemptResponse | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const promptRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (attempt) promptRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [attempt, currentIndex]);
  const [answers, setAnswers] = useState<Record<string, SavedQuizAnswer>>({});
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [tabWarningCount, setTabWarningCount] = useState(0);
  const [showTabWarning, setShowTabWarning] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [writes] = useState(() => new QuizWrites());
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const locked = useRef(false);
  const [submitError, setSubmitError] = useState('');
  const [expired, setExpired] = useState(false);
  const codingCount = attempt?.questions.filter(q =>
    q.questionType === 'write_program' || q.questionType === 'complete_code'
  ).length ?? 0;
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  usePageMeta(
    attempt ? `${attempt.title} — Python Mama` : 'Quiz Attempt — Python Mama'
  );

  useEffect(() => {
    if (!attemptId) return;
    const qs = guestSessionId
      ? `?guestSessionId=${encodeURIComponent(guestSessionId)}`
      : '';
    apiRequest<AttemptResponse>(`/api/quizzes/attempt/${attemptId}${qs}`)
      .then((data) => {
        if (data.status === 'submitted' || data.status === 'expired') {
          navigate(`/quiz/result/${attemptId}`, { replace: true });
          return;
        }
        setAttempt(data);
        setAnswers(data.savedAnswers ?? {});
        setTabWarningCount(data.tabSwitchCount ?? 0);

      })
      .catch((err) => {
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load quiz attempt.'
        );
      });
  }, [attemptId, guestSessionId, navigate]);

  const handleSubmitFinal = useCallback(async () => {
    if (!attemptId || locked.current) return;
    locked.current = true;
    setSubmitting(true);
    setShowConfirmModal(false);
    setSubmitError('');
    try {
      await writes.flush();
    } catch (error) {
      // Only the server can close the write window. Never bypass a network failure.
      if (!(error instanceof ApiError && error.status === 409 &&
          (error.message === 'Quiz timer has expired' || error.message === 'Attempt has already been finalized'))) {
        locked.current = false;
        setSubmitting(false);
        setSaveState('failed');
        return;
      }
      setExpired(true);
      setSaveState('idle');
    }
    try {
      await apiRequest(`/api/quizzes/attempt/${attemptId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ guestSessionId: guestSessionId ?? undefined }),
      }, 40_000 + codingCount * 25_000);
      navigate(`/quiz/result/${attemptId}`, { replace: true });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to submit quiz.'
      );
      locked.current = false;
      setSubmitting(false);
    }
  }, [attemptId, guestSessionId, navigate, writes, codingCount]);

  // Server-controlled timer countdown & auto-submit on expiry
  useEffect(() => {
    if (!attempt?.expiresAt) return;
    const deadline = Date.parse(attempt.expiresAt);
    let id: number;
    const tick = () => {
      window.clearTimeout(id);
      const ms = deadline - Date.now();
      setRemainingSeconds(Math.max(0, Math.ceil(ms / 1000)));
      if (ms <= 0) {
        setExpired(true);
        void handleSubmitFinal();
        document.removeEventListener('visibilitychange', tick);
      } else {
        id = window.setTimeout(tick, Math.min(ms, 1000));
      }
    };
    document.addEventListener('visibilitychange', tick);
    tick();
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [attempt?.expiresAt, handleSubmitFinal]);

  // Transparent tab-switch awareness (never blocks or accuses automatically)
  useEffect(() => {
    if (!attempt) return;
    const currentQ = attempt.questions[currentIndex];
    const onVisChange = () => {
      if (document.hidden && attemptId && currentQ && !locked.current && !expired) {
        setTabWarningCount((c) => c + 1);
        setShowTabWarning(true);
        writes.enqueue(currentQ.attemptQuestionId, () => apiRequest(`/api/quizzes/attempt/${attemptId}/answer`, {
          method: 'PATCH',
          body: JSON.stringify({
            attemptQuestionId: currentQ.attemptQuestionId,
            tabSwitchIncrement: true,
            guestSessionId: guestSessionId ?? undefined,
          }),
        }), true).catch(() => setSaveState('failed'));
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [attempt, attemptId, currentIndex, guestSessionId, writes, expired]);

  const persistAnswer = async (
    attemptQuestionId: string,
    patch: Partial<SavedQuizAnswer>
  ) => {
    if (locked.current) return;
    const nextEntry: SavedQuizAnswer = {
      attemptQuestionId,
      selectedOptionIds:
        patch.selectedOptionIds ?? answers[attemptQuestionId]?.selectedOptionIds,
      textAnswer: patch.textAnswer ?? answers[attemptQuestionId]?.textAnswer,
      submittedCode:
        patch.submittedCode ?? answers[attemptQuestionId]?.submittedCode,
      lineOrder: patch.lineOrder ?? answers[attemptQuestionId]?.lineOrder,
      markedForReview:
        patch.markedForReview ??
        answers[attemptQuestionId]?.markedForReview ??
        false,
      updatedAt: new Date().toISOString(),
    };

    setAnswers((prev) => ({ ...prev, [attemptQuestionId]: nextEntry }));

    if (!attemptId) return;
    setSaveState('saving');
    await writes.enqueue(attemptQuestionId, () => apiRequest(`/api/quizzes/attempt/${attemptId}/answer`, {
      method: 'PATCH',
      body: JSON.stringify({
        attemptQuestionId,
        selectedOptionIds: nextEntry.selectedOptionIds,
        textAnswer: nextEntry.textAnswer,
        submittedCode: nextEntry.submittedCode,
        lineOrder: nextEntry.lineOrder,
        markedForReview: nextEntry.markedForReview,
        guestSessionId: guestSessionId ?? undefined,
      }),
    })).then(() => setSaveState('saved'), () => setSaveState('failed'));
  };

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-rose-400/30 bg-[#101C30] p-6 text-center">
        <h1 className="font-display text-xl font-bold text-white">
          Quiz Error
        </h1>
        <p className="mt-2 text-sm text-rose-200">{loadError}</p>
        <button
          type="button"
          onClick={() => navigate('/quizzes')}
          className="mt-4 rounded-full pm-btn-blue px-5 py-2 text-xs font-semibold text-white"
        >
          Back to Quiz Zone
        </button>
      </div>
    );
  }

  if (!attempt) {
    return (
      <div className="py-12 text-center text-sm text-slate-300">
        Restoring your quiz attempt...
      </div>
    );
  }

  const question = attempt.questions[currentIndex];
  const saved = answers[question.attemptQuestionId];
  const progressPct = Math.round(
    ((currentIndex + 1) / attempt.questions.length) * 100
  );

  const unansweredCount = attempt.questions.filter((q) => {
    const a = answers[q.attemptQuestionId];
    return !(
      a?.selectedOptionIds?.length ||
      a?.textAnswer?.trim() ||
      a?.submittedCode?.trim() ||
      a?.lineOrder?.length
    );
  }).length;

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore unsupported fullscreen
    }
  };

  const currentRearrangeOrder =
    saved?.lineOrder ?? question.options?.map((o) => o.id) ?? [];

  const moveLine = (idx: number, delta: -1 | 1) => {
    const next = [...currentRearrangeOrder];
    const target = idx + delta;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    persistAnswer(question.attemptQuestionId, { lineOrder: next });
  };

  return (
    <div className="relative space-y-5 pb-12">
      {/* Attempt-specific watermark */}
      <div
        className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center opacity-[0.025] select-none"
        aria-hidden="true"
      >
        <span className="-rotate-12 font-mono text-2xl sm:text-4xl font-bold tracking-widest text-white">
          PYTHON MAMA • {attempt.attemptId.slice(0, 8)}
        </span>
      </div>

      {/* Top Assessment Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-[#101C30]/90 p-4 backdrop-blur-xl">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
            {attempt.title}
          </p>
          <p className="font-display text-sm sm:text-base font-bold text-white">
            Question {currentIndex + 1} of {attempt.questions.length}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {remainingSeconds !== null && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-xs font-bold ${
                remainingSeconds < 60
                  ? 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                  : 'border-[#FFD343]/40 bg-[#FFD343]/10 text-[#FFD343]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {formatTime(remainingSeconds)}
            </span>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Toggle fullscreen"
            className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-300 hover:text-white"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              unansweredCount > 0
                ? setShowConfirmModal(true)
                : handleSubmitFinal()
            }
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-full pm-btn-yellow px-4 py-1.5 text-xs font-bold"
          >
            <Send className="h-3.5 w-3.5" />
            Submit Quiz
          </button>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#38BDF8] to-[#A78BFA] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div role="status" className="text-xs text-slate-300">
        {expired && <p>Time is up. Only answers saved before the deadline can be graded.</p>}
        {submitting && <p>Submitting your saved answers. Please keep this tab open.</p>}
        {submitError && (
          <div role="alert" className="text-amber-200">
            {submitError}{' '}
            <button type="button" className="underline" onClick={handleSubmitFinal}>Retry submission</button>
          </div>
        )}
        {saveState === 'saving' && 'Saving…'}
        {saveState === 'saved' && 'Saved'}
        {saveState === 'failed' && (
          <button type="button" className="text-amber-200 underline" onClick={() => {
            if (remainingSeconds === 0) {
              void handleSubmitFinal();
              return;
            }
            setSaveState('saving');
            writes.flush().then(() => setSaveState('saved'), () => setSaveState('failed'));
          }}>Save failed. Stay on this page and retry saving before submitting.</button>
        )}
      </div>
      {/* Transparent Tab-Switch Notice */}
      {showTabWarning && (
        <div className="relative z-10 flex items-center justify-between gap-2 rounded-2xl border border-[#FFD343]/40 bg-[#FFD343]/10 px-4 py-2.5 text-xs text-amber-100">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#FFD343]" />
            Tab/window switch noted ({tabWarningCount}). Please stay inside
            the quiz tab while attempting.
          </span>
          <button
            type="button"
            onClick={() => setShowTabWarning(false)}
            className="text-[11px] underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Question Card (Anti-copy deterrents ONLY inside active question container) */}
      <div
        inert={submitting || expired || undefined}
        onCopy={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        className="relative z-10 select-none rounded-3xl border border-white/10 bg-[#101C30]/85 p-5 sm:p-7 backdrop-blur-xl space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2.5 py-0.5 font-semibold text-[#38BDF8]">
              Day {String(question.dayNumber).padStart(2, '0')}
            </span>
            <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 capitalize text-slate-300">
              {question.difficulty}
            </span>
            <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-slate-300">
              {question.maxMarks} {question.maxMarks === 1 ? 'Mark' : 'Marks'}
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              persistAnswer(question.attemptQuestionId, {
                markedForReview: !saved?.markedForReview,
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              saved?.markedForReview
                ? 'border-[#FFD343]/60 bg-[#FFD343]/15 text-[#FFD343]'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            {saved?.markedForReview ? 'Marked for Review' : 'Mark for Review'}
          </button>
        </div>

        <h2 ref={promptRef} className="scroll-mt-28 break-words whitespace-pre-wrap text-base font-bold leading-relaxed text-white sm:text-xl">
          {question.questionText}
        </h2>

        {question.questionType === 'multi_mcq' && (
          <p className="text-xs font-semibold text-[#FFD343]">
            Note: More than one option may be correct.
          </p>
        )}

        {question.codeSnippet && (
          <pre className="overflow-x-auto rounded-2xl border border-white/10 bg-[#080F20] p-4 font-mono text-xs sm:text-sm text-sky-200">
            <code>{question.codeSnippet}</code>
          </pre>
        )}

        {/* Answer Input Based on Question Type */}
        {(question.questionType === 'single_mcq' ||
          question.questionType === 'true_false' ||
          question.questionType === 'predict_output' ||
          question.questionType === 'find_error') &&
          question.options && (
            <div className="space-y-2.5">
              {question.options.map((opt) => {
                const selected = saved?.selectedOptionIds?.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      persistAnswer(question.attemptQuestionId, {
                        selectedOptionIds: [opt.id],
                      })
                    }
                    className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-xs sm:text-sm transition ${
                      selected
                        ? 'border-[#38BDF8] bg-[#3776AB]/30 text-white shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                        : 'border-white/10 bg-[#080F20]/70 text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-[#38BDF8] bg-[#38BDF8] text-[#080F20]'
                          : 'border-slate-500'
                      }`}
                    >
                      {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </span>
                    <span className="font-mono sm:font-sans">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

        {question.questionType === 'multi_mcq' && question.options && (
          <div className="space-y-2.5">
            {question.options.map((opt) => {
              const selectedList = saved?.selectedOptionIds ?? [];
              const selected = selectedList.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    const next = selected
                      ? selectedList.filter((id) => id !== opt.id)
                      : [...selectedList, opt.id];
                    persistAnswer(question.attemptQuestionId, {
                      selectedOptionIds: next,
                    });
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-xs sm:text-sm transition ${
                    selected
                      ? 'border-[#A78BFA] bg-[#A78BFA]/20 text-white'
                      : 'border-white/10 bg-[#080F20]/70 text-slate-200 hover:border-white/25'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    readOnly
                    className="h-4 w-4 rounded border-slate-500"
                  />
                  <span>{opt.text}</span>
                </button>
              );
            })}
          </div>
        )}

        {question.questionType === 'fill_blank' && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Type your exact missing keyword/expression:
            </label>
            <input
              type="text"
              value={saved?.textAnswer ?? ''}
              onChange={(e) =>
                persistAnswer(question.attemptQuestionId, {
                  textAnswer: e.target.value,
                })
              }
              placeholder="Enter answer..."
              className="w-full rounded-2xl border border-white/15 bg-[#080F20] px-4 py-3 font-mono text-sm text-white focus:border-[#38BDF8] focus:outline-none"
            />
          </div>
        )}

        {question.questionType === 'rearrange_code' && question.options && (
          <div className="space-y-2">
            <p className="text-xs text-slate-300">
              Use the arrow buttons to arrange these lines in correct execution
              order:
            </p>
            {currentRearrangeOrder.map((lineId, idx) => {
              const line = question.options?.find((o) => o.id === lineId);
              if (!line) return null;
              return (
                <div
                  key={line.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#080F20] px-4 py-3"
                >
                  <code className="font-mono text-xs sm:text-sm text-sky-200">
                    {idx + 1}. {line.text}
                  </code>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveLine(idx, -1)}
                      aria-label="Move line up"
                      className="rounded-full border border-white/15 bg-white/5 p-1.5 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === currentRearrangeOrder.length - 1}
                      onClick={() => moveLine(idx, 1)}
                      aria-label="Move line down"
                      className="rounded-full border border-white/15 bg-white/5 p-1.5 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {(question.questionType === 'write_program' ||
          question.questionType === 'complete_code') && (
          <div className="space-y-3 select-text">
            {question.sampleTestCases && question.sampleTestCases.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#080F20] p-3 text-xs">
                <span className="font-semibold text-[#FFD343]">
                  Sample Test Case:
                </span>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div>Input (keep the line breaks)
                    <pre className="mt-1 overflow-auto text-sky-200">{question.sampleTestCases[0].stdin || '(none)'}</pre>
                  </div>
                  <div>Expected output
                    <pre className="mt-1 overflow-auto text-emerald-200">{question.sampleTestCases[0].expectedOutput}</pre>
                  </div>
                </div>
              </div>
            )}
            <PythonCodeEditor
              key={question.attemptQuestionId}
              initialStdin={question.sampleTestCases?.[0]?.stdin}
              initialCode={question.starterCode ?? ''}
              immutablePrefix={question.immutablePrefix}
              value={saved?.submittedCode ?? question.starterCode ?? ''}
              onChange={(code) =>
                persistAnswer(question.attemptQuestionId, {
                  submittedCode: code,
                })
              }
              showOfficialSubmit={attempt.mode === 'official'}
              onSubmitOfficial={async (code) =>
                apiRequest('/api/code/submit', {
                  method: 'POST',
                  body: JSON.stringify({
                    attemptId: attempt.attemptId,
                    questionId: question.questionId,
                    sourceCode: code,
                    guestSessionId: guestSessionId ?? undefined,
                  }),
                })
              }
            />
          </div>
        )}

        {/* Silent mascot during official quiz */}
        <div className="pt-2">
          <PythonMascot state="thinking" silent compact />
        </div>
      </div>

      {/* Navigation Footer & Question Palette */}
      <div className="relative z-10 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#101C30] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            Previous
          </button>

          {currentIndex < attempt.questions.length - 1 ? (
            <button
              type="button"
              onClick={() =>
                setCurrentIndex((i) =>
                  Math.min(attempt.questions.length - 1, i + 1)
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full pm-btn-blue px-6 py-2.5 text-xs font-semibold text-white"
            >
              Next Question
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                unansweredCount > 0
                  ? setShowConfirmModal(true)
                  : handleSubmitFinal()
              }
              className="inline-flex items-center gap-1.5 rounded-full pm-btn-yellow px-6 py-2.5 text-xs font-bold"
            >
              Finish &amp; Submit
            </button>
          )}
        </div>

        {/* Question Palette */}
        <div className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Question Navigation
          </p>
          <div className="flex flex-wrap gap-2">
            {attempt.questions.map((q, idx) => {
              const a = answers[q.attemptQuestionId];
              const isAnswered = Boolean(
                a?.selectedOptionIds?.length ||
                  a?.textAnswer?.trim() ||
                  a?.submittedCode?.trim() ||
                  a?.lineOrder?.length
              );
              const isReview = a?.markedForReview;
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={q.attemptQuestionId}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 w-9 rounded-full font-mono text-xs font-bold transition ${
                    isCurrent
                      ? 'ring-2 ring-[#38BDF8] bg-[#3776AB] text-white'
                      : isReview
                        ? 'bg-[#FFD343]/25 border border-[#FFD343] text-[#FFD343]'
                        : isAnswered
                          ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                          : 'border border-white/15 bg-[#080F20] text-slate-400'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Confirmation Dialog if Unanswered Questions Remain */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#101C30] p-6 text-center shadow-2xl">
            <h3 className="font-display text-lg font-bold text-white">
              Submit Quiz with Unanswered Questions?
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-slate-300">
              You still have{' '}
              <strong className="text-[#FFD343]">{unansweredCount}</strong>{' '}
              unanswered question(s).
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 rounded-full border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white"
              >
                Review Questions
              </button>
              <button
                type="button"
                onClick={handleSubmitFinal}
                disabled={submitting}
                className="flex-1 rounded-full pm-btn-yellow py-2.5 text-xs font-bold"
              >
                {submitting ? 'Submitting...' : 'Submit Anyway'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
