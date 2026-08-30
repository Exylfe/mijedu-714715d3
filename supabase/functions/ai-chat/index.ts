import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1";
const EMBED_MODEL = "google/gemini-embedding-001";
const CHAT_MODEL = "google/gemini-2.5-flash";
const MAX_ATTACHED_CHARS = 30_000;

// Server-side rate limits (backstop for direct API callers — the
// client caps are cosmetic and bypassable). Limits apply per user.
const AI_MINUTE_LIMIT = 5; // requests per rolling minute
const AI_SESSION_LIMIT = 3; // questions per chat session id (24h window)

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

import { corsHeaders } from "../_shared/cors.ts";

serve(async (req) => {
  const headers = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers });

  const jsonErr = (error: string, status: number) =>
    new Response(JSON.stringify({ error }), {
      status,
      headers: { ...headers, "Content-Type": "application/json" },
    });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return jsonErr("Unauthorized", 401);
    const token = authHeader.replace("Bearer ", "");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userErr } = await authClient.auth.getUser(token);
    if (userErr || !userData?.user) return jsonErr("Unauthorized", 401);

    // Server-side rate limiting (backstop). Fails OPEN if the RPC is
    // missing (migration not pushed yet) so the endpoint keeps working.
    const tickUsage = async (scope: string, limit: number, windowSeconds: number): Promise<boolean> => {
      try {
        const { data, error } = await authClient.rpc("ai_usage_tick", {
          p_scope: scope,
          p_limit: limit,
          p_window_seconds: windowSeconds,
        });
        if (error) return true;
        return data?.[0]?.allowed !== false;
      } catch {
        return true;
      }
    };

    const { query, courseId, history, attachedText, attachedName, sessionId } = await req.json();
    if (!query || typeof query !== "string") return jsonErr("Query is required", 400);

    if (!(await tickUsage("min", AI_MINUTE_LIMIT, 60))) {
      return jsonErr("AI rate limit reached. Please try again in a moment.", 429);
    }
    if (typeof sessionId === "string" && sessionId.trim()) {
      const allowed = await tickUsage(`session:${sessionId.trim().slice(0, 64)}`, AI_SESSION_LIMIT, 24 * 60 * 60);
      if (!allowed) {
        return jsonErr(
          `You've reached the limit of ${AI_SESSION_LIMIT} questions per session. Clear the chat to start a new session, or contact mijeduhelp@gmail.com.`,
          429,
        );
      }
    }

    // Free-tier daily cap applies to tutor-style requests (course context or
    // an attached document). Plain chit-chat keeps the per-session cap only.
    const isTutorRequest = Boolean(courseId) || Boolean(attachedText);
    let dailyRemaining = -1;
    if (isTutorRequest) {
      const serviceClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const quota = await consumeDailyTutorQuota(authClient, serviceClient, userData.user.id);
      if (!quota.allowed) {
        return jsonErr(
          quota.unavailable ? "AI usage service unavailable. Please try again shortly." : DAILY_LIMIT_MESSAGE,
          429,
        );
      }
      dailyRemaining = quota.exempt ? -1 : quota.remaining;
    }

    let systemPrompt = SYSTEM_PROMPT;

    // RAG for course knowledge
    if (courseId) {
      try {
        const sb = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const queryEmbedding = await embedQuery(query);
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
      headers: { ...headers, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
    });
  } catch (e) {
    console.error("Edge function error:", e);
    return jsonErr("Internal server error", 500);
  }
});
