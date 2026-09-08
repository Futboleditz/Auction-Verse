import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { CheckCircle2, Crown, ShieldCheck, Users } from 'lucide-react';
import { Button } from './ui/Button';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import { changeCaptaincyRoleInDb } from '../lib/leadership';
import {
  DbLeague,
  DbTeam,
  DetailedSquadMember,
  JoinedTeamWithManager,
  fetchLeagueByIdFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchTeamsWithManagersFromDb,
  fetchUserTeamInLeagueFromDb,
} from '../lib/db';

interface CaptainViceCaptainSelectionProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onLeagueUpdated?: () => void;
}

export const CaptainViceCaptainSelection: React.FC<CaptainViceCaptainSelectionProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
  onLeagueUpdated,
}) => {
  const leagueId = activeLeague.id;
  const [league, setLeague] = useState<DbLeague | null>(null);
  const [myTeam, setMyTeam] = useState<DbTeam | null>(null);
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [squad, setSquad] = useState<DetailedSquadMember[]>([]);
  const [captainId, setCaptainId] = useState<string>('');
  const [viceCaptainId, setViceCaptainId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!leagueId || !user) return;
    try {
      const [leagueData, teamData, teamsData] = await Promise.all([
        fetchLeagueByIdFromDb(leagueId),
        fetchUserTeamInLeagueFromDb(leagueId, user.id),
        fetchTeamsWithManagersFromDb(leagueId),
      ]);
      setLeague(leagueData);
      setMyTeam(teamData);
      setTeams(teamsData);

      if (leagueData?.status === 'SEASON_ACTIVE') {
        if (onLeagueUpdated) onLeagueUpdated();
        setCurrentTab('summary');
        return;
      }

      if (teamData) {
        const members = await fetchSquadMembersWithDetailsFromDb(teamData.id);
        setSquad(members);
        const captain = members.find((member) => member.leadership_role === 'CAPTAIN');
        const vice = members.find((member) => member.leadership_role === 'VICE_CAPTAIN');
        if (captain) setCaptainId(captain.id);
        if (vice) setViceCaptainId(vice.id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load your squad.');
    } finally {
      setIsLoading(false);
    }
  }, [leagueId, user, onLeagueUpdated, setCurrentTab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const interval = window.setInterval(async () => {
      const latestLeague = await fetchLeagueByIdFromDb(leagueId);
      if (latestLeague?.status === 'SEASON_ACTIVE') {
        if (onLeagueUpdated) onLeagueUpdated();
        setCurrentTab('summary');
      } else {
        const latestTeams = await fetchTeamsWithManagersFromDb(leagueId);
        setTeams(latestTeams);
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [leagueId, onLeagueUpdated, setCurrentTab]);

  const completedCount = useMemo(
    () => teams.filter((team) => Boolean(team.leadership_completed)).length,
    [teams]
  );

  const handleConfirm = async () => {
    if (!myTeam || !captainId || !viceCaptainId) {
      setErrorMsg('Select one Captain and one Vice-Captain.');
      return;
    }
    if (captainId === viceCaptainId) {
      setErrorMsg('Captain and Vice-Captain must be different players.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const captainResult = await changeCaptaincyRoleInDb(captainId, myTeam.id, 'CAPTAIN');
      if (!captainResult.success) throw new Error(captainResult.error || 'Failed to save Captain.');

      const viceResult = await changeCaptaincyRoleInDb(viceCaptainId, myTeam.id, 'VICE_CAPTAIN');
      if (!viceResult.success) throw new Error(viceResult.error || 'Failed to save Vice-Captain.');

      const { data, error } = await supabase.rpc('submit_auction_leadership_selection', { p_team_id: myTeam.id });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Failed to confirm leadership selection.');

      if (data?.all_complete) {
        setSuccessMsg('Captain and Vice-Captain confirmed. Auction completed.');
        if (onLeagueUpdated) await onLeagueUpdated();
        setTimeout(() => setCurrentTab('summary'), 600);
      } else {
        setSuccessMsg('Your Captain and Vice-Captain are locked. Waiting for the other teams.');
        await loadData();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to confirm Captain and Vice-Captain.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return <div className="mx-auto max-w-4xl border border-[var(--border)] bg-[var(--primary-bg)] p-8 text-sm text-[var(--text-secondary)]">Sign in to select your Captain and Vice-Captain.</div>;
  }

  if (isLoading) {
    return <div className="mx-auto max-w-4xl border border-[var(--border)] bg-[var(--primary-bg)] p-8 text-sm text-[var(--text-secondary)]">Loading your final squad…</div>;
  }

  if (!myTeam) {
    return <div className="mx-auto max-w-4xl border border-[var(--border)] bg-[var(--primary-bg)] p-8 text-sm text-[var(--text-secondary)]">No team was found for your account in this league.</div>;
  }

  const alreadyConfirmed = Boolean(myTeam.leadership_completed);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold normal-case tracking-normal text-[var(--accent)]">
              <ShieldCheck className="h-4 w-4" /> Final step
            </div>
            <h1 className="mt-2 av-page-title">Choose your Captain & Vice-Captain</h1>
            <p className="mt-2 max-w-2xl text-[var(--text-secondary)] text-[13px] leading-6">
              The auction stays unfinished until every team confirms leadership. Captain scores 2× and Vice-Captain scores 1.5×.
            </p>
          </div>
          <div className="border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 text-right">
            <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Teams confirmed</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">{completedCount}/{teams.length}</div>
          </div>
        </div>
      </section>

      {errorMsg && <div className="border border-red-500/25 bg-red-500/[0.05] p-3 text-xs text-red-300">{errorMsg}</div>}
      {successMsg && <div className="border border-emerald-500/25 bg-emerald-500/[0.05] p-3 text-xs text-emerald-300">{successMsg}</div>}

      <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
          <div>
            <div className="text-xs font-semibold">{myTeam.team_name}</div>
            <div className="mt-1 text-[11px] text-[var(--text-muted)]">@{profile?.username || user.email?.split('@')[0] || 'manager'}</div>
          </div>
          {alreadyConfirmed && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold normal-case tracking-normal text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Confirmed
            </div>
          )}
        </div>

        <div className="grid gap-px bg-[var(--border)] sm:grid-cols-2">
          <div className="bg-[var(--primary-bg)] p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Crown className="h-4 w-4 text-[var(--accent)]" />
              <span className="text-xs font-semibold">Captain · 2×</span>
            </div>
            <select
              value={captainId}
              onChange={(e) => setCaptainId(e.target.value)}
              disabled={alreadyConfirmed}
              className="w-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-3 text-sm text-white outline-none disabled:opacity-60 focus:border-[#29d39c]"
            >
              <option value="">Select Captain</option>
              {squad.map((member) => (
                <option key={member.id} value={member.id} disabled={member.id === viceCaptainId}>
                  {member.player_name || 'Player'} · {member.player_role || ''}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-[var(--primary-bg)] p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--text-secondary)]" />
              <span className="text-xs font-semibold">Vice-Captain · 1.5×</span>
            </div>
            <select
              value={viceCaptainId}
              onChange={(e) => setViceCaptainId(e.target.value)}
              disabled={alreadyConfirmed}
              className="w-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-3 text-sm text-white outline-none disabled:opacity-60 focus:border-[#29d39c]"
            >
              <option value="">Select Vice-Captain</option>
              {squad.map((member) => (
                <option key={member.id} value={member.id} disabled={member.id === captainId}>
                  {member.player_name || 'Player'} · {member.player_role || ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-[var(--border)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-[var(--text-muted)] text-[13px] leading-6">
            {alreadyConfirmed ? 'Your selections are locked. The league will complete automatically when every team confirms.' : 'You cannot choose the same player for both roles.'}
          </p>
          {!alreadyConfirmed && (
            <Button onClick={handleConfirm} disabled={isSubmitting || !captainId || !viceCaptainId || captainId === viceCaptainId}>
              {isSubmitting ? 'Confirming…' : 'Confirm C & VC'}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
};
