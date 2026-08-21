import React, { useEffect, useState } from 'react';
import { DetailedSquadMember, JoinedTeamWithManager, fetchSquadMembersWithDetailsFromDb } from '../lib/db';

export const AllTeamsSquadBoard = ({ teams }: { teams: JoinedTeamWithManager[] }) => {
  const [squads, setSquads] = useState<Record<string, DetailedSquadMember[]>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const entries = await Promise.all(teams.map(async (team) => [team.id, await fetchSquadMembersWithDetailsFromDb(team.id)] as const));
      if (!cancelled) {
        setSquads(Object.fromEntries(entries));
        setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [teams]);

  if (!teams.length) return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)]">No teams are available to compare yet.</div>;
  if (loading) return <div className="h-56 animate-pulse border border-[var(--border)] bg-[var(--main-surface)]" />;

  return (
    <section className="space-y-3">
      <div>
        <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">All teams</div>
        <h3 className="mt-1 text-xl font-black text-white">Squad Board</h3>
        <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Scan every squad side-by-side. Captain and vice-captain markers are shown beside each player.</p>
      </div>
      <div className="overflow-x-auto pb-2 scrollbar-none">
        <div className="flex min-w-max gap-3">
          {teams.map((team, index) => {
            const squad = squads[team.id] || [];
            return (
              <div key={team.id} className="w-[250px] shrink-0 overflow-hidden border border-[var(--border)] bg-[var(--main-surface)]">
                <div className="border-b border-[var(--border)] bg-[var(--secondary-surface)] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><div className="truncate text-sm font-black text-white">{team.team_name}</div><div className="mt-1 truncate text-[9px] text-[var(--text-muted)]">@{team.manager_username || 'manager'}</div></div>
                    <span className="text-[9px] font-black text-[var(--accent)]">#{index + 1}</span>
                  </div>
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {squad.map((player) => (
                    <div key={player.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0"><div className="truncate text-xs font-extrabold text-white">{player.player_name}</div><div className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.07em] text-[var(--text-muted)]">{player.player_role}</div></div>
                      <div className="shrink-0 text-[8px] font-black text-[var(--accent)]">{player.leadership_role === 'CAPTAIN' ? 'C' : player.leadership_role === 'VICE_CAPTAIN' ? 'VC' : ''}</div>
                    </div>
                  ))}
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
