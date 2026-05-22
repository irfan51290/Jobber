import { useState } from 'react';
import {
  ScrollView, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert,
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
  const { applications, loading, error, updateStatus, updateNotes, updateInterviewDate, updateCalendarEventId } = useApplications();
  const [filter, setFilter] = useState<Filter>('all');

  const filtered = filter === 'all'
    ? applications
    : applications.filter((a) => a.status === filter);

  const stats = {
    applied: applications.filter((a) => a.status === 'applied').length,
    interview: applications.filter((a) => a.status === 'interview').length,
    offer: applications.filter((a) => a.status === 'offer').length,
  };

  async function handleStatusChange(id: string, status: ApplicationStatus) {
    try {
      await updateStatus(id, status);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not update status');
    }
  }

  async function handleNotesChange(id: string, notes: string) {
    try {
      await updateNotes(id, notes);
    } catch {
      // Notes save failure is silent — user can retry by blurring the field again
    }
  }

  async function addToCalendar(application: Application) {
    try {
      if (!application.interview_at) return;

      const { status } = await Calendar.requestCalendarPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please allow Calendar access in Settings to add interview reminders.');
        return;
      }

      const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const defaultCal = calendars.find((c) => c.allowsModifications && c.source?.name === 'iCloud')
        ?? calendars.find((c) => c.allowsModifications);

      if (!defaultCal) {
        Alert.alert('No calendar found', 'No writable calendar found on this device.');
        return;
      }

      const interviewDate = new Date(application.interview_at);
      const endDate = new Date(interviewDate.getTime() + 60 * 60 * 1000);

      const eventId = await Calendar.createEventAsync(defaultCal.id, {
        title: `Interview: ${application.job?.title} @ ${application.job?.company}`,
        startDate: interviewDate,
        endDate,
        alarms: [
          { relativeOffset: -24 * 60 },
          { relativeOffset: -60 },
        ],
        notes: `Job application tracked in Jobber.`,
      });

      await updateInterviewDate(application.id, interviewDate.toISOString());
      await updateCalendarEventId(application.id, eventId);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not add to calendar');
    }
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
        style={styles.filterScroll}
      >
        {FILTER_TABS.map(({ key, label }) => (
          <TouchableOpacity
            key={key}
            style={[styles.filterTab, filter === key && styles.filterTabActive]}
            onPress={() => setFilter(key)}
          >
            <Text style={[styles.filterTabText, filter === key && styles.filterTabTextActive]} numberOfLines={1}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Applications list */}
      <View style={{ flex: 1 }}>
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
                onStatusChange={handleStatusChange}
                onNotesChange={handleNotesChange}
                onAddCalendar={addToCalendar}
              />
            ))}
          </ScrollView>
        )}
      </View>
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
  filterScroll: {
    flexGrow: 0,
    flexShrink: 0,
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
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.text.muted,
  },
  filterTabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  filterTabText: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.text.primary,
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
