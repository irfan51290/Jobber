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

    const [{ data: profile }, { data: job }] = await Promise.all([
      supabase
        .from('users')
        .select('master_resume_url, cover_letter_template, name, skills, current_role, years_experience, profile_data')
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

    const resumeText = (profile.profile_data as any)?.raw_text
      ?? `${profile.name}\n${profile.current_role}\n${profile.years_experience} years experience\nSkills: ${(profile.skills as string[])?.join(', ')}`;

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
          content: `MASTER RESUME:\n${resumeText}\n\nCOVER LETTER TEMPLATE:\n${coverLetter}\n\nJOB: ${job.title} at ${job.company}\nDESCRIPTION:\n${(job.description as string).slice(0, 3000)}`,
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
