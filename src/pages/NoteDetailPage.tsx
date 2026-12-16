import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Film,
  Instagram,
  Sparkles,
  Terminal,
  Trophy,
  Youtube,
} from 'lucide-react';
import { apiRequest, isBackendApiConfigured } from '../services/apiClient';
import { getAdjacentNotes, getNoteByDay } from '../services/contentService';
import { useLearningProgress } from '../hooks/useLearningProgress';
import { usePageMeta } from '../hooks/usePageMeta';
import { getSafeExternalUrl } from '../utils/validation';
import { trackEvent } from '../services/analytics';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { HandwrittenNotesViewer } from '../components/notes/HandwrittenNotesViewer';

export function NoteDetailPage() {
  const { dayNumber } = useParams();
  const parsedDay = Number(dayNumber);
  const note = Number.isInteger(parsedDay) ? getNoteByDay(parsedDay) : undefined;
  const { prev, next } = note
    ? getAdjacentNotes(note.day)
    : { prev: null, next: null };

  const {
    completedDays,
    bookmarkedDays,
    toggleCompleted,
    toggleBookmark,
    markVisitedDay,
  } = useLearningProgress();

  const [liveLinks, setLiveLinks] = useState<{
    videoUrl?: string | null;
    shortUrl?: string | null;
    reelUrl?: string | null;
    postUrl?: string | null;
  }>({});

  useEffect(() => {
    if (!note || !isBackendApiConfigured()) return;
    apiRequest<{
      notes?: Array<{
        youtube_video_url?: string | null;
        youtube_short_url?: string | null;
        instagram_reel_url?: string | null;
        instagram_post_url?: string | null;
      }>;
    }>(`/api/notes/${note.day}`)
      .then((res) => {
        const n = res.notes?.[0];
        if (n) {
          setLiveLinks({
            videoUrl: n.youtube_video_url,
            shortUrl: n.youtube_short_url,
            reelUrl: n.instagram_reel_url,
            postUrl: n.instagram_post_url,
          });
        }
      })
      .catch(() => {});
  }, [note]);

  usePageMeta(
    note
      ? `Day ${String(note.day).padStart(2, '0')} — ${note.title} | Python Mama`
      : 'Note Not Found — Python Mama',
    note?.description
  );

  useEffect(() => {
    if (!note) return;
    markVisitedDay(note.day);
    trackEvent('note_detail_visit', { day: note.day, title: note.title });
  }, [note, markVisitedDay]);

  if (!note) {
    return (
      <div className="py-12 text-center">
        <CylindricalCard accent="yellow" className="mx-auto max-w-lg py-10">
          <h1 className="font-display text-2xl font-bold text-white">
            Lesson Not Found
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            This day number is not yet configured in the 100 Days of Python
            curriculum.
          </p>
          <Link
            to="/notes"
            className="mt-6 inline-flex items-center gap-2 rounded-full pm-btn-blue px-6 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to All Notes
          </Link>
        </CylindricalCard>
      </div>
    );
  }

  const paddedDay = String(note.day).padStart(2, '0');
  const isCompleted = completedDays.includes(note.day);
  const isBookmarked = bookmarkedDays.includes(note.day);
  const safePdfUrl = getSafeExternalUrl(note.pdfUrl);
  const safeVideoUrl = getSafeExternalUrl(liveLinks.videoUrl || note.videoUrl);
  const safeShortUrl = getSafeExternalUrl(liveLinks.shortUrl);
  const safeReelUrl = getSafeExternalUrl(liveLinks.reelUrl);
  const isPublished = note.status === 'published';

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/notes"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#0A1128]/80 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#38BDF8]/50 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Python Notes
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleBookmark(note.day)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
              isBookmarked
                ? 'border-[#FFD43B]/60 bg-[#FFD43B]/15 text-[#FFD43B]'
                : 'border-white/15 bg-white/5 text-slate-300 hover:text-white'
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`}
            />
            {isBookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>

          <button
            type="button"
            onClick={() => toggleCompleted(note.day)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
              isCompleted
                ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                : 'border-white/15 bg-white/5 text-slate-300 hover:text-white'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {isCompleted ? 'Completed' : 'Mark Complete'}
          </button>
        </div>
      </div>

      {/* Lesson Hero Card */}
      <section className="rounded-3xl border border-white/10 bg-[#0A1128]/80 p-5 sm:p-8 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-3 py-1 font-display text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
            Day {paddedDay}
          </span>
          {isPublished ? (
            <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              Published
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#FFD43B]/35 bg-[#FFD43B]/10 px-3 py-1 text-xs font-semibold text-[#FFD43B]">
              <Clock className="h-3 w-3" />
              Coming Soon
            </span>
          )}
        </div>

        <h1 className="mt-3 font-display text-2xl sm:text-4xl font-bold text-white">
          {note.title}
        </h1>
        <p className="mt-2 text-sm sm:text-base leading-relaxed text-slate-300">
          {note.description}
        </p>

        {/* Action buttons ONLY when real PDF, YouTube, or Topic Quiz are available */}
        <div className="mt-5 flex flex-wrap gap-3">
          {isPublished && (
            <Link
              to={`/quizzes/day/${note.day}`}
              className="inline-flex items-center gap-2 rounded-full pm-btn-purple px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:brightness-110"
            >
              <Trophy className="h-4 w-4" />
              Attempt Topic Quiz
            </Link>
          )}
          {safePdfUrl && (
            <>
              <a
                href={safePdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackEvent('pdf_download_click', {
                    day: note.day,
                    action: 'open',
                  })
                }
                className="inline-flex items-center gap-2 rounded-full pm-btn-blue px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:brightness-110"
              >
                <ExternalLink className="h-4 w-4" />
                Open PDF
              </a>
              <a
                href={safePdfUrl}
                download
                onClick={() =>
                  trackEvent('pdf_download_click', {
                    day: note.day,
                    action: 'download',
                  })
                }
                className="inline-flex items-center gap-2 rounded-full pm-btn-yellow px-5 py-2.5 text-xs sm:text-sm font-bold transition hover:brightness-105"
              >
                <Download className="h-4 w-4" />
                Download Notes
              </a>
            </>
          )}
          {safeVideoUrl && (
            <a
              href={safeVideoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackEvent('youtube_click', {
                  location: 'note_detail',
                  day: note.day,
                })
              }
              className="inline-flex items-center gap-2 rounded-full border border-red-400/40 bg-red-500/15 px-5 py-2.5 text-xs sm:text-sm font-semibold text-red-200 transition hover:bg-red-500/25"
            >
              <Youtube className="h-4 w-4 text-red-400" />
              Watch Video Lesson
            </a>
          )}
        </div>
      </section>

      {/* Handwritten Notes Gallery Viewer */}
      <HandwrittenNotesViewer
        dayNumber={note.day}
        title={note.title}
        pages={note.handwrittenPages ?? []}
      />

      {/* Having Doubts? Original Python Mama Lesson Section */}
      {(safeReelUrl || safeShortUrl || safeVideoUrl) && (
        <section className="rounded-3xl border border-[#FFD343]/30 bg-gradient-to-r from-[#101C30]/95 to-[#0C1936]/90 p-5 sm:p-6 shadow-lg">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FFD343]">
                <Film className="h-3.5 w-3.5" />
                Having Doubts?
              </span>
              <p className="mt-1 text-xs sm:text-sm text-slate-200">
                Didn&apos;t understand this topic completely? Watch the original Python Mama lesson for a detailed explanation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {safeReelUrl && (
                <a
                  href={safeReelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/40 bg-pink-500/15 px-4 py-2 text-xs font-semibold text-pink-200 hover:bg-pink-500/25"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  View Related Reel
                </a>
              )}
              {safeShortUrl && (
                <a
                  href={safeShortUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/15 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/25"
                >
                  <Youtube className="h-3.5 w-3.5" />
                  Watch YouTube Short
                </a>
              )}
              {safeVideoUrl && (
                <a
                  href={safeVideoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/20 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500/30"
                >
                  <Youtube className="h-3.5 w-3.5 text-red-400" />
                  Watch YouTube Lesson
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Notes Preview & Key Takeaways */}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-6 backdrop-blur-xl">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Sparkles className="h-4 w-4 text-[#FFD43B]" />
            Topic Overview
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            {note.summary}
          </p>

          {note.keyTakeaways.length > 0 && (
            <>
              <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
                Key Takeaways
              </h3>
              <ul className="mt-2.5 space-y-2">
                {note.keyTakeaways.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-300"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FFD43B]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/* Code Snippet Preview OR Coming Soon PDF Status */}
        <div className="space-y-5">
          {note.codeSnippet && (
            <div className="rounded-3xl border border-[#38BDF8]/20 bg-[#060C1C] p-5 shadow-inner">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#38BDF8]">
                  <Terminal className="h-3.5 w-3.5" />
                  {note.codeSnippet.title}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-500">
                  Python
                </span>
              </div>
              <pre className="mt-3 overflow-x-auto font-mono text-xs leading-relaxed text-slate-100">
                <code>{note.codeSnippet.code}</code>
              </pre>
              {note.codeSnippet.output && (
                <div className="mt-3 rounded-2xl border border-white/10 bg-[#050914] p-3">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                    Output
                  </span>
                  <pre className="mt-1 overflow-x-auto font-mono text-xs text-emerald-200">
                    <code>{note.codeSnippet.output}</code>
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Embedded PDF Viewer when pdfUrl exists, otherwise honest Coming Soon panel */}
          {safePdfUrl ? (
            <div className="rounded-3xl border border-white/10 bg-[#0A1128]/80 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                  <FileText className="h-4 w-4 text-[#38BDF8]" />
                  Notes PDF Preview
                </span>
                <a
                  href={safePdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-[#38BDF8] hover:underline"
                >
                  Full Screen
                </a>
              </div>
              <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#050914]">
                <iframe
                  src={safePdfUrl}
                  title={`Day ${paddedDay} PDF Notes`}
                  className="h-full w-full"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-[#FFD43B]/25 bg-gradient-to-br from-[#0A1128]/90 to-[#111C3D]/70 p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#FFD43B]/40 bg-[#FFD43B]/15 text-[#FFD43B]">
                <Clock className="h-5 w-5" />
              </div>
              <h2 className="mt-3 font-display text-base sm:text-lg font-bold text-white">
                {isPublished
                  ? 'Downloadable PDF Notes Coming Soon'
                  : 'Full Lesson & PDF Notes Coming Soon'}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
                {isPublished
                  ? 'You can study the topic overview and Python example above right now. The downloadable PDF sheet for this day has not been uploaded yet.'
                  : 'We are preparing the detailed PDF handout and video walkthrough for this day. Bookmark it to revisit once uploaded.'}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Previous & Next Day Navigation */}
      <section className="grid gap-3 sm:grid-cols-2 pt-2">
        {prev ? (
          <CylindricalCard to={`/notes/day/${prev.day}`} accent="blue" compact>
            <div className="flex items-center gap-3">
              <ArrowLeft className="h-4 w-4 shrink-0 text-[#38BDF8]" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Previous Day
                </span>
                <span className="block truncate font-display text-sm font-bold text-white">
                  Day {String(prev.day).padStart(2, '0')} — {prev.title}
                </span>
              </div>
            </div>
          </CylindricalCard>
        ) : (
          <div />
        )}

        {next ? (
          <CylindricalCard to={`/notes/day/${next.day}`} accent="yellow" compact>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Next Day
                </span>
                <span className="block truncate font-display text-sm font-bold text-white">
                  Day {String(next.day).padStart(2, '0')} — {next.title}
                </span>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#FFD43B]" />
            </div>
          </CylindricalCard>
        ) : (
          <div />
        )}
      </section>
    </div>
  );
}
