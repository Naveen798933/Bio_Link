import {readList,saveList} from '../utils/publicList';
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  apiRequest,
  isBackendApiConfigured,
} from '../services/apiClient';
import {
  isOpenOpportunity,
  getAllCompanies,
  getAllNotes,
  withBundledLessonContent,
  getCompanyBySlug,
  getJobsForCompany,
  getJobBySlug,

  getVisibleJobs,
  socialLinksConfig,
} from '../services/contentService';
import { siteConfig } from '../data/siteConfig';
import { getSupabaseClient } from '../services/supabaseClient';
import type {
  CompanyItem,
  JobItem,
  NoteItem,
  PublicAnnouncement,
  PublicSiteSettings,
} from '../types/content';

export const DEFAULT_PUBLIC_SETTINGS: PublicSiteSettings = {
  brandName: siteConfig.brandName,
  tagline: siteConfig.tagline,
  description: siteConfig.description,
  logoUrl: siteConfig.logo.src,
  contactEmail: 'naveenkota68@gmail.com',
  websiteUrl: siteConfig.websiteUrl,
  instagramHandle: socialLinksConfig.instagram.handle,
  instagramUrl: socialLinksConfig.instagram.url,
  instagramLatestPostUrl: socialLinksConfig.instagram.latestPostUrl,
  youtubeHandle: socialLinksConfig.youtube.handle,
  youtubeUrl: socialLinksConfig.youtube.url,
  youtubeLatestVideoUrl: socialLinksConfig.youtube.latestVideoUrl,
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

export function useLiveNotes() {
  const hasApi = isBackendApiConfigured();
  return useQuery<NoteItem[]>({
    queryKey: ['cms', 'notes'],
    placeholderData: () => readList<NoteItem>('notes'),
    queryFn: async () => {
      if (!hasApi) return getAllNotes();
      const res = await apiRequest<{ notes: NoteItem[] }>('/api/notes', {
        cache: 'no-cache',
      });
      return saveList('notes', withBundledLessonContent(Array.isArray(res.notes) ? res.notes : []));
    },
    staleTime: 45_000,
    refetchOnWindowFocus: true,
    initialData: hasApi ? undefined : getAllNotes(),
  });
}

export function useLiveCompanies() {
  const hasApi = isBackendApiConfigured();
  return useQuery<CompanyItem[]>({
    queryKey: ['cms', 'companies'],
    placeholderData: () => readList<CompanyItem>('companies'),
    queryFn: async () => {
      if (!hasApi) return getAllCompanies();
      const res = await apiRequest<{ companies: CompanyItem[] }>(
        '/api/companies',
        { cache: 'no-cache' }
      );
      return saveList('companies',Array.isArray(res.companies) ? res.companies : []);
    },
    staleTime: 45_000,
    refetchOnWindowFocus: true,
    initialData: hasApi ? undefined : getAllCompanies(),
  });
}

export function useLiveCompanyDetail(slug?: string) {
  const hasApi = isBackendApiConfigured();
  const queryClient = useQueryClient();
  return useQuery<CompanyItem | null>({
    queryKey: ['cms', 'companies', 'slug', slug ?? ''],
    enabled: Boolean(slug),
    placeholderData: () => queryClient.getQueryData<CompanyItem[]>(['cms', 'companies'])?.find(c => c.slug === slug),
    queryFn: async () => {
      if (!slug) return null;
      if (!hasApi) return getCompanyBySlug(slug) ?? null;
      try {
        return await apiRequest<CompanyItem>(
          `/api/companies/${encodeURIComponent(slug)}`,
          { cache: 'no-cache' }
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
    staleTime: 45_000,
    refetchOnWindowFocus: true,
    initialData:
      hasApi || !slug ? undefined : (getCompanyBySlug(slug) ?? null),
  });
}

function mapPublicCompanyRow(row: Record<string, unknown>): CompanyItem {
  return {
    id: String(row.id ?? ''),
    slug: String(row.slug ?? ''),
    name: String(row.name ?? ''),
    logo: (row.logo_url ?? null) as string | null,
    brandColor: String(row.brand_color ?? '#3776AB'),
    industry: String(row.industry ?? 'Technology'),
    shortDescription: String(row.short_description ?? ''),
    fullDescription: String(row.full_description ?? ''),
    businessActivities: (row.business_activities ?? undefined) as string | undefined,
    website: (row.website_url ?? null) as string | null,
    careersUrl: (row.careers_url ?? null) as string | null,
    isActive: Boolean(row.is_active),
    isIllustrative: Boolean(row.is_illustrative),
  };
}

function mapPublicOpportunityRow(row: Record<string, unknown>): JobItem {
  const companyRow = Array.isArray(row.companies)
    ? row.companies[0] as Record<string, unknown> | undefined
    : row.companies as Record<string, unknown> | undefined;
  const locations = Array.isArray(row.locations) ? row.locations.map(String) : [];
  const status = String(row.status ?? 'active');
  return {
    id: String(row.id ?? ''),
    slug: String(row.slug ?? ''),
    companyId: String(row.company_id ?? companyRow?.id ?? ''),
    role: String(row.role ?? ''),
    opportunityType: (row.opportunity_type === 'internship' ? 'internship' : 'job'),
    location: String(row.location ?? locations[0] ?? 'Not Disclosed'),
    locations: locations.length ? locations : [String(row.location ?? 'Not Disclosed')],
    workMode: (row.work_mode ?? 'Not Disclosed') as JobItem['workMode'],
    experience: String(row.experience ?? 'Not Disclosed'),
    isFresherEligible: Boolean(row.is_fresher_eligible),
    employmentType: String(row.employment_type ?? 'Full-Time'),
    salary: (row.salary ?? null) as string | null,
    stipend: (row.stipend ?? null) as string | null,
    eligibleDegrees: Array.isArray(row.eligible_degrees) ? row.eligible_degrees as string[] : [],
    eligibleBatches: Array.isArray(row.eligible_batches) ? row.eligible_batches as string[] : [],
    qualification: (row.qualification ?? null) as string | null,
    branches: Array.isArray(row.branches) ? row.branches as string[] : [],
    skills: Array.isArray(row.skills) ? row.skills as string[] : [],
    preferredSkills: Array.isArray(row.preferred_skills) ? row.preferred_skills as string[] : [],
    description: String(row.description ?? ''),
    responsibilities: Array.isArray(row.responsibilities) ? row.responsibilities as string[] : [],
    requirements: Array.isArray(row.requirements) ? row.requirements as string[] : [],
    selectionProcess: Array.isArray(row.selection_process) ? row.selection_process as string[] : [],
    additionalRequirements: row.additional_requirements ? [String(row.additional_requirements)] : [],
    applyUrl: (row.apply_url ?? null) as string | null,
    applicationPlatform: (row.application_platform ?? null) as string | null,
    sourceUrl: (row.source_url ?? null) as string | null,
    publishedAt: (row.published_at ?? null) as string | null,
    scheduledPublishAt: (row.scheduled_publish_at ?? null) as string | null,
    createdAt: (row.created_at ?? null) as string | null,
    postedDate: (row.posted_date ?? null) as string | null,
    expiryDate: (row.expiry_date ?? null) as string | null,
    lastVerifiedAt: (row.last_verified_at ?? null) as string | null,
    status: status as JobItem['status'],
    featured: Boolean(row.featured),
    department: (row.department ?? null) as string | null,
    company: companyRow ? mapPublicCompanyRow(companyRow) : undefined,
  };
}

async function fetchPublicOpportunitiesDirect(): Promise<JobItem[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Public Supabase client is not configured');
  const { data, error } = await client
    .from('opportunities')
    .select('*, companies(*)')
    .in('status', ['active', 'closed'])
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Direct jobs query failed: ${error.message}`);
  return (data ?? []).map((row) => mapPublicOpportunityRow(row as Record<string, unknown>));
}

const filterPublicJobs = (jobs: JobItem[]) =>
  jobs.filter((job) => job.status === 'active' || job.status === 'closed');
const selectOpenJobs = (jobs: JobItem[]) => jobs.filter(isOpenOpportunity);
const selectAllJobs = (jobs: JobItem[]) => jobs;

export function useLiveOpportunities(includeClosed = true, options?: { enabled?: boolean; refreshMs?: number }) {
  const hasApi = isBackendApiConfigured();
  // Careers, home and notifications share one canonical response and in-flight request.
  // Prefer the API, but bypass a suspended Render service with the public Supabase read policy.
  return useQuery<JobItem[]>({
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refreshMs ?? false,
    refetchIntervalInBackground: false,
    queryKey: ['cms', 'opportunities'],
    placeholderData: () => {
      const cachedJobs = readList<JobItem>('jobs');
      return cachedJobs?.length ? filterPublicJobs(cachedJobs) : filterPublicJobs(getVisibleJobs(true));
    },
    queryFn: async () => {
      let apiError: unknown;
      if (hasApi) {
        try {
          const res = await apiRequest<{ opportunities: JobItem[] }>('/api/opportunities');
          const apiJobs = filterPublicJobs(Array.isArray(res.opportunities) ? res.opportunities : []);
          if (apiJobs.length > 0) return saveList('jobs', apiJobs);
        } catch (error) {
          apiError = error;
        }
      }

      try {
        const directJobs = await fetchPublicOpportunitiesDirect();
        const publicJobs = filterPublicJobs(directJobs);
        if (publicJobs.length > 0) return saveList('jobs', publicJobs);
        // Temporary bundled fallback keeps verified listings visible while the live feed is repaired.
        return saveList('jobs', filterPublicJobs(getVisibleJobs(true)));
      } catch (directError) {
        if (apiError) throw apiError;
        if (hasApi) throw directError;
        // Preserve the bundled public feed if remote configuration is unavailable.
        return getVisibleJobs(true);
      }
    },
    select: includeClosed ? selectAllJobs : selectOpenJobs,
    // Reuse persisted jobs immediately; realtime CMS sync invalidates this cache on edits.
    staleTime: 180_000,
    // Show the bundled list instantly, but always refresh it from the live source in the background.
    initialDataUpdatedAt: 0,
    refetchOnWindowFocus: false,
    initialData: (() => {
      const cachedJobs = readList<JobItem>('jobs');
      return cachedJobs?.length
        ? filterPublicJobs(cachedJobs)
        : filterPublicJobs(getVisibleJobs(true));
    })(),
  });
}
export function useLiveOpportunityDetail(slug?: string) {
  const hasApi = isBackendApiConfigured();
  const queryClient = useQueryClient();
  return useQuery<JobItem | null>({
    queryKey: ['cms', 'opportunities', 'slug', slug ?? ''],
    enabled: Boolean(slug),
    placeholderData: () => {
      const match = queryClient.getQueryData<JobItem[]>(['cms', 'opportunities'])?.find(job => job.slug === slug);
      return match;
    },
    queryFn: async () => {
      if (!slug) return null;
      if (!hasApi) return getJobBySlug(slug) ?? null;
      try {
        return await apiRequest<JobItem>(
          `/api/opportunities/${encodeURIComponent(slug)}`,
          { cache: 'no-cache' }
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
    staleTime: 45_000,
    refetchOnWindowFocus: true,
    initialData: hasApi || !slug ? undefined : (getJobBySlug(slug) ?? null),
  });
}

export function useLivePublicSettings(options?: { enabled?: boolean; refreshMs?: number }) {
  const hasApi = isBackendApiConfigured();
  return useQuery<PublicSiteSettings>({
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refreshMs ?? false,
    refetchIntervalInBackground: false,
    queryKey: ['cms', 'settings', 'public'],
    queryFn: async () => {
      if (!hasApi) return DEFAULT_PUBLIC_SETTINGS;
      const res = await apiRequest<{ settings: PublicSiteSettings }>(
        '/api/settings/public',
        { cache: 'no-store' }
      );
      // A failed API request must not silently enable admin-disabled features.
      if (!res.settings || typeof res.settings !== 'object') throw new Error('Invalid settings response');
      return { ...DEFAULT_PUBLIC_SETTINGS, ...res.settings };
    },
    staleTime: 45_000,
    refetchOnWindowFocus: true,
    placeholderData: DEFAULT_PUBLIC_SETTINGS,
  });
}

export function useLiveAnnouncements(options?: { enabled?: boolean; refreshMs?: number }) {
  const hasApi = isBackendApiConfigured();
  return useQuery<PublicAnnouncement[]>({
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refreshMs ?? false,
    refetchIntervalInBackground: false,
    queryKey: ['cms', 'announcements'],
    queryFn: async () => {
      if (!hasApi) return [];
      try {
        const res = await apiRequest<{ announcements: PublicAnnouncement[] }>(
          '/api/course/announcements',
          { cache: 'no-store' }
        );
        return Array.isArray(res.announcements) ? res.announcements : [];
      } catch {
        return [];
      }
    },
    staleTime: 45_000,
    refetchOnWindowFocus: true,
    placeholderData: [],
  });
}

export function getCompanyJobsStaticFallback(companyId: string) {
  return getJobsForCompany(companyId, false);
}

export const CMS_REALTIME_TABLE_KEYS: ReadonlyArray<{
  table: string;
  queryKeys: ReadonlyArray<readonly string[]>;
}> = [
  { table: 'notes', queryKeys: [['cms', 'notes']] },
  { table: 'note_assets', queryKeys: [['cms', 'notes']] },
  { table: 'learning_topics', queryKeys: [['cms', 'notes']] },
  { table: 'opportunities', queryKeys: [['cms', 'opportunities']] },
  { table: 'companies', queryKeys: [['cms', 'companies'], ['cms', 'opportunities']] },
  { table: 'announcements', queryKeys: [['cms', 'announcements']] },
  { table: 'site_settings', queryKeys: [['cms', 'settings']] },
];

/**
 * Debounces cache invalidation independently per queryKey so simultaneous
 * database updates across multiple tables (e.g. companies + opportunities, or
 * announcements + settings) never cancel each other's pending timers.
 */
export function createKeyedInvalidator(
  invalidate: (queryKey: readonly string[]) => void,
  delayMs = 250
) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const schedule = (queryKey: readonly string[]) => {
    const cacheKey = JSON.stringify(queryKey);
    const existing = timers.get(cacheKey);
    if (existing) clearTimeout(existing);
    const handle = setTimeout(() => {
      timers.delete(cacheKey);
      invalidate([...queryKey]);
    }, delayMs);
    timers.set(cacheKey, handle);
  };

  const clearAll = () => {
    for (const handle of timers.values()) {
      clearTimeout(handle);
    }
    timers.clear();
  };

  return { schedule, clearAll };
}

export function useLiveCmsRealtimeSync(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isBackendApiConfigured()) return;
    const client = getSupabaseClient();
    if (!client) return;

    const invalidator = createKeyedInvalidator((key) => {
      void queryClient.invalidateQueries({ queryKey: [...key] });
    }, 250);

    let channel = client.channel('pm-live-cms-sync');
    for (const sub of CMS_REALTIME_TABLE_KEYS) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: sub.table },
        () => {
          for (const key of sub.queryKeys) {
            invalidator.schedule(key);
          }
        }
      );
    }
    channel.subscribe();

    return () => {
      invalidator.clearAll();
      client.removeChannel(channel);
    };
  }, [queryClient]);
}
