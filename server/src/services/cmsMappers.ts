const DEFAULT_WEBSITE_CMS = {
  brandName: 'Python Mama',
  tagline: 'Learn. Practice. Get Hired.',
  description:
    'Interactive Python learning, handwritten notes, randomized quizzes, live coding practice, and tech career opportunities by Python Mama.',
  logoUrl: '/logo/python-mama-logo.jpg',
  contactEmail: 'naveenkota68@gmail.com',
  websiteUrl: 'https://pythonmama.in',
  instagramHandle: '@_python_mama',
  instagramUrl: 'https://www.instagram.com/_python_mama/',
  instagramLatestPostUrl: 'https://www.instagram.com/_python_mama/',
  youtubeHandle: '@python_mamaa',
  youtubeUrl: 'https://youtube.com/@python_mamaa',
  youtubeLatestVideoUrl: 'https://youtube.com/@python_mamaa',
  showNotesSection: true,
  showQuizzesSection: true,
  showCareersSection: true,
  showFeaturedOpportunities: true,
  showAnnouncementsBanner: true,
  smartNotificationsEnabled: true,
  welcomePopupEnabled: true,
  jobAlertsEnabled: true,
  announcementAlertsEnabled: true,
  notificationAudience: 'all',
  notificationPopupDelaySeconds: 18,
  maintenanceMode: false,
  maintenanceMessage:
    'We are upgrading Python Mama. Please check back in a few minutes.',
  heroBadgeNotes: 'Day 01–100',
  heroBadgeQuizzes: 'Quiz & Code',
  heroBadgeCareers: 'Tech Careers',
  certificateCourseTitle: '100 Days of Python',
  certificatePassPercent: 60,
};

export function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'item';
}

export function getTodayIstDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isExpiredDateIst(expiryDate?: string | null): boolean {
  if (!expiryDate) return false;
  const trimmed = String(expiryDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  return trimmed < getTodayIstDateString();
}

export function isScheduleDue(scheduledAt?: string | null): boolean {
  if (!scheduledAt) return false;
  const ts = Date.parse(scheduledAt);
  if (!Number.isFinite(ts)) return false;
  return ts <= Date.now();
}

export function mapCompanyRowToApi(row: Record<string, unknown>) {
  const status = String(
    row.status ?? (row.is_active === false ? 'archived' : 'published')
  );
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    logo: (row.logo_url ?? row.logo ?? null) as string | null,
    logoUrl: (row.logo_url ?? row.logo ?? null) as string | null,
    brandColor: String(row.brand_color ?? row.brandColor ?? '#3776AB'),
    industry: String(row.industry ?? 'Technology'),
    shortDescription: String(
      row.short_description ?? row.shortDescription ?? ''
    ),
    fullDescription: String(
      row.full_description ?? row.fullDescription ?? ''
    ),
    businessActivities: (row.business_activities ??
      row.businessActivities ??
      undefined) as string | undefined,
    website: (row.website_url ?? row.website ?? null) as string | null,
    careersUrl: (row.careers_url ?? row.careersUrl ?? null) as string | null,
    isActive: row.is_active !== undefined ? Boolean(row.is_active) : status === 'published',
    isIllustrative: Boolean(row.is_illustrative ?? row.isIllustrative ?? false),
    status,
    archivedAt: (row.archived_at ?? null) as string | null,
    createdAt: (row.created_at ?? null) as string | null,
    updatedAt: (row.updated_at ?? null) as string | null,
  };
}

export function mapOpportunityRowToApi(row: Record<string, unknown>) {
  const companyRaw = Array.isArray(row.companies)
    ? (row.companies[0] as Record<string, unknown> | undefined)
    : (row.companies as Record<string, unknown> | undefined);

  const rawStatus = String(row.status ?? 'draft');
  const scheduledAt = (row.scheduled_publish_at ??
    row.scheduledPublishAt ??
    null) as string | null;
  const expiryDate = (row.expiry_date ?? row.expiryDate ?? null) as string | null;

  // Promote due scheduled entries to active in read projections; expire past-deadline active jobs cleanly
  let effectiveStatus = rawStatus;
  if (rawStatus === 'scheduled' && isScheduleDue(scheduledAt)) {
    effectiveStatus = 'active';
  }
  if (
    (effectiveStatus === 'active' || effectiveStatus === 'demo_preview') &&
    isExpiredDateIst(expiryDate)
  ) {
    effectiveStatus = 'closed';
  }

  const locationsArr = Array.isArray(row.locations)
    ? row.locations.map(String)
    : [];

  return {
    id: String(row.id),
    slug: String(row.slug),
    companyId: String(row.company_id ?? row.companyId ?? companyRaw?.id ?? ''),
    role: String(row.role ?? ''),
    opportunityType: String(
      row.opportunity_type ?? row.opportunityType ?? 'job'
    ) as 'job' | 'internship',
    department: (row.department ?? null) as string | null,
    location: String(row.location ?? locationsArr[0] ?? 'Remote'),
    locations: locationsArr.length > 0 ? locationsArr : row.location ? [String(row.location)] : [],
    workMode: String(row.work_mode ?? row.workMode ?? 'Not Disclosed') as
      | 'Remote'
      | 'Hybrid'
      | 'On-site'
      | 'Not Disclosed',
    experience: String(row.experience ?? '0-2 years'),
    isFresherEligible: Boolean(
      row.is_fresher_eligible ?? row.isFresherEligible ?? false
    ),
    employmentType: String(
      row.employment_type ?? row.employmentType ?? 'Full-Time'
    ),
    salary: (row.salary ?? null) as string | null,
    stipend: (row.stipend ?? null) as string | null,
    eligibleDegrees: Array.isArray(row.eligible_degrees ?? row.eligibleDegrees)
      ? ((row.eligible_degrees ?? row.eligibleDegrees) as string[])
      : [],
    eligibleBatches: Array.isArray(row.eligible_batches ?? row.eligibleBatches)
      ? ((row.eligible_batches ?? row.eligibleBatches) as string[])
      : [],
    qualification: (row.qualification ?? null) as string | null,
    branches: Array.isArray(row.branches) ? (row.branches as string[]) : [],
    skills: Array.isArray(row.skills) ? (row.skills as string[]) : [],
    preferredSkills: Array.isArray(row.preferred_skills ?? row.preferredSkills)
      ? ((row.preferred_skills ?? row.preferredSkills) as string[])
      : [],
    description: String(row.description ?? ''),
    responsibilities: Array.isArray(row.responsibilities)
      ? (row.responsibilities as string[])
      : [],
    requirements: Array.isArray(row.requirements)
      ? (row.requirements as string[])
      : [],
    selectionProcess: Array.isArray(row.selection_process ?? row.selectionProcess)
      ? ((row.selection_process ?? row.selectionProcess) as string[])
      : [],
    additionalRequirements: (row.additional_requirements ??
      row.additionalRequirements ??
      null) as string | null,
    applyUrl: (row.apply_url ?? row.applyUrl ?? null) as string | null,
    applicationPlatform: (row.application_platform ??
      row.applicationPlatform ??
      null) as string | null,
    sourceUrl: (row.source_url ?? row.sourceUrl ?? null) as string | null,
    postedDate: (row.posted_date ?? row.postedDate ?? null) as string | null,
    expiryDate,
    lastVerifiedAt: (row.last_verified_at ?? row.lastVerifiedAt ?? null) as
      | string
      | null,
    scheduledPublishAt: scheduledAt,
    publishedAt: (row.published_at ?? null) as string | null,
    archivedAt: (row.archived_at ?? null) as string | null,
    status: effectiveStatus,
    rawStatus,
    featured: Boolean(row.featured ?? false),
    createdAt: (row.created_at ?? null) as string | null,
    updatedAt: (row.updated_at ?? null) as string | null,
    company: companyRaw ? mapCompanyRowToApi(companyRaw) : undefined,
  };
}

export function isNoteRowPublicEligible(row: Record<string, unknown>): boolean {
  const noteObj = Array.isArray(row.notes)
    ? (row.notes[0] as Record<string, unknown> | undefined)
    : (row.notes as Record<string, unknown> | undefined);
  const status = String(noteObj?.status ?? row.status ?? 'coming_soon');
  const isPublished = Boolean(row.is_published ?? (status === 'published'));
  const scheduled = (noteObj?.scheduled_publish_at ??
    row.scheduledPublishAt ??
    null) as string | null;

  if (status === 'published' && isPublished) return true;
  if (scheduled && isScheduleDue(scheduled) && status !== 'archived') return true;
  if (status === 'coming_soon' && noteObj?.is_public !== false) {
    return true;
  }
  return false;
}

export function mapNoteTopicRowToApi(row: Record<string, unknown>) {
  const noteObj = Array.isArray(row.notes)
    ? (row.notes[0] as Record<string, unknown> | undefined)
    : (row.notes as Record<string, unknown> | undefined);

  const day = Number(row.day_number ?? row.day ?? 1);
  const rawAssets = Array.isArray(noteObj?.note_assets)
    ? (noteObj!.note_assets as Array<Record<string, unknown>>)
    : Array.isArray(row.handwrittenPages)
      ? (row.handwrittenPages as Array<Record<string, unknown>>)
      : [];

  const handwrittenPages = [...rawAssets]
    .sort(
      (a, b) =>
        Number(a.page_number ?? a.pageNumber ?? 0) -
        Number(b.page_number ?? b.pageNumber ?? 0)
    )
    .map((a) => ({
      id: a.id ? String(a.id) : undefined,
      pageNumber: Number(a.page_number ?? a.pageNumber ?? 1),
      imageUrl: String(a.image_url ?? a.imageUrl ?? ''),
      caption: a.caption ? String(a.caption) : undefined,
    }));

  const rawStatus = String(
    noteObj?.status ??
      row.status ??
      (row.is_published ? 'published' : 'coming_soon')
  );
  const scheduledAt = (noteObj?.scheduled_publish_at ??
    row.scheduledPublishAt ??
    null) as string | null;
  const effectiveStatus =
    rawStatus !== 'published' &&
    rawStatus !== 'archived' &&
    scheduledAt &&
    isScheduleDue(scheduledAt)
      ? 'published'
      : rawStatus;

  const takeaways = Array.isArray(noteObj?.learning_objectives) &&
    (noteObj!.learning_objectives as unknown[]).length > 0
    ? (noteObj!.learning_objectives as string[])
    : Array.isArray(noteObj?.key_takeaways)
      ? (noteObj!.key_takeaways as string[])
      : Array.isArray(row.keyTakeaways)
        ? (row.keyTakeaways as string[])
        : [];

  const ytVideo = (noteObj?.youtube_video_url ??
    noteObj?.video_url ??
    row.youtubeVideoUrl ??
    row.videoUrl ??
    null) as string | null;

  return {
    id: String(row.id ?? `day-${String(day).padStart(2, '0')}`),
    day,
    title: String(row.title ?? `Day ${String(day).padStart(2, '0')}`),
    slug: String(row.slug ?? `day-${String(day).padStart(2, '0')}`),
    subtitle: String(noteObj?.subtitle ?? row.subtitle ?? ''),
    description: String(noteObj?.description ?? row.description ?? ''),
    summary: String(
      noteObj?.lesson_explanation ??
        noteObj?.summary ??
        row.lessonExplanation ??
        row.summary ??
        ''
    ),
    studyNotes: (noteObj?.study_notes ?? row.studyNotes ?? null) as string | null,
    keyTakeaways: takeaways,
    codingExamples: Array.isArray(noteObj?.coding_examples ?? row.codingExamples)
      ? ((noteObj?.coding_examples ?? row.codingExamples) as Array<{
          title: string;
          code: string;
          output?: string;
        }>)
      : [],
    interviewQa: Array.isArray(noteObj?.interview_qa ?? row.interviewQa)
      ? ((noteObj?.interview_qa ?? row.interviewQa) as Array<{
          question: string;
          answer: string;
        }>)
      : [],
    codeSnippet: (noteObj?.code_snippet ?? row.codeSnippet ?? undefined) as
      | { title: string; code: string; output?: string }
      | undefined,
    handwrittenPages,
    pdfUrl: (noteObj?.pdf_url ?? row.pdfUrl ?? null) as string | null,
    pdfStoragePath: (noteObj?.pdf_storage_path ??
      row.pdfStoragePath ??
      null) as string | null,
    videoUrl: ytVideo,
    youtubeVideoUrl: (noteObj?.youtube_video_url ??
      row.youtubeVideoUrl ??
      null) as string | null,
    youtubeShortUrl: (noteObj?.youtube_short_url ??
      row.youtubeShortUrl ??
      null) as string | null,
    instagramReelUrl: (noteObj?.instagram_reel_url ??
      row.instagramReelUrl ??
      null) as string | null,
    instagramPostUrl: (noteObj?.instagram_post_url ??
      row.instagramPostUrl ??
      null) as string | null,
    additionalReferenceUrl: (noteObj?.additional_reference_url ??
      row.additionalReferenceUrl ??
      null) as string | null,
    publishedDate: (noteObj?.published_at ?? row.publishedDate ?? null) as
      | string
      | null,
    scheduledPublishAt: scheduledAt,
    status: effectiveStatus,
    isPublic: Boolean(
      effectiveStatus === 'published' || effectiveStatus === 'coming_soon'
    ),
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
  };
}

export function sanitizePublicSettings(raw: Record<string, unknown>) {
  const cms =
    typeof raw.website_cms === 'object' && raw.website_cms !== null
      ? (raw.website_cms as Record<string, unknown>)
      : {};

  return {
    ...DEFAULT_WEBSITE_CMS,
    ...cms,
    tagline:
      (typeof raw.tagline === 'string' ? raw.tagline : null) ||
      (typeof cms.tagline === 'string' ? cms.tagline : null) ||
      DEFAULT_WEBSITE_CMS.tagline,
    certTierThresholds:
      typeof raw.cert_tier_thresholds === 'object' &&
      raw.cert_tier_thresholds !== null
        ? raw.cert_tier_thresholds
        : { bronze: [24, 27], silver: [28, 31], gold: [32, 35], platinum: [36, 40] },
  };
}
