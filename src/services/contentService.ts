import notesRaw from '../data/notes.json';
import companiesRaw from '../data/companies.json';
import jobsRaw from '../data/jobs.json';
import socialRaw from '../data/socialLinks.json';
import type {
  CompanyItem,
  JobItem,
  NoteItem,
  SocialLinksConfig,
} from '../types/content';
import { isExpiredDate } from '../utils/validation';

const notesData = (notesRaw as NoteItem[])
  .filter(
    (n) =>
      typeof n.day === 'number' &&
      Boolean(n.title) &&
      n.isPublic !== false &&
      Number.isInteger(n.day) && n.day >= 1 && n.day <= 100 &&
      n.status === 'published'
  )
  .sort((a, b) => a.day - b.day);

const companiesData = (companiesRaw as CompanyItem[]).filter(
  (c) => Boolean(c.id) && Boolean(c.slug) && Boolean(c.name) && c.isActive
);

const jobsData = (jobsRaw as JobItem[]).filter(
  (j) => Boolean(j.id) && Boolean(j.slug) && Boolean(j.companyId) && Boolean(j.role)
);

export const socialLinksConfig = socialRaw as SocialLinksConfig;

// PDF availability is independent of quiz publication.
const pdfLessons = (notesRaw as NoteItem[]).filter(n => n.isPublic && n.pdfUrl);

export function notesWithPdfs(live: NoteItem[]): NoteItem[] {
  const byDay = new Map(live.map(n => [n.day, n]));
  for (const local of pdfLessons) {
    const note = byDay.get(local.day) ?? local;
    byDay.set(local.day, { ...note, pdfUrl: note.pdfUrl || local.pdfUrl, status: 'published' });
  }
  return Array.from(byDay.values()).sort((a, b) => a.day - b.day);
}

/**
 * The CMS rows for older days were created before coding examples and interview
 * Q&A existed, so they come back empty. Fill those sections from the bundled
 * notes.json whenever the bundled list is richer; richer CMS content still wins.
 */
export function withBundledLessonContent(live: NoteItem[]): NoteItem[] {
  return live.map((note) => {
    const local = notesData.find((n) => n.day === note.day);
    if (!local) return note;
    const pick = <T,>(cms: T[] | undefined, bundled: T[] | undefined) =>
      (bundled?.length ?? 0) > (cms?.length ?? 0) ? bundled : cms;
    return {
      ...note,
      codingExamples: pick(note.codingExamples, local.codingExamples),
      interviewQa: pick(note.interviewQa, local.interviewQa),
    };
  });
}

export function getAllNotes(): NoteItem[] {
  return notesData;
}

export function getNoteByDay(dayNumber: number): NoteItem | undefined {
  return notesData.find((note) => note.day === dayNumber);
}

export function getAdjacentNotes(dayNumber: number): {
  prev: NoteItem | null;
  next: NoteItem | null;
} {
  const index = notesData.findIndex((n) => n.day === dayNumber);
  if (index === -1) return { prev: null, next: null };
  return {
    prev: index > 0 ? notesData[index - 1] : null,
    next: index < notesData.length - 1 ? notesData[index + 1] : null,
  };
}

export function getAllCompanies(): CompanyItem[] {
  return companiesData;
}

export function getCompanyBySlug(slug: string): CompanyItem | undefined {
  return companiesData.find((c) => c.slug === slug);
}

export function getCompanyById(id: string): CompanyItem | undefined {
  return companiesData.find((c) => c.id === id);
}

export function isJobClosed(job: JobItem): boolean {
  return job.status === 'closed' || isExpiredDate(job.expiryDate);
}

/** Only published, non-expired vacancies belong in the active discovery feed. */
export function isOpenOpportunity(job: JobItem): boolean {
  return job.status === 'active' && !isJobClosed(job);
}

export function getVisibleJobs(includeClosed = false): JobItem[] {
  if (includeClosed) return jobsData;
  return jobsData.filter(isOpenOpportunity);
}

export function getJobBySlug(slug: string): JobItem | undefined {
  return jobsData.find((job) => job.slug === slug);
}

export function getJobsForCompany(
  companyId: string,
  includeClosed = false
): JobItem[] {
  return getVisibleJobs(includeClosed).filter(
    (job) => job.companyId === companyId
  );
}

export function getRelatedJobs(job: JobItem, limit = 3): JobItem[] {
  return getVisibleJobs(false)
    .filter(
      (candidate) =>
        candidate.id !== job.id &&
        (candidate.companyId === job.companyId ||
          candidate.opportunityType === job.opportunityType)
    )
    .slice(0, limit);
}
