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
    const { resumeText, resumePdfBase64 } = await req.json() as {
      resumeText?: string;
      resumePdfBase64?: string;
    };

    let textToAnalyse = resumeText ?? '';

    if (!textToAnalyse && resumePdfBase64) {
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
