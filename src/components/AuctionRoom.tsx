import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Gavel,
  MoreVertical,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { Button } from './ui/Button';
import { League } from '../types';
import { getSportTerminology } from '../lib/utils';
import { Profile, supabase } from '../lib/supabase';
import {
  DbLeague,
  DbTeam,
  DbAuctionSession,
  DbMasterPlayer,
  JoinedTeamWithManager,
  DetailedSquadMember,
  fetchLeagueByIdFromDb,
  fetchTeamsWithManagersFromDb,
  fetchUserTeamInLeagueFromDb,
  fetchAuctionSessionFromDb,
  fetchMasterPlayersFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchSoldPlayerIdsInLeagueFromDb,
  subscribeToLiveAuction,
  placeAuctionBidInDb,
  updateAuctionPauseStateInDb,
  restartAuctionTimerInDb,
  finalizePlayerSaleInDb,
  markPlayerUnsoldInDb,
  completeAuctionInDb,
  fetchFootballPlayerByIdFromDb,
  countTotalPlayersInCompetition,
  countRemainingPlayersInLeague,
  recordAuctionPlayerResult,
} from '../lib/db';
import {
  UpcomingAuctionPlayer,
  fetchUpcomingAuctionPlayers,
  updateAuctionTeamPurse,
  revertAuctionPurchaseToUnsold,
} from '../lib/auctionAdmin';

interface AuctionRoomProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onLeagueUpdated?: () => void;
}

export const AuctionRoom: React.FC<AuctionRoomProps> = ({
  activeLeague,
  user,
  setCurrentTab,
  onLeagueUpdated,
}) => {
  const leagueId = activeLeague.id;

  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [teamSquads, setTeamSquads] = useState<Record<string, DetailedSquadMember[]>>({});
  const [myTeam, setMyTeam] = useState<DbTeam | null>(null);
  const [session, setSession] = useState<DbAuctionSession | null>(null);
  const [masterPlayers, setMasterPlayers] = useState<DbMasterPlayer[]>([]);
  const [soldPlayerIds, setSoldPlayerIds] = useState<string[]>([]);
  const [footballPlayer, setFootballPlayer] = useState<any | null>(null);
  const [upcomingPlayers, setUpcomingPlayers] = useState<UpcomingAuctionPlayer[]>([]);
  const [playerPool, setPlayerPool] = useState<{ total: number; remaining: number }>({ total: 0, remaining: 0 });
  const [processedCount, setProcessedCount] = useState<number>(0);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [customBidInput, setCustomBidInput] = useState<string>('');
  const [remainingSeconds, setRemainingSeconds] = useState<number>(30);
  const [manualWinnerTeamId, setManualWinnerTeamId] = useState<string>('');
  const [manualPriceInput, setManualPriceInput] = useState<string>('');
  const [showCompleteModal, setShowCompleteModal] = useState<boolean>(false);
  const [completeValidationErr, setCompleteValidationErr] = useState<string | null>(null);

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [editingTeam, setEditingTeam] = useState<JoinedTeamWithManager | null>(null);
  const [purseInput, setPurseInput] = useState<string>('');
  const [revertingMember, setRevertingMember] = useState<DetailedSquadMember | null>(null);

  const loadRoomData = useCallback(async () => {
    if (!leagueId) return;
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const l = await fetchLeagueByIdFromDb(leagueId);
      setDbLeague(l);

      const joinedTeams = await fetchTeamsWithManagersFromDb(leagueId);
      setTeams(joinedTeams);

      const squadEntries = await Promise.all(
        joinedTeams.map(async (team) => {
          const squad = await fetchSquadMembersWithDetailsFromDb(team.id);
          return [team.id, squad] as const;
        })
      );
      setTeamSquads(Object.fromEntries(squadEntries));

      if (user) {
        const userT = await fetchUserTeamInLeagueFromDb(leagueId, user.id);
        setMyTeam(userT);
      }

      const sportName = l?.sport || (activeLeague.sport as any) || 'CRICKET';
      const players = await fetchMasterPlayersFromDb(sportName, l?.football_competition_id || undefined);
      setMasterPlayers(players);

      const soldIds = await fetchSoldPlayerIdsInLeagueFromDb(leagueId);
      setSoldPlayerIds(soldIds);

      const sess = await fetchAuctionSessionFromDb(leagueId);
      setSession(sess);
      setUpcomingPlayers(sess?.id ? await fetchUpcomingAuctionPlayers(leagueId, sess.id, 4) : []);

      if (l?.sport === 'FOOTBALL' && l.football_competition_id) {
        const total = await countTotalPlayersInCompetition(l.football_competition_id);
        const res = await countRemainingPlayersInLeague(leagueId, l.football_competition_id, sess?.id || '');
        setPlayerPool({ total, remaining: res.remaining });
        setProcessedCount(res.processed);
        if (res.error) setErrorMsg(res.error);
      }
    } catch (err) {
      console.error('Error loading auction room data:', err);
      setErrorMsg('Failed to sync auction room data from database.');
    } finally {
      setIsLoading(false);
    }
  }, [leagueId, user, activeLeague.sport]);

  useEffect(() => {
    if (session?.current_player_id && (dbLeague?.sport === 'FOOTBALL' || activeLeague.sport === 'FOOTBALL')) {
      fetchFootballPlayerByIdFromDb(session.current_player_id).then(setFootballPlayer);
    } else {
      setFootballPlayer(null);
    }
  }, [session?.current_player_id, dbLeague?.sport, activeLeague.sport]);

  useEffect(() => {
    loadRoomData();

    const unsubscribe = subscribeToLiveAuction(
      leagueId,
      (updatedSession) => {
        setSession(updatedSession);
        fetchSoldPlayerIdsInLeagueFromDb(leagueId).then(setSoldPlayerIds);
        fetchTeamsWithManagersFromDb(leagueId).then(setTeams);
        fetchUpcomingAuctionPlayers(leagueId, updatedSession.id, 4).then(setUpcomingPlayers);
      },
      () => {}
    );

    const roomChannel = supabase
      .channel(`auction-room-data-${leagueId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'auction_player_results', filter: `league_id=eq.${leagueId}` }, () => loadRoomData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'auction_player_queue', filter: `league_id=eq.${leagueId}` }, () => loadRoomData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'teams', filter: `league_id=eq.${leagueId}` }, () => loadRoomData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'squad_members', filter: `league_id=eq.${leagueId}` }, () => loadRoomData())
      .subscribe();

    return () => {
      unsubscribe();
      supabase.removeChannel(roomChannel);
    };
  }, [leagueId, loadRoomData]);

  useEffect(() => {
    if (!session?.timer_expires_at || session?.is_paused || session?.player_status !== 'ON_BLOCK') return;

    const updateTimer = () => {
      const expiresAt = new Date(session.timer_expires_at!).getTime();
      const diffMs = expiresAt - Date.now();
      setRemainingSeconds(Math.max(0, Math.ceil(diffMs / 1000)));
    };

    updateTimer();
    const intervalId = setInterval(updateTimer, 1000);
    return () => clearInterval(intervalId);
  }, [session?.timer_expires_at, session?.is_paused, session?.player_status]);

  const commissionerId = dbLeague?.commissioner_id || (activeLeague as any).commissionerId;
  const isCommissioner = Boolean(user && commissionerId && user.id === commissionerId);
  const hasProcessedExpiryRef = React.useRef(false);

  useEffect(() => {
    if (remainingSeconds > 0) {
      hasProcessedExpiryRef.current = false;
      return;
    }

    if (remainingSeconds === 0 && !hasProcessedExpiryRef.current) {
      hasProcessedExpiryRef.current = true;
      if (!isCommissioner) return;

      const processExpiration = async () => {
        setIsSubmitting(true);
        setErrorMsg(null);
        try {
          if (session?.highest_bidder_team_id === null) {
            const result = await markPlayerUnsoldInDb(leagueId, user?.id || '', session?.current_player_id || undefined);
            if (!result.success) setErrorMsg(result.error || 'Failed to auto-mark player UNSOLD.');
            else await loadRoomData();
          } else {
            const result = await finalizePlayerSaleInDb({
              leagueId,
              userId: user?.id || '',
              expectedPlayerId: session?.current_player_id || undefined,
            });
            if (!result.success) setErrorMsg(result.error || 'Failed to auto-finalize sale.');
            else await loadRoomData();
          }
        } catch {
          setErrorMsg('Error processing timer expiration.');
        } finally {
          setIsSubmitting(false);
        }
      };

      processExpiration();
    }
  }, [remainingSeconds, isCommissioner, session, leagueId, user, loadRoomData]);

  const currentPlayer = useMemo(() => {
    if (!session?.current_player_id) return null;
    if (dbLeague?.sport === 'FOOTBALL' || activeLeague.sport === 'FOOTBALL') return footballPlayer || null;
    return masterPlayers.find((p) => p.id === session.current_player_id) || null;
  }, [session?.current_player_id, masterPlayers, footballPlayer, dbLeague?.sport, activeLeague.sport]);

  const highestBidderTeam = useMemo(() => {
    if (!session?.highest_bidder_team_id) return null;
    return teams.find((t) => t.id === session.highest_bidder_team_id) || null;
  }, [session?.highest_bidder_team_id, teams]);

  const isMyBidHighest = Boolean(myTeam && highestBidderTeam && myTeam.id === highestBidderTeam.id);
  const minIncrement = Number(dbLeague?.min_bid_increment || (activeLeague as any).minBidIncrement || 1.0);
  const maxSquadSize = Number(dbLeague?.max_squad_size || (activeLeague as any).maxSquadSize || 12);
  const auctionMode = dbLeague?.auction_mode || (activeLeague as any).auctionMode || 'LIVE';
  const sportName = (dbLeague?.sport || (activeLeague as any).sport || 'CRICKET').toUpperCase();
  const terms = getSportTerminology(dbLeague?.sport || (activeLeague as any).sport || 'CRICKET');
  const currentBid = Number(session?.current_bid || 0);
  const basePrice = Number(currentPlayer?.base_price || dbLeague?.base_player_price || 1.0);
  const minNextBid = currentBid > 0 ? currentBid + minIncrement : basePrice;

  const userHasTeam = Boolean(myTeam);
  const userBudgetOk = Boolean(myTeam && myTeam.remaining_budget >= minNextBid);
  const userSquadSpaceOk = Boolean(myTeam && myTeam.players_count < maxSquadSize);
  const canPlaceBid =
    userHasTeam &&
    userBudgetOk &&
    userSquadSpaceOk &&
    !isMyBidHighest &&
    session?.player_status === 'ON_BLOCK' &&
    !session?.is_paused &&
    !isSubmitting;

  const handleTogglePause = async () => {
    if (!isCommissioner || !user) return;
    setIsSubmitting(true);
    const result = await updateAuctionPauseStateInDb(leagueId, !session?.is_paused, user.id);
    if (!result.success) setErrorMsg(result.error || 'Failed to toggle pause state.');
    else await loadRoomData();
    setIsSubmitting(false);
  };

  const handlePlaceBidSubmit = async (bidAmount: number) => {
    if (!myTeam || !currentPlayer || !session) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const result = await placeAuctionBidInDb({
      leagueId,
      sessionId: session.id,
      playerId: currentPlayer.id,
      userTeam: myTeam,
      userId: user?.id || '',
      bidAmount,
      minIncrement,
      currentBid,
      maxSquadSize,
    });

    if (result.success) {
      setSuccessMsg(`Bid of ${bidAmount} CR placed.`);
      setCustomBidInput('');
      await loadRoomData();
      setTimeout(() => setSuccessMsg(null), 3000);
    } else {
      setErrorMsg(result.error || 'Failed to place bid.');
    }
    setIsSubmitting(false);
  };

  const handleCustomBidForm = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(customBidInput);
    if (isNaN(parsed) || parsed <= 0) {
      setErrorMsg('Please enter a valid bid amount.');
      return;
    }
    handlePlaceBidSubmit(parsed);
  };

  const handleRestartTimer = async () => {
    if (!isCommissioner || !user) return;
    setIsSubmitting(true);
    const result = await restartAuctionTimerInDb(leagueId, user.id, 30);
    if (!result.success) setErrorMsg(result.error || 'Failed to restart timer.');
    else await loadRoomData();
    setIsSubmitting(false);
  };

  const handleFinalizeSale = async () => {
    if (!isCommissioner || !user) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    let manualTeam: string | undefined;
    let manualPrice: number | undefined;

    if (auctionMode === 'MANUAL') {
      if (!manualWinnerTeamId) {
        setErrorMsg('Please select a winning team for manual auction.');
        setIsSubmitting(false);
        return;
      }
      manualTeam = manualWinnerTeamId;
      if (manualPriceInput) manualPrice = parseFloat(manualPriceInput);
    }

    const result = await finalizePlayerSaleInDb({
      leagueId,
      userId: user.id,
      expectedPlayerId: session?.current_player_id || undefined,
      manualWinnerTeamId: manualTeam,
      manualPrice,
    });

    if (result.success) {
      if (session?.id && currentPlayer?.id) {
        try {
          await recordAuctionPlayerResult({
            leagueId,
            playerId: currentPlayer.id,
            auctionSessionId: session.id,
            status: 'SOLD',
            winningTeamId: manualTeam || session.highest_bidder_team_id,
            soldPrice: result.finalPrice,
          });
        } catch (err) {
          console.error('[AUCTION_RESULT] INSERT FAILED', err);
          setErrorMsg('Sale succeeded, but the result log could not be recorded. Refresh the room.');
        }
      }

      setSuccessMsg(`Sold to ${result.winningTeamName} for ${result.finalPrice} CR.`);
      setManualWinnerTeamId('');
      setManualPriceInput('');
      await loadRoomData();
      if (onLeagueUpdated) onLeagueUpdated();
      setTimeout(() => setSuccessMsg(null), 4000);
    } else {
      setErrorMsg(result.error || 'Failed to finalize sale.');
    }
    setIsSubmitting(false);
  };

  const handleMarkUnsold = async () => {
    if (!isCommissioner || !user || !session?.id || !currentPlayer) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await recordAuctionPlayerResult({
        leagueId,
        playerId: currentPlayer.id,
        auctionSessionId: session.id,
        status: 'UNSOLD',
      });

      const result = await markPlayerUnsoldInDb(leagueId, user.id, session.current_player_id || undefined);
      if (!result.success) throw new Error(result.error || 'Failed to mark player unsold.');

      setSuccessMsg('Player skipped and marked unsold.');
      await loadRoomData();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to mark player unsold.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmCompleteAuction = async () => {
    if (!isCommissioner || !user || !leagueId) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    setCompleteValidationErr(null);
    const result = await completeAuctionInDb(leagueId, user.id);
    setIsSubmitting(false);

    if (!result.success) {
      setCompleteValidationErr(result.error || 'Failed to complete auction.');
    } else {
      setShowCompleteModal(false);
      setSuccessMsg('Auction ended. Captain & Vice-Captain selection is now open.');
      await loadRoomData();
      if (onLeagueUpdated) onLeagueUpdated();
      setCurrentTab('leadership');
    }
  };

  const handleSavePurse = async () => {
    if (!editingTeam || !isCommissioner) return;
    const amount = Number(purseInput);
    if (!Number.isFinite(amount) || amount < 0) {
      setErrorMsg('Enter a valid non-negative purse amount.');
      return;
    }

    setIsSubmitting(true);
    const result = await updateAuctionTeamPurse(leagueId, editingTeam.id, amount);
    setIsSubmitting(false);
    if (!result.success) {
      setErrorMsg(result.error || 'Failed to update purse.');
      return;
    }

    setEditingTeam(null);
    setSuccessMsg(`${editingTeam.team_name} purse updated to ${amount} CR.`);
    await loadRoomData();
  };

  const handleConfirmRevert = async () => {
    if (!revertingMember || !isCommissioner) return;
    setIsSubmitting(true);
    const result = await revertAuctionPurchaseToUnsold(leagueId, revertingMember.id);
    setIsSubmitting(false);
    if (!result.success) {
      setErrorMsg(result.error || 'Failed to revert player to unsold.');
      return;
    }

    const playerName = revertingMember.player_name || 'Player';
    setRevertingMember(null);
    setSuccessMsg(`${playerName} returned to UNSOLD. ${Number(result.refunded || 0).toFixed(1)} CR refunded.`);
    await loadRoomData();
  };

  const playerInitials = currentPlayer?.name
    ? currentPlayer.name.split(' ').slice(0, 2).map((part: string) => part[0]).join('')
    : '--';
  const poolTotal = playerPool.total || masterPlayers.length;
  const poolRemaining = playerPool.total ? playerPool.remaining : Math.max(masterPlayers.length - soldPlayerIds.length, 0);
  const auctionProgress = poolTotal > 0 ? Math.min(100, Math.round((processedCount / poolTotal) * 100)) : 0;

  if (isLoading && !dbLeague && !session) {
    return (
      <div className="mx-auto max-w-[1480px] border border-[var(--border)] bg-[var(--primary-bg)] p-10 text-center text-sm text-[var(--text-secondary)]">
        Syncing auction room…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1512px] space-y-6 text-[var(--text-primary)]">
      <header className="av-panel">
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setCurrentTab('dashboard')}
              className="grid h-9 w-9 shrink-0 place-items-center border border-[var(--border)] text-[var(--text-secondary)] transition hover:border-[#29d39c] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
              aria-label="Back to dashboard"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold normal-case tracking-normal">
                <span className="text-[var(--text-muted)]">{sportName}</span>
                <span className="text-[var(--text-muted)]">•</span>
                <span className={session?.is_paused ? 'text-[var(--warning)]' : 'text-[var(--text-secondary)]'}>
                  {session?.is_paused ? 'Paused' : `${auctionMode} auction`}
                </span>
                {dbLeague?.status === 'LIVE_AUCTION' && !session?.is_paused && (
                  <span className="inline-flex items-center gap-1.5 text-[var(--critical)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--critical)]" /> Live
                  </span>
                )}
              </div>
              <h1 className="mt-1 truncate av-card-title">
                {dbLeague?.name || activeLeague.name}
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--canvas)] sm:flex sm:items-stretch">
            <div className="min-w-0 px-3 py-2.5 sm:min-w-[128px] sm:border-r sm:border-[var(--border)]">
              <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Pool left</div>
              <div className="mt-1 text-sm font-semibold tabular-nums">{poolRemaining} / {poolTotal}</div>
            </div>
            <div className="min-w-0 border-x border-[var(--border)] px-3 py-2.5 sm:min-w-[128px] sm:border-l-0">
              <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Teams</div>
              <div className="mt-1 text-sm font-semibold tabular-nums">{teams.length}</div>
            </div>
            <div className="min-w-0 px-3 py-2.5 sm:min-w-[128px]">
              <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Progress</div>
              <div className="mt-1 text-sm font-semibold tabular-nums">{auctionProgress}%</div>
            </div>
          </div>
        </div>
        <div className="h-px bg-[var(--border)]">
          <div className="h-px bg-[var(--accent)]" style={{ width: `${auctionProgress}%` }} />
        </div>
      </header>

      {errorMsg && (
        <div className="flex items-start gap-3 border border-red-500/25 bg-red-500/[0.05] p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-red-300/70 hover:text-red-200 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><X className="h-4 w-4" /></button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-3 border border-emerald-500/25 bg-emerald-500/[0.05] p-3 text-xs text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-300/70 hover:text-emerald-200 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><X className="h-4 w-4" /></button>
        </div>
      )}

      {showCompleteModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[var(--border-strong)] bg-[var(--primary-bg)] p-5 shadow-2xl">
            <h3 className="av-card-title">End auction?</h3>
            <p className="mt-2 text-[var(--text-secondary)] text-[13px] leading-6">
              This ends bidding and moves everyone to Captain & Vice-Captain selection before the league becomes Season Active.
            </p>
            {completeValidationErr && <p className="mt-3 text-red-400 text-[13px] leading-6">{completeValidationErr}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowCompleteModal(false)}>Cancel</Button>
              <Button onClick={handleConfirmCompleteAuction} disabled={isSubmitting}>End Auction</Button>
            </div>
          </div>
        </div>
      )}

      {editingTeam && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm border border-[var(--border-strong)] bg-[var(--primary-bg)] p-5 shadow-2xl">
            <h3 className="av-card-title">Edit team purse</h3>
            <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">{editingTeam.team_name}</p>
            <label className="mt-4 block text-xs text-[var(--text-secondary)]">
              Remaining purse (CR)
              <input
                autoFocus
                type="number"
                min="0"
                step="0.5"
                value={purseInput}
                onChange={(e) => setPurseInput(e.target.value)}
                className="mt-2 w-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5 text-sm text-white outline-none focus:border-[var(--border-strong)] focus:border-[#29d39c]"
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingTeam(null)}>Cancel</Button>
              <Button onClick={handleSavePurse} disabled={isSubmitting}>Save Purse</Button>
            </div>
          </div>
        </div>
      )}

      {revertingMember && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm border border-[var(--border-strong)] bg-[var(--primary-bg)] p-5 shadow-2xl">
            <h3 className="av-card-title">Revert to unsold?</h3>
            <p className="mt-2 text-[var(--text-secondary)] text-[13px] leading-6">
              {revertingMember.player_name || 'This player'} will be removed from the team and {Number(revertingMember.acquired_price || 0).toFixed(1)} CR will be refunded.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRevertingMember(null)}>Cancel</Button>
              <Button onClick={handleConfirmRevert} disabled={isSubmitting}>Revert to Unsold</Button>
            </div>
          </div>
        </div>
      )}

      <main className="space-y-4">
        <section className="av-panel">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <Gavel className="h-4 w-4 text-[var(--text-secondary)]" />
              <span className="text-xs font-semibold">Current player</span>
            </div>
            {session?.is_paused ? (
              <span className="text-[11px] font-semibold normal-case tracking-normal text-[var(--warning)]">Paused</span>
            ) : (
              <div className="flex items-center gap-2">
                <Clock className={`h-4 w-4 ${remainingSeconds <= 3 ? 'text-[var(--critical)]' : 'text-[var(--text-muted)]'}`} />
                <span className={`[font-family:var(--font-body)] tabular-nums text-lg font-semibold tabular-nums ${remainingSeconds <= 3 ? 'text-[var(--critical)]' : 'text-white'}`}>
                  {String(remainingSeconds).padStart(2, '0')}s
                </span>
              </div>
            )}
          </div>

          {!currentPlayer ? (
            <div className="px-5 py-16 text-center text-sm text-[var(--text-muted)]">No player is currently on the block.</div>
          ) : (
            <div className="grid gap-0 lg:grid-cols-[260px_minmax(0,1fr)]">
              <div className="border-b border-[var(--border)] p-5 lg:border-b-0 lg:border-r">
                <div className="mx-auto aspect-square w-full max-w-[185px] overflow-hidden border border-[var(--border)] bg-[var(--canvas)]">
                  {currentPlayer.photo_url ? (
                    <img src={currentPlayer.photo_url} alt={currentPlayer.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-4xl font-semibold text-[var(--text-muted)]">{playerInitials}</div>
                  )}
                </div>
                <div className="mt-4 text-center lg:text-left">
                  <div className="text-[11px] font-semibold normal-case tracking-normal text-[var(--text-muted)]">{currentPlayer.role}</div>
                  <h2 className="mt-1 av-card-title">{currentPlayer.name}</h2>
                  <p className="mt-1 text-[var(--text-secondary)] text-[13px] leading-6">{currentPlayer.football_teams?.name || currentPlayer.real_team || 'Tournament player'}</p>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <div className="grid grid-cols-2 gap-px border border-[var(--border)] bg-[var(--border)]">
                  <div className="bg-[var(--canvas)] p-4">
                    <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Current bid</div>
                    <div className="mt-1 text-3xl font-semibold tracking-[-0.03em] tabular-nums">{currentBid} {terms.currencyUnit}</div>
                  </div>
                  <div className="bg-[var(--canvas)] p-4">
                    <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Leading team</div>
                    <div className={`mt-1 truncate text-sm font-semibold ${isMyBidHighest ? 'text-[var(--accent)]' : ''}`}>
                      {highestBidderTeam ? `${highestBidderTeam.team_name}${isMyBidHighest ? ' · You' : ''}` : 'No bids yet'}
                    </div>
                  </div>
                </div>

                {auctionMode === 'LIVE' && (
                  <div className="mt-5 space-y-4">
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-semibold normal-case tracking-normal text-[var(--text-muted)]">Quick bid</span>
                        <span className="text-[11px] text-[var(--text-muted)]">Min +{minIncrement} {terms.currencyUnit}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {[0, 1, 2, 3].map((offset) => {
                          const amount = minNextBid + offset * minIncrement;
                          return (
                            <Button key={amount} variant="secondary" size="sm" onClick={() => handlePlaceBidSubmit(amount)} disabled={!canPlaceBid}>
                              {amount} {terms.currencyUnit}
                            </Button>
                          );
                        })}
                      </div>
                    </div>

                    <form onSubmit={handleCustomBidForm} className="grid grid-cols-[40px_minmax(0,1fr)_40px_auto] gap-2">
                      <button type="button" onClick={() => setCustomBidInput(Math.max(minNextBid, parseFloat(customBidInput || String(minNextBid)) - minIncrement).toString())} className="border border-[var(--border)] bg-[var(--canvas)] text-sm text-[var(--text-secondary)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">−</button>
                      <input type="number" step={minIncrement} value={customBidInput || minNextBid} onChange={(e) => setCustomBidInput(e.target.value)} className="min-w-0 border border-[var(--border)] bg-[var(--canvas)] px-3 text-center text-sm font-semibold text-white outline-none focus:border-[var(--border-strong)] focus:border-[#29d39c]" />
                      <button type="button" onClick={() => setCustomBidInput((parseFloat(customBidInput || String(minNextBid)) + minIncrement).toString())} className="border border-[var(--border)] bg-[var(--canvas)] text-sm text-[var(--text-secondary)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">+</button>
                      <Button type="submit" size="sm" disabled={!canPlaceBid}>Place Bid</Button>
                    </form>

                    {!userHasTeam && <p className="text-[var(--text-muted)] text-[13px] leading-6">Join with a team to place bids.</p>}
                    {userHasTeam && !userBudgetOk && <p className="text-[var(--critical)] text-[13px] leading-6">Your remaining budget is below the next valid bid.</p>}
                    {userHasTeam && !userSquadSpaceOk && <p className="text-[var(--critical)] text-[13px] leading-6">Your squad is full.</p>}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="av-panel">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
            <div>
              <div className="text-xs font-semibold">Upcoming 4 Players</div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Persisted auction queue</div>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">{upcomingPlayers.length}/4</span>
          </div>
          {upcomingPlayers.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">No upcoming players in the queue.</div>
          ) : (
            <div className="grid grid-cols-1 gap-px bg-[var(--border)] sm:grid-cols-2 xl:grid-cols-4">
              {upcomingPlayers.map((player, index) => (
                <div key={player.id} className="flex min-w-0 items-center gap-3 bg-[var(--primary-bg)] p-3">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden border border-[var(--border)] bg-[var(--canvas)]">
                    {player.photo_url ? <img src={player.photo_url} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center text-xs font-semibold text-[var(--text-muted)]">{player.name.slice(0, 2).toUpperCase()}</div>}
                    <span className="absolute left-0 top-0 bg-black/75 px-1 text-[11px] text-white">{index + 1}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-white">{player.name}</div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{player.role} · {player.real_team}</div>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-[var(--accent)]">{player.base_price} CR</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {isCommissioner && (
          <section className="border border-[var(--border-strong)] bg-[var(--primary-bg)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[var(--text-secondary)]" />
                <span className="text-xs font-semibold">Host controls</span>
              </div>
              <span className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Commissioner only</span>
            </div>

            <div className="p-4 sm:p-5">
              {auctionMode === 'MANUAL' && currentPlayer && (
                <div className="mb-4 grid gap-3 border border-[var(--border)] bg-[var(--canvas)] p-3 sm:grid-cols-2">
                  <label className="text-xs text-[var(--text-secondary)]">
                    <span className="mb-1.5 block">Winning team</span>
                    <select value={manualWinnerTeamId} onChange={(e) => setManualWinnerTeamId(e.target.value)} className="w-full border border-[var(--border)] bg-[var(--primary-bg)] px-3 py-2.5 text-xs text-white outline-none focus:border-[#29d39c]">
                      <option value="">Select team</option>
                      {teams.map((team) => <option key={team.id} value={team.id}>{team.team_name}</option>)}
                    </select>
                  </label>
                  <label className="text-xs text-[var(--text-secondary)]">
                    <span className="mb-1.5 block">Final price</span>
                    <input type="number" step="0.5" value={manualPriceInput} onChange={(e) => setManualPriceInput(e.target.value)} placeholder="0.0" className="w-full border border-[var(--border)] bg-[var(--primary-bg)] px-3 py-2.5 text-xs text-white outline-none focus:border-[#29d39c]" />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <Button variant="secondary" onClick={handleTogglePause} disabled={isSubmitting || !session}>{session?.is_paused ? <><Play className="h-3.5 w-3.5" /> Resume</> : <><Pause className="h-3.5 w-3.5" /> Pause</>}</Button>
                <Button variant="secondary" onClick={handleRestartTimer} disabled={isSubmitting || !session || session.is_paused}><RotateCcw className="h-3.5 w-3.5" /> Restart</Button>
                <Button variant="secondary" onClick={handleMarkUnsold} disabled={isSubmitting || !currentPlayer} className="text-[var(--critical)]">Skip</Button>
                {auctionMode === 'MANUAL' && <Button onClick={handleFinalizeSale} disabled={isSubmitting || !currentPlayer}>Assign</Button>}
                <Button variant="secondary" onClick={() => { setCompleteValidationErr(null); setShowCompleteModal(true); }} disabled={isSubmitting} className="text-[var(--critical)]">End Auction</Button>
              </div>
            </div>
          </section>
        )}

        <section className="av-panel">
          <div className="flex flex-col gap-1 border-b border-[var(--border)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--text-secondary)]" />
              <span className="text-xs font-semibold">Team squads</span>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">Purchased players update live</span>
          </div>

          <div className="grid grid-cols-1 gap-px bg-[var(--border)] md:grid-cols-2">
            {teams.map((team) => {
              const squad = teamSquads[team.id] || [];
              return (
                <div key={team.id} className="min-w-0 bg-[var(--primary-bg)]">
                  <div className="border-b border-[var(--border)] bg-[var(--canvas)] px-4 py-4 sm:px-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">{team.team_name}</div>
                        <div className="mt-1 truncate text-[11px] text-[var(--text-muted)]">@{team.manager_username || 'manager'}</div>
                      </div>
                      <div className="flex shrink-0 items-start gap-2">
                        <div className="text-right">
                          <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Budget</div>
                          <div className="mt-1 text-sm font-semibold tabular-nums">{Number(team.remaining_budget || 0).toFixed(1)} CR</div>
                        </div>
                        {isCommissioner && (
                          <div className="relative">
                            <button aria-label={`Actions for ${team.team_name}`} onClick={() => setOpenMenu(openMenu === `team-${team.id}` ? null : `team-${team.id}`)} className="grid h-8 w-8 place-items-center border border-transparent text-[var(--text-muted)] hover:border-[var(--border)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
                              <MoreVertical className="h-4 w-4" />
                            </button>
                            {openMenu === `team-${team.id}` && (
                              <button className="absolute right-0 top-full z-30 mt-1 w-32 border border-[var(--border)] bg-[var(--primary-bg)] p-2 text-left text-xs font-semibold shadow-xl hover:text-[var(--accent)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]" onClick={() => { setEditingTeam(team); setPurseInput(String(team.remaining_budget)); setOpenMenu(null); }}>
                                Edit Purse
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>{squad.length} / {maxSquadSize} players</span>
                      <span>{Math.max(0, maxSquadSize - squad.length)} slots left</span>
                    </div>
                  </div>

                  {squad.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">No players purchased yet.</div>
                  ) : (
                    <div className="max-h-[360px] divide-y divide-[var(--border)] overflow-y-auto">
                      {squad.map((member, index) => (
                        <div key={member.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-5 shrink-0 text-right [font-family:var(--font-body)] tabular-nums text-[11px] text-[var(--text-muted)]">{index + 1}</span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-medium text-white">{member.player_name || 'Player'}</div>
                              <div className="mt-0.5 truncate text-[11px] normal-case tracking-normal text-[var(--text-muted)]">{member.player_role || 'Player'}</div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <div className="text-xs font-semibold tabular-nums">{Number(member.acquired_price || 0).toFixed(1)} CR</div>
                            {isCommissioner && (
                              <div className="relative">
                                <button aria-label={`Actions for ${member.player_name || 'player'}`} onClick={() => setOpenMenu(openMenu === `player-${member.id}` ? null : `player-${member.id}`)} className="grid h-7 w-7 place-items-center text-[var(--text-muted)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
                                  <MoreVertical className="h-4 w-4" />
                                </button>
                                {openMenu === `player-${member.id}` && (
                                  <button className="absolute right-0 top-full z-30 mt-1 w-40 border border-[var(--border)] bg-[var(--primary-bg)] p-2 text-left text-xs font-semibold text-[var(--critical)] shadow-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]" onClick={() => { setRevertingMember(member); setOpenMenu(null); }}>
                                    Revert to Unsold
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
