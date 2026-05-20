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
