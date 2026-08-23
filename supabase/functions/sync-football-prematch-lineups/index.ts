import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PITCH_API_KEY = Deno.env.get("PITCH_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/\b(fc|cf|afc|club|deportivo|real)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
const nullableNumber = (v: unknown) => v === null || v === undefined || v === "" ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
let requestsUsed = 0;

async function authorized(req: Request) {
  const supplied = req.headers.get("x-cron-token") ?? "";
  if (!supplied) return false;
  const { data, error } = await supabase.from("internal_service_tokens").select("token").eq("name", "sync-football-pitch").maybeSingle();
  return !error && Boolean(data?.token) && supplied === data.token;
}

async function pitchGet(path: string) {
  const response = await fetch(`https://api.pitchapi.dev${path}`, { headers: { "X-API-KEY": PITCH_API_KEY! } });
  requestsUsed++;
  const body = await response.json();
  if (!response.ok) throw new Error(`Pitch API HTTP ${response.status}: ${JSON.stringify(body)}`);
  return body?.data ?? body;
}

function person(p: any) {
  const raw = p?.player ?? p ?? {};
  const id = raw?.id ?? p?.player_id ?? p?.id ?? null;
  const name = raw?.name ?? p?.player_name ?? p?.name ?? null;
  if (!id && !name) return null;
  return {
    id,
    name,
    position: p?.position_name ?? raw?.position_name ?? null,
    shirtNumber: nullableNumber(p?.shirt_number ?? p?.shirtNumber ?? p?.number ?? raw?.shirt_number ?? raw?.number),
  };
}

function lineup(side: any, key: "starters" | "subs") {
  return (Array.isArray(side?.[key]) ? side[key] : []).map(person).filter(Boolean);
}

function findTeam(teams: any[], pitchTeam: any) {
  const pitchId = String(pitchTeam?.id ?? "");
  const byId = teams.find((t) => t.pitch_team_id && String(t.pitch_team_id) === pitchId);
  if (byId) return byId;
  const target = norm(pitchTeam?.name);
  const exact = teams.filter((t) => norm(t.name) === target);
  if (exact.length === 1) return exact[0];
  const relaxed = teams.filter((t) => {
    const n = norm(t.name);
    return n && target && (n.includes(target) || target.includes(n));
  });
  return relaxed.length === 1 ? relaxed[0] : null;
}

serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  if (!(await authorized(req))) return json({ error: "Unauthorized" }, 401);
  if (!PITCH_API_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Missing server configuration" }, 500);

  requestsUsed = 0;
  try {
    const { data: competitions, error: compErr } = await supabase
      .from("football_competitions")
      .select("id,name,pitch_league_id")
      .in("name", ["Premier League", "La Liga", "UEFA Champions League"]);
    if (compErr) throw compErr;

    const mapped = (competitions ?? []).filter((c: any) => c.pitch_league_id);
    const compByPitch = new Map(mapped.map((c: any) => [String(c.pitch_league_id), c]));
    const now = Date.now();
    const dates = [0, 1].map((offset) => new Date(now + offset * 86400000).toISOString().slice(0, 10));
    const candidates = new Map<string, any>();

    for (const date of dates) {
      const payload = await pitchGet(`/v1/date/${date}`);
      const matches = Array.isArray(payload?.matches) ? payload.matches : Array.isArray(payload) ? payload : [];
      for (const m of matches) {
        const leagueId = String(m?.league?.id ?? m?.league_id ?? "");
        if (!compByPitch.has(leagueId) || !m?.id || !m?.time_utc) continue;
        const status = String(m?.status ?? "").toLowerCase();
        if (status.includes("finish") || status.includes("live") || status.includes("progress") || status.includes("half")) continue;
        const kickoff = new Date(m.time_utc).getTime();
        const minutesToKickoff = (kickoff - now) / 60000;
        if (minutesToKickoff >= -5 && minutesToKickoff <= 75) candidates.set(String(m.id), m);
      }
    }

    const results: any[] = [];
    const failures: any[] = [];
    for (const m of [...candidates.values()].slice(0, 12)) {
      try {
        const leagueId = String(m?.league?.id ?? m?.league_id ?? "");
        const comp: any = compByPitch.get(leagueId);
        if (!comp) continue;

        const { data: teams, error: teamErr } = await supabase
          .from("football_teams")
          .select("id,name,pitch_team_id")
          .eq("competition_id", comp.id);
        if (teamErr) throw teamErr;

        const home = findTeam(teams ?? [], m.home_team);
        const away = findTeam(teams ?? [], m.away_team);
        if (!home || !away) {
          failures.push({ matchId: String(m.id), reason: "team_mapping_missing", home: m?.home_team?.name, away: m?.away_team?.name });
          continue;
        }

        const kickoff = new Date(m.time_utc).getTime();
        const from = new Date(kickoff - 6 * 60 * 60 * 1000).toISOString();
        const to = new Date(kickoff + 6 * 60 * 60 * 1000).toISOString();
        const { data: fixture, error: fixtureErr } = await supabase
          .from("football_matches")
          .select("id,pitch_match_id,football_data_match_id")
          .eq("competition_id", comp.id)
          .eq("home_team_id", home.id)
          .eq("away_team_id", away.id)
          .gte("match_date", from)
          .lte("match_date", to)
          .order("football_data_match_id", { ascending: false, nullsFirst: false })
          .limit(1)
          .maybeSingle();
        if (fixtureErr) throw fixtureErr;
        if (!fixture) {
          failures.push({ matchId: String(m.id), reason: "fixture_not_found", home: home.name, away: away.name });
          continue;
        }

        const lineups = await pitchGet(`/v1/matches/${m.id}/lineups`);
        const homeLineup = lineup(lineups?.home, "starters");
        const awayLineup = lineup(lineups?.away, "starters");
        const homeBench = lineup(lineups?.home, "subs");
        const awayBench = lineup(lineups?.away, "subs");
        const patch: any = { live_data_last_synced_at: new Date().toISOString() };
        if (!fixture.pitch_match_id) patch.pitch_match_id = String(m.id);
        const homeFormation = lineups?.home?.formation ?? lineups?.home?.formation_name ?? null;
        const awayFormation = lineups?.away?.formation ?? lineups?.away?.formation_name ?? null;
        if (homeFormation) patch.home_formation = String(homeFormation);
        if (awayFormation) patch.away_formation = String(awayFormation);
        if (homeLineup.length) patch.home_lineup = homeLineup;
        if (awayLineup.length) patch.away_lineup = awayLineup;
        if (homeBench.length) patch.home_bench = homeBench;
        if (awayBench.length) patch.away_bench = awayBench;

        const { error: updateErr } = await supabase.from("football_matches").update(patch).eq("id", fixture.id);
        if (updateErr) throw updateErr;

        results.push({ matchId: String(m.id), databaseMatchId: fixture.id, competition: comp.name, home: home.name, away: away.name, starters: homeLineup.length + awayLineup.length, bench: homeBench.length + awayBench.length });
      } catch (error) {
        failures.push({ matchId: String(m?.id ?? ""), reason: error instanceof Error ? error.message : String(error) });
      }
    }

    return json({ status: "success", mode: "prematch-lineups", requestsUsed, candidates: candidates.size, results, failures });
  } catch (error) {
    return json({ error: "Prematch lineup sync failed", detail: error instanceof Error ? error.message : String(error), requestsUsed }, 500);
  }
});