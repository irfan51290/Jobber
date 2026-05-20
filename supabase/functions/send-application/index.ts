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
  if (!authHeader) {
    return new Response(
      JSON.stringify({ error: 'Unauthorized' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader! } } },
  );

  try {
    const { applicationId, jobId, diff } = await req.json();
    if (!applicationId || !jobId) {
      return new Response(
        JSON.stringify({ error: 'Missing applicationId or jobId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }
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
    const { error: updateError } = await supabase
      .from('applications')
      .update({ status: 'applied' })
      .eq('id', applicationId)
      .eq('user_id', authUser.id);
    if (updateError) throw new Error(`Failed to record application: ${updateError.message}`);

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
