import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { useProfileStore } from '../../src/stores/profileStore';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';

export default function Step5Ready() {
  const [saving, setSaving] = useState(false);
  const [jobCount, setJobCount] = useState<number | null>(null);
  const { draft, clearDraft, setProfile } = useProfileStore();
  const router = useRouter();

  useEffect(() => {
    supabase.from('jobs').select('*', { count: 'exact', head: true }).then(({ count }) => {
      setJobCount(count ?? 0);
    });
  }, []);

  async function handleStart() {
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

      const profileUpdate = {
        name: draft?.name ?? '',
        email: draft?.email ?? session.user.email ?? '',
        phone: draft?.phone ?? null,
        linkedin_url: draft?.linkedin_url ?? null,
        current_role: draft?.current_role ?? null,
        years_experience: draft?.years_experience ?? null,
        skills: draft?.skills ?? [],
        target_roles: draft?.target_roles ?? [],
        career_switch: draft?.career_switch ?? false,
        salary_min: draft?.salary_min ?? null,
        salary_max: draft?.salary_max ?? null,
        locations: draft?.locations ?? [],
        master_resume_url: draft?.master_resume_url ?? null,
        cover_letter_template: draft?.cover_letter_template ?? null,
        email_provider: draft?.email_provider ?? null,
        email_oauth_token: draft?.email_oauth_token ?? null,
        profile_data: draft?.profile_data ?? null,
        onboarding_complete: true,
      };

      const { data, error } = await supabase
        .from('users')
        .update(profileUpdate)
        .eq('id', session.user.id)
        .select()
        .single();

      if (error) throw error;

      setProfile(data as any);
      clearDraft();
      router.replace('/(tabs)' as any);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not save profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.emoji}>🎉</Text>
        <Text style={styles.heading}>You're all set,{'\n'}{draft?.name?.split(' ')[0] ?? 'there'}</Text>

        <Text style={styles.matchCount}>
          We've found{' '}
          <Text style={styles.matchHighlight}>
            {jobCount !== null ? `${jobCount} jobs` : '…'}
          </Text>{' '}
          that match your profile
        </Text>

        {draft?.cover_letter_template && (
          <View style={styles.coverLetterCard}>
            <Text style={styles.coverLetterLabel}>Cover letter template</Text>
            <Text style={styles.coverLetterText} numberOfLines={4}>
              {draft.cover_letter_template}
            </Text>
            <Text style={styles.editHint}>Editable anytime in Profile →</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.button, saving && { opacity: 0.6 }]}
          onPress={handleStart}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color={colors.text.onAccent} />
          ) : (
            <Text style={styles.buttonText}>Start swiping →</Text>
          )}
        </TouchableOpacity>

        <Text style={styles.step}>Step 5 of 5</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing[5] },
  emoji: { fontSize: 52, textAlign: 'center', marginBottom: spacing[4] },
  heading: {
    fontFamily: typography.serif,
    fontSize: 30,
    fontStyle: 'italic',
    color: colors.text.primary,
    textAlign: 'center',
    lineHeight: 38,
    marginBottom: spacing[3],
  },
  matchCount: {
    fontFamily: typography.sans,
    fontSize: 15,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing[6],
    lineHeight: 22,
  },
  matchHighlight: {
    color: colors.accent,
    fontFamily: typography.sansBold,
  },
  coverLetterCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[6],
    ...shadows.card,
  },
  coverLetterLabel: {
    fontFamily: typography.sansMedium,
    fontSize: 11,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[2],
  },
  coverLetterText: {
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.text.primary,
    lineHeight: 20,
    marginBottom: spacing[2],
  },
  editHint: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.accent,
    textAlign: 'right',
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    padding: spacing[4],
    alignItems: 'center',
    marginBottom: spacing[3],
    ...shadows.card,
  },
  buttonText: {
    fontFamily: typography.sansBold,
    fontSize: 16,
    color: colors.text.onAccent,
  },
  step: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
    textAlign: 'center',
  },
});
