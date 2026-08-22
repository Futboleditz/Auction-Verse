import React, { useEffect, useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fetchLeagueByIdFromDb, fetchTeamsWithManagersFromDb } from '../lib/db';

type Row = {
  teamId: string;
  teamName: string;
  manager: string;
  points: number;
  countedPlayers: number;
};

export const LeagueFantasyLeaderboard: React.FC<{ leagueId: string }> = ({ leagueId }) => {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasPointRows, setHasPointRows] = useState(false);
  const [rosterType, setRosterType] = useState<'TOP_11' | 'ALL_PLAYERS'>('TOP_11');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [league, teams, pointsResult] = await Promise.all([
          fetchLeagueByIdFromDb(leagueId),
          fetchTeamsWithManagersFromDb(leagueId),
          supabase
            .from('football_fantasy_points')
            .select('team_id,player_id,credited_points,base_points,multiplier_snapshot')
            .eq('league_id', leagueId),
        ]);
        if (cancelled) return;

        const scoringRosterType = league?.scoring_roster_type === 'ALL_PLAYERS' ? 'ALL_PLAYERS' : 'TOP_11';
        setRosterType(scoringRosterType);
        const pointRows = pointsResult.data || [];
        setHasPointRows(pointRows.length > 0);

        const byTeam = new Map<string, { points: number; players: Set<string> }>();
        pointRows.forEach((row: any) => {
          if (!row.team_id) return;
          const bucket = byTeam.get(row.team_id) || { points: 0, players: new Set<string>() };
          const credited = row.credited_points != null
            ? Number(row.credited_points)
            : Number(row.base_points || 0) * Number(row.multiplier_snapshot || 1);
          bucket.points += credited;
          bucket.players.add(row.player_id);
          byTeam.set(row.team_id, bucket);
        });

        const leaderboard = teams.map((team) => {
          const bucket = byTeam.get(team.id) || { points: 0, players: new Set<string>() };
          return {
            teamId: team.id,
            teamName: team.team_name,
            manager: team.manager_username || 'manager',
            points: Math.round(bucket.points * 10) / 10,
            countedPlayers: bucket.players.size,
          };
        }).sort((a, b) => b.points - a.points || a.teamName.localeCompare(b.teamName));

        setRows(leaderboard);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [leagueId]);

  const leaderPoints = useMemo(() => rows[0]?.points ?? 0, [rows]);

  if (loading) return <div className="h-44 animate-pulse border border-[var(--border)] bg-[var(--main-surface)]" />;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Live league scoring</div>
          <h2 className="mt-1 text-2xl font-black text-white">Leaderboard</h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {rosterType === 'TOP_11' ? 'The league Top 11 selection is applied when points are generated.' : 'Every eligible squad player counts.'} Captain and Vice-Captain multipliers are snapshotted per match, so later C/VC changes do not rewrite old scores.
          </p>
        </div>
        <Trophy className="h-5 w-5 text-[var(--accent)]" />
      </div>
      {!hasPointRows && <div className="border border-[var(--border)] bg-[var(--secondary-surface)] p-3 text-xs text-[var(--text-muted)]">No football fantasy points have been generated yet. Teams are shown at 0 until synced match data produces points.</div>}
      <div className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--main-surface)]">
        {rows.map((row, index) => (
          <div key={row.teamId} className="grid grid-cols-[38px_1fr_auto] items-center gap-3 px-4 py-3">
            <span className={`text-sm font-black ${index === 0 && leaderPoints > 0 ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}>#{index + 1}</span>
            <div className="min-w-0"><div className="truncate text-sm font-extrabold text-white">{row.teamName}</div><div className="mt-0.5 text-[10px] text-[var(--text-muted)]">@{row.manager} · {row.countedPlayers} scoring players</div></div>
            <span className="text-sm font-black tabular-nums text-[var(--accent)]">{row.points} pts</span>
          </div>
        ))}
        {!rows.length && <div className="p-6 text-sm text-[var(--text-muted)]">No teams have joined this league yet.</div>}
      </div>
    </div>
  );
};
