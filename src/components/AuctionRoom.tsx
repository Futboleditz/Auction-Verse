import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Gavel,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  DollarSign,
  Clock,
  Users,
  Shield,
  AlertTriangle,
  ArrowUp,
  X,
  Search,
  SlidersHorizontal,
  ChevronLeft,
  Sparkles,
  Trophy,
  AlertCircle,
  PlusCircle,
  UserCheck,
  Zap,
} from 'lucide-react';
import { Button } from './ui/Button';
import { FlatPanel } from './ui/FlatPanel';
import { League, Team } from '../types';
import { getSportTerminology } from '../lib/utils';
import { Profile, supabase } from '../lib/supabase';
import {
  DbLeague,
  DbTeam,
  DbAuctionSession,
  DbAuctionBid,
  DbMasterPlayer,
  JoinedTeamWithManager,
  DetailedAuctionBid,
  DetailedSquadMember,
  fetchLeagueByIdFromDb,
  fetchTeamsWithManagersFromDb,
  fetchUserTeamInLeagueFromDb,
  fetchAuctionSessionFromDb,
  fetchMasterPlayersFromDb,
  fetchRecentBidsForLeagueFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchSoldPlayerIdsInLeagueFromDb,
  subscribeToLiveAuction,
  placeAuctionBidInDb,
  updateAuctionPauseStateInDb,
  restartAuctionTimerInDb,
  finalizePlayerSaleInDb,
  markPlayerUnsoldInDb,
  completeAuctionInDb,
  updateTeamReadinessInDb,
  fetchFootballPlayerByIdFromDb,
  countTotalPlayersInCompetition,
  countRemainingPlayersInLeague,
  recordAuctionPlayerResult,
} from '../lib/db';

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
  profile,
  setCurrentTab,
  onLeagueUpdated,
}) => {
  const leagueId = activeLeague.id;
  console.log('AuctionRoom: leagueId =', leagueId);

  // DB Data States
  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [myTeam, setMyTeam] = useState<DbTeam | null>(null);
  const [session, setSession] = useState<DbAuctionSession | null>(null);
  const [masterPlayers, setMasterPlayers] = useState<DbMasterPlayer[]>([]);
  const [soldPlayerIds, setSoldPlayerIds] = useState<string[]>([]);
  const [recentBids, setRecentBids] = useState<DetailedAuctionBid[]>([]);
  const [mySquad, setMySquad] = useState<DetailedSquadMember[]>([]);
  const [footballPlayer, setFootballPlayer] = useState<any | null>(null);
  const [playerPool, setPlayerPool] = useState<{ total: number; remaining: number }>({ total: 0, remaining: 0 });
  const [processedCount, setProcessedCount] = useState<number>(0);

  // UI / Interaction States
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [customBidInput, setCustomBidInput] = useState<string>('');

  // Countdown timer local tick state
  const [remainingSeconds, setRemainingSeconds] = useState<number>(15);

  // Manual Mode Form State
  const [manualWinnerTeamId, setManualWinnerTeamId] = useState<string>('');
  const [manualPriceInput, setManualPriceInput] = useState<string>('');

  // Complete Auction Modal State
  const [showCompleteModal, setShowCompleteModal] = useState<boolean>(false);
  const [completeValidationErr, setCompleteValidationErr] = useState<string | null>(null);

  // Load all auction room data
  const loadRoomData = useCallback(async () => {
    if (!leagueId) return;
    setIsLoading(true);
    setErrorMsg(null);

    try {
      // 1. Fetch League
      const l = await fetchLeagueByIdFromDb(leagueId);
      setDbLeague(l);

      // 2. Fetch Joined Teams with Managers
      const joinedTeams = await fetchTeamsWithManagersFromDb(leagueId);
      setTeams(joinedTeams);

      // 3. Fetch User's Team in this league
      if (user) {
        const userT = await fetchUserTeamInLeagueFromDb(leagueId, user.id);
        setMyTeam(userT);
        if (userT) {
          const squad = await fetchSquadMembersWithDetailsFromDb(userT.id);
          setMySquad(squad);
        }
      }

      // 4. Fetch Master Players for this sport
      const sportName = l?.sport || (activeLeague.sport as any) || 'CRICKET';
      const players = await fetchMasterPlayersFromDb(sportName, l?.football_competition_id || undefined);
      setMasterPlayers(players);

      // 5. Fetch Sold Player IDs
      const soldIds = await fetchSoldPlayerIdsInLeagueFromDb(leagueId);
      setSoldPlayerIds(soldIds);

      // 6. Fetch Auction Session
      const sess = await fetchAuctionSessionFromDb(leagueId);
      setSession(sess);

      // 7. Fetch Recent Bids
      const bids = await fetchRecentBidsForLeagueFromDb(leagueId, 10);
      setRecentBids(bids);

      // 8. Fetch Player Pool stats if Football
      console.log('[DEBUG] loadRoomData: sport=', l?.sport, 'competition_id=', l?.football_competition_id);
      if (l?.sport === 'FOOTBALL' && l.football_competition_id) {
        const total = await countTotalPlayersInCompetition(l.football_competition_id);
        console.log('[DEBUG] loadRoomData: total=', total, 'sess.id=', sess?.id);
        const res = await countRemainingPlayersInLeague(leagueId, l.football_competition_id, sess?.id || '');
        console.log('[DEBUG] loadRoomData: res=', res);
        setPlayerPool({ total: total, remaining: res.remaining });
        setProcessedCount(res.processed);
        setErrorMsg(res.error);
      }
    } catch (err: any) {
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

  // Initial Data Load & Realtime Subscription Setup
  useEffect(() => {
    loadRoomData();

    // Setup Supabase Realtime subscription
    const unsubscribe = subscribeToLiveAuction(
      leagueId,
      (updatedSession) => {
        setSession(updatedSession);
        // Refresh recent bids & sold state on session updates
        fetchRecentBidsForLeagueFromDb(leagueId, 10).then(setRecentBids);
        fetchSoldPlayerIdsInLeagueFromDb(leagueId).then(setSoldPlayerIds);
        fetchTeamsWithManagersFromDb(leagueId).then(setTeams);
      },
      (newBid) => {
        // Refresh recent bids when a new bid is inserted
        fetchRecentBidsForLeagueFromDb(leagueId, 10).then(setRecentBids);
      }
    );

    // NEW: Realtime subscription for auction_player_results
    const resultChannel = supabase
      .channel('auction_player_results_channel')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'auction_player_results', filter: `league_id=eq.${leagueId}` },
        (payload) => {
          console.log('[REALTIME] auction_player_results INSERT detected, refetching pool...', payload);
          loadRoomData();
        }
      )
      .subscribe();

    return () => {
      unsubscribe();
      supabase.removeChannel(resultChannel);
    };
  }, [leagueId, loadRoomData]);

  // Server-Anchored Countdown Timer Effect
  useEffect(() => {
    if (
      !session?.timer_expires_at ||
      session?.is_paused ||
      session?.player_status !== 'ON_BLOCK'
    ) {
      return;
    }

    const updateTimer = () => {
      const expiresAt = new Date(session.timer_expires_at!).getTime();
      const diffMs = expiresAt - Date.now();
      const seconds = Math.max(0, Math.ceil(diffMs / 1000));

      setRemainingSeconds(seconds);
    };

    // Immediately synchronize with the server expiry timestamp.
    updateTimer();

    const intervalId = setInterval(updateTimer, 1000);

    return () => clearInterval(intervalId);
  }, [
    session?.timer_expires_at,
    session?.is_paused,
    session?.player_status,
  ]);

  // Derive Commissioner & Security check
  const commissionerId = dbLeague?.commissioner_id || (activeLeague as any).commissionerId;
  const isCommissioner = Boolean(user && commissionerId && user.id === commissionerId);

  // Expiration Handler Effect
  const hasProcessedExpiryRef = React.useRef(false);

  useEffect(() => {
    if (remainingSeconds > 0) {
      hasProcessedExpiryRef.current = false;
      return;
    }

    // Only process if timer reached 0 and not yet processed
    if (remainingSeconds === 0 && !hasProcessedExpiryRef.current) {
      hasProcessedExpiryRef.current = true;

      // Only commissioner triggers automatic expiration
      if (!isCommissioner) return;

      const processExpiration = async () => {
        setIsSubmitting(true);
        setErrorMsg(null);

        try {
          if (session?.highest_bidder_team_id === null) {
            // No bid case: Mark UNSOLD
            const result = await markPlayerUnsoldInDb(
              leagueId,
              user?.id || '',
              session?.current_player_id || undefined
            );
            if (!result.success) {
              setErrorMsg(result.error || 'Failed to auto-mark player UNSOLD.');
            } else {
              await loadRoomData();
            }
          } else {
            // Bid exists case: Finalize Sale
            const result = await finalizePlayerSaleInDb({
              leagueId,
              userId: user?.id || '',
              expectedPlayerId: session?.current_player_id || undefined,
            });
            if (!result.success) {
              setErrorMsg(result.error || 'Failed to auto-finalize sale.');
            } else {
              await loadRoomData();
            }
          }
        } catch (err: any) {
          setErrorMsg('Error processing timer expiration.');
        } finally {
          setIsSubmitting(false);
        }
      };

      processExpiration();
    }
  }, [remainingSeconds, isCommissioner, session, leagueId, user]);

  // Derive Current Active Player on the block
  const currentPlayer = useMemo(() => {
    if (!session?.current_player_id) return null;
    if (dbLeague?.sport === 'FOOTBALL' || activeLeague.sport === 'FOOTBALL') {
      return footballPlayer || null;
    }
    return masterPlayers.find((p) => p.id === session.current_player_id) || null;
  }, [session?.current_player_id, masterPlayers, footballPlayer, dbLeague?.sport, activeLeague.sport]);

  // Derive Highest Bidder Team details
  const highestBidderTeam = useMemo(() => {
    if (!session?.highest_bidder_team_id) return null;
    return teams.find((t) => t.id === session.highest_bidder_team_id) || null;
  }, [session?.highest_bidder_team_id, teams]);

  const isMyBidHighest = Boolean(myTeam && highestBidderTeam && myTeam.id === highestBidderTeam.id);

  // League Parameters
  const minIncrement = Number(dbLeague?.min_bid_increment || (activeLeague as any).minBidIncrement || 1.0);
  const maxSquadSize = Number(dbLeague?.max_squad_size || (activeLeague as any).maxSquadSize || 12);
  const auctionMode = dbLeague?.auction_mode || (activeLeague as any).auctionMode || 'LIVE';
  const sportName = (dbLeague?.sport || (activeLeague as any).sport || 'CRICKET').toUpperCase();
  const terms = getSportTerminology(dbLeague?.sport || (activeLeague as any).sport || 'CRICKET');

  // Next minimum bid amount
  const currentBid = Number(session?.current_bid || 0);
  const basePrice = Number(currentPlayer?.base_price || dbLeague?.base_player_price || 1.0);
  const minNextBid = currentBid > 0 ? currentBid + minIncrement : basePrice;

  // Validation Flags for Current User's Team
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

  // Commissioner Action: Pause / Resume
  const handleTogglePause = async () => {
    if (!isCommissioner || !user) return;

    setIsSubmitting(true);
    const nextPause = !session?.is_paused;
    const result = await updateAuctionPauseStateInDb(leagueId, nextPause, user.id);

    if (!result.success) {
      setErrorMsg(result.error || 'Failed to toggle pause state.');
    } else {
      await loadRoomData();
    }
    setIsSubmitting(false);
  };

  // Action: Place Bid (Quick or Custom)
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
      setSuccessMsg(`Bid of ${bidAmount} CR placed successfully!`);
      setCustomBidInput('');
      await loadRoomData(); // Force refresh to ensure latest state is displayed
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

  // Commissioner Action: Restart Timer
  const handleRestartTimer = async () => {
    if (!isCommissioner || !user) return;

    setIsSubmitting(true);
    const result = await restartAuctionTimerInDb(leagueId, user.id, 15);

    if (!result.success) {
      setErrorMsg(result.error || 'Failed to restart timer.');
    } else {
      await loadRoomData();
    }
    setIsSubmitting(false);
  };

  // Commissioner Action: Hammer Down / SOLD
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
      if (manualPriceInput) {
        manualPrice = parseFloat(manualPriceInput);
      }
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
        } catch (err: any) {
          console.error('[AUCTION_RESULT] INSERT FAILED', err);
          setErrorMsg('Sale successful, but failed to record result. Please refetch/refresh.');
        }
      }
      
      setSuccessMsg(`HAMMER DOWN! Player sold to ${result.winningTeamName} for ${result.finalPrice} CR!`);
      setTimeout(() => setSuccessMsg(null), 4000);
      setManualWinnerTeamId('');
      setManualPriceInput('');
      await loadRoomData();
      if (onLeagueUpdated) onLeagueUpdated();
    } else {
      setErrorMsg(result.error || 'Failed to finalize sale.');
    }
    setIsSubmitting(false);
  };

  // Commissioner Action: Mark UNSOLD
  const handleMarkUnsold = async () => {
    if (!isCommissioner || !user || !session?.id || !currentPlayer) return;

    console.log('[AUCTION_RESULT] UNSOLD button clicked');
    console.log('[AUCTION_RESULT] session id:', session.id);
    console.log('[AUCTION_RESULT] league id:', leagueId);
    console.log('[AUCTION_RESULT] player id:', currentPlayer.id);

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      console.log('[AUCTION_RESULT] inserting UNSOLD...');
      await recordAuctionPlayerResult({
        leagueId,
        playerId: currentPlayer.id,
        auctionSessionId: session.id,
        status: 'UNSOLD',
      });
      
      const result = await markPlayerUnsoldInDb(leagueId, user.id, session?.current_player_id || undefined);

      if (result.success) {
        setSuccessMsg('Player marked as UNSOLD.');
        setTimeout(() => setSuccessMsg(null), 3000);
        await loadRoomData();
      } else {
        throw new Error(result.error || 'Failed to mark player unsold.');
      }
    } catch (err: any) {
      console.error('[AUCTION_RESULT] error:', err);
      setErrorMsg(err.message || 'Failed to mark player unsold.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Commissioner Action: Open Complete Auction Modal & Validate
  const handleOpenCompleteModal = () => {
    setCompleteValidationErr(null);
    setShowCompleteModal(true);
  };

  // Commissioner Action: Confirm Complete Auction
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
      setSuccessMsg('AUCTION COMPLETED! Transitioning league to SEASON ACTIVE...');
      await loadRoomData();
      if (onLeagueUpdated) onLeagueUpdated();
      setTimeout(() => {
        setCurrentTab('roster');
      }, 1200);
    }
  };

  // Filter Master Players for Nomination Modal
  // Commissioner Action: Open Complete Auction Modal & Validate


  return (
    <div className="space-y-6 text-slate-100">
        {/* 1. TOP HEADER BAR */}
        <div className="bg-[var(--primary-bg)] border border-[var(--border)] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => setCurrentTab('lobby')}>
              <ChevronLeft className="w-5 h-5" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[var(--accent)]">{sportName}</span>
                <span className={`text-[10px] font-black uppercase tracking-wider ${session?.is_paused ? 'text-[var(--warning)]' : 'text-[var(--critical)]'}`}>
                  {session?.is_paused ? 'AUCTION PAUSED' : `${auctionMode} AUCTION LIVE`}
                </span>
              </div>
              <h1 className="text-xl font-black text-[var(--text-primary)] tracking-tight mt-1 uppercase">
                {dbLeague?.name || activeLeague.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end md:self-auto">
            <div className="bg-[var(--secondary-surface)] px-4 py-2 border border-[var(--border)]">
              <div className="text-[9px] text-[var(--text-muted)] uppercase font-semibold">Player Pool</div>
              <div className="font-extrabold text-[var(--text-primary)]">{playerPool.remaining} / {playerPool.total} left</div>
              <div className="text-[8px] text-[var(--text-muted)] mt-1 font-mono">
                {JSON.stringify(playerPool)} proc:{processedCount} sess:{session?.id?.slice(0, 8)}
              </div>
            </div>
            <div className="bg-[var(--secondary-surface)] px-4 py-2 border border-[var(--border)]">
              <div className="text-[9px] text-[var(--text-muted)] uppercase font-semibold">Franchises</div>
              <div className="font-extrabold text-[var(--text-primary)]">{teams.length} Joined</div>
            </div>
            <Button variant="secondary" onClick={() => setCurrentTab('lobby')}>Exit Room</Button>
          </div>
        </div>

      {/* SEASON ACTIVE / COMPLETED BANNER */}
      {dbLeague?.status === 'SEASON_ACTIVE' && (
        <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-teal-500/10 to-slate-900 border border-emerald-500/40 text-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black text-emerald-300">AUCTION COMPLETED • SEASON ACTIVE</h3>
              <p className="text-xs text-slate-300">
                All team squads have been finalized. Bidding and SOLD/UNSOLD controls are locked.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCurrentTab('roster')}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-4 py-2.5 rounded-xl text-xs shadow-lg transition-all cursor-pointer min-h-[40px]"
            >
              View My Roster
            </button>
            <button
              onClick={() => setCurrentTab('summary')}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold px-4 py-2.5 rounded-xl text-xs border border-slate-700 transition-colors cursor-pointer min-h-[40px]"
            >
              Auction Summary
            </button>
          </div>
        </div>
      )}

      {/* Global Toast Messages */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start gap-3 animate-fadeIn">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-0.5">
            <span className="font-bold block">Auction Notice</span>
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="p-1 hover:text-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-start gap-3 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-0.5">
            <span className="font-bold block">Auction Update</span>
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="p-1 hover:text-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* COMPLETE AUCTION MODAL */}
      {showCompleteModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <FlatPanel className="max-w-md w-full space-y-4">
            <h3 className="text-lg font-black text-slate-100 uppercase">Confirm End Auction</h3>
            <p className="text-sm text-slate-400">
              Are you sure you want to end the auction? This will set the league status to <span className="font-bold text-emerald-400">SEASON_ACTIVE</span>. This action cannot be undone, but will not change any squad, budget, or bidding data.
            </p>
            {completeValidationErr && (
              <p className="text-xs text-red-400 font-bold">{completeValidationErr}</p>
            )}
            <div className="flex gap-3 pt-2">
              <Button variant="secondary" onClick={() => setShowCompleteModal(false)} className="w-full">
                Cancel
              </Button>
              <Button variant="primary" onClick={handleConfirmCompleteAuction} disabled={isSubmitting} className="w-full bg-[var(--accent)] text-[var(--canvas)] hover:bg-[var(--accent-hover)] font-black">
                {isSubmitting ? 'Processing...' : 'Confirm'}
              </Button>
            </div>
          </FlatPanel>
        </div>
      )}

      {/* MAIN AUCTION GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT 2 COLS: PLAYER ON BLOCK & BIDDING ARENA */}
        <div className="lg:col-span-2 space-y-6">
          {/* PLAYER ON THE BLOCK PANEL */}
          <FlatPanel className="p-6 relative">
            <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-[var(--accent)]/10 to-transparent pointer-events-none" />

            {/* Countdown & Status Header */}
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4 mb-6">
              <div className="flex items-center gap-2">
                <Gavel className="w-5 h-5 text-[var(--accent)]" />
                <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-primary)]">
                  On The Block
                </span>
              </div>

              {/* Timer */}
              {session?.is_paused ? (
                <div className="px-3 py-1 bg-[var(--secondary-surface)] border border-[var(--warning)] text-[var(--warning)] text-[10px] font-black uppercase tracking-widest">
                  Auction Paused
                </div>
              ) : (
                <div className="flex items-center gap-3 px-4 py-2 bg-[var(--canvas)] border border-[var(--border)]">
                  <Clock
                    className={`w-5 h-5 ${
                      remainingSeconds <= 3 ? 'text-[var(--critical)] animate-bounce' : 'text-[var(--accent)]'
                    }`}
                  />
                  <div>
                    <span className="text-[9px] text-[var(--text-muted)] uppercase font-bold block">Time Left</span>
                    <span
                      className={`text-lg font-mono font-black ${
                        remainingSeconds <= 3 ? 'text-[var(--critical)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {remainingSeconds < 10 ? `0${remainingSeconds}` : remainingSeconds}s
                    </span>
                  </div>
                </div>
              )}
            </div>

            {!currentPlayer ? (
              <div className="py-12 text-center">No player on block</div>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                  {/* Player Stage */}
                  <div className="bg-[var(--canvas)] border border-[var(--border)] p-5 text-center space-y-3">
                    <div className="w-24 h-24 mx-auto rounded-full bg-[var(--secondary-surface)] flex items-center justify-center font-black text-2xl text-[var(--accent)] uppercase border border-[var(--border)] overflow-hidden">
                      {currentPlayer.photo_url ? (
                        <img src={currentPlayer.photo_url} alt={currentPlayer.name} className="w-full h-full object-cover" />
                      ) : (
                        currentPlayer.name.split(' ').map((n) => n[0]).join('')
                      )}
                    </div>
                    <div>
                      <span className="inline-block text-[9px] font-black uppercase tracking-widest px-2 py-0.5 bg-[var(--secondary-surface)] text-[var(--accent)] border border-[var(--border)]">
                        {currentPlayer.role}
                      </span>
                      <h2 className="text-xl font-black text-[var(--text-primary)] mt-1 uppercase">{currentPlayer.name}</h2>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {currentPlayer.football_teams?.name || ''}
                      </p>
                    </div>
                  </div>

                  {/* Price Area */}
                  <div className="md:col-span-2 space-y-4">
                    <div className="bg-[var(--canvas)] border border-[var(--border)] p-4">
                      <span className="text-[10px] uppercase font-bold text-[var(--text-muted)] block">Current Bid</span>
                      <span className="text-4xl font-black text-[var(--text-primary)]">{currentBid} {terms.currencyUnit}</span>
                    </div>

                    <div className="flex items-center justify-between text-xs border-t border-[var(--border)] pt-3">
                      <span className="text-[var(--text-muted)]">Highest Bidder:</span>
                      {highestBidderTeam ? (
                        <span className={`font-black ${isMyBidHighest ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
                          {highestBidderTeam.team_name} {isMyBidHighest && '(YOU)'}
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)] italic">No bids</span>
                      )}
                    </div>
                  </div>
                </div>

            {/* Bidding Actions */}
            {auctionMode === 'LIVE' && (
              <div className="pt-6 border-t border-[var(--border)] space-y-6">
                
                {/* QUICK BID ROW */}
                <div className="space-y-2">
                  <span className="text-[10px] font-black text-[var(--text-muted)] uppercase block">Quick Bid</span>
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 2, 3, 4].map((i) => {
                       const amount = minNextBid + (i - 1) * minIncrement;
                       return (
                         <Button key={i} variant="secondary" size="sm" onClick={() => handlePlaceBidSubmit(amount)} disabled={!canPlaceBid || !userBudgetOk}>
                           {amount} {terms.currencyUnit}
                         </Button>
                       );
                    })}
                  </div>
                </div>

                {/* CUSTOM BID ROW */}
                <div className="space-y-2">
                  <span className="text-[10px] font-black text-[var(--text-muted)] uppercase block">Custom Bid</span>
                  <form onSubmit={handleCustomBidForm} className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setCustomBidInput(Math.max(minNextBid, parseFloat(customBidInput || String(minNextBid)) - minIncrement).toString())}>-</Button>
                    <input
                      type="number"
                      step={minIncrement}
                      value={customBidInput || minNextBid}
                      onChange={(e) => setCustomBidInput(e.target.value)}
                      className="w-full bg-[var(--canvas)] border border-[var(--border)] px-3 text-center text-sm font-bold text-[var(--text-primary)]"
                    />
                    <Button variant="secondary" size="sm" onClick={() => setCustomBidInput((parseFloat(customBidInput || String(minNextBid)) + minIncrement).toString())}>+</Button>
                    <Button type="submit" variant="primary" size="sm" disabled={!canPlaceBid}>Place Bid</Button>
                  </form>
                </div>

                {/* Skip removed from here */}
              </div>
            )}
              </div>
            )}
          </FlatPanel>

          {/* COMMISSIONER CONTROLS PANEL */}
          {isCommissioner && (
            <FlatPanel className="border-[var(--accent)] p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <span className="text-[10px] font-black text-[var(--accent)] uppercase tracking-wider flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[var(--accent)]" />
                  Commissioner Controls
                </span>
              </div>

              {/* Manual Mode Form Inputs */}
              {auctionMode === 'MANUAL' && currentPlayer && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-[var(--canvas)] border border-[var(--border)] text-xs">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[var(--text-secondary)] block">Winning Franchise</label>
                    <select
                      value={manualWinnerTeamId}
                      onChange={(e) => setManualWinnerTeamId(e.target.value)}
                      className="w-full bg-[var(--primary-bg)] border border-[var(--border)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
                    >
                      <option value="">-- Select --</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.team_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[var(--text-secondary)] block">Price</label>
                    <input
                      type="number"
                      step="0.5"
                      placeholder="Price"
                      value={manualPriceInput}
                      onChange={(e) => setManualPriceInput(e.target.value)}
                      className="w-full bg-[var(--primary-bg)] border border-[var(--border)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
                    />
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <Button variant="secondary" onClick={handleTogglePause} disabled={isSubmitting || !session}>
                  {session?.is_paused ? 'Resume' : 'Pause'}
                </Button>
                <Button variant="secondary" onClick={handleRestartTimer} disabled={isSubmitting || !session || session.is_paused}>
                  Restart
                </Button>
                <Button variant="secondary" onClick={handleMarkUnsold} disabled={isSubmitting || !currentPlayer} className="text-[var(--critical)]">
                  SKIP
                </Button>
                <Button onClick={handleFinalizeSale} disabled={isSubmitting || !currentPlayer} className="bg-[var(--accent)] text-[var(--canvas)] hover:bg-[var(--accent-hover)] font-black">
                  SOLD!
                </Button>
                <Button variant="secondary" onClick={handleOpenCompleteModal} disabled={isSubmitting} className="text-[var(--critical)]">
                  END AUCTION
                </Button>
              </div>
            </FlatPanel>
          )}
        </div>

          {/* RIGHT COL: MY TEAM PANEL & LIVE BID ACTIVITY FEED */}
          <div className="space-y-6">
            {/* MY TEAM SIDEBAR PANEL */}
            {myTeam && (
              <FlatPanel className="p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[var(--accent)]">
                    Franchise Summary
                  </span>
                  <span className="text-[10px] font-bold text-[var(--text-muted)]">
                    {myTeam.players_count} / {maxSquadSize} Slots
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-black text-[var(--text-primary)] uppercase">{myTeam.team_name}</h3>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Manager: {profile?.username || `@${user?.email?.split('@')[0]}`}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-[var(--canvas)] p-3 border border-[var(--border)] text-xs">
                    <div>
                      <span className="text-[9px] text-[var(--text-muted)] block">Remaining Purse</span>
                      <span className="font-extrabold text-[var(--accent)] text-sm">{myTeam.remaining_budget} CR</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-[var(--text-muted)] block">Open Slots</span>
                      <span className="font-extrabold text-[var(--text-primary)] text-sm">{maxSquadSize - myTeam.players_count}</span>
                    </div>
                  </div>
                </div>
              </FlatPanel>
            )}

            {/* LIVE BID ACTIVITY FEED */}
            <FlatPanel className="p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)]">
                  Live Bid Feed
                </span>
                <span className="text-[10px] font-bold text-[var(--text-muted)]">{recentBids.length} Bids</span>
              </div>

              {recentBids.length === 0 ? (
                <div className="text-center py-10 text-[var(--text-muted)] text-xs">
                  No bids recorded yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                  {recentBids.map((bid) => (
                    <div
                      key={bid.id}
                      className="p-3 bg-[var(--canvas)] border border-[var(--border)] flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <span className="font-bold text-[var(--text-primary)] block">{bid.team_name}</span>
                        <span className="text-[9px] text-[var(--text-muted)] font-mono">
                          {new Date(bid.bid_timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </div>
                      <span className="font-black text-[var(--accent)]">{bid.bid_amount} CR</span>
                    </div>
                  ))}
                </div>
              )}
            </FlatPanel>
          </div>
      </div>
    </div>
  );
};

