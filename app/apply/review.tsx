import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';
import type { TailoredResumeDiff, Job } from '../../src/types';
import { X, PaperPlaneTilt, PencilSimple } from 'phosphor-react-native';

type Tab = 'resume' | 'cover';

export default function ReviewScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [diff, setDiff] = useState<TailoredResumeDiff | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('resume');
  const [changeCount, setChangeCount] = useState(0);

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const [{ data: jobData, error: jobError }, tailorResult] = await Promise.all([
          supabase.from('jobs').select('*').eq('id', jobId).single(),
          supabase.functions.invoke('tailor-resume', { body: { jobId } }),
        ]);

        if (jobError) throw jobError;
        if (!jobData) throw new Error('Job not found');
        if (tailorResult.error) throw tailorResult.error;

        if (!cancelled) {
          setJob(jobData);
          const d = tailorResult.data?.data as TailoredResumeDiff;
          setDiff(d);
          const count = (d?.bullets?.length ?? 0) +
            (d?.summary ? 1 : 0) +
            (d?.cover_letter ? 1 : 0);
          setChangeCount(count);
        }
      } catch (err: any) {
        if (!cancelled) {
          Alert.alert('Error', err.message ?? 'Could not tailor resume');
          router.back();
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [jobId]);

  async function handleSendAndApply() {
    if (!job || !diff) return;
    setSending(true);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !data.session) throw sessionError ?? new Error('Not authenticated');
      const session = data.session;

      // Create application record
      const { data: application, error: appError } = await supabase
        .from('applications')
        .insert({
          user_id: session.user.id,
          job_id: jobId,
          status: 'applied',
        })
        .select()
        .single();

      if (appError) throw appError;

      // Branch by apply method
      if (job.apply_method === 'email') {
        const { error } = await supabase.functions.invoke('send-application', {
          body: {
            applicationId: application.id,
            jobId,
            diff,
          },
        });
        if (error) throw error;
        router.replace('/(tabs)/applied');
      } else {
        const url = job.apply_contact;
        if (!url) {
          Alert.alert('Error', 'No application URL available for this job.');
          setSending(false);
          return;
        }
        router.replace({
          pathname: '/apply/webview',
          params: {
            url,
            applicationId: application.id,
            jobTitle: job.title,
            company: job.company,
          },
        });
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not send application');
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Tailoring your resume for this role...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeButton}>
          <X size={20} color={colors.text.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Resume tailored ✨</Text>
          <Text style={styles.headerSub}>
            For: <Text style={{ color: colors.accent, fontFamily: typography.sansMedium }}>
              {job?.title} · {job?.company}
            </Text>
          </Text>
        </View>
      </View>

      {/* Changes badge */}
      <View style={styles.changesBadge}>
        <Text style={styles.changesText}>{changeCount} changes made</Text>
        <Text style={styles.changesHint}>tap to review each</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'resume' && styles.tabActive]}
          onPress={() => setActiveTab('resume')}
        >
          <Text style={[styles.tabText, activeTab === 'resume' && styles.tabTextActive]}>Resume</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'cover' && styles.tabActive]}
          onPress={() => setActiveTab('cover')}
        >
          <Text style={[styles.tabText, activeTab === 'cover' && styles.tabTextActive]}>Cover Letter</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {activeTab === 'resume' ? (
          <ResumeTab diff={diff} />
        ) : (
          <CoverLetterTab diff={diff} />
        )}

        {/* Legend */}
        <View style={styles.legend}>
          <View style={styles.legendHighlight}>
            <Text style={styles.legendHighlightText}>highlighted</Text>
          </View>
          <Text style={styles.legendText}>= AI-added or reworded for this role</Text>
        </View>
      </ScrollView>

      {/* Action buttons */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.editButton} onPress={() => Alert.alert('Coming soon', 'Resume editing will be available in a future update.')}>
          <PencilSimple size={16} color={colors.accent} />
          <Text style={styles.editButtonText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.sendButton, sending && { opacity: 0.6 }]}
          onPress={handleSendAndApply}
          disabled={sending}
        >
          {sending ? (
            <ActivityIndicator color={colors.text.onAccent} size="small" />
          ) : (
            <>
              <PaperPlaneTilt size={16} color={colors.text.onAccent} weight="fill" />
              <Text style={styles.sendButtonText}>Send & Apply</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function Highlight({ children }: { children: string }) {
  return (
    <Text style={{ backgroundColor: colors.accentLight, color: colors.accent }}>
      {children}
    </Text>
  );
}

function ResumeTab({ diff }: { diff: TailoredResumeDiff | null }) {
  if (!diff) return null;
  return (
    <View>
      {diff.summary && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Summary</Text>
          <Text style={styles.bodyText}>
            <Highlight>{diff.summary.tailored}</Highlight>
          </Text>
        </View>
      )}
      {diff.bullets && diff.bullets.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Experience</Text>
          {diff.bullets.map((b, i) => (
            <Text key={`${b.section ?? ''}-${b.index ?? i}`} style={styles.bullet}>
              •{' '}<Highlight>{b.tailored}</Highlight>
            </Text>
          ))}
        </View>
      )}
      {diff.skills_reordered && diff.skills_reordered.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Skills</Text>
          <View style={styles.skillsRow}>
            {diff.skills_reordered.slice(0, 5).map((skill) => (
              <View key={skill} style={styles.highlightTag}>
                <Text style={styles.highlightTagText}>{skill}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

function CoverLetterTab({ diff }: { diff: TailoredResumeDiff | null }) {
  if (!diff?.cover_letter) {
    return (
      <View style={styles.section}>
        <Text style={styles.bodyText}>No cover letter changes for this role.</Text>
      </View>
    );
  }
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>Cover Letter</Text>
      <Text style={styles.bodyText}>
        <Highlight>{diff.cover_letter.tailored}</Highlight>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing[5] },
  loadingText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    marginTop: spacing[3],
    textAlign: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing[3],
  },
  closeButton: { padding: spacing[1], marginTop: 2 },
  headerTitle: {
    fontFamily: typography.serif,
    fontSize: 17,
    fontStyle: 'italic',
    color: colors.text.primary,
  },
  headerSub: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.secondary,
    marginTop: 2,
  },
  changesBadge: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.accentLight,
    marginHorizontal: spacing[4],
    marginVertical: spacing[3],
    borderRadius: radii.sm,
    padding: spacing[3],
  },
  changesText: {
    fontFamily: typography.sansMedium,
    fontSize: 13,
    color: colors.accent,
  },
  changesHint: {
    fontFamily: typography.sans,
    fontSize: 11,
    color: colors.text.secondary,
  },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: spacing[4],
    marginBottom: spacing[2],
    gap: spacing[2],
  },
  tab: {
    flex: 1,
    padding: spacing[2],
    borderRadius: radii.pill,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  tabText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.text.secondary },
  tabTextActive: { color: colors.text.onAccent },
  scroll: { padding: spacing[4] },
  section: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[3],
  },
  sectionLabel: {
    fontFamily: typography.sansMedium,
    fontSize: 10,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[2],
  },
  bodyText: {
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.text.primary,
    lineHeight: 20,
  },
  bullet: {
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.text.primary,
    lineHeight: 20,
    marginBottom: spacing[1],
  },
  skillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  highlightTag: {
    backgroundColor: colors.accentLight,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
  },
  highlightTagText: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.accent,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginBottom: spacing[4],
  },
  legendHighlight: {
    backgroundColor: colors.accentLight,
    borderRadius: radii.sm,
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
  },
  legendHighlightText: {
    fontFamily: typography.sans,
    fontSize: 11,
    color: colors.accent,
  },
  legendText: {
    fontFamily: typography.sans,
    fontSize: 11,
    color: colors.text.secondary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing[3],
    padding: spacing[4],
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  editButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    padding: spacing[4],
    borderWidth: 1.5,
    borderColor: colors.accentBorder,
  },
  editButtonText: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.accent,
  },
  sendButton: {
    flex: 2,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    padding: spacing[4],
    ...shadows.card,
  },
  sendButtonText: {
    fontFamily: typography.sansBold,
    fontSize: 14,
    color: colors.text.onAccent,
  },
});
