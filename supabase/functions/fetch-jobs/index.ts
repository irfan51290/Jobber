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
  const url = `https://api.adzuna.com/v1/api/jobs/sg/search/${page}` +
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

async function fetchMyCareersFuture(page = 0): Promise<NormalisedJob[]> {
  const res = await fetch(
    `https://api.mycareersfuture.gov.sg/v2/jobs?limit=100&offset=${page * 100}&sortBy=new_posting_date`,
    { headers: { 'Accept': 'application/json' } },
  );
  if (!res.ok) return [];
  const data = await res.json();

  return (data.results ?? [])
    .filter((job: any) => job.title && job.title !== '')
    .map((job: any): NormalisedJob => ({
      title: job.title,
      company: job.postedCompany?.name ?? 'Unknown Company',
      company_logo_url: job.postedCompany?.logoUploadPath ?? null,
      location: job.address?.isOverseas ? 'Overseas' : 'Singapore',
      remote: /remote/i.test(job.title + (job.description ?? '')),
      salary_min: job.salary?.minimum ? Math.round(job.salary.minimum) : null,
      salary_max: job.salary?.maximum ? Math.round(job.salary.maximum) : null,
      skills: (job.skills ?? []).map((s: any) => s.skill).filter(Boolean),
      description: stripHtml(job.description ?? ''),
      source: 'mycareersfuture',
      apply_method: 'url',
      apply_contact: job.metadata?.jobDetailsUrl ?? null,
    }));
}

async function fetchIndeed(query = '', location = 'Singapore'): Promise<NormalisedJob[]> {
  const url = `https://www.indeed.com/rss?q=${encodeURIComponent(query)}&l=${encodeURIComponent(location)}&sort=date&limit=50`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Jobber/1.0)' } });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    return items.map((match): NormalisedJob | null => {
      const item = match[1];
      const rawTitle = extractXmlTag(item, 'title');
      const link = extractXmlTag(item, 'link');
      const description = extractXmlTag(item, 'description');
      const source = extractXmlTag(item, 'source');
      if (!rawTitle) return null;

      const atIdx = rawTitle.lastIndexOf(' at ');
      const dashIdx = rawTitle.lastIndexOf(' - ');
      let title = rawTitle;
      let company = source || 'Unknown Company';
      if (atIdx > 0) { title = rawTitle.slice(0, atIdx).trim(); company = rawTitle.slice(atIdx + 4).trim(); }
      else if (dashIdx > 0) { title = rawTitle.slice(0, dashIdx).trim(); company = rawTitle.slice(dashIdx + 3).trim(); }

      const cleanDesc = stripHtml(description ?? '');
      return {
        title, company, company_logo_url: null,
        location, remote: /remote/i.test(rawTitle + cleanDesc),
        salary_min: null, salary_max: null,
        skills: extractSkills(cleanDesc),
        description: cleanDesc,
        source: 'indeed', apply_method: 'url', apply_contact: link || null,
      };
    }).filter((j): j is NormalisedJob => j !== null);
  } catch { return []; }
}

function extractXmlTag(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i'));
  return m?.[1]?.trim() ?? '';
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
    const [adzunaJobs, remotiveJobs, mcfJobs0, mcfJobs1, indeedJobs] = await Promise.all([
      fetchAdzuna(1),
      fetchRemotive(),
      fetchMyCareersFuture(0),
      fetchMyCareersFuture(1),
      fetchIndeed('', 'Singapore'),
    ]);

    const allJobs = [...adzunaJobs, ...remotiveJobs, ...mcfJobs0, ...mcfJobs1, ...indeedJobs];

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
