import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import OpenAI from 'https://esm.sh/openai@4.28.0';

const openai = new OpenAI({ apiKey: Deno.env.get('OPENAI_API_KEY')! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ScoreDimension { score: number; max: number; comment: string; }
interface ScoreBreakdown {
  keyword_match: ScoreDimension;
  skills_alignment: ScoreDimension;
  experience_relevance: ScoreDimension;
  summary_quality: ScoreDimension;
  completeness: ScoreDimension;
  quantified_achievements: ScoreDimension;
  education_fit: ScoreDimension;
}

// ── Deterministic scoring helpers ────────────────────────────

const STOP_WORDS = new Set([
  'a','an','the','and','or','but','in','on','at','to','for','of','with','by','from',
  'up','about','into','through','during','is','are','was','were','be','been','being',
  'have','has','had','do','does','did','will','would','could','should','may','might',
  'we','you','they','he','she','it','this','that','these','those','i','my','your',
  'our','their','its','who','which','what','when','where','how','all','both','each',
  'more','most','other','some','such','no','not','only','same','so','than','too',
  'very','just','as','if','also','any','work','working','team','role','position',
  'job','company','must','strong','excellent','good','great','well','key','preferred',
  'required','ability','experience','skills','knowledge','understanding','looking',
  'seeking','join','help','using','use','make','need','across','within','between',
]);

function stem(word: string): string {
  if (word.length < 5) return word;
  if (word.endsWith('tion')) return word.slice(0, -4);
  if (word.endsWith('ment')) return word.slice(0, -4);
  if (word.endsWith('ness')) return word.slice(0, -4);
  if (word.endsWith('ing') && word.length > 6) return word.slice(0, -3);
  if (word.endsWith('ers')) return word.slice(0, -3);
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.endsWith('ed') && word.length > 5) return word.slice(0, -2);
  if (word.endsWith('er') && word.length > 5) return word.slice(0, -2);
  if (word.endsWith('ly') && word.length > 5) return word.slice(0, -2);
  if (word.endsWith('s') && word.length > 5) return word.slice(0, -1);
  return word;
}

function extractKeywords(text: string): string[] {
  return [...new Set(
    text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 3 && !STOP_WORDS.has(w))
      .map(stem),
  )];
}


function countQuantified(bullets: string[]): number {
  return bullets.filter(b => /\d/.test(b)).length;
}

function normalizeScore(breakdown: ScoreBreakdown): number {
  const dims = Object.values(breakdown) as ScoreDimension[];
  const total = dims.reduce((s, d) => s + d.score, 0);
  const maxTotal = dims.reduce((s, d) => s + d.max, 0);
  return Math.round((total / maxTotal) * 10 * 10) / 10;
}

interface ScoreInput {
  summary: string;
  skills: string[];
  experienceText: string;
  allBullets: string[];
  educationText: string;
  hasExperience: boolean;
  hasEducation: boolean;
  hasContact: boolean;
}

function computeScore(input: ScoreInput, job: any): {
  score: number;
  score_breakdown: ScoreBreakdown;
  improvement_tips: string[];
} {
  const jobDesc = ((job.description as string) ?? '').slice(0, 3000);
  const jobKeywords = extractKeywords(jobDesc);
  const jobText = jobDesc.toLowerCase();

  const resumeAllText = `${input.summary} ${input.skills.join(' ')} ${input.experienceText} ${input.educationText}`;
  const resumeKeywords = new Set(extractKeywords(resumeAllText));

  // Cap at top 25 job keywords for matching
  const cap = Math.min(jobKeywords.length, 25);
  const topJobKeywords = jobKeywords.slice(0, cap);

  // 1. Keyword Match (max 1.5) — top job keywords found anywhere in resume
  const matchedKeywords = topJobKeywords.filter(k => resumeKeywords.has(k));
  const keywordScore = Math.round(Math.min(1.5, (matchedKeywords.length / Math.max(cap, 1)) * 1.5 * 1.4) * 10) / 10;

  // 2. Skills Alignment (max 2.0) — resume skills found in job description (stemmed)
  const jobKeywordsSet = new Set(jobKeywords); // already stemmed
  const skillsLower = input.skills.map(s => s.toLowerCase());
  const matchedSkills = skillsLower.filter(s => {
    const stemmed = stem(s.replace(/[^\w\s]/g, ' ').trim());
    return jobText.includes(s) || jobKeywordsSet.has(stemmed);
  });
  const skillScore = Math.round(Math.min(2.0, (matchedSkills.length / Math.max(skillsLower.length, 1)) * 2.0 * 1.3) * 10) / 10;

  // 3. Experience Relevance (max 2.5) — job keywords found in experience text
  const expKeywords = new Set(extractKeywords(input.experienceText));
  const expMatched = topJobKeywords.filter(k => expKeywords.has(k));
  const expRatio = expMatched.length / Math.max(cap, 1);
  const experienceScore = Math.round(Math.min(2.5, expRatio * 2.5 * 1.6) * 10) / 10;

  // 4. Summary Quality (max 1.0) — job keywords found in summary
  const sumKeywords = new Set(extractKeywords(input.summary));
  const sumMatched = topJobKeywords.filter(k => sumKeywords.has(k));
  const sumRatio = sumMatched.length / Math.max(Math.min(cap, 15), 1);
  const summaryScore = Math.round(Math.min(1.0, sumRatio * 1.0 * 2.0) * 10) / 10;

  // 5. Quantified Achievements (max 1.0) — bullets containing numbers
  const quantCount = countQuantified(input.allBullets);
  const quantScore = Math.round(Math.min(1.0, (quantCount / Math.max(input.allBullets.length, 1)) * 1.4) * 10) / 10;

  // 6. Completeness (max 1.0) — rule-based section checks
  let completeness = 0;
  if (input.summary?.length > 20) completeness += 0.25;
  if (input.hasExperience) completeness += 0.30;
  if (input.skills.length >= 3) completeness += 0.20;
  if (input.hasEducation) completeness += 0.15;
  if (input.hasContact) completeness += 0.10;
  const completenessScore = Math.round(completeness * 10) / 10;

  // 7. Education Fit (max 1.0) — education keywords in job description
  const eduKeywords = extractKeywords(input.educationText);
  const eduMatched = eduKeywords.filter(k => jobText.includes(k));
  const educationScore = Math.round(Math.min(1.0, (eduMatched.length / Math.max(Math.min(eduKeywords.length, 10), 1)) * 1.5) * 10) / 10;

  const breakdown: ScoreBreakdown = {
    keyword_match: {
      score: keywordScore,
      max: 1.5,
      comment: `Matched ${matchedKeywords.length} of ${cap} key job terms`,
    },
    skills_alignment: {
      score: skillScore,
      max: 2.0,
      comment: `${matchedSkills.length} of ${skillsLower.length} skills appear in the job description`,
    },
    experience_relevance: {
      score: experienceScore,
      max: 2.5,
      comment: `${expMatched.length} of ${cap} job terms found in your experience and projects`,
    },
    summary_quality: {
      score: summaryScore,
      max: 1.0,
      comment: `${sumMatched.length} job terms found in your professional summary`,
    },
    completeness: {
      score: completenessScore,
      max: 1.0,
      comment: completenessScore >= 0.9 ? 'Resume is comprehensive'
        : completenessScore >= 0.6 ? 'Some sections could be more complete'
        : 'Several important sections are missing or thin',
    },
    quantified_achievements: {
      score: quantScore,
      max: 1.0,
      comment: `${quantCount} of ${input.allBullets.length} bullet points contain measurable results`,
    },
    education_fit: {
      score: educationScore,
      max: 1.0,
      comment: `${eduMatched.length} education-related terms match the job description`,
    },
  };

  const tips: string[] = [];

  const missingKeywords = topJobKeywords.filter(k => !resumeKeywords.has(k)).slice(0, 5);
  if (keywordScore < 1.0 && missingKeywords.length > 0) {
    tips.push(`Add these key job terms to your resume: ${missingKeywords.join(', ')}`);
  }
  if (skillScore < 1.5) {
    tips.push(matchedSkills.length === 0
      ? 'None of your listed skills appear in the job description — rephrase to match the job terminology'
      : `Highlight these matched skills more prominently: ${matchedSkills.slice(0, 4).join(', ')}`);
  }
  if (quantScore < 0.6) {
    tips.push(`Only ${quantCount}/${input.allBullets.length} bullets have measurable results — add numbers, percentages, or dollar amounts`);
  }
  if (expRatio < 0.3) {
    tips.push('Rephrase experience bullets to use more of the same terminology as the job description');
  }
  if (sumRatio < 0.2) {
    tips.push('Update your summary to directly reference the key requirements of this role');
  }
  if (completenessScore < 0.8) {
    tips.push('Strengthen your resume by completing missing sections (summary, skills, or education)');
  }

  return { score: normalizeScore(breakdown), score_breakdown: breakdown, improvement_tips: tips };
}

// ── Resume text builders ─────────────────────────────────────

function buildResumeText(profile: any): string {
  const pd = profile.profile_data ?? {};
  const lines: string[] = [];
  lines.push(`Name: ${profile.name}`);
  if (profile.current_role) lines.push(`Role: ${profile.current_role}`);
  if (profile.years_experience != null) lines.push(`Experience: ${profile.years_experience} years`);
  if ((profile.skills as string[])?.length) lines.push(`Skills: ${(profile.skills as string[]).join(', ')}`);
  if (pd.experience?.length) {
    lines.push('\nEXPERIENCE:');
    for (const exp of pd.experience) {
      lines.push(`- ${exp.title} at ${exp.company} (${exp.start_date} – ${exp.end_date ?? 'Present'})`);
      for (const b of exp.bullets ?? []) lines.push(`  • ${b}`);
    }
  }
  if (pd.education?.length) {
    lines.push('\nEDUCATION:');
    for (const edu of pd.education) {
      lines.push(`- ${[edu.degree, edu.field].filter(Boolean).join(' in ')} at ${edu.institution}`);
    }
  }
  if (pd.projects?.length) {
    lines.push('\nPROJECTS:');
    for (const proj of pd.projects) {
      lines.push(`- ${proj.name}: ${proj.description}`);
      for (const b of proj.bullets ?? []) lines.push(`  • ${b}`);
    }
  }
  if (pd.tools?.length) lines.push(`\nTools: ${pd.tools.join(', ')}`);
  if (pd.languages?.length) lines.push(`Languages: ${pd.languages.join(', ')}`);
  if (pd.courses?.length) lines.push(`\nCourses/Certifications: ${pd.courses.join(', ')}`);
  if (pd.internships?.length) {
    lines.push('\nINTERNSHIPS:');
    for (const exp of pd.internships) {
      lines.push(`- ${exp.title} at ${exp.company} (${exp.start_date} – ${exp.end_date ?? 'Present'})`);
      for (const b of exp.bullets ?? []) lines.push(`  • ${b}`);
    }
  }
  return lines.join('\n');
}


function tailoredScoreInput(profile: any, diff: any): ScoreInput {
  const pd = profile.profile_data ?? {};
  const summary = diff.summary?.tailored ?? profile.cover_letter_template ?? '';
  const skills = diff.skills_reordered?.length ? diff.skills_reordered : (profile.skills ?? []);
  const experienceText = [
    ...(pd.experience ?? []).map((e: any, i: number) => {
      const t = diff.bullets?.find((b: any) => b.section === 'Experience' && b.index === i);
      const bullets = t?.tailored_bullets ?? e.bullets ?? [];
      return `${e.title} at ${e.company}: ${bullets.join('. ')}`;
    }),
    ...(pd.projects ?? []).map((p: any, i: number) => {
      const t = diff.bullets?.find((b: any) => b.section === 'Projects' && b.index === i);
      const bullets = t?.tailored_bullets ?? p.bullets ?? [];
      return `${p.name}: ${p.description}. ${bullets.join('. ')}`;
    }),
  ].join('\n');
  const allBullets = [
    ...(pd.experience ?? []).flatMap((e: any, i: number) => {
      const t = diff.bullets?.find((b: any) => b.section === 'Experience' && b.index === i);
      return t?.tailored_bullets ?? e.bullets ?? [];
    }),
    ...(pd.projects ?? []).flatMap((p: any, i: number) => {
      const t = diff.bullets?.find((b: any) => b.section === 'Projects' && b.index === i);
      return t?.tailored_bullets ?? p.bullets ?? [];
    }),
    ...(pd.internships ?? []).flatMap((e: any) => e.bullets ?? []),
  ];
  return {
    summary,
    skills,
    experienceText,
    allBullets,
    educationText: (pd.education ?? []).map((e: any) => `${e.degree ?? ''} ${e.field ?? ''} ${e.institution ?? ''}`).join(' '),
    hasExperience: (pd.experience?.length ?? 0) > 0,
    hasEducation: (pd.education?.length ?? 0) > 0,
    hasContact: !!(profile.email || profile.phone),
  };
}

function draftToScoreInput(draft: any): ScoreInput {
  return {
    summary: draft.summary ?? '',
    skills: draft.skills ?? [],
    experienceText: [
      ...(draft.experience ?? []).map((e: any) => `${e.title} at ${e.company}: ${(e.bullets ?? []).join('. ')}`),
      ...(draft.projects ?? []).map((p: any) => `${p.name}: ${p.description}. ${(p.bullets ?? []).join('. ')}`),
    ].join('\n'),
    allBullets: [
      ...(draft.experience ?? []).flatMap((e: any) => e.bullets ?? []),
      ...(draft.projects ?? []).flatMap((p: any) => p.bullets ?? []),
    ],
    educationText: (draft.education ?? []).map((e: any) => `${e.degree ?? ''} ${e.field ?? ''} ${e.institution ?? ''}`).join(' '),
    hasExperience: (draft.experience?.length ?? 0) > 0,
    hasEducation: (draft.education?.length ?? 0) > 0,
    hasContact: true,
  };
}

// ── Main handler ─────────────────────────────────────────────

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
    const body = await req.json() as {
      jobId: string;
      improvementContext?: { currentScore: number; tips: string[] };
      scoreOnly?: boolean;
      editedDraft?: any;
      matchScore?: number;
    };
    const { jobId, improvementContext, scoreOnly, editedDraft, matchScore } = body;

    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) throw new Error('Unauthorized');

    // ── Score-only path (after user edits) ──────────────────
    if (scoreOnly && editedDraft) {
      const { data: job } = await supabase
        .from('jobs').select('title, company, description').eq('id', jobId).single();
      if (!job) throw new Error('Job not found');

      let result;
      try {
        result = computeScore(draftToScoreInput(editedDraft), job);
      } catch (err) {
        console.error('Scoring error:', err);
        result = { score: 0, score_breakdown: null, improvement_tips: [] as string[] };
      }
      return new Response(
        JSON.stringify({ data: result }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ── Full tailor path ─────────────────────────────────────
    const [{ data: profile }, { data: job }] = await Promise.all([
      supabase.from('users')
        .select('master_resume_url, cover_letter_template, name, email, phone, skills, current_role, years_experience, profile_data')
        .eq('id', authUser.id).single(),
      supabase.from('jobs')
        .select('title, company, description, skills').eq('id', jobId).single(),
    ]);

    if (!profile || !job) throw new Error('Profile or job not found');
    if (!profile.master_resume_url) throw new Error('No master resume uploaded');

    const resumeText = buildResumeText(profile);
    const coverLetter = profile.cover_letter_template
      ?? `Dear Hiring Manager,\n\nI am interested in the ${job.title} position at ${job.company}.\n\nRegards,\n${profile.name}`;

    const improvementInstruction = improvementContext
      ? `\n\nPREVIOUS SCORE: ${improvementContext.currentScore}/10. You must make meaningful changes to improve the score. Specific weaknesses to fix:\n${improvementContext.tips.map((t: string) => `- ${t}`).join('\n')}`
      : '';

    const pd = profile.profile_data ?? {};
    const expEntries = (pd.experience ?? []) as any[];
    const projEntries = (pd.projects ?? []) as any[];

    // Build explicit entry manifest so GPT knows exactly what to return
    const entryManifest = [
      ...expEntries.map((e: any, i: number) => {
        const count = (e.bullets ?? []).length;
        return count > 0 ? `Experience[${i}] — "${e.title} at ${e.company}" — ${count} bullet${count > 1 ? 's' : ''}` : null;
      }),
      ...projEntries.map((p: any, i: number) => {
        const count = (p.bullets ?? []).length;
        return count > 0 ? `Projects[${i}] — "${p.name}" — ${count} bullet${count > 1 ? 's' : ''}` : null;
      }),
    ].filter(Boolean).join('\n');

    const tailorPrompt = `You are an expert resume tailoring assistant. Your task has two parts: (1) reason through why the candidate's background is relevant to this role, then (2) rewrite their resume to make those connections explicit.

STEP 1 — ANALYSE THE FIT:
Read the job description carefully. Identify the top 5–7 requirements or responsibilities the role needs.
Then for each experience and project entry, determine: which specific job requirements does this entry address, and how?
This reasoning drives everything else — write it into the "connections" field.

STEP 2 — REWRITE ALL BULLETS:
Using the connections you identified, rewrite EVERY bullet for every entry in ENTRIES TO TAILOR.
For each bullet, ask: "How does this fact show I can do what this job needs?" Then write that answer as the bullet.
Use the job description's exact terminology. Connect the candidate's real work to real job requirements.

RULES:
- You MUST return tailored_bullets for every entry listed in ENTRIES TO TAILOR — no skipping
- EVERY bullet MUST be meaningfully rewritten. Do not return any bullet unchanged
- Do NOT invent experience, companies, job titles, or tools not in the master resume
- Do NOT add or remove bullets — tailored_bullets must have the exact same count as listed
- Do NOT use placeholder text like [Company] — use the actual company name
- If a bullet has a number/metric, preserve or improve it; if not, add one if the fact supports it
- For skills_reordered: select only the 8–12 most relevant skills for THIS specific role. You MUST copy skill names EXACTLY as they appear in the CANDIDATE'S SKILLS LIST — do not rephrase, merge, or invent any skill not in that list
- The summary MUST truthfully represent who the candidate actually is — their real role, title, and background. Do NOT claim they are a profession or specialist they are not (e.g. do not call an Operations Manager a "DevOps engineer"). Instead, frame their real experience as relevant to this role. The summary should say "my background in X makes me well-suited for this role" not pretend they have a different career history

BULLET REWRITING EXAMPLES:
JD requires: "Automate repetitive processes"
Original: "Built internal tools to reduce manual reporting time"
Tailored: "Automated manual reporting workflows using custom tooling, cutting processing time by ~60%"

JD requires: "Collaborate with cross-functional stakeholders"
Original: "Worked with marketing and sales on campaign planning"
Tailored: "Led cross-functional collaboration with marketing and sales stakeholders to plan and execute campaigns"

SCORING RUBRIC — optimize for these:
1. Experience Relevance (2.5pts): Job keywords appear in experience/project bullets
2. Skills Alignment (2.0pts): Resume skills match the job description
3. Keyword Match (1.5pts): Resume uses same terms as the job description
4. Summary Quality (1.0pt): Summary directly addresses this role's requirements
5. Quantified Achievements (1.0pt): Bullets contain numbers, percentages, or outcomes
6. Completeness (1.0pt): All sections are substantive
7. Education Fit (1.0pt): Education is relevant to the role${improvementInstruction}

Return JSON only:
{
  "connections": [
    {
      "section": "Experience",
      "index": 0,
      "entry": "Job title at Company",
      "why": "One or two sentences explaining exactly how this experience maps to what this role needs — be specific about which job requirements it satisfies."
    }
  ],
  "summary": { "original": "...", "tailored": "..." } | null,
  "bullets": [
    { "section": "Experience", "index": 0, "tailored_bullets": ["bullet 1", "bullet 2", "bullet 3"] },
    { "section": "Projects", "index": 0, "tailored_bullets": ["bullet 1"] }
  ],
  "skills_reordered": ["most relevant skill", "second most relevant", "...up to 12 max"],
  "cover_letter": { "original": "...", "tailored": "..." } | null
}`;

    // Tailor first, then score against the rewritten content
    const tailorCompletion = await openai.chat.completions.create({
      model: 'gpt-4o',
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: tailorPrompt },
        {
          role: 'user',
          content: `MASTER RESUME:\n${resumeText}\n\nCOVER LETTER TEMPLATE:\n${coverLetter}\n\nCANDIDATE'S SKILLS LIST (skills_reordered MUST only use names from this list, copied exactly):\n${(profile.skills as string[] ?? []).join(', ')}\n\nJOB TITLE: ${job.title}\nCOMPANY: ${job.company}\nJOB DESCRIPTION:\n${(job.description as string).slice(0, 5000)}\n\nENTRIES TO TAILOR (you MUST return tailored_bullets for ALL of these):\n${entryManifest}`,
        },
      ],
    });

    const diff = JSON.parse(tailorCompletion.choices[0].message.content!);

    let scoreResult;
    try { scoreResult = computeScore(tailoredScoreInput(profile, diff), job); }
    catch (err) { console.error('Scoring error (non-fatal):', err); scoreResult = { score: 0, score_breakdown: null, improvement_tips: [] as string[] }; }

    // Blend deterministic tailoring score with the card match score for consistency
    if (matchScore != null && scoreResult.score > 0) {
      const matchContrib = (matchScore / 100) * 10;
      scoreResult.score = Math.round((0.65 * scoreResult.score + 0.35 * matchContrib) * 10) / 10;
    }

    diff.score = scoreResult.score;
    diff.score_breakdown = scoreResult.score_breakdown;
    diff.improvement_tips = scoreResult.improvement_tips;

    return new Response(
      JSON.stringify({ data: diff }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('tailor-resume error:', err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
