import { Link } from 'react-router-dom';
import { Bookmark, BookOpen, Briefcase } from 'lucide-react';
import {
  useLiveCompanies,
  useLiveNotes,
  useLiveOpportunities,
} from '../hooks/useLiveContent';
import { useLearningProgress } from '../hooks/useLearningProgress';
import { useSavedJobs } from '../hooks/useSavedItems';
import { usePageMeta } from '../hooks/usePageMeta';
import { NoteCard } from '../components/notes/NoteCard';
import { JobOpportunityCard } from '../components/careers/JobOpportunityCard';
import { CylindricalCard } from '../components/cards/CylindricalCard';

export function SavedPage() {
  usePageMeta(
    'Saved Items — Python Mama',
    'Your bookmarked Python notes and saved career opportunities.'
  );

  const { data: allNotes = [] } = useLiveNotes();
  const { data: allJobs = [] } = useLiveOpportunities(true);
  const { data: allCompanies = [] } = useLiveCompanies();
  const { completedDays, bookmarkedDays, toggleBookmark } =
    useLearningProgress();
  const { savedJobIds } = useSavedJobs();

  const bookmarkedNotes = allNotes.filter((n) => bookmarkedDays.includes(n.day));
  const savedJobs = allJobs.filter((j) => savedJobIds.includes(j.id));

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-8 backdrop-blur-xl">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD43B]/35 bg-[#FFD43B]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFD43B]">
          <Bookmark className="h-3.5 w-3.5" />
          Personal Library
        </span>
        <h1 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-white">
          Saved Notes &amp; Opportunities
        </h1>
        <p className="mt-1.5 text-sm text-slate-300">
          Stored privately in your browser without requiring login or sign-up.
        </p>
      </section>

      {/* Bookmarked Notes */}
      <section className="space-y-3.5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
          <BookOpen className="h-5 w-5 text-[#38BDF8]" />
          Bookmarked Python Notes ({bookmarkedNotes.length})
        </h2>

        {bookmarkedNotes.length > 0 ? (
          <div className="space-y-3">
            {bookmarkedNotes.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                isCompleted={completedDays.includes(note.day)}
                isBookmarked={true}
                onToggleBookmark={toggleBookmark}
              />
            ))}
          </div>
        ) : (
          <CylindricalCard accent="blue" className="py-6 text-center">
            <p className="text-sm text-slate-300">
              No bookmarked notes yet. Tap the bookmark icon on any Python lesson
              to save it here.
            </p>
            <Link
              to="/notes"
              className="mt-3 inline-flex rounded-full pm-btn-blue px-5 py-2 text-xs font-semibold text-white"
            >
              Browse Python Notes
            </Link>
          </CylindricalCard>
        )}
      </section>

      {/* Saved Opportunities */}
      <section className="space-y-3.5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
          <Briefcase className="h-5 w-5 text-[#FFD43B]" />
          Saved Jobs &amp; Internships ({savedJobs.length})
        </h2>

        {savedJobs.length > 0 ? (
          <div className="space-y-3">
            {savedJobs.map((job) => (
              <JobOpportunityCard
                key={job.id}
                job={job}
                company={
                  job.company ??
                  allCompanies.find((c) => c.id === job.companyId)
                }
              />
            ))}
          </div>
        ) : (
          <CylindricalCard accent="yellow" className="py-6 text-center">
            <p className="text-sm text-slate-300">
              No saved opportunities yet. Save any job or internship to revisit
              it quickly.
            </p>
            <Link
              to="/careers"
              className="mt-3 inline-flex rounded-full pm-btn-yellow px-5 py-2 text-xs font-bold"
            >
              Explore Opportunities
            </Link>
          </CylindricalCard>
        )}
      </section>
    </div>
  );
}
