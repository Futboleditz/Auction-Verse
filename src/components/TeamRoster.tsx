import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, CheckCircle2, Crown, Star, Users } from 'lucide-react';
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

  if (loading && teams.length === 0) return <div className="mx-auto max-w-5xl p-8 text-sm text-[var(--text-muted)]">Loading team management…</div>;

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-10">
      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <button onClick={() => setCurrentTab('auction-league')} className="mb-3 inline-flex items-center gap-2 text-xs font-bold text-[var(--text-muted)] hover:text-white"><ArrowLeft className="h-4 w-4" /> Back to league</button>
            <div className="text-[9px] font-black uppercase tracking-[0.14em] text-[var(--accent)]">Team management</div>
            <h1 className="mt-1 text-2xl font-black text-white">Squad & Leadership</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">Manage your squad view and Captain/Vice-Captain only. Trades and Waivers live in Tournament Hub so there is one real source of truth.</p>
          </div>
          <select value={selectedTeamId} onChange={(e) => changeTeam(e.target.value)} className="min-h-[44px] border border-[var(--border)] bg-[var(--canvas)] px-3 text-sm font-bold text-white">
            {teams.map((team) => <option key={team.id} value={team.id}>{team.team_name}{team.id === myTeam?.id ? ' (My Team)' : ''}</option>)}
          </select>
        </div>
      </section>

      {error && <div className="border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}

      <section className="border border-[var(--border)] bg-[var(--main-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div><div className="text-sm font-black text-white">{selectedTeam?.team_name || 'Team'}</div><div className="mt-1 text-[10px] text-[var(--text-muted)]">{squad.length}/{maxSquadSize} players</div></div>
          <Users className="h-5 w-5 text-[var(--accent)]" />
        </div>
        {squad.length ? <div className="divide-y divide-[var(--border)]">{squad.map((member) => {
          const club = clubNames[member.real_team || ''] || 'Club unavailable';
          return <div key={member.id} className="grid gap-3 px-4 py-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
            <div><div className="text-sm font-extrabold text-white">{member.player_name}</div><div className="mt-1 text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">{club} · {member.player_role}</div></div>
            <div className="text-xs font-black text-[var(--accent)]">{member.acquired_price} CR</div>
            {isMyTeam ? <div className="flex gap-2">
              <button onClick={() => setLeadership(member, member.leadership_role === 'CAPTAIN' ? 'NONE' : 'CAPTAIN')} className={`inline-flex min-h-[34px] items-center gap-1 border px-2 text-[10px] font-black ${member.leadership_role === 'CAPTAIN' ? 'border-[var(--accent)] bg-[var(--accent)] text-black' : 'border-[var(--border)] text-white'}`}><Crown className="h-3 w-3" />{member.leadership_role === 'CAPTAIN' ? 'C' : 'Set C'}</button>
              <button onClick={() => setLeadership(member, member.leadership_role === 'VICE_CAPTAIN' ? 'NONE' : 'VICE_CAPTAIN')} className={`inline-flex min-h-[34px] items-center gap-1 border px-2 text-[10px] font-black ${member.leadership_role === 'VICE_CAPTAIN' ? 'border-emerald-500 bg-emerald-500 text-black' : 'border-[var(--border)] text-white'}`}><Star className="h-3 w-3" />{member.leadership_role === 'VICE_CAPTAIN' ? 'VC' : 'Set VC'}</button>
            </div> : <div className="text-[10px] font-black uppercase text-[var(--text-muted)]">{member.leadership_role === 'CAPTAIN' ? 'Captain' : member.leadership_role === 'VICE_CAPTAIN' ? 'Vice-Captain' : <CheckCircle2 className="h-4 w-4" />}</div>}
          </div>;
        })}</div> : <div className="p-8 text-sm text-[var(--text-muted)]">No players in this squad yet.</div>}
      </section>
    </div>
  );
};
