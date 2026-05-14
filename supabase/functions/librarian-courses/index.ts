import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const body = await req.json();

    // Search mode: lookup by course code
    if (body.mode === 'search') {
      const code = String(body.course_code || '').trim();
      if (!code) return json({ error: 'course_code required' }, 400);
      const { data, error } = await supabase
        .from('library_courses')
        .select('*')
        .ilike('course_code', code)
        .order('created_at', { ascending: false });
      if (error) return json({ error: error.message }, 500);
      return json({ courses: data || [] });
    }

    // Create / upsert mode
    const tribe = String(body.tribe || '').trim();
    const program = String(body.program || '').trim();
    const year = Number(body.year);
    const semester = Number(body.semester);
    const course_name = String(body.course_name || '').trim();
    const course_code = body.course_code ? String(body.course_code).trim() : null;

    if (!tribe || !program || !course_name || !Number.isFinite(year) || !Number.isFinite(semester)) {
      return json({ error: 'tribe, program, year, semester, course_name are required' }, 400);
    }

    const { data: existing } = await supabase
      .from('library_courses')
      .select('*')
      .eq('tribe', tribe).eq('program', program).eq('year', year)
      .eq('semester', semester).eq('course_name', course_name)
      .maybeSingle();

    if (existing) {
      // Backfill course_code if missing
      if (course_code && !existing.course_code) {
        await supabase.from('library_courses').update({ course_code }).eq('id', existing.id);
        existing.course_code = course_code;
      }
      return json({ course: existing });
    }

    const { data: created, error } = await supabase
      .from('library_courses')
      .insert({ tribe, program, year, semester, course_name, course_code, created_by: user.id })
      .select().single();

    if (error) return json({ error: error.message }, 500);
    return json({ course: created });
  } catch (e: any) {
    return json({ error: e?.message || 'Server error' }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
