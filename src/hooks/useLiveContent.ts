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

const selectOpenJobs = (jobs: JobItem[]) => jobs.filter(isOpenOpportunity);
const selectAllJobs = (jobs: JobItem[]) => jobs;

export function useLiveOpportunities(includeClosed = true, options?: { enabled?: boolean; refreshMs?: number }) {
  const hasApi = isBackendApiConfigured();
  // Careers, home and notifications share one canonical response and in-flight request.
  // Selection is observer-specific; the cache always retains the full list.
  return useQuery<JobItem[]>({
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refreshMs ?? false,
    refetchIntervalInBackground: false,
    queryKey: ['cms', 'opportunities'],
    placeholderData: () => readList<JobItem>('jobs'),
    queryFn: async () => {
      if (!hasApi) return getVisibleJobs(true);
      const res = await apiRequest<{ opportunities: JobItem[] }>(
        '/api/opportunities'
      );
      return saveList('jobs',Array.isArray(res.opportunities) ? res.opportunities : []);
    },
    select: includeClosed ? selectAllJobs : selectOpenJobs,
    // Reuse persisted jobs immediately; realtime CMS sync invalidates this cache on edits.
    staleTime: 180_000,
    refetchOnWindowFocus: false,
    initialData: hasApi ? readList<JobItem>('jobs') ?? undefined : getVisibleJobs(true),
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
