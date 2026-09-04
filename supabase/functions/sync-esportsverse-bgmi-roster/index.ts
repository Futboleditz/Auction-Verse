import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const errText = (e: unknown) => { if (e instanceof Error) return e.message; try { return JSON.stringify(e); } catch (_) { return String(e); } };

async function authorized(req: Request) {
  const supplied = req.headers.get("x-cron-token") ?? "";
  if (!supplied) return false;
  const { data, error } = await supabase.from("internal_service_tokens").select("token").eq("name", "sync-esportsverse-bgmi-roster").maybeSingle();
  return !error && !!data?.token && supplied === data.token;
}

function assertAllowedUrl(value: unknown): URL {
  const url = new URL(String(value ?? ""));
  if (url.protocol !== "https:") throw new Error("Only HTTPS source URLs are allowed.");
  if (!["esportsverse.live", "www.esportsverse.live"].includes(url.hostname)) throw new Error("Only esportsverse.live URLs are allowed.");
  if (!url.pathname.startsWith("/tournaments/bgmi/")) throw new Error("Source must be a BGMI tournament page.");
  return url;
}

function extractBalancedArrayFrom(html: string, start: number): string {
  let depth = 0;
  for (let i = start; i < html.length; i++) {
    if (html[i] === "[") depth++;
    else if (html[i] === "]") { depth--; if (depth === 0) return html.slice(start, i + 1); }
  }
  throw new Error("Embedded array end not found.");
}

function parseEmbeddedArray(raw: string): any[] {
  const attempts = [raw, raw.replace(/\\+\"/g, '"'), raw.replace(/\\+\"/g, '"').replace(/\\\\/g, "\\")];
  let lastError = "";
  for (const candidate of attempts) {
    try { const parsed = JSON.parse(candidate); if (Array.isArray(parsed)) return parsed; }
    catch (e) { lastError = errText(e); }
  }
  throw new Error(`Unable to parse embedded roster JSON: ${lastError}`);
}

function findRosterRows(html: string): any[] {
  let cursor = 0;
  let best: any[] = [];
  while (cursor < html.length) {
    const marker = html.indexOf("players", cursor);
    if (marker < 0) break;
    cursor = marker + 7;
    const start = html.indexOf("[", marker);
    if (start < 0 || start - marker > 160) continue;
    try {
      const rows = parseEmbeddedArray(extractBalancedArrayFrom(html, start));
      const valid = rows.filter((r) => r && r.id != null && typeof r.ign === "string" && r.ign.trim() && r.team_name != null);
      if (valid.length > best.length) best = valid;
      if (valid.length >= 20 && valid.length >= Math.ceil(rows.length * 0.7)) return valid;
    } catch (_) {}
  }
  if (best.length >= 5) return best;
  throw new Error("No usable EsportsVerse BGMI roster array found.");
}

function clean(value: unknown): string | null { if (value === null || value === undefined) return null; const text = String(value).trim(); return text || null; }
function identityKey(name: unknown, team: unknown) { return `${String(name ?? "").trim().toLowerCase()}\u0000${String(team ?? "").trim().toLowerCase()}`; }
function validDate(value: unknown): string | null { const text = clean(value); return text && /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null; }

function normalizeRoster(rows: any[]) {
  const bySource = new Map<string, any>();
  for (const row of rows) {
    const sourcePlayerKey = String(row.id ?? "").trim();
    const name = clean(row.ign);
    const teamName = clean(row.team_name);
    if (!sourcePlayerKey || !name || !teamName) continue;
    bySource.set(sourcePlayerKey, {
      sourcePlayerKey, name, role: clean(row.role) ?? "player", teamName, country: clean(row.country),
      playerSlug: clean(row.slug), teamKey: row.team_id == null ? null : String(row.team_id), teamSlug: clean(row.team_slug),
      playerImage: clean(row.cloudinary_id), teamImage: clean(row.team_cloudinary_id), raw: row,
    });
  }
  return [...bySource.values()];
}

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);
  if (!(await authorized(req))) return json({ error: "Unauthorized" }, 401);
  try {
    const body = await req.json();
    const sourceUrl = assertAllowedUrl(body?.url);
    const tournamentKey = clean(body?.tournamentKey);
    const tournamentName = clean(body?.tournamentName);
    const status = String(body?.status ?? "LIVE").toUpperCase();
    if (!tournamentKey || !tournamentName) return json({ error: "tournamentKey and tournamentName are required." }, 400);
    if (!["UPCOMING", "LIVE", "COMPLETED"].includes(status)) return json({ error: "status must be UPCOMING, LIVE, or COMPLETED." }, 400);

    const response = await fetch(sourceUrl, { headers: { "User-Agent": "AuctionVerse/1.0 (+server-side esports roster sync)", Accept: "text/html,application/xhtml+xml" } });
    if (!response.ok) throw new Error(`EsportsVerse HTTP ${response.status}`);
    const roster = normalizeRoster(findRosterRows(await response.text()));
    if (!roster.length) throw new Error("Roster parser returned zero usable players.");

    const { data: tournament, error: tournamentErr } = await supabase.from("esports_tournaments").upsert({
      sport: "BGMI", provider: "esportsverse", source_key: tournamentKey, name: tournamentName, source_url: sourceUrl.toString(),
      starts_on: validDate(body?.startsOn), ends_on: validDate(body?.endsOn), status, is_launch_available: body?.isLaunchAvailable !== false,
      updated_at: new Date().toISOString(),
    }, { onConflict: "provider,sport,source_key" }).select("id,name,status").single();
    if (tournamentErr) throw tournamentErr;

    const { data: players, error: playerErr } = await supabase.from("sport_players").upsert(roster.map((r) => ({
      sport: "BGMI", name: r.name, role: r.role, real_team: r.teamName, country_or_city: r.country, base_price: 1, availability: "ACTIVE",
    })), { onConflict: "sport,name,real_team" }).select("id,name,real_team");
    if (playerErr) throw playerErr;

    const playerByIdentity = new Map<string, string>();
    for (const p of players ?? []) playerByIdentity.set(identityKey(p.name, p.real_team), p.id);
    const mapRows: any[] = [];
    const membershipRows: any[] = [];
    for (const r of roster) {
      const sportPlayerId = playerByIdentity.get(identityKey(r.name, r.teamName));
      if (!sportPlayerId) continue;
      mapRows.push({ provider: "esportsverse", sport: "BGMI", source_player_key: r.sourcePlayerKey, sport_player_id: sportPlayerId,
        source_player_slug: r.playerSlug, source_team_key: r.teamKey, source_team_name: r.teamName, last_seen_at: new Date().toISOString(),
        raw_profile: { role: r.role, country: r.country, team_slug: r.teamSlug, player_image: r.playerImage, team_image: r.teamImage } });
      membershipRows.push({ tournament_id: tournament.id, player_id: sportPlayerId, provider: "esportsverse", source_player_key: r.sourcePlayerKey,
        source_team_key: r.teamKey, source_team_name: r.teamName, source_role: r.role, is_current: true, last_seen_at: new Date().toISOString() });
    }
    if (!mapRows.length || !membershipRows.length) throw new Error("Player catalog upsert succeeded but identity mapping produced no rows.");

    const { error: mapErr } = await supabase.from("esports_player_provider_map").upsert(mapRows, { onConflict: "provider,sport,source_player_key" });
    if (mapErr) throw mapErr;
    const { error: markOldErr } = await supabase.from("esports_tournament_players").update({ is_current: false }).eq("tournament_id", tournament.id);
    if (markOldErr) throw markOldErr;
    const { error: membershipErr } = await supabase.from("esports_tournament_players").upsert(membershipRows, { onConflict: "tournament_id,player_id" });
    if (membershipErr) throw membershipErr;

    const uniqueTeams = new Set(roster.map((r) => r.teamName));
    const iglHints = roster.filter((r) => r.role.toLowerCase() === "igl");
    return json({ status: "success", provider: "esportsverse", tournamentId: tournament.id, tournament: tournament.name,
      tournamentStatus: tournament.status, playersImported: membershipRows.length, teams: uniqueTeams.size, iglHints: iglHints.length,
      sample: roster.slice(0, 8).map((r) => ({ sourcePlayerKey: r.sourcePlayerKey, player: r.name, team: r.teamName, role: r.role })) });
  } catch (e) {
    console.error(e);
    return json({ error: "EsportsVerse BGMI roster sync failed", detail: errText(e) }, 500);
  }
});
