import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

import { corsHeaders } from '../_shared/cors.ts';

const AI_GATEWAY = 'https://ai.gateway.lovable.dev/v1';
const EMBED_MODEL = 'openai/text-embedding-3-small';
const EMBED_DIMENSIONS = 768;
const CHAT_MODEL = 'google/gemini-2.5-flash';

Deno.serve(async (req) => {
  const headers = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) return json({ error: 'AI not configured' }, 500);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return json({ error: 'Unauthorized' }, 401);

    // Server-side rate limit (backstop): 30 requests/min per user.
    // Fails OPEN if the RPC is missing (migration not pushed yet).
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (anonKey) {
      const userClient = createClient(Deno.env.get('SUPABASE_URL')!, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      try {
        const { data, error } = await userClient.rpc('ai_usage_tick', {
          p_scope: 'min',
          p_limit: 30,
          p_window_seconds: 60,
        });
        if (!error && data?.[0]?.allowed === false) {
          return json({ error: 'Rate limited' }, 429);
        }
      } catch {
        // fail open
      }
    }

    const { courseId, query, history } = await req.json();
    if (!courseId || !query) return json({ error: 'courseId and query required' }, 400);

    // Embed query
    const embResp = await fetch(`${AI_GATEWAY}/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Lovable-API-Key': LOVABLE_API_KEY },
      body: JSON.stringify({ model: EMBED_MODEL, input: [query], dimensions: EMBED_DIMENSIONS }),
    });
    if (!embResp.ok) {
      const errTxt = await embResp.text().catch(() => '');
      console.error('Embedding failed', embResp.status, errTxt);
      if (embResp.status === 429) return json({ error: 'Rate limited', fallback: true }, 200);
      if (embResp.status === 402) return json({ error: 'AI credits exhausted', fallback: true }, 200);
       return json({ error: `Embedding failed: ${errTxt.slice(0, 300)}`, fallback: true }, 200);
    }
    const embJson = await embResp.json();
    const queryEmbedding = embJson.data[0].embedding;

    // RAG retrieval
    const { data: matches } = await supabase.rpc('match_library_chunks', {
      p_course_id: courseId,
      p_query_embedding: queryEmbedding,
      p_match_count: 6,
    });

    const context = (matches || [])
      .map((m: any, i: number) => `[Source ${i + 1}] ${m.content}`)
      .join('\n\n');

    const systemPrompt = `You are MIJEDU Librarian, a student project assistant. The SHARED COURSE KNOWLEDGE below was extracted from documents the student (or their admin) uploaded to this course. Always answer from it and cite [Source N] when you use a chunk.

You DO have the ability to read the student's uploaded documents — their text is provided below. NEVER tell the user you cannot access files, cannot read documents, or that they should paste the contents. If the knowledge below is empty, say "This course library is still processing or has no indexed documents yet — upload a document or wait a moment and try again."

If the knowledge below is non-empty but does not cover the question, you may call the google_search tool for live academic references and cite them.

SHARED COURSE KNOWLEDGE:
${context || '(no documents indexed yet for this course)'}`;

    const messages = [
      { role: 'system', content: systemPrompt },
      ...(Array.isArray(history) ? history.slice(-6) : []),
      { role: 'user', content: query },
    ];

      const resp = await fetch(`${AI_GATEWAY}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Lovable-API-Key': LOVABLE_API_KEY },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages,
        stream: true,
        tools: [{ type: 'function', function: { name: 'google_search', description: 'Search the web for live academic references', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } } }],
      }),
    });
    if (!resp.ok) {
      if (resp.status === 429) return json({ error: 'Rate limited' }, 429);
      if (resp.status === 402) return json({ error: 'AI credits exhausted' }, 402);
      return json({ error: 'Chat failed' }, 500);
    }

    return new Response(resp.body, {
      headers: {
        ...headers,
        'Content-Type': 'text/event-stream',
        'X-Sources': encodeURIComponent(JSON.stringify((matches || []).map((m: any, i: number) => ({ idx: i + 1, document_id: m.document_id, snippet: m.content.slice(0, 200) })))),
      },
    });
  } catch (e: any) {
    return json({ error: e?.message || 'Server error' }, 500);
  }
});
