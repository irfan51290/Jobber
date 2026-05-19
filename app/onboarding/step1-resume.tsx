import { useState } from 'react';
import {
  View, Text, TouchableOpacity, Alert,
  ActivityIndicator, StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { useProfileStore } from '../../src/stores/profileStore';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';
import { File } from 'phosphor-react-native';

export default function Step1Resume() {
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const router = useRouter();
  const { setDraft } = useProfileStore();

  async function pickAndParseResume() {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setFileName(asset.name);
    setLoading(true);

    try {
      // Upload PDF to Supabase Storage
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

      const base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const filePath = `${session.user.id}/master-resume.pdf`;
      const { error: uploadError } = await supabase.storage
        .from('resumes')
        .upload(filePath, decode(base64), {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (uploadError) throw uploadError;

      // Store the storage path; signed URLs generated on-demand elsewhere
      const resumeStoragePath = filePath;

      // Call parse-resume Edge Function with the base64 PDF
      const { data, error } = await supabase.functions.invoke('parse-resume', {
        body: { resumePdfBase64: base64 },
      });

      if (error) throw error;
      if (!data?.data) throw new Error('Parse returned no data');

      const parsed = data.data;

      // Store in draft for review in step 2
      setDraft({
        name: parsed.name ?? '',
        email: parsed.email ?? session.user.email ?? '',
        phone: parsed.phone ?? null,
        linkedin_url: parsed.linkedin_url ?? null,
        current_role: parsed.current_role ?? null,
        years_experience: parsed.years_experience ?? null,
        skills: parsed.skills ?? [],
        target_roles: parsed.suggested_roles ?? [],
        cover_letter_template: parsed.summary
          ? `Hi, I'm ${parsed.name}, ${parsed.summary}`
          : null,
        master_resume_url: resumeStoragePath,
        profile_data: {
          suggested_roles: parsed.suggested_roles ?? [],
          career_switch_roles: parsed.career_switch_roles ?? [],
          raw_summary: parsed.summary,
        },
      });

      router.push('/onboarding/step2-review');
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not parse resume. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  // Decode base64 to Uint8Array for Supabase storage upload
  function decode(base64: string): Uint8Array {
    const binaryStr = atob(base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
        <Text style={styles.wordmark}>jobber</Text>

        <View style={styles.card}>
          <Text style={styles.heading}>Upload your resume</Text>
          <Text style={styles.body}>
            We'll read it and build your profile automatically.
          </Text>

          <TouchableOpacity
            style={[styles.dropZone, loading && { opacity: 0.5 }]}
            onPress={pickAndParseResume}
            disabled={loading}
          >
            {loading ? (
              <>
                <ActivityIndicator color={colors.accent} size="large" />
                <Text style={styles.dropHint}>Parsing your resume...</Text>
              </>
            ) : (
              <>
                <File size={40} color={colors.accent} weight="thin" />
                <Text style={styles.dropLabel}>
                  {fileName ?? 'Tap to upload PDF'}
                </Text>
                <Text style={styles.dropHint}>from Files or Photos</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.step}>Step 1 of 5</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  inner: { flex: 1, justifyContent: 'center', padding: spacing[5] },
  wordmark: {
    fontFamily: typography.serif,
    fontSize: 32,
    fontStyle: 'italic',
    color: colors.accent,
    textAlign: 'center',
    marginBottom: spacing[8],
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing[5],
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  heading: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[2],
  },
  body: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    marginBottom: spacing[5],
    lineHeight: 20,
  },
  dropZone: {
    backgroundColor: colors.accentLight,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.accentBorder,
    borderRadius: radii.lg,
    padding: spacing[8],
    alignItems: 'center',
    gap: spacing[2],
  },
  dropLabel: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.accent,
    marginTop: spacing[2],
  },
  dropHint: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
    marginTop: spacing[1],
  },
  step: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
    textAlign: 'center',
    marginTop: spacing[5],
  },
});
