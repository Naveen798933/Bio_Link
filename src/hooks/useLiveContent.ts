import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  apiRequest,
  isBackendApiConfigured,
} from '../services/apiClient';
import {
  getAllCompanies,
  getAllNotes,
  getCompanyBySlug,
  getJobsForCompany,
  getJobBySlug,
  getNoteByDay,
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
    queryFn: async () => {
      if (!hasApi) return getAllNotes();
      const res = await apiRequest<{ notes: NoteItem[] }>('/api/notes');
      return Array.isArray(res.notes) ? res.notes : [];
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    initialData: hasApi ? undefined : getAllNotes(),
  });
}

export function useLiveNoteDetail(day: number) {
  const hasApi = isBackendApiConfigured();
  return useQuery<NoteItem | null>({
    queryKey: ['cms', 'notes', 'day', day],
    enabled: Number.isInteger(day) && day >= 1 && day <= 100,
    queryFn: async () => {
      if (!hasApi) return getNoteByDay(day) ?? null;
      try {
        const res = await apiRequest<
          Record<string, unknown> & { normalized?: NoteItem }
        >(`/api/notes/${day}`);
        if (res.normalized) {
          return res.normalized;
        }
        return null;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    initialData: hasApi ? undefined : (getNoteByDay(day) ?? null),
  });
}

export function useLiveCompanies() {
  const hasApi = isBackendApiConfigured();
  return useQuery<CompanyItem[]>({
    queryKey: ['cms', 'companies'],
    queryFn: async () => {
      if (!hasApi) return getAllCompanies();
      const res = await apiRequest<{ companies: CompanyItem[] }>(
        '/api/companies'
      );
      return Array.isArray(res.companies) ? res.companies : [];
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    initialData: hasApi ? undefined : getAllCompanies(),
  });
}

export function useLiveCompanyDetail(slug?: string) {
  const hasApi = isBackendApiConfigured();
  return useQuery<CompanyItem | null>({
    queryKey: ['cms', 'companies', 'slug', slug ?? ''],
    enabled: Boolean(slug),
    queryFn: async () => {
      if (!slug) return null;
      if (!hasApi) return getCompanyBySlug(slug) ?? null;
      try {
        return await apiRequest<CompanyItem>(
          `/api/companies/${encodeURIComponent(slug)}`
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    initialData:
      hasApi || !slug ? undefined : (getCompanyBySlug(slug) ?? null),
  });
}

export function useLiveOpportunities(includeClosed = true) {
  const hasApi = isBackendApiConfigured();
  return useQuery<JobItem[]>({
    queryKey: ['cms', 'opportunities', includeClosed ? 'with-closed' : 'open'],
    queryFn: async () => {
      if (!hasApi) return getVisibleJobs(includeClosed);
      const res = await apiRequest<{ opportunities: JobItem[] }>(
        '/api/opportunities'
      );
      const all = Array.isArray(res.opportunities) ? res.opportunities : [];
      if (includeClosed) return all;
      return all.filter((item) => item.status !== 'closed');
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    initialData: hasApi ? undefined : getVisibleJobs(includeClosed),
  });
}

export function useLiveOpportunityDetail(slug?: string) {
  const hasApi = isBackendApiConfigured();
  return useQuery<JobItem | null>({
    queryKey: ['cms', 'opportunities', 'slug', slug ?? ''],
    enabled: Boolean(slug),
    queryFn: async () => {
      if (!slug) return null;
      if (!hasApi) return getJobBySlug(slug) ?? null;
      try {
        return await apiRequest<JobItem>(
          `/api/opportunities/${encodeURIComponent(slug)}`
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    initialData: hasApi || !slug ? undefined : (getJobBySlug(slug) ?? null),
  });
}

export function useLivePublicSettings() {
  const hasApi = isBackendApiConfigured();
  return useQuery<PublicSiteSettings>({
    queryKey: ['cms', 'settings', 'public'],
    queryFn: async () => {
      if (!hasApi) return DEFAULT_PUBLIC_SETTINGS;
      try {
        const res = await apiRequest<{ settings: PublicSiteSettings }>(
          '/api/settings/public'
        );
        return { ...DEFAULT_PUBLIC_SETTINGS, ...(res.settings ?? {}) };
      } catch {
        return DEFAULT_PUBLIC_SETTINGS;
      }
    },
    staleTime: 45_000,
    refetchOnWindowFocus: true,
    placeholderData: DEFAULT_PUBLIC_SETTINGS,
  });
}

export function useLiveAnnouncements() {
  const hasApi = isBackendApiConfigured();
  return useQuery<PublicAnnouncement[]>({
    queryKey: ['cms', 'announcements'],
    queryFn: async () => {
      if (!hasApi) return [];
      try {
        const res = await apiRequest<{ announcements: PublicAnnouncement[] }>(
          '/api/course/announcements'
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

export function useLiveCmsRealtimeSync(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isBackendApiConfigured()) return;
    const client = getSupabaseClient();
    if (!client) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleInvalidate = (key: readonly unknown[]) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: [...key] });
      }, 250);
    };

    const channel = client
      .channel('pm-live-cms-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notes' },
        () => scheduleInvalidate(['cms', 'notes'])
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'note_assets' },
        () => scheduleInvalidate(['cms', 'notes'])
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'note_topics' },
        () => scheduleInvalidate(['cms', 'notes'])
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'opportunities' },
        () => scheduleInvalidate(['cms', 'opportunities'])
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'companies' },
        () => {
          scheduleInvalidate(['cms', 'companies']);
          scheduleInvalidate(['cms', 'opportunities']);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        () => scheduleInvalidate(['cms', 'announcements'])
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'site_settings' },
        () => scheduleInvalidate(['cms', 'settings'])
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      client.removeChannel(channel);
    };
  }, [queryClient]);
}
