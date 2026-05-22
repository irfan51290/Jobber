import { useState, useEffect, useCallback } from 'react';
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
import { SignOut, Upload, FloppyDisk, ArrowsClockwise } from 'phosphor-react-native';
import type { User } from '../../src/types';

export default function ProfileScreen() {
  const { profile, setProfile } = useProfileStore();
  const { session, clearSession } = useAuthStore();
  const { uploadResume, saving: uploadingSaving } = useProfile();
  const router = useRouter();

  const [form, setForm] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  // Initialise form from profile on first load
  useEffect(() => {
    if (profile && !form) {
      setForm(profile);
    }
  }, [profile]);

  // Sync fields that can change outside this form (resume upload, email connect)
  useEffect(() => {
    if (!profile || !form) return;
    if (profile.master_resume_url !== form.master_resume_url ||
        profile.email_provider !== form.email_provider) {
      setForm((prev) => prev ? {
        ...prev,
        master_resume_url: profile.master_resume_url,
        email_provider: profile.email_provider,
        email_oauth_token: profile.email_oauth_token,
      } : prev);
    }
  }, [profile?.master_resume_url, profile?.email_provider]);

  const setField = useCallback(<K extends keyof User>(field: K, value: User[K]) => {
    setForm((prev) => prev ? { ...prev, [field]: value } : prev);
    setDirty(true);
  }, []);

  async function saveProfile() {
    if (!form) return;
    setSaving(true);
    try {
      const { data: { session: activeSession } } = await supabase.auth.getSession();
      if (!activeSession) throw new Error('Not authenticated');
      const { data, error } = await supabase
        .from('users')
        .update({
          name: form.name,
          phone: form.phone,
          linkedin_url: form.linkedin_url,
          current_role: form.current_role,
          years_experience: form.years_experience,
          skills: form.skills,
          target_roles: form.target_roles,
          career_switch: form.career_switch,
          salary_min: form.salary_min,
          salary_max: form.salary_max,
          locations: form.locations,
          cover_letter_template: form.cover_letter_template,
        })
        .eq('id', activeSession.user.id)
        .select()
        .single();

      if (error) throw error;
      setProfile(data as User);
      setForm(data as User);
      setDirty(false);
      Alert.alert('Saved', 'Profile updated successfully.');
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not save profile');
    } finally {
      setSaving(false);
    }
  }

  async function regenerateCoverLetter() {
    if (!form) return;
    const parts = [
      form.name && `Name: ${form.name}`,
      form.current_role && `Current Role: ${form.current_role}`,
      form.years_experience != null && `Years of Experience: ${form.years_experience}`,
      form.skills?.length && `Skills: ${form.skills.join(', ')}`,
      form.target_roles?.length && `Target Roles: ${form.target_roles.join(', ')}`,
      form.cover_letter_template && `Previous summary: ${form.cover_letter_template}`,
    ].filter(Boolean);
    if (parts.length < 2) {
      Alert.alert('Not enough profile data', 'Fill in your name, role, and skills first.');
      return;
    }
    setRegenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke('parse-resume', {
        body: { resumeText: parts.join('\n') },
      });
      if (error) {
        let msg = error.message;
        try {
          const body = await (error as any).context?.json?.();
          if (body?.error) msg = body.error;
        } catch {}
        throw new Error(msg);
      }
      if (data?.data?.summary) {
        setField('cover_letter_template', data.data.summary);
      } else {
        throw new Error('No summary returned');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not regenerate cover letter');
    } finally {
      setRegenerating(false);
    }
  }

  async function handleSignOut() {
    try { await supabase.auth.signOut(); } catch {}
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

  if (!form) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  const suggestedRoles = (form.profile_data?.suggested_roles as string[] | undefined) ?? [];
  const switchRoles = (form.profile_data?.career_switch_roles as string[] | undefined) ?? [];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerRow}>
          <Text style={styles.heading}>Profile</Text>
          {dirty && <Text style={styles.unsaved}>Unsaved changes</Text>}
        </View>

        {/* Personal info */}
        <Text style={styles.sectionTitle}>Personal Info</Text>
        <View style={styles.card}>
          <EditableField label="Name" value={form.name} onSave={(v) => setField('name', v)} />
          <View>
            <Text style={styles.fieldLabel}>Email</Text>
            <Text style={styles.fieldValue}>{form.email}</Text>
          </View>
          <EditableField label="Phone" value={form.phone ?? ''} onSave={(v) => setField('phone', v || null)} />
          <EditableField label="LinkedIn URL" value={form.linkedin_url ?? ''} onSave={(v) => setField('linkedin_url', v || null)} />
        </View>

        {/* Experience */}
        <Text style={styles.sectionTitle}>Experience</Text>
        <View style={styles.card}>
          <EditableField label="Current Role" value={form.current_role ?? ''} onSave={(v) => setField('current_role', v || null)} />
          <EditableField
            label="Years Experience"
            value={String(form.years_experience ?? '')}
            onSave={(v) => { const n = parseInt(v); setField('years_experience', isNaN(n) ? null : n); }}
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
                    selected={(form.target_roles ?? []).includes(role)}
                    onPress={() => {
                      const current = form.target_roles ?? [];
                      setField('target_roles', current.includes(role)
                        ? current.filter((r) => r !== role)
                        : [...current, role]);
                    }}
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
                    selected={(form.target_roles ?? []).includes(role)}
                    variant="careerSwitch"
                    onPress={() => {
                      const current = form.target_roles ?? [];
                      setField('target_roles', current.includes(role)
                        ? current.filter((r) => r !== role)
                        : [...current, role]);
                    }}
                  />
                ))}
              </View>
            </>
          )}
          <View style={styles.toggleRow}>
            <Text style={styles.cardLabel}>Open to career switch?</Text>
            <Switch
              value={form.career_switch}
              onValueChange={(v) => setField('career_switch', v)}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={colors.surface}
            />
          </View>
        </View>

        {/* Preferences */}
        <Text style={styles.sectionTitle}>Preferences</Text>
        <View style={styles.card}>
          <EditableField
            label="Min Salary (SGD/month)"
            value={String(form.salary_min ?? '')}
            onSave={(v) => { const n = parseInt(v); setField('salary_min', isNaN(n) ? null : n); }}
          />
          <EditableField
            label="Max Salary (SGD/month)"
            value={String(form.salary_max ?? '')}
            onSave={(v) => { const n = parseInt(v); setField('salary_max', isNaN(n) ? null : n); }}
          />
          <Text style={[styles.cardLabel, { marginTop: spacing[2] }]}>Location</Text>
          <View style={styles.tagsRow}>
            {['Singapore', 'Remote', 'Hybrid', 'Overseas'].map((loc) => (
              <RoleTag
                key={loc}
                label={loc}
                selected={(form.locations ?? []).includes(loc)}
                onPress={() => {
                  const current = form.locations ?? [];
                  setField('locations', current.includes(loc)
                    ? current.filter((l) => l !== loc)
                    : [...current, loc]);
                }}
              />
            ))}
          </View>
        </View>

        {/* Resume */}
        <Text style={styles.sectionTitle}>Resume</Text>
        {form.master_resume_url ? (
          <View style={styles.resumeCard}>
            <View style={styles.resumeStatus}>
              <Text style={styles.resumeStatusIcon}>📄</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.resumeStatusTitle}>Resume on file</Text>
                <Text style={styles.resumeStatusSub}>Uploaded during onboarding — replace only if you have an updated version</Text>
              </View>
            </View>
            <TouchableOpacity
              style={[styles.replaceButton, uploadingSaving && { opacity: 0.6 }]}
              onPress={handleUploadResume}
              disabled={uploadingSaving}
            >
              {uploadingSaving
                ? <ActivityIndicator size="small" color={colors.accent} />
                : <Upload size={14} color={colors.accent} />}
              <Text style={styles.replaceText}>{uploadingSaving ? 'Uploading & parsing…' : 'Replace resume'}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.uploadButton, uploadingSaving && { opacity: 0.6 }]}
            onPress={handleUploadResume}
            disabled={uploadingSaving}
          >
            {uploadingSaving
              ? <ActivityIndicator size="small" color={colors.accent} />
              : <Upload size={20} color={colors.accent} />}
            <Text style={styles.uploadText}>{uploadingSaving ? 'Uploading & parsing…' : 'Upload master resume'}</Text>
          </TouchableOpacity>
        )}

        {/* Cover letter */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Cover Letter Template</Text>
          <TouchableOpacity
            onPress={regenerateCoverLetter}
            disabled={regenerating}
            style={[styles.regenButton, regenerating && { opacity: 0.5 }]}
          >
            {regenerating
              ? <ActivityIndicator size="small" color={colors.accent} />
              : <ArrowsClockwise size={13} color={colors.accent} />}
            <Text style={styles.regenText}>{regenerating ? 'Regenerating…' : 'Regenerate'}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.card}>
          <EditableField
            label="Template"
            value={form.cover_letter_template ?? ''}
            onSave={(v) => setField('cover_letter_template', v)}
            multiline
          />
        </View>

        {/* Email */}
        <Text style={styles.sectionTitle}>Connected Email</Text>
        <View style={styles.card}>
          <Text style={styles.emailStatus}>
            {form.email_provider
              ? `${form.email_provider === 'gmail' ? 'Gmail' : 'Outlook'} connected ✓`
              : 'No email connected'}
          </Text>
          <TouchableOpacity style={styles.connectEmailButton} onPress={() => router.push('/onboarding/step4-email')}>
            <Text style={styles.connectEmailText}>
              {form.email_provider ? 'Reconnect or switch' : 'Connect Gmail or Outlook'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Save button */}
        <TouchableOpacity
          style={[styles.saveButton, (!dirty || saving) && styles.saveButtonDisabled]}
          onPress={saveProfile}
          disabled={!dirty || saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.text.onAccent} />
          ) : (
            <FloppyDisk size={18} color={colors.text.onAccent} weight="fill" />
          )}
          <Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save Profile'}</Text>
        </TouchableOpacity>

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
  unsaved: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.accent,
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
  uploadText: { fontFamily: typography.sansMedium, fontSize: 14, color: colors.accent },
  resumeCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing[3],
  },
  resumeStatus: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  resumeStatusIcon: { fontSize: 20, lineHeight: 24 },
  resumeStatusTitle: { fontFamily: typography.sansMedium, fontSize: 14, color: colors.text.primary },
  resumeStatusSub: { fontFamily: typography.sans, fontSize: 12, color: colors.text.secondary, lineHeight: 17, marginTop: 2 },
  replaceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    alignSelf: 'flex-start',
    backgroundColor: colors.accentLight,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  replaceText: { fontFamily: typography.sansMedium, fontSize: 12, color: colors.accent },
  emailStatus: { fontFamily: typography.sans, fontSize: 14, color: colors.text.primary },
  connectEmailButton: { marginTop: spacing[2] },
  connectEmailText: { fontFamily: typography.sansMedium, fontSize: 13, color: colors.accent },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    padding: spacing[4],
    marginTop: spacing[6],
  },
  saveButtonDisabled: { opacity: 0.4 },
  saveButtonText: {
    fontFamily: typography.sansBold,
    fontSize: 15,
    color: colors.text.onAccent,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[5],
    marginBottom: spacing[10],
    justifyContent: 'center',
    padding: spacing[4],
  },
  signOutText: { fontFamily: typography.sansMedium, fontSize: 15, color: colors.status.rejected },
  fieldLabel: {
    fontFamily: typography.sansMedium,
    fontSize: 11,
    color: colors.text.secondary,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  fieldValue: { fontFamily: typography.sans, fontSize: 14, color: colors.text.primary },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing[4],
    marginBottom: spacing[2],
  },
  regenButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  regenText: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.accent,
  },
});
