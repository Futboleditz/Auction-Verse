import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const service = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const allowedOrigins = new Set([
  "https://auctionverse.in",
  "https://www.auctionverse.in",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(req: Request) {
  const origin = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://auctionverse.in",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  };
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return json(req, { error: "Service unavailable" }, 503);

  const origin = req.headers.get("origin") || "";
  if (origin && !allowedOrigins.has(origin)) return json(req, { error: "Origin not allowed" }, 403);

  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return json(req, { error: "Authentication required" }, 401);

  const { data: userResult, error: userError } = await service.auth.getUser(token);
  const user = userResult?.user;
  if (userError || !user) return json(req, { error: "Authentication required" }, 401);

  let body: any = {};
  try { body = await req.json(); } catch { return json(req, { error: "Invalid request" }, 400); }
  if (body?.confirmation !== "DELETE_MY_ACCOUNT") return json(req, { error: "Explicit deletion confirmation required" }, 400);

  try {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const anonymousEmail = `deleted-${suffix}@auctionverse.invalid`;
    const anonymousUsername = `deleted_${suffix}`;

    const { error: profileError } = await service
      .from("profiles")
      .update({
        email: anonymousEmail,
        username: anonymousUsername,
        full_name: "Deleted Manager",
        last_username_change_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);
    if (profileError) throw profileError;

    const { data: teams, error: teamsError } = await service
      .from("teams")
      .select("id")
      .eq("manager_id", user.id);
    if (teamsError) throw teamsError;
    for (const team of teams || []) {
      const label = `Deleted Manager ${String(team.id).slice(0, 6)}`;
      const { error } = await service
        .from("teams")
        .update({ team_name: label, team_logo_url: null, updated_at: new Date().toISOString() })
        .eq("id", team.id)
        .eq("manager_id", user.id);
      if (error) throw error;
    }

    const { error: deleteError } = await service.auth.admin.deleteUser(user.id);
    if (deleteError) throw deleteError;

    return json(req, { success: true });
  } catch (error) {
    console.error("delete-account failed", error instanceof Error ? error.message : "unknown error");
    return json(req, { error: "Account deletion could not be completed" }, 500);
  }
});
