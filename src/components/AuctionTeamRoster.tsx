import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, Crown, Shield, Star, Users, CircleDollarSign } from 'lucide-react';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import { TeamGradeSummary } from './FootballGrades';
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

type RoleGroup = 'FWD' | 'MID' | 'DEF' | 'GK' | 'OTHER';

const roleGroup = (role: string | null | undefined): RoleGroup => {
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
    if (!ids.length) {
      setClubNames({});
      return;
    }
    const { data } = await supabase.from('football_teams').select('id,name').in('id', ids);
    const map: Record<string, string> = {};
    (data || []).forEach((row: any) => { map[row.id] = row.name; });
    setClubNames(map);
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
  const totalSpend = useMemo(() => squad.reduce((sum, player) => sum + Number(player.acquired_price || 0), 0), [squad]);
  const remainingBudget = Number((selectedTeam as any)?.remaining_budget ?? 0);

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
    try {
      await loadSquad(teamId);
    } finally {
      setLoading(false);
    }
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
    const group = roleGroup(member.player_role);
    const isCaptain = member.leadership_role === 'CAPTAIN';
    const isViceCaptain = member.leadership_role === 'VICE_CAPTAIN';
    return (
      <div className={`group relative flex flex-col items-center ${compact ? 'w-16 md:w-24' : 'w-20 md:w-28'}`}>
        <div className={`relative flex items-center justify-center overflow-hidden rounded-full border-2 bg-[#252a32] transition-all ${compact ? 'h-12 w-12 md:h-16 md:w-16' : 'h-16 w-16 md:h-20 md:w-20'} ${isCaptain || isViceCaptain ? 'border-[#afc6ff]/60 shadow-[0_0_15px_rgba(175,198,255,0.13)]' : 'border-white/10 group-hover:border-white/30'}`}>
          <Shield className={`${compact ? 'h-5 w-5' : 'h-7 w-7'} text-white/20`} />
          <div className="absolute inset-x-0 bottom-0 bg-[#0f141a]/90 py-[2px] text-center backdrop-blur-md">
            <span className="font-mono text-[9px] font-medium text-[#dee2ec] md:text-[10px]">{group}</span>
          </div>
          {isCaptain && <span className="absolute right-0 top-0 rounded-bl-sm bg-[#ff004c] px-1 text-[9px] font-bold text-white">C</span>}
          {isViceCaptain && <span className="absolute right-0 top-0 rounded-bl-sm bg-[#056ced] px-1 text-[9px] font-bold text-white">VC</span>}
        </div>
        <div className="mt-2 w-full text-center">
          <div className={`${compact ? 'text-[10px] md:text-[12px]' : 'text-[12px] md:text-[14px]'} truncate font-semibold leading-tight text-[#dee2ec]`}>{member.player_name}</div>
          {!compact && <div className="mt-1 truncate font-mono text-[10px] font-medium text-[#c6c6cb]">{club} · {member.acquired_price} CR</div>}
        </div>
        {isMyTeam && !compact && (
          <div className="mt-2 flex gap-1">
            <button onClick={() => setLeadership(member, isCaptain ? 'NONE' : 'CAPTAIN')} className={`rounded-sm border px-1.5 py-1 text-[8px] font-black transition ${isCaptain ? 'border-[#ff004c] bg-[#ff004c] text-white' : 'border-white/10 bg-[#30353d]/60 text-[#c6c6cb] hover:border-white/25'}`}><Crown className="mr-0.5 inline h-2.5 w-2.5" />C</button>
            <button onClick={() => setLeadership(member, isViceCaptain ? 'NONE' : 'VICE_CAPTAIN')} className={`rounded-sm border px-1.5 py-1 text-[8px] font-black transition ${isViceCaptain ? 'border-[#056ced] bg-[#056ced] text-white' : 'border-white/10 bg-[#30353d]/60 text-[#c6c6cb] hover:border-white/25'}`}><Star className="mr-0.5 inline h-2.5 w-2.5" />VC</button>
          </div>
        )}
      </div>
    );
  };

  if (loading && teams.length === 0) return <div className="mx-auto max-w-5xl p-8 text-sm text-[var(--text-muted)]">Loading team management…</div>;

  return (
    <div className="mx-auto w-full max-w-[1400px] pb-12 text-[#dee2ec]">
      <div className="mb-6 flex items-center justify-between border-b border-white/10 pb-4">
        <button onClick={() => setCurrentTab('auction-league')} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[#c6c6cb] transition hover:text-white"><ArrowLeft className="h-4 w-4" />Back to league</button>
        <div className="hidden font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#c6c6cb] sm:block">{league?.name || 'League'}</div>
      </div>

      <header className="mb-10 flex flex-col gap-6 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold leading-8 text-[#dee2ec] md:text-[32px] md:leading-10">Squad Management</h1>
          <p className="mt-2 text-sm leading-6 text-[#c6c6cb] md:text-base">Manage your real auction squad and active Captain or Vice-Captain roles.</p>
        </div>
        <div className="flex min-w-0 items-center gap-2 rounded border border-white/10 bg-[#171c23] p-1">
          <span className="px-2 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#c6c6cb]">Viewing</span>
          <select value={selectedTeamId} onChange={(e) => changeTeam(e.target.value)} className="min-h-[38px] min-w-0 flex-1 rounded bg-[#30353d] px-3 text-sm font-semibold text-[#dee2ec] outline-none md:min-w-[220px]">
            {teams.map((team) => <option key={team.id} value={team.id}>{team.team_name}{team.id === myTeam?.id ? ' (My Team)' : ''}</option>)}
          </select>
        </div>
      </header>

      <TeamGradeSummary key={leagueId} leagueId={leagueId} teamId={selectedTeamId} enabled={Boolean(user) && String(activeLeague.sport).toUpperCase() === 'FOOTBALL'} />
      {error && <div className="mb-6 rounded border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="relative flex flex-col overflow-hidden rounded-lg border border-white/10 bg-[#171c23] lg:col-span-8">
          <div className="pointer-events-none absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(circle at center, #ffffff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
          <div className="relative z-10 flex items-center justify-between border-b border-white/5 bg-[#171c23]/80 p-4 backdrop-blur-sm md:p-6">
            <h2 className="flex items-center gap-2 text-[20px] font-medium text-[#dee2ec]"><Shield className="h-5 w-5 text-[#afc6ff]" />Squad View</h2>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#056ced]" />
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#c6c6cb]">{squad.length}/{maxSquadSize} players</span>
            </div>
          </div>

          <div className="relative z-10 flex min-h-[500px] flex-1 flex-col justify-around gap-6 p-4 md:p-6">
            <div className="w-full">
              <div className="mb-3 text-center font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-white/25">Forwards</div>
              <div className="flex flex-wrap justify-center gap-4 md:gap-6">{grouped.FWD.length ? grouped.FWD.map((member) => <PlayerCard key={member.id} member={member} />) : <EmptyRole role="FWD" />}</div>
            </div>
            <div className="w-full">
              <div className="mb-3 text-center font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-white/25">Midfielders</div>
              <div className="flex flex-wrap justify-center gap-4 md:gap-6">{grouped.MID.length ? grouped.MID.map((member) => <PlayerCard key={member.id} member={member} />) : <EmptyRole role="MID" />}</div>
            </div>
            <div className="w-full">
              <div className="mb-3 text-center font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-white/25">Defenders</div>
              <div className="flex flex-wrap justify-center gap-3 md:gap-5">{grouped.DEF.length ? grouped.DEF.map((member) => <PlayerCard key={member.id} member={member} compact />) : <EmptyRole role="DEF" compact />}</div>
            </div>
            <div className="w-full">
              <div className="mb-3 text-center font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-white/25">Goalkeepers</div>
              <div className="flex flex-wrap justify-center gap-4">{grouped.GK.length ? grouped.GK.map((member) => <PlayerCard key={member.id} member={member} />) : <EmptyRole role="GK" />}</div>
            </div>
            {!!grouped.OTHER.length && <div className="w-full"><div className="mb-3 text-center font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-white/25">Other</div><div className="flex flex-wrap justify-center gap-4">{grouped.OTHER.map((member) => <PlayerCard key={member.id} member={member} />)}</div></div>}
          </div>
        </section>

        <section className="flex flex-col gap-6 lg:col-span-4">
          <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#171c23] p-6">
            <h3 className="mb-6 text-[20px] font-medium text-[#dee2ec]">Squad Budget</h3>
            <div className="mb-4 flex items-end gap-2">
              <span className="text-[32px] font-bold leading-none text-[#afc6ff] md:text-[40px]">{totalSpend.toFixed(1)} CR</span>
              <span className="mb-1 font-mono text-[10px] font-medium text-[#c6c6cb]">SPENT</span>
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-white/5 pt-6">
              <div><div className="font-mono text-[10px] font-medium uppercase text-[#c6c6cb]">Remaining</div><div className="mt-1 text-lg font-medium text-[#dee2ec]">{remainingBudget.toFixed(1)} CR</div></div>
              <div><div className="font-mono text-[10px] font-medium uppercase text-[#c6c6cb]">Squad Slots</div><div className="mt-1 text-lg font-medium text-[#dee2ec]">{squad.length}/{maxSquadSize}</div></div>
            </div>
          </div>

          <div className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-lg border border-white/10 bg-[#171c23]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/5 bg-[#171c23]/90 p-4 backdrop-blur-sm md:p-6">
              <h3 className="text-[20px] font-medium text-[#dee2ec]">Roster</h3>
              <Users className="h-5 w-5 text-[#c6c6cb]" />
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {squad.map((member) => {
                const club = clubNames[member.real_team || ''] || 'Club unavailable';
                const group = roleGroup(member.player_role);
                const isCaptain = member.leadership_role === 'CAPTAIN';
                const isViceCaptain = member.leadership_role === 'VICE_CAPTAIN';
                return (
                  <div key={member.id} className="flex items-center justify-between rounded border border-white/5 bg-[#30353d]/30 p-4 transition hover:border-white/10 hover:bg-[#30353d]/50">
                    <div className="flex min-w-0 items-center gap-4">
                      <div className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-[#252a32] ${isCaptain || isViceCaptain ? 'border-[#afc6ff]/50' : 'border-white/10'}`}>
                        <span className="font-mono text-[10px] font-medium text-[#dee2ec]">{group}</span>
                        {isCaptain && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border border-[#0f141a] bg-[#ff004c]" />}
                        {isViceCaptain && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border border-[#0f141a] bg-[#056ced]" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2"><div className="truncate text-sm font-medium text-[#dee2ec]">{member.player_name}</div>{isCaptain && <span className="rounded-sm bg-[#ff004c]/20 px-1 text-[10px] font-bold text-[#ff5b83]">C</span>}{isViceCaptain && <span className="rounded-sm bg-[#056ced]/20 px-1 text-[10px] font-bold text-[#afc6ff]">VC</span>}</div>
                        <div className="mt-1 truncate font-mono text-[10px] font-medium text-[#c6c6cb]">{club} · {member.acquired_price} CR</div>
                      </div>
                    </div>
                    <div className="ml-3 flex shrink-0 items-center gap-2">
                      <div className="text-sm font-bold text-[#dee2ec]">{member.acquired_price}</div>
                      {isMyTeam && <div className="flex gap-1"><button onClick={() => setLeadership(member, isCaptain ? 'NONE' : 'CAPTAIN')} className={`grid h-7 w-7 place-items-center rounded-sm border ${isCaptain ? 'border-[#ff004c] bg-[#ff004c] text-white' : 'border-white/10 text-[#c6c6cb]'}`} title="Captain"><Crown className="h-3 w-3" /></button><button onClick={() => setLeadership(member, isViceCaptain ? 'NONE' : 'VICE_CAPTAIN')} className={`grid h-7 w-7 place-items-center rounded-sm border ${isViceCaptain ? 'border-[#056ced] bg-[#056ced] text-white' : 'border-white/10 text-[#c6c6cb]'}`} title="Vice-Captain"><Star className="h-3 w-3" /></button></div>}
                    </div>
                  </div>
                );
              })}
              {!squad.length && <div className="p-8 text-center text-sm text-[#c6c6cb]">No players in this squad yet.</div>}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

const EmptyRole = ({ role, compact = false }: { role: string; compact?: boolean }) => (
  <div className={`flex flex-col items-center ${compact ? 'w-16 md:w-24' : 'w-20 md:w-28'}`}>
    <div className={`flex items-center justify-center rounded-full border-2 border-dashed border-white/15 bg-[#252a32]/50 ${compact ? 'h-12 w-12 md:h-16 md:w-16' : 'h-16 w-16 md:h-20 md:w-20'}`}>
      <CircleDollarSign className="h-5 w-5 text-white/15" />
    </div>
    <div className="mt-2 font-mono text-[10px] font-medium text-white/25">NO {role}</div>
  </div>
);
