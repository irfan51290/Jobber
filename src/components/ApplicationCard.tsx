import { useState, useEffect } from 'react';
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

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface ApplicationCardProps {
  application: Application;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
  onAddCalendar: (application: Application) => void;
  onNotesChange?: (id: string, notes: string) => void;
}

export function ApplicationCard({ application, onStatusChange, onAddCalendar, onNotesChange }: ApplicationCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [notes, setNotes] = useState(application.notes ?? '');

  useEffect(() => {
    setNotes(application.notes ?? '');
  }, [application.notes]);

  const job = application.job;
  const statusConfig = STATUS_CONFIG[application.status];
  const nextStatus = NEXT_STATUS[application.status];
  const hasInterview = application.status === 'interview' && application.interview_at;
  const hasOffer = application.status === 'offer' && application.offer_deadline;

  const salary = job?.salary_min
    ? `$${job.salary_min.toLocaleString()}/mo`
    : null;

  return (
    <View style={[styles.card, application.status === 'offer' && styles.cardOffer, { borderLeftWidth: 3, borderLeftColor: statusConfig.color }]}>
      <TouchableOpacity onPress={() => setExpanded(!expanded)}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={2}>
              {job?.title ?? 'Unknown Role'}
            </Text>
            <Text style={styles.company}>
              {job?.company ?? 'Unknown Company'}
              {salary ? ` · ${salary}` : ''}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusConfig.bg, borderColor: statusConfig.color + '55' }]}>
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
              {formatDate(application.interview_at!)}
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
            onBlur={() => onNotesChange?.(application.id, notes)}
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
    fontSize: 16,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: 2,
    lineHeight: 21,
  },
  company: {
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.text.secondary,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderRadius: radii.pill,
    borderWidth: 1,
    marginLeft: spacing[2],
    flexShrink: 0,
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
