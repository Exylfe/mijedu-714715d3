import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1";
const EMBED_MODEL = "google/gemini-embedding-001";
const CHAT_MODEL = "google/gemini-2.5-flash";
const MAX_ATTACHED_CHARS = 30_000;

const MIJEDU_KNOWLEDGE = `
## Mijedu Knowledge Base
Mijedu is a student-focused social platform (founder: Kenneth M. Saukila, contact: mijeduhelp@gmail.com).
Features: Tribes, Posts & Reactions, Bwalo marketplace, Student Shops, Rooms, Points & Leaderboard, Roles, Notifications, Stories, Verification.
`;

const SYSTEM_PROMPT = `You are Mijedu AI, the official assistant for the Mijedu student platform. You are helpful, concise, friendly, and an effective tutor.

${MIJEDU_KNOWLEDGE}

**How you handle documents and course material — IMPORTANT:**
- When the user attaches a document, the FULL extracted text of that document is included directly in this conversation as a user message. Read it and answer from it.
- When the user has selected a course, the most relevant chunks of that course's library are injected into this system prompt under "SHARED COURSE KNOWLEDGE". Answer from those chunks and cite them as [Source N].
- You DO have the ability to read uploaded documents in this app — the backend extracts the text and gives it to you. NEVER tell the user you cannot access files, cannot read documents, or that they should paste the contents. If a document was attached you will see its text; if it was not, ask them to attach it.

**Style:**
- Keep general chat answers concise (2-4 sentences) unless explaining course material, summarising a document, or solving a problem.
- Be encouraging and supportive of student learning and entrepreneurship.
`;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return jsonErr("Unauthorized", 401);
    const token = authHeader.replace("Bearer ", "");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userErr } = await authClient.auth.getUser(token);
    if (userErr || !userData?.user) return jsonErr("Unauthorized", 401);

    const { query, courseId, history, attachedText, attachedName } = await req.json();
    if (!query || typeof query !== "string") return jsonErr("Query is required", 400);

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) return jsonErr("AI service not configured", 500);

    let systemPrompt = SYSTEM_PROMPT;

    // RAG for course knowledge
    if (courseId) {
      try {
        const sb = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const embResp = await fetch(`${AI_GATEWAY}/embeddings`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model: EMBED_MODEL, input: [query] }),
        });
        if (embResp.ok) {
          const embJson = await embResp.json();
          const queryEmbedding = embJson.data?.[0]?.embedding;
          if (queryEmbedding) {
            const { data: matches } = await sb.rpc("match_library_chunks", {
              p_course_id: courseId,
              p_query_embedding: queryEmbedding,
              p_match_count: 5,
            });
            const context = (matches || [])
              .map((m: any, i: number) => `[Source ${i + 1}] ${m.content}`)
              .join("\n\n");
            if (context) {
              systemPrompt += `\n\nSHARED COURSE KNOWLEDGE (from this student's selected course):\n${context}\n\nAlways cite [Source N] when you use these chunks.`;
            }
          }
        } else {
          console.error("Embedding failed", embResp.status, await embResp.text().catch(() => ""));
        }
      } catch (e) {
        console.error("RAG failed:", e);
      }
    }

    const messages: { role: string; content: string }[] = [{ role: "system", content: systemPrompt }];

    if (Array.isArray(history)) {
      for (const msg of history.slice(-6)) {
        if (msg?.role === "user" || msg?.role === "assistant") {
          messages.push({ role: msg.role, content: String(msg.content || "") });
        }
      }
    }

    if (attachedText && typeof attachedText === "string" && attachedText.trim()) {
      const trimmed = attachedText.slice(0, MAX_ATTACHED_CHARS);
      messages.push({
        role: "user",
        content: `Here is the document the user uploaded ("${attachedName || "document"}"):\n\n${trimmed}\n\n---\nUser question: ${query}`,
      });
    } else {
      messages.push({ role: "user", content: query });
    }

    const response = await fetch(`${AI_GATEWAY}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: CHAT_MODEL, messages, stream: true, max_tokens: 1500 }),
    });

    if (!response.ok) {
      if (response.status === 429) return jsonErr("AI rate limit reached. Please try again in a moment.", 429);
      if (response.status === 402) return jsonErr("AI quota exceeded. Contact mijeduhelp@gmail.com.", 402);
      console.error("AI error", await response.text().catch(() => ""));
      return jsonErr("AI service temporarily unavailable", 502);
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
    });
  } catch (e) {
    console.error("Edge function error:", e);
    return jsonErr("Internal server error", 500);
  }
});

function jsonErr(error: string, status: number) {
  return new Response(JSON.stringify({ error }), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
