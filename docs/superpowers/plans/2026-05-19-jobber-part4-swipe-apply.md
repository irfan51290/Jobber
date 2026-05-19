# Jobber — Implementation Plan (Part 4 of 5): Swipe Screen + Apply Flow

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the core swipe experience — the job card, the deck swiper with physics, swipe recording — and the full apply flow: GPT-4 resume tailoring, highlighted diff review screen, and all three apply paths (Easy Apply WebView, email send, URL WebView).

**Architecture:** Swipe screen uses `react-native-deck-swiper` for card physics; right swipe triggers `tailor-resume` Edge Function before showing the review screen; three apply paths branch on `job.apply_method`; `send-application` Edge Function handles email sending via Gmail/Outlook API.

**Tech Stack:** react-native-deck-swiper, Expo Haptics, Expo WebBrowser, Supabase Edge Functions (Deno), OpenAI GPT-4, Supabase Storage (tailored resume PDFs)

**Prerequisite:** Parts 1–3 complete.

---

### Task 17: JobCard Component

**Files:**
- Create: `src/components/JobCard.tsx`
- Create: `__tests__/components/JobCard.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `__tests__/components/JobCard.test.tsx`:
```typescript
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { JobCard } from '../../src/components/JobCard';
import type { JobWithScore } from '../../src/types';

const mockJob: JobWithScore = {
  id: 'job-1',
  title: 'Senior Frontend Developer',
  company: 'Canva',
  company_logo_url: null,
  location: 'Sydney',
  remote: false,
  salary_min: 120000,
  salary_max: 150000,
  skills: ['React', 'TypeScript', 'GraphQL'],
  description: 'Build amazing things.',
  source: 'adzuna',
  apply_method: 'url',
  apply_contact: 'https://canva.com/jobs/1',
  fetched_at: new Date().toISOString(),
  score: 92,
  why_blurb: 'Your React + TypeScript skills are a strong match.',
};

describe('JobCard', () => {
  it('renders job title and company', () => {
    render(<JobCard job={mockJob} userSkills={['React', 'TypeScript']} />);
    expect(screen.getByText('Senior Frontend Developer')).toBeTruthy();
    expect(screen.getByText('Canva')).toBeTruthy();
  });

  it('renders match percentage badge', () => {
    render(<JobCard job={mockJob} userSkills={[]} />);
    expect(screen.getByText('92%')).toBeTruthy();
  });

  it('renders why_blurb text', () => {
    render(<JobCard job={mockJob} userSkills={[]} />);
    expect(screen.getByText(/React \+ TypeScript/)).toBeTruthy();
  });

  it('highlights skills that match user skills', () => {
    render(<JobCard job={mockJob} userSkills={['React', 'TypeScript']} />);
    expect(screen.getByText('React')).toBeTruthy();
    expect(screen.getByText('TypeScript')).toBeTruthy();
  });

  it('renders salary range when provided', () => {
    render(<JobCard job={mockJob} userSkills={[]} />);
    expect(screen.getByText(/\$120k/)).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx jest __tests__/components/JobCard.test.tsx --no-coverage
```
Expected: FAIL — `Cannot find module '../../src/components/JobCard'`

- [ ] **Step 3: Create `src/components/JobCard.tsx`**

```typescript
import { View, Text, StyleSheet, Image } from 'react-native';
import { MapPin, Briefcase, Buildings, Sparkle } from 'phosphor-react-native';
import { colors, typography, spacing, radii, shadows } from '../theme';
import type { JobWithScore } from '../types';

interface JobCardProps {
  job: JobWithScore;
  userSkills: string[];
}

function formatSalary(min: number | null, max: number | null): string | null {
  if (!min && !max) return null;
  const fmt = (n: number) => `$${Math.round(n / 1000)}k`;
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  if (min) return `${fmt(min)}+`;
  if (max) return `Up to ${fmt(max)}`;
  return null;
}

export function JobCard({ job, userSkills }: JobCardProps) {
  const userSkillSet = new Set(userSkills.map((s) => s.toLowerCase()));
  const salary = formatSalary(job.salary_min, job.salary_max);

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.companyInfo}>
          {job.company_logo_url ? (
            <Image source={{ uri: job.company_logo_url }} style={styles.logo} />
          ) : (
            <View style={styles.logoPlaceholder}>
              <Buildings size={20} color={colors.text.muted} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.company} numberOfLines={1}>{job.company}</Text>
            <View style={styles.locationRow}>
              <MapPin size={11} color={colors.text.muted} />
              <Text style={styles.location}>{job.location}</Text>
              {job.remote && (
                <View style={styles.remoteBadge}>
                  <Text style={styles.remoteBadgeText}>Remote</Text>
                </View>
              )}
            </View>
          </View>
        </View>
        <View style={styles.matchBadge}>
          <Text style={styles.matchText}>{job.score}%</Text>
        </View>
      </View>

      {/* Title */}
      <Text style={styles.title}>{job.title}</Text>

      {/* Salary */}
      {salary && (
        <View style={styles.salaryRow}>
          <Briefcase size={13} color={colors.text.secondary} />
          <Text style={styles.salary}>{salary}</Text>
        </View>
      )}

      {/* Skills */}
      <View style={styles.skillsRow}>
        {job.skills.slice(0, 6).map((skill) => {
          const isMatch = userSkillSet.has(skill.toLowerCase());
          return (
            <View
              key={skill}
              style={[styles.skillTag, isMatch && styles.skillTagMatch]}
            >
              <Text style={[styles.skillText, isMatch && styles.skillTextMatch]}>
                {skill}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Why you match strip */}
      {job.why_blurb && (
        <View style={styles.whyStrip}>
          <Sparkle size={12} color={colors.accent} weight="fill" />
          <Text style={styles.whyText} numberOfLines={2}>{job.why_blurb}</Text>
        </View>
      )}

      {/* Swipe hint */}
      <View style={styles.swipeHints}>
        <Text style={styles.swipeHintLeft}>✕ Skip</Text>
        <Text style={styles.swipeHintRight}>Apply ✓</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing[5],
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.elevated,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing[4],
  },
  companyInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[3],
    flex: 1,
    marginRight: spacing[3],
  },
  logo: { width: 44, height: 44, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.border },
  logoPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  company: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.text.primary,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  location: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
  },
  remoteBadge: {
    backgroundColor: colors.accentLight,
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: 4,
  },
  remoteBadgeText: {
    fontFamily: typography.sansMedium,
    fontSize: 10,
    color: colors.accent,
  },
  matchBadge: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    minWidth: 52,
    alignItems: 'center',
  },
  matchText: {
    fontFamily: typography.sansBold,
    fontSize: 13,
    color: colors.text.onAccent,
  },
  title: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[2],
    lineHeight: 28,
  },
  salaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: spacing[4],
  },
  salary: {
    fontFamily: typography.sansMedium,
    fontSize: 13,
    color: colors.text.secondary,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1],
    marginBottom: spacing[4],
  },
  skillTag: {
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderWidth: 1,
    borderColor: colors.border,
  },
  skillTagMatch: {
    backgroundColor: colors.accentLight,
    borderColor: colors.accentBorder,
  },
  skillText: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.secondary,
  },
  skillTextMatch: {
    color: colors.accent,
    fontFamily: typography.sansMedium,
  },
  whyStrip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
    backgroundColor: colors.accentLight,
    borderRadius: radii.md,
    padding: spacing[3],
    marginBottom: spacing[4],
  },
  whyText: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.primary,
    lineHeight: 18,
    flex: 1,
  },
  swipeHints: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 'auto',
  },
  swipeHintLeft: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.muted,
  },
  swipeHintRight: {
    fontFamily: typography.sansMedium,
    fontSize: 12,
    color: colors.accent,
  },
});
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx jest __tests__/components/JobCard.test.tsx --no-coverage
```
Expected: PASS — 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/components/JobCard.tsx __tests__/components/JobCard.test.tsx
git commit -m "feat: add JobCard component with match badge, skills, and why-blurb"
```

---

### Task 18: Swipe Screen

**Files:**
- Modify: `app/(tabs)/index.tsx` (replace placeholder)

- [ ] **Step 1: Replace `app/(tabs)/index.tsx` with the full swipe screen**

```typescript
import { useRef, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Swiper from 'react-native-deck-swiper';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { useJobs } from '../../src/hooks/useJobs';
import { useAuthStore } from '../../src/stores/authStore';
import { JobCard } from '../../src/components/JobCard';
import { colors, typography, spacing, radii } from '../../src/theme';
import type { JobWithScore } from '../../src/types';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width - spacing[5] * 2;
const CARD_HEIGHT = 480;

export default function SwipeScreen() {
  const { jobs, loading, error, removeJob } = useJobs();
  const { user } = useAuthStore();
  const swiperRef = useRef<any>(null);
  const router = useRouter();

  const recordSwipe = useCallback(
    async (job: JobWithScore, direction: 'left' | 'right') => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      await supabase.from('swipes').upsert({
        user_id: session.user.id,
        job_id: job.id,
        direction,
      });
    },
    [],
  );

  const onSwipedLeft = useCallback(
    (index: number) => {
      const job = jobs[index];
      if (!job) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      recordSwipe(job, 'left');
      removeJob(job.id);
    },
    [jobs, recordSwipe, removeJob],
  );

  const onSwipedRight = useCallback(
    (index: number) => {
      const job = jobs[index];
      if (!job) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      recordSwipe(job, 'right');
      removeJob(job.id);
      // Navigate to apply flow
      router.push({ pathname: '/apply/review', params: { jobId: job.id } });
    },
    [jobs, recordSwipe, removeJob, router],
  );

  const todayCount = jobs.filter(
    (j) => new Date(j.fetched_at).toDateString() === new Date().toDateString(),
  ).length;

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.wordmark}>jobber</Text>
        {todayCount > 0 && (
          <Text style={styles.newMatches}>{todayCount} new matches today</Text>
        )}
      </View>

      {/* Card stack */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Finding your matches...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : jobs.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>You're all caught up</Text>
          <Text style={styles.emptySubtitle}>New jobs arrive daily — check back tomorrow</Text>
        </View>
      ) : (
        <View style={styles.swiperContainer}>
          <Swiper
            ref={swiperRef}
            cards={jobs}
            renderCard={(job: JobWithScore | undefined) => {
              if (!job) return <View style={styles.emptyCard} />;
              return (
                <View style={{ width: CARD_WIDTH, height: CARD_HEIGHT }}>
                  <JobCard job={job} userSkills={user?.skills ?? []} />
                </View>
              );
            }}
            onSwipedLeft={onSwipedLeft}
            onSwipedRight={onSwipedRight}
            cardIndex={0}
            backgroundColor="transparent"
            stackSize={3}
            stackSeparation={14}
            stackScale={4}
            animateCardOpacity
            swipeBackCard={false}
            horizontalSwipe
            verticalSwipe={false}
            cardVerticalMargin={0}
            cardHorizontalMargin={0}
            containerStyle={styles.swiperInner}
            overlayLabels={{
              left: {
                title: 'SKIP',
                style: {
                  label: {
                    backgroundColor: 'transparent',
                    borderColor: colors.status.rejected,
                    color: colors.status.rejected,
                    borderWidth: 2,
                    fontSize: 24,
                    fontFamily: typography.sansBold,
                    borderRadius: radii.sm,
                    padding: spacing[2],
                  },
                  wrapper: {
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    justifyContent: 'flex-start',
                    marginTop: 20,
                    marginLeft: -20,
                  },
                },
              },
              right: {
                title: 'APPLY',
                style: {
                  label: {
                    backgroundColor: 'transparent',
                    borderColor: colors.accent,
                    color: colors.accent,
                    borderWidth: 2,
                    fontSize: 24,
                    fontFamily: typography.sansBold,
                    borderRadius: radii.sm,
                    padding: spacing[2],
                  },
                  wrapper: {
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    justifyContent: 'flex-start',
                    marginTop: 20,
                    marginLeft: 20,
                  },
                },
              },
            }}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  wordmark: {
    fontFamily: typography.serif,
    fontSize: 26,
    fontStyle: 'italic',
    color: colors.accent,
  },
  newMatches: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.secondary,
    marginTop: 2,
  },
  swiperContainer: { flex: 1, alignItems: 'center', paddingTop: spacing[4] },
  swiperInner: { alignItems: 'center' },
  emptyCard: { width: CARD_WIDTH, height: CARD_HEIGHT },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[5],
  },
  loadingText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    marginTop: spacing[3],
  },
  errorText: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.status.rejected,
    textAlign: 'center',
  },
  emptyTitle: {
    fontFamily: typography.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.text.primary,
    marginBottom: spacing[2],
  },
  emptySubtitle: {
    fontFamily: typography.sans,
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
```

- [ ] **Step 2: Verify swipe screen on iOS simulator**

```bash
npx expo start --ios
```
Expected: Job cards stack visible. Drag cards left/right — left flies off with red "SKIP" overlay, right flies off with terracotta "APPLY" overlay. Haptic feedback fires on swipe completion.

- [ ] **Step 3: Commit**

```bash
git add app/(tabs)/index.tsx
git commit -m "feat: swipe screen with deck-swiper, haptics, and swipe recording"
```

---

### Task 19: Tailor Resume Edge Function

**Files:**
- Create: `supabase/functions/tailor-resume/index.ts`

- [ ] **Step 1: Create `supabase/functions/tailor-resume/index.ts`**

```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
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

  const authHeader = req.headers.get('Authorization');
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader! } } },
  );

  try {
    const { jobId } = await req.json() as { jobId: string };
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) throw new Error('Unauthorized');

    // Fetch user profile and job description
    const [{ data: profile }, { data: job }] = await Promise.all([
      supabase
        .from('users')
        .select('master_resume_url, cover_letter_template, name, skills, current_role, years_experience')
        .eq('id', authUser.id)
        .single(),
      supabase
        .from('jobs')
        .select('title, company, description, skills')
        .eq('id', jobId)
        .single(),
    ]);

    if (!profile || !job) throw new Error('Profile or job not found');
    if (!profile.master_resume_url) throw new Error('No master resume uploaded');

    // Download master resume text from storage
    // We store the raw text in profile_data when parsing
    const { data: profileData } = await supabase
      .from('users')
      .select('profile_data')
      .eq('id', authUser.id)
      .single();

    const resumeText = (profileData?.profile_data as any)?.raw_text
      ?? `${profile.name}\n${profile.current_role}\n${profile.years_experience} years experience\nSkills: ${profile.skills?.join(', ')}`;

    const coverLetter = profile.cover_letter_template ?? `Hi, I'm ${profile.name}.`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You are an expert resume tailoring assistant. Given a master resume and a job description, produce a tailored version.

RULES:
- Do NOT fabricate experience, skills, or accomplishments not in the original resume
- DO reorder bullet points to prioritise the most relevant ones for this role
- DO adjust the summary to align with the job's language
- DO reorder skills to put matching ones first
- DO adjust wording slightly to match the job description's tone

Return a JSON object with:
{
  "summary": { "original": "...", "tailored": "..." } | null,
  "bullets": [
    { "section": "Experience", "index": 0, "original": "...", "tailored": "..." }
  ],
  "skills_reordered": ["React", "TypeScript", ...],
  "cover_letter": { "original": "...", "tailored": "..." }
}

Only include fields that actually changed. If a section didn't change, omit it from bullets.`,
        },
        {
          role: 'user',
          content: `MASTER RESUME:\n${resumeText}\n\nCOVER LETTER TEMPLATE:\n${coverLetter}\n\nJOB: ${job.title} at ${job.company}\nDESCRIPTION:\n${job.description.slice(0, 3000)}`,
        },
      ],
    });

    const diff = JSON.parse(completion.choices[0].message.content!);

    return new Response(
      JSON.stringify({ data: diff }),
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

- [ ] **Step 2: Test the function locally**

```bash
npx supabase functions serve tailor-resume --env-file .env.local
```

In a separate terminal (replace `JOB_ID` with a real job id from your local DB):
```bash
curl -X POST http://localhost:54321/functions/v1/tailor-resume \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_USER_JWT" \
  -d '{"jobId": "JOB_ID"}'
```
Expected: JSON response with `data.summary`, `data.bullets`, `data.skills_reordered`, `data.cover_letter`.

- [ ] **Step 3: Commit**

```bash
git add supabase/functions/tailor-resume/
git commit -m "feat: add tailor-resume Edge Function using GPT-4"
```

---

### Task 20: Tailored Resume Review Screen

**Files:**
- Create: `app/apply/_layout.tsx`
- Create: `app/apply/review.tsx`

- [ ] **Step 1: Create `app/apply/_layout.tsx`**

```typescript
import { Stack } from 'expo-router';
import { colors } from '../../src/theme';

export default function ApplyLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_bottom',
        presentation: 'modal',
      }}
    />
  );
}
```

- [ ] **Step 2: Create `app/apply/review.tsx`**

```typescript
import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { colors, typography, spacing, radii, shadows } from '../../src/theme';
import type { TailoredResumeDiff } from '../../src/types';
import { X, PaperPlaneTilt, PencilSimple } from 'phosphor-react-native';

type Tab = 'resume' | 'cover';

export default function ReviewScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [diff, setDiff] = useState<TailoredResumeDiff | null>(null);
  const [job, setJob] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<Tab>('resume');
  const [changeCount, setChangeCount] = useState(0);

  useEffect(() => {
    if (!jobId) return;
    loadTailored();
  }, [jobId]);

  async function loadTailored() {
    setLoading(true);
    try {
      const [{ data: jobData }, tailorResult] = await Promise.all([
        supabase.from('jobs').select('*').eq('id', jobId).single(),
        supabase.functions.invoke('tailor-resume', { body: { jobId } }),
      ]);

      if (tailorResult.error) throw tailorResult.error;
      setJob(jobData);
      const d = tailorResult.data?.data as TailoredResumeDiff;
      setDiff(d);
      const count = (d?.bullets?.length ?? 0) +
        (d?.summary ? 1 : 0) +
        (d?.cover_letter ? 1 : 0);
      setChangeCount(count);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Could not tailor resume');
      router.back();
    } finally {
      setLoading(false);
    }
  }

  async function handleSendAndApply() {
    if (!job || !diff) return;
    setSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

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
        // easy_apply or url — open WebView
        router.replace({
          pathname: '/apply/webview',
          params: {
            url: job.apply_contact,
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
        <TouchableOpacity style={styles.editButton}>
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
            <Text key={i} style={styles.bullet}>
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
```

- [ ] **Step 3: Commit**

```bash
git add app/apply/
git commit -m "feat: tailored resume review screen with diff highlights and apply action"
```

---

### Task 21: Send Application Edge Function + WebView Screen

**Files:**
- Create: `supabase/functions/send-application/index.ts`
- Create: `app/apply/webview.tsx`

- [ ] **Step 1: Create `supabase/functions/send-application/index.ts`**

```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function sendGmail(accessToken: string, to: string, subject: string, body: string): Promise<void> {
  const email = [
    `To: ${to}`,
    `Subject: ${subject}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    body,
  ].join('\r\n');

  const encoded = btoa(email).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: encoded }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gmail send failed: ${err}`);
  }
}

async function sendOutlook(accessToken: string, to: string, subject: string, body: string): Promise<void> {
  const res = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: 'Text', content: body },
        toRecipients: [{ emailAddress: { address: to } }],
      },
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Outlook send failed: ${err}`);
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const authHeader = req.headers.get('Authorization');
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader! } } },
  );

  try {
    const { applicationId, jobId, diff } = await req.json();
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) throw new Error('Unauthorized');

    const [{ data: profile }, { data: job }] = await Promise.all([
      supabase
        .from('users')
        .select('name, email, email_provider, email_oauth_token, cover_letter_template')
        .eq('id', authUser.id)
        .single(),
      supabase
        .from('jobs')
        .select('title, company, apply_contact')
        .eq('id', jobId)
        .single(),
    ]);

    if (!profile || !job) throw new Error('Profile or job not found');
    if (!profile.email_oauth_token) throw new Error('No email connected — connect Gmail or Outlook in Profile');
    if (!job.apply_contact) throw new Error('No application email address for this job');

    const tailoredCover = diff?.cover_letter?.tailored ?? profile.cover_letter_template ?? '';
    const subject = `Application for ${job.title} — ${profile.name}`;
    const body = `${tailoredCover}\n\nBest regards,\n${profile.name}`;

    if (profile.email_provider === 'gmail') {
      await sendGmail(profile.email_oauth_token, job.apply_contact, subject, body);
    } else if (profile.email_provider === 'outlook') {
      await sendOutlook(profile.email_oauth_token, job.apply_contact, subject, body);
    } else {
      throw new Error('No email provider connected');
    }

    // Update application record
    await supabase
      .from('applications')
      .update({ status: 'applied' })
      .eq('id', applicationId);

    return new Response(
      JSON.stringify({ message: 'Application sent' }),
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

- [ ] **Step 2: Create `app/apply/webview.tsx`**

```typescript
import { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { useProfileStore } from '../../src/stores/profileStore';
import { colors, typography, spacing, radii } from '../../src/theme';
import { X, Check } from 'phosphor-react-native';

// JS to inject into job application forms to auto-fill known fields
const AUTOFILL_JS = (profile: any) => `
(function() {
  const fields = {
    name: ${JSON.stringify(profile?.name ?? '')},
    email: ${JSON.stringify(profile?.email ?? '')},
    phone: ${JSON.stringify(profile?.phone ?? '')},
    linkedin: ${JSON.stringify(profile?.linkedin_url ?? '')},
  };

  function fill(selector, value) {
    const el = document.querySelector(selector);
    if (el && value) {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // Common field selectors
  fill('input[name="name"], input[id*="name"], input[placeholder*="name" i]', fields.name);
  fill('input[name="email"], input[type="email"], input[id*="email"]', fields.email);
  fill('input[name="phone"], input[type="tel"], input[id*="phone"]', fields.phone);
  fill('input[name="linkedin"], input[id*="linkedin"], input[placeholder*="linkedin" i]', fields.linkedin);

  console.log('[jobber] Autofill complete');
})();
`;

export default function WebviewScreen() {
  const { url, applicationId, jobTitle, company } = useLocalSearchParams<{
    url: string;
    applicationId: string;
    jobTitle: string;
    company: string;
  }>();
  const router = useRouter();
  const { profile } = useProfileStore();
  const webviewRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);

  async function handleDone() {
    await supabase
      .from('applications')
      .update({ status: 'applied' })
      .eq('id', applicationId);
    router.replace('/(tabs)/applied');
  }

  if (!url) {
    router.back();
    return null;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}>
          <X size={20} color={colors.text.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{jobTitle}</Text>
          <Text style={styles.headerSub}>{company}</Text>
        </View>
        <TouchableOpacity style={styles.doneButton} onPress={handleDone}>
          <Check size={16} color={colors.text.onAccent} weight="bold" />
          <Text style={styles.doneText}>Applied</Text>
        </TouchableOpacity>
      </View>

      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      )}

      <WebView
        ref={webviewRef}
        source={{ uri: url }}
        style={{ flex: 1 }}
        onLoadEnd={() => {
          setLoading(false);
          // Inject autofill after page loads
          webviewRef.current?.injectJavaScript(AUTOFILL_JS(profile));
        }}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        userAgent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing[3],
  },
  iconButton: { padding: spacing[1] },
  headerTitle: {
    fontFamily: typography.sansMedium,
    fontSize: 14,
    color: colors.text.primary,
  },
  headerSub: {
    fontFamily: typography.sans,
    fontSize: 12,
    color: colors.text.secondary,
  },
  doneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    backgroundColor: colors.status.interview,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  doneText: {
    fontFamily: typography.sansBold,
    fontSize: 13,
    color: colors.text.onAccent,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 60,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    zIndex: 10,
  },
});
```

Note: `react-native-webview` requires native setup. Add to dependencies:
```bash
npx expo install react-native-webview
```

- [ ] **Step 3: Verify apply flow end-to-end on simulator**

```bash
npx expo start --ios
```
1. Sign in → navigate to swipe screen.
2. Right swipe a job → loading spinner while GPT-4 tailors resume.
3. Review screen appears with highlighted changes and Resume/Cover Letter tabs.
4. Tap "Send & Apply":
   - If `email` job: Edge Function sends email, navigates to Applied tab.
   - If `url` job: WebView opens job URL with auto-fill injected.
5. Tap "Applied" in WebView header → navigates to Applied tab, application status = "applied".

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/send-application/ app/apply/webview.tsx
git commit -m "feat: send-application Edge Function and WebView for url/easy_apply paths"
```

---

**Part 4 complete.** Continue with [Part 5: Application Tracker + Profile + Notifications + Calendar](2026-05-19-jobber-part5-tracker-profile-notifications.md).
