import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import OpenAI from 'https://esm.sh/openai@4.28.0';
import { extractText, getDocumentProxy } from 'npm:unpdf@0.12.1';

const openai = new OpenAI({ apiKey: Deno.env.get('OPENAI_API_KEY')! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function extractTextFromBytes(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text ?? '';
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { resumeText, resumePdfBase64, resumeUrl } = await req.json() as {
      resumeText?: string;
      resumePdfBase64?: string;
      resumeUrl?: string;
    };

    let textToAnalyse = resumeText ?? '';

    if (!textToAnalyse && resumeUrl) {
      const res = await fetch(resumeUrl);
      if (!res.ok) throw new Error(`Failed to fetch resume: ${res.status}`);
      const buffer = await res.arrayBuffer();
      textToAnalyse = await extractTextFromBytes(new Uint8Array(buffer));
    }

    if (!textToAnalyse && resumePdfBase64) {
      const binaryStr = atob(resumePdfBase64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      textToAnalyse = await extractTextFromBytes(bytes);
    }

    if (!textToAnalyse || textToAnalyse.trim().length < 50) {
      return new Response(
        JSON.stringify({ error: 'Could not extract text from PDF' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Cap input to avoid exceeding GPT-4o context limits for very long resumes
    const MAX_CHARS = 12000;
    if (textToAnalyse.length > MAX_CHARS) {
      textToAnalyse = textToAnalyse.slice(0, MAX_CHARS);
    }

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o',
      response_format: { type: 'json_object' },
      temperature: 0,
      max_tokens: 1500,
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
- summary (string — a cover letter body of 3-4 sentences, written as if addressing a hiring manager in a job application email. STRICTLY first person. Start with a sentence about who you are and your background, follow with 1-2 sentences on your key strengths and what value you bring, end with a sentence expressing enthusiasm for the opportunity. Use [Company] as a placeholder where the company name would go. Example opening: "I am a software engineer with 5 years of experience building..." NEVER use third person (no "He", "She", "They", or the candidate's name).)
- suggested_roles (string[] — 3-5 role titles that match their background well)
- career_switch_roles (string[] — 2-3 roles their skills transfer to but aren't their primary track)

Be precise. Do not fabricate information. If a field is not in the resume, return null.`,
        },
        {
          role: 'user',
          content: textToAnalyse,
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
