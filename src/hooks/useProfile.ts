import { useState, useCallback } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from '../lib/supabase';
import { useProfileStore } from '../stores/profileStore';
import type { User, ResumeData } from '../types';

interface UseProfileResult {
  saving: boolean;
  uploadResume: (uri: string) => Promise<void>;
  uploadAvatar: (uri: string) => Promise<void>;
}

export function useProfile(): UseProfileResult {
  const [saving, setSaving] = useState(false);
  const { profile, setProfile } = useProfileStore();

  const uploadResume = useCallback(async (uri: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Not authenticated');
    setSaving(true);
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' as any });
      const byteArray = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

      const filePath = `${session.user.id}/master-resume.pdf`;
      const { error: uploadErr } = await supabase.storage
        .from('resumes')
        .upload(filePath, byteArray, { contentType: 'application/pdf', upsert: true });
      if (uploadErr) throw uploadErr;

      const { data: parseResult } = await supabase.functions.invoke('parse-resume', {
        body: { resumePdfBase64: base64 },
      });

      const parsed = parseResult?.data ?? {};
      const existingData = (profile?.profile_data as ResumeData) ?? {};

      const newProfileData: ResumeData = {
        ...existingData,
        suggested_roles: parsed.suggested_roles ?? existingData.suggested_roles ?? [],
        career_switch_roles: parsed.career_switch_roles ?? existingData.career_switch_roles ?? [],
        experience: parsed.experience ?? [],
        education: parsed.education ?? [],
        tools: parsed.tools ?? null,
        languages: parsed.languages ?? null,
        courses: parsed.courses ?? null,
        projects: parsed.projects ?? null,
        internships: parsed.internships ?? null,
      };

      const updates: Partial<User> = {
        master_resume_url: filePath,
        skills: parsed.skills?.length ? parsed.skills : (profile?.skills ?? []),
        profile_data: newProfileData as any,
      };
      if (parsed.cover_letter_template) updates.cover_letter_template = parsed.summary;
      if (parsed.name) updates.name = parsed.name;
      if (parsed.phone) updates.phone = parsed.phone;
      if (parsed.linkedin_url) updates.linkedin_url = parsed.linkedin_url;
      if (parsed.current_role) updates.current_role = parsed.current_role;
      if (parsed.years_experience != null) updates.years_experience = parsed.years_experience;

      const { data, error } = await supabase
        .from('users')
        .update(updates)
        .eq('id', session.user.id)
        .select()
        .single();
      if (error) throw error;
      setProfile(data as User);
    } finally {
      setSaving(false);
    }
  }, [profile, setProfile]);

  const uploadAvatar = useCallback(async (uri: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Not authenticated');
    setSaving(true);
    try {
      const filePath = `${session.user.id}/avatar.jpg`;

      // Read as base64 then convert to Uint8Array — reliable for local file URIs in React Native
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' as any });
      const byteArray = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

      const { error: uploadErr } = await supabase.storage
        .from('resumes')
        .upload(filePath, byteArray, { contentType: 'image/jpeg', upsert: true });
      if (uploadErr) throw uploadErr;

      const existingData = (profile?.profile_data ?? {}) as ResumeData;
      const newProfileData: ResumeData = { ...existingData, avatar_path: filePath };

      const { data, error } = await supabase
        .from('users')
        .update({ profile_data: newProfileData as any })
        .eq('id', session.user.id)
        .select()
        .single();
      if (error) throw error;
      setProfile(data as User);
    } finally {
      setSaving(false);
    }
  }, [profile, setProfile]);

  return { saving, uploadResume, uploadAvatar };
}
