import React, { useCallback, useEffect, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Gavel,
  Lock,
  RefreshCw,
  Settings,
  Share2,
  Sliders,
  Trophy,
  Users,
} from 'lucide-react';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import {
  DbLeague,
  JoinedTeamWithManager,
  fetchLeagueByIdFromDb,
  fetchProfileByIdFromDb,
  fetchTeamsWithManagersFromDb,
  updateTeamReadinessInDb,
} from '../lib/db';
import { AuctionSetupModal } from './AuctionSetupModal';
import { PlayerPoolSetup } from './PlayerPoolSetup';

interface LeagueLobbyProps {
  activeLeague: League;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onUpdateLeagueInState?: (updated: League) => void;
}

export const LeagueLobby: React.FC<LeagueLobbyProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
  onUpdateLeagueInState,
}) => {
  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [commissionerName, setCommissionerName] = useState('Commissioner');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [auctionSetupOpen, setAuctionSetupOpen] = useState(false);
  const [poolCount, setPoolCount] = useState(0);
  const [togglingTeamId, setTogglingTeamId] = useState<string | null>(null);

  const loadLobbyData = useCallback(async (full = false) => {
    if (!activeLeague?.id) return;
    full ? setLoading(true) : setRefreshing(true);
    setError(null);
    try {
      const [leagueRow, teamRows] = await Promise.all([
        fetchLeagueByIdFromDb(activeLeague.id),
        fetchTeamsWithManagersFromDb(activeLeague.id),
      ]);
      setDbLeague(leagueRow);
      setTeams(teamRows || []);

      const commissionerId = leagueRow?.commissioner_id || activeLeague.commissionerId;
      if (commissionerId) {
        if (user?.id === commissionerId) {
          setCommissionerName(profile?.username || user.email?.split('@')[0] || 'You');
        } else {
          const name = await fetchProfileByIdFromDb(commissionerId);
          setCommissionerName(name ? `@${name}` : 'Commissioner');
        }
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load league lobby.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeLeague.id, activeLeague.commissionerId, profile?.username, user?.email, user?.id]);

  useEffect(() => {
    loadLobbyData(true);
  }, [loadLobbyData]);

  const enterStartedAuction = useCallback((leagueRow?: Partial<DbLeague> | null) => {
    if (leagueRow) {
      setDbLeague((previous) => previous ? ({ ...previous, ...leagueRow } as DbLeague) : (leagueRow as DbLeague));
    }
    setAuctionSetupOpen(false);
    onUpdateLeagueInState?.({ ...activeLeague, status: 'LIVE_AUCTION' });
    setCurrentTab('auction');
  }, [activeLeague, onUpdateLeagueInState, setCurrentTab]);

  useEffect(() => {
    if (!activeLeague?.id) return;

    let disposed = false;
    let redirectStarted = false;

    const redirectIfStarted = (leagueRow: Partial<DbLeague> | null | undefined) => {
      if (disposed || redirectStarted || leagueRow?.status !== 'LIVE_AUCTION') return;
      redirectStarted = true;
      enterStartedAuction(leagueRow);
    };

    const channel = supabase
      .channel(`league-lobby-${activeLeague.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'leagues', filter: `id=eq.${activeLeague.id}` },
        (payload) => {
          const updated = payload.new as DbLeague;
          setDbLeague((previous) => previous ? { ...previous, ...updated } : updated);
          redirectIfStarted(updated);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'teams', filter: `league_id=eq.${activeLeague.id}` },
        () => { void loadLobbyData(false); },
      )
      .subscribe();

    // Realtime is the primary path. This small fallback check prevents a manager
    // getting stuck in the lobby if their websocket briefly drops at the exact
    // moment the commissioner starts the auction.
    const fallback = window.setInterval(async () => {
      if (disposed || redirectStarted) return;
      try {
        const latest = await fetchLeagueByIdFromDb(activeLeague.id);
        redirectIfStarted(latest);
      } catch {
        // Keep waiting; normal lobby error handling remains unchanged.
      }
    }, 2000);

    return () => {
      disposed = true;
      window.clearInterval(fallback);
      void supabase.removeChannel(channel);
    };
  }, [activeLeague.id, enterStartedAuction, loadLobbyData]);

  const status = dbLeague?.status || activeLeague.status || 'UPCOMING';
  const commissionerId = dbLeague?.commissioner_id || activeLeague.commissionerId;
  const isCommissioner = Boolean(user?.id && commissionerId === user.id);
  const competitionId = dbLeague?.football_competition_id || activeLeague.footballCompetitionId || '';
  const isFootball = (dbLeague?.sport || activeLeague.sport).toString().toUpperCase().includes('FOOTBALL');
  const maxTeams = dbLeague?.max_teams || activeLeague.maxTeams || 8;
  const inviteCode = dbLeague?.invite_code || activeLeague.inviteCode;
  const readyCount = teams.filter((team) => Boolean(team.is_ready)).length;
  const allReady = teams.length >= 2 && readyCount === teams.length;

  const toggleReady = async (team: JoinedTeamWithManager) => {
    if (!user || team.manager_id !== user.id || togglingTeamId) return;
    setTogglingTeamId(team.id);
    setError(null);
    try {
      await updateTeamReadinessInDb(team.id, activeLeague.id, !team.is_ready);
      await loadLobbyData(false);
    } catch (e: any) {
      setError(e?.message || 'Could not update readiness.');
    } finally {
      setTogglingTeamId(null);
    }
  };

  const copyInvite = async () => {
    if (!inviteCode) return;
    await navigator.clipboard.writeText(inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const shareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: activeLeague.name, text: `Join my AuctionVerse league with code ${inviteCode}` });
        return;
      } catch {}
    }
    copyInvite();
  };

  if (loading) {
    return <div className="mx-auto max-w-5xl space-y-3 p-4">{[140,220,240].map((h) => <div key={h} className="animate-pulse border border-[var(--border)] bg-[var(--primary-bg)]" style={{ height: h }} />)}</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 pb-16 sm:px-4 sm:py-6">
      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">
              <span className="text-[var(--accent)]">{activeLeague.mode === 'DRAFT' ? 'Draft league' : 'Auction league'}</span>
              <span>•</span><span>{status.replaceAll('_', ' ')}</span>
            </div>
            <h1 className="mt-2 text-white av-page-title">{dbLeague?.name || activeLeague.name}</h1>
            <div className="mt-2 flex items-center gap-2 text-xs text-[var(--text-muted)]"><Crown className="h-4 w-4 text-[var(--accent)]" /> Commissioner: <strong className="text-white">{commissionerName}</strong></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => loadLobbyData(false)} disabled={refreshing} className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] px-3.5 text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh</button>
            {isCommissioner && <button onClick={() => setCurrentTab('league-settings')} className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] px-3.5 text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><Settings className="h-4 w-4" /> League Settings</button>}
          </div>
        </div>

        <div className="mt-5 grid gap-px border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
          <Metric label="Teams" value={`${teams.length}/${maxTeams}`} />
          <Metric label="Ready" value={`${readyCount}/${teams.length}`} />
          <Metric label="Squad" value={`${dbLeague?.max_squad_size || activeLeague.maxSquadSize} players`} />
          <Metric label="Player Pool" value={poolCount > 0 ? `${poolCount} saved` : 'Not saved'} />
        </div>

        <div className="mt-4 flex flex-col gap-3 border border-[var(--border)] bg-[var(--canvas)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Invite code</div>
            <div className="mt-1 [font-family:var(--font-body)] tabular-nums text-xl font-bold tracking-normal text-[var(--accent)]">{inviteCode}</div>
          </div>
          <div className="flex gap-2">
            <button onClick={copyInvite} className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] px-3 text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">{copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy'}</button>
            <button onClick={shareInvite} className="inline-flex min-h-[42px] items-center gap-2 bg-[var(--accent)] px-3 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"><Share2 className="h-4 w-4" /> Share</button>
          </div>
        </div>
      </section>

      {error && <div className="flex items-start gap-2 border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}

      {status === 'UPCOMING' && activeLeague.mode !== 'DRAFT' && (
        <section className="space-y-4 border border-[var(--accent)]/30 bg-[var(--primary-bg)] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="av-eyebrow">Required before auction</div>
              <h2 className="mt-1 text-white av-card-title">Player Pool</h2>
              <p className="mt-1 max-w-2xl text-[var(--text-muted)] text-[13px] leading-6">Choose the clubs and individual players allowed in this league. You can configure this now — managers do not need to be READY first.</p>
            </div>
            {isCommissioner && <button onClick={() => setAuctionSetupOpen(true)} className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--accent)] px-4 text-xs font-bold text-[var(--accent)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><Sliders className="h-4 w-4" /> Auction Settings</button>}
          </div>

          {isFootball && competitionId && user?.id ? (
            <PlayerPoolSetup
              leagueId={activeLeague.id}
              competitionId={competitionId}
              userId={user.id}
              locked={!isCommissioner}
              onCountChange={setPoolCount}
              onSaved={setPoolCount}
            />
          ) : (
            <div className="border border-[var(--border)] bg-[var(--canvas)] p-4 text-sm text-[var(--text-muted)]">Player Pool setup is available for football auction leagues with a selected competition.</div>
          )}
        </section>
      )}

      {isCommissioner && status === 'UPCOMING' && activeLeague.mode !== 'DRAFT' && (
        <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="av-eyebrow">Final setup</div>
              <h2 className="mt-1 text-white av-card-title">Configure & start auction</h2>
              <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">You can open setup anytime. Starting remains locked inside setup until a Player Pool is saved and all managers are READY.</p>
            </div>
            <button onClick={() => setAuctionSetupOpen(true)} className="inline-flex min-h-[48px] items-center justify-center gap-2 bg-[var(--accent)] px-5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"><Gavel className="h-4 w-4" /> Configure & Start Auction</button>
          </div>
        </section>
      )}

      {status === 'UPCOMING' && (
        <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><div className="av-eyebrow">Ready check</div><h2 className="mt-1 text-white av-card-title">Managers</h2><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Every manager must mark READY before the auction can actually start.</p></div>
            <div className={`border px-3 py-2 text-xs font-bold ${allReady ? 'border-emerald-500/30 text-emerald-300' : 'border-amber-500/30 text-amber-300'}`}>{readyCount}/{teams.length} READY</div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {teams.map((team) => {
              const mine = user?.id === team.manager_id;
              const ready = Boolean(team.is_ready);
              return (
                <div key={team.id} className="flex items-center justify-between gap-3 border border-[var(--border)] bg-[var(--canvas)] p-3">
                  <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{team.team_name}</div><div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">@{team.manager_username || 'manager'}</div></div>
                  <button onClick={() => toggleReady(team)} disabled={!mine || togglingTeamId === team.id} className={`min-h-[36px] shrink-0 border px-3 text-[11px] font-bold ${ready ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-[var(--border)] text-[var(--text-muted)]'} ${mine ? '' : 'cursor-default opacity-60'}`}>{togglingTeamId === team.id ? '...' : ready ? 'READY' : mine ? 'MARK READY' : 'NOT READY'}</button>
                </div>
              );
            })}
          </div>
          {teams.length < 2 && <div className="mt-3 flex items-center gap-2 text-xs text-amber-300"><Lock className="h-4 w-4" /> At least 2 managers are required.</div>}
        </section>
      )}

      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2"><Users className="h-4 w-4 text-[var(--accent)]" /><h2 className="text-white av-card-title">Joined Teams</h2></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((team) => <div key={team.id} className="border border-[var(--border)] bg-[var(--canvas)] p-3"><div className="text-sm font-bold text-white">{team.team_name}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">@{team.manager_username || 'manager'} · {team.players_count || 0} players</div></div>)}
          {teams.length === 0 && <div className="text-sm text-[var(--text-muted)]">No teams joined yet.</div>}
        </div>
      </section>

      {(status === 'LIVE_AUCTION' || status === 'SEASON_ACTIVE' || status === 'COMPLETED') && (
        <div className="grid gap-2 sm:grid-cols-2">
          {status === 'LIVE_AUCTION' && <button onClick={() => setCurrentTab('auction')} className="inline-flex min-h-[48px] items-center justify-center gap-2 bg-[var(--accent)] text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"><Gavel className="h-4 w-4" /> Enter Auction Room</button>}
          {(status === 'SEASON_ACTIVE' || status === 'COMPLETED') && <><button onClick={() => setCurrentTab('roster')} className="min-h-[48px] border border-[var(--border)] text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">My Team</button><button onClick={() => setCurrentTab('summary')} className="min-h-[48px] border border-[var(--border)] text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Auction Summary</button></>}
        </div>
      )}

      {dbLeague && <AuctionSetupModal league={dbLeague} user={user} profile={profile} isOpen={auctionSetupOpen} onClose={() => setAuctionSetupOpen(false)} onAuctionStarted={() => {
        enterStartedAuction({ ...dbLeague, status: 'LIVE_AUCTION' });
      }} />}
    </div>
  );
};

const Metric = ({ label, value }: { label: string; value: string }) => <div className="bg-[var(--canvas)] p-3"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">{label}</div><div className="mt-1 text-sm font-bold text-white">{value}</div></div>;
