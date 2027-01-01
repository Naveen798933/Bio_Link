import { useCallback, useEffect, useState } from 'react';
import { apiRequest, isBackendApiConfigured } from '../services/apiClient';
import { useAuthStore } from '../stores/useAuthStore';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/storage';

const SAVED_JOBS_KEY = 'pm_saved_jobs_v1';

function savedJobsKey(userId: string | null): string {
  return userId ? `${SAVED_JOBS_KEY}:user:${userId}` : SAVED_JOBS_KEY;
}

function validIds(ids: unknown): string[] {
  return Array.isArray(ids)
    ? [...new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0))]
    : [];
}

interface SavedJobsDashboard {
  profile?: { savedOpportunityIds?: string[] };
}

export function useSavedJobs() {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [scopeUserId, setScopeUserId] = useState<string | null>(userId);
  const [savedJobIds, setSavedJobIds] = useState<string[]>(() =>
    validIds(safeGetLocalStorage<string[]>(savedJobsKey(userId), []))
  );

  useEffect(() => {
    const key = savedJobsKey(userId);
    setScopeUserId(userId);
    setSavedJobIds(validIds(safeGetLocalStorage<string[]>(key, [])));

    if (!userId || !isBackendApiConfigured()) return;
    let cancelled = false;

    const syncSavedJobs = async () => {
      try {
        const dashboard = await apiRequest<SavedJobsDashboard>('/api/student/dashboard');
        const serverIds = validIds(dashboard.profile?.savedOpportunityIds);
        const localIds = validIds(safeGetLocalStorage<string[]>(key, []));

        await Promise.allSettled(
          localIds
            .filter((id) => !serverIds.includes(id))
            .map((id) => apiRequest(`/api/student/opportunities/${encodeURIComponent(id)}/save`, {
              method: 'POST',
              body: JSON.stringify({ saved: true }),
            }))
        );

        if (!cancelled) setSavedJobIds([...new Set([...serverIds, ...localIds])]);
      } catch {
        // Keep account-scoped local saves usable while the API is unavailable.
      }
    };

    void syncSavedJobs();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (scopeUserId !== userId) return;
    safeSetLocalStorage(savedJobsKey(userId), savedJobIds);
  }, [savedJobIds, scopeUserId, userId]);

  const toggleSaveJob = useCallback((jobId: string) => {
    const nextSaved = !savedJobIds.includes(jobId);
    setSavedJobIds((prev) =>
      nextSaved
        ? (prev.includes(jobId) ? prev : [...prev, jobId])
        : prev.filter((id) => id !== jobId)
    );

    if (userId && isBackendApiConfigured()) {
      void apiRequest<{ opportunityId: string; saved: boolean }>(
        `/api/student/opportunities/${encodeURIComponent(jobId)}/save`,
        {
          method: 'POST',
          body: JSON.stringify({ saved: nextSaved }),
        }
      ).then((result) => {
        setSavedJobIds((prev) =>
          result.saved
            ? (prev.includes(jobId) ? prev : [...prev, jobId])
            : prev.filter((id) => id !== jobId)
        );
      }).catch(() => {
        // Local state remains available; the next account sync reconciles it.
      });
    }
  }, [savedJobIds, userId]);

  const isJobSaved = useCallback(
    (jobId: string) => savedJobIds.includes(jobId),
    [savedJobIds]
  );

  return {
    savedJobIds,
    toggleSaveJob,
    isJobSaved,
  };
}
