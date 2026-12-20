import { LessonLab } from '../components/practice/LessonLab';
import { notesWithPdfs } from '../services/contentService';
import { useEffect, useMemo } from 'react';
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
import { useLiveNoteDetail, useLiveNotes } from '../hooks/useLiveContent';
import { useLearningProgress } from '../hooks/useLearningProgress';
import { usePageMeta } from '../hooks/usePageMeta';
import { getSafeExternalUrl } from '../utils/validation';
import { trackEvent } from '../services/analytics';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { CapsuleSkeletonList } from '../components/common/LoadingSkeleton';
import { HandwrittenNotesViewer } from '../components/notes/HandwrittenNotesViewer';

export function NoteDetailPage() {
  const { dayNumber } = useParams();
  const parsedDay = /^(?:0?[1-9]|[1-9]\d|100)$/.test(dayNumber ?? '') ? Number(dayNumber) : 0;
  const { data: liveNote, isLoading: noteLoading } = useLiveNoteDetail(
    Number.isInteger(parsedDay) ? parsedDay : 0
  );
  const { data: allNotes } = useLiveNotes();

  const sortedNotes = useMemo(() => notesWithPdfs(allNotes ?? []), [allNotes]);
  const bundledNote = sortedNotes.find(n => n.day === parsedDay && n.pdfUrl);
  const note = liveNote ?? bundledNote ?? sortedNotes.find(
    n => n.day === parsedDay && n.status === 'published' && n.isPublic !== false
  );
  const idx = note ? sortedNotes.findIndex((n) => n.day === note.day) : -1;
  const prev = idx > 0 ? sortedNotes[idx - 1] : null;
  const next = idx >= 0 && idx < sortedNotes.length - 1 ? sortedNotes[idx + 1] : null;

  const {
    completedDays,
    bookmarkedDays,
    toggleCompleted,
    toggleBookmark,
    markVisitedDay,
  } = useLearningProgress();

  usePageMeta(
    note
      ? `Day ${String(note.day).padStart(2, '0')} — ${note.title} | Python Mama`
      : noteLoading ? 'Loading Python lesson | Python Mama' : 'Note Not Found — Python Mama',
    note?.description
  );

  useEffect(() => {
    if (!note) return;
    markVisitedDay(note.day);
    trackEvent('note_detail_visit', { day: note.day, title: note.title });
  }, [note, markVisitedDay]);

  if (noteLoading && !note) {
    return <CapsuleSkeletonList count={4} />;
  }

  if (!note) {
    return (
      <div className="py-12 text-center">
        <CylindricalCard accent="yellow" className="mx-auto max-w-lg py-10">
          <meta name="robots" content="noindex" />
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
  const bundledPdf = getSafeExternalUrl(bundledNote?.pdfUrl);
  const safePdfUrl = getSafeExternalUrl(note.pdfUrl) ?? bundledPdf;
  const openPdfButton = safePdfUrl && (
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
  );
  const safeVideoUrl = getSafeExternalUrl(
    note.youtubeVideoUrl || note.videoUrl
  );
  const safeShortUrl = getSafeExternalUrl(note.youtubeShortUrl ?? bundledNote?.youtubeShortUrl);
  const safeReelUrl = getSafeExternalUrl(note.instagramReelUrl ?? bundledNote?.instagramReelUrl);
  const safePostUrl = getSafeExternalUrl(note.instagramPostUrl);
  const safeRefUrl = getSafeExternalUrl(note.additionalReferenceUrl);
  const isPublished = liveNote?.status === 'published';

  return (
    <div className="space-y-6">
      {note.status === 'published' || safePdfUrl ? (
        <>
          <link rel="canonical" href={`https://python-mama.vercel.app/notes/day/${note.day}`} />
          <script type="application/ld+json">
            {JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'LearningResource',
              name: note.title,
              description: note.description,
              url: `https://python-mama.vercel.app/notes/day/${note.day}`,
              position: note.day,
              learningResourceType: 'Lesson',
              isAccessibleForFree: true,
              isPartOf: { '@type': 'CreativeWorkSeries', name: '100 Days of Python', url: 'https://python-mama.vercel.app/notes' },
            }).replace(/</g, '\\u003c')}
          </script>
        </>
      ) : <meta name="robots" content="noindex" />}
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
          {isPublished || safePdfUrl ? (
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
        {note.subtitle && (
          <p className="mt-1 text-sm sm:text-base font-medium text-[#38BDF8]">
            {note.subtitle}
          </p>
        )}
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
              {openPdfButton}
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
                Download PDF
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
      {(!safePdfUrl || !!note.handwrittenPages?.length) && (
        <HandwrittenNotesViewer
          dayNumber={note.day}
          title={note.title}
          pages={note.handwrittenPages ?? []}
        />
      )}

      {/* Having Doubts? Original Python Mama Lesson Section */}
      {(safeReelUrl || safePostUrl || safeShortUrl || safeVideoUrl || safeRefUrl) && (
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
                  Watch Instagram Reel
                </a>
              )}
              {safePostUrl && (
                <a
                  href={safePostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-pink-500/10 px-4 py-2 text-xs font-semibold text-pink-200 hover:bg-pink-500/20"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  Instagram Post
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
              {safeRefUrl && (
                <a
                  href={safeRefUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-4 py-2 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Reference Link
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Study Notes & Interview Q&A from CMS */}
      {(note.studyNotes ||
        (note.codingExamples && note.codingExamples.length > 0) ||
        (note.interviewQa && note.interviewQa.length > 0)) && (
        <section className="space-y-5">
          {note.studyNotes && (
            <div className="rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-6 backdrop-blur-xl">
              <h2 className="font-display text-lg font-bold text-white">
                Study Notes
              </h2>
              <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
                {note.studyNotes}
              </div>
            </div>
          )}

          {note.codingExamples && note.codingExamples.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {note.codingExamples.map((ex, i) => (
                <div
                  key={`${ex.title}-${i}`}
                  className="rounded-3xl border border-[#38BDF8]/20 bg-[#060C1C] p-5 shadow-inner"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                    <span className="font-mono text-xs font-semibold text-[#38BDF8]">
                      {ex.title}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">
                      Example {i + 1}
                    </span>
                  </div>
                  <pre className="mt-3 overflow-x-auto font-mono text-xs leading-relaxed text-slate-100">
                    <code>{ex.code}</code>
                  </pre>
                  {ex.output && (
                    <div className="mt-3 rounded-2xl border border-white/10 bg-[#050914] p-3">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                        Output
                      </span>
                      <pre className="mt-1 overflow-x-auto font-mono text-xs text-emerald-200">
                        <code>{ex.output}</code>
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {note.interviewQa && note.interviewQa.length > 0 && (
            <div className="rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-6 backdrop-blur-xl">
              <h2 className="font-display text-lg font-bold text-white">
                Interview Questions &amp; Answers
              </h2>
              <div className="mt-3 space-y-3">
                {note.interviewQa.map((qa, idx) => (
                  <div
                    key={`${qa.question}-${idx}`}
                    className="rounded-2xl border border-white/10 bg-[#050914]/70 p-4"
                  >
                    <p className="text-sm font-semibold text-[#FFD43B]">
                      Q{idx + 1}. {qa.question}
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-slate-300">
                      {qa.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {note.day === 9 && isPublished && (
        <section className="space-y-3 rounded-2xl border border-sky-300/20 bg-slate-900/80 p-5 text-sm leading-6 text-slate-200">
          <h2 className="text-lg font-bold text-white">Python lo /, // and % madhya difference enti?</h2>
          <p>10 chocolates ni 3 friends ki equal ga panchali. Chocolates cut cheyyakunda okkokariki 3 isthav. Inka 1 miguluthundhi.</p>
          <pre className="overflow-x-auto rounded-xl bg-black/40 p-3 text-sky-200">{'print(10 / 3)   # 3.3333333333333335\nprint(10 // 3)  # 3 per friend\nprint(10 % 3)   # 1 left'}</pre>
          <p><code>/</code> division result isthundhi. <code>//</code> quotient ni kindaki round chesthundhi. <code>%</code> remainder isthundhi.</p>
          <p>Negative numbers tho try cheyi. <code>-10 // 3</code> result <strong>-4</strong>. Endukante -3.333… kanna thakkuva leda equal ga unna biggest integer -4.</p>
          <Link className="inline-block font-bold text-yellow-300" to={'/quizzes#python=' + encodeURIComponent('print(10 / 3)\nprint(10 // 3)\nprint(10 % 3)\nprint(-10 // 3)')}>Try floor division in the Python playground →</Link>
        </section>
      )}

      {(note.day === 10 || note.day === 11) && note.codeSnippet?.code && isPublished && (
        <Link className="inline-flex rounded-full pm-btn-blue px-5 py-3 text-sm font-bold text-white"
          to={'/quizzes#python=' + encodeURIComponent(note.codeSnippet.code)}>
          Try Day {paddedDay} in the Python Playground →
        </Link>
      )}

      {note.day >= 3 && note.day <= 11 && note.codeSnippet?.code && (
        <LessonLab key={note.day} day={note.day} code={note.codeSnippet.code} />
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

          {/* Do not embed PDFs. Mobile webviews can launch a viewer on page load. */}
          {safePdfUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-[#0A1128]/80 p-5">
              <div className="flex items-center gap-3">
                <FileText className="h-6 w-6 text-[#38BDF8]" />
                <div>
                  <h3 className="text-sm font-bold text-white">Day {paddedDay} Notes</h3>
                  <p className="mt-1 text-xs text-slate-300">Open the full PDF in a new tab.</p>
                </div>
              </div>
              {openPdfButton}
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
