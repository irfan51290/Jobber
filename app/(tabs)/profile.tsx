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
import { colors, typography, spacing, radii } from '../../src/theme';
import { useRouter } from 'expo-router';
import { SignOut, Upload } from 'phosphor-react-native';

export default function ProfileScreen() {
  const { profile } = useProfileStore();
  const { clearSession } = useAuthStore();
  const { saving, updateField, uploadResume } = useProfile();
  const router = useRouter();

  async function handleSignOut() {
    try {
      await supabase.auth.signOut();
    } catch {
      // Sign out locally even if the server call fails
    }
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

  async function toggleRole(role: string) {
    const current = profile?.target_roles ?? [];
    const updated = current.includes(role)
      ? current.filter((r) => r !== role)
      : [...current, role];
    try {
      await updateField('target_roles', updated);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not update roles');
    }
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

  const suggestedRoles = (profile.profile_data?.suggested_roles as string[] | undefined) ?? [];
  const switchRoles = (profile.profile_data?.career_switch_roles as string[] | undefined) ?? [];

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
          <View>
            <Text style={styles.fieldLabel}>Email</Text>
            <Text style={styles.fieldValue}>{profile.email}</Text>
          </View>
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
            onSave={(v) => { const n = parseInt(v); updateField('years_experience', isNaN(n) ? null : n); }}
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
              onValueChange={async (v) => {
                try {
                  await updateField('career_switch', v);
                } catch (err: any) {
                  Alert.alert('Error', err.message ?? 'Could not update career switch preference');
                }
              }}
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
            onSave={(v) => { const n = parseInt(v); updateField('salary_min', isNaN(n) ? null : n); }}
          />
          <EditableField
            label="Max Salary (AUD)"
            value={String(profile.salary_max ?? '')}
            onSave={(v) => { const n = parseInt(v); updateField('salary_max', isNaN(n) ? null : n); }}
          />
          <Text style={[styles.cardLabel, { marginTop: spacing[2] }]}>Location</Text>
          <View style={styles.tagsRow}>
            {['Sydney', 'Melbourne', 'Brisbane', 'Remote'].map((loc) => (
              <RoleTag
                key={loc}
                label={loc}
                selected={(profile.locations ?? []).includes(loc)}
                onPress={async () => {
                  const current = profile.locations ?? [];
                  try {
                    await updateField(
                      'locations',
                      current.includes(loc) ? current.filter((l) => l !== loc) : [...current, loc],
                    );
                  } catch (err: any) {
                    Alert.alert('Error', err.message ?? 'Could not update location');
                  }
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
  fieldLabel: {
    fontFamily: typography.sansMedium,
    fontSize: 11,
    color: colors.text.secondary,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  fieldValue: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.primary,
  },
});
