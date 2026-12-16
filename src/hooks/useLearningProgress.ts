import { useCallback, useEffect, useState } from 'react';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/storage';

const COMPLETED_KEY = 'pm_notes_completed_v1';
const BOOKMARKED_KEY = 'pm_notes_bookmarked_v1';
const LAST_VISITED_KEY = 'pm_notes_last_day_v1';

export function useLearningProgress() {
  const [completedDays, setCompletedDays] = useState<number[]>(() =>
    safeGetLocalStorage<number[]>(COMPLETED_KEY, [])
  );
  const [bookmarkedDays, setBookmarkedDays] = useState<number[]>(() =>
    safeGetLocalStorage<number[]>(BOOKMARKED_KEY, [])
  );
  const [lastVisitedDay, setLastVisitedDay] = useState<number | null>(() =>
    safeGetLocalStorage<number | null>(LAST_VISITED_KEY, null)
  );

  useEffect(() => {
    safeSetLocalStorage(COMPLETED_KEY, completedDays);
  }, [completedDays]);

  useEffect(() => {
    safeSetLocalStorage(BOOKMARKED_KEY, bookmarkedDays);
  }, [bookmarkedDays]);

  useEffect(() => {
    safeSetLocalStorage(LAST_VISITED_KEY, lastVisitedDay);
  }, [lastVisitedDay]);

  const toggleCompleted = useCallback((day: number) => {
    setCompletedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }, []);

  const toggleBookmark = useCallback((day: number) => {
    setBookmarkedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }, []);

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
