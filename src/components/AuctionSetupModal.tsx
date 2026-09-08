import React, { useCallback, useEffect, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { AlertCircle, CheckCircle2, Gavel, Lock, Sliders, Users, X } from 'lucide-react';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import {
  DbLeague,
  JoinedTeamWithManager,
  fetchLeagueByIdFromDb,
  fetchTeamsWithManagersFromDb,
  initializeAuctionSessionInDb,
} from '../lib/db';
import { PlayerPoolSetup } from './PlayerPoolSetup';

interface AuctionSetupModalProps {
  league: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  isOpen: boolean;
  onClose: () => void;
  onAuctionStarted: () => void;
}

export const AuctionSetupModal: React.FC<AuctionSetupModalProps> = ({
  league,
  user,
  isOpen,
  onClose,
  onAuctionStarted,
}) => {
  const leagueId = league.id;
  const commissionerId = (league as DbLeague).commissioner_id || (league as League).commissionerId;
  const isCommissioner = Boolean(user?.id && commissionerId === user.id);
  const sportName = String(league.sport || 'Football').toUpperCase();
  const competitionId = ('footballCompetitionId' in league
    ? (league as League).footballCompetitionId
    : (league as DbLeague).football_competition_id) || '';

  const [auctionMode, setAuctionMode] = useState<'LIVE' | 'MANUAL'>(
    (((league as DbLeague).auction_mode || (league as League).auctionMode || 'LIVE') as 'LIVE' | 'MANUAL')
  );
  const [budgetPerTeam, setBudgetPerTeam] = useState(Number((league as DbLeague).total_budget_per_team || (league as League).totalBudgetPerTeam || 110));
  const [basePlayerPrice, setBasePlayerPrice] = useState(Number((league as DbLeague).base_player_price || (league as League).basePlayerPrice || 1));
  const [minBidIncrement, setMinBidIncrement] = useState(Number((league as DbLeague).min_bid_increment || (league as League).minBidIncrement || 1));
  const [maxSquadSize, setMaxSquadSize] = useState(Number((league as DbLeague).max_squad_size || (league as League).maxSquadSize || 15));
  const [reauctionEnabled, setReauctionEnabled] = useState((league as DbLeague).reauction_enabled !== false);
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [poolCount, setPoolCount] = useState(0);
  const [poolLoaded, setPoolLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const loadTeams = useCallback(async () => {
    if (!leagueId) return;
    setLoading(true);
    try {
      setTeams(await fetchTeamsWithManagersFromDb(leagueId));
    } catch (e: any) {
      setError(e?.message || 'Failed to load auction setup.');
    } finally {
      setLoading(false);
    }
  }, [leagueId]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setConfirming(false);
      loadTeams();
    }
  }, [isOpen, loadTeams]);

  // Every lobby client mounts this component, even when the commissioner-only modal
  // is closed. Keep a dedicated broadcast listener alive so participant devices can
  // enter immediately without depending on Postgres Realtime publication settings.
  useEffect(() => {
    if (!leagueId || isCommissioner) return;

    let disposed = false;
    let entered = false;
    const enterOnce = () => {
      if (disposed || entered) return;
      entered = true;
      onAuctionStarted();
    };

    const channel = supabase
      .channel(`auction-start-${leagueId}`)
      .on('broadcast', { event: 'auction_started' }, ({ payload }) => {
        if (payload?.leagueId === leagueId && payload?.status === 'LIVE_AUCTION') enterOnce();
      })
      .subscribe();

    // Database confirmation is a second independent path. It also covers a manager
    // who opened the lobby just after the one-time broadcast was sent.
    const checkStarted = async () => {
      if (disposed || entered) return;
      try {
        const latest = await fetchLeagueByIdFromDb(leagueId);
        if (latest?.status === 'LIVE_AUCTION') enterOnce();
      } catch {
        // Keep the listener alive and retry on the next tick/focus event.
      }
    };

    void checkStarted();
    const poll = window.setInterval(() => { void checkStarted(); }, 750);
    const onFocus = () => { void checkStarted(); };
    const onVisibility = () => { if (document.visibilityState === 'visible') void checkStarted(); };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      window.clearInterval(poll);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      void supabase.removeChannel(channel);
    };
  }, [isCommissioner, leagueId, onAuctionStarted]);

  if (!isOpen) return null;

  const allTeamsReady = teams.length >= 2 && teams.every((team) => Boolean(team.is_ready));
  const allTeamsValid = teams.length >= 2 && teams.every((team) => Boolean(team.manager_id) && Number(team.budget) > 0);
  const configValid = budgetPerTeam > 0 && basePlayerPrice > 0 && minBidIncrement > 0 && maxSquadSize > 0;
  const footballPoolReady = !sportName.includes('FOOTBALL') || (poolLoaded && poolCount > 0);
  const canStart = isCommissioner && allTeamsReady && allTeamsValid && configValid && footballPoolReady;

  const broadcastAuctionStarted = async () => {
    const channel = supabase.channel(`auction-start-${leagueId}`);
    try {
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        channel.subscribe((status) => {
          if (status === 'SUBSCRIBED') finish();
        });
        window.setTimeout(finish, 800);
      });
      await channel.send({
        type: 'broadcast',
        event: 'auction_started',
        payload: { leagueId, status: 'LIVE_AUCTION', startedAt: new Date().toISOString() },
      });
    } catch (e) {
      console.warn('[AuctionSetupModal] Could not broadcast auction start; DB polling will still recover.', e);
    } finally {
      void supabase.removeChannel(channel);
    }
  };

  const startAuction = async () => {
    if (!canStart || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await initializeAuctionSessionInDb(leagueId, {
        auction_mode: auctionMode,
        total_budget_per_team: budgetPerTeam,
        base_player_price: basePlayerPrice,
        min_bid_increment: minBidIncrement,
        max_squad_size: maxSquadSize,
        reauction_enabled: reauctionEnabled,
      });
      if (!result.success) throw new Error(result.error || 'Failed to start auction.');
      await broadcastAuctionStarted();
      setConfirming(false);
      onAuctionStarted();
      onClose();
    } catch (e: any) {
      setError(e?.message || 'Failed to start auction.');
      setConfirming(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-[#03122f]/85 p-0 backdrop-blur-md sm:items-center sm:p-4">
      <div className="flex max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-[#17305e] bg-[#03122f] shadow-2xl sm:rounded-none">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#17305e] bg-[#03122f]/95 px-4 py-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-none border border-[#29d39c]/30 bg-[#29d39c]/10"><Sliders className="h-5 w-5 text-[#29d39c]" /></div>
            <div><h2 className="text-white av-card-title">Set Up Your Auction</h2><p className="text-[#a8b4ca] text-[13px] leading-6">Choose the player pool and rules before bidding begins.</p></div>
          </div>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-none text-[#a8b4ca] hover:bg-[#071a3a] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><X className="h-5 w-5" /></button>
        </header>

        {!isCommissioner ? (
          <div className="p-8 text-center">
            <Lock className="mx-auto h-8 w-8 text-[#29d39c]" />
            <h3 className="mt-3 text-white av-card-title">Commissioner only</h3>
            <p className="mt-1 text-[#a8b4ca] text-[13px] leading-6">Only the league commissioner can configure and start the auction.</p>
          </div>
        ) : (
          <div className="space-y-5 overflow-y-auto p-4 sm:p-6">
            {error && <div className="flex gap-2 rounded-none border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}

            <section className="rounded-none border border-[#17305e] bg-[#03122f]/70 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div><div className="text-xs font-bold normal-case tracking-normal text-[#29d39c]">Step 1 · Auction rules</div><h3 className="mt-1 text-white av-card-title">How should the room run?</h3><p className="mt-1 text-[#a8b4ca] text-[13px] leading-6">These settings control bidding and squad limits.</p></div>
                <div className="rounded-none border border-[#17305e] bg-[#03122f] px-3 py-2 text-xs font-bold text-[#a8b4ca]">{teams.length} teams joined</div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Budget per team (CR)"><input type="number" min="1" value={budgetPerTeam} onChange={(e) => setBudgetPerTeam(Number(e.target.value))} className="av-field" /></Field>
                <Field label="Base player price (CR)"><input type="number" min="0.1" step="0.1" value={basePlayerPrice} onChange={(e) => setBasePlayerPrice(Number(e.target.value))} className="av-field" /></Field>
                <Field label="Minimum bid increment (CR)"><input type="number" min="0.1" step="0.1" value={minBidIncrement} onChange={(e) => setMinBidIncrement(Number(e.target.value))} className="av-field" /></Field>
                <Field label="Maximum squad size"><input type="number" min="1" value={maxSquadSize} onChange={(e) => setMaxSquadSize(Number(e.target.value))} className="av-field" /></Field>
                <Field label="Auction type"><select value={auctionMode} onChange={(e) => setAuctionMode(e.target.value as 'LIVE' | 'MANUAL')} className="av-field"><option value="LIVE">Live auction</option><option value="MANUAL">Manual auction</option></select></Field>
                <Field label="Unsold re-auction"><button type="button" onClick={() => setReauctionEnabled((value) => !value)} className={`input text-left font-bold ${reauctionEnabled ? 'text-emerald-300' : 'text-[#a8b4ca]'}`}>{reauctionEnabled ? 'Enabled' : 'Disabled'}</button></Field>
              </div>
            </section>

            {sportName.includes('FOOTBALL') ? (
              competitionId && user?.id ? (
                <div>
                  <div className="mb-2 text-xs font-bold normal-case tracking-normal text-[#29d39c]">Step 2 · Required</div>
                  <PlayerPoolSetup
                    leagueId={leagueId}
                    competitionId={competitionId}
                    userId={user.id}
                    locked={String((league as DbLeague).status || (league as League).status) !== 'UPCOMING'}
                    onCountChange={(count) => { setPoolCount(count); setPoolLoaded(true); }}
                    onSaved={(count) => { setPoolCount(count); setPoolLoaded(true); }}
                  />
                </div>
              ) : (
                <div className="rounded-none border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">This football league has no competition attached, so a player pool cannot be created.</div>
              )
            ) : (
              <div className="rounded-none border border-[#17305e] bg-[#03122f]/70 p-4 text-sm text-[#a8b4ca]">Player-pool setup for this sport will appear when its player database is connected.</div>
            )}

            <section className="rounded-none border border-[#17305e] bg-[#03122f]/70 p-4">
              <div className="text-xs font-bold normal-case tracking-normal text-[#29d39c]">Step 3 · Ready check</div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <CheckItem ok={teams.length >= 2} label={`${teams.length} teams joined`} />
                <CheckItem ok={allTeamsReady} label={`${teams.filter((team) => team.is_ready).length}/${teams.length} managers ready`} />
                <CheckItem ok={footballPoolReady} label={sportName.includes('FOOTBALL') ? (poolCount > 0 ? `${poolCount} players saved` : 'Save player pool') : 'Player pool ready'} />
              </div>
            </section>

            <div className="sticky bottom-0 -mx-4 -mb-4 border-t border-[#17305e] bg-[#03122f]/95 p-4 backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6">
              <button type="button" disabled={!canStart || loading || submitting} onClick={() => setConfirming(true)} className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-none bg-[#29d39c] px-5 text-sm font-bold text-[#06253c] transition hover:bg-[#29d39c] disabled:cursor-not-allowed disabled:opacity-35 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><Gavel className="h-4 w-4" />{submitting ? 'Starting...' : 'Review & Start Auction'}</button>
              {!footballPoolReady && sportName.includes('FOOTBALL') && <p className="mt-2 text-center font-semibold text-[#29d39c] text-[13px] leading-6">Start is locked until the commissioner saves a player pool.</p>}
              {!allTeamsReady && <p className="mt-1 text-center text-[#8795b2] text-[13px] leading-6">All managers must also mark READY before the auction can start.</p>}
            </div>
          </div>
        )}
      </div>

      {confirming && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#03122f]/80 p-4">
          <div className="w-full max-w-md rounded-none border border-[#17305e] bg-[#03122f] p-5 shadow-2xl">
            <div className="flex h-10 w-10 items-center justify-center rounded-none bg-[#29d39c]/10"><Gavel className="h-5 w-5 text-[#29d39c]" /></div>
            <h3 className="mt-4 text-white av-card-title">Start this auction?</h3>
            <p className="mt-2 text-[#a8b4ca] text-[13px] leading-6">The saved pool contains <strong className="text-white">{poolCount}</strong> players. Once bidding starts, the player pool is locked and only those players can appear.</p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setConfirming(false)} className="min-h-[44px] flex-1 rounded-none border border-[#17305e] bg-[#071a3a] text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Cancel</button>
              <button type="button" onClick={startAuction} disabled={submitting} className="min-h-[44px] flex-1 rounded-none bg-[#29d39c] text-xs font-bold text-[#06253c] disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">{submitting ? 'Starting...' : 'Start Auction'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className="mb-1.5 block text-[11px] font-bold normal-case tracking-normal text-[#8795b2]">{label}</span>{children}</label>;

const CheckItem = ({ ok, label }: { ok: boolean; label: string }) => <div className={`flex items-center gap-2 rounded-none border p-3 text-xs font-bold ${ok ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-[#17305e] bg-[#03122f] text-[#8795b2]'}`}>{ok ? <CheckCircle2 className="h-4 w-4" /> : <Users className="h-4 w-4" />}{label}</div>;