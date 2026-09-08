import React, { useEffect, useMemo, useState } from 'react';
import { DetailedSquadMember, JoinedTeamWithManager, fetchSquadMembersWithDetailsFromDb } from '../lib/db';
import { supabase } from '../lib/supabase';

type PointRow = {
  team_id: string | null;
  player_id: string;
  credited_points: number | null;
  base_points: number | null;
  multiplier_snapshot: number | null;
};

type FootballPlayerClubRow = { id: string; team_id: string | null };
type FootballTeamRow = { id: string; name: string };

const credited = (row: PointRow) => row.credited_points != null
  ? Number(row.credited_points)
  : Number(row.base_points || 0) * Number(row.multiplier_snapshot || 1);

const fmt = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(1);

export const AllTeamsSquadBoard = ({ teams, leagueId }: { teams: JoinedTeamWithManager[]; leagueId: string }) => {
  const [squads, setSquads] = useState<Record<string, DetailedSquadMember[]>>({});
  const [points, setPoints] = useState<PointRow[]>([]);
  const [playerClubs, setPlayerClubs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);

      const [entries, pointResult] = await Promise.all([
        Promise.all(teams.map(async (team) => [team.id, await fetchSquadMembersWithDetailsFromDb(team.id)] as const)),
        supabase
          .from('football_fantasy_points')
          .select('team_id,player_id,credited_points,base_points,multiplier_snapshot')
          .eq('league_id', leagueId),
      ]);

      const squadMap = Object.fromEntries(entries);
      const playerIds = Array.from(new Set(entries.flatMap(([, squad]) => squad.map((p) => p.player_id).filter(Boolean))));
      const clubMap: Record<string, string> = {};

      if (playerIds.length) {
        const { data: playerRows } = await supabase
          .from('football_players')
          .select('id,team_id')
          .in('id', playerIds);

        const typedPlayers = (playerRows || []) as FootballPlayerClubRow[];
        const teamIds = Array.from(new Set(typedPlayers.map((p) => p.team_id).filter((id): id is string => Boolean(id))));

        if (teamIds.length) {
          const { data: teamRows } = await supabase
            .from('football_teams')
            .select('id,name')
            .in('id', teamIds);

          const teamNameById = new Map(((teamRows || []) as FootballTeamRow[]).map((team) => [team.id, team.name]));
          typedPlayers.forEach((player) => {
            if (player.team_id) clubMap[player.id] = teamNameById.get(player.team_id) || '';
          });
        }
      }

      if (!cancelled) {
        setSquads(squadMap);
        setPoints((pointResult.data || []) as PointRow[]);
        setPlayerClubs(clubMap);
        setLoading(false);
      }
    };

    load();
    const timer = window.setInterval(load, 30_000);
    window.addEventListener('focus', load);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [teams, leagueId]);

  const playerPoints = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of points) {
      if (!row.team_id) continue;
      const key = `${row.team_id}:${row.player_id}`;
      map.set(key, (map.get(key) || 0) + credited(row));
    }
    return map;
  }, [points]);

  const teamPoints = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of points) {
      if (!row.team_id) continue;
      map.set(row.team_id, (map.get(row.team_id) || 0) + credited(row));
    }
    return map;
  }, [points]);

  const rankedTeams = useMemo(() => [...teams].sort((a, b) => {
    const diff = (teamPoints.get(b.id) || 0) - (teamPoints.get(a.id) || 0);
    return diff || a.team_name.localeCompare(b.team_name);
  }), [teams, teamPoints]);

  if (!teams.length) return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">No teams are available to compare yet.</div>;
  if (loading) return <div className="h-56 animate-pulse border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]" />;

  return (
    <section className="space-y-6">
      <div>
        <div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">All teams</div>
        <h3 className="mt-1 text-white av-card-title">Squad Board</h3>
        <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Team totals, player points, clubs, positions and Captain/Vice-Captain markers are all shown together.</p>
      </div>

      <div className="overflow-x-auto pb-2 scrollbar-none">
        <div className="flex min-w-max gap-6">
          {rankedTeams.map((team, index) => {
            const squad = squads[team.id] || [];
            const total = teamPoints.get(team.id) || 0;

            return (
              <div key={team.id} className="w-[300px] shrink-0 overflow-hidden border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">
                <div className="border-b border-[var(--border)] bg-[var(--secondary-surface)] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-white">{team.team_name}</div>
                      <div className="mt-1 truncate text-[11px] text-[var(--text-muted)]">@{team.manager_username || 'manager'}</div>
                      <div className="mt-2 text-lg font-bold tabular-nums text-[var(--accent)]">{fmt(total)} <span className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">pts</span></div>
                    </div>
                    <span className="text-[11px] font-bold text-[var(--accent)]">#{index + 1}</span>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {squad.map((player) => {
                    const pts = playerPoints.get(`${team.id}:${player.player_id}`) || 0;
                    const marker = player.leadership_role === 'CAPTAIN' ? 'C' : player.leadership_role === 'VICE_CAPTAIN' ? 'VC' : '';
                    const club = playerClubs[player.player_id] || 'Club unavailable';

                    return (
                      <div key={player.id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-5 py-4">
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <div className="truncate text-xs font-bold text-white">{player.player_name}</div>
                            {marker && <span className="shrink-0 text-[11px] font-bold text-[var(--accent)]">{marker}</span>}
                          </div>
                          <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">
                            <span className="shrink-0">{player.player_role}</span>
                            <span className="opacity-50">•</span>
                            <span className="truncate normal-case tracking-normal">{club}</span>
                          </div>
                        </div>
                        <div className="min-w-[42px] text-right text-xs font-bold tabular-nums text-white">{fmt(pts)}</div>
                      </div>
                    );
                  })}
                  {!squad.length && <div className="p-4 text-xs text-[var(--text-muted)]">No players yet.</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
