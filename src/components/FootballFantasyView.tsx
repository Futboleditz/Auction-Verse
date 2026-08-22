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
import { LeagueFantasyLeaderboard } from './LeagueFantasyLeaderboard';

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
};

type PlayerRow = { id: string; name: string; position: string | null; team_id: string | null; photo_url: string | null };

type BreakdownItem = { label: string; value: string; points: number };

const n = (value: unknown) => Number(value || 0);
const keyOf = (matchId: string, playerId: string) => `${matchId}:${playerId}`;

function positionFlags(position: string | null | undefined) {
  const pos = String(position || '').toUpperCase();
  return {
    gk: pos.includes('GOAL') || pos === 'GK' || pos === 'KEEPER' || pos === 'G',
    def: pos.includes('DEF') || pos.includes('BACK') || ['CB', 'LB', 'RB', 'LWB', 'RWB', 'D'].includes(pos),
    mid: pos.includes('MID') || ['CM', 'CAM', 'CDM', 'LM', 'RM', 'M'].includes(pos),
  };
}

function scoringBreakdown(ruleset: string, position: string | null, stat: MatchStat): BreakdownItem[] {
  const { gk, def, mid } = positionFlags(position);
  const items: BreakdownItem[] = [];
  const add = (label: string, value: string, points: number) => { if (points !== 0) items.push({ label, value, points }); };
  const minutes = n(stat.minutes_played);
  const goals = n(stat.goals);
  const assists = n(stat.assists);
  const saves = n(stat.saves);
  const penaltySaves = n(stat.penalty_saves);
  const penaltyMisses = n(stat.penalty_misses);
  const yellows = n(stat.yellow_cards);
  const reds = n(stat.red_cards);
  const ownGoals = n(stat.own_goals);
  const defensive = n(stat.defensive_actions);
  const conceded = n(stat.conceded_goals);

  if (ruleset === 'AUCTIONROOM_CUSTOM') {
    add('Base', 'Appearance base', 4);
    const goalValue = gk ? 100 : def ? 60 : mid ? 55 : 50;
    add('Goals', `${goals} × ${goalValue}`, goals * goalValue);
    if (goals >= 3) add('Hat-trick bonus', '3+ goals', 50);
    else if (goals === 2) add('Brace bonus', '2 goals', 20);
    add('Assists', `${assists} × 30`, assists * 30);
    if (minutes >= 60) add('Minutes', '60+ minutes', 15);
    else if (minutes > 0) add('Minutes', 'Played', 10);
    add('Penalty misses', `${penaltyMisses} × -25`, penaltyMisses * -25);
    add('Own goals', `${ownGoals} × -30`, ownGoals * -30);
    if (minutes >= 60 && stat.clean_sheet) add('Clean sheet', gk ? 'GK' : def ? 'DEF' : mid ? 'MID' : 'FWD', gk ? 40 : def ? 35 : mid ? 15 : 0);
    if (gk || def) add('Goals conceded', `${conceded} × -5`, conceded * -5);
    if (gk) {
      add('Saves', `${saves} × 7`, saves * 7);
      add('Penalty saves', `${penaltySaves} × 50`, penaltySaves * 50);
    }
    add('Defensive actions', `${defensive} × 3`, defensive * 3);
    add('Yellow cards', `${yellows} × -10`, yellows * -10);
    add('Red cards', `${reds} × -50`, reds * -50);
    return items;
  }

  if (minutes > 0 && minutes < 60) add('Minutes', '<60 minutes', 1);
  else if (minutes >= 60) add('Minutes', '60+ minutes', 2);
  const goalValue = gk || def ? 6 : mid ? 5 : 4;
  add('Goals', `${goals} × ${goalValue}`, goals * goalValue);
  add('Assists', `${assists} × 3`, assists * 3);
  if (minutes >= 60 && stat.clean_sheet) add('Clean sheet', gk || def ? 'GK/DEF' : mid ? 'MID' : 'FWD', gk || def ? 4 : mid ? 1 : 0);
  if (gk) {
    add('Save points', `${saves} saves`, Math.floor(saves / 3));
    add('Penalty saves', `${penaltySaves} × 5`, penaltySaves * 5);
  }
  if (gk || def) add('Goals conceded', `${conceded} conceded`, -Math.floor(conceded / 2));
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

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const leagueData = await fetchLeagueByIdFromDb(leagueId);
        if (!leagueData || cancelled) return;
        setLeague(leagueData);

        const [myTeam, teams, pointResult, fixtureResult] = await Promise.all([
          user?.id ? fetchUserTeamInLeagueFromDb(leagueId, user.id) : Promise.resolve(null),
          fetchTeamsWithManagersFromDb(leagueId),
          supabase.from('football_fantasy_points').select('match_id,player_id,team_id,base_points,credited_points,multiplier_snapshot,leadership_role_snapshot').eq('league_id', leagueId),
          leagueData.football_competition_id
            ? supabase.from('football_matches').select('id,home_team_id,away_team_id,match_date,status,gameweek,round_label').eq('competition_id', leagueData.football_competition_id).order('match_date', { ascending: false }).limit(80)
            : Promise.resolve({ data: [] as Fixture[] } as any),
        ]);
        if (cancelled) return;

        const squadRows = myTeam ? await fetchSquadMembersWithDetailsFromDb(myTeam.id) : [];
        const fixtureRows = (fixtureResult.data || []) as Fixture[];
        const fixtureIds = fixtureRows.map((f) => f.id);
        const statResult = fixtureIds.length
          ? await supabase.from('football_match_stats').select('match_id,player_id,minutes_played,goals,assists,clean_sheet,saves,penalty_saves,penalty_misses,yellow_cards,red_cards,own_goals,defensive_actions,recoveries,shots_on_target,shots_off_target,big_chances_created,key_passes,successful_dribbles,accurate_crosses,accurate_long_balls,hit_woodwork,fouls_drawn,accurate_passes,passing_accuracy_percent,possession_lost,dispossessed,ground_duels_won,ground_duels_lost,aerial_duels_won,aerial_duels_lost,offside,big_chances_missed,fouls_committed,penalty_conceded,conceded_goals').in('match_id', fixtureIds)
          : { data: [] as MatchStat[] } as any;
        const statRows = (statResult.data || []) as MatchStat[];
        const playerIds = Array.from(new Set(statRows.map((s) => s.player_id)));
        const playerResult = playerIds.length
          ? await supabase.from('football_players').select('id,name,position,team_id,photo_url').in('id', playerIds)
          : { data: [] as PlayerRow[] } as any;

        const teamIds = Array.from(new Set([
          ...squadRows.map((p: any) => p.real_team),
          ...fixtureRows.flatMap((f) => [f.home_team_id, f.away_team_id]),
          ...((playerResult.data || []) as PlayerRow[]).map((p) => p.team_id),
        ].filter((v): v is string => Boolean(v))));
        const teamResult = teamIds.length
          ? await supabase.from('football_teams').select('id,name').in('id', teamIds)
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
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [leagueId, user?.id]);

  const fixtureMap = useMemo(() => new Map(fixtures.map((f) => [f.id, f])), [fixtures]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const teamMap = useMemo(() => new Map(leagueTeams.map((t) => [t.id, t])), [leagueTeams]);
  const pointMap = useMemo(() => new Map(points.map((p) => [keyOf(p.match_id, p.player_id), p])), [points]);

  const myPlayerTotals = useMemo(() => {
    const map = new Map<string, number>();
    points.filter((p) => p.team_id === myTeamId).forEach((row) => {
      const credited = row.credited_points != null ? n(row.credited_points) : n(row.base_points) * n(row.multiplier_snapshot || 1);
      map.set(row.player_id, (map.get(row.player_id) || 0) + credited);
    });
    return map;
  }, [points, myTeamId]);

  const myBreakdown = useMemo(() => squad.map((member: any) => ({
    ...member,
    points: Math.round((myPlayerTotals.get(member.player_id) || 0) * 10) / 10,
  })).sort((a: any, b: any) => b.points - a.points), [squad, myPlayerTotals]);

  const myTotal = useMemo(() => Math.round(points.filter((p) => p.team_id === myTeamId).reduce((sum, row) => {
    const credited = row.credited_points != null ? n(row.credited_points) : n(row.base_points) * n(row.multiplier_snapshot || 1);
    return sum + credited;
  }, 0) * 10) / 10, [points, myTeamId]);

  const openMatch = (matchId: string, playerId?: string) => {
    setSelectedMatchId(matchId);
    setFocusedPlayerId(playerId || null);
  };

  if (loading) return <div className="mx-auto max-w-5xl p-8 text-sm text-[var(--text-muted)]">Loading fantasy data…</div>;

  return <div className="mx-auto max-w-6xl space-y-5 pb-12">
    <button onClick={() => setCurrentTab('auction-league')} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[var(--text-muted)] hover:text-white"><ArrowLeft className="h-4 w-4" />Back to league</button>

    <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><div className="text-[9px] font-black uppercase tracking-[0.14em] text-[var(--accent)]">Football fantasy</div><h1 className="mt-1 text-3xl font-black text-white">{league?.name || 'League'} Points</h1><p className="mt-2 text-sm text-[var(--text-secondary)]">Click any player for their match record and manager contribution. Click any fixture for the full player-by-player scoring breakdown.</p></div>
        <div className="border border-[var(--border)] bg-[var(--main-surface)] px-5 py-3 text-right"><div className="text-[9px] font-black uppercase text-[var(--text-muted)]">My points</div><div className="mt-1 text-2xl font-black text-[var(--accent)]">{myTotal}</div></div>
      </div>
    </section>

    <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
        <div className="flex items-center justify-between"><div><div className="text-[9px] font-black uppercase text-[var(--accent)]">My squad</div><h2 className="mt-1 text-xl font-black text-white">Player points</h2></div><Trophy className="h-5 w-5 text-[var(--accent)]" /></div>
        <div className="mt-4 divide-y divide-[var(--border)] border border-[var(--border)]">
          {myBreakdown.map((row: any) => <button key={row.id} onClick={() => setSelectedPlayerId(row.player_id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--secondary-surface)]"><div><div className="flex items-center gap-2 text-sm font-extrabold text-white">{row.player_name}{row.leadership_role === 'CAPTAIN' && <Crown className="h-3.5 w-3.5 text-[var(--accent)]" />}{row.leadership_role === 'VICE_CAPTAIN' && <Star className="h-3.5 w-3.5 text-emerald-400" />}</div><div className="mt-1 text-[10px] text-[var(--text-muted)]">{clubNames[row.real_team] || 'Unknown Club'} · {row.player_role}</div></div><span className="text-sm font-black text-[var(--accent)]">{row.points} pts</span></button>)}
          {!myBreakdown.length && <div className="p-6 text-sm text-[var(--text-muted)]">No squad players yet.</div>}
        </div>
      </section>

      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
        <div className="flex items-center justify-between"><div><div className="text-[9px] font-black uppercase text-[var(--accent)]">Competition</div><h2 className="mt-1 text-xl font-black text-white">Fixtures & results</h2></div><CalendarDays className="h-5 w-5 text-[var(--accent)]" /></div>
        <div className="mt-4 max-h-[520px] divide-y divide-[var(--border)] overflow-y-auto border border-[var(--border)]">
          {fixtures.map((f) => <button key={f.id} onClick={() => openMatch(f.id)} className="w-full px-4 py-3 text-left transition hover:bg-[var(--secondary-surface)]"><div className="text-sm font-black text-white">{clubNames[f.home_team_id] || 'Home'} <span className="px-2 text-[var(--text-muted)]">vs</span> {clubNames[f.away_team_id] || 'Away'}</div><div className="mt-1 flex items-center justify-between gap-3 text-[10px] text-[var(--text-muted)]"><span>{f.gameweek ? `GW ${f.gameweek}` : f.round_label || 'Fixture'} · {new Date(f.match_date).toLocaleString()}</span><span className="font-black uppercase text-[var(--accent)]">{f.status}</span></div></button>)}
          {!fixtures.length && <div className="p-6 text-sm text-[var(--text-muted)]">No synced fixtures available yet.</div>}
        </div>
      </section>
    </div>

    <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6"><LeagueFantasyLeaderboard leagueId={leagueId} /></section>

    {selectedPlayerId && <PlayerRecordModal playerId={selectedPlayerId} ruleset={league?.football_scoring_ruleset || 'CLASSIC_FPL'} stats={stats} points={points} fixtures={fixtures} fixtureMap={fixtureMap} playerMap={playerMap} teamMap={teamMap} clubNames={clubNames} onClose={() => setSelectedPlayerId(null)} onOpenMatch={openMatch} />}
    {selectedMatchId && <MatchBreakdownModal matchId={selectedMatchId} focusedPlayerId={focusedPlayerId} ruleset={league?.football_scoring_ruleset || 'CLASSIC_FPL'} stats={stats} pointMap={pointMap} fixtureMap={fixtureMap} playerMap={playerMap} teamMap={teamMap} clubNames={clubNames} onClose={() => { setSelectedMatchId(null); setFocusedPlayerId(null); }} onSelectPlayer={setFocusedPlayerId} />}
  </div>;
};

const PlayerRecordModal = ({ playerId, ruleset, stats, points, fixtureMap, playerMap, teamMap, clubNames, onClose, onOpenMatch }: any) => {
  const player = playerMap.get(playerId) as PlayerRow | undefined;
  const records = (stats as MatchStat[]).filter((s) => s.player_id === playerId).sort((a, b) => new Date(fixtureMap.get(b.match_id)?.match_date || 0).getTime() - new Date(fixtureMap.get(a.match_id)?.match_date || 0).getTime());
  const playerPoints = (points as PointRow[]).filter((p) => p.player_id === playerId);
  const baseTotal = playerPoints.reduce((sum, p) => sum + n(p.base_points), 0);
  const creditedTotal = playerPoints.reduce((sum, p) => sum + (p.credited_points != null ? n(p.credited_points) : n(p.base_points) * n(p.multiplier_snapshot || 1)), 0);
  const ownerRow = playerPoints.find((p) => p.team_id) || null;
  const owner = ownerRow?.team_id ? teamMap.get(ownerRow.team_id) : null;
  const goals = records.reduce((s, r) => s + n(r.goals), 0);
  const assists = records.reduce((s, r) => s + n(r.assists), 0);

  return <ModalShell onClose={onClose} title={player?.name || 'Player record'} subtitle={`${clubNames[player?.team_id || ''] || 'Unknown Club'} · ${player?.position || 'Unknown position'}`}>
    <div className="grid gap-3 sm:grid-cols-4"><MiniStat label="Matches" value={String(records.length)} /><MiniStat label="Goals" value={String(goals)} /><MiniStat label="Assists" value={String(assists)} /><MiniStat label="Manager Points" value={String(Math.round(creditedTotal * 10) / 10)} /></div>
    <div className="mt-4 border border-[var(--border)] bg-[var(--secondary-surface)] p-4"><div className="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--text-muted)]">League ownership</div><div className="mt-2 text-sm font-black text-white">{owner ? `${owner.team_name} · @${owner.manager_username || 'manager'}` : 'Not currently credited to a manager in this league'}</div><div className="mt-1 text-xs text-[var(--text-muted)]">Raw league points: {Math.round(baseTotal * 10) / 10} · Credited after C/VC snapshot: {Math.round(creditedTotal * 10) / 10}</div></div>
    <div className="mt-5 overflow-hidden border border-[var(--border)]"><div className="grid grid-cols-[1fr_auto] border-b border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-3 text-[9px] font-black uppercase tracking-[0.1em] text-[var(--text-muted)]"><span>Match record</span><span>Points</span></div>{records.map((r) => { const f = fixtureMap.get(r.match_id); const p = playerPoints.find((x) => x.match_id === r.match_id); const credited = p ? (p.credited_points != null ? n(p.credited_points) : n(p.base_points) * n(p.multiplier_snapshot || 1)) : 0; return <button key={r.match_id} onClick={() => onOpenMatch(r.match_id, playerId)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 border-b border-[var(--border)] px-4 py-3 text-left last:border-b-0 hover:bg-[var(--secondary-surface)]"><div><div className="text-sm font-black text-white">{clubNames[f?.home_team_id] || 'Home'} vs {clubNames[f?.away_team_id] || 'Away'}</div><div className="mt-1 text-[10px] text-[var(--text-muted)]">{f ? new Date(f.match_date).toLocaleString() : 'Match'} · {n(r.minutes_played)} min · {n(r.goals)} G · {n(r.assists)} A</div></div><div className="text-right"><div className="text-sm font-black text-[var(--accent)]">{p ? credited : '—'}</div><div className="text-[9px] text-[var(--text-muted)]">{p ? `${n(p.base_points)} × ${n(p.multiplier_snapshot || 1)}` : ruleset === 'AUCTIONROOM_CUSTOM' ? 'not credited' : 'not credited'}</div></div></button>; })}{!records.length && <div className="p-5 text-sm text-[var(--text-muted)]">No synced match record for this player yet.</div>}</div>
  </ModalShell>;
};

const MatchBreakdownModal = ({ matchId, focusedPlayerId, ruleset, stats, pointMap, fixtureMap, playerMap, teamMap, clubNames, onClose, onSelectPlayer }: any) => {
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
  const credited = focusPoint ? (focusPoint.credited_points != null ? n(focusPoint.credited_points) : n(focusPoint.base_points) * n(focusPoint.multiplier_snapshot || 1)) : 0;
  const owner = focusPoint?.team_id ? teamMap.get(focusPoint.team_id) : null;

  return <ModalShell onClose={onClose} title={fixture ? `${clubNames[fixture.home_team_id] || 'Home'} vs ${clubNames[fixture.away_team_id] || 'Away'}` : 'Match breakdown'} subtitle={fixture ? `${fixture.gameweek ? `GW ${fixture.gameweek}` : fixture.round_label || 'Fixture'} · ${new Date(fixture.match_date).toLocaleString()} · ${fixture.status}` : ''} wide>
    <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
      <div className="overflow-hidden border border-[var(--border)]"><div className="grid grid-cols-[1fr_auto_auto] gap-3 border-b border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-3 text-[9px] font-black uppercase tracking-[0.1em] text-[var(--text-muted)]"><span>Player</span><span>Stats</span><span>Pts</span></div><div className="max-h-[520px] overflow-y-auto">{rows.map((r) => { const p = playerMap.get(r.player_id) as PlayerRow | undefined; const fp = pointMap.get(keyOf(matchId, r.player_id)) as PointRow | undefined; const matchCredited = fp ? (fp.credited_points != null ? n(fp.credited_points) : n(fp.base_points) * n(fp.multiplier_snapshot || 1)) : null; return <button key={r.player_id} onClick={() => onSelectPlayer(r.player_id)} className={`grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 border-b border-[var(--border)] px-4 py-3 text-left last:border-b-0 ${focus?.player_id === r.player_id ? 'bg-[var(--secondary-surface)]' : 'hover:bg-[var(--secondary-surface)]'}`}><div><div className="text-sm font-black text-white">{p?.name || 'Player'}</div><div className="mt-1 text-[10px] text-[var(--text-muted)]">{clubNames[p?.team_id || ''] || 'Club'} · {p?.position || '—'}</div></div><div className="text-right text-[10px] text-[var(--text-muted)]">{n(r.minutes_played)}m · {n(r.goals)}G · {n(r.assists)}A</div><div className="min-w-[54px] text-right text-sm font-black text-[var(--accent)]">{matchCredited == null ? '—' : matchCredited}</div></button>; })}{!rows.length && <div className="p-5 text-sm text-[var(--text-muted)]">No player stats have been synced for this match yet.</div>}</div></div>

      <div className="space-y-4">
        {focus ? <><section className="border border-[var(--border)] bg-[var(--secondary-surface)] p-4"><div className="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--accent)]">Selected player</div><h3 className="mt-1 text-xl font-black text-white">{focusPlayer?.name || 'Player'}</h3><div className="mt-1 text-xs text-[var(--text-muted)]">{clubNames[focusPlayer?.team_id || ''] || 'Unknown Club'} · {focusPlayer?.position || '—'}</div><div className="mt-4 grid grid-cols-2 gap-2"><MiniStat label="Base Points" value={String(focusPoint?.base_points ?? calculatedBase)} /><MiniStat label="Manager Points" value={focusPoint ? String(Math.round(credited * 10) / 10) : 'Not credited'} /></div>{focusPoint && <div className="mt-3 text-xs text-[var(--text-muted)]">{owner ? `${owner.team_name} · @${owner.manager_username || 'manager'}` : 'League team'} · {focusPoint.leadership_role_snapshot || 'NONE'} · ×{n(focusPoint.multiplier_snapshot || 1)}</div>}</section><section className="border border-[var(--border)] p-4"><div className="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--accent)]">Scoring breakdown</div><div className="mt-3 divide-y divide-[var(--border)]">{breakdown.map((item) => <div key={`${item.label}-${item.value}`} className="grid grid-cols-[1fr_auto] gap-3 py-2.5"><div><div className="text-xs font-bold text-white">{item.label}</div><div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{item.value}</div></div><div className={`text-xs font-black ${item.points >= 0 ? 'text-[var(--accent)]' : 'text-red-300'}`}>{item.points > 0 ? '+' : ''}{item.points}</div></div>)}{!breakdown.length && <div className="py-3 text-xs text-[var(--text-muted)]">No scoring events for this player.</div>}</div><div className="mt-3 border-t border-[var(--border)] pt-3 text-right text-sm font-black text-white">Calculated base: {calculatedBase} pts</div></section><StatGrid stat={focus} /></> : <div className="border border-[var(--border)] p-5 text-sm text-[var(--text-muted)]">Select a player to inspect the scoring breakdown.</div>}
      </div>
    </div>
  </ModalShell>;
};

const StatGrid = ({ stat }: { stat: MatchStat }) => {
  const values = [
    ['Minutes', n(stat.minutes_played)], ['Goals', n(stat.goals)], ['Assists', n(stat.assists)], ['Clean Sheet', stat.clean_sheet ? 'Yes' : 'No'],
    ['Saves', n(stat.saves)], ['Penalty Saves', n(stat.penalty_saves)], ['Def. Actions', n(stat.defensive_actions)], ['Recoveries', n(stat.recoveries)],
    ['Shots on Target', n(stat.shots_on_target)], ['Key Passes', n(stat.key_passes)], ['Successful Dribbles', n(stat.successful_dribbles)], ['Accurate Passes', n(stat.accurate_passes)],
    ['Pass %', `${Math.round(n(stat.passing_accuracy_percent) * 10) / 10}%`], ['Ground Duels Won', n(stat.ground_duels_won)], ['Aerial Duels Won', n(stat.aerial_duels_won)], ['Fouls', n(stat.fouls_committed)],
    ['Yellow', n(stat.yellow_cards)], ['Red', n(stat.red_cards)], ['Own Goals', n(stat.own_goals)], ['Goals Conceded', n(stat.conceded_goals)],
  ];
  return <section className="border border-[var(--border)] p-4"><div className="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--accent)]">Complete match record</div><div className="mt-3 grid grid-cols-2 gap-2">{values.map(([label, value]) => <MiniStat key={String(label)} label={String(label)} value={String(value)} />)}</div></section>;
};

const MiniStat = ({ label, value }: { label: string; value: string }) => <div className="border border-[var(--border)] bg-[var(--main-surface)] p-3"><div className="text-[8px] font-black uppercase tracking-[0.08em] text-[var(--text-muted)]">{label}</div><div className="mt-1 text-sm font-black text-white">{value}</div></div>;

const ModalShell = ({ onClose, title, subtitle, children, wide = false }: { onClose: () => void; title: string; subtitle?: string; children: React.ReactNode; wide?: boolean }) => <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-6" onMouseDown={(e) => { if (e.currentTarget === e.target) onClose(); }}><div className={`max-h-[92vh] w-full overflow-y-auto border border-[var(--border)] bg-[var(--primary-bg)] shadow-2xl ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}><div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--border)] bg-[var(--primary-bg)] px-5 py-4"><div><h2 className="text-xl font-black text-white sm:text-2xl">{title}</h2>{subtitle && <div className="mt-1 text-xs text-[var(--text-muted)]">{subtitle}</div>}</div><button onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center border border-[var(--border)] bg-[var(--secondary-surface)] text-white"><X className="h-4 w-4" /></button></div><div className="p-4 sm:p-5">{children}</div></div></div>;
