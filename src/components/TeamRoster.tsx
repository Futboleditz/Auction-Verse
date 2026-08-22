import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, CheckCircle2, Crown, Shield, Star, Users } from 'lucide-react';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import {
  DbLeague,
  DetailedSquadMember,
  JoinedTeamWithManager,
  fetchLeagueByIdFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchTeamsWithManagersFromDb,
  updateSquadLeadershipRoleInDb,
} from '../lib/db';

interface TeamRosterProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

export const TeamRoster: React.FC<TeamRosterProps> = ({ activeLeague, user, setCurrentTab }) => {
  const leagueId = activeLeague.id;
  const [league, setLeague] = useState<DbLeague | null>(null);
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [squad, setSquad] = useState<DetailedSquadMember[]>([]);
  const [clubNames, setClubNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSquad = useCallback(async (teamId: string) => {
    const members = await fetchSquadMembersWithDetailsFromDb(teamId);
    setSquad(members);
    const ids = Array.from(new Set(members.map((m) => m.real_team).filter((v): v is string => Boolean(v))));
    if (ids.length) {
      const { data } = await supabase.from('football_teams').select('id,name').in('id', ids);
      const map: Record<string, string> = {};
      (data || []).forEach((row: any) => { map[row.id] = row.name; });
      setClubNames(map);
    } else {
      setClubNames({});
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [leagueData, teamRows] = await Promise.all([
        fetchLeagueByIdFromDb(leagueId),
        fetchTeamsWithManagersFromDb(leagueId),
      ]);
      setLeague(leagueData);
      setTeams(teamRows);
      const own = teamRows.find((t) => user?.id && t.manager_id === user.id);
      const first = own || teamRows[0];
      if (first) {
        setSelectedTeamId(first.id);
        await loadSquad(first.id);
      } else {
        setSelectedTeamId('');
        setSquad([]);
      }
    } catch (e: any) {
      setError(e?.message || 'Could not load team management.');
    } finally {
      setLoading(false);
    }
  }, [leagueId, loadSquad, user?.id]);

  useEffect(() => { load(); }, [load]);

  const myTeam = useMemo(() => teams.find((t) => user?.id && t.manager_id === user.id) || null, [teams, user?.id]);
  const selectedTeam = teams.find((t) => t.id === selectedTeamId) || null;
  const isMyTeam = Boolean(myTeam && selectedTeamId === myTeam.id);
  const maxSquadSize = league?.max_squad_size || (activeLeague as any).maxSquadSize || 15;

  const changeTeam = async (teamId: string) => {
    setSelectedTeamId(teamId);
    setLoading(true);
    await loadSquad(teamId);
    setLoading(false);
  };

  const setLeadership = async (member: DetailedSquadMember, role: 'CAPTAIN' | 'VICE_CAPTAIN' | 'NONE') => {
    if (!myTeam || selectedTeamId !== myTeam.id) return;
    if (role === 'CAPTAIN' && member.leadership_role === 'VICE_CAPTAIN') return alert('Remove Vice-Captain from this player first.');
    if (role === 'VICE_CAPTAIN' && member.leadership_role === 'CAPTAIN') return alert('Remove Captain from this player first.');
    const multiplier = role === 'CAPTAIN' ? 2 : role === 'VICE_CAPTAIN' ? 1.5 : 1;
    const result = await updateSquadLeadershipRoleInDb(member.id, myTeam.id, role, multiplier);
    if (!result.success) return alert(result.error || 'Could not update Captain/Vice-Captain.');
    await loadSquad(myTeam.id);
  };

  if (loading && teams.length === 0) {
    return <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-[var(--text-muted)]">Loading team management…</div>;
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 pb-12">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <button
          onClick={() => setCurrentTab('auction-league')}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-2 text-xs font-bold text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to league
        </button>
        <div className="hidden text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)] sm:block">
          {league?.name || 'League'}
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0f141a] shadow-2xl shadow-black/10">
        <div className="flex flex-col gap-5 border-b border-white/10 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div>
            <div className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-[var(--accent)]">Team management</div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">My Team</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
              View your drafted roster and manage Captain or Vice-Captain assignments.
            </p>
          </div>

          <div className="w-full sm:w-auto sm:min-w-[260px]">
            <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Viewing squad</label>
            <select
              value={selectedTeamId}
              onChange={(e) => changeTeam(e.target.value)}
              className="min-h-[46px] w-full rounded-lg border border-white/10 bg-[#171c23] px-3 text-sm font-bold text-white outline-none transition focus:border-white/25"
            >
              {teams.map((team) => (
                <option key={team.id} value={team.id}>{team.team_name}{team.id === myTeam?.id ? ' (My Team)' : ''}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-px bg-white/5 sm:grid-cols-3">
          <div className="bg-[#11171e] px-5 py-4">
            <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Squad</div>
            <div className="mt-1 text-xl font-black text-white">{squad.length}<span className="text-sm text-[var(--text-muted)]">/{maxSquadSize}</span></div>
          </div>
          <div className="bg-[#11171e] px-5 py-4">
            <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Captain</div>
            <div className="mt-1 truncate text-sm font-black text-white">{squad.find((m) => m.leadership_role === 'CAPTAIN')?.player_name || 'Not selected'}</div>
          </div>
          <div className="bg-[#11171e] px-5 py-4">
            <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Vice-Captain</div>
            <div className="mt-1 truncate text-sm font-black text-white">{squad.find((m) => m.leadership_role === 'VICE_CAPTAIN')?.player_name || 'Not selected'}</div>
          </div>
        </div>
      </section>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>}

      <section className="overflow-hidden rounded-xl border border-white/10 bg-[#171c23]">
        <div className="flex items-center justify-between border-b border-white/10 bg-[#141a21] px-4 py-4 sm:px-5">
          <div>
            <div className="text-base font-black text-white">{selectedTeam?.team_name || 'Team'}</div>
            <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">
              {squad.length}/{maxSquadSize} players {isMyTeam ? '· Your squad' : '· League squad'}
            </div>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[var(--accent)]">
            <Users className="h-5 w-5" />
          </div>
        </div>

        {squad.length ? (
          <div className="divide-y divide-white/5">
            {squad.map((member) => {
              const club = clubNames[member.real_team || ''] || 'Club unavailable';
              const isCaptain = member.leadership_role === 'CAPTAIN';
              const isViceCaptain = member.leadership_role === 'VICE_CAPTAIN';

              return (
                <div key={member.id} className="group grid gap-4 px-4 py-4 transition hover:bg-white/[0.025] sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:px-5">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#252a32] text-[var(--text-muted)]">
                      <Shield className="h-5 w-5" />
                      {isCaptain && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-black text-black">C</span>}
                      {isViceCaptain && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-400 px-1 text-[8px] font-black text-black">VC</span>}
                    </div>

                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="truncate text-sm font-black text-white sm:text-base">{member.player_name}</div>
                        {isCaptain && <Crown className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />}
                        {isViceCaptain && <Star className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                      </div>
                      <div className="mt-1 truncate text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">{member.player_role} · {club}</div>
                    </div>
                  </div>

                  <div className="sm:text-right">
                    <div className="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--text-muted)]">Auction price</div>
                    <div className="mt-1 text-lg font-black text-white">{member.acquired_price} <span className="text-xs text-[var(--text-muted)]">CR</span></div>
                  </div>

                  {isMyTeam ? (
                    <div className="flex gap-2 sm:justify-end">
                      <button
                        onClick={() => setLeadership(member, isCaptain ? 'NONE' : 'CAPTAIN')}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-[10px] font-black transition ${
                          isCaptain
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-black'
                            : 'border-white/10 bg-white/[0.025] text-white hover:border-white/25 hover:bg-white/5'
                        }`}
                      >
                        <Crown className="h-3 w-3" />
                        {isCaptain ? 'Captain' : 'Set C'}
                      </button>
                      <button
                        onClick={() => setLeadership(member, isViceCaptain ? 'NONE' : 'VICE_CAPTAIN')}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-[10px] font-black transition ${
                          isViceCaptain
                            ? 'border-emerald-400 bg-emerald-400 text-black'
                            : 'border-white/10 bg-white/[0.025] text-white hover:border-white/25 hover:bg-white/5'
                        }`}
                      >
                        <Star className="h-3 w-3" />
                        {isViceCaptain ? 'Vice-Captain' : 'Set VC'}
                      </button>
                    </div>
                  ) : (
                    <div className="flex min-h-[36px] items-center sm:justify-end">
                      {isCaptain ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.08em] text-[var(--accent)]"><Crown className="h-3 w-3" />Captain</span>
                      ) : isViceCaptain ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.08em] text-emerald-300"><Star className="h-3 w-3" />Vice-Captain</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.08em] text-[var(--text-muted)]"><CheckCircle2 className="h-4 w-4" />Squad player</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-5 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[var(--text-muted)]"><Users className="h-5 w-5" /></div>
            <div className="mt-4 text-sm font-bold text-white">No players in this squad yet.</div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">Drafted players will appear here automatically.</div>
          </div>
        )}
      </section>
    </div>
  );
};
