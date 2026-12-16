import { ArrowRight, Bookmark, CheckCircle2, Clock, FileText } from 'lucide-react';
import type { NoteItem } from '../../types/content';
import { CylindricalCard } from '../cards/CylindricalCard';

interface NoteCardProps {
  note: NoteItem;
  isCompleted: boolean;
  isBookmarked: boolean;
  onToggleBookmark: (day: number) => void;
}

export function NoteCard({
  note,
  isCompleted,
  isBookmarked,
  onToggleBookmark,
}: NoteCardProps) {
  const paddedDay = String(note.day).padStart(2, '0');
  const isPublished = note.status === 'published';
  const hasPdf = Boolean(note.pdfUrl);
  const pagesCount = note.handwrittenPages?.length ?? 0;

  return (
    <CylindricalCard
      to={`/notes/day/${note.day}`}
      accent={isPublished ? 'blue' : 'yellow'}
      compact
      ariaLabel={`Day ${paddedDay}: ${note.title}`}
    >
      <div className="flex items-center gap-3 sm:gap-5">
        {/* Left circular day indicator */}
        <div
          className={`relative flex h-11 w-11 sm:h-14 sm:w-14 shrink-0 flex-col items-center justify-center rounded-full border text-center transition ${
            isCompleted
              ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300 shadow-[0_0_18px_rgba(52,211,153,0.28)]'
              : isPublished
                ? 'border-[#38BDF8]/55 bg-[#3776AB]/25 text-white shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                : 'border-white/15 bg-white/5 text-slate-300'
          }`}
        >
          <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
            Day
          </span>
          <span className="font-display text-sm sm:text-base font-bold leading-none">
            {paddedDay}
          </span>
          {isCompleted && (
            <CheckCircle2 className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-[#050914] text-emerald-400" />
          )}
        </div>

        {/* Center topic metadata */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm sm:text-base font-semibold text-white group-hover:text-[#38BDF8] transition-colors truncate">
              {note.title}
            </h3>
            {isPublished ? (
              <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                Published
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#FFD43B]/30 bg-[#FFD43B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#FFD43B]">
                <Clock className="h-2.5 w-2.5" />
                Coming Soon
              </span>
            )}
          </div>

          <p className="mt-1 line-clamp-2 text-xs sm:text-sm text-slate-300/90">
            {note.description}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1 text-slate-300">
              <FileText className="h-3 w-3 text-[#38BDF8]" />
              {pagesCount > 0
                ? `${pagesCount} Handwritten ${pagesCount === 1 ? 'Page' : 'Pages'}`
                : hasPdf
                  ? 'PDF Available'
                  : isPublished
                    ? 'Interactive Summary • Notes Images Coming Soon'
                    : 'Coming Soon'}
            </span>
            <span className="font-semibold text-[#FFD343]">View Notes</span>
          </div>
        </div>

        {/* Right actions: bookmark + animated arrow */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleBookmark(note.day);
            }}
            aria-label={
              isBookmarked
                ? `Remove bookmark for Day ${paddedDay}`
                : `Bookmark Day ${paddedDay}`
            }
            className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border transition ${
              isBookmarked
                ? 'border-[#FFD43B]/55 bg-[#FFD43B]/15 text-[#FFD43B]'
                : 'border-white/10 bg-white/5 text-slate-400 hover:border-white/25 hover:text-white'
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isBookmarked ? 'fill-current' : ''}`}
            />
          </button>

          <div className="hidden min-[380px]:flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-200 transition-all group-hover:translate-x-1 group-hover:border-[#38BDF8]/50 group-hover:bg-[#38BDF8]/15 group-hover:text-white">
            <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </div>
        </div>
      </div>
    </CylindricalCard>
  );
}
