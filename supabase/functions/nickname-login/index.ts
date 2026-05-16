// Nickname-based login: resolves a nickname to its auth email server-side,
// then signs the user in with email+password and returns the session tokens.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const nickname = typeof body?.nickname === "string" ? body.nickname.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!nickname || !password) {
      return new Response(JSON.stringify({ error: "Nickname and password required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Resolve nickname -> email via SECURITY DEFINER RPC (service role).
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: emailData, error: rpcErr } = await admin.rpc("nickname_to_email", { _nickname: nickname });
    if (rpcErr) {
      console.error("nickname_to_email rpc error", rpcErr);
      return new Response(JSON.stringify({ error: "Lookup failed" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const email = emailData as string | null;
    if (!email) {
      return new Response(JSON.stringify({ error: "Invalid nickname or password" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Sign in with email + password using the anon client.
    const anon = createClient(SUPABASE_URL, ANON);
    const { data, error } = await anon.auth.signInWithPassword({ email, password });
    if (error || !data?.session) {
      return new Response(JSON.stringify({ error: "Invalid nickname or password" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        user: data.user,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("nickname-login error", e);
    return new Response(JSON.stringify({ error: "Server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
