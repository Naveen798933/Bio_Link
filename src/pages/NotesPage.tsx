import { InstallApp } from '../components/practice/InstallApp';
import { notesWithPdfs } from '../services/contentService';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  PlayCircle,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useLiveNotes } from '../hooks/useLiveContent';
import { useLearningProgress } from '../hooks/useLearningProgress';
import { usePageMeta } from '../hooks/usePageMeta';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { trackEvent } from '../services/analytics';
import { createScrollReveal } from '../animations/motion';
import { NoteCard } from '../components/notes/NoteCard';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { Accordion } from '../components/common/Accordion';

type NotesFilter = 'all' | 'published' | 'bookmarked' | 'completed';

export function NotesPage() {
  usePageMeta(
    '100 Days of Python | Free Telugu & Tenglish Notes – Python Mama',
    'Learn Python in Telugu, one day at a time. Open free Tenglish PDF notes, study examples and test your understanding with topic quizzes.'
  );

  const { data: liveNotes, isLoading: notesLoading } = useLiveNotes();
  const allNotes = useMemo(() => notesWithPdfs(liveNotes ?? []), [liveNotes]);
  const {
    completedDays,
    bookmarkedDays,
    lastVisitedDay,
    toggleBookmark,
  } = useLearningProgress();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<NotesFilter>('all');
  const listRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    trackEvent('notes_page_visit');
  }, []);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNotes.filter((note) => {
      if (filter === 'published' && note.status !== 'published') return false;
      if (filter === 'bookmarked' && !bookmarkedDays.includes(note.day))
        return false;
      if (filter === 'completed' && !completedDays.includes(note.day))
        return false;

      if (!q) return true;
      const dayLabel = `day ${String(note.day).padStart(2, '0')} day ${note.day}`;
      return (
        note.title.toLowerCase().includes(q) ||
        note.description.toLowerCase().includes(q) ||
        dayLabel.includes(q) ||
        note.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [allNotes, bookmarkedDays, completedDays, filter, query]);

  useEffect(() => {
    if (reducedMotion || !listRef.current) return;
    return createScrollReveal(listRef.current, '.pm-note-reveal', reducedMotion);
  }, [filter, query, reducedMotion]);

  const publishedCount = allNotes.filter((n) => n.status === 'published').length;
  const progressPercent =
    allNotes.length > 0
      ? Math.round((completedDays.length / allNotes.length) * 100)
      : 0;

  const lastVisitedNote = lastVisitedDay
    ? allNotes.find((n) => n.day === lastVisitedDay)
    : undefined;

  return (
    <div className="space-y-6">
      <InstallApp />
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-8 backdrop-blur-xl">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#38BDF8]/15 blur-3xl" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
              <BookOpen className="h-3.5 w-3.5" />
              Structured Curriculum
            </span>
            <h1 className="mt-3 font-display text-2xl sm:text-4xl font-bold text-white">
              100 Days of Python
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-300">
              Your journey from beginner to advanced Python programming.
            </p>
          </div>

          {/* Learning Progress Ring / Bar */}
          <div className="w-full sm:w-64 rounded-2xl border border-white/10 bg-[#050914]/70 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Learning Progress
              </span>
              <span className="font-display font-bold text-[#FFD43B]">
                {completedDays.length}/{allNotes.length} Days
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#FFD43B] transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {publishedCount} lessons published • Saved locally in your browser
            </p>
          </div>
        </div>

        {/* Resume Learning Banner */}
        {lastVisitedNote && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FFD43B]/25 bg-[#FFD43B]/10 px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-100">
              <Sparkles className="h-4 w-4 shrink-0 text-[#FFD43B]" />
              <span>
                Resume from{' '}
                <strong className="text-white">
                  Day {String(lastVisitedNote.day).padStart(2, '0')} —{' '}
                  {lastVisitedNote.title}
                </strong>
              </span>
            </div>
            <Link
              to={`/notes/day/${lastVisitedNote.day}`}
              className="inline-flex items-center gap-1.5 rounded-full pm-btn-yellow px-3.5 py-1.5 text-xs font-bold transition hover:brightness-105"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              Resume
            </Link>
          </div>
        )}
      </section>

      {/* Search & Filter Controls */}
      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by day (e.g. Day 04) or topic (e.g. Strings, Operators)..."
            aria-label="Search Python notes"
            className="w-full rounded-full border border-white/15 bg-[#0A1128]/90 py-3 pl-11 pr-10 text-sm text-white placeholder:text-slate-400 focus:border-[#38BDF8]/60 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/25"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `All (${allNotes.length})` },
              { id: 'published', label: `Published (${publishedCount})` },
              {
                id: 'bookmarked',
                label: `Bookmarked (${bookmarkedDays.length})`,
              },
              {
                id: 'completed',
                label: `Completed (${completedDays.length})`,
              },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'pm-btn-blue text-white'
                    : 'border border-white/10 bg-[#0A1128]/70 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Notes List */}
      <section ref={listRef} className="space-y-3.5" aria-label="Python curriculum days">
        {notesLoading && allNotes.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-24 animate-pulse rounded-full border border-white/10 bg-white/5"
              />
            ))}
          </div>
        ) : filteredNotes.length > 0 ? (
          filteredNotes.map((note) => (
            <div key={note.id} className="pm-note-reveal">
              <NoteCard
                note={note}
                isCompleted={completedDays.includes(note.day)}
                isBookmarked={bookmarkedDays.includes(note.day)}
                onToggleBookmark={toggleBookmark}
              />
            </div>
          ))
        ) : (
          <CylindricalCard accent="mixed" className="text-center py-8">
            <CheckCircle2 className="mx-auto h-8 w-8 text-[#38BDF8]" />
            <h2 className="mt-3 font-display text-lg font-bold text-white">
              No matching notes found
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Try clearing your search or switching back to All Days.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
              className="mt-4 rounded-full pm-btn-blue px-5 py-2 text-xs font-semibold text-white"
            >
              Show All Notes
            </button>
          </CylindricalCard>
        )}
      </section>

      {/* Study Guide Accordion */}
      <section className="pt-2 space-y-3" aria-label="Study Guide FAQ">
        <h2 className="font-display text-base sm:text-lg font-bold text-white">
          How to Use 100 Days of Python
        </h2>
        <Accordion
          items={[
            {
              id: 'free-access',
              title: 'Do I need an account to read or download notes?',
              content:
                'No registration or login is required. All published notes, code examples, progress tracking, and bookmarks work directly in your browser.',
            },
            {
              id: 'coming-soon',
              title: 'Why do some days show Coming Soon?',
              content:
                'Topics are listed in strict chronological curriculum order. Days marked Coming Soon will unlock PDF handouts and video walkthroughs as soon as they are uploaded.',
            },
            {
              id: 'progress',
              title: 'How is my learning progress saved?',
              content:
                'Your completed days, bookmarked lessons, and last visited day are stored locally in your browser so you can resume anytime from the same device.',
            },
          ]}
        />
      </section>
    </div>
  );
}
