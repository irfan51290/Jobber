import { useState } from 'react';
import {
  ScrollView, View, Text, TextInput, TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useProfileStore } from '../../src/stores/profileStore';
import { RoleTag } from '../../src/components/ui/RoleTag';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';
import { Plus } from 'phosphor-react-native';

export default function Step3Preferences() {
  const { draft, mergeDraft } = useProfileStore();
  const router = useRouter();

  const suggestedRoles: string[] = (draft?.profile_data as any)?.suggested_roles ?? [];
  const switchRoles: string[] = (draft?.profile_data as any)?.career_switch_roles ?? [];

  const [selectedRoles, setSelectedRoles] = useState<string[]>(
    draft?.target_roles ?? suggestedRoles.slice(0, 1),
  );
  const [careerSwitch, setCareerSwitch] = useState(draft?.career_switch ?? false);
  const [salaryMin, setSalaryMin] = useState(String(draft?.salary_min ?? 4000));
  const [salaryMax, setSalaryMax] = useState(String(draft?.salary_max ?? 8000));
  const [locations, setLocations] = useState<string[]>(draft?.locations ?? ['Singapore']);
  const [customRole, setCustomRole] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);
  const [allRoles, setAllRoles] = useState<string[]>(suggestedRoles);

  function toggleRole(role: string) {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  }

  function addCustomRole() {
    if (!customRole.trim()) return;
    const role = customRole.trim();
    setAllRoles((prev) => [...prev, role]);
    setSelectedRoles((prev) => [...prev, role]);
    setCustomRole('');
    setAddingCustom(false);
  }

  function toggleLocation(loc: string) {
    setLocations((prev) =>
      prev.includes(loc) ? prev.filter((l) => l !== loc) : [...prev, loc],
    );
  }

  function handleContinue() {
    mergeDraft({
      target_roles: selectedRoles,
      career_switch: careerSwitch,
      salary_min: parseInt(salaryMin) || null,
      salary_max: parseInt(salaryMax) || null,
      locations,
    });
    router.push('/onboarding/step4-email');
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.heading}>What are you after?</Text>
        <Text style={styles.subtitle}>All editable anytime in Profile</Text>

        {/* Recommended roles */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>✨ Recommended for you</Text>
          <View style={styles.tagsRow}>
            {allRoles.map((role) => (
              <RoleTag
                key={role}
                label={role}
                selected={selectedRoles.includes(role)}
                onPress={() => toggleRole(role)}
              />
            ))}
          </View>
          <Text style={styles.hint}>Based on your resume · tap to add/remove</Text>
        </View>

        {/* Career switch roles */}
        {switchRoles.length > 0 && (
          <View style={[styles.section, { borderColor: colors.careerSwitchBorder }]}>
            <Text style={[styles.sectionLabel, { color: colors.careerSwitch }]}>🔀 Career switch ideas</Text>
            <View style={styles.tagsRow}>
              {switchRoles.map((role) => (
                <RoleTag
                  key={role}
                  label={role}
                  selected={selectedRoles.includes(role)}
                  variant="careerSwitch"
                  onPress={() => toggleRole(role)}
                />
              ))}
            </View>
            <Text style={styles.hint}>Your skills transfer here · tap to explore</Text>
          </View>
        )}

        {/* Add custom role */}
        {addingCustom ? (
          <View style={styles.customInputRow}>
            <TextInput
              style={styles.customInput}
              value={customRole}
              onChangeText={setCustomRole}
              placeholder="e.g. Staff Engineer"
              placeholderTextColor={colors.text.muted}
              autoFocus
              onSubmitEditing={addCustomRole}
            />
            <TouchableOpacity onPress={addCustomRole} style={styles.addButton}>
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addRoleButton}
            onPress={() => setAddingCustom(true)}
          >
            <Plus size={16} color={colors.accent} />
            <Text style={styles.addRoleText}>Add a custom role...</Text>
          </TouchableOpacity>
        )}

        {/* Career switch toggle */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Open to career switch?</Text>
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[styles.toggleOption, careerSwitch && styles.toggleActive]}
              onPress={() => setCareerSwitch(true)}
            >
              <Text style={[styles.toggleText, careerSwitch && styles.toggleTextActive]}>Yes</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleOption, !careerSwitch && styles.toggleActive]}
              onPress={() => setCareerSwitch(false)}
            >
              <Text style={[styles.toggleText, !careerSwitch && styles.toggleTextActive]}>No</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Salary */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Salary range (SGD/month)</Text>
          <View style={styles.salaryRow}>
            <TextInput
              style={styles.salaryInput}
              value={salaryMin}
              onChangeText={setSalaryMin}
              keyboardType="number-pad"
              placeholder="80000"
              placeholderTextColor={colors.text.muted}
            />
            <Text style={{ fontFamily: typography.sans, color: colors.text.secondary }}>–</Text>
            <TextInput
              style={styles.salaryInput}
              value={salaryMax}
              onChangeText={setSalaryMax}
              keyboardType="number-pad"
              placeholder="160000"
              placeholderTextColor={colors.text.muted}
            />
          </View>
        </View>

        {/* Location */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Location</Text>
          <View style={styles.tagsRow}>
            {['Singapore', 'Remote', 'Hybrid', 'Overseas'].map((loc) => (
              <RoleTag
                key={loc}
                label={loc}
                selected={locations.includes(loc)}
                onPress={() => toggleLocation(loc)}
              />
            ))}
          </View>
        </View>

        <TouchableOpacity style={styles.button} onPress={handleContinue}>
          <Text style={styles.buttonText}>Continue →</Text>
        </TouchableOpacity>
        <Text style={styles.step}>Step 3 of 5</Text>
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
    color: colors.text.secondary,
    marginBottom: spacing[5],
  },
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
    fontSize: 11,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[3],
  },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  hint: {
    fontFamily: typography.sans,
    fontSize: 11,
    color: colors.text.muted,
    marginTop: spacing[2],
  },
  customInputRow: {
    flexDirection: 'row',
    gap: spacing[2],
    marginBottom: spacing[3],
  },
  customInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[3],
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.primary,
  },
  addButton: {
    backgroundColor: colors.accent,
    borderRadius: radii.sm,
    padding: spacing[3],
    justifyContent: 'center',
  },
  addButtonText: {
    fontFamily: typography.sansBold,
    fontSize: 13,
    color: colors.text.onAccent,
  },
  addRoleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accentBorder,
    marginBottom: spacing[3],
  },
  addRoleText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
  },
  toggleRow: { flexDirection: 'row', gap: spacing[2] },
  toggleOption: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    padding: spacing[2],
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  toggleActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggleText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.text.secondary },
  toggleTextActive: { color: colors.text.onAccent },
  salaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  salaryInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[3],
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.primary,
    textAlign: 'center',
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    padding: spacing[4],
    alignItems: 'center',
    marginTop: spacing[3],
    marginBottom: spacing[3],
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
