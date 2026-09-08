import { allFootballRows } from '../lib/footballData';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Minus, Trophy } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fetchLeagueByIdFromDb, fetchTeamsWithManagersFromDb } from '../lib/db';

type PointRow = {
  team_id: string | null;
  player_id: string;
  match_id: string;
  credited_points: number | null;
  base_points: number | null;
  multiplier_snapshot: number | null;
};

type FixtureRow = {
  id: string;
  gameweek: number | null;
  match_date: string;
  status: string;
};

type Row = {
  teamId: string;
  teamName: string;
  manager: string;
  gwPoints: number;
  totalPoints: number;
  countedPlayers: number;
  rank: number;
  movement: number | null;
};

const credited = (row: PointRow) => row.credited_points != null
  ? Number(row.credited_points)
  : Number(row.base_points || 0) * Number(row.multiplier_snapshot || 1);

export const LeagueFantasyLeaderboard: React.FC<{ leagueId: string }> = ({ leagueId }) => {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasPointRows, setHasPointRows] = useState(false);
  const [rosterType, setRosterType] = useState<'TOP_11' | 'ALL_PLAYERS'>('TOP_11');
  const [gameweeks, setGameweeks] = useState<number[]>([]);
  const [selectedGameweek, setSelectedGameweek] = useState<number | null>(null);
  const [points, setPoints] = useState<PointRow[]>([]);
  const [fixtures, setFixtures] = useState<FixtureRow[]>([]);
  const [teams, setTeams] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    let running = false;
    setLoading(true);
    setError(null);
    const load = async () => {
      if (cancelled || running || document.visibilityState === 'hidden') return;
      running = true;
      try {
        const league = await fetchLeagueByIdFromDb(leagueId);
        if (!league || cancelled) return;

        const [teamRows, pointResult, fixtureResult] = await Promise.all([
          fetchTeamsWithManagersFromDb(leagueId),
          allFootballRows<PointRow>((from, to) => supabase
            .from('football_fantasy_points')
            .select('team_id,player_id,match_id,credited_points,base_points,multiplier_snapshot')
            .eq('league_id', leagueId).order('id').range(from, to)),
          league.football_competition_id
            ? allFootballRows<FixtureRow>((from, to) => supabase
                .from('football_matches')
                .select('id,gameweek,match_date,status')
                .eq('competition_id', league.football_competition_id)
                .order('match_date', { ascending: true }).order('id').range(from, to))
            : Promise.resolve({ data: [] as FixtureRow[] } as any),
        ]);
        if (cancelled) return;

        const pointRows = (pointResult.data || []) as PointRow[];
        const fixtureRows = (fixtureResult.data || []) as FixtureRow[];
        const availableWeeks = Array.from(new Set(fixtureRows.map((f) => f.gameweek).filter((v): v is number => typeof v === 'number'))).sort((a, b) => a - b);
        const pointMatchIds = new Set(pointRows.map((p) => p.match_id));
        const scoredWeeks = fixtureRows
          .filter((f) => pointMatchIds.has(f.id) && typeof f.gameweek === 'number')
          .map((f) => f.gameweek as number);
        const latestWeek = scoredWeeks.length ? Math.max(...scoredWeeks) : (availableWeeks.length ? availableWeeks[0] : null);

        setRosterType(league.scoring_roster_type === 'ALL_PLAYERS' ? 'ALL_PLAYERS' : 'TOP_11');
        setHasPointRows(pointRows.length > 0);
        setTeams(teamRows);
        setPoints(pointRows);
        setFixtures(fixtureRows);
        setGameweeks(availableWeeks);
        setSelectedGameweek((current) => current && availableWeeks.includes(current) ? current : latestWeek);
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
  }, [leagueId]);

  useEffect(() => {
    if (!teams.length) {
      setRows([]);
      return;
    }

    const fixtureMap = new Map(fixtures.map((f) => [f.id, f]));
    const currentWeek = selectedGameweek;

    const buildTotals = (maxGw: number | null, exactGw: number | null) => {
      const map = new Map<string, { total: number; players: Set<string> }>();
      points.forEach((row) => {
        if (!row.team_id) return;
        const fixture = fixtureMap.get(row.match_id);
        const gw = fixture?.gameweek ?? null;
        if (maxGw != null && (gw == null || gw > maxGw)) return;
        if (exactGw != null && gw !== exactGw) return;
        const bucket = map.get(row.team_id) || { total: 0, players: new Set<string>() };
        bucket.total += credited(row);
        bucket.players.add(row.player_id);
        map.set(row.team_id, bucket);
      });
      return map;
    };

    const cumulative = buildTotals(currentWeek, null);
    const gameweekOnly = buildTotals(null, currentWeek);
    const previous = currentWeek != null && currentWeek > 1 ? buildTotals(currentWeek - 1, null) : new Map<string, { total: number; players: Set<string> }>();

    const previousOrder = [...teams]
      .map((team) => ({ teamId: team.id, points: previous.get(team.id)?.total || 0, teamName: team.team_name }))
      .sort((a, b) => b.points - a.points || a.teamName.localeCompare(b.teamName));
    const previousRank = new Map(previousOrder.map((row, index) => [row.teamId, index + 1]));

    const leaderboard = teams
      .map((team) => ({
        teamId: team.id,
        teamName: team.team_name,
        manager: team.manager_username || 'manager',
        gwPoints: Math.round((gameweekOnly.get(team.id)?.total || 0) * 10) / 10,
        totalPoints: Math.round((cumulative.get(team.id)?.total || 0) * 10) / 10,
        countedPlayers: cumulative.get(team.id)?.players.size || 0,
      }))
      .sort((a, b) => b.totalPoints - a.totalPoints || b.gwPoints - a.gwPoints || a.teamName.localeCompare(b.teamName));

    setRows(leaderboard.map((row, index) => {
      const rank = index + 1;
      const oldRank = currentWeek != null && currentWeek > 1 ? previousRank.get(row.teamId) || rank : null;
      return { ...row, rank, movement: oldRank == null ? null : oldRank - rank };
    }));
  }, [teams, points, fixtures, selectedGameweek]);

  const leaderPoints = useMemo(() => rows[0]?.totalPoints ?? 0, [rows]);

  if (loading) return <div className="h-44 animate-pulse border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]" />;

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-amber-300 text-[13px] leading-6">Points could not refresh: {error}. Retrying automatically.</p>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Matchday standings</div>
          <h2 className="mt-1 text-white av-card-title">Points Table</h2>
          <p className="mt-1 max-w-2xl text-[var(--text-muted)] text-[13px] leading-6">
            {rosterType === 'TOP_11' ? 'The league Top 11 selection is applied when points are generated.' : 'Every eligible squad player counts.'} Captain and Vice-Captain multipliers are snapshotted per match, so later changes cannot rewrite an already-scored fixture.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {gameweeks.length > 0 && (
            <select
              value={selectedGameweek ?? ''}
              onChange={(e) => setSelectedGameweek(e.target.value ? Number(e.target.value) : null)}
              className="min-h-[38px] border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-xs font-bold text-white focus:border-[#29d39c]"
            >
              {gameweeks.map((gw) => <option key={gw} value={gw}>GW {gw}</option>)}
            </select>
          )}
          <Trophy className="h-5 w-5 text-[var(--accent)]" />
        </div>
      </div>

      {!hasPointRows && <div className="border border-[var(--border)] bg-[var(--secondary-surface)] p-3 text-xs text-[var(--text-muted)]">No football fantasy points have been generated yet. Teams remain at 0 until a completed stats sync produces scoring rows.</div>}

      <div className="overflow-x-auto border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">
        <div className="min-w-[620px]">
          <div className="grid grid-cols-[54px_1fr_110px_110px_74px] gap-3 border-b border-[var(--border)] px-4 py-2 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">
            <span>Rank</span><span>Team</span><span className="text-right">GW Pts</span><span className="text-right">Total</span><span className="text-right">Move</span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {rows.map((row) => (
              <div key={row.teamId} className="grid grid-cols-[54px_1fr_110px_110px_74px] items-center gap-3 px-4 py-3">
                <span className={`text-sm font-bold ${row.rank === 1 && leaderPoints > 0 ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}>#{row.rank}</span>
                <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{row.teamName}</div><div className="mt-0.5 text-[11px] text-[var(--text-muted)]">@{row.manager} · {row.countedPlayers} scoring players</div></div>
                <span className="text-right text-sm font-bold tabular-nums text-white">{row.gwPoints}</span>
                <span className="text-right text-sm font-bold tabular-nums text-[var(--accent)]">{row.totalPoints}</span>
                <span className="flex justify-end">
                  {row.movement == null || row.movement === 0 ? <Minus className="h-4 w-4 text-[var(--text-muted)]" /> : row.movement > 0 ? <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400"><ArrowUp className="h-4 w-4" />{row.movement}</span> : <span className="inline-flex items-center gap-1 text-xs font-bold text-red-400"><ArrowDown className="h-4 w-4" />{Math.abs(row.movement)}</span>}
                </span>
              </div>
            ))}
            {!rows.length && <div className="p-6 text-sm text-[var(--text-muted)]">No teams have joined this league yet.</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
