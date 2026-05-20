import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { JobWithScore } from '../types';

interface UseJobsResult {
  jobs: JobWithScore[];
  loading: boolean;
  error: string | null;
  removeJob: (jobId: string) => void;
  refresh: () => void;
}

export function useJobs(): UseJobsResult {
  const [jobs, setJobs] = useState<JobWithScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fnError } = await supabase.functions.invoke('match-jobs');
      if (fnError) throw fnError;
      setJobs(data?.data ?? []);
    } catch (err: any) {
      setError(err.message ?? 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const removeJob = useCallback((jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  }, []);

  return { jobs, loading, error, removeJob, refresh: fetchJobs };
}
