import { useEffect, useState, type FormEvent } from 'react';
import {
  FileText,
  PlusCircle,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiRequest, isBackendApiConfigured } from '../services/apiClient';
import { usePageMeta } from '../hooks/usePageMeta';
import { getAllNotes } from '../services/contentService';

interface AdminOverview {
  totalStudents: number;
  publishedNoteDays: number[];
  totalQuestions: number;
  publishedQuestions: number;
  completedAttempts: number;
  certificatesIssued: number;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    targetTable: string;
    targetId: string;
    createdAt: string;
  }>;
}

export function AdminPage() {
  usePageMeta('Admin Dashboard — Python Mama');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create Question Form
  const [dayNumber, setDayNumber] = useState(1);
  const [conceptId, setConceptId] = useState('custom-concept');
  const [questionText, setQuestionText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOpt, setCorrectOpt] = useState<'a' | 'b' | 'c' | 'd'>('a');
  const [expEng, setExpEng] = useState('');
  const [expTen, setExpTen] = useState('');

  const notes = getAllNotes();

  const loadOverview = () => {
    if (!isBackendApiConfigured()) return;
    apiRequest<AdminOverview>('/api/admin/overview')
      .then(setOverview)
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'Admin authorization required (Content Editor / Admin / Super Admin).'
        )
      );
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleToggleDayPublish = async (day: number, currentlyPublished: boolean) => {
    try {
      await apiRequest(`/api/admin/notes/${day}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ publish: !currentlyPublished }),
      });
      setStatusMessage(
        `Day ${String(day).padStart(2, '0')} ${
          !currentlyPublished ? 'published' : 'unpublished'
        }.`
      );
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update day');
    }
  };

  const handleCreateQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    try {
      await apiRequest('/api/admin/questions', {
        method: 'POST',
        body: JSON.stringify({
          dayNumber,
          conceptId,
          questionType: 'single_mcq',
          difficulty: 'beginner',
          questionText,
          options: [
            { id: 'a', text: optA },
            { id: 'b', text: optB },
            { id: 'c', text: optC },
            { id: 'd', text: optD },
          ],
          correctOptionIds: [correctOpt],
          explanationEnglish: expEng,
          explanationTenglish: expTen,
          publicationStatus: 'published',
        }),
      });
      setStatusMessage('Question created and published to Question Bank.');
      setQuestionText('');
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create question');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#A78BFA]/35 bg-[#101C30]/85 p-5 sm:p-8 backdrop-blur-xl">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A78BFA]/20 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Protected Administration
        </span>
        <h1 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-white">
          Python Mama Admin Console
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-300">
          Mobile-ready management for Notes, Question Bank, Companies,
          Opportunities, Gamification, and Audit Logs.
        </p>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}
      {statusMessage && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4 text-xs text-emerald-200">
          {statusMessage}
        </div>
      )}

      {overview && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-[#101C30] p-4">
            <span className="text-[11px] text-slate-400">Students</span>
            <strong className="block font-display text-2xl text-white">
              {overview.totalStudents}
            </strong>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#101C30] p-4">
            <span className="text-[11px] text-slate-400">Published Qs</span>
            <strong className="block font-display text-2xl text-[#38BDF8]">
              {overview.publishedQuestions}/{overview.totalQuestions}
            </strong>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#101C30] p-4">
            <span className="text-[11px] text-slate-400">Quiz Attempts</span>
            <strong className="block font-display text-2xl text-[#FFD343]">
              {overview.completedAttempts}
            </strong>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#101C30] p-4">
            <span className="text-[11px] text-slate-400">Certificates</span>
            <strong className="block font-display text-2xl text-emerald-400">
              {overview.certificatesIssued}
            </strong>
          </div>
        </section>
      )}

      {/* Notes & Day Publication Control */}
      <section className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-3">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <FileText className="h-4 w-4 text-[#38BDF8]" />
          Day 01–08 Publication Control
        </h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {notes.map((n) => {
            const isPub =
              overview?.publishedNoteDays.includes(n.day) ??
              n.status === 'published';
            return (
              <div
                key={n.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#080F20] px-4 py-2.5 text-xs"
              >
                <span className="truncate text-white">
                  Day {String(n.day).padStart(2, '0')} — {n.title}
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleDayPublish(n.day, isPub)}
                  className={`shrink-0 rounded-full px-3 py-1 font-semibold ${
                    isPub
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-400/20 text-[#FFD343]'
                  }`}
                >
                  {isPub ? 'Published' : 'Coming Soon'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Question Bank Editor */}
      <section className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-4">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <PlusCircle className="h-4 w-4 text-[#FFD343]" />
          Add Question to Bank
        </h2>
        <form onSubmit={handleCreateQuestion} className="grid gap-3 sm:grid-cols-2">
          <input
            type="number"
            min={1}
            max={100}
            value={dayNumber}
            onChange={(e) => setDayNumber(Number(e.target.value))}
            placeholder="Day Number"
            className="rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            required
            value={conceptId}
            onChange={(e) => setConceptId(e.target.value)}
            placeholder="Concept ID (e.g. d04-variables)"
            className="rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <textarea
            required
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="Question prompt..."
            rows={2}
            className="sm:col-span-2 rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <input required value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option A" className="rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white" />
          <input required value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option B" className="rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white" />
          <input required value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option C" className="rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white" />
          <input required value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Option D" className="rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white" />
          <select
            value={correctOpt}
            onChange={(e) => setCorrectOpt(e.target.value as 'a' | 'b' | 'c' | 'd')}
            className="rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          >
            <option value="a">Correct: Option A</option>
            <option value="b">Correct: Option B</option>
            <option value="c">Correct: Option C</option>
            <option value="d">Correct: Option D</option>
          </select>
          <input
            required
            value={expEng}
            onChange={(e) => setExpEng(e.target.value)}
            placeholder="English Explanation"
            className="rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <input
            required
            value={expTen}
            onChange={(e) => setExpTen(e.target.value)}
            placeholder="Tenglish Explanation (e.g. Mama! ...)"
            className="sm:col-span-2 rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="sm:col-span-2 rounded-full pm-btn-yellow py-2.5 text-xs font-bold"
          >
            Save &amp; Publish Question
          </button>
        </form>
      </section>

      {/* Audit Logs */}
      {overview && overview.recentAuditLogs.length > 0 && (
        <section className="rounded-3xl border border-white/10 bg-[#101C30]/80 p-5 space-y-2">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Settings className="h-4 w-4 text-[#A78BFA]" />
            Recent Admin Audit Logs
          </h2>
          {overview.recentAuditLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#080F20] px-3 py-2 text-xs text-slate-300"
            >
              <span>
                <Sparkles className="mr-1 inline h-3 w-3 text-[#FFD343]" />
                {log.action} on <code>{log.targetTable}</code> ({log.targetId})
              </span>
              <span className="text-[11px] text-slate-500">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
