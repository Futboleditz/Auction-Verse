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

interface AuctionTeamRosterProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

const roleGroup = (role: string | null | undefined) => {
  const value = String(role || '').toUpperCase();
  if (value.includes('GOAL') || value === 'GK' || value === 'G' || value.includes('KEEPER')) return 'GK';
  if (value.includes('DEF') || ['D', 'CB', 'LB', 'RB', 'LWB', 'RWB'].includes(value)) return 'DEF';
  if (value.includes('MID') || ['M', 'CM', 'CAM', 'CDM', 'LM', 'RM'].includes(value)) return 'MID';
  if (value.includes('FOR') || value.includes('ATT') || ['F', 'FW', 'ST', 'CF', 'LW', 'RW'].includes(value)) return 'FWD';
  return 'OTHER';
};

export const AuctionTeamRoster: React.FC<AuctionTeamRosterProps> = ({ activeLeague, user, setCurrentTab }) => {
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

  const grouped = useMemo(() => ({
    FWD: squad.filter((p) => roleGroup(p.player_role) === 'FWD'),
    MID: squad.filter((p) => roleGroup(p.player_role) === 'MID'),
    DEF: squad.filter((p) => roleGroup(p.player_role) === 'DEF'),
    GK: squad.filter((p) => roleGroup(p.player_role) === 'GK'),
    OTHER: squad.filter((p) => roleGroup(p.player_role) === 'OTHER'),
  }), [squad]);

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

  const PlayerCard = ({ member, compact = false }: { member: DetailedSquadMember; compact?: boolean }) => {
    const club = clubNames[member.real_team || ''] || 'Club unavailable';
    const isCaptain = member.leadership_role === 'CAPTAIN';
    const isViceCaptain = member.leadership_role === 'VICE_CAPTAIN';
    return (
      <div className={`group relative flex flex-col items-center ${compact ? 'w-16 sm:w-20' : 'w-20 sm:w-24 md:w-28'}`}>
        <div className={`relative flex items-center justify-center overflow-hidden rounded-xl border-2 bg-[#2f3844] transition-all ${compact ? 'h-12 w-12 sm:h-14 sm:w-14' : 'h-16 w-16 sm:h-18 sm:w-18 md:h-20 md:w-20'} ${isCaptain || isViceCaptain ? 'border-[#056ced]/60 shadow-[0_0_18px_rgba(5,108,237,0.18)]' : 'border-white/10 group-hover:border-white/30'}`}>
          <Shield className={`${compact ? 'h-5 w-5' : 'h-7 w-7'} text-white/25`} />
          <div className="absolute inset-x-0 bottom-0 bg-[#242c36]/95 py-0.5 text-center text-[8px] font-black uppercase tracking-[0.08em] text-white/80 sm:text-[9px]">{member.player_role || roleGroup(member.player_role)}</div>
          {isCaptain && <span className="absolute right-0 top-0 rounded-bl-md bg-[#ff004c] px-1.5 py-0.5 text-[8px] font-black text-white">C</span>}
          {isViceCaptain && <span className="absolute right-0 top-0 rounded-bl-md bg-[#056ced] px-1.5 py-0.5 text-[8px] font-black text-white">VC</span>}
        </div>
        <div className="mt-2 w-full text-center">
          <div className="truncate text-[11px] font-black leading-tight text-white sm:text-xs md:text-sm">{member.player_name}</div>
          <div className="mt-1 truncate font-mono text-[9px] text-[#b0b8c4] sm:text-[10px]">{club} · {member.acquired_price} CR</div>
        </div>
        {isMyTeam && !compact && (
          <div className="mt-2 flex gap-1">
            <button onClick={() => setLeadership(member, isCaptain ? 'NONE' : 'CAPTAIN')} className={`rounded-md border px-1.5 py-1 text-[8px] font-black transition ${isCaptain ? 'border-[#ff004c] bg-[#ff004c] text-white' : 'border-white/10 bg-white/5 text-white/80 hover:border-white/25'}`}><Crown className="inline h-2.5 w-2.5" /> C</button>
            <button onClick={() => setLeadership(member, isViceCaptain ? 'NONE' : 'VICE_CAPTAIN')} className={`rounded-md border px-1.5 py-1 text-[8px] font-black transition ${isViceCaptain ? 'border-[#056ced] bg-[#056ced] text-white' : 'border-white/10 bg-white/5 text-white/80 hover:border-white/25'}`}><Star className="inline h-2.5 w-2.5" /> VC</button>
          </div>
        )}
      </div>
    );
  };

  if (loading && teams.length === 0) return <div className="mx-auto max-w-5xl p-8 text-sm text-[var(--text-muted)]">Loading team management…</div>;

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 pb-12">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <button onClick={() => setCurrentTab('auction-league')} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-2 text-xs font-bold text-[#b0b8c4] transition hover:bg-white/5 hover:text-white"><ArrowLeft className="h-4 w-4" />Back to league</button>
        <div className="hidden text-[10px] font-bold uppercase tracking-[0.14em] text-[#b0b8c4] sm:block">{league?.name || 'League'}</div>
      </div>

      <section className="overflow-hidden rounded-xl border border-white/10 bg-[#242c36]">
        <div className="flex flex-col gap-5 border-b border-white/10 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div>
            <div className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-[#056ced]">Squad management</div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">My Team</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#b0b8c4]">View the real drafted squad and manage Captain or Vice-Captain assignments.</p>
          </div>
          <div className="w-full sm:w-auto sm:min-w-[260px]">
            <label className="mb-2 block text-[10px] font-black uppercase tracking-[0.12em] text-[#b0b8c4]">Viewing squad</label>
            <select value={selectedTeamId} onChange={(e) => changeTeam(e.target.value)} className="min-h-[46px] w-full rounded-lg border border-white/10 bg-[#1b222b] px-3 text-sm font-bold text-white outline-none focus:border-[#056ced]">
              {teams.map((team) => <option key={team.id} value={team.id}>{team.team_name}{team.id === myTeam?.id ? ' (My Team)' : ''}</option>)}
            </select>
          </div>
        </div>
      </section>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="relative overflow-hidden rounded-xl border border-white/10 bg-[#242c36] lg:col-span-8">
          <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at center, #ffffff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
          <div className="relative z-10 flex items-center justify-between border-b border-white/5 bg-[#242c36]/90 px-4 py-4 backdrop-blur-sm sm:px-5">
            <div className="flex items-center gap-2"><Shield className="h-5 w-5 text-[#056ced]" /><div><div className="text-sm font-black text-white">{selectedTeam?.team_name || 'Team'}</div><div className="text-[10px] uppercase tracking-[0.08em] text-[#b0b8c4]">Pitch-style squad view</div></div></div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#b0b8c4]">{squad.length}/{maxSquadSize} players</div>
          </div>

          <div className="relative z-10 flex min-h-[560px] flex-col justify-around gap-6 p-4 sm:p-6">
            {(['FWD', 'MID', 'DEF', 'GK'] as const).map((group) => (
              <div key={group}>
                <div className="mb-3 text-center font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-white/30">{group === 'GK' ? 'Goalkeepers' : group === 'DEF' ? 'Defenders' : group === 'MID' ? 'Midfielders' : 'Forwards'}</div>
                <div className="flex flex-wrap justify-center gap-3 sm:gap-5">
                  {grouped[group].map((member) => <PlayerCard key={member.id} member={member} compact={group === 'GK' && grouped[group].length > 2} />)}
                  {!grouped[group].length && <div className="flex h-14 min-w-[84px] items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 text-[9px] font-bold uppercase tracking-[0.08em] text-white/20">No {group}</div>}
                </div>
              </div>
            ))}
            {!!grouped.OTHER.length && <div><div className="mb-3 text-center font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-white/30">Other roles</div><div className="flex flex-wrap justify-center gap-4">{grouped.OTHER.map((member) => <PlayerCard key={member.id} member={member} />)}</div></div>}
          </div>
        </section>

        <aside className="overflow-hidden rounded-xl border border-white/10 bg-[#1b222b] lg:col-span-4">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#242c36] px-4 py-4">
            <div><div className="text-sm font-black text-white">Squad details</div><div className="mt-1 text-[10px] uppercase tracking-[0.08em] text-[#b0b8c4]">Real auction data</div></div>
            <Users className="h-5 w-5 text-[#056ced]" />
          </div>
          <div className="grid grid-cols-3 gap-px bg-white/5">
            <div className="bg-[#171c22] p-3"><div className="text-[8px] font-black uppercase tracking-[0.08em] text-[#b0b8c4]">Players</div><div className="mt-1 text-lg font-black text-white">{squad.length}</div></div>
            <div className="bg-[#171c22] p-3"><div className="text-[8px] font-black uppercase tracking-[0.08em] text-[#b0b8c4]">Captain</div><div className="mt-1 truncate text-xs font-black text-white">{squad.find((m) => m.leadership_role === 'CAPTAIN')?.player_name || '—'}</div></div>
            <div className="bg-[#171c22] p-3"><div className="text-[8px] font-black uppercase tracking-[0.08em] text-[#b0b8c4]">Vice-Captain</div><div className="mt-1 truncate text-xs font-black text-white">{squad.find((m) => m.leadership_role === 'VICE_CAPTAIN')?.player_name || '—'}</div></div>
          </div>
          <div className="max-h-[620px] divide-y divide-white/5 overflow-y-auto">
            {squad.map((member) => {
              const club = clubNames[member.real_team || ''] || 'Club unavailable';
              const isCaptain = member.leadership_role === 'CAPTAIN';
              const isViceCaptain = member.leadership_role === 'VICE_CAPTAIN';
              return <div key={member.id} className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 transition hover:bg-white/[0.025]"><div className="min-w-0"><div className="flex items-center gap-2"><div className="truncate text-sm font-black text-white">{member.player_name}</div>{isCaptain && <Crown className="h-3.5 w-3.5 text-[#ff004c]" />}{isViceCaptain && <Star className="h-3.5 w-3.5 text-[#056ced]" />}</div><div className="mt-1 truncate font-mono text-[9px] uppercase tracking-[0.06em] text-[#b0b8c4]">{member.player_role} · {club}</div></div><div className="text-right"><div className="font-mono text-xs font-black text-white">{member.acquired_price} CR</div>{!isMyTeam && <div className="mt-1 text-[8px] font-black uppercase tracking-[0.06em] text-[#b0b8c4]">{isCaptain ? 'Captain' : isViceCaptain ? 'Vice-Captain' : <CheckCircle2 className="ml-auto h-3.5 w-3.5" />}</div>}</div></div>;
            })}
            {!squad.length && <div className="p-8 text-center text-sm text-[#b0b8c4]">No players in this squad yet.</div>}
          </div>
        </aside>
      </div>
    </div>
  );
};
