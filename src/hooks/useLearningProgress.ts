import { useCallback, useEffect, useState } from 'react';
import { apiRequest, isBackendApiConfigured } from '../services/apiClient';
import { useAuthStore } from '../stores/useAuthStore';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/storage';

const COMPLETED_KEY = 'pm_notes_completed_v1';
const BOOKMARKED_KEY = 'pm_notes_bookmarked_v1';
const LAST_VISITED_KEY = 'pm_notes_last_day_v1';

function scopedKey(key: string, userId: string | null): string {
  return userId ? `${key}:user:${userId}` : key;
}

function validDays(days: unknown): number[] {
  if (!Array.isArray(days)) return [];
  return [...new Set(days.filter(
    (day): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 100
  ))];
}

interface StudentProgressPayload {
  profile?: {
    completedNoteDays?: number[];
    bookmarkedNoteDays?: number[];
  };
}

export function useLearningProgress() {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [scopeUserId, setScopeUserId] = useState<string | null>(userId);
  const [completedDays, setCompletedDays] = useState<number[]>(() =>
    validDays(safeGetLocalStorage<number[]>(scopedKey(COMPLETED_KEY, userId), []))
  );
  const [bookmarkedDays, setBookmarkedDays] = useState<number[]>(() =>
    validDays(safeGetLocalStorage<number[]>(scopedKey(BOOKMARKED_KEY, userId), []))
  );
  const [lastVisitedDay, setLastVisitedDay] = useState<number | null>(() =>
    safeGetLocalStorage<number | null>(scopedKey(LAST_VISITED_KEY, userId), null)
  );

  // Keep guest data separate from every signed-in account on shared devices.
  useEffect(() => {
    const completedKey = scopedKey(COMPLETED_KEY, userId);
    const bookmarkedKey = scopedKey(BOOKMARKED_KEY, userId);
    const visitedKey = scopedKey(LAST_VISITED_KEY, userId);

    setScopeUserId(userId);
    setCompletedDays(validDays(safeGetLocalStorage<number[]>(completedKey, [])));
    setBookmarkedDays(validDays(safeGetLocalStorage<number[]>(bookmarkedKey, [])));
    setLastVisitedDay(safeGetLocalStorage<number | null>(visitedKey, null));

    if (!userId || !isBackendApiConfigured()) return;

    let cancelled = false;
    const syncAccountProgress = async () => {
      try {
        const dashboard = await apiRequest<StudentProgressPayload>('/api/student/dashboard');
        const serverCompleted = validDays(dashboard.profile?.completedNoteDays);
        const serverBookmarked = validDays(dashboard.profile?.bookmarkedNoteDays);
        const localCompleted = validDays(safeGetLocalStorage<number[]>(completedKey, []));
        const localBookmarked = validDays(safeGetLocalStorage<number[]>(bookmarkedKey, []));

        // Import locally saved account progress without granting historical XP.
        await Promise.allSettled(
          localCompleted
            .filter((day) => !serverCompleted.includes(day))
            .map((day) => apiRequest(`/api/student/notes/${day}/progress`, { method: 'POST' }))
        );
        await Promise.allSettled(
          localBookmarked
            .filter((day) => !serverBookmarked.includes(day))
            .map((day) => apiRequest(`/api/student/notes/${day}/bookmark`, {
              method: 'POST',
              body: JSON.stringify({ bookmarked: true }),
            }))
        );

        if (!cancelled) {
          setCompletedDays([...new Set([...serverCompleted, ...localCompleted])].sort((a, b) => a - b));
          setBookmarkedDays([...new Set([...serverBookmarked, ...localBookmarked])].sort((a, b) => a - b));
        }
      } catch {
        // Keep the account-scoped local copy usable when the API is temporarily offline.
      }
    };

    void syncAccountProgress();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (scopeUserId !== userId) return;
    safeSetLocalStorage(scopedKey(COMPLETED_KEY, userId), completedDays);
  }, [completedDays, scopeUserId, userId]);

  useEffect(() => {
    if (scopeUserId !== userId) return;
    safeSetLocalStorage(scopedKey(BOOKMARKED_KEY, userId), bookmarkedDays);
  }, [bookmarkedDays, scopeUserId, userId]);

  useEffect(() => {
    if (scopeUserId !== userId) return;
    safeSetLocalStorage(scopedKey(LAST_VISITED_KEY, userId), lastVisitedDay);
  }, [lastVisitedDay, scopeUserId, userId]);

  const toggleCompleted = useCallback((day: number) => {
    const wasCompleted = completedDays.includes(day);
    const nextDays = wasCompleted
      ? completedDays.filter((item) => item !== day)
      : [...completedDays, day];
    setCompletedDays(nextDays);

    if (userId && isBackendApiConfigured()) {
      const request = wasCompleted
        ? apiRequest(`/api/student/notes/${day}/complete`, { method: 'DELETE' })
        : apiRequest(`/api/student/notes/${day}/complete`, { method: 'POST' });
      void request.catch(() => {
        // Local state remains available; the next account sync reconciles it.
      });
    }
  }, [completedDays, userId]);

  const toggleBookmark = useCallback((day: number) => {
    const nextBookmarked = !bookmarkedDays.includes(day);
    setBookmarkedDays((prev) =>
      nextBookmarked
        ? (prev.includes(day) ? prev : [...prev, day])
        : prev.filter((item) => item !== day)
    );

    if (userId && isBackendApiConfigured()) {
      void apiRequest<{ day: number; bookmarked: boolean }>(
        `/api/student/notes/${day}/bookmark`,
        {
          method: 'POST',
          body: JSON.stringify({ bookmarked: nextBookmarked }),
        }
      ).then((result) => {
        setBookmarkedDays((prev) =>
          result.bookmarked
            ? (prev.includes(day) ? prev : [...prev, day])
            : prev.filter((item) => item !== day)
        );
      }).catch(() => {
        // Local state remains available; the next account sync reconciles it.
      });
    }
  }, [bookmarkedDays, userId]);

  const markVisitedDay = useCallback((day: number) => {
    setLastVisitedDay(day);
  }, []);

  return {
    completedDays,
    bookmarkedDays,
    lastVisitedDay,
    toggleCompleted,
    toggleBookmark,
    markVisitedDay,
  };
}
