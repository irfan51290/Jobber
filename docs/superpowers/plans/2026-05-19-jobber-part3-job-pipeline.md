# Jobber — Implementation Plan (Part 3 of 5): Job Sourcing Pipeline + Matching Engine

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the daily job fetching pipeline (Adzuna API + Remotive API), the matching engine that scores jobs against a user's profile, and the GPT-4 "Why you match" blurb generation — all as Supabase Edge Functions.

**Architecture:** Two Edge Functions — `fetch-jobs` runs on a daily cron (fetches + normalises into `jobs` table) and `match-jobs` is called by the app on swipe screen load (scores jobs, returns ranked list with cached blurbs). Matching score calculation is also unit-tested in isolation.

**Tech Stack:** Supabase Edge Functions (Deno), Adzuna REST API, Remotive REST API, OpenAI GPT-4, pg_cron for scheduling, Jest for matching utils

**Prerequisite:** Parts 1 and 2 complete.

---

### Task 14: Matching Score Utility

**Files:**
- Create: `src/utils/matching.ts`
- Create: `__tests__/utils/matching.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `__tests__/utils/matching.test.ts`:
```typescript
import {
  calculateMatchScore,
  roleOverlap,
  skillsOverlap,
  salaryFit,
  locationFit,
} from '../../src/utils/matching';
import type { Job, User } from '../../src/types';

const baseUser: Partial<User> = {
  target_roles: ['Frontend Developer', 'Frontend Dev', 'React Developer'],
  skills: ['React', 'TypeScript', 'GraphQL', 'Node.js'],
  salary_min: 100000,
  salary_max: 160000,
  locations: ['Sydney', 'Remote'],
  career_switch: false,
};

const baseJob: Partial<Job> = {
  title: 'Senior Frontend Developer',
  skills: ['React', 'TypeScript', 'CSS'],
  salary_min: 120000,
  salary_max: 150000,
  location: 'Sydney',
  remote: false,
};

describe('roleOverlap', () => {
  it('scores 1.0 when job title contains target role', () => {
    expect(roleOverlap('Senior Frontend Developer', ['Frontend Developer'])).toBeGreaterThan(0.7);
  });

  it('scores 0 when no match', () => {
    expect(roleOverlap('Accountant', ['Frontend Developer', 'React Developer'])).toBe(0);
  });

  it('partial match scores between 0 and 1', () => {
    const score = roleOverlap('Frontend Engineer', ['Frontend Developer']);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(1);
  });
});

describe('skillsOverlap', () => {
  it('returns fraction of job skills present in user skills', () => {
    const score = skillsOverlap(['React', 'TypeScript', 'CSS'], ['React', 'TypeScript', 'GraphQL']);
    expect(score).toBeCloseTo(2 / 3, 1);
  });

  it('returns 0 when no overlap', () => {
    expect(skillsOverlap(['Java', 'Spring'], ['React', 'TypeScript'])).toBe(0);
  });

  it('returns 1.0 when all job skills match', () => {
    expect(skillsOverlap(['React', 'TypeScript'], ['React', 'TypeScript', 'GraphQL'])).toBe(1);
  });
});

describe('salaryFit', () => {
  it('returns 1.0 when job salary fully within user range', () => {
    expect(salaryFit(120000, 150000, 100000, 160000)).toBe(1);
  });

  it('returns 0 when job minimum exceeds user maximum', () => {
    expect(salaryFit(200000, 250000, 100000, 160000)).toBe(0);
  });

  it('returns partial score for partial overlap', () => {
    const score = salaryFit(140000, 180000, 100000, 160000);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(1);
  });

  it('returns 1.0 when salary fields are null (unknown)', () => {
    expect(salaryFit(null, null, null, null)).toBe(1);
  });
});

describe('locationFit', () => {
  it('returns 1.0 when location matches', () => {
    expect(locationFit('Sydney', false, ['Sydney', 'Remote'])).toBe(1);
  });

  it('returns 1.0 when job is remote and user accepts remote', () => {
    expect(locationFit('London', true, ['Sydney', 'Remote'])).toBe(1);
  });

  it('returns 0 when no location match', () => {
    expect(locationFit('Perth', false, ['Sydney', 'Melbourne'])).toBe(0);
  });
});

describe('calculateMatchScore', () => {
  it('returns a score between 0 and 100', () => {
    const score = calculateMatchScore(baseJob as Job, baseUser as User);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('scores a perfect match near 100', () => {
    const score = calculateMatchScore(
      { ...baseJob, skills: ['React', 'TypeScript'], title: 'Frontend Developer', location: 'Sydney', remote: false } as Job,
      { ...baseUser, target_roles: ['Frontend Developer'], salary_min: 100000, salary_max: 160000, locations: ['Sydney'] } as User,
    );
    expect(score).toBeGreaterThan(80);
  });

  it('scores an unrelated job below 20', () => {
    const score = calculateMatchScore(
      { ...baseJob, title: 'Accountant', skills: ['Excel', 'MYOB'], location: 'Perth', remote: false } as Job,
      baseUser as User,
    );
    expect(score).toBeLessThan(20);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest __tests__/utils/matching.test.ts --no-coverage
```
Expected: FAIL — `Cannot find module '../../src/utils/matching'`

- [ ] **Step 3: Create `src/utils/matching.ts`**

```typescript
import type { Job, User } from '../types';

export function roleOverlap(jobTitle: string, targetRoles: string[]): number {
  if (!targetRoles.length) return 0;
  const jt = jobTitle.toLowerCase();
  let best = 0;
  for (const role of targetRoles) {
    const r = role.toLowerCase();
    if (jt.includes(r) || r.includes(jt)) {
      best = Math.max(best, 1.0);
    } else {
      // Word-level overlap
      const jobWords = new Set(jt.split(/\s+/));
      const roleWords = r.split(/\s+/);
      const matched = roleWords.filter((w) => jobWords.has(w)).length;
      const score = matched / Math.max(roleWords.length, 1);
      best = Math.max(best, score);
    }
  }
  return best;
}

export function skillsOverlap(jobSkills: string[], userSkills: string[]): number {
  if (!jobSkills.length) return 1;
  const userSet = new Set(userSkills.map((s) => s.toLowerCase()));
  const matched = jobSkills.filter((s) => userSet.has(s.toLowerCase())).length;
  return matched / jobSkills.length;
}

export function salaryFit(
  jobMin: number | null,
  jobMax: number | null,
  userMin: number | null,
  userMax: number | null,
): number {
  if (jobMin === null && jobMax === null) return 1;
  if (userMin === null && userMax === null) return 1;
  const jMin = jobMin ?? 0;
  const jMax = jobMax ?? jobMin ?? 0;
  const uMin = userMin ?? 0;
  const uMax = userMax ?? userMin ?? Infinity;
  // No overlap
  if (jMin > uMax || jMax < uMin) return 0;
  // Full overlap
  if (jMin >= uMin && jMax <= uMax) return 1;
  // Partial overlap
  const overlapStart = Math.max(jMin, uMin);
  const overlapEnd = Math.min(jMax, uMax);
  const overlapRange = overlapEnd - overlapStart;
  const jobRange = Math.max(jMax - jMin, 1);
  return Math.min(1, overlapRange / jobRange);
}

export function locationFit(
  jobLocation: string,
  jobRemote: boolean,
  userLocations: string[],
): number {
  if (jobRemote && userLocations.some((l) => l.toLowerCase() === 'remote')) return 1;
  if (jobRemote) return 0.8; // Remote is a bonus even if not explicitly listed
  const jLoc = jobLocation.toLowerCase();
  const match = userLocations.some((l) => jLoc.includes(l.toLowerCase()) || l.toLowerCase().includes(jLoc));
  return match ? 1 : 0;
}

export function calculateMatchScore(job: Job, user: User): number {
  const role = roleOverlap(job.title, user.target_roles);
  const skills = skillsOverlap(job.skills, user.skills);
  const salary = salaryFit(job.salary_min, job.salary_max, user.salary_min, user.salary_max);
  const location = locationFit(job.location, job.remote, user.locations);

  // Weights: role 40%, skills 35%, salary 15%, location 10%
  const weighted = role * 40 + skills * 35 + salary * 15 + location * 10;
  return Math.round(Math.min(100, weighted));
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx jest __tests__/utils/matching.test.ts --no-coverage
```
Expected: PASS — 13 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/utils/matching.ts __tests__/utils/matching.test.ts
git commit -m "feat: add job matching score utility with tests"
```

---

### Task 15: Fetch Jobs Edge Function (Adzuna + Remotive)

**Files:**
- Create: `supabase/functions/fetch-jobs/index.ts`

- [ ] **Step 1: Create `supabase/functions/fetch-jobs/index.ts`**

```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface NormalisedJob {
  title: string;
  company: string;
  company_logo_url: string | null;
  location: string;
  remote: boolean;
  salary_min: number | null;
  salary_max: number | null;
  skills: string[];
  description: string;
  source: string;
  apply_method: 'easy_apply' | 'email' | 'url';
  apply_contact: string | null;
}

async function fetchAdzuna(page = 1): Promise<NormalisedJob[]> {
  const appId = Deno.env.get('ADZUNA_APP_ID')!;
  const appKey = Deno.env.get('ADZUNA_APP_KEY')!;
  const url = `https://api.adzuna.com/v1/api/jobs/au/search/${page}` +
    `?app_id=${appId}&app_key=${appKey}` +
    `&results_per_page=50&category=it-jobs&sort_by=date`;

  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();

  return (data.results ?? []).map((job: any): NormalisedJob => ({
    title: job.title ?? 'Unknown Title',
    company: job.company?.display_name ?? 'Unknown Company',
    company_logo_url: null,
    location: job.location?.display_name ?? 'Unknown',
    remote: /remote/i.test(job.title + job.description),
    salary_min: job.salary_min ? Math.round(job.salary_min) : null,
    salary_max: job.salary_max ? Math.round(job.salary_max) : null,
    skills: extractSkills(job.description ?? ''),
    description: job.description ?? '',
    source: 'adzuna',
    apply_method: 'url',
    apply_contact: job.redirect_url ?? null,
  }));
}

async function fetchRemotive(): Promise<NormalisedJob[]> {
  const res = await fetch('https://remotive.com/api/remote-jobs?category=software-dev&limit=50');
  if (!res.ok) return [];
  const data = await res.json();

  return (data.jobs ?? []).map((job: any): NormalisedJob => ({
    title: job.title ?? 'Unknown Title',
    company: job.company_name ?? 'Unknown Company',
    company_logo_url: job.company_logo ?? null,
    location: 'Remote',
    remote: true,
    salary_min: null,
    salary_max: null,
    skills: extractSkills(job.description ?? ''),
    description: stripHtml(job.description ?? ''),
    source: 'remotive',
    apply_method: 'url',
    apply_contact: job.url ?? null,
  }));
}

const SKILL_KEYWORDS = [
  'React', 'TypeScript', 'JavaScript', 'Node.js', 'Python', 'Java', 'Go', 'Rust',
  'GraphQL', 'REST', 'AWS', 'GCP', 'Azure', 'Docker', 'Kubernetes', 'PostgreSQL',
  'MySQL', 'MongoDB', 'Redis', 'Terraform', 'Next.js', 'Vue', 'Angular', 'Swift',
  'Kotlin', 'Flutter', 'React Native', 'CSS', 'HTML', 'SQL', 'Git', 'CI/CD',
];

function extractSkills(text: string): string[] {
  const lower = text.toLowerCase();
  return SKILL_KEYWORDS.filter((skill) => lower.includes(skill.toLowerCase()));
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  try {
    const [adzunaJobs, remotiveJobs] = await Promise.all([
      fetchAdzuna(1),
      fetchRemotive(),
    ]);

    const allJobs = [...adzunaJobs, ...remotiveJobs];

    if (allJobs.length === 0) {
      return new Response(
        JSON.stringify({ message: 'No jobs fetched', count: 0 }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Upsert — deduplicate by title+company combination
    const { data, error } = await supabase
      .from('jobs')
      .upsert(
        allJobs.map((job) => ({ ...job, fetched_at: new Date().toISOString() })),
        { onConflict: 'title,company', ignoreDuplicates: true },
      )
      .select('id');

    if (error) throw error;

    return new Response(
      JSON.stringify({ message: 'Jobs fetched', inserted: data?.length ?? 0, total: allJobs.length }),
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

- [ ] **Step 2: Add unique constraint for deduplication**

```bash
npx supabase sql --local << 'EOF'
ALTER TABLE public.jobs ADD CONSTRAINT jobs_title_company_unique UNIQUE (title, company);
EOF
```

- [ ] **Step 3: Test the function locally**

```bash
npx supabase functions serve fetch-jobs --env-file .env.local
```

In a separate terminal:
```bash
curl -X POST http://localhost:54321/functions/v1/fetch-jobs \
  -H "Authorization: Bearer YOUR_LOCAL_SERVICE_ROLE_KEY"
```
Expected: `{ "message": "Jobs fetched", "inserted": <n>, "total": <n> }`. Check Supabase Studio at http://localhost:54323 — `jobs` table should have rows.

- [ ] **Step 4: Schedule daily cron via Supabase pg_cron**

Add to `supabase/migrations/002_cron_job.sql`:
```sql
-- Enable pg_cron extension
create extension if not exists pg_cron;

-- Schedule fetch-jobs Edge Function daily at 6am UTC (4pm AEST)
select cron.schedule(
  'fetch-jobs-daily',
  '0 6 * * *',
  $$
  select net.http_post(
    url := current_setting('app.supabase_url') || '/functions/v1/fetch-jobs',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.service_role_key'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  )
  $$
);
```

Apply:
```bash
npx supabase db reset
```

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/fetch-jobs/ supabase/migrations/002_cron_job.sql
git commit -m "feat: add fetch-jobs Edge Function with Adzuna + Remotive + daily cron"
```

---

### Task 16: Match Jobs Edge Function + useJobs Hook

**Files:**
- Create: `supabase/functions/match-jobs/index.ts`
- Create: `src/hooks/useJobs.ts`
- Create: `__tests__/hooks/useJobs.test.ts`

- [ ] **Step 1: Create `supabase/functions/match-jobs/index.ts`**

```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import OpenAI from 'https://esm.sh/openai@4.28.0';

const openai = new OpenAI({ apiKey: Deno.env.get('OPENAI_API_KEY')! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface UserProfile {
  target_roles: string[];
  skills: string[];
  salary_min: number | null;
  salary_max: number | null;
  locations: string[];
  career_switch: boolean;
}

function roleOverlap(jobTitle: string, targetRoles: string[]): number {
  if (!targetRoles.length) return 0;
  const jt = jobTitle.toLowerCase();
  let best = 0;
  for (const role of targetRoles) {
    const r = role.toLowerCase();
    if (jt.includes(r) || r.includes(jt)) { best = Math.max(best, 1.0); continue; }
    const jobWords = new Set(jt.split(/\s+/));
    const roleWords = r.split(/\s+/);
    const matched = roleWords.filter((w) => jobWords.has(w)).length;
    best = Math.max(best, matched / Math.max(roleWords.length, 1));
  }
  return best;
}

function skillsOverlap(jobSkills: string[], userSkills: string[]): number {
  if (!jobSkills.length) return 1;
  const userSet = new Set(userSkills.map((s) => s.toLowerCase()));
  const matched = jobSkills.filter((s) => userSet.has(s.toLowerCase())).length;
  return matched / jobSkills.length;
}

function salaryFit(jMin: number | null, jMax: number | null, uMin: number | null, uMax: number | null): number {
  if (jMin === null && jMax === null) return 1;
  if (uMin === null && uMax === null) return 1;
  const jLow = jMin ?? 0, jHigh = jMax ?? jMin ?? 0;
  const uLow = uMin ?? 0, uHigh = uMax ?? uMin ?? Infinity;
  if (jLow > uHigh || jHigh < uLow) return 0;
  if (jLow >= uLow && jHigh <= uHigh) return 1;
  const overlap = Math.min(jHigh, uHigh) - Math.max(jLow, uLow);
  return Math.min(1, overlap / Math.max(jHigh - jLow, 1));
}

function locationFit(loc: string, remote: boolean, userLocs: string[]): number {
  if (remote && userLocs.some((l) => l.toLowerCase() === 'remote')) return 1;
  if (remote) return 0.8;
  return userLocs.some((l) => loc.toLowerCase().includes(l.toLowerCase())) ? 1 : 0;
}

function calculateScore(job: any, user: UserProfile): number {
  const role = roleOverlap(job.title, user.target_roles);
  const skills = skillsOverlap(job.skills, user.skills);
  const salary = salaryFit(job.salary_min, job.salary_max, user.salary_min, user.salary_max);
  const location = locationFit(job.location, job.remote, user.locations);
  return Math.round(Math.min(100, role * 40 + skills * 35 + salary * 15 + location * 10));
}

async function generateWhyBlurb(job: any, user: UserProfile): Promise<string> {
  const matchingSkills = job.skills.filter((s: string) =>
    user.skills.some((us) => us.toLowerCase() === s.toLowerCase())
  );

  const completion = await openai.chat.completions.create({
    model: 'gpt-4-turbo-preview',
    messages: [
      {
        role: 'system',
        content: 'You write 1-sentence "why you match" blurbs for job cards in a job search app. Maximum 120 characters. Be specific and encouraging. Mention the most relevant skills or role alignment.',
      },
      {
        role: 'user',
        content: `Job: ${job.title} at ${job.company}. User skills matching: ${matchingSkills.slice(0, 4).join(', ')}. User targets: ${user.target_roles.slice(0, 2).join(', ')}.`,
      },
    ],
    max_tokens: 60,
  });

  return completion.choices[0].message.content?.trim() ?? 'Strong match for your target roles.';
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
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    const { data: profile } = await supabase
      .from('users')
      .select('target_roles, skills, salary_min, salary_max, locations, career_switch')
      .eq('id', authUser.id)
      .single();

    if (!profile) {
      return new Response(JSON.stringify({ error: 'Profile not found' }), { status: 404, headers: corsHeaders });
    }

    const { data: swiped } = await supabase
      .from('swipes')
      .select('job_id')
      .eq('user_id', authUser.id);

    const swipedIds = new Set((swiped ?? []).map((s: any) => s.job_id));

    // Fetch recent jobs not yet swiped
    const { data: jobs } = await supabase
      .from('jobs')
      .select('*')
      .order('fetched_at', { ascending: false })
      .limit(200);

    const unseenJobs = (jobs ?? []).filter((j: any) => !swipedIds.has(j.id));

    // Score all jobs
    const scored = unseenJobs
      .map((job: any) => ({ ...job, score: calculateScore(job, profile) }))
      .sort((a: any, b: any) => b.score - a.score)
      .slice(0, 50);

    // Generate why_blurb for top 20 (cache the rest as needed)
    const serviceSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const top20 = scored.slice(0, 20);
    const results = await Promise.all(
      top20.map(async (job: any) => {
        // Check cache first
        const { data: cached } = await serviceSupabase
          .from('match_cache')
          .select('why_blurb, score')
          .eq('user_id', authUser.id)
          .eq('job_id', job.id)
          .single();

        if (cached) return { ...job, why_blurb: cached.why_blurb, score: cached.score };

        const why_blurb = await generateWhyBlurb(job, profile);

        await serviceSupabase.from('match_cache').upsert({
          user_id: authUser.id,
          job_id: job.id,
          score: job.score,
          why_blurb,
        });

        return { ...job, why_blurb };
      }),
    );

    const remaining = scored.slice(20).map((job: any) => ({ ...job, why_blurb: null }));

    return new Response(
      JSON.stringify({ data: [...results, ...remaining] }),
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

- [ ] **Step 2: Write the failing hook test**

Create `__tests__/hooks/useJobs.test.ts`:
```typescript
import { renderHook, waitFor } from '@testing-library/react-native';
import { useJobs } from '../../src/hooks/useJobs';

// Mock Supabase
jest.mock('../../src/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: jest.fn().mockResolvedValue({
        data: {
          data: [
            {
              id: 'job-1',
              title: 'Frontend Developer',
              company: 'Canva',
              score: 92,
              why_blurb: 'Strong React and TypeScript match.',
              skills: ['React', 'TypeScript'],
              remote: false,
              location: 'Sydney',
              salary_min: 120000,
              salary_max: 150000,
              apply_method: 'url',
              apply_contact: 'https://canva.com/jobs/1',
            },
          ],
        },
        error: null,
      }),
    },
  },
}));

describe('useJobs', () => {
  it('fetches and returns scored jobs', async () => {
    const { result } = renderHook(() => useJobs());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.jobs).toHaveLength(1);
    expect(result.current.jobs[0].score).toBe(92);
    expect(result.current.jobs[0].title).toBe('Frontend Developer');
  });

  it('starts in loading state', () => {
    const { result } = renderHook(() => useJobs());
    expect(result.current.loading).toBe(true);
  });

  it('exposes removeJob to remove a swiped job from the stack', async () => {
    const { result } = renderHook(() => useJobs());
    await waitFor(() => expect(result.current.loading).toBe(false));
    result.current.removeJob('job-1');
    expect(result.current.jobs).toHaveLength(0);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
npx jest __tests__/hooks/useJobs.test.ts --no-coverage
```
Expected: FAIL — `Cannot find module '../../src/hooks/useJobs'`

- [ ] **Step 4: Create `src/hooks/useJobs.ts`**

```typescript
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { JobWithScore } from '../types';

interface UseJobsResult {
  jobs: JobWithScore[];
  loading: boolean;
  error: string | null;
  removeJob: (jobId: string) => void;
  refresh: () => void;
}

export function useJobs(): UseJobsResult {
  const [jobs, setJobs] = useState<JobWithScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fnError } = await supabase.functions.invoke('match-jobs');
      if (fnError) throw fnError;
      setJobs(data?.data ?? []);
    } catch (err: any) {
      setError(err.message ?? 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const removeJob = useCallback((jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  }, []);

  return { jobs, loading, error, removeJob, refresh: fetchJobs };
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
npx jest __tests__/hooks/useJobs.test.ts --no-coverage
```
Expected: PASS — 3 tests pass.

- [ ] **Step 6: Commit**

```bash
git add supabase/functions/match-jobs/ src/hooks/useJobs.ts __tests__/hooks/useJobs.test.ts
git commit -m "feat: add match-jobs Edge Function, matching score util, useJobs hook"
```

---

**Part 3 complete.** Continue with [Part 4: Swipe Screen + Apply Flow](2026-05-19-jobber-part4-swipe-apply.md).
