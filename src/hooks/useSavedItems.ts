import { useCallback, useEffect, useState } from 'react';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/storage';

const SAVED_JOBS_KEY = 'pm_saved_jobs_v1';

export function useSavedJobs() {
  const [savedJobIds, setSavedJobIds] = useState<string[]>(() =>
    safeGetLocalStorage<string[]>(SAVED_JOBS_KEY, [])
  );

  useEffect(() => {
    safeSetLocalStorage(SAVED_JOBS_KEY, savedJobIds);
  }, [savedJobIds]);

  const toggleSaveJob = useCallback((jobId: string) => {
    setSavedJobIds((prev) =>
      prev.includes(jobId)
        ? prev.filter((id) => id !== jobId)
        : [...prev, jobId]
    );
  }, []);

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
