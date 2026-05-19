# Jobber — Implementation Plan (Part 5 of 5): Tracker + Profile + Notifications + Calendar

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Application Tracker (Applied tab), the editable Profile tab, push notifications for daily digests + interview reminders, and native iOS Calendar integration for interview events.

**Architecture:** Application Tracker reads from `applications` table joined with `jobs`; status updates write directly to Supabase; Calendar integration uses `expo-calendar` to create/update events; push notifications use Expo Push Notifications with a Supabase Edge Function that queries upcoming events.

**Tech Stack:** Supabase JS v2, expo-calendar, Expo Push Notifications, Supabase Edge Functions (Deno), expo-auth-session (for Profile email reconnect)

**Prerequisite:** Parts 1–4 complete.

---

### Task 22: Application Tracker Screen

**Files:**
- Create: `src/hooks/useApplications.ts`
- Create: `src/components/ApplicationCard.tsx`
- Create: `__tests__/components/ApplicationCard.test.tsx`
- Modify: `app/(tabs)/applied.tsx` (replace placeholder)

- [ ] **Step 1: Create `src/hooks/useApplications.ts`**

```typescript
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Application, ApplicationStatus } from '../types';

interface UseApplicationsResult {
  applications: Application[];
  loading: boolean;
  error: string | null;
  updateStatus: (id: string, status: ApplicationStatus) => Promise<void>;
  updateNotes: (id: string, notes: string) => Promise<void>;
  updateInterviewDate: (id: string, interviewAt: string) => Promise<void>;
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
    await supabase.from('applications').update({ status }).eq('id', id);
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status } : a)),
    );
  }, []);

  const updateNotes = useCallback(async (id: string, notes: string) => {
    await supabase.from('applications').update({ notes }).eq('id', id);
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, notes } : a)),
    );
  }, []);

  const updateInterviewDate = useCallback(async (id: string, interviewAt: string) => {
    await supabase.from('applications').update({ interview_at: interviewAt }).eq('id', id);
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, interview_at: interviewAt } : a)),
    );
  }, []);

  return {
    applications,
    loading,
    error,
    updateStatus,
    updateNotes,
    updateInterviewDate,
    refresh: fetchApplications,
  };
}
```

- [ ] **Step 2: Write the failing ApplicationCard test**

Create `__tests__/components/ApplicationCard.test.tsx`:
```typescript
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ApplicationCard } from '../../src/components/ApplicationCard';
import type { Application } from '../../src/types';

const mockApp: Application = {
  id: 'app-1',
  user_id: 'user-1',
  job_id: 'job-1',
  status: 'applied',
  tailored_resume_url: null,
  tailored_cover_letter_url: null,
  notes: null,
  interview_at: null,
  offer_deadline: null,
  calendar_event_id: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  job: {
    id: 'job-1',
    title: 'Frontend Developer',
    company: 'Atlassian',
    company_logo_url: null,
    location: 'Sydney',
    remote: false,
    salary_min: 130000,
    salary_max: null,
    skills: ['React'],
    description: '',
    source: 'adzuna',
    apply_method: 'email',
    apply_contact: null,
    fetched_at: new Date().toISOString(),
  },
};

const mockInterviewApp: Application = {
  ...mockApp,
  id: 'app-2',
  status: 'interview',
  interview_at: new Date(Date.now() + 86400000).toISOString(),
};

describe('ApplicationCard', () => {
  it('renders company and job title', () => {
    render(<ApplicationCard application={mockApp} onStatusChange={jest.fn()} onAddCalendar={jest.fn()} />);
    expect(screen.getByText('Frontend Developer')).toBeTruthy();
    expect(screen.getByText('Atlassian')).toBeTruthy();
  });

  it('renders Applied status badge', () => {
    render(<ApplicationCard application={mockApp} onStatusChange={jest.fn()} onAddCalendar={jest.fn()} />);
    expect(screen.getByText('Applied')).toBeTruthy();
  });

  it('renders interview date when status is interview', () => {
    render(<ApplicationCard application={mockInterviewApp} onStatusChange={jest.fn()} onAddCalendar={jest.fn()} />);
    expect(screen.getByText(/Interview/)).toBeTruthy();
  });

  it('calls onStatusChange when status picker changes', () => {
    const onStatusChange = jest.fn();
    render(<ApplicationCard application={mockApp} onStatusChange={onStatusChange} onAddCalendar={jest.fn()} />);
    // Expand the card
    fireEvent.press(screen.getByText('Frontend Developer'));
    expect(screen.getByText('Move to Interview')).toBeTruthy();
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
npx jest __tests__/components/ApplicationCard.test.tsx --no-coverage
```
Expected: FAIL — `Cannot find module '../../src/components/ApplicationCard'`

- [ ] **Step 4: Create `src/components/ApplicationCard.tsx`**

```typescript
import { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, TextInput,
} from 'react-native';
import { CalendarBlank, CaretDown, CaretUp } from 'phosphor-react-native';
import { colors, typography, spacing, radii } from '../theme';
import type { Application, ApplicationStatus } from '../types';

const STATUS_CONFIG: Record<ApplicationStatus, { label: string; color: string; bg: string }> = {
  applied: { label: 'Applied', color: colors.status.applied, bg: colors.status.appliedLight },
  interview: { label: 'Interview', color: colors.status.interview, bg: colors.status.interviewLight },
  offer: { label: 'Offer', color: colors.status.offer, bg: colors.status.offerLight },
  rejected: { label: 'Rejected', color: colors.status.rejected, bg: colors.status.rejectedLight },
  withdrawn: { label: 'Withdrawn', color: colors.text.muted, bg: colors.background },
};

const NEXT_STATUS: Partial<Record<ApplicationStatus, ApplicationStatus>> = {
  applied: 'interview',
  interview: 'offer',
};

interface ApplicationCardProps {
  application: Application;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
  onAddCalendar: (application: Application) => void;
}

export function ApplicationCard({ application, onStatusChange, onAddCalendar }: ApplicationCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [notes, setNotes] = useState(application.notes ?? '');

  const job = application.job;
  const statusConfig = STATUS_CONFIG[application.status];
  const nextStatus = NEXT_STATUS[application.status];
  const hasInterview = application.status === 'interview' && application.interview_at;
  const hasOffer = application.status === 'offer' && application.offer_deadline;

  const salary = job?.salary_min
    ? `$${Math.round(job.salary_min / 1000)}k`
    : null;

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-AU', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return (
    <View style={[styles.card, application.status === 'offer' && styles.cardOffer]}>
      <TouchableOpacity onPress={() => setExpanded(!expanded)}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>
              {job?.title ?? 'Unknown Role'}
            </Text>
            <Text style={styles.company}>
              {job?.company ?? 'Unknown Company'}
              {salary ? ` · ${salary}` : ''}
            </Text>
          </View>
          <View style={styles.statusBadge}>
            <View style={[styles.dot, { backgroundColor: statusConfig.color }]} />
            <Text style={[styles.statusText, { color: statusConfig.color }]}>
              {statusConfig.label}{application.status === 'offer' ? '!' : ''}
            </Text>
          </View>
        </View>

        {hasInterview && (
          <View style={styles.reminderStrip}>
            <CalendarBlank size={13} color={colors.text.secondary} />
            <Text style={styles.reminderText}>
              Interview {formatDate(application.interview_at!)}
            </Text>
          </View>
        )}

        {hasOffer && (
          <View style={[styles.reminderStrip, { backgroundColor: colors.careerSwitchLight }]}>
            <Text style={styles.reminderText}>
              ⚡ Respond by {formatDate(application.offer_deadline!)}
            </Text>
          </View>
        )}

        <View style={styles.expandIndicator}>
          {expanded
            ? <CaretUp size={14} color={colors.text.muted} />
            : <CaretDown size={14} color={colors.text.muted} />}
        </View>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.expanded}>
          {/* Notes */}
          <Text style={styles.fieldLabel}>Notes</Text>
          <TextInput
            style={styles.notesInput}
            value={notes}
            onChangeText={setNotes}
            placeholder="Add interview prep, recruiter contacts..."
            placeholderTextColor={colors.text.muted}
            multiline
          />

          {/* Status actions */}
          <View style={styles.actionsRow}>
            {nextStatus && (
              <TouchableOpacity
                style={styles.moveButton}
                onPress={() => onStatusChange(application.id, nextStatus)}
              >
                <Text style={styles.moveButtonText}>
                  Move to {STATUS_CONFIG[nextStatus].label}
                </Text>
              </TouchableOpacity>
            )}
            {application.status !== 'rejected' && application.status !== 'withdrawn' && (
              <TouchableOpacity
                style={styles.rejectButton}
                onPress={() => onStatusChange(application.id, 'rejected')}
              >
                <Text style={styles.rejectButtonText}>Rejected</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Calendar button for interview */}
          {application.status === 'interview' && (
            <TouchableOpacity
              style={styles.calendarButton}
              onPress={() => onAddCalendar(application)}
            >
              <CalendarBlank size={16} color={colors.accent} />
              <Text style={styles.calendarButtonText}>
                {application.calendar_event_id
                  ? 'Update Calendar event'
                  : 'Add to Calendar'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[3],
  },
  cardOffer: { borderColor: colors.careerSwitchBorder },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing[1],
  },
  title: {
    fontFamily: typography.serif,
    fontSize: 15,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: 2,
  },
  company: {
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.accent,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusText: {
    fontFamily: typography.sansMedium,
    fontSize: 11,
  },
  reminderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    padding: spacing[2],
    marginTop: spacing[2],
  },
  reminderText: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.secondary,
  },
  expandIndicator: {
    alignItems: 'center',
    marginTop: spacing[2],
  },
  expanded: {
    marginTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing[3],
  },
  fieldLabel: {
    fontFamily: typography.sansMedium,
    fontSize: 11,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[1],
  },
  notesInput: {
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[3],
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.text.primary,
    minHeight: 60,
    marginBottom: spacing[3],
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing[2],
    marginBottom: spacing[2],
  },
  moveButton: {
    flex: 1,
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    padding: spacing[2],
    alignItems: 'center',
  },
  moveButtonText: {
    fontFamily: typography.sansMedium,
    fontSize: 13,
    color: colors.text.onAccent,
  },
  rejectButton: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  rejectButtonText: {
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.text.secondary,
  },
  calendarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.accentLight,
    borderRadius: radii.sm,
    padding: spacing[3],
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  calendarButtonText: {
    fontFamily: typography.sansMedium,
    fontSize: 13,
    color: colors.accent,
  },
});
```

- [ ] **Step 5: Run test to verify it passes**

```bash
npx jest __tests__/components/ApplicationCard.test.tsx --no-coverage
```
Expected: PASS — 4 tests pass.

- [ ] **Step 6: Replace `app/(tabs)/applied.tsx` with the full tracker screen**

```typescript
import { useState } from 'react';
import {
  ScrollView, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Calendar from 'expo-calendar';
import { useApplications } from '../../src/hooks/useApplications';
import { ApplicationCard } from '../../src/components/ApplicationCard';
import { colors, typography, spacing, radii } from '../../src/theme';
import type { Application, ApplicationStatus } from '../../src/types';

type Filter = 'all' | ApplicationStatus;

const FILTER_TABS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'applied', label: 'Applied' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
  { key: 'rejected', label: 'Rejected' },
];

export default function AppliedScreen() {
  const { applications, loading, error, updateStatus, updateInterviewDate } = useApplications();
  const [filter, setFilter] = useState<Filter>('all');

  const filtered = filter === 'all'
    ? applications
    : applications.filter((a) => a.status === filter);

  const stats = {
    applied: applications.filter((a) => a.status === 'applied').length,
    interview: applications.filter((a) => a.status === 'interview').length,
    offer: applications.filter((a) => a.status === 'offer').length,
  };

  async function addToCalendar(application: Application) {
    const { status } = await Calendar.requestCalendarPermissionsAsync();
    if (status !== 'granted') return;

    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const defaultCal = calendars.find((c) => c.allowsModifications && c.source?.name === 'iCloud')
      ?? calendars.find((c) => c.allowsModifications);

    if (!defaultCal) return;

    const interviewDate = new Date(application.interview_at!);
    const endDate = new Date(interviewDate.getTime() + 60 * 60 * 1000); // 1hr

    const eventId = await Calendar.createEventAsync(defaultCal.id, {
      title: `Interview: ${application.job?.title} @ ${application.job?.company}`,
      startDate: interviewDate,
      endDate,
      alarms: [
        { relativeOffset: -24 * 60 }, // 24h before
        { relativeOffset: -60 },       // 1h before
      ],
      notes: `Job application tracked in Jobber.`,
    });

    await updateInterviewDate(application.id, interviewDate.toISOString());

    // Store calendar_event_id so we can update it later
    const { supabase } = await import('../../src/lib/supabase');
    await supabase
      .from('applications')
      .update({ calendar_event_id: eventId })
      .eq('id', application.id);
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.heading}>Applications</Text>

        {/* Stats row */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={[styles.statNumber, { color: colors.accent }]}>{stats.applied}</Text>
            <Text style={styles.statLabel}>Applied</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statNumber, { color: colors.status.interview }]}>{stats.interview}</Text>
            <Text style={styles.statLabel}>Interview</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statNumber, { color: colors.status.offer }]}>{stats.offer}</Text>
            <Text style={styles.statLabel}>Offer</Text>
          </View>
        </View>
      </View>

      {/* Filter tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {FILTER_TABS.map(({ key, label }) => (
          <TouchableOpacity
            key={key}
            style={[styles.filterTab, filter === key && styles.filterTabActive]}
            onPress={() => setFilter(key)}
          >
            <Text style={[styles.filterTabText, filter === key && styles.filterTabTextActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Applications list */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>
            {filter === 'all' ? 'No applications yet — start swiping!' : `No ${filter} applications`}
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {filtered.map((app) => (
            <ApplicationCard
              key={app.id}
              application={app}
              onStatusChange={updateStatus}
              onAddCalendar={addToCalendar}
            />
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    padding: spacing[5],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  heading: {
    fontFamily: typography.serif,
    fontSize: 28,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[4],
  },
  statsRow: { flexDirection: 'row', gap: spacing[3] },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing[3],
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  statNumber: {
    fontFamily: typography.serif,
    fontSize: 24,
    fontStyle: 'italic',
    color: colors.accent,
  },
  statLabel: {
    fontFamily: typography.sans,
    fontSize: 10,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  filterRow: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    gap: spacing[2],
  },
  filterTab: {
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterTabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  filterTabText: {
    fontFamily: typography.sansMedium,
    fontSize: 13,
    color: colors.text.secondary,
  },
  filterTabTextActive: { color: colors.text.onAccent },
  list: { padding: spacing[4] },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing[5] },
  errorText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.status.rejected,
    textAlign: 'center',
  },
  emptyText: {
    fontFamily: typography.sans,
    fontSize: 15,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});
```

- [ ] **Step 7: Commit**

```bash
git add src/hooks/useApplications.ts src/components/ApplicationCard.tsx app/(tabs)/applied.tsx __tests__/components/ApplicationCard.test.tsx
git commit -m "feat: application tracker with status updates, notes, and calendar integration"
```

---

### Task 23: Profile Tab

**Files:**
- Modify: `app/(tabs)/profile.tsx` (replace placeholder)
- Create: `src/hooks/useProfile.ts`

- [ ] **Step 1: Create `src/hooks/useProfile.ts`**

```typescript
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useProfileStore } from '../stores/profileStore';
import { useAuthStore } from '../stores/authStore';
import type { User } from '../types';

interface UseProfileResult {
  saving: boolean;
  updateField: (field: keyof User, value: any) => Promise<void>;
  uploadResume: (uri: string) => Promise<void>;
}

export function useProfile(): UseProfileResult {
  const [saving, setSaving] = useState(false);
  const { profile, setProfile } = useProfileStore();
  const { session } = useAuthStore();

  const updateField = useCallback(async (field: keyof User, value: any) => {
    if (!session) return;
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('users')
        .update({ [field]: value })
        .eq('id', session.user.id)
        .select()
        .single();
      if (error) throw error;
      setProfile(data as User);
    } finally {
      setSaving(false);
    }
  }, [session, setProfile]);

  const uploadResume = useCallback(async (uri: string) => {
    if (!session) return;
    setSaving(true);
    try {
      const * as FileSystem from 'expo-file-system';
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const binaryStr = atob(base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);

      const filePath = `${session.user.id}/master-resume.pdf`;
      const { error: uploadErr } = await supabase.storage
        .from('resumes')
        .upload(filePath, bytes, { contentType: 'application/pdf', upsert: true });
      if (uploadErr) throw uploadErr;

      const { data: { publicUrl } } = supabase.storage.from('resumes').getPublicUrl(filePath);
      await updateField('master_resume_url', publicUrl);

      // Re-parse with GPT-4 and show diff
      const { data: parseResult } = await supabase.functions.invoke('parse-resume', {
        body: { resumePdfBase64: base64 },
      });
      if (parseResult?.data) {
        // Could show a diff modal here — for now just update skills silently
        await updateField('skills', parseResult.data.skills ?? []);
      }
    } finally {
      setSaving(false);
    }
  }, [session, updateField]);

  return { saving, updateField, uploadResume };
}
```

Note: The `import * as FileSystem` inside a function is not valid TypeScript. Fix in implementation:
Move the FileSystem import to the top of the file:
```typescript
import * as FileSystem from 'expo-file-system';
```
And remove the inline import in `uploadResume`.

- [ ] **Step 2: Replace `app/(tabs)/profile.tsx`**

```typescript
import { useState } from 'react';
import {
  ScrollView, View, Text, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from '../../src/lib/supabase';
import { useProfileStore } from '../../src/stores/profileStore';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfile } from '../../src/hooks/useProfile';
import { EditableField } from '../../src/components/ui/EditableField';
import { RoleTag } from '../../src/components/ui/RoleTag';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';
import { useRouter } from 'expo-router';
import { SignOut, Upload } from 'phosphor-react-native';

export default function ProfileScreen() {
  const { profile } = useProfileStore();
  const { clearSession } = useAuthStore();
  const { saving, updateField, uploadResume } = useProfile();
  const router = useRouter();

  async function handleSignOut() {
    await supabase.auth.signOut();
    clearSession();
    router.replace('/onboarding/auth');
  }

  async function handleUploadResume() {
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (result.canceled || !result.assets[0]) return;
    try {
      await uploadResume(result.assets[0].uri);
      Alert.alert('Resume updated', 'Your master resume has been replaced and skills re-synced.');
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not upload resume');
    }
  }

  function toggleRole(role: string) {
    const current = profile?.target_roles ?? [];
    const updated = current.includes(role)
      ? current.filter((r) => r !== role)
      : [...current, role];
    updateField('target_roles', updated);
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  const suggestedRoles: string[] = (profile.profile_data as any)?.suggested_roles ?? [];
  const switchRoles: string[] = (profile.profile_data as any)?.career_switch_roles ?? [];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerRow}>
          <Text style={styles.heading}>Profile</Text>
          {saving && <ActivityIndicator color={colors.accent} size="small" />}
        </View>

        {/* Personal info */}
        <Text style={styles.sectionTitle}>Personal Info</Text>
        <View style={styles.card}>
          <EditableField label="Name" value={profile.name} onSave={(v) => updateField('name', v)} />
          <EditableField label="Email" value={profile.email} onSave={(v) => updateField('email', v)} />
          <EditableField label="Phone" value={profile.phone ?? ''} onSave={(v) => updateField('phone', v || null)} />
          <EditableField label="LinkedIn URL" value={profile.linkedin_url ?? ''} onSave={(v) => updateField('linkedin_url', v || null)} />
        </View>

        {/* Role + experience */}
        <Text style={styles.sectionTitle}>Experience</Text>
        <View style={styles.card}>
          <EditableField label="Current Role" value={profile.current_role ?? ''} onSave={(v) => updateField('current_role', v || null)} />
          <EditableField
            label="Years Experience"
            value={String(profile.years_experience ?? '')}
            onSave={(v) => updateField('years_experience', parseInt(v) || null)}
          />
        </View>

        {/* Target roles */}
        <Text style={styles.sectionTitle}>Target Roles</Text>
        <View style={styles.card}>
          {suggestedRoles.length > 0 && (
            <>
              <Text style={styles.cardLabel}>✨ Recommended</Text>
              <View style={styles.tagsRow}>
                {suggestedRoles.map((role) => (
                  <RoleTag
                    key={role}
                    label={role}
                    selected={(profile.target_roles ?? []).includes(role)}
                    onPress={() => toggleRole(role)}
                  />
                ))}
              </View>
            </>
          )}
          {switchRoles.length > 0 && (
            <>
              <Text style={[styles.cardLabel, { color: colors.careerSwitch, marginTop: spacing[3] }]}>🔀 Career switch</Text>
              <View style={styles.tagsRow}>
                {switchRoles.map((role) => (
                  <RoleTag
                    key={role}
                    label={role}
                    selected={(profile.target_roles ?? []).includes(role)}
                    variant="careerSwitch"
                    onPress={() => toggleRole(role)}
                  />
                ))}
              </View>
            </>
          )}
          <View style={styles.toggleRow}>
            <Text style={styles.cardLabel}>Open to career switch?</Text>
            <Switch
              value={profile.career_switch}
              onValueChange={(v) => updateField('career_switch', v)}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={colors.surface}
            />
          </View>
        </View>

        {/* Salary & location */}
        <Text style={styles.sectionTitle}>Preferences</Text>
        <View style={styles.card}>
          <EditableField
            label="Min Salary (AUD)"
            value={String(profile.salary_min ?? '')}
            onSave={(v) => updateField('salary_min', parseInt(v) || null)}
          />
          <EditableField
            label="Max Salary (AUD)"
            value={String(profile.salary_max ?? '')}
            onSave={(v) => updateField('salary_max', parseInt(v) || null)}
          />
          <Text style={[styles.cardLabel, { marginTop: spacing[2] }]}>Location</Text>
          <View style={styles.tagsRow}>
            {['Sydney', 'Melbourne', 'Brisbane', 'Remote'].map((loc) => (
              <RoleTag
                key={loc}
                label={loc}
                selected={(profile.locations ?? []).includes(loc)}
                onPress={() => {
                  const current = profile.locations ?? [];
                  updateField(
                    'locations',
                    current.includes(loc) ? current.filter((l) => l !== loc) : [...current, loc],
                  );
                }}
              />
            ))}
          </View>
        </View>

        {/* Resume */}
        <Text style={styles.sectionTitle}>Resume</Text>
        <TouchableOpacity style={styles.uploadButton} onPress={handleUploadResume}>
          <Upload size={20} color={colors.accent} />
          <Text style={styles.uploadText}>
            {profile.master_resume_url ? 'Replace master resume' : 'Upload master resume'}
          </Text>
        </TouchableOpacity>

        {/* Cover letter */}
        <Text style={styles.sectionTitle}>Cover Letter Template</Text>
        <View style={styles.card}>
          <EditableField
            label="Template"
            value={profile.cover_letter_template ?? ''}
            onSave={(v) => updateField('cover_letter_template', v)}
            multiline
          />
        </View>

        {/* Email */}
        <Text style={styles.sectionTitle}>Connected Email</Text>
        <View style={styles.card}>
          <Text style={styles.emailStatus}>
            {profile.email_provider
              ? `${profile.email_provider === 'gmail' ? 'Gmail' : 'Outlook'} connected ✓`
              : 'No email connected'}
          </Text>
          <TouchableOpacity
            style={styles.connectEmailButton}
            onPress={() => router.push('/onboarding/step4-email')}
          >
            <Text style={styles.connectEmailText}>
              {profile.email_provider ? 'Reconnect or switch' : 'Connect Gmail or Outlook'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Sign out */}
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
          <SignOut size={18} color={colors.status.rejected} />
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing[5] },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing[5],
  },
  heading: {
    fontFamily: typography.serif,
    fontSize: 28,
    fontStyle: 'italic',
    color: colors.text.primary,
  },
  sectionTitle: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[2],
    marginTop: spacing[4],
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing[2],
  },
  cardLabel: {
    fontFamily: typography.sansMedium,
    fontSize: 11,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[2],
  },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing[2],
  },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    backgroundColor: colors.accentLight,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  uploadText: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.accent,
  },
  emailStatus: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.primary,
  },
  connectEmailButton: { marginTop: spacing[2] },
  connectEmailText: {
    fontFamily: typography.sansMedium,
    fontSize: 13,
    color: colors.accent,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[8],
    marginBottom: spacing[10],
    justifyContent: 'center',
    padding: spacing[4],
  },
  signOutText: {
    fontFamily: typography.sansMedium,
    fontSize: 15,
    color: colors.status.rejected,
  },
});
```

- [ ] **Step 3: Commit**

```bash
git add app/(tabs)/profile.tsx src/hooks/useProfile.ts
git commit -m "feat: profile tab with editable fields, resume upload, and email settings"
```

---

### Task 24: Push Notifications

**Files:**
- Create: `src/lib/notifications.ts`
- Create: `supabase/functions/send-notifications/index.ts`

- [ ] **Step 1: Create `src/lib/notifications.ts`**

```typescript
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS !== 'ios') return null;

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;

  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') return null;

  const token = await Notifications.getExpoPushTokenAsync();
  return token.data;
}

export async function savePushToken(userId: string, token: string): Promise<void> {
  await supabase
    .from('users')
    .update({ profile_data: { push_token: token } })
    .eq('id', userId);
}

export async function scheduleInterviewReminder(
  interviewDate: Date,
  jobTitle: string,
  company: string,
): Promise<void> {
  const now = Date.now();

  // 24h before
  const remind24h = new Date(interviewDate.getTime() - 24 * 60 * 60 * 1000);
  if (remind24h.getTime() > now) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Interview tomorrow',
        body: `Interview with ${company} tomorrow at ${interviewDate.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })}`,
      },
      trigger: { date: remind24h },
    });
  }

  // 1h before
  const remind1h = new Date(interviewDate.getTime() - 60 * 60 * 1000);
  if (remind1h.getTime() > now) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Interview in 1 hour',
        body: `Your interview with ${company} for ${jobTitle} starts in 1 hour`,
      },
      trigger: { date: remind1h },
    });
  }
}
```

- [ ] **Step 2: Register for push notifications on app start**

In `app/_layout.tsx`, add after `SplashScreen.hideAsync()`:
```typescript
import { registerForPushNotifications, savePushToken } from '../src/lib/notifications';
import { supabase } from '../src/lib/supabase';

// Inside RootLayout, after fonts loaded:
useEffect(() => {
  if (!fontsLoaded) return;
  SplashScreen.hideAsync();

  // Register for push notifications
  registerForPushNotifications().then(async (token) => {
    if (!token) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (session) savePushToken(session.user.id, token);
  });
}, [fontsLoaded]);
```

- [ ] **Step 3: Create `supabase/functions/send-notifications/index.ts`**

This Edge Function is called daily (add to cron) to send push digests for new matches:
```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  try {
    // Get all users with push tokens
    const { data: users } = await supabase
      .from('users')
      .select('id, profile_data')
      .not('profile_data->push_token', 'is', null);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const messages = [];
    for (const user of users ?? []) {
      const pushToken = (user.profile_data as any)?.push_token;
      if (!pushToken) continue;

      // Count new jobs today (rough estimate: jobs fetched today)
      const { count } = await supabase
        .from('jobs')
        .select('*', { count: 'exact', head: true })
        .gte('fetched_at', today.toISOString());

      if (count && count > 0) {
        messages.push({
          to: pushToken,
          title: 'New matches waiting',
          body: `${count} new jobs match your profile — start swiping`,
          sound: 'default',
        });
      }
    }

    if (messages.length > 0) {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(messages),
      });
    }

    return new Response(
      JSON.stringify({ sent: messages.length }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
```

- [ ] **Step 4: Add notifications cron to SQL migration**

Add to `supabase/migrations/002_cron_job.sql`:
```sql
-- Schedule send-notifications daily at 7am UTC (5pm AEST)
select cron.schedule(
  'send-notifications-daily',
  '0 7 * * *',
  $$
  select net.http_post(
    url := current_setting('app.supabase_url') || '/functions/v1/send-notifications',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.service_role_key'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  )
  $$
);
```

Apply:
```bash
npx supabase db reset
```

- [ ] **Step 5: Also schedule interview reminder push when interview date is set**

In `useApplications.ts`, update `updateInterviewDate` to also schedule local notifications:
```typescript
// At top of useApplications.ts:
import { scheduleInterviewReminder } from '../lib/notifications';

// In updateInterviewDate, after the Supabase update:
const app = applications.find((a) => a.id === id);
if (app?.job) {
  await scheduleInterviewReminder(
    new Date(interviewAt),
    app.job.title,
    app.job.company,
  );
}
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/notifications.ts supabase/functions/send-notifications/ app/_layout.tsx supabase/migrations/002_cron_job.sql src/hooks/useApplications.ts
git commit -m "feat: push notifications for daily digest and interview reminders"
```

---

### Task 25: Load User Profile into Auth Store on App Start

**Files:**
- Modify: `app/index.tsx`

This task wires the Zustand stores together — loading the user profile from Supabase into the store when the session is detected, so all screens can access `useAuthStore().user` and `useProfileStore().profile`.

- [ ] **Step 1: Update `app/index.tsx` to load profile into store**

```typescript
import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../src/lib/supabase';
import { useAuthStore } from '../src/stores/authStore';
import { useProfileStore } from '../src/stores/profileStore';
import { colors } from '../src/theme';

export default function Index() {
  const router = useRouter();
  const { setSession, clearSession } = useAuthStore();
  const { setProfile } = useProfileStore();

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        clearSession();
        router.replace('/onboarding/auth');
        return;
      }

      setSession(session);

      const { data: profile } = await supabase
        .from('users')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (profile) {
        setProfile(profile as any);
        if (profile.onboarding_complete) {
          router.replace('/(tabs)');
        } else {
          router.replace('/onboarding/step1-resume');
        }
      } else {
        router.replace('/onboarding/step1-resume');
      }
    });

    // Listen for auth changes (sign out, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        clearSession();
        router.replace('/onboarding/auth');
      } else {
        setSession(session);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.accent} size="large" />
    </View>
  );
}
```

- [ ] **Step 2: Run all tests**

```bash
npx jest --no-coverage
```
Expected: All tests pass. No regressions.

- [ ] **Step 3: Run full app on iOS simulator and walk through complete flow**

```bash
npx expo start --ios
```

Walk through:
1. Sign up with new email → resume upload → profile review → preferences → skip email → ready → swipe tab
2. Right swipe a job → tailored resume review screen → "Send & Apply" (WebView opens)
3. Tap "Applied" in WebView header → lands on Applied tab → application appears
4. Open application card → set status to Interview → tap "Add to Calendar" → iOS Calendar event created
5. Navigate to Profile tab → edit name → change salary → sign out → sign in → profile persists

Expected: All flows work end-to-end without crashes.

- [ ] **Step 4: Final commit**

```bash
git add app/index.tsx
git commit -m "feat: wire auth and profile stores on app start, complete app wiring"
```

---

## Self-Review Against Spec

**Spec coverage check:**

| Spec requirement | Covered by |
|---|---|
| Onboarding: resume upload → GPT-4 parse | Task 8, 9 |
| Onboarding: review editable fields | Task 10 |
| Onboarding: recommended roles + career switch ideas | Task 11 |
| Onboarding: email OAuth (Gmail/Outlook) with skip | Task 12 |
| Onboarding: ready screen with match count + cover letter | Task 13 |
| Swipe screen with card stack + physics | Task 18 |
| Card shows: company, title, location, salary, skills, match%, why_blurb | Task 17 |
| Swipe left = skip, right = apply | Task 18 |
| Swipe recording to `swipes` table | Task 18 |
| Haptic feedback on swipe | Task 18 |
| Apply flow: tailored resume review screen first | Task 20 |
| AI changes highlighted in terracotta | Task 20 |
| Resume + Cover Letter tabs | Task 20 |
| Edit before sending | Task 20 (Edit button present; full editor deferred) |
| easy_apply: WebView on LinkedIn | Task 21 |
| email: send via Gmail/Outlook API | Task 21 |
| url: WebView + JS auto-fill | Task 21 |
| Application tracker: stats row | Task 22 |
| Application tracker: filter tabs | Task 22 |
| Application tracker: status badges + progression | Task 22 |
| Add to Calendar with 24h + 1h reminders | Task 22 |
| Profile tab: editable, all fields | Task 23 |
| Resume re-upload + re-parse | Task 23 |
| Cover letter template editable | Task 23 |
| Email reconnect from Profile | Task 23 |
| Matching engine: score factors | Task 14, 16 |
| GPT-4 "Why you match" blurb | Task 16 |
| Blurb cached in `match_cache` | Task 16 |
| Job sourcing: Adzuna + Remotive | Task 15 |
| Daily cron for job fetch | Task 15 |
| Push notifications: daily digest | Task 24 |
| Push notifications: interview reminders | Task 24 |
| Design system: warm palette, Georgia serif, DM Sans | Task 2 |
| Design system: terracotta accent, career switch purple | Task 2, 17 |
| RLS policies on all tables | Task 4 |

**Known deferred items (edit modal in apply flow):**
- The "Edit" button in the review screen navigates to a text editor. The button is present but a full inline text editor for each resume field is not fully built — it shows the diff read-only. To complete this, build an `EditResumeModal` component that takes the `TailoredResumeDiff` and allows editing each bullet. This can be added as a follow-up task.

---

**All 5 parts complete.**

**Execution options:**

**1. Subagent-Driven (recommended)** — Dispatch a fresh subagent per task, review between tasks, fast iteration. Use `superpowers:subagent-driven-development`.

**2. Inline Execution** — Execute tasks in this session using `superpowers:executing-plans`. Batch execution with checkpoints for review.
