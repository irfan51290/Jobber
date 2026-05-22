import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import OpenAI from 'https://esm.sh/openai@4.28.0';

const openai = new OpenAI({ apiKey: Deno.env.get('OPENAI_API_KEY')! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function buildResumeText(profile: any): string {
  const pd = profile.profile_data ?? {};
  const lines: string[] = [];
  if (profile.current_role) lines.push(`Current Role: ${profile.current_role}`);
  if (profile.years_experience) lines.push(`Years of Experience: ${profile.years_experience}`);
  if (profile.skills?.length) lines.push(`Listed Skills: ${profile.skills.join(', ')}`);
  if (pd.tools?.length) lines.push(`Tools: ${pd.tools.join(', ')}`);
  if (pd.languages?.length) lines.push(`Languages: ${pd.languages.join(', ')}`);
  if (pd.courses?.length) lines.push(`Courses/Certifications: ${pd.courses.join(', ')}`);
  if (pd.experience?.length) {
    lines.push('\nEXPERIENCE:');
    for (const exp of pd.experience) {
      lines.push(`- ${exp.title} at ${exp.company}`);
      for (const b of exp.bullets ?? []) lines.push(`  • ${b}`);
    }
  }
  if (pd.projects?.length) {
    lines.push('\nPROJECTS:');
    for (const proj of pd.projects) {
      lines.push(`- ${proj.name}: ${proj.description}`);
      for (const b of proj.bullets ?? []) lines.push(`  • ${b}`);
    }
  }
  if (pd.internships?.length) {
    lines.push('\nINTERNSHIPS:');
    for (const exp of pd.internships) {
      lines.push(`- ${exp.title} at ${exp.company}`);
      for (const b of exp.bullets ?? []) lines.push(`  • ${b}`);
    }
  }
  if (pd.education?.length) {
    lines.push('\nEDUCATION:');
    for (const edu of pd.education) {
      lines.push(`- ${[edu.degree, edu.field].filter(Boolean).join(' in ')} at ${edu.institution}`);
    }
  }
  return lines.join('\n');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const authHeader = req.headers.get('Authorization');
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader! } } },
  );

  try {
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) throw new Error('Unauthorized');

    const body = await req.json() as {
      mode: 'skills' | 'polish-project' | 'polish-experience';
      roughDescription?: string;
      projectName?: string;
      company?: string;
      title?: string;
      startDate?: string;
      endDate?: string;
    };
    const { mode, roughDescription, projectName, company, title, startDate, endDate } = body;

    // ── Polish Project ───────────────────────────────────────
    if (mode === 'polish-project') {
      if (!roughDescription) throw new Error('roughDescription is required');

      const completion = await openai.chat.completions.create({
        model: 'gpt-4o',
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `You are a professional resume writer. Convert a rough project description into a polished resume entry.
Return JSON:
{
  "name": "concise project name (use provided name if given, otherwise infer one)",
  "description": "one clear sentence describing what the project is and its purpose",
  "bullets": ["achievement 1", "achievement 2", "achievement 3"]
}
Rules:
- 3 bullets minimum, 5 maximum
- Each bullet starts with a strong action verb (Built, Designed, Implemented, Automated, Reduced, etc.)
- Include technologies used, measurable outcomes if mentioned, and scope/impact
- Do NOT fabricate specific numbers unless stated in the input`,
          },
          {
            role: 'user',
            content: `Project name (if known): ${projectName ?? 'not provided'}\nDescription: ${roughDescription}`,
          },
        ],
      });

      const result = JSON.parse(completion.choices[0].message.content!);
      return new Response(
        JSON.stringify({ data: result }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ── Polish Experience ────────────────────────────────────
    if (mode === 'polish-experience') {
      if (!roughDescription) throw new Error('roughDescription is required');

      const completion = await openai.chat.completions.create({
        model: 'gpt-4o',
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `You are a professional resume writer. Convert a rough experience description into a polished resume entry.
Return JSON:
{
  "company": "company name",
  "title": "job title",
  "start_date": "start date as provided or inferred (e.g. 'Jan 2022')",
  "end_date": "end date or null if current",
  "bullets": ["achievement 1", "achievement 2", "achievement 3"]
}
Rules:
- 3 bullets minimum, 5 maximum
- Each bullet starts with a strong action verb (Led, Built, Managed, Improved, Delivered, etc.)
- Highlight responsibilities, technologies, team size, and measurable outcomes if mentioned
- Do NOT fabricate specific numbers unless stated in the input
- Use the company/title/dates provided — do not rename them`,
          },
          {
            role: 'user',
            content: `Company: ${company ?? 'not provided'}\nTitle: ${title ?? 'not provided'}\nStart: ${startDate ?? 'not provided'}\nEnd: ${endDate ?? 'Present'}\nDescription of what I did:\n${roughDescription}`,
          },
        ],
      });

      const result = JSON.parse(completion.choices[0].message.content!);
      return new Response(
        JSON.stringify({ data: result }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ── Skill Recommendations ────────────────────────────────
    const { data: profile } = await supabase
      .from('users')
      .select('current_role, years_experience, skills, profile_data, target_roles')
      .eq('id', authUser.id)
      .single();

    if (!profile) throw new Error('Profile not found');

    const resumeText = buildResumeText(profile);
    const currentSkills = (profile.skills ?? []) as string[];
    const targetRoles = (profile.target_roles ?? []) as string[];

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o',
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You are a career advisor helping someone strengthen their resume skills section.

Analyze the resume and do two things:
1. Identify skills the person CLEARLY HAS based on their experience/projects/tools but that are NOT in their current skills list
2. Suggest additional skills commonly required for their target roles that they likely have based on their background (do not suggest skills with zero evidence in the resume)

Return JSON:
{
  "recommended_skills": [
    { "skill": "skill name", "reason": "one sentence explaining why you think they have this skill based on the resume" }
  ]
}

Rules:
- Maximum 15 recommendations
- Do NOT re-suggest skills already in their listed skills
- Skills should be specific and job-market relevant (e.g. "Stakeholder Management" not "Communication")
- Focus on skills that would improve their job matches — think about what hiring managers search for`,
        },
        {
          role: 'user',
          content: `Target roles: ${targetRoles.join(', ') || 'not specified'}\n\nRESUME:\n${resumeText}`,
        },
      ],
    });

    const result = JSON.parse(completion.choices[0].message.content!);
    return new Response(
      JSON.stringify({ data: result }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('review-resume error:', err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
