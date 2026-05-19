# Jobber — Implementation Plan (Part 2 of 5): Auth + Onboarding

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the full 5-step onboarding flow: email/password auth → resume PDF upload → GPT-4 parse → profile review → job preferences → Gmail/Outlook OAuth → ready screen.

**Architecture:** Expo Router file-based pages under `app/onboarding/`; Zustand `profileStore` holds in-progress onboarding state across steps; each step writes to Supabase on completion; resume parse runs as a Supabase Edge Function using GPT-4.

**Tech Stack:** Expo Router, Supabase Auth, expo-document-picker, Supabase Edge Functions (Deno), OpenAI GPT-4, expo-auth-session (Gmail/Outlook OAuth), Zustand

**Prerequisite:** Part 1 complete (scaffold, theme, types, schema, Supabase client, nav shell).

---

### Task 6: Auth Store + Profile Store

**Files:**
- Create: `src/stores/authStore.ts`
- Create: `src/stores/profileStore.ts`
- Create: `__tests__/stores/authStore.test.ts`
- Create: `__tests__/stores/profileStore.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `__tests__/stores/authStore.test.ts`:
```typescript
import { useAuthStore } from '../../src/stores/authStore';
import { act } from '@testing-library/react-native';

describe('authStore', () => {
  beforeEach(() => {
    useAuthStore.setState({ session: null, user: null, loading: true });
  });

  it('starts with loading true and no session', () => {
    const state = useAuthStore.getState();
    expect(state.session).toBeNull();
    expect(state.loading).toBe(true);
  });

  it('setSession updates session and loading', () => {
    act(() => {
      useAuthStore.getState().setSession({ access_token: 'tok' } as any);
    });
    expect(useAuthStore.getState().session?.access_token).toBe('tok');
    expect(useAuthStore.getState().loading).toBe(false);
  });

  it('clearSession resets state', () => {
    act(() => {
      useAuthStore.getState().setSession({ access_token: 'tok' } as any);
      useAuthStore.getState().clearSession();
    });
    expect(useAuthStore.getState().session).toBeNull();
  });
});
```

Create `__tests__/stores/profileStore.test.ts`:
```typescript
import { useProfileStore } from '../../src/stores/profileStore';
import { act } from '@testing-library/react-native';

describe('profileStore', () => {
  beforeEach(() => {
    useProfileStore.setState({ profile: null, draft: null });
  });

  it('starts with no profile', () => {
    expect(useProfileStore.getState().profile).toBeNull();
  });

  it('setDraft stores draft profile fields', () => {
    act(() => {
      useProfileStore.getState().setDraft({ name: 'Irfan', skills: ['React'] });
    });
    expect(useProfileStore.getState().draft?.name).toBe('Irfan');
    expect(useProfileStore.getState().draft?.skills).toContain('React');
  });

  it('mergeDraft updates individual fields', () => {
    act(() => {
      useProfileStore.getState().setDraft({ name: 'Irfan', skills: ['React'] });
      useProfileStore.getState().mergeDraft({ skills: ['React', 'TypeScript'] });
    });
    expect(useProfileStore.getState().draft?.skills).toHaveLength(2);
    expect(useProfileStore.getState().draft?.name).toBe('Irfan');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest __tests__/stores/ --no-coverage
```
Expected: FAIL — `Cannot find module '../../src/stores/authStore'`

- [ ] **Step 3: Create `src/stores/authStore.ts`**

```typescript
import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import type { User } from '../types';

interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  setSession: (session: Session | null) => void;
  setUser: (user: User | null) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  loading: true,
  setSession: (session) => set({ session, loading: false }),
  setUser: (user) => set({ user }),
  clearSession: () => set({ session: null, user: null, loading: false }),
}));
```

- [ ] **Step 4: Create `src/stores/profileStore.ts`**

```typescript
import { create } from 'zustand';
import type { User } from '../types';

type DraftProfile = Partial<User>;

interface ProfileState {
  profile: User | null;
  draft: DraftProfile | null;
  setProfile: (profile: User) => void;
  setDraft: (draft: DraftProfile) => void;
  mergeDraft: (fields: DraftProfile) => void;
  clearDraft: () => void;
}

export const useProfileStore = create<ProfileState>((set) => ({
  profile: null,
  draft: null,
  setProfile: (profile) => set({ profile }),
  setDraft: (draft) => set({ draft }),
  mergeDraft: (fields) =>
    set((state) => ({ draft: { ...state.draft, ...fields } })),
  clearDraft: () => set({ draft: null }),
}));
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npx jest __tests__/stores/ --no-coverage
```
Expected: PASS — 6 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/stores/ __tests__/stores/
git commit -m "feat: add auth and profile Zustand stores"
```

---

### Task 7: Sign-In / Sign-Up Screen

**Files:**
- Create: `app/onboarding/_layout.tsx`
- Create: `app/onboarding/auth.tsx`

- [ ] **Step 1: Create `app/onboarding/_layout.tsx`**

```typescript
import { Stack } from 'expo-router';
import { colors } from '../../src/theme';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
      }}
    />
  );
}
```

- [ ] **Step 2: Create `app/onboarding/auth.tsx`**

```typescript
import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { colors, typography, spacing, radii } from '../../src/theme';

export default function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit() {
    if (!email || !password) {
      Alert.alert('Missing fields', 'Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        router.replace('/onboarding/step1-resume');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        // Check if onboarding complete
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('No session after sign in');
        const { data: profile } = await supabase
          .from('users')
          .select('onboarding_complete')
          .eq('id', session.user.id)
          .single();
        if (profile?.onboarding_complete) {
          router.replace('/(tabs)');
        } else {
          router.replace('/onboarding/step1-resume');
        }
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.wordmark}>jobber</Text>
          <Text style={styles.subtitle}>Find jobs worth applying to.</Text>

          <View style={styles.card}>
            <Text style={styles.heading}>
              {mode === 'signup' ? 'Create account' : 'Welcome back'}
            </Text>

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="you@email.com"
              placeholderTextColor={colors.text.muted}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor={colors.text.muted}
            />

            <TouchableOpacity
              style={[styles.button, loading && { opacity: 0.6 }]}
              onPress={handleSubmit}
              disabled={loading}
            >
              <Text style={styles.buttonText}>
                {loading ? 'Loading...' : mode === 'signup' ? 'Get started →' : 'Sign in →'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setMode(mode === 'signup' ? 'signin' : 'signup')}
              style={{ marginTop: spacing[3], alignItems: 'center' }}
            >
              <Text style={{ fontFamily: typography.sans, fontSize: 13, color: colors.text.secondary }}>
                {mode === 'signup' ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing[5] },
  wordmark: {
    fontFamily: typography.serif,
    fontSize: 36,
    fontStyle: 'italic',
    color: colors.accent,
    textAlign: 'center',
    marginBottom: spacing[1],
  },
  subtitle: {
    fontFamily: typography.sans,
    fontSize: 15,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing[8],
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing[5],
    borderWidth: 1,
    borderColor: colors.border,
  },
  heading: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[5],
  },
  label: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[1],
    marginTop: spacing[3],
  },
  input: {
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[3],
    fontFamily: typography.sans,
    fontSize: 15,
    color: colors.text.primary,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    padding: spacing[4],
    alignItems: 'center',
    marginTop: spacing[5],
  },
  buttonText: {
    fontFamily: typography.sansBold,
    fontSize: 15,
    color: colors.text.onAccent,
  },
});
```

- [ ] **Step 3: Update `app/index.tsx` to redirect to auth first**

Replace the `router.replace` call for no session from `'/onboarding/step1-resume'` to `'/onboarding/auth'`:
```typescript
// In the useEffect, change:
router.replace('/onboarding/auth');
// (not step1-resume — auth comes before resume upload)
```

- [ ] **Step 4: Verify sign-up flow on simulator**

```bash
npx expo start --ios
```
Expected: App redirects to auth screen. Sign up with a test email/password. Supabase creates user, app redirects to `/onboarding/step1-resume` (not-found for now, that's fine).

- [ ] **Step 5: Commit**

```bash
git add app/onboarding/ app/index.tsx
git commit -m "feat: add sign-in/sign-up auth screen"
```

---

### Task 8: Parse Resume Edge Function

**Files:**
- Create: `supabase/functions/parse-resume/index.ts`

- [ ] **Step 1: Create the Edge Function**

Create `supabase/functions/parse-resume/index.ts`:
```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import OpenAI from 'https://esm.sh/openai@4.28.0';

const openai = new OpenAI({ apiKey: Deno.env.get('OPENAI_API_KEY')! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { resumeText } = await req.json() as { resumeText: string };

    if (!resumeText || resumeText.trim().length < 50) {
      return new Response(
        JSON.stringify({ error: 'Resume text too short or missing' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const completion = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You are a resume parser. Extract structured data from the resume text provided.
Return a JSON object with these fields:
- name (string)
- email (string)
- phone (string or null)
- linkedin_url (string or null — full URL if present)
- current_role (string — their most recent job title, or null)
- years_experience (number — total years of professional experience, or null)
- skills (string[] — technical skills, tools, languages. Max 20. No soft skills.)
- summary (string — 2-3 sentence professional summary based on their experience, or null)
- suggested_roles (string[] — 3-5 role titles that match their background well)
- career_switch_roles (string[] — 2-3 roles their skills transfer to but aren't their primary track)

Be precise. Do not fabricate information. If a field is not in the resume, return null.`,
        },
        {
          role: 'user',
          content: resumeText,
        },
      ],
    });

    const parsed = JSON.parse(completion.choices[0].message.content!);

    return new Response(
      JSON.stringify({ data: parsed }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
```

- [ ] **Step 2: Deploy function to local Supabase**

```bash
npx supabase functions serve parse-resume --env-file .env.local
```
Expected: Function running at http://localhost:54321/functions/v1/parse-resume

- [ ] **Step 3: Test the function with curl**

```bash
curl -X POST http://localhost:54321/functions/v1/parse-resume \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_LOCAL_ANON_KEY" \
  -d '{"resumeText": "John Smith\njohn@email.com\nSoftware Engineer at Acme Corp 2020-2024\nSkills: React, TypeScript, Node.js\n5 years experience building web apps."}'
```
Expected: JSON response with `data.name`, `data.skills`, `data.suggested_roles` populated.

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/parse-resume/
git commit -m "feat: add parse-resume Edge Function using GPT-4"
```

---

### Task 9: Onboarding Step 1 — Resume Upload

**Files:**
- Create: `app/onboarding/step1-resume.tsx`
- Create: `src/utils/pdfText.ts`

- [ ] **Step 1: Create `src/utils/pdfText.ts`**

This utility reads a PDF file from local URI and extracts its text for sending to GPT-4. On iOS, PDF text can be extracted by sending the file to the Edge Function which handles it server-side, so we just need to read the raw bytes.

```typescript
import * as FileSystem from 'expo-file-system';

export async function readFileAsBase64(uri: string): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return base64;
}

export async function extractTextFromPdfBase64(base64: string): Promise<string> {
  // Send to our Edge Function which handles PDF text extraction server-side
  // Returns raw text extracted from PDF
  return base64; // Pass-through; Edge Function does the extraction
}
```

- [ ] **Step 2: Create `app/onboarding/step1-resume.tsx`**

```typescript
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

      const { data: { publicUrl } } = supabase.storage
        .from('resumes')
        .getPublicUrl(filePath);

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
        master_resume_url: publicUrl,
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
```

- [ ] **Step 3: Create the `resumes` storage bucket in Supabase**

```bash
npx supabase sql --local << 'EOF'
INSERT INTO storage.buckets (id, name, public)
VALUES ('resumes', 'resumes', false);

CREATE POLICY "Users can upload own resume" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can read own resume" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can update own resume" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]
  );
EOF
```

- [ ] **Step 4: Update parse-resume Edge Function to handle base64 PDF**

Update `supabase/functions/parse-resume/index.ts` — replace the body parsing to handle base64 PDF:
```typescript
// Replace the existing body parsing block:
const { resumeText, resumePdfBase64 } = await req.json() as {
  resumeText?: string;
  resumePdfBase64?: string;
};

// Convert base64 PDF to text using a simple approach
// (GPT-4 Vision can read PDFs directly via base64)
let textToAnalyse = resumeText ?? '';

if (!textToAnalyse && resumePdfBase64) {
  // Use GPT-4 Vision to extract text from the PDF image
  const visionCompletion = await openai.chat.completions.create({
    model: 'gpt-4-turbo-preview',
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'Extract all text from this PDF resume. Return only the raw text, preserving structure.',
          },
          {
            type: 'image_url',
            image_url: {
              url: `data:application/pdf;base64,${resumePdfBase64}`,
            },
          },
        ],
      },
    ],
  });
  textToAnalyse = visionCompletion.choices[0].message.content ?? '';
}

if (!textToAnalyse || textToAnalyse.trim().length < 50) {
  return new Response(
    JSON.stringify({ error: 'Could not extract text from PDF' }),
    { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
  );
}
// (rest of function continues with textToAnalyse instead of resumeText)
```

- [ ] **Step 5: Commit**

```bash
git add app/onboarding/step1-resume.tsx src/utils/pdfText.ts supabase/functions/parse-resume/
git commit -m "feat: onboarding step 1 — resume upload and GPT-4 parse"
```

---

### Task 10: Onboarding Step 2 — Review Parsed Profile

**Files:**
- Create: `app/onboarding/step2-review.tsx`
- Create: `src/components/ui/EditableField.tsx`

- [ ] **Step 1: Create `src/components/ui/EditableField.tsx`**

```typescript
import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { PencilSimple, Check } from 'phosphor-react-native';
import { colors, typography, spacing, radii } from '../../theme';

interface EditableFieldProps {
  label: string;
  value: string;
  onSave: (value: string) => void;
  multiline?: boolean;
}

export function EditableField({ label, value, onSave, multiline }: EditableFieldProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  function save() {
    onSave(draft);
    setEditing(false);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      {editing ? (
        <View style={styles.editRow}>
          <TextInput
            style={[styles.input, multiline && { minHeight: 60 }]}
            value={draft}
            onChangeText={setDraft}
            multiline={multiline}
            autoFocus
          />
          <TouchableOpacity onPress={save} style={styles.checkButton}>
            <Check size={18} color={colors.accent} weight="bold" />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.valueRow} onPress={() => setEditing(true)}>
          <Text style={styles.value}>{value || '—'}</Text>
          <PencilSimple size={14} color={colors.text.muted} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    padding: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[2],
  },
  label: {
    fontFamily: typography.sansMedium,
    fontSize: 10,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing[1],
  },
  valueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  value: {
    fontFamily: typography.sansMedium,
    fontSize: 15,
    color: colors.text.primary,
    flex: 1,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
  },
  input: {
    flex: 1,
    fontFamily: typography.sans,
    fontSize: 15,
    color: colors.text.primary,
    padding: 0,
  },
  checkButton: {
    padding: spacing[1],
    marginTop: 2,
  },
});
```

- [ ] **Step 2: Create `app/onboarding/step2-review.tsx`**

```typescript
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
    router.replace('/onboarding/step1-resume');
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
```

- [ ] **Step 3: Commit**

```bash
git add app/onboarding/step2-review.tsx src/components/ui/EditableField.tsx
git commit -m "feat: onboarding step 2 — review and edit parsed profile"
```

---

### Task 11: Onboarding Step 3 — Job Preferences

**Files:**
- Create: `app/onboarding/step3-preferences.tsx`
- Create: `src/components/ui/RoleTag.tsx`

- [ ] **Step 1: Create `src/components/ui/RoleTag.tsx`**

```typescript
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { colors, typography, spacing, radii } from '../../theme';

interface RoleTagProps {
  label: string;
  selected: boolean;
  variant?: 'default' | 'careerSwitch';
  onPress: () => void;
}

export function RoleTag({ label, selected, variant = 'default', onPress }: RoleTagProps) {
  const isSwitch = variant === 'careerSwitch';
  return (
    <TouchableOpacity
      style={[
        styles.tag,
        selected && !isSwitch && styles.selectedDefault,
        selected && isSwitch && styles.selectedSwitch,
        !selected && !isSwitch && styles.unselectedDefault,
        !selected && isSwitch && styles.unselectedSwitch,
      ]}
      onPress={onPress}
    >
      <Text style={[
        styles.text,
        selected && !isSwitch && styles.textSelectedDefault,
        selected && isSwitch && styles.textSelectedSwitch,
        !selected && !isSwitch && styles.textUnselectedDefault,
        !selected && isSwitch && styles.textUnselectedSwitch,
      ]}>
        {label}{selected ? ' ✓' : ''}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  tag: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderWidth: 1,
  },
  text: { fontFamily: typography.sansMedium, fontSize: 13 },
  selectedDefault: { backgroundColor: colors.accent, borderColor: colors.accent },
  textSelectedDefault: { color: colors.text.onAccent },
  unselectedDefault: { backgroundColor: colors.accentLight, borderColor: colors.accentBorder },
  textUnselectedDefault: { color: colors.accent },
  selectedSwitch: { backgroundColor: colors.careerSwitch, borderColor: colors.careerSwitch },
  textSelectedSwitch: { color: colors.text.onAccent },
  unselectedSwitch: { backgroundColor: colors.careerSwitchLight, borderColor: colors.careerSwitchBorder },
  textUnselectedSwitch: { color: colors.careerSwitch },
});
```

- [ ] **Step 2: Create `app/onboarding/step3-preferences.tsx`**

```typescript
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
  const [salaryMin, setSalaryMin] = useState(String(draft?.salary_min ?? 80000));
  const [salaryMax, setSalaryMax] = useState(String(draft?.salary_max ?? 160000));
  const [locations, setLocations] = useState<string[]>(draft?.locations ?? ['Sydney']);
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
          <Text style={styles.sectionLabel}>Salary range (AUD/year)</Text>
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
            {['Sydney', 'Melbourne', 'Brisbane', 'Remote'].map((loc) => (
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
```

- [ ] **Step 3: Commit**

```bash
git add app/onboarding/step3-preferences.tsx src/components/ui/RoleTag.tsx
git commit -m "feat: onboarding step 3 — job preferences with role suggestions"
```

---

### Task 12: Onboarding Step 4 — Email OAuth

**Files:**
- Create: `app/onboarding/step4-email.tsx`

- [ ] **Step 1: Create `app/onboarding/step4-email.tsx`**

```typescript
import { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri, useAuthRequest } from 'expo-auth-session';
import { supabase } from '../../src/lib/supabase';
import { useProfileStore } from '../../src/stores/profileStore';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';
import { GoogleLogo, MicrosoftOutlookLogo, ArrowRight } from 'phosphor-react-native';

WebBrowser.maybeCompleteAuthSession();

export default function Step4Email() {
  const [connecting, setConnecting] = useState<'gmail' | 'outlook' | null>(null);
  const [connected, setConnected] = useState<'gmail' | 'outlook' | null>(null);
  const router = useRouter();
  const { mergeDraft } = useProfileStore();

  async function connectGmail() {
    setConnecting('gmail');
    try {
      // Gmail OAuth via Supabase — stores token server-side via Edge Function
      // For MVP, use Supabase's built-in Google OAuth and capture the access_token
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          scopes: 'https://www.googleapis.com/auth/gmail.send',
          redirectTo: makeRedirectUri({ scheme: 'jobber', path: 'onboarding/step4-email' }),
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data.url) throw new Error('No OAuth URL returned');

      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        makeRedirectUri({ scheme: 'jobber', path: 'onboarding/step4-email' }),
      );

      if (result.type === 'success') {
        // Extract token from URL and store in user profile
        const params = new URL(result.url).searchParams;
        const accessToken = params.get('access_token');
        if (accessToken) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            await supabase
              .from('users')
              .update({
                email_provider: 'gmail',
                email_oauth_token: accessToken,
              })
              .eq('id', session.user.id);
          }
          mergeDraft({ email_provider: 'gmail', email_oauth_token: accessToken });
          setConnected('gmail');
        }
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not connect Gmail');
    } finally {
      setConnecting(null);
    }
  }

  async function connectOutlook() {
    setConnecting('outlook');
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'azure',
        options: {
          scopes: 'https://graph.microsoft.com/Mail.Send offline_access',
          redirectTo: makeRedirectUri({ scheme: 'jobber', path: 'onboarding/step4-email' }),
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data.url) throw new Error('No OAuth URL returned');

      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        makeRedirectUri({ scheme: 'jobber', path: 'onboarding/step4-email' }),
      );

      if (result.type === 'success') {
        const params = new URL(result.url).searchParams;
        const accessToken = params.get('access_token');
        if (accessToken) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            await supabase
              .from('users')
              .update({
                email_provider: 'outlook',
                email_oauth_token: accessToken,
              })
              .eq('id', session.user.id);
          }
          mergeDraft({ email_provider: 'outlook', email_oauth_token: accessToken });
          setConnected('outlook');
        }
      }
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not connect Outlook');
    } finally {
      setConnecting(null);
    }
  }

  function handleSkip() {
    router.push('/onboarding/step5-ready');
  }

  function handleContinue() {
    router.push('/onboarding/step5-ready');
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
        <Text style={styles.heading}>Connect your email</Text>
        <Text style={styles.body}>
          Jobber sends job applications from your real email address — so replies go straight to you.
        </Text>

        <View style={styles.card}>
          <TouchableOpacity
            style={[styles.providerButton, connected === 'gmail' && styles.connected]}
            onPress={connectGmail}
            disabled={!!connecting || !!connected}
          >
            {connecting === 'gmail' ? (
              <ActivityIndicator color={colors.accent} size="small" />
            ) : (
              <GoogleLogo size={22} color={connected === 'gmail' ? colors.status.interview : colors.text.primary} weight="bold" />
            )}
            <Text style={[styles.providerText, connected === 'gmail' && { color: colors.status.interview }]}>
              {connected === 'gmail' ? 'Gmail connected ✓' : 'Connect Gmail'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.providerButton, connected === 'outlook' && styles.connected]}
            onPress={connectOutlook}
            disabled={!!connecting || !!connected}
          >
            {connecting === 'outlook' ? (
              <ActivityIndicator color={colors.accent} size="small" />
            ) : (
              <MicrosoftOutlookLogo size={22} color={connected === 'outlook' ? colors.status.interview : colors.text.primary} />
            )}
            <Text style={[styles.providerText, connected === 'outlook' && { color: colors.status.interview }]}>
              {connected === 'outlook' ? 'Outlook connected ✓' : 'Connect Outlook'}
            </Text>
          </TouchableOpacity>
        </View>

        {connected ? (
          <TouchableOpacity style={styles.button} onPress={handleContinue}>
            <Text style={styles.buttonText}>Continue →</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
            <Text style={styles.skipText}>Skip for now</Text>
            <ArrowRight size={14} color={colors.text.secondary} />
          </TouchableOpacity>
        )}

        {!connected && (
          <Text style={styles.skipHint}>
            Email applications won't be available until connected. You can connect from Profile later.
          </Text>
        )}

        <Text style={styles.step}>Step 4 of 5</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  inner: { flex: 1, justifyContent: 'center', padding: spacing[5] },
  heading: {
    fontFamily: typography.serif,
    fontSize: 26,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[2],
  },
  body: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    lineHeight: 22,
    marginBottom: spacing[6],
  },
  card: {
    gap: spacing[3],
    marginBottom: spacing[6],
  },
  providerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing[4],
    borderWidth: 1.5,
    borderColor: colors.border,
    ...shadows.card,
  },
  connected: {
    borderColor: colors.status.interview,
    backgroundColor: colors.status.interviewLight,
  },
  providerText: {
    fontFamily: typography.sansMedium,
    fontSize: 15,
    color: colors.text.primary,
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
  skipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    padding: spacing[3],
    marginBottom: spacing[3],
  },
  skipText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
  },
  skipHint: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: spacing[5],
  },
  step: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
    textAlign: 'center',
  },
});
```

- [ ] **Step 2: Commit**

```bash
git add app/onboarding/step4-email.tsx
git commit -m "feat: onboarding step 4 — Gmail and Outlook OAuth connect"
```

---

### Task 13: Onboarding Step 5 — Ready + Save Profile

**Files:**
- Create: `app/onboarding/step5-ready.tsx`

- [ ] **Step 1: Create `app/onboarding/step5-ready.tsx`**

```typescript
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
      router.replace('/(tabs)');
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
```

- [ ] **Step 2: Verify full onboarding flow on simulator**

```bash
npx expo start --ios
```
Walk through: Auth → Step 1 (upload a PDF) → Step 2 (review fields, tap to edit) → Step 3 (select roles) → Step 4 (skip email) → Step 5 (start swiping → lands on placeholder swipe tab).

Expected: All 5 steps navigate correctly. Profile saved in Supabase `users` table with `onboarding_complete = true`.

- [ ] **Step 3: Commit**

```bash
git add app/onboarding/step5-ready.tsx
git commit -m "feat: onboarding step 5 — ready screen, save profile, navigate to app"
```

---

**Part 2 complete.** Continue with [Part 3: Job Sourcing Pipeline + Matching Engine](2026-05-19-jobber-part3-job-pipeline.md).
