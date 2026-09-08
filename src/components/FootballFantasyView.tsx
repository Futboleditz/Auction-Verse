import { allFootballRows, footballRowsByIds } from '../lib/footballData';
import React, { useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, CalendarDays, Crown, Star, Trophy, X } from 'lucide-react';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import {
  DbLeague,
  fetchLeagueByIdFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchTeamsWithManagersFromDb,
  fetchUserTeamInLeagueFromDb,
  JoinedTeamWithManager,
} from '../lib/db';
import { FootballStandings } from './FootballStandings';

interface FootballFantasyViewProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

type PointRow = {
  match_id: string;
  player_id: string;
  team_id: string | null;
  base_points: number;
  credited_points: number | null;
  multiplier_snapshot: number | null;
  leadership_role_snapshot: string | null;
};

type Fixture = {
  id: string;
  home_team_id: string;
  away_team_id: string;
  match_date: string;
  status: string;
  gameweek: number | null;
  round_label: string | null;
  home_score: number | null;
  away_score: number | null;
};

type MatchStat = {
  match_id: string;
  player_id: string;
  minutes_played: number | null;
  goals: number | null;
  assists: number | null;
  clean_sheet: boolean | null;
  saves: number | null;
  penalty_saves: number | null;
  penalty_misses: number | null;
  yellow_cards: number | null;
  red_cards: number | null;
  own_goals: number | null;
  defensive_actions: number | null;
  recoveries: number | null;
  shots_on_target: number | null;
  shots_off_target: number | null;
  big_chances_created: number | null;
  key_passes: number | null;
  successful_dribbles: number | null;
  accurate_crosses: number | null;
  accurate_long_balls: number | null;
  hit_woodwork: number | null;
  fouls_drawn: number | null;
  accurate_passes: number | null;
  passing_accuracy_percent: number | null;
  possession_lost: number | null;
  dispossessed: number | null;
  ground_duels_won: number | null;
  ground_duels_lost: number | null;
  aerial_duels_won: number | null;
  aerial_duels_lost: number | null;
  offside: number | null;
  big_chances_missed: number | null;
  fouls_committed: number | null;
  penalty_conceded: number | null;
  conceded_goals: number | null;
  raw_pitch_data: Record<string, unknown> | null;
  raw_sofascore_data: Record<string, unknown> | null;
};

type PlayerRow = { id: string; name: string; position: string | null; team_id: string | null; photo_url: string | null };
type BreakdownItem = { label: string; value: string; points: number };

const IST_TIME_ZONE = 'Asia/Kolkata';
const COMPLETED = ['FINISHED', 'COMPLETED', 'FT', 'AET', 'PEN', 'ENDED', 'MATCH FINISHED', 'AWARDED'];
const LIVE = ['LIVE', 'IN_PLAY', 'PAUSED', 'HALFTIME', '1H', '2H', 'ET', 'EXTRA_TIME', 'PENALTY_SHOOTOUT'];

const n = (value: unknown) => Number(value || 0);
const keyOf = (matchId: string, playerId: string) => `${matchId}:${playerId}`;
const normStatus = (status: string | null | undefined) => String(status || '').trim().toUpperCase();
const isCompleted = (fixture: Fixture) => COMPLETED.includes(normStatus(fixture.status));
const isLive = (fixture: Fixture) => LIVE.includes(normStatus(fixture.status));
const hasScore = (fixture: Fixture) => fixture.home_score !== null && fixture.away_score !== null;
const creditedPoints = (row: PointRow) => row.credited_points != null ? n(row.credited_points) : n(row.base_points) * n(row.multiplier_snapshot || 1);

const formatIst = (value: string, dateOnly = false) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date TBA';
  if (dateOnly) return date.toLocaleDateString('en-IN', { timeZone: IST_TIME_ZONE, day: '2-digit', month: 'short', year: 'numeric' });
  return `${date.toLocaleDateString('en-IN', { timeZone: IST_TIME_ZONE, day: '2-digit', month: 'short', year: 'numeric' })} · ${date.toLocaleTimeString('en-IN', { timeZone: IST_TIME_ZONE, hour: 'numeric', minute: '2-digit', hour12: true })} IST`;
};

const fixtureCentre = (fixture: Fixture) => {
  if ((isCompleted(fixture) || isLive(fixture)) && hasScore(fixture)) return `${fixture.home_score} – ${fixture.away_score}`;
  if (!isCompleted(fixture) && !isLive(fixture)) {
    const date = new Date(fixture.match_date);
    return Number.isNaN(date.getTime()) ? 'vs' : `${date.toLocaleTimeString('en-IN', { timeZone: IST_TIME_ZONE, hour: 'numeric', minute: '2-digit', hour12: true })} IST`;
  }
  return 'vs';
};

function positionFlags(position: string | null | undefined) {
  const pos = String(position || '').toUpperCase();
  const gk = pos.includes('GOAL') || pos === 'GK' || pos === 'KEEPER' || pos === 'G';
  const def = pos.includes('DEF') || pos.includes('BACK') || ['CB', 'LB', 'RB', 'LWB', 'RWB', 'D'].includes(pos);
  const mid = pos.includes('MID') || ['CM', 'CAM', 'CDM', 'LM', 'RM', 'M'].includes(pos);
  return { gk, def, mid, fwd: !gk && !def && !mid };
}

const rawOf = (stat: MatchStat) => stat.raw_pitch_data || stat.raw_sofascore_data || {};
const rawN = (stat: MatchStat, key: string) => n((rawOf(stat) as Record<string, unknown>)[key]);

function scoringBreakdown(ruleset: string, position: string | null, stat: MatchStat): BreakdownItem[] {
  const { gk, def, mid, fwd } = positionFlags(position);
  const items: BreakdownItem[] = [];
  const add = (label: string, value: string, points: number) => { if (points !== 0) items.push({ label, value, points }); };
  const minutes = n(stat.minutes_played);
  const goals = Math.max(n(stat.goals), rawN(stat, 'goals'));
  const assists = Math.max(n(stat.assists), rawN(stat, 'goalAssist'));
  const saves = Math.max(n(stat.saves), rawN(stat, 'saves'));
  const penaltySaves = n(stat.penalty_saves);
  const penaltyMisses = Math.max(n(stat.penalty_misses), rawN(stat, 'penaltyMiss'));
  const yellows = n(stat.yellow_cards);
  const reds = n(stat.red_cards);
  const ownGoals = n(stat.own_goals);
  const conceded = n(stat.conceded_goals);
  const recoveries = n(stat.recoveries);
  const preciseDefensive = Math.max(
    n(stat.defensive_actions),
    rawN(stat, 'totalClearance') + rawN(stat, 'blockedScoringAttempt') + rawN(stat, 'interceptionWon') + rawN(stat, 'wonTackle'),
  );

  if (ruleset === 'AUCTIONROOM_CUSTOM') {
    add('Base', 'Appearance base', 4);
    const goalValue = gk ? 100 : def ? 60 : mid ? 55 : 50;
    add('Goals', `${goals} × ${goalValue}`, goals * goalValue);
    if (goals >= 3) add('Hat-trick bonus', '3+ goals', 50);
    else if (goals === 2) add('Brace bonus', '2 goals', 20);
    add('Assists', `${assists} × 30`, assists * 30);
    if (minutes >= 60) add('Minutes', '60+ minutes', 15);
    else if (minutes > 0) add('Minutes', 'Played', 10);

    add('Penalty won', `${rawN(stat, 'penaltyWon')} × 15`, rawN(stat, 'penaltyWon') * 15);
    add('Penalty misses', `${penaltyMisses} × -25`, penaltyMisses * -25);
    add('Own goals', `${ownGoals} × -30`, ownGoals * -30);

    if (minutes >= 60 && stat.clean_sheet) add('Clean sheet', gk ? 'GK' : def ? 'DEF' : mid ? 'MID' : 'FWD', gk ? 40 : def ? 35 : mid ? 15 : 0);
    if (gk || def) add('Goals conceded', `${conceded} × -5`, conceded * -5);
    if (gk) {
      add('Saves', `${saves} × 7`, saves * 7);
      add('Penalty saves', `${penaltySaves} × 50`, penaltySaves * 50);
      const claims = rawN(stat, 'goodHighClaim') + rawN(stat, 'punches');
      add('Claims & punches', `${claims} × 5`, claims * 5);
    }
    add('Errors leading to goal', `${rawN(stat, 'errorLeadToAGoal')} × -30`, rawN(stat, 'errorLeadToAGoal') * -30);

    add('Clearances', `${rawN(stat, 'totalClearance')} × 3`, rawN(stat, 'totalClearance') * 3);
    add('Blocks', `${rawN(stat, 'blockedScoringAttempt')} × 8`, rawN(stat, 'blockedScoringAttempt') * 8);
    add('Interceptions', `${rawN(stat, 'interceptionWon')} × 6`, rawN(stat, 'interceptionWon') * 6);
    add('Tackles won', `${rawN(stat, 'wonTackle')} × 6`, rawN(stat, 'wonTackle') * 6);
    add('Ground duels won', `${n(stat.ground_duels_won)} × 3`, n(stat.ground_duels_won) * 3);
    add('Aerial duels won', `${n(stat.aerial_duels_won)} × 4`, n(stat.aerial_duels_won) * 4);
    add('Challenges lost', `${rawN(stat, 'challengeLost')} × -4`, rawN(stat, 'challengeLost') * -4);

    add('Shots on target', `${n(stat.shots_on_target)} × 11`, n(stat.shots_on_target) * 11);
    add('Shots off target', `${n(stat.shots_off_target)} × 3`, n(stat.shots_off_target) * 3);
    add('Big chances created', `${n(stat.big_chances_created)} × 18`, n(stat.big_chances_created) * 18);
    add('Key passes', `${n(stat.key_passes)} × 8`, n(stat.key_passes) * 8);
    add('Successful dribbles', `${n(stat.successful_dribbles)} × 6`, n(stat.successful_dribbles) * 6);
    add('Accurate crosses', `${n(stat.accurate_crosses)} × 4`, n(stat.accurate_crosses) * 4);
    add('Accurate long balls', `${n(stat.accurate_long_balls)} × 3`, n(stat.accurate_long_balls) * 3);
    add('Hit woodwork', `${n(stat.hit_woodwork)} × 11`, n(stat.hit_woodwork) * 11);
    const fouled = Math.max(n(stat.fouls_drawn), rawN(stat, 'wasFouled'));
    add('Fouls drawn', `${fouled} × 3`, fouled * 3);

    const accuratePasses = Math.max(n(stat.accurate_passes), rawN(stat, 'accuratePass'));
    const totalPass = rawN(stat, 'totalPass');
    const passAccuracy = n(stat.passing_accuracy_percent) > 0
      ? n(stat.passing_accuracy_percent)
      : totalPass > 0 ? (accuratePasses / totalPass) * 100 : 0;
    if (accuratePasses >= 40) add('Pass volume bonus', `${accuratePasses} accurate`, 10 + Math.floor((accuratePasses - 40) / 10) * 2);
    if (totalPass >= 25 && passAccuracy >= 83) add('Pass accuracy bonus', `${Math.round(passAccuracy)}%`, 10);

    const possessionLost = Math.max(n(stat.possession_lost), rawN(stat, 'possessionLostCtrl'));
    const possessionRate = gk ? 2 : def ? 2.5 : mid ? 2 : 1;
    add('Possession lost', `${possessionLost} × -${possessionRate}`, possessionLost * -possessionRate);
    const dispossessed = Math.max(n(stat.dispossessed), rawN(stat, 'dispossessed'));
    add('Dispossessed', `${dispossessed} × -${gk || def ? 2 : 1}`, dispossessed * -(gk || def ? 2 : 1));
    add('Ground duels lost', `${n(stat.ground_duels_lost)} × -${gk || def ? 2 : 1}`, n(stat.ground_duels_lost) * -(gk || def ? 2 : 1));
    add('Aerial duels lost', `${n(stat.aerial_duels_lost)} × -${gk || def || mid ? 2 : 1}`, n(stat.aerial_duels_lost) * -(gk || def || mid ? 2 : 1));
    const offside = Math.max(n(stat.offside), rawN(stat, 'totalOffside'));
    add('Offside', `${offside} × -${gk || def ? 3 : mid ? 2 : 1}`, offside * -(gk || def ? 3 : mid ? 2 : 1));
    const bigMissed = Math.max(n(stat.big_chances_missed), rawN(stat, 'bigChanceMissed'));
    add('Big chances missed', `${bigMissed} × -${gk || def ? 4 : mid ? 6 : 10}`, bigMissed * -(gk || def ? 4 : mid ? 6 : 10));

    add('Yellow cards', `${yellows} × -10`, yellows * -10);
    add('Red cards', `${reds} × -50`, reds * -50);
    const fouls = Math.max(n(stat.fouls_committed), rawN(stat, 'fouls'));
    add('Fouls committed', `${fouls} × -3`, fouls * -3);
    const penaltiesConceded = Math.max(n(stat.penalty_conceded), rawN(stat, 'penaltyConceded'));
    add('Penalties conceded', `${penaltiesConceded} × -20`, penaltiesConceded * -20);
    return items;
  }

  if (minutes > 0 && minutes < 60) add('Minutes', '<60 minutes', 1);
  else if (minutes >= 60) add('Minutes', '60+ minutes', 2);
  const goalValue = gk ? 10 : def ? 6 : mid ? 5 : 4;
  add('Goals', `${goals} × ${goalValue}`, goals * goalValue);
  add('Assists', `${assists} × 3`, assists * 3);
  if (minutes >= 60 && stat.clean_sheet) add('Clean sheet', gk || def ? 'GK/DEF' : mid ? 'MID' : 'FWD', gk || def ? 4 : mid ? 1 : 0);
  if (gk) {
    add('Save points', `${saves} saves`, Math.floor(saves / 3));
    add('Penalty saves', `${penaltySaves} × 5`, penaltySaves * 5);
  }
  if (gk || def) add('Goals conceded', `${conceded} conceded`, -Math.floor(conceded / 2));
  const dcTotal = preciseDefensive + (mid || fwd ? recoveries : 0);
  if (def && dcTotal >= 10) add('Defensive contributions', `${dcTotal} CBIT`, 2);
  if ((mid || fwd) && dcTotal >= 12) add('Defensive contributions', `${dcTotal} CBIRT`, 2);
  add('Penalty misses', `${penaltyMisses} × -2`, penaltyMisses * -2);
  add('Yellow cards', `${yellows} × -1`, yellows * -1);
  add('Red cards', `${reds} × -3`, reds * -3);
  add('Own goals', `${ownGoals} × -2`, ownGoals * -2);
  return items;
}

export const FootballFantasyView: React.FC<FootballFantasyViewProps> = ({ activeLeague, user, setCurrentTab }) => {
  const leagueId = activeLeague.id;
  const [league, setLeague] = useState<DbLeague | null>(null);
  const [squad, setSquad] = useState<any[]>([]);
  const [points, setPoints] = useState<PointRow[]>([]);
  const [clubNames, setClubNames] = useState<Record<string, string>>({});
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [stats, setStats] = useState<MatchStat[]>([]);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [leagueTeams, setLeagueTeams] = useState<JoinedTeamWithManager[]>([]);
  const [myTeamId, setMyTeamId] = useState<string | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [focusedPlayerId, setFocusedPlayerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let running = false;
    setLoading(true);
    setError(null);
    const load = async () => {
      if (cancelled || running || document.visibilityState === 'hidden') return;
      running = true;
      try {
        const leagueData = await fetchLeagueByIdFromDb(leagueId);
        if (!leagueData || cancelled) return;
        setLeague(leagueData);

        const [myTeam, teams, pointResult, fixtureResult] = await Promise.all([
          user?.id ? fetchUserTeamInLeagueFromDb(leagueId, user.id) : Promise.resolve(null),
          fetchTeamsWithManagersFromDb(leagueId),
          allFootballRows<PointRow>((from, to) => supabase.from('football_fantasy_points').select('match_id,player_id,team_id,base_points,credited_points,multiplier_snapshot,leadership_role_snapshot').eq('league_id', leagueId).order('id').range(from, to)),
          leagueData.football_competition_id
            ? allFootballRows<Fixture>((from, to) => supabase.from('football_matches').select('id,home_team_id,away_team_id,match_date,status,gameweek,round_label,home_score,away_score').eq('competition_id', leagueData.football_competition_id).lte('match_date', new Date().toISOString()).order('match_date', { ascending: false }).order('id').range(from, to))
            : Promise.resolve({ data: [] as Fixture[] } as any),
        ]);
        if (cancelled) return;

        const squadRows = myTeam ? await fetchSquadMembersWithDetailsFromDb(myTeam.id) : [];
        const fixtureRows = (fixtureResult.data || []) as Fixture[];
        const fixtureIds = fixtureRows.map((f) => f.id);
        const statResult = fixtureIds.length
          ? await footballRowsByIds<MatchStat>(fixtureIds, (ids, from, to) => supabase.from('football_match_stats').select('match_id,player_id,minutes_played,goals,assists,clean_sheet,saves,penalty_saves,penalty_misses,yellow_cards,red_cards,own_goals,defensive_actions,recoveries,shots_on_target,shots_off_target,big_chances_created,key_passes,successful_dribbles,accurate_crosses,accurate_long_balls,hit_woodwork,fouls_drawn,accurate_passes,passing_accuracy_percent,possession_lost,dispossessed,ground_duels_won,ground_duels_lost,aerial_duels_won,aerial_duels_lost,offside,big_chances_missed,fouls_committed,penalty_conceded,conceded_goals,raw_pitch_data,raw_sofascore_data').in('match_id', ids).order('id').range(from, to))
          : { data: [] as MatchStat[] } as any;
        const statRows = (statResult.data || []) as MatchStat[];
        const playerIds = Array.from(new Set([
          ...statRows.map((s) => s.player_id),
          ...pointResult.data.map((p: PointRow) => p.player_id),
          ...squadRows.map((p: any) => p.player_id),
        ]));
        const playerResult = playerIds.length
          ? await footballRowsByIds<PlayerRow>(playerIds, (ids, from, to) => supabase.from('football_players').select('id,name,position,team_id,photo_url').in('id', ids).order('id').range(from, to))
          : { data: [] as PlayerRow[] } as any;

        const teamIds = Array.from(new Set([
          ...squadRows.map((p: any) => p.real_team),
          ...fixtureRows.flatMap((f) => [f.home_team_id, f.away_team_id]),
          ...((playerResult.data || []) as PlayerRow[]).map((p) => p.team_id),
        ].filter((v): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v))));
        const teamResult = teamIds.length
          ? await footballRowsByIds<{ id: string; name: string }>(teamIds, (ids, from, to) => supabase.from('football_teams').select('id,name').in('id', ids).order('id').range(from, to))
          : { data: [] as any[] } as any;

        if (cancelled) return;
        const names: Record<string, string> = {};
        (teamResult.data || []).forEach((t: any) => { names[t.id] = t.name; });
        setClubNames(names);
        setLeagueTeams(teams);
        setMyTeamId(myTeam?.id || null);
        setSquad(squadRows);
        setPoints((pointResult.data || []) as PointRow[]);
        setFixtures(fixtureRows);
        setStats(statRows);
        setPlayers((playerResult.data || []) as PlayerRow[]);
        setError(null);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Unable to refresh football points');
      } finally {
        running = false;
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(load, 30_000);
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [leagueId, user?.id]);

  const fixtureMap = useMemo(() => new Map(fixtures.map((f) => [f.id, f])), [fixtures]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const teamMap = useMemo(() => new Map(leagueTeams.map((t) => [t.id, t])), [leagueTeams]);
  const pointMap = useMemo(() => new Map(points.map((p) => [keyOf(p.match_id, p.player_id), p])), [points]);

  const myPlayerTotals = useMemo(() => {
    const map = new Map<string, number>();
    points.filter((p) => p.team_id === myTeamId).forEach((row) => {
      map.set(row.player_id, (map.get(row.player_id) || 0) + creditedPoints(row));
    });
    return map;
  }, [points, myTeamId]);

  const myBreakdown = useMemo(() => squad.map((member: any) => ({
    ...member,
    points: Math.round((myPlayerTotals.get(member.player_id) || 0) * 10) / 10,
  })).sort((a: any, b: any) => b.points - a.points), [squad, myPlayerTotals]);

  const myTotal = useMemo(() => Math.round(points.filter((p) => p.team_id === myTeamId).reduce((sum, row) => sum + creditedPoints(row), 0) * 10) / 10, [points, myTeamId]);

  const openMatch = (matchId: string, playerId?: string) => {
    setSelectedMatchId(matchId);
    setFocusedPlayerId(playerId || null);
  };

  if (loading) return <div className="mx-auto max-w-5xl p-8 text-sm text-[var(--text-muted)]">Loading fantasy data…</div>;

  return <div className="mx-auto max-w-6xl space-y-5 pb-12">
    {error && <p role="alert" className="text-amber-300 text-[13px] leading-6">Points could not refresh: {error}. Retrying automatically.</p>}
    <button onClick={() => setCurrentTab('auction-league')} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[var(--text-muted)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4" />Back to league</button>

    <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Football fantasy</div><h1 className="mt-1 text-white av-page-title">{league?.name || 'League'} Points</h1><p className="mt-2 text-[var(--text-secondary)] text-[13px] leading-6">Open a fixture for your matchday scoring pitch and the complete player-by-player breakdown. C/VC values shown there are the locked match snapshots.</p></div>
        <div className="border border-[var(--border)] bg-[var(--main-surface)] px-5 py-3 text-right shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-[11px] font-bold normal-case text-[var(--text-muted)]">My points</div><div className="mt-1 text-2xl font-bold text-[var(--accent)]">{myTotal}</div></div>
      </div>
    </section>

    <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
        <div className="flex items-center justify-between"><div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">My squad</div><h2 className="mt-1 text-white av-card-title">Player points</h2></div><Trophy className="h-5 w-5 text-[var(--accent)]" /></div>
        <div className="mt-4 divide-y divide-[var(--border)] border border-[var(--border)]">
          {myBreakdown.map((row: any) => <button key={row.id} onClick={() => setSelectedPlayerId(row.player_id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--secondary-surface)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><div><div className="flex items-center gap-2 text-sm font-bold text-white">{row.player_name}{row.leadership_role === 'CAPTAIN' && <Crown className="h-3.5 w-3.5 text-[var(--accent)]" />}{row.leadership_role === 'VICE_CAPTAIN' && <Star className="h-3.5 w-3.5 text-emerald-400" />}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{clubNames[(playerMap.get(row.player_id) as PlayerRow | undefined)?.team_id || row.real_team] || 'Unknown Club'} · {row.player_role}</div></div><span className="text-sm font-bold text-[var(--accent)]">{row.points} pts</span></button>)}
          {!myBreakdown.length && <div className="p-6 text-sm text-[var(--text-muted)]">No squad players yet.</div>}
        </div>
      </section>

      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
        <div className="flex items-center justify-between"><div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">Competition</div><h2 className="mt-1 text-white av-card-title">Fixtures & results</h2></div><CalendarDays className="h-5 w-5 text-[var(--accent)]" /></div>
        <div className="mt-4 max-h-[520px] divide-y divide-[var(--border)] overflow-y-auto border border-[var(--border)]">
          {fixtures.map((f) => <button key={f.id} onClick={() => openMatch(f.id)} className="w-full px-4 py-3 text-left transition hover:bg-[var(--secondary-surface)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-bold text-white"><span className="truncate text-right">{clubNames[f.home_team_id] || 'Home'}</span><span className={`${hasScore(f) && (isCompleted(f) || isLive(f)) ? 'text-base text-white' : 'text-xs text-[var(--accent)]'} whitespace-nowrap`}>{fixtureCentre(f)}</span><span className="truncate">{clubNames[f.away_team_id] || 'Away'}</span></div><div className="mt-1 flex items-center justify-between gap-3 text-[11px] text-[var(--text-muted)]"><span>{f.gameweek ? `GW ${f.gameweek}` : f.round_label || 'Fixture'} · {formatIst(f.match_date)}</span><span className="font-bold normal-case text-[var(--accent)]">{f.status}</span></div></button>)}
          {!fixtures.length && <div className="p-6 text-sm text-[var(--text-muted)]">No synced fixtures available yet.</div>}
        </div>
      </section>
    </div>

    <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
      <FootballStandings key={leagueId} leagueId={leagueId} teams={leagueTeams} h2hSupported={Boolean(league?.football_competition_id)} />
    </section>

    {selectedPlayerId && <PlayerRecordModal playerId={selectedPlayerId} ruleset={league?.football_scoring_ruleset || 'CLASSIC_FPL'} stats={stats} points={points} fixtureMap={fixtureMap} playerMap={playerMap} teamMap={teamMap} clubNames={clubNames} onClose={() => setSelectedPlayerId(null)} onOpenMatch={openMatch} />}
    {selectedMatchId && <MatchBreakdownModal matchId={selectedMatchId} focusedPlayerId={focusedPlayerId} ruleset={league?.football_scoring_ruleset || 'CLASSIC_FPL'} rosterType={league?.scoring_roster_type || 'TOP_11'} stats={stats} points={points} pointMap={pointMap} fixtureMap={fixtureMap} playerMap={playerMap} teamMap={teamMap} clubNames={clubNames} myTeamId={myTeamId} onClose={() => { setSelectedMatchId(null); setFocusedPlayerId(null); }} onSelectPlayer={setFocusedPlayerId} />}
  </div>;
};

const PlayerRecordModal = ({ playerId, ruleset, stats, points, fixtureMap, playerMap, teamMap, clubNames, onClose, onOpenMatch }: any) => {
  const player = playerMap.get(playerId) as PlayerRow | undefined;
  const records = (stats as MatchStat[]).filter((s) => s.player_id === playerId).sort((a, b) => new Date(fixtureMap.get(b.match_id)?.match_date || 0).getTime() - new Date(fixtureMap.get(a.match_id)?.match_date || 0).getTime());
  const playerPoints = (points as PointRow[]).filter((p) => p.player_id === playerId);
  const baseTotal = playerPoints.reduce((sum, p) => sum + n(p.base_points), 0);
  const creditedTotal = playerPoints.reduce((sum, p) => sum + creditedPoints(p), 0);
  const ownerRow = playerPoints.find((p) => p.team_id) || null;
  const owner = ownerRow?.team_id ? teamMap.get(ownerRow.team_id) : null;
  const goals = records.reduce((s, r) => s + n(r.goals), 0);
  const assists = records.reduce((s, r) => s + n(r.assists), 0);

  return <ModalShell onClose={onClose} title={player?.name || 'Player record'} subtitle={`${clubNames[player?.team_id || ''] || 'Unknown Club'} · ${player?.position || 'Unknown position'}`}>
    <div className="grid gap-3 sm:grid-cols-4"><MiniStat label="Matches" value={String(records.length)} /><MiniStat label="Goals" value={String(goals)} /><MiniStat label="Assists" value={String(assists)} /><MiniStat label="Manager Points" value={String(Math.round(creditedTotal * 10) / 10)} /></div>
    <div className="mt-4 border border-[var(--border)] bg-[var(--secondary-surface)] p-4"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">League ownership</div><div className="mt-2 text-sm font-bold text-white">{owner ? `${owner.team_name} · @${owner.manager_username || 'manager'}` : 'Not currently credited to a manager in this league'}</div><div className="mt-1 text-xs text-[var(--text-muted)]">Raw league points: {Math.round(baseTotal * 10) / 10} · Credited after C/VC snapshot: {Math.round(creditedTotal * 10) / 10}</div></div>
    <div className="mt-5 overflow-hidden border border-[var(--border)]"><div className="grid grid-cols-[1fr_auto] border-b border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-3 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]"><span>Match record</span><span>Points</span></div>{records.map((r) => { const f = fixtureMap.get(r.match_id) as Fixture | undefined; const p = playerPoints.find((x) => x.match_id === r.match_id); const credited = p ? creditedPoints(p) : 0; return <button key={r.match_id} onClick={() => onOpenMatch(r.match_id, playerId)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 border-b border-[var(--border)] px-4 py-3 text-left last:border-b-0 hover:bg-[var(--secondary-surface)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><div><div className="text-sm font-bold text-white">{clubNames[f?.home_team_id || ''] || 'Home'} {f && hasScore(f) ? `${f.home_score}–${f.away_score}` : 'vs'} {clubNames[f?.away_team_id || ''] || 'Away'}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{f ? formatIst(f.match_date) : 'Match'} · {n(r.minutes_played)} min · {n(r.goals)} G · {n(r.assists)} A</div></div><div className="text-right"><div className="text-sm font-bold text-[var(--accent)]">{p ? credited : '—'}</div><div className="text-[11px] text-[var(--text-muted)]">{p ? `${n(p.base_points)} × ${n(p.multiplier_snapshot || 1)}` : ruleset === 'AUCTIONROOM_CUSTOM' ? 'not credited' : 'not credited'}</div></div></button>; })}{!records.length && <div className="p-5 text-sm text-[var(--text-muted)]">No synced match record for this player yet.</div>}</div>
  </ModalShell>;
};

const MatchBreakdownModal = ({ matchId, focusedPlayerId, ruleset, rosterType, stats, points, pointMap, fixtureMap, playerMap, teamMap, clubNames, myTeamId, onClose, onSelectPlayer }: any) => {
  const fixture = fixtureMap.get(matchId) as Fixture | undefined;
  const rows = (stats as MatchStat[]).filter((s) => s.match_id === matchId).sort((a, b) => {
    const ap = pointMap.get(keyOf(matchId, a.player_id));
    const bp = pointMap.get(keyOf(matchId, b.player_id));
    return n(bp?.credited_points ?? bp?.base_points) - n(ap?.credited_points ?? ap?.base_points);
  });
  const focus = rows.find((r) => r.player_id === focusedPlayerId) || rows[0] || null;
  const focusPlayer = focus ? playerMap.get(focus.player_id) as PlayerRow | undefined : undefined;
  const focusPoint = focus ? pointMap.get(keyOf(matchId, focus.player_id)) as PointRow | undefined : undefined;
  const breakdown = focus ? scoringBreakdown(ruleset, focusPlayer?.position || null, focus) : [];
  const calculatedBase = breakdown.reduce((sum, item) => sum + item.points, 0);
  const credited = focusPoint ? creditedPoints(focusPoint) : 0;
  const owner = focusPoint?.team_id ? teamMap.get(focusPoint.team_id) : null;
  const score = fixture && hasScore(fixture) ? `${fixture.home_score} – ${fixture.away_score}` : 'vs';

  return <ModalShell onClose={onClose} title={fixture ? `${clubNames[fixture.home_team_id] || 'Home'} ${score} ${clubNames[fixture.away_team_id] || 'Away'}` : 'Match breakdown'} subtitle={fixture ? `${fixture.gameweek ? `GW ${fixture.gameweek}` : fixture.round_label || 'Fixture'} · ${formatIst(fixture.match_date)} · ${fixture.status}` : ''} wide>
    <FantasyMatchPitch matchId={matchId} points={points as PointRow[]} playerMap={playerMap} clubNames={clubNames} myTeamId={myTeamId} rosterType={rosterType} />

    <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
      <div className="overflow-hidden border border-[var(--border)]"><div className="grid grid-cols-[1fr_auto_auto] gap-3 border-b border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-3 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]"><span>Player</span><span>Stats</span><span>Pts</span></div><div className="max-h-[520px] overflow-y-auto">{rows.map((r) => { const p = playerMap.get(r.player_id) as PlayerRow | undefined; const fp = pointMap.get(keyOf(matchId, r.player_id)) as PointRow | undefined; const matchCredited = fp ? creditedPoints(fp) : null; return <button key={r.player_id} onClick={() => onSelectPlayer(r.player_id)} className={`grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 border-b border-[var(--border)] px-4 py-3 text-left last:border-b-0 ${focus?.player_id === r.player_id ? 'bg-[var(--secondary-surface)]' : 'hover:bg-[var(--secondary-surface)]'}`}><div><div className="text-sm font-bold text-white">{p?.name || 'Player'}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{clubNames[p?.team_id || ''] || 'Club'} · {p?.position || '—'}</div></div><div className="text-right text-[11px] text-[var(--text-muted)]">{n(r.minutes_played)}m · {n(r.goals)}G · {n(r.assists)}A</div><div className="min-w-[54px] text-right text-sm font-bold text-[var(--accent)]">{matchCredited == null ? '—' : Math.round(matchCredited * 10) / 10}</div></button>; })}{!rows.length && <div className="p-5 text-sm text-[var(--text-muted)]">No player stats have been synced for this match yet.</div>}</div></div>

      <div className="space-y-4">
        {focus ? <><section className="border border-[var(--border)] bg-[var(--secondary-surface)] p-4"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Selected player</div><h3 className="mt-1 text-white av-card-title">{focusPlayer?.name || 'Player'}</h3><div className="mt-1 text-xs text-[var(--text-muted)]">{clubNames[focusPlayer?.team_id || ''] || 'Unknown Club'} · {focusPlayer?.position || '—'}</div><div className="mt-4 grid grid-cols-2 gap-2"><MiniStat label="Base Points" value={String(focusPoint?.base_points ?? Math.round(calculatedBase * 10) / 10)} /><MiniStat label="Manager Points" value={focusPoint ? String(Math.round(credited * 10) / 10) : 'Not credited'} /></div>{focusPoint && <div className="mt-3 text-xs text-[var(--text-muted)]">{owner ? `${owner.team_name} · @${owner.manager_username || 'manager'}` : 'League team'} · {focusPoint.leadership_role_snapshot || 'NONE'} · ×{n(focusPoint.multiplier_snapshot || 1)}</div>}</section>
        {ruleset === 'CLASSIC_FPL' && <div className="border border-amber-400/20 bg-amber-400/5 p-3 text-[11px] leading-5 text-amber-100/80">Classic FPL core scoring follows the 2026/27 goal, appearance, clean-sheet, save, card and defensive-contribution rules. Official BPS bonus points require Opta-compatible BPS data and are not fabricated here.</div>}
        <section className="border border-[var(--border)] p-4"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Scoring breakdown</div><div className="mt-3 divide-y divide-[var(--border)]">{breakdown.map((item) => <div key={`${item.label}-${item.value}`} className="grid grid-cols-[1fr_auto] gap-3 py-2.5"><div><div className="text-xs font-bold text-white">{item.label}</div><div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.value}</div></div><div className={`text-xs font-bold ${item.points >= 0 ? 'text-[var(--accent)]' : 'text-red-300'}`}>{item.points > 0 ? '+' : ''}{Math.round(item.points * 10) / 10}</div></div>)}{!breakdown.length && <div className="py-3 text-xs text-[var(--text-muted)]">No scoring events for this player.</div>}</div><div className="mt-3 border-t border-[var(--border)] pt-3 text-right text-sm font-bold text-white">Calculated base: {Math.round(calculatedBase * 10) / 10} pts</div></section><StatGrid stat={focus} /></> : <div className="border border-[var(--border)] p-5 text-sm text-[var(--text-muted)]">Select a player to inspect the scoring breakdown.</div>}
      </div>
    </div>
  </ModalShell>;
};

const FantasyMatchPitch = ({ matchId, points, playerMap, clubNames, myTeamId, rosterType }: { matchId: string; points: PointRow[]; playerMap: Map<string, PlayerRow>; clubNames: Record<string, string>; myTeamId: string | null; rosterType: string }) => {
  const matchRows = points.filter((p) => p.match_id === matchId && p.team_id === myTeamId);
  if (!myTeamId) return <div className="border border-[var(--border)] bg-[var(--secondary-surface)] p-4 text-xs text-[var(--text-muted)]">Join a team in this league to see your matchday scoring pitch.</div>;
  if (!matchRows.length) return <div className="border border-[var(--border)] bg-[var(--secondary-surface)] p-4 text-xs text-[var(--text-muted)]">No scoring snapshot exists for your team in this fixture yet. Live matches remain 0 / Pending until the stats sync creates the match snapshot.</div>;

  const groups = { FWD: [] as PointRow[], MID: [] as PointRow[], DEF: [] as PointRow[], GK: [] as PointRow[], OTHER: [] as PointRow[] };
  matchRows.forEach((row) => {
    const p = playerMap.get(row.player_id);
    const { gk, def, mid } = positionFlags(p?.position);
    if (gk) groups.GK.push(row);
    else if (def) groups.DEF.push(row);
    else if (mid) groups.MID.push(row);
    else if (p) groups.FWD.push(row);
    else groups.OTHER.push(row);
  });
  const formation = `${groups.DEF.length}-${groups.MID.length}-${groups.FWD.length}`;
  const pitchRows = [groups.FWD, groups.MID, groups.DEF, groups.GK, groups.OTHER].filter((r) => r.length > 0);

  return <section className="overflow-hidden border border-[#17305e] bg-[#071a3a]">
    <div className="flex items-center justify-between border-b border-[#17305e] px-4 py-3"><div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">My matchday {rosterType === 'TOP_11' ? 'XI' : 'scoring squad'}</div><div className="mt-1 text-xs font-bold text-white">Locked scoring snapshot</div></div><span className="[font-family:var(--font-body)] tabular-nums text-[11px] font-bold text-[#d9e4ff]">{rosterType === 'TOP_11' ? formation : `${matchRows.length} players`}</span></div>
    <div className="relative min-h-[380px] overflow-hidden bg-[linear-gradient(180deg,#123D2D_0%,#0F3327_100%)] p-4 sm:p-5">
      <div className="pointer-events-none absolute inset-3 rounded-none border border-white/20" /><div className="pointer-events-none absolute left-1/2 top-3 bottom-3 border-l border-white/20" /><div className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20" />
      <div className="relative z-10 flex min-h-[340px] flex-col justify-around gap-3">{pitchRows.map((row, rowIndex) => <div key={rowIndex} className="flex flex-wrap items-start justify-around gap-2">{row.map((point) => { const p = playerMap.get(point.player_id); const role = point.leadership_role_snapshot; return <div key={point.player_id} className="w-[76px] text-center sm:w-[92px]"><div className="relative mx-auto grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-[#071B14]/90 text-[11px] font-bold text-white shadow-lg">{String(p?.position || '•').slice(0,3)}{role === 'CAPTAIN' && <span className="absolute -right-2 -top-2 rounded-full bg-[#ff004c] px-1.5 py-0.5 text-[11px] text-white">C</span>}{role === 'VICE_CAPTAIN' && <span className="absolute -right-2 -top-2 rounded-full bg-[#29d39c] px-1 py-0.5 text-[11px] text-white">VC</span>}</div><div className="mt-1 truncate rounded-none bg-black/45 px-1 py-0.5 text-[11px] font-bold text-white">{p?.name || 'Player'}</div><div className="mt-0.5 truncate text-[11px] text-[#B9E6D2]">{clubNames[p?.team_id || ''] || 'Club'}</div><div className="mt-1 [font-family:var(--font-body)] tabular-nums text-[11px] font-bold text-white">{Math.round(creditedPoints(point) * 10) / 10} pts</div></div>; })}</div>)}</div>
    </div>
  </section>;
};

const StatGrid = ({ stat }: { stat: MatchStat }) => {
  const values = [
    ['Minutes', n(stat.minutes_played)], ['Goals', n(stat.goals)], ['Assists', n(stat.assists)], ['Clean Sheet', stat.clean_sheet ? 'Yes' : 'No'],
    ['Saves', n(stat.saves)], ['Penalty Saves', n(stat.penalty_saves)], ['Def. Actions', n(stat.defensive_actions)], ['Recoveries', n(stat.recoveries)],
    ['Shots on Target', n(stat.shots_on_target)], ['Key Passes', n(stat.key_passes)], ['Successful Dribbles', n(stat.successful_dribbles)], ['Accurate Passes', n(stat.accurate_passes)],
    ['Pass %', `${Math.round(n(stat.passing_accuracy_percent) * 10) / 10}%`], ['Ground Duels Won', n(stat.ground_duels_won)], ['Aerial Duels Won', n(stat.aerial_duels_won)], ['Fouls', n(stat.fouls_committed)],
    ['Yellow', n(stat.yellow_cards)], ['Red', n(stat.red_cards)], ['Own Goals', n(stat.own_goals)], ['Goals Conceded', n(stat.conceded_goals)],
  ];
  return <section className="border border-[var(--border)] p-4"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Complete match record</div><div className="mt-3 grid grid-cols-2 gap-2">{values.map(([label, value]) => <MiniStat key={String(label)} label={String(label)} value={String(value)} />)}</div></section>;
};

const MiniStat = ({ label, value }: { label: string; value: string }) => <div className="border border-[var(--border)] bg-[var(--main-surface)] p-3 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">{label}</div><div className="mt-1 text-sm font-bold text-white">{value}</div></div>;

const ModalShell = ({ onClose, title, subtitle, children, wide = false }: { onClose: () => void; title: string; subtitle?: string; children: React.ReactNode; wide?: boolean }) => <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-6" onMouseDown={(e) => { if (e.currentTarget === e.target) onClose(); }}><div className={`max-h-[92vh] w-full overflow-y-auto border border-[var(--border)] bg-[var(--primary-bg)] shadow-2xl ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}><div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--border)] bg-[var(--primary-bg)] px-5 py-4"><div><h2 className="text-white av-card-title">{title}</h2>{subtitle && <div className="mt-1 text-xs text-[var(--text-muted)]">{subtitle}</div>}</div><button onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center border border-[var(--border)] bg-[var(--secondary-surface)] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><X className="h-4 w-4" /></button></div><div className="p-4 sm:p-5">{children}</div></div></div>;

