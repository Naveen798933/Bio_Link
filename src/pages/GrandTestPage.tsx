import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import {
  apiRequest,
  downloadAuthenticatedFile,
  isBackendApiConfigured,
} from '../services/apiClient';
import { useAuthStore } from '../stores/useAuthStore';
import { usePageMeta } from '../hooks/usePageMeta';
import { PythonCodeEditor } from '../components/coding/PythonCodeEditor';
import { CertificateRevealModal } from '../components/achievements/CertificateRevealModal';
import { PythonMascot } from '../components/mascot/PythonMascot';
import type { PublicAttemptQuestion, SavedQuizAnswer } from '../types/quiz';

interface GrandQuestion extends PublicAttemptQuestion {
  section: string;
}

interface GrandEligibility {
  unlocked: boolean;
  unlockBlockers: string[];
  completedDaysCount: number;
  totalOfficialPoints: number;
  maxCoursePoints: number;
  hasConfirmedCertificateName: boolean;
  previousResults: Array<{
    attemptId: string;
    marksObtained: number;
    maximumMarks: number;
    percentage: number;
    passed: boolean;
    badgeTier: 'bronze' | 'silver' | 'gold' | 'platinum' | null;
    sectionScores: Array<{
      section: string;
      correct: number;
      total: number;
      percentage: number;
    }>;
  }>;
  activeCertificate: {
    certificateCode: string;
    certificateNameSnapshot: string;
    badgeTier: 'bronze' | 'silver' | 'gold' | 'platinum';
    totalCoursePoints: number;
    grandTestPercentage: number;
  } | null;
}

export function GrandTestPage() {
  usePageMeta('Grand Final Assessment — Python Mama');
  const { user } = useAuthStore();

  const [eligibility, setEligibility] = useState<GrandEligibility | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<GrandQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, Partial<SavedQuizAnswer>>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(3600);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [issuedCert, setIssuedCert] = useState<GrandEligibility['activeCertificate']>(null);
  const [resultSummary, setResultSummary] = useState<GrandEligibility['previousResults'][number] | null>(null);

  useEffect(() => {
    if (!user || !isBackendApiConfigured()) return;
    apiRequest<GrandEligibility>('/api/grand-test/eligibility')
      .then((res) => {
        setEligibility(res);
        if (res.activeCertificate) setIssuedCert(res.activeCertificate);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load eligibility'));
  }, [user]);

  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setInterval(() => {
      const diff = Math.max(
        0,
        Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const activeQuestion = questions[currentIdx];

  const handleStart = async () => {
    setError(null);
    try {
      const res = await apiRequest<{
        attemptId: string;
        expiresAt: string;
        questions: GrandQuestion[];
        answers: Record<string, Partial<SavedQuizAnswer>>;
      }>('/api/grand-test/start', { method: 'POST' });
      setAttemptId(res.attemptId);
      setExpiresAt(res.expiresAt);
      setQuestions(res.questions);
      setAnswers(res.answers || {});
      setCurrentIdx(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to start Grand Final Assessment');
    }
  };

  const handleSaveAnswer = async (
    aqId: string,
    patch: Partial<SavedQuizAnswer>
  ) => {
    const nextAns = { ...(answers[aqId] ?? {}), ...patch, attemptQuestionId: aqId };
    setAnswers((prev) => ({ ...prev, [aqId]: nextAns }));
    if (attemptId) {
      apiRequest(`/api/grand-test/${attemptId}/answer`, {
        method: 'PATCH',
        body: JSON.stringify(nextAns),
      }).catch(() => {});
    }
  };

  const handleSubmit = async () => {
    if (!attemptId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        result: GrandEligibility['previousResults'][number];
        issuedCertificate: GrandEligibility['activeCertificate'];
      }>(`/api/grand-test/${attemptId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      setResultSummary(res.result);
      setAttemptId(null);
      if (res.issuedCertificate) {
        setIssuedCert(res.issuedCertificate);
        setRevealOpen(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const formattedClock = useMemo(() => {
    const m = Math.floor(secondsLeft / 60);
    const s = secondsLeft % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [secondsLeft]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-[#101C30]/85 p-8 text-center">
        <Lock className="mx-auto h-9 w-9 text-[#FFD343]" />
        <h1 className="mt-3 font-display text-2xl font-bold text-white">
          Sign In Required for Grand Final Assessment
        </h1>
        <p className="mt-2 text-xs sm:text-sm text-slate-300">
          Official certification tracks your 100-day official scores, 40-question Grand Test attempt, and verified certificate issuance.
        </p>
        <Link
          to="/login"
          className="mt-5 inline-flex items-center gap-2 rounded-full pm-btn-yellow px-6 py-2.5 text-xs font-bold"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-white/10 bg-[#101C30]/85 p-5 sm:p-8 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD343]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FFD343]">
              <ShieldCheck className="h-3.5 w-3.5" /> 100 Days of Python Finale
            </span>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
              Grand Final Assessment (40 Questions)
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              4 Sections × 10 Questions • Minimum Pass 24/40 (60%) • Tiered Bronze, Silver, Gold &amp; Platinum Certification
            </p>
          </div>
          <PythonMascot
            state={
              issuedCert
                ? 'certificate_earned'
                : eligibility?.unlocked
                  ? 'grand_test_ready'
                  : 'learning'
            }
            compact
          />
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {resultSummary && (
        <section className="rounded-3xl border border-[#FFD343]/40 bg-[#101C30]/90 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {resultSummary.passed
                  ? `Grand Test Passed — ${resultSummary.badgeTier?.toUpperCase()} Tier Unlocked!`
                  : `Scored ${resultSummary.marksObtained} / ${resultSummary.maximumMarks} — Minimum 24 Needed`}
              </h2>
              <p className="text-xs text-slate-300">
                Overall Score: {resultSummary.marksObtained}/{resultSummary.maximumMarks} ({resultSummary.percentage}%)
              </p>
            </div>
            {issuedCert && (
              <button
                type="button"
                onClick={() => setRevealOpen(true)}
                className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-4 py-2 text-xs font-bold"
              >
                <Award className="h-4 w-4" /> Open Certificate Reveal
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            {resultSummary.sectionScores.map((sec) => (
              <div
                key={sec.section}
                className="rounded-2xl border border-white/10 bg-[#080F20] p-3 text-xs"
              >
                <p className="font-semibold text-[#38BDF8]">{sec.section}</p>
                <p className="mt-1 text-lg font-bold text-white">
                  {sec.correct}/{sec.total}
                </p>
                <p className="text-slate-400">{sec.percentage}%</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Timed Assessment Workspace */}
      {attemptId && activeQuestion ? (
        <section className="rounded-3xl border border-white/10 bg-[#101C30]/90 p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="text-xs">
              <span className="rounded-full bg-[#3776AB]/30 px-2.5 py-1 font-bold text-[#38BDF8]">
                Section: {activeQuestion.section}
              </span>
              <span className="ml-2 font-semibold text-white">
                Question {currentIdx + 1} / {questions.length}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD343]/40 bg-[#FFD343]/10 px-3 py-1 font-mono text-xs font-bold text-[#FFD343]">
                <Clock className="h-3.5 w-3.5" /> {formattedClock}
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="rounded-full pm-btn-yellow px-4 py-1.5 text-xs font-bold"
              >
                {submitting ? 'Submitting...' : 'Submit Grand Test'}
              </button>
            </div>
          </div>

          <div className="select-none space-y-4">
            <p className="text-sm sm:text-base font-semibold text-white">
              {activeQuestion.questionText}
            </p>
            {activeQuestion.codeSnippet && (
              <pre className="overflow-x-auto rounded-2xl border border-white/10 bg-[#080F20] p-4 font-mono text-xs text-sky-200">
                {activeQuestion.codeSnippet}
              </pre>
            )}

            {activeQuestion.options && activeQuestion.options.length > 0 ? (
              <div className="space-y-2">
                {activeQuestion.options.map((opt) => {
                  const selected =
                    answers[activeQuestion.attemptQuestionId]?.selectedOptionIds ?? [];
                  const isSelected = selected.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const nextIds =
                          activeQuestion.questionType === 'multi_mcq'
                            ? isSelected
                              ? selected.filter((id) => id !== opt.id)
                              : [...selected, opt.id]
                            : [opt.id];
                        handleSaveAnswer(activeQuestion.attemptQuestionId, {
                          selectedOptionIds: nextIds,
                        });
                      }}
                      className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-xs sm:text-sm transition ${
                        isSelected
                          ? 'border-[#FFD343] bg-[#FFD343]/15 text-white'
                          : 'border-white/10 bg-[#080F20]/80 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          isSelected ? 'text-[#FFD343]' : 'text-slate-600'
                        }`}
                      />
                      <span>{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            ) : activeQuestion.questionType === 'write_program' ||
              activeQuestion.questionType === 'complete_code' ? (
              <PythonCodeEditor
                initialCode={
                  activeQuestion.starterCode ||
                  '# Write your Python solution here\n'
                }
                value={
                  answers[activeQuestion.attemptQuestionId]?.submittedCode ??
                  activeQuestion.starterCode ??
                  '# Write your Python solution here\n'
                }
                onChange={(code: string) =>
                  handleSaveAnswer(activeQuestion.attemptQuestionId, {
                    submittedCode: code,
                  })
                }
              />
            ) : (
              <input
                type="text"
                value={answers[activeQuestion.attemptQuestionId]?.textAnswer ?? ''}
                onChange={(e) =>
                  handleSaveAnswer(activeQuestion.attemptQuestionId, {
                    textAnswer: e.target.value,
                  })
                }
                placeholder="Type your exact Python output or answer..."
                className="w-full rounded-2xl border border-white/15 bg-[#080F20] px-4 py-3 text-sm text-white"
              />
            )}
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-white/10">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={currentIdx === questions.length - 1}
              onClick={() =>
                setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
              }
              className="rounded-full pm-btn-blue px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              Next Question
            </button>
          </div>
        </section>
      ) : (
        eligibility && (
          <section className="rounded-3xl border border-white/10 bg-[#101C30]/85 p-6 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-2xl border border-white/10 bg-[#080F20] p-4">
                <span className="text-slate-400">Official Days Passed</span>
                <strong className="mt-1 block text-xl text-white">
                  {eligibility.completedDaysCount} / 100
                </strong>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#080F20] p-4">
                <span className="text-slate-400">Official Course Points</span>
                <strong className="mt-1 block text-xl text-[#FFD343]">
                  {eligibility.totalOfficialPoints} / 1000
                </strong>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#080F20] p-4">
                <span className="text-slate-400">Certificate Tiers (Out of 40)</span>
                <strong className="mt-1 block text-xs text-slate-200 leading-relaxed">
                  Bronze 24–27 • Silver 28–31 • Gold 32–35 • Platinum 36–40
                </strong>
              </div>
            </div>

            {eligibility.unlocked ? (
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-6 py-3 text-sm font-bold"
              >
                <Play className="h-4 w-4" />
                {issuedCert
                  ? 'Attempt Improvement Test'
                  : 'Start Grand Final Assessment'}
              </button>
            ) : (
              <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-100 space-y-1.5">
                <p className="font-bold text-[#FFD343] flex items-center gap-1.5">
                  <Trophy className="h-4 w-4" /> Complete these requirements to unlock:
                </p>
                {eligibility.unlockBlockers.map((b) => (
                  <p key={b}>• {b}</p>
                ))}
              </div>
            )}
          </section>
        )
      )}

      {issuedCert && (
        <CertificateRevealModal
          open={revealOpen}
          onClose={() => setRevealOpen(false)}
          certificateCode={issuedCert.certificateCode}
          certificateName={issuedCert.certificateNameSnapshot}
          badgeTier={issuedCert.badgeTier}
          totalCoursePoints={issuedCert.totalCoursePoints}
          grandTestPercentage={issuedCert.grandTestPercentage}
          onDownloadPng={() =>
            downloadAuthenticatedFile(
              `/api/v3/certificates/${issuedCert.certificateCode}/png`,
              `${issuedCert.certificateCode}.png`
            )
          }
          onDownloadPdf={() =>
            downloadAuthenticatedFile(
              `/api/v3/certificates/${issuedCert.certificateCode}/pdf`,
              `${issuedCert.certificateCode}.pdf`
            )
          }
          onDownloadTranscript={() =>
            downloadAuthenticatedFile(
              `/api/v3/certificates/${issuedCert.certificateCode}/transcript`,
              `${issuedCert.certificateCode}-transcript.pdf`
            )
          }
        />
      )}
    </div>
  );
}
