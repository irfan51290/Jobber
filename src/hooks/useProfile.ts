import { useState, useCallback } from 'react';
import * as FileSystem from 'expo-file-system';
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
  const { setProfile } = useProfileStore();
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

      await updateField('master_resume_url', filePath);

      // Re-parse with GPT-4 and update skills silently
      const { data: parseResult } = await supabase.functions.invoke('parse-resume', {
        body: { resumePdfBase64: base64 },
      });
      if (parseResult?.data) {
        await updateField('skills', parseResult.data.skills ?? []);
      }
    } finally {
      setSaving(false);
    }
  }, [session, updateField]);

  return { saving, updateField, uploadResume };
}
