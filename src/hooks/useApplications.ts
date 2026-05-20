import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Application, ApplicationStatus } from '../types';
import { scheduleInterviewReminder } from '../lib/notifications';

interface UseApplicationsResult {
  applications: Application[];
  loading: boolean;
  error: string | null;
  updateStatus: (id: string, status: ApplicationStatus) => Promise<void>;
  updateNotes: (id: string, notes: string) => Promise<void>;
  updateInterviewDate: (id: string, interviewAt: string) => Promise<void>;
  updateCalendarEventId: (id: string, calendarEventId: string) => Promise<void>;
  refresh: () => void;
}

export function useApplications(): UseApplicationsResult {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

      const { data, error: fetchError } = await supabase
        .from('applications')
        .select('*, job:jobs(*)')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      setApplications(data as Application[]);
    } catch (err: any) {
      setError(err.message ?? 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const updateStatus = useCallback(async (id: string, status: ApplicationStatus) => {
    const { error: updateError } = await supabase.from('applications').update({ status }).eq('id', id);
    if (updateError) throw updateError;
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status } : a)),
    );
  }, []);

  const updateNotes = useCallback(async (id: string, notes: string) => {
    const { error: updateError } = await supabase.from('applications').update({ notes }).eq('id', id);
    if (updateError) throw updateError;
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, notes } : a)),
    );
  }, []);

  const updateInterviewDate = useCallback(async (id: string, interviewAt: string) => {
    const { error: updateError } = await supabase.from('applications').update({ interview_at: interviewAt }).eq('id', id);
    if (updateError) throw updateError;
    setApplications((prev) => {
      // Schedule local notification reminders for the interview
      const app = prev.find((a) => a.id === id);
      if (app?.job) {
        scheduleInterviewReminder(
          new Date(interviewAt),
          app.job.title,
          app.job.company,
        ).catch(() => {
          // Notification scheduling is best-effort — don't fail the update
        });
      }
      return prev.map((a) => (a.id === id ? { ...a, interview_at: interviewAt } : a));
    });
  }, []);

  const updateCalendarEventId = useCallback(async (id: string, calendarEventId: string) => {
    const { error: updateError } = await supabase.from('applications').update({ calendar_event_id: calendarEventId }).eq('id', id);
    if (updateError) throw updateError;
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, calendar_event_id: calendarEventId } : a)),
    );
  }, []);

  return {
    applications,
    loading,
    error,
    updateStatus,
    updateNotes,
    updateInterviewDate,
    updateCalendarEventId,
    refresh: fetchApplications,
  };
}
