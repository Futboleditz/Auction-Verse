import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, Shirt } from 'lucide-react';
import { allFootballRows } from '../lib/footballData';
import { TradeCenterPanel } from './TradeCenterPanel';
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
  const [tab, setTab] = useState<'squad' | 'trades'>('squad');
  const [savingLeadership, setSavingLeadership] = useState(false);
  const [points, setPoints] = useState<Record<string, number> | null>(null);
  const [pointsError, setPointsError] = useState<string | null>(null);
  const tradesEnabled = league?.trades_enabled ?? (activeLeague as League).tradesEnabled ?? false;

  useEffect(() => {
    let cancelled = false;
    let running = false;
    setPoints(null);
    setPointsError(null);
    if (!selectedTeamId) return;
    const refresh = async () => {
      if (cancelled || running || document.visibilityState === 'hidden') return;
      running = true;
      try {
        const { data } = await allFootballRows<{ player_id: string; credited_points: number | null; base_points: number | null; multiplier_snapshot: number | null }>((from, to) =>
          supabase.from('football_fantasy_points').select('player_id,credited_points,base_points,multiplier_snapshot')
            .eq('league_id', leagueId).eq('team_id', selectedTeamId).order('id').range(from, to));
        const totals: Record<string, number> = {};
        data.forEach((row) => { totals[row.player_id] = (totals[row.player_id] || 0) + Number(row.credited_points ?? Number(row.base_points || 0) * Number(row.multiplier_snapshot ?? 1)); });
        if (!cancelled) { setPoints(totals); setPointsError(null); }
      } catch {
        if (!cancelled) setPointsError('Points could not refresh. Retrying automatically.');
      } finally { running = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [leagueId, selectedTeamId]);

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

  const changeTeam = async (teamId: string) => {
    setSelectedTeamId(teamId);
    setSquad([]);
    setPoints(null);
    setError(null);
    setLoading(true);
    try {
      await loadSquad(teamId);
    } catch (e: any) {
      setError(e?.message || 'Could not load squad.');
    } finally {
      setLoading(false);
    }
  };

  const setLeadership = async (member: DetailedSquadMember, role: 'CAPTAIN' | 'VICE_CAPTAIN' | 'NONE') => {
    if (!myTeam || selectedTeamId !== myTeam.id) return;
    if (role === 'CAPTAIN' && member.leadership_role === 'VICE_CAPTAIN') return alert('Remove Vice-Captain from this player first.');
    if (role === 'VICE_CAPTAIN' && member.leadership_role === 'CAPTAIN') return alert('Remove Captain from this player first.');
    if (savingLeadership) return;
    setSavingLeadership(true);
    try {
    const multiplier = role === 'CAPTAIN' ? 2 : role === 'VICE_CAPTAIN' ? 1.5 : 1;
    const result = await updateSquadLeadershipRoleInDb(member.id, myTeam.id, role, multiplier);
    if (!result.success) return alert(result.error || 'Could not update Captain/Vice-Captain.');
    await loadSquad(myTeam.id);
    } catch (e: any) { setError(e?.message || 'Could not update leadership.'); }
    finally { setSavingLeadership(false); }
  };

  if (loading && teams.length === 0) return <div className="p-8 text-sm text-[#a8b4ca]">Loading your team…</div>;

  return (
    <div className="mx-auto w-full max-w-[1400px] pb-12 text-[#f5f8ff]">
      <div className="mb-7 flex items-center justify-between gap-4">
        <button onClick={() => setCurrentTab('auction-league')} className="inline-flex min-h-11 items-center gap-2 text-sm text-[#a8b4ca] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4" />Back to league</button>
        <label className="flex min-w-0 items-center gap-3 text-sm text-[#a8b4ca]">
          <span className="hidden sm:inline">Viewing</span>
          <select aria-label="View team" disabled={loading} value={selectedTeamId} onChange={(e) => changeTeam(e.target.value)} className="min-h-11 max-w-[240px] rounded-none border border-[#17305e] bg-[#071a3a] px-3 text-sm text-[#f5f8ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#29d39c] focus:border-[#29d39c]">
            {teams.map((team) => <option key={team.id} value={team.id}>{team.team_name}{team.id === myTeam?.id ? ' (My team)' : ''}</option>)}
          </select>
        </label>
      </div>

      <header className="av-page-header mb-8 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-[#f5f8ff] av-page-title">{selectedTeam?.team_name || 'My Team'}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            {isMyTeam && <span className="rounded-full border border-[#29d39c]/50 px-3 py-1 text-[#29d39c]">Your team</span>}
            <span className="text-[#a8b4ca]">{league?.name}</span>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-4 divide-x divide-[#17305e] sm:gap-7">
          <div><dt className="text-sm text-[#a8b4ca]">Spent</dt><dd className="mt-2 whitespace-nowrap text-xl font-semibold tabular-nums text-[#d9e4ff] sm:text-2xl">{totalSpend.toFixed(1)} CR</dd></div>
          <div className="pl-4 sm:pl-7"><dt className="text-sm text-[#a8b4ca]">Remaining</dt><dd className="mt-2 whitespace-nowrap text-xl font-semibold tabular-nums sm:text-2xl">{remainingBudget.toFixed(1)} CR</dd></div>
          <div className="pl-4 sm:pl-7"><dt className="text-sm text-[#a8b4ca]">Squad</dt><dd className="mt-2 text-xl font-semibold tabular-nums text-[#d9e4ff] sm:text-2xl">{squad.length}/{maxSquadSize}</dd></div>
        </dl>
      </header>

      <div className="mb-5 flex gap-6 border-b border-[#17305e]" role="group" aria-label="Team sections">
        <button onClick={() => setTab('squad')} aria-pressed={tab === 'squad'} className={`min-h-12 border-b-2 px-3 text-sm font-medium ${tab === 'squad' ? 'border-[#29d39c] text-[#29d39c]' : 'border-transparent text-[#a8b4ca]'}`}>Squad</button>
        {tradesEnabled && <button onClick={() => setTab('trades')} aria-pressed={tab === 'trades'} className={`min-h-12 border-b-2 px-3 text-sm font-medium ${tab === 'trades' ? 'border-[#29d39c] text-[#29d39c]' : 'border-transparent text-[#a8b4ca]'}`}>Trade Center</button>}
      </div>
      {error && <p role="alert" className="mb-4 rounded-none border border-red-400/20 bg-red-400/5 p-3 text-red-200 text-[13px] leading-6">{error}</p>}
      {tab === 'trades' && tradesEnabled ? <TradeCenterPanel leagueId={leagueId} user={user} enabled={tradesEnabled} /> : <>
        <section className="overflow-hidden rounded-none border border-[#17305e] bg-[#071a3a]" aria-label="Team squad" aria-busy={loading}>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Squad table, scroll horizontally on small screens">
            <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
              <caption className="sr-only">Squad players, positions, clubs, purchase prices and credited fantasy points</caption>
              <thead className="border-b border-[#17305e] bg-[#0a1f45] text-sm font-medium text-[#a8b4ca]">
                <tr>{['Player', 'Role', 'Team', 'Price', 'Pts'].map((heading) => <th key={heading} scope="col" className={`px-5 py-4 font-medium ${heading === 'Price' || heading === 'Pts' ? 'text-right' : ''}`}>{heading}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[#17305e]">
                {loading ? <tr><td colSpan={5} className="px-5 py-10 text-center text-[#a8b4ca]">Loading squad…</td></tr> : squad.map((member) => {
                  const captain = member.leadership_role === 'CAPTAIN';
                  const vice = member.leadership_role === 'VICE_CAPTAIN';
                  const name = member.player_name || 'Unknown player';
                  return <tr key={member.id} className="transition-colors hover:bg-white/[0.025]">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-none bg-[#0a1f45] text-[#d9e4ff]" aria-hidden="true"><Shirt className="h-5 w-5" /></span>
                        <span className="min-w-[140px] flex-1 font-medium text-[#f5f8ff]">{name}</span>
                        {isMyTeam ? <div className="flex shrink-0 gap-1.5">
                          <button disabled={savingLeadership} aria-label={`${captain ? 'Remove' : 'Select'} ${name} as captain`} aria-pressed={captain} title="Captain · 2×" onClick={() => setLeadership(member, captain ? 'NONE' : 'CAPTAIN')} className={`h-10 w-10 rounded-full border text-xs font-semibold disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${captain ? 'border-amber-300 bg-amber-200 text-[#382700]' : 'border-[#214575] text-[#a8b4ca] hover:border-[#8795b2]'}`}>C</button>
                          <button disabled={savingLeadership} aria-label={`${vice ? 'Remove' : 'Select'} ${name} as vice-captain`} aria-pressed={vice} title="Vice-Captain · 1.5×" onClick={() => setLeadership(member, vice ? 'NONE' : 'VICE_CAPTAIN')} className={`h-10 w-10 rounded-full border text-xs font-semibold disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${vice ? 'border-[#29d39c] bg-[#29d39c] text-[#06253c]' : 'border-[#214575] text-[#a8b4ca] hover:border-[#8795b2]'}`}>VC</button>
                        </div> : <>{captain && <span className="text-xs font-semibold text-amber-200">C</span>}{vice && <span className="text-xs font-semibold text-[#29d39c]">VC</span>}</>}
                      </div>
                    </td>
                    <td className="px-5 py-4"><span className="inline-flex rounded-full border border-[#17305e] bg-[#082442] px-3 py-1.5 text-xs text-[#d9e4ff]">{roleGroup(member.player_role) === 'OTHER' ? member.player_role || '—' : roleGroup(member.player_role)}</span></td>
                    <td className="px-5 py-4 text-[#d9e4ff]">{clubNames[member.real_team || ''] || 'Club unavailable'}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-medium tabular-nums text-[#29d39c]">{Number(member.acquired_price || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })} CR</td>
                    <td className="px-5 py-4 text-right font-semibold tabular-nums text-[#f5f8ff]" title="Points credited to this team, including saved match C/VC multipliers">{points === null ? '—' : (points[member.player_id] || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                  </tr>;
                })}
                {!loading && !squad.length && <tr><td colSpan={5} className="px-5 py-12 text-center text-[#a8b4ca]">No players in this squad yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="flex flex-wrap justify-between gap-2 border-t border-[#17305e] px-5 py-4 text-xs text-[#a8b4ca]"><span>{squad.length} players</span><span>{pointsError || 'Pts shows points credited to this team, including C/VC.'}</span></footer>
        </section>
        <div className="mt-6"><TeamGradeSummary key={leagueId} leagueId={leagueId} teamId={selectedTeamId} enabled={Boolean(user) && String(activeLeague.sport).toUpperCase() === 'FOOTBALL'} /></div>
      </>}
    </div>
  );
};
