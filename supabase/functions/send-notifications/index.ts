import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  try {
    // Get all users with push tokens
    const { data: users } = await supabase
      .from('users')
      .select('id, profile_data')
      .not('profile_data->push_token', 'is', null);

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    // Hoist count query above the user loop
    const { count } = await supabase
      .from('jobs')
      .select('*', { count: 'exact', head: true })
      .gte('fetched_at', today.toISOString());

    const messages = [];
    for (const user of users ?? []) {
      const pushToken = (user.profile_data as any)?.push_token;
      if (!pushToken) continue;

      if (count && count > 0) {
        messages.push({
          to: pushToken,
          title: 'New matches waiting',
          body: `${count} new jobs match your profile — start swiping`,
          sound: 'default',
        });
      }
    }

    if (messages.length > 0) {
      const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(messages),
      });

      if (!pushRes.ok) {
        const errText = await pushRes.text();
        throw new Error(`Expo push API error: ${errText}`);
      }
    }

    return new Response(
      JSON.stringify({ sent: messages.length }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
