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

function skillsOverlap(jobSkills: string[], jobDescription: string, userSkills: string[]): number {
  if (!userSkills.length) return 0.4;
  const userSkillsLower = userSkills.map((s) => s.toLowerCase());

  // Use skills array if populated
  if (jobSkills.length > 0) {
    const userSet = new Set(userSkillsLower);
    const matched = jobSkills.filter((s) => userSet.has(s.toLowerCase())).length;
    return matched / jobSkills.length;
  }

  // Fall back to description text matching
  const descLower = (jobDescription ?? '').toLowerCase();
  const matchedInDesc = userSkillsLower.filter((s) => s.length > 2 && descLower.includes(s));
  if (matchedInDesc.length === 0) return 0.05; // no skill overlap — sink to bottom
  return Math.min(1, (matchedInDesc.length / Math.max(userSkillsLower.length, 1)) * 2.5);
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
  const skills = skillsOverlap(job.skills ?? [], job.description ?? '', user.skills);
  const salary = salaryFit(job.salary_min, job.salary_max, user.salary_min, user.salary_max);
  const location = locationFit(job.location, job.remote, user.locations);
  return Math.round(Math.min(100, role * 40 + skills * 35 + salary * 15 + location * 10));
}

async function generateWhyBlurb(job: any, user: UserProfile): Promise<string> {
  const matchingSkills = job.skills.filter((s: string) =>
    user.skills.some((us) => us.toLowerCase() === s.toLowerCase())
  );

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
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

    const { data: jobs } = await supabase
      .from('jobs')
      .select('*')
      .order('fetched_at', { ascending: false })
      .limit(200);

    const unseenJobs = (jobs ?? []).filter(
      (j: any) => !swipedIds.has(j.id) && j.title && j.title.trim() !== '' && j.title !== 'Unknown Title',
    );

    const scored = unseenJobs
      .map((job: any) => ({ ...job, score: calculateScore(job, profile) }))
      .sort((a: any, b: any) => b.score - a.score)
      .slice(0, 50);

    const serviceSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const top20 = scored.slice(0, 20);
    const results = await Promise.all(
      top20.map(async (job: any) => {
        const { data: cached } = await serviceSupabase
          .from('match_cache')
          .select('why_blurb, score')
          .eq('user_id', authUser.id)
          .eq('job_id', job.id)
          .single();

        if (cached) return { ...job, why_blurb: cached.why_blurb, score: cached.score };

        const why_blurb = await generateWhyBlurb(job, profile).catch(() => 'Strong match for your target roles.');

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
    const allResults = [...results, ...remaining];

    // Insert a divider marker between matched (score>=40) and explore jobs
    const matchIdx = allResults.findLastIndex((j: any) => j.score >= 40);
    if (matchIdx >= 0 && matchIdx < allResults.length - 1) {
      allResults.splice(matchIdx + 1, 0, { __divider: true, id: '__divider__', title: '', company: '', score: -1 });
    }

    return new Response(
      JSON.stringify({ data: allResults }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
