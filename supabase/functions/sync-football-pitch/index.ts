import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { resolvePitchMinutes } from "./minutes.ts";
import { hasCompleteFinalPitchBatch } from "./completion.ts";

const PITCH_API_KEY = Deno.env.get("PITCH_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const num = (v: unknown) => { const x = Number(v ?? 0); return Number.isFinite(x) ? x : 0; };
const nullableNumber = (v: unknown) => v === null || v === undefined || v === "" ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const errText = (e: unknown) => e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
let requestsUsed = 0;

async function authorized(req: Request) {
  const supplied = req.headers.get("x-cron-token") ?? "";
  if (!supplied) return false;
  const { data, error } = await supabase.from("internal_service_tokens").select("token").eq("name", "sync-football-pitch").maybeSingle();
  if (error || !data?.token) return false;
  return supplied === data.token;
}

async function pitchGet(path: string) {
  const r = await fetch(`https://api.pitchapi.dev${path}`, { headers: { "X-API-KEY": PITCH_API_KEY! } });
  requestsUsed++;
  const body = await r.json();
  if (!r.ok) throw new Error(`Pitch API HTTP ${r.status}: ${JSON.stringify(body)}`);
  return body?.data ?? body;
}

function flattenStats(blocks: any[]) {
  const out: Record<string, { value: number; total?: number }> = {};
  for (const block of Array.isArray(blocks) ? blocks : []) {
    const stats = block?.stats ?? {};
    for (const entry of Object.values(stats) as any[]) {
      const key = entry?.key;
      const stat = entry?.stat;
      if (!key || !stat) continue;
      out[key] = { value: num(stat.value), total: stat.total == null ? undefined : num(stat.total) };
    }
  }
  return out;
}

function deepFindNumber(obj: any, keys: string[]): number {
  if (!obj || typeof obj !== "object") return 0;
  for (const [k, v] of Object.entries(obj)) {
    if (keys.includes(k) && typeof v === "number") return v;
    const nested = deepFindNumber(v, keys);
    if (nested) return nested;
  }
  return 0;
}

function positionFromId(id: unknown): string | null {
  const p = Number(id);
  if (!Number.isFinite(p)) return null;
  if (p === 0) return "GK";
  if (p === 1) return "DEF";
  if (p === 2) return "MID";
  if (p === 3) return "FWD";
  if (p < 20) return "GK";
  if (p < 50) return "DEF";
  if (p < 100) return "MID";
  return "FWD";
}

function positionMap(lineups: any) {
  const map = new Map<string, string>();
  for (const side of [lineups?.home, lineups?.away]) {
    for (const p of [...(side?.starters ?? []), ...(side?.subs ?? [])]) {
      const pos = positionFromId(p?.position_id ?? p?.player?.position_id);
      const playerId = p?.player_id ?? p?.player?.id ?? p?.id;
      if (playerId && pos) map.set(String(playerId), pos);
    }
  }
  return map;
}

function eventMap(events: any[]) {
  const map = new Map<string, { yellow: number; red: number; own: number }>();
  const seen = new Set<string>();
  const recentOwn = new Map<string, number>();
  for (const e of Array.isArray(events) ? events : []) {
    const id = e?.player?.id ?? e?.player_id;
    if (!id) continue;
    const minute = num(e?.minute);
    const t = norm(e?.event_type);
    const exactKey = `${id}|${t}|${minute}|${e?.minute_added ?? 0}|${e?.is_own_goal === true}|${e?.is_penalty === true}`;
    if (seen.has(exactKey)) continue;
    seen.add(exactKey);
    const cur = map.get(String(id)) ?? { yellow: 0, red: 0, own: 0 };
    if (t.includes("yellow")) cur.yellow++;
    if (t.includes("red")) cur.red++;
    if (e?.is_own_goal === true) {
      const last = recentOwn.get(String(id));
      if (last == null || Math.abs(last - minute) > 2) {
        cur.own++;
        recentOwn.set(String(id), minute);
      }
    }
    map.set(String(id), cur);
  }
  return map;
}

function normalizedPerson(p: any) {
  const raw = p?.player ?? p ?? {};
  const id = raw?.id ?? p?.player_id ?? p?.id ?? null;
  const name = raw?.name ?? p?.player_name ?? p?.name ?? null;
  if (!id && !name) return null;
  return {
    id,
    name,
    position: positionFromId(p?.position_id ?? raw?.position_id),
    shirtNumber: nullableNumber(p?.shirt_number ?? p?.shirtNumber ?? p?.number ?? raw?.shirt_number ?? raw?.number),
  };
}

function normalizedLineup(side: any, key: "starters" | "subs") {
  return (Array.isArray(side?.[key]) ? side[key] : []).map(normalizedPerson).filter(Boolean);
}

function normalizedSubstitutions(events: any[], match: any) {
  const homeId = String(match?.home_team?.id ?? "");
  const awayId = String(match?.away_team?.id ?? "");
  const out: any[] = [];
  for (const e of Array.isArray(events) ? events : []) {
    const type = norm(e?.event_type ?? e?.type);
    if (!type.includes("sub")) continue;
    const playerOut = normalizedPerson(e?.player_out ?? e?.out_player ?? e?.player ?? e?.playerOut);
    const playerIn = normalizedPerson(e?.player_in ?? e?.in_player ?? e?.related_player ?? e?.playerIn);
    if (!playerOut || !playerIn) continue;
    const eventTeamId = String(e?.team?.id ?? e?.team_id ?? "");
    out.push({
      teamSide: eventTeamId === homeId ? "home" : eventTeamId === awayId ? "away" : null,
      minute: nullableNumber(e?.minute),
      injuryTime: nullableNumber(e?.minute_added ?? e?.injury_time),
      playerOut,
      playerIn,
    });
  }
  return out;
}

function leagueCountry(l: any): string {
  return norm(l?.country?.name ?? l?.country_name ?? l?.country ?? l?.area?.name ?? l?.region?.name ?? "");
}

async function ensureTargetLeagueMappings() {
  const { data: comps, error } = await supabase.from("football_competitions").select("id,name,pitch_league_id").in("name", ["Premier League", "La Liga", "UEFA Champions League"]);
  if (error) throw error;
  const missing = (comps ?? []).filter((c: any) => !c.pitch_league_id);
  if (!missing.length) return comps ?? [];
  const leaguesPayload = await pitchGet("/v1/leagues");
  const leagues = Array.isArray(leaguesPayload) ? leaguesPayload : Array.isArray(leaguesPayload?.leagues) ? leaguesPayload.leagues : [];
  for (const comp of missing) {
    const target = norm(comp.name);
    let candidates = leagues.filter((l: any) => {
      const n = norm(l?.name);
      if (target === "la liga") return n === "la liga" || n === "laliga";
      if (target === "uefa champions league") return n === "uefa champions league" || n === "champions league";
      if (target === "premier league") return n === "premier league";
      return false;
    });
    if (target === "premier league" && candidates.length > 1) {
      const england = candidates.filter((l: any) => { const c = leagueCountry(l); return c.includes("england") || c.includes("united kingdom") || c === "uk"; });
      if (england.length === 1) candidates = england;
    }
    if (target === "la liga" && candidates.length > 1) {
      const spain = candidates.filter((l: any) => leagueCountry(l).includes("spain"));
      if (spain.length === 1) candidates = spain;
    }
    if (target === "uefa champions league" && candidates.length > 1) {
      const uefa = candidates.filter((l: any) => leagueCountry(l).includes("europe") || leagueCountry(l).includes("uefa"));
      if (uefa.length === 1) candidates = uefa;
    }
    if (candidates.length === 1 && candidates[0]?.id) {
      const { error: uErr } = await supabase.from("football_competitions").update({ pitch_league_id: String(candidates[0].id) }).eq("id", comp.id);
      if (uErr) throw uErr;
      comp.pitch_league_id = String(candidates[0].id);
    }
  }
  return comps ?? [];
}

async function resolveCompetition(league: any) {
  const pitchId = String(league?.id ?? "");
  const pitchName = String(league?.name ?? "");
  let q = await supabase.from("football_competitions").select("id,name,pitch_league_id").eq("pitch_league_id", pitchId).maybeSingle();
  if (q.error) throw q.error;
  if (q.data) return q.data;
  const { data: comps, error } = await supabase.from("football_competitions").select("id,name,pitch_league_id").in("name", ["Premier League", "La Liga", "UEFA Champions League"]);
  if (error) throw error;
  let found: any = null;
  if (norm(pitchName) === "la liga" || norm(pitchName) === "laliga") found = (comps ?? []).find((c: any) => c.name === "La Liga");
  if (norm(pitchName) === "uefa champions league" || norm(pitchName) === "champions league") found = (comps ?? []).find((c: any) => c.name === "UEFA Champions League");
  if (norm(pitchName) === "premier league") {
    const c = leagueCountry(league);
    if (c.includes("england") || c.includes("united kingdom") || c === "uk") found = (comps ?? []).find((x: any) => x.name === "Premier League");
  }
  if (!found) throw new Error(`No Auction Verse competition mapping for Pitch league ${pitchName} (${pitchId})`);
  const { data: updated, error: upErr } = await supabase.from("football_competitions").update({ pitch_league_id: pitchId }).eq("id", found.id).select("id,name,pitch_league_id").single();
  if (upErr) throw upErr;
  return updated;
}

async function resolveTeam(team: any, competitionId: string) {
  const pitchId = String(team?.id ?? "");
  let { data, error } = await supabase.from("football_teams").select("id,name").eq("pitch_team_id", pitchId).maybeSingle();
  if (error) throw error;
  if (data) return data;
  const { data: candidates, error: cErr } = await supabase.from("football_teams").select("id,name").eq("competition_id", competitionId);
  if (cErr) throw cErr;
  const match = (candidates ?? []).find((t: any) => norm(t.name) === norm(team?.name));
  if (match) {
    const { data: updated, error: uErr } = await supabase.from("football_teams").update({ pitch_team_id: pitchId }).eq("id", match.id).select("id,name").single();
    if (uErr) throw uErr;
    return updated;
  }
  const { data: inserted, error: iErr } = await supabase.from("football_teams").insert({ external_api_id: `pitch:${pitchId}`, pitch_team_id: pitchId, competition_id: competitionId, name: team?.name }).select("id,name").single();
  if (iErr) throw iErr;
  return inserted;
}

async function resolvePlayer(p: any, teamId: string, position: string | null) {
  const pitchId = String(p?.id ?? "");
  let { data, error } = await supabase.from("football_players").select("id,name,position,team_id").eq("pitch_player_id", pitchId).maybeSingle();
  if (error) throw error;
  if (data) {
    if ((position && data.position !== position) || data.team_id !== teamId) {
      const { data: updated, error: uErr } = await supabase.from("football_players").update({ team_id: teamId, position: position ?? data.position }).eq("id", data.id).select("id,name,position").single();
      if (uErr) throw uErr;
      return updated;
    }
    return data;
  }
  const { data: teamMatches, error: tmErr } = await supabase.from("football_players").select("id,name,position").eq("team_id", teamId);
  if (tmErr) throw tmErr;
  let match = (teamMatches ?? []).find((x: any) => norm(x.name) === norm(p?.name));
  if (!match) {
    const { data: globalMatches, error: gmErr } = await supabase.from("football_players").select("id,name,position,team_id").ilike("name", String(p?.name ?? ""));
    if (gmErr) throw gmErr;
    if ((globalMatches ?? []).length === 1) match = globalMatches![0];
  }
  if (match) {
    const { data: updated, error: uErr } = await supabase.from("football_players").update({ pitch_player_id: pitchId, team_id: teamId, position: position ?? match.position }).eq("id", match.id).select("id,name,position").single();
    if (uErr) throw uErr;
    return updated;
  }
  const { data: inserted, error: iErr } = await supabase.from("football_players").insert({ external_api_id: `pitch:${pitchId}`, pitch_player_id: pitchId, team_id: teamId, name: p?.name, position }).select("id,name,position").single();
  if (iErr) throw iErr;
  return inserted;
}

async function resolveMatch(match: any, competitionId: string, homeTeamId: string, awayTeamId: string) {
  const pitchId = String(match.id);
  const { data: byPitch, error: pErr } = await supabase.from("football_matches").select("id,football_data_match_id,match_date").eq("pitch_match_id", pitchId).maybeSingle();
  if (pErr) throw pErr;
  if (byPitch) {
    const patch: any = { competition_id: competitionId, home_team_id: homeTeamId, away_team_id: awayTeamId, status: match.status };
    if (!byPitch.football_data_match_id) patch.match_date = match.time_utc;
    const hs = nullableNumber(match?.score_home); const as = nullableNumber(match?.score_away);
    if (hs !== null) patch.home_score = hs; if (as !== null) patch.away_score = as;
    const { data, error } = await supabase.from("football_matches").update(patch).eq("id", byPitch.id).select("id").single();
    if (error) throw error;
    return data;
  }

  const t = new Date(match.time_utc).getTime();
  const from = new Date(t - 6 * 60 * 60 * 1000).toISOString();
  const to = new Date(t + 6 * 60 * 60 * 1000).toISOString();
  const { data: candidates, error: cErr } = await supabase.from("football_matches")
    .select("id,football_data_match_id,fixture_source,match_date")
    .eq("competition_id", competitionId)
    .eq("home_team_id", homeTeamId)
    .eq("away_team_id", awayTeamId)
    .gte("match_date", from)
    .lte("match_date", to)
    .order("football_data_match_id", { ascending: false, nullsFirst: false });
  if (cErr) throw cErr;

  const existing = (candidates ?? [])[0];
  if (existing) {
    const patch: any = { pitch_match_id: pitchId, status: match.status };
    if (!existing.football_data_match_id) patch.match_date = match.time_utc;
    const hs = nullableNumber(match?.score_home); const as = nullableNumber(match?.score_away);
    if (hs !== null) patch.home_score = hs; if (as !== null) patch.away_score = as;
    const { data, error } = await supabase.from("football_matches").update(patch).eq("id", existing.id).select("id").single();
    if (error) throw error;
    return data;
  }

  const roundLabel = match.round_name ?? null;
  const roundNum = typeof roundLabel === "string" ? Number((roundLabel.match(/\d+/g) ?? []).at(-1)) : NaN;
  const { data, error } = await supabase.from("football_matches").insert({ external_api_id: `pitch:${pitchId}`, pitch_match_id: pitchId, competition_id: competitionId, home_team_id: homeTeamId, away_team_id: awayTeamId, match_date: match.time_utc, status: match.status, gameweek: Number.isInteger(roundNum) ? roundNum : null, round_label: roundLabel, home_score: nullableNumber(match?.score_home), away_score: nullableNumber(match?.score_away) }).select("id").single();
  if (error) throw error;
  return data;
}

async function persistPitchLiveData(dbMatchId: string, match: any, lineups: any, events: any[]) {
  const homeLineup = normalizedLineup(lineups?.home, "starters");
  const awayLineup = normalizedLineup(lineups?.away, "starters");
  const homeBench = normalizedLineup(lineups?.home, "subs");
  const awayBench = normalizedLineup(lineups?.away, "subs");
  const substitutions = normalizedSubstitutions(events, match);
  const patch: any = { live_data_last_synced_at: new Date().toISOString() };
  const hs = nullableNumber(match?.score_home); const as = nullableNumber(match?.score_away);
  if (hs !== null) patch.home_score = hs;
  if (as !== null) patch.away_score = as;
  const venue = match?.venue?.name ?? match?.venue_name ?? match?.stadium?.name ?? null;
  if (venue) patch.venue = String(venue);
  const homeFormation = lineups?.home?.formation ?? lineups?.home?.formation_name ?? null;
  const awayFormation = lineups?.away?.formation ?? lineups?.away?.formation_name ?? null;
  if (homeFormation) patch.home_formation = String(homeFormation);
  if (awayFormation) patch.away_formation = String(awayFormation);
  if (homeLineup.length) patch.home_lineup = homeLineup;
  if (awayLineup.length) patch.away_lineup = awayLineup;
  if (homeBench.length) patch.home_bench = homeBench;
  if (awayBench.length) patch.away_bench = awayBench;
  if (substitutions.length) patch.substitutions = substitutions;
  const { error } = await supabase.from("football_matches").update(patch).eq("id", dbMatchId);
  if (error) throw error;
}

async function alreadyFinalSynced(matchId: string) {
  const { data: m, error } = await supabase.from("football_matches").select("id,status").eq("pitch_match_id", matchId).maybeSingle();
  if (error) throw error;
  if (!m) return false;
  const status = norm(m.status);
  if (!(status.includes("finish") || status === "ft" || status === "aet" || status === "pen")) return false;
  const { data: rows, error: cErr } = await supabase.from("football_match_stats").select("raw_pitch_data").eq("match_id", m.id);
  if (cErr) throw cErr;
  return hasCompleteFinalPitchBatch(rows ?? []);
}

async function syncMatch(matchId: string) {
  const match = await pitchGet(`/v1/matches/${matchId}`);
  const playersPayload = await pitchGet(`/v1/matches/${matchId}/players`);
  const lineups = await pitchGet(`/v1/matches/${matchId}/lineups`);
  const eventsPayload = await pitchGet(`/v1/matches/${matchId}/events`);
  let advanced: any = null;
  try { advanced = await pitchGet(`/v1/matches/${matchId}/advanced/players`); } catch (_) { advanced = null; }
  const competition = await resolveCompetition(match.league);
  const homeTeam = await resolveTeam(match.home_team, competition.id);
  const awayTeam = await resolveTeam(match.away_team, competition.id);
  const teamIds = new Map<string, string>([[String(match.home_team.id), homeTeam.id], [String(match.away_team.id), awayTeam.id]]);
  const dbMatch = await resolveMatch(match, competition.id, homeTeam.id, awayTeam.id);
  const pitchEvents = eventsPayload?.events ?? [];
  await persistPitchLiveData(dbMatch.id, match, lineups, pitchEvents);
  const posMap = positionMap(lineups);
  const evMap = eventMap(pitchEvents);
  const advancedRows = Array.isArray(advanced) ? advanced : Array.isArray(advanced?.players) ? advanced.players : [];
  const advancedByPlayer = new Map<string, any>();
  for (const a of advancedRows) { const id = String(a?.player?.id ?? a?.player_id ?? a?.id ?? ""); if (id) advancedByPlayer.set(id, a); }
  const playerRows = Array.isArray(playersPayload) ? playersPayload : Array.isArray(playersPayload?.players) ? playersPayload.players : [];
  const eligibleRows = playerRows.filter((item: any) => item?.player?.id && item?.team_id
    && Array.isArray(item?.stats) && item.stats.length > 0 && teamIds.has(String(item.team_id)));
  if (!eligibleRows.length) throw new Error("Pitch returned no player stats; match remains pending sync");
  const syncMarker = { sync_batch: crypto.randomUUID(), sync_expected_rows: eligibleRows.length,
    sync_finished: statusPriority(match.status) === 1 };
  let rows = 0;
  for (const item of eligibleRows) {
    if (!item?.player?.id || !item?.team_id || !Array.isArray(item?.stats) || item.stats.length === 0) continue;
    const pitchPlayerId = String(item.player.id);
    const dbTeamId = teamIds.get(String(item.team_id));
    if (!dbTeamId) continue;
    const position = posMap.get(pitchPlayerId) ?? positionFromId(item?.position_id) ?? null;
    const dbPlayer = await resolvePlayer(item.player, dbTeamId, position);
    const s = flattenStats(item.stats);
    const ev = evMap.get(pitchPlayerId) ?? { yellow: 0, red: 0, own: 0 };
    const adv = advancedByPlayer.get(pitchPlayerId) ?? {};
    const minutes = resolvePitchMinutes(s.minutes_played?.value, adv.minutes_played);
    const isHome = String(item.team_id) === String(match.home_team.id);
    const conceded = isHome ? num(match.score_away) : num(match.score_home);
    const accuratePasses = num(s.accurate_passes?.value);
    const totalPasses = num(s.accurate_passes?.total);
    const groundWon = num(s.ground_duels_won?.value);
    const groundTotal = num(s.ground_duels_won?.total);
    const aerialWon = num(s.aerials_won?.value);
    const aerialTotal = num(s.aerials_won?.total);
    const dispossessed = num(s.dispossessed?.value);
    const miscontrols = deepFindNumber(adv, ["miscontrols"]);
    const keyPasses = deepFindNumber(adv, ["key_passes", "keyPasses"]);
    const normalizedRaw = { ...syncMarker, provider: "pitch", pitch_player_id: pitchPlayerId, minutesPlayed: minutes, goals: num(s.goals?.value), goalAssist: num(s.assists?.value), penaltyWon: num(s.penalties_won?.value), penaltyMiss: num(s.missed_penalty?.value), saves: num(s.saves?.value), goodHighClaim: num(s.keeper_high_claim?.value), punches: num(s.punches?.value), errorLeadToAGoal: num(s.errors_led_to_goal?.value), totalClearance: num(s.clearances?.value), blockedScoringAttempt: num(s.shot_blocks?.value), interceptionWon: num(s.interceptions?.value), wonTackle: num(s["matchstats.headers.tackles"]?.value), challengeLost: num(s.dribbled_past?.value), wasFouled: num(s.was_fouled?.value), accuratePass: accuratePasses, totalPass: totalPasses, possessionLostCtrl: miscontrols + dispossessed, dispossessed, totalOffside: num(s.Offsides?.value), bigChanceMissed: num(s.big_chance_missed_title?.value), fouls: num(s.fouls?.value), penaltyConceded: num(s.conceded_penalties?.value), pitch_stats: item.stats, pitch_advanced: adv };
    const row = { match_id: dbMatch.id, player_id: dbPlayer.id, minutes_played: minutes, goals: num(s.goals?.value), assists: num(s.assists?.value), clean_sheet: minutes >= 60 && conceded === 0, saves: num(s.saves?.value), penalty_saves: num(s.saved_penalties?.value), penalty_misses: num(s.missed_penalty?.value), yellow_cards: ev.yellow, red_cards: ev.red, own_goals: ev.own, defensive_actions: num(s.defensive_actions?.value), recoveries: num(s.recoveries?.value), shots_on_target: num(s.ShotsOnTarget?.value), shots_off_target: num(s.ShotsOffTarget?.value), big_chances_created: num(s.big_chance_created_team_title?.value), key_passes: keyPasses || num(s.chances_created?.value), successful_dribbles: num(s.dribbles_succeeded?.value), accurate_crosses: num(s.accurate_crosses?.value), accurate_long_balls: num(s.long_balls_accurate?.value), hit_woodwork: num(s.shots_woodwork?.value), fouls_drawn: num(s.was_fouled?.value), accurate_passes: accuratePasses, passing_accuracy_percent: totalPasses > 0 ? accuratePasses / totalPasses * 100 : 0, possession_lost: miscontrols + dispossessed, dispossessed, ground_duels_won: groundWon, ground_duels_lost: Math.max(0, groundTotal - groundWon), aerial_duels_won: aerialWon, aerial_duels_lost: Math.max(0, aerialTotal - aerialWon), offside: num(s.Offsides?.value), big_chances_missed: num(s.big_chance_missed_title?.value), fouls_committed: num(s.fouls?.value), penalty_conceded: num(s.conceded_penalties?.value), conceded_goals: conceded, raw_api_data: item, raw_pitch_data: normalizedRaw };
    const { error: statsErr } = await supabase.from("football_match_stats").upsert(row, { onConflict: "match_id,player_id" });
    if (statsErr) throw statsErr;
    rows++;
  }
  return { matchId, competition: competition.name, status: match.status, playersReturned: playerRows.length, statsRowsUpserted: rows, databaseMatchId: dbMatch.id };
}

function statusPriority(s: unknown) {
  const x = norm(s);
  if (x.includes("live") || x.includes("progress") || x.includes("half") || x.includes("extra")) return 0;
  if (x.includes("finish") || x === "ft" || x === "aet" || x === "pen") return 1;
  return 9;
}

async function autoSync() {
  const comps = await ensureTargetLeagueMappings();
  const mapped = (comps ?? []).filter((c: any) => c.pitch_league_id);
  const allowed = new Set(mapped.map((c: any) => String(c.pitch_league_id)));
  const now = new Date();
  const dates = [-1, 0, 1].map(offset => new Date(now.getTime() + offset * 86400000).toISOString().slice(0, 10));
  const discovered = new Map<string, any>();
  for (const date of dates) {
    const d = await pitchGet(`/v1/date/${date}`);
    const matches = Array.isArray(d?.matches) ? d.matches : Array.isArray(d) ? d : [];
    for (const m of matches) {
      const leagueId = String(m?.league?.id ?? m?.league_id ?? "");
      if (!allowed.has(leagueId)) continue;
      const p = statusPriority(m?.status);
      if (p < 9 && m?.id) discovered.set(String(m.id), m);
    }
  }
  const candidates = [...discovered.values()].sort((a: any, b: any) => statusPriority(a?.status) - statusPriority(b?.status));
  const selected: any[] = [];
  for (const m of candidates) {
    if (selected.length >= 6) break;
    const p = statusPriority(m?.status);
    if (p === 1 && await alreadyFinalSynced(String(m.id))) continue;
    selected.push(m);
  }
  const results = [];
  const failures = [];
  for (const m of selected) {
    try { results.push(await syncMatch(String(m.id))); }
    catch (e) { failures.push({ matchId: String(m.id), error: errText(e) }); }
  }
  return { mode: "auto", datesChecked: dates, mappedCompetitions: mapped.map((c: any) => ({ name: c.name, pitchLeagueId: c.pitch_league_id })), discoveredTargetMatches: discovered.size, selectedMatchIds: selected.map((m: any) => String(m.id)), results, failures };
}

serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  if (!(await authorized(req))) return json({ error: "Unauthorized" }, 401);
  if (!PITCH_API_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Missing PITCH_API_KEY or Supabase secrets" }, 500);
  requestsUsed = 0;
  try {
    const body = await req.json();
    if (body?.auto === true) {
      const result = await autoSync();
      return json({ status: "success", provider: "pitch", requestsUsed, ...result });
    }
    const ids = body?.matchIds;
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 10 || ids.some((x: unknown) => !/^m_[A-Za-z0-9]+$/.test(String(x)))) return json({ error: "Provide {auto:true} or matchIds as 1-10 Pitch match IDs." }, 400);
    const results = [];
    for (const id of ids) results.push(await syncMatch(String(id)));
    return json({ status: "success", provider: "pitch", requestsUsed, results });
  } catch (e) {
    console.error(e);
    return json({ error: "Pitch sync failed", detail: errText(e), requestsUsed }, 500);
  }
});
