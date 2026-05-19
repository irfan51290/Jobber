import { ScrollView, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useProfileStore } from '../../src/stores/profileStore';
import { EditableField } from '../../src/components/ui/EditableField';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';

export default function Step2Review() {
  const { draft, mergeDraft } = useProfileStore();
  const router = useRouter();

  if (!draft) {
    router.replace('/onboarding/step1-resume' as any);
    return null;
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.heading}>We found this</Text>
        <Text style={styles.subtitle}>Tap any field to edit ✏️</Text>

        <View style={styles.card}>
          <EditableField
            label="Name"
            value={draft.name ?? ''}
            onSave={(v) => mergeDraft({ name: v })}
          />
          <EditableField
            label="Email"
            value={draft.email ?? ''}
            onSave={(v) => mergeDraft({ email: v })}
          />
          <EditableField
            label="Phone"
            value={draft.phone ?? ''}
            onSave={(v) => mergeDraft({ phone: v || null })}
          />
          <EditableField
            label="LinkedIn URL"
            value={draft.linkedin_url ?? ''}
            onSave={(v) => mergeDraft({ linkedin_url: v || null })}
          />
          <EditableField
            label="Current Role"
            value={draft.current_role ?? ''}
            onSave={(v) => mergeDraft({ current_role: v || null })}
          />
          <EditableField
            label="Years of Experience"
            value={String(draft.years_experience ?? '')}
            onSave={(v) => mergeDraft({ years_experience: parseInt(v) || null })}
          />

          <View style={styles.skillsSection}>
            <Text style={styles.fieldLabel}>Skills detected</Text>
            <View style={styles.tagsRow}>
              {(draft.skills ?? []).map((skill) => (
                <View key={skill} style={styles.tag}>
                  <Text style={styles.tagText}>{skill}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={styles.button}
          onPress={() => router.push('/onboarding/step3-preferences')}
        >
          <Text style={styles.buttonText}>Looks good →</Text>
        </TouchableOpacity>
        <Text style={styles.step}>Step 2 of 5</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing[5] },
  heading: {
    fontFamily: typography.serif,
    fontSize: 26,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[1],
  },
  subtitle: {
    fontFamily: typography.sans,
    fontSize: 13,
    color: colors.accent,
    marginBottom: spacing[5],
  },
  card: {
    backgroundColor: colors.background,
    borderRadius: radii.lg,
    gap: spacing[2],
    marginBottom: spacing[6],
  },
  skillsSection: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    padding: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
  },
  fieldLabel: {
    fontFamily: typography.sansMedium,
    fontSize: 10,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[2],
  },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  tag: {
    backgroundColor: colors.accentLight,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
  },
  tagText: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.accent,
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
    fontSize: 15,
    color: colors.text.onAccent,
  },
  step: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
    textAlign: 'center',
  },
});
