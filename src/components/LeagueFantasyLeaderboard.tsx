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
        const [league, teams, squadResult, pointsResult] = await Promise.all([
          fetchLeagueByIdFromDb(leagueId),
          fetchTeamsWithManagersFromDb(leagueId),
          supabase.from('squad_members').select('team_id,player_id,leadership_role').eq('league_id', leagueId),
          supabase.from('football_fantasy_points').select('player_id,base_points').eq('league_id', leagueId),
        ]);
        if (cancelled) return;
        const scoringRosterType = league?.scoring_roster_type === 'ALL_PLAYERS' ? 'ALL_PLAYERS' : 'TOP_11';
        setRosterType(scoringRosterType);
        const pointRows = pointsResult.data || [];
        setHasPointRows(pointRows.length > 0);

        const playerTotals = new Map<string, number>();
        pointRows.forEach((row: any) => {
          playerTotals.set(row.player_id, (playerTotals.get(row.player_id) || 0) + Number(row.base_points || 0));
        });

        const squad = squadResult.data || [];
        const leaderboard = teams.map((team) => {
          const scoredPlayers = squad
            .filter((member: any) => member.team_id === team.id)
            .map((member: any) => {
              const base = playerTotals.get(member.player_id) || 0;
              const multiplier = member.leadership_role === 'CAPTAIN' ? 2 : member.leadership_role === 'VICE_CAPTAIN' ? 1.5 : 1;
              return base * multiplier;
            })
            .sort((a: number, b: number) => b - a);
          const counted = scoringRosterType === 'TOP_11' ? scoredPlayers.slice(0, 11) : scoredPlayers;
          return {
            teamId: team.id,
            teamName: team.team_name,
            manager: team.manager_username || 'manager',
            points: Math.round(counted.reduce((sum: number, value: number) => sum + value, 0) * 10) / 10,
            countedPlayers: counted.length,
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
          <p className="mt-1 text-xs text-[var(--text-muted)]">{rosterType === 'TOP_11' ? 'Best 11 scoring players count for each team.' : 'Every squad player counts.'} Captain is 2× and Vice-Captain is 1.5×.</p>
        </div>
        <Trophy className="h-5 w-5 text-[var(--accent)]" />
      </div>
      {!hasPointRows && <div className="border border-[var(--border)] bg-[var(--secondary-surface)] p-3 text-xs text-[var(--text-muted)]">No football fantasy points have been generated yet. Teams are shown at 0 until synced match data produces points.</div>}
      <div className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--main-surface)]">
        {rows.map((row, index) => (
          <div key={row.teamId} className="grid grid-cols-[38px_1fr_auto] items-center gap-3 px-4 py-3">
            <span className={`text-sm font-black ${index === 0 && leaderPoints > 0 ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}>#{index + 1}</span>
            <div className="min-w-0"><div className="truncate text-sm font-extrabold text-white">{row.teamName}</div><div className="mt-0.5 text-[10px] text-[var(--text-muted)]">@{row.manager} · {row.countedPlayers} counted</div></div>
            <span className="text-sm font-black tabular-nums text-[var(--accent)]">{row.points} pts</span>
          </div>
        ))}
        {!rows.length && <div className="p-6 text-sm text-[var(--text-muted)]">No teams have joined this league yet.</div>}
      </div>
    </div>
  );
};
