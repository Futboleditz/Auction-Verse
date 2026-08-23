import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const FOOTBALL_DATA_API_KEY = Deno.env.get("FOOTBALL_DATA_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const norm = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/\b(fc|cf|afc|ud|cd|club de futbol|football club)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
const nullableNumber = (value: unknown) => value === null || value === undefined || value === "" ? null : (Number.isFinite(Number(value)) ? Number(value) : null);
const statusMap: Record<string,string> = {
  SCHEDULED:"scheduled", TIMED:"scheduled",
  IN_PLAY:"live", LIVE:"live", PAUSED:"live", EXTRA_TIME:"live", PENALTY_SHOOTOUT:"live",
  FINISHED:"finished", AWARDED:"finished",
  POSTPONED:"postponed", SUSPENDED:"suspended", CANCELLED:"cancelled"
};
let requestsUsed = 0;

async function authorized(req: Request) {
  const supplied = req.headers.get("x-cron-token") ?? "";
  if (!supplied) return false;
  const { data, error } = await supabase.from("internal_service_tokens").select("token").eq("name", "sync-football-fixtures-fd").maybeSingle();
  return !error && !!data?.token && supplied === data.token;
}

async function fdGet(path: string) {
  const r = await fetch(`https://api.football-data.org/v4${path}`, {
    headers: {
      "X-Auth-Token": FOOTBALL_DATA_API_KEY!,
      "X-Unfold-Lineups": "true",
      "X-Unfold-Subs": "true",
      "X-Unfold-Goals": "true",
      "X-Unfold-Bookings": "true"
    }
  });
  requestsUsed++;
  let body: any = null;
  try { body = await r.json(); } catch { body = await r.text(); }
  if (!r.ok) throw new Error(`football-data.org HTTP ${r.status}: ${typeof body === "string" ? body : JSON.stringify(body)}`);
  return body;
}

async function competitionByName(name: string) {
  const { data, error } = await supabase.from("football_competitions").select("id,name").eq("name", name).single();
  if (error) throw error;
  return data;
}

const fuzzyTeamMatch = (candidateName: string, aliases: string[]) => {
  const candidate = norm(candidateName);
  if (!candidate) return false;
  return aliases.some((alias) => {
    if (!alias) return false;
    if (alias === candidate) return true;
    if (alias.length < 5 || candidate.length < 5) return false;
    return candidate.startsWith(`${alias} `) || alias.startsWith(`${candidate} `);
  });
};

async function resolveTeam(fdTeam: any, competitionId: string) {
  const fdId = Number(fdTeam?.id);
  if (!Number.isFinite(fdId)) throw new Error(`Invalid football-data team: ${JSON.stringify(fdTeam)}`);
  const byId = await supabase.from("football_teams").select("id,name,pitch_team_id,football_data_team_id").eq("football_data_team_id", fdId).maybeSingle();
  if (byId.error) throw byId.error;
  if (byId.data) return byId.data;

  const { data: candidates, error } = await supabase.from("football_teams").select("id,name,pitch_team_id,football_data_team_id").eq("competition_id", competitionId);
  if (error) throw error;
  const aliases = [fdTeam?.name, fdTeam?.shortName, fdTeam?.tla].filter(Boolean).map(norm).filter(Boolean);
  const exactMatches = (candidates ?? []).filter((t: any) => aliases.includes(norm(t.name)));
  let chosen: any = null;
  if (exactMatches.length === 1) chosen = exactMatches[0];
  else if (exactMatches.length > 1) chosen = exactMatches.find((x: any) => !!x.pitch_team_id) ?? exactMatches[0];

  if (!chosen) {
    const fuzzyMatches = (candidates ?? []).filter((t: any) => fuzzyTeamMatch(t.name, aliases));
    if (fuzzyMatches.length === 1) chosen = fuzzyMatches[0];
    else if (fuzzyMatches.length > 1) chosen = fuzzyMatches.find((x: any) => !!x.pitch_team_id) ?? fuzzyMatches[0];
  }

  if (chosen) {
    const { data: updated, error: uErr } = await supabase.from("football_teams").update({ football_data_team_id: fdId }).eq("id", chosen.id).select("id,name,pitch_team_id,football_data_team_id").single();
    if (uErr) throw uErr;
    return updated;
  }

  const { data: inserted, error: iErr } = await supabase.from("football_teams").insert({ external_api_id: `fd:${fdId}`, football_data_team_id: fdId, competition_id: competitionId, name: fdTeam?.shortName || fdTeam?.name || `FD Team ${fdId}` }).select("id,name,pitch_team_id,football_data_team_id").single();
  if (iErr) throw iErr;
  return inserted;
}

function normalizeSubstitutions(m: any) {
  const homeFdId = Number(m?.homeTeam?.id);
  const awayFdId = Number(m?.awayTeam?.id);
  return (Array.isArray(m?.substitutions) ? m.substitutions : []).map((sub: any) => {
    const teamId = Number(sub?.team?.id);
    const teamSide = teamId === homeFdId ? "home" : teamId === awayFdId ? "away" : null;
    return {
      teamSide,
      minute: nullableNumber(sub?.minute),
      injuryTime: nullableNumber(sub?.injuryTime),
      playerOut: sub?.playerOut ?? null,
      playerIn: sub?.playerIn ?? null,
      team: sub?.team ?? null
    };
  });
}

const fixtureKey = (competitionId: string, homeId: string, awayId: string, utcDate: string) => `${competitionId}:${homeId}:${awayId}:${utcDate.slice(0,10)}`;

async function upsertFixture(m: any, competition: any) {
  const home = await resolveTeam(m.homeTeam, competition.id);
  const away = await resolveTeam(m.awayTeam, competition.id);
  const fdMatchId = Number(m.id);
  const utcDate = new Date(m.utcDate).toISOString();
  const mappedStatus = statusMap[String(m.status ?? "")] ?? String(m.status ?? "unknown").toLowerCase();
  const roundLabel = m.stage ? String(m.stage) : null;
  const gameweek = nullableNumber(m.matchday);
  const homeScore = nullableNumber(m?.score?.fullTime?.home);
  const awayScore = nullableNumber(m?.score?.fullTime?.away);
  const minute = nullableNumber(m?.minute);
  const injuryTime = nullableNumber(m?.injuryTime);
  const key = fixtureKey(competition.id, home.id, away.id, utcDate);

  const byFd = await supabase.from("football_matches").select("id,external_api_id,pitch_match_id,home_score,away_score").eq("football_data_match_id", fdMatchId).maybeSingle();
  if (byFd.error) throw byFd.error;
  let existing = byFd.data;

  if (!existing) {
    const byCanonical = await supabase.from("football_matches").select("id,external_api_id,pitch_match_id,home_score,away_score").eq("canonical_fixture_key", key).maybeSingle();
    if (byCanonical.error) throw byCanonical.error;
    existing = byCanonical.data;
  }

  if (!existing) {
    const start = new Date(new Date(utcDate).getTime() - 6 * 3600_000).toISOString();
    const end = new Date(new Date(utcDate).getTime() + 6 * 3600_000).toISOString();
    const { data: nearby, error: nErr } = await supabase.from("football_matches")
      .select("id,external_api_id,pitch_match_id,match_date,football_data_match_id,home_score,away_score")
      .eq("competition_id", competition.id)
      .eq("home_team_id", home.id)
      .eq("away_team_id", away.id)
      .gte("match_date", start)
      .lte("match_date", end)
      .order("pitch_match_id", { ascending: false, nullsFirst: false });
    if (nErr) throw nErr;
    existing = (nearby ?? [])[0] ?? null;
  }

  const payload: any = {
    football_data_match_id: fdMatchId,
    competition_id: competition.id,
    home_team_id: home.id,
    away_team_id: away.id,
    match_date: utcDate,
    status: mappedStatus,
    gameweek,
    round_label: roundLabel,
    fixture_source: "football-data.org",
    fixture_last_synced_at: new Date().toISOString(),
    match_minute: minute,
    injury_time: injuryTime,
    venue: m?.venue ?? null,
    home_formation: m?.homeTeam?.formation ?? null,
    away_formation: m?.awayTeam?.formation ?? null,
    home_lineup: Array.isArray(m?.homeTeam?.lineup) ? m.homeTeam.lineup : [],
    away_lineup: Array.isArray(m?.awayTeam?.lineup) ? m.awayTeam.lineup : [],
    home_bench: Array.isArray(m?.homeTeam?.bench) ? m.homeTeam.bench : [],
    away_bench: Array.isArray(m?.awayTeam?.bench) ? m.awayTeam.bench : [],
    substitutions: normalizeSubstitutions(m),
    goals: Array.isArray(m?.goals) ? m.goals : [],
    bookings: Array.isArray(m?.bookings) ? m.bookings : [],
    live_data_last_synced_at: new Date().toISOString()
  };
  if (homeScore !== null) payload.home_score = homeScore;
  if (awayScore !== null) payload.away_score = awayScore;

  if (existing) {
    const { data, error } = await supabase.from("football_matches").update(payload).eq("id", existing.id).select("id,pitch_match_id,football_data_match_id,canonical_fixture_key").single();
    if (error) throw error;
    return { action: "updated", id: data.id, pitchMatchId: data.pitch_match_id, footballDataMatchId: data.football_data_match_id, canonicalFixtureKey: data.canonical_fixture_key };
  }

  payload.external_api_id = `fd:${fdMatchId}`;
  payload.home_score = homeScore;
  payload.away_score = awayScore;
  const { data, error } = await supabase.from("football_matches").insert(payload).select("id,pitch_match_id,football_data_match_id,canonical_fixture_key").single();
  if (error) throw error;
  return { action: "inserted", id: data.id, pitchMatchId: data.pitch_match_id, footballDataMatchId: data.football_data_match_id, canonicalFixtureKey: data.canonical_fixture_key };
}

async function syncCompetition(code: string, name: string, dateFrom: string, dateTo: string) {
  const competition = await competitionByName(name);
  const payload = await fdGet(`/competitions/${code}/matches?dateFrom=${dateFrom}&dateTo=${dateTo}`);
  const matches = Array.isArray(payload?.matches) ? payload.matches : [];
  let inserted = 0, updated = 0;
  const errors: any[] = [];
  for (const m of matches) {
    try { const r = await upsertFixture(m, competition); if (r.action === "inserted") inserted++; else updated++; }
    catch (e) { errors.push({ matchId: m?.id, error: e instanceof Error ? e.message : String(e) }); }
  }
  return { code, competition: name, matchesReturned: matches.length, inserted, updated, errors };
}

serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  if (!(await authorized(req))) return json({ error: "Unauthorized" }, 401);
  if (!FOOTBALL_DATA_API_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Missing FOOTBALL_DATA_API_KEY or Supabase secrets" }, 500);
  requestsUsed = 0;
  try {
    const body = await req.json().catch(() => ({}));
    const now = new Date();
    const dateFrom = body?.dateFrom ?? new Date(now.getTime() - 2 * 86400_000).toISOString().slice(0,10);
    const dateTo = body?.dateTo ?? new Date(now.getTime() + 21 * 86400_000).toISOString().slice(0,10);
    const targets = [["PL","Premier League"],["PD","La Liga"],["CL","UEFA Champions League"]];
    const results = [];
    for (const [code,name] of targets) results.push(await syncCompetition(code, name, dateFrom, dateTo));
    return json({ status: "success", provider: "football-data.org", dateFrom, dateTo, requestsUsed, results });
  } catch (e) {
    console.error(e);
    return json({ error: "Fixture sync failed", detail: e instanceof Error ? e.message : String(e), requestsUsed }, 500);
  }
});
