// Super-admin only: hard-delete a user from auth + cascade clear app rows.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "unauthenticated" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Caller-scoped client to read who the caller is
    const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "invalid token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const callerId = userData.user.id;

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Verify caller is super_admin
    const { data: isSuper, error: roleErr } = await admin.rpc("is_super_admin", {
      _user_id: callerId,
    });
    if (roleErr) throw roleErr;
    if (!isSuper) {
      return new Response(JSON.stringify({ error: "permission denied" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const targetUserId: string | undefined = body?.targetUserId;
    if (!targetUserId || typeof targetUserId !== "string") {
      return new Response(JSON.stringify({ error: "targetUserId required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (targetUserId === callerId) {
      return new Response(JSON.stringify({ error: "cannot delete yourself" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Cascade-clean rows that don't have FK cascade
    const purgeTables: string[] = [
      "user_roles",
      "post_reactions",
      "post_comments",
      "post_reports",
      "post_views",
      "posts",
      "stories",
      "notifications",
      "support_messages",
      "support_threads",
      "feedback",
      "entity_follows",
      "hub_members",
      "library_messages",
      "library_chats",
      "library_documents",
      "library_chunks",
      "course_documents",
      "product_clicks",
      "product_views",
      "products",
      "student_shops",
      "brands",
      "banner_views",
      "points_history",
    ];
    for (const tbl of purgeTables) {
      const filterCol = tbl === "support_messages" ? "sender_id" : "user_id";
      const { error: delErr } = await admin.from(tbl).delete().eq(filterCol, targetUserId);
      if (delErr) console.warn(`purge ${tbl} failed`, delErr.message);
    }

    // Delete profile
    await admin.from("profiles").delete().eq("user_id", targetUserId);

    // Delete from auth
    const { error: authErr } = await admin.auth.admin.deleteUser(targetUserId);
    if (authErr) throw authErr;

    // Log
    await admin.from("admin_action_logs").insert({
      admin_id: callerId,
      target_user_id: targetUserId,
      action: "delete_user",
      details: { source: "super-admin console" },
    });

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("delete-user-account error", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
