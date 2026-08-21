import React, { useCallback, useEffect, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Clock,
  Crown,
  DollarSign,
  Gavel,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { League } from '../types';
import { Profile } from '../lib/supabase';
import {
  DbLeague,
  fetchLeagueByIdFromDb,
  fetchProfileByIdFromDb,
  fetchTeamsFromDb,
  updateLeagueSettingsInDb,
} from '../lib/db';

interface CommissionerSettingsProps {
  activeLeague: League;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onUpdateLeagueInState?: (updated: League) => void;
}

const inputClass =
  'w-full min-h-[44px] border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]';
const labelClass = 'block text-[11px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]';
const panelClass = 'border border-[var(--border)] bg-[var(--primary-bg)]';

export const CommissionerSettings: React.FC<CommissionerSettingsProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
  onUpdateLeagueInState,
}) => {
  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [commissionerName, setCommissionerName] = useState('Commissioner');
  const [joinedTeamsCount, setJoinedTeamsCount] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [maxTeams, setMaxTeams] = useState(8);
  const [maxSquadSize, setMaxSquadSize] = useState(15);
  const [totalBudgetPerTeam, setTotalBudgetPerTeam] = useState(100);
  const [basePlayerPrice, setBasePlayerPrice] = useState(1);
  const [minBidIncrement, setMinBidIncrement] = useState(0.5);
  const [auctionMode, setAuctionMode] = useState<'LIVE' | 'MANUAL'>('LIVE');
  const [reauctionEnabled, setReauctionEnabled] = useState(true);
  const [scoringRosterType, setScoringRosterType] = useState<'TOP_11' | 'ALL_PLAYERS'>('TOP_11');
  const [footballScoringRuleset, setFootballScoringRuleset] = useState<'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM'>('CLASSIC_FPL');
  const [esportsActiveCount, setEsportsActiveCount] = useState(5);
  const [waiverBudget, setWaiverBudget] = useState(100);
  const [weeklyWaiverLimit, setWeeklyWaiverLimit] = useState(4);
  const [waiverLockHours, setWaiverLockHours] = useState(24);
  const [tradesEnabled, setTradesEnabled] = useState(true);

  const loadLeagueData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const [fetchedLeague, teams] = await Promise.all([
        fetchLeagueByIdFromDb(activeLeague.id),
        fetchTeamsFromDb(activeLeague.id),
      ]);
      setJoinedTeamsCount(teams.length || 1);

      if (fetchedLeague) {
        setDbLeague(fetchedLeague);
        setName(fetchedLeague.name || activeLeague.name);
        setMaxTeams(fetchedLeague.max_teams || 8);
        setMaxSquadSize(fetchedLeague.max_squad_size || 15);
        setTotalBudgetPerTeam(Number(fetchedLeague.total_budget_per_team) || 100);
        setBasePlayerPrice(Number(fetchedLeague.base_player_price) || 1);
        setMinBidIncrement(Number(fetchedLeague.min_bid_increment) || 0.5);
        setAuctionMode(fetchedLeague.auction_mode || 'LIVE');
        setReauctionEnabled(fetchedLeague.reauction_enabled ?? true);
        setScoringRosterType(fetchedLeague.scoring_roster_type || 'TOP_11');
        setFootballScoringRuleset(fetchedLeague.football_scoring_ruleset || 'CLASSIC_FPL');
        setEsportsActiveCount(fetchedLeague.esports_active_count || 5);
        setWaiverBudget(Number(fetchedLeague.default_waiver_budget) || 100);
        setWeeklyWaiverLimit(fetchedLeague.weekly_waiver_limit ?? 4);
        setWaiverLockHours(fetchedLeague.waiver_lock_hours ?? 24);
        setTradesEnabled(fetchedLeague.trades_enabled ?? activeLeague.tradesEnabled ?? true);

        if (fetchedLeague.commissioner_id) {
          if (user && fetchedLeague.commissioner_id === user.id) {
            setCommissionerName(profile?.username || user.email?.split('@')[0] || 'You');
          } else {
            const username = await fetchProfileByIdFromDb(fetchedLeague.commissioner_id);
            setCommissionerName(username ? `@${username}` : `@commish_${fetchedLeague.commissioner_id.slice(0, 6)}`);
          }
        }
      } else {
        setName(activeLeague.name);
        setMaxTeams(activeLeague.maxTeams || 8);
        setMaxSquadSize(activeLeague.maxSquadSize || 15);
        setTotalBudgetPerTeam(activeLeague.totalBudgetPerTeam || 100);
        setBasePlayerPrice(activeLeague.basePlayerPrice || 1);
        setMinBidIncrement(activeLeague.minBidIncrement || 0.5);
        setAuctionMode(activeLeague.auctionMode || 'LIVE');
        setReauctionEnabled(activeLeague.reauctionEnabled ?? true);
        setScoringRosterType(activeLeague.scoringRosterType || 'TOP_11');
        setFootballScoringRuleset(activeLeague.footballScoringRuleset || 'CLASSIC_FPL');
        setEsportsActiveCount(activeLeague.esportsActiveCount || 5);
        setWaiverBudget(activeLeague.defaultWaiverBudget || 100);
        setWeeklyWaiverLimit(activeLeague.weeklyWaiverLimit ?? 4);
        setWaiverLockHours(activeLeague.waiverLockHours ?? 24);
        setTradesEnabled(activeLeague.tradesEnabled ?? true);
      }
    } catch (err) {
      console.error('[CommissionerSettings] Failed to load:', err);
      setErrorMsg('Could not load league settings.');
    } finally {
      setIsLoading(false);
    }
  }, [activeLeague, profile, user]);

  useEffect(() => {
    loadLeagueData();
  }, [loadLeagueData]);

  const commissionerId = dbLeague?.commissioner_id || activeLeague.commissionerId;
  const isCommissioner = Boolean(user && commissionerId && commissionerId === user.id);
  const sport = dbLeague?.sport || activeLeague.sport.toUpperCase().replace(' ', '_');
  const mode = dbLeague?.mode || activeLeague.mode || 'AUCTION';
  const isFootball = sport === 'FOOTBALL';
  const isEsports = sport === 'BGMI' || sport === 'FREE_FIRE';
  const isAuction = mode === 'AUCTION';

  const validateForm = (): string | null => {
    if (!name.trim()) return 'League name cannot be empty.';
    if (maxTeams < joinedTeamsCount) return `Maximum teams cannot be lower than the ${joinedTeamsCount} teams already joined.`;
    if (maxTeams < 2 || maxTeams > 32) return 'Maximum teams must be between 2 and 32.';
    if (maxSquadSize < 5 || maxSquadSize > 50) return 'Squad size must be between 5 and 50.';
    if (isAuction && totalBudgetPerTeam <= 0) return 'Team purse must be greater than 0.';
    if (isAuction && basePlayerPrice <= 0) return 'Base price must be greater than 0.';
    if (isAuction && basePlayerPrice > totalBudgetPerTeam) return 'Base price cannot exceed the team purse.';
    if (isAuction && minBidIncrement <= 0) return 'Minimum bid increment must be greater than 0.';
    if (isEsports && (esportsActiveCount < 1 || esportsActiveCount > maxSquadSize)) return 'Active player count must fit inside the squad size.';
    if (waiverBudget < 0 || weeklyWaiverLimit < 0 || waiverLockHours < 0) return 'Waiver values cannot be negative.';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCommissioner) return setErrorMsg('Only the commissioner can save league settings.');

    const validationError = validateForm();
    if (validationError) return setErrorMsg(validationError);

    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const settingsToUpdate: Partial<DbLeague> = {
      name: name.trim(),
      max_teams: maxTeams,
      max_squad_size: maxSquadSize,
      total_budget_per_team: totalBudgetPerTeam,
      base_player_price: basePlayerPrice,
      min_bid_increment: minBidIncrement,
      auction_mode: auctionMode,
      reauction_enabled: reauctionEnabled,
      scoring_roster_type: scoringRosterType,
      football_scoring_ruleset: footballScoringRuleset,
      trades_enabled: tradesEnabled,
      esports_active_count: esportsActiveCount,
      default_waiver_budget: waiverBudget,
      weekly_waiver_limit: weeklyWaiverLimit,
      waiver_lock_hours: waiverLockHours,
    };

    try {
      const success = await updateLeagueSettingsInDb(activeLeague.id, settingsToUpdate);
      if (!success) throw new Error('Database update failed');

      if (dbLeague) setDbLeague({ ...dbLeague, ...settingsToUpdate });
      onUpdateLeagueInState?.({
        ...activeLeague,
        name: name.trim(),
        maxTeams,
        maxSquadSize,
        totalBudgetPerTeam,
        basePlayerPrice,
        minBidIncrement,
        auctionMode,
        reauctionEnabled,
        scoringRosterType,
        footballScoringRuleset,
        tradesEnabled,
        esportsActiveCount,
        defaultWaiverBudget: waiverBudget,
        weeklyWaiverLimit,
        waiverLockHours,
      });
      setSuccessMsg('League settings saved.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save league settings.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isLoading && !isCommissioner) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <div className={`${panelClass} p-6 text-center`}>
          <Lock className="mx-auto mb-4 h-7 w-7 text-[var(--critical)]" />
          <div className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-[var(--critical)]">Commissioner only</div>
          <h2 className="text-xl font-black text-[var(--text-primary)]">League settings are locked</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
            Only {commissionerName} can change settings for {activeLeague.name}.
          </p>
          <button onClick={() => setCurrentTab('lobby')} className="mt-5 inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] px-4 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--accent)]">
            <ArrowLeft className="h-4 w-4" /> Back to lobby
          </button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-3 px-3 py-6 sm:px-4">
        {[120, 190, 220, 190].map((height, i) => <div key={i} className="animate-pulse border border-[var(--border)] bg-[var(--primary-bg)]" style={{ height }} />)}
      </div>
    );
  }

  const SectionHeader = ({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) => (
    <div className="flex items-start gap-3 border-b border-[var(--border)] pb-4">
      <div className="mt-0.5 text-[var(--accent)]">{icon}</div>
      <div>
        <h2 className="text-sm font-black uppercase tracking-[0.08em] text-[var(--text-primary)]">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{description}</p>
      </div>
    </div>
  );

  const Toggle = ({ enabled, onClick, label, description }: { enabled: boolean; onClick: () => void; label: string; description: string }) => (
    <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-4 border border-[var(--border)] bg-[var(--canvas)] p-3.5 text-left">
      <div>
        <div className="text-sm font-bold text-[var(--text-primary)]">{label}</div>
        <div className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{description}</div>
      </div>
      <span className={`relative h-6 w-11 shrink-0 border transition-colors ${enabled ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border)] bg-[var(--secondary-surface)]'}`}>
        <span className={`absolute top-[3px] h-4 w-4 bg-[var(--canvas)] transition-transform ${enabled ? 'translate-x-[22px]' : 'translate-x-[3px]'}`} />
      </span>
    </button>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 pb-28 sm:px-4 sm:py-6">
      <header className={`${panelClass} p-4 sm:p-5`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] font-black uppercase tracking-[0.16em] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 text-[var(--accent)]"><Crown className="h-3.5 w-3.5" /> Commissioner settings</span>
              <span>•</span><span>{mode}</span><span>•</span><span>{sport.replace('_', ' ')}</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-[var(--text-primary)] sm:text-3xl">League settings</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">Control the rules that affect how this league is played.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setCurrentTab('lobby')} className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent)]">
              <ArrowLeft className="h-4 w-4" /> Lobby
            </button>
            <button type="button" onClick={loadLeagueData} className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent)]">
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-px border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
          {[
            ['STATUS', dbLeague?.status || activeLeague.status],
            ['TEAMS', `${joinedTeamsCount} / ${maxTeams}`],
            ['SQUAD', `${maxSquadSize} players`],
            ['INVITE', dbLeague?.invite_code || activeLeague.inviteCode],
          ].map(([label, value]) => (
            <div key={label} className="bg-[var(--canvas)] p-3">
              <div className="text-[9px] font-black tracking-[0.14em] text-[var(--text-muted)]">{label}</div>
              <div className="mt-1 truncate text-sm font-black text-[var(--text-primary)]">{value}</div>
            </div>
          ))}
        </div>
      </header>

      {errorMsg && <div className="flex items-start gap-2 border border-[var(--critical)]/40 bg-[var(--primary-bg)] p-3 text-sm text-[var(--critical)]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{errorMsg}</div>}
      {successMsg && <div className="flex items-center gap-2 border border-[var(--accent)]/40 bg-[var(--primary-bg)] p-3 text-sm font-bold text-[var(--accent)]"><Check className="h-4 w-4" />{successMsg}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <section className={`${panelClass} p-4 sm:p-5`}>
          <SectionHeader icon={<Trophy className="h-5 w-5" />} title="League identity" description="Basic league information. Sport and format remain fixed after creation." />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelClass}>League name</label>
              <input className={`${inputClass} mt-2`} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Sport</label>
              <div className={`${inputClass} mt-2 flex items-center text-[var(--text-muted)]`}>{sport.replace('_', ' ')}</div>
            </div>
            <div>
              <label className={labelClass}>Format</label>
              <div className={`${inputClass} mt-2 flex items-center text-[var(--text-muted)]`}>{mode}</div>
            </div>
          </div>
        </section>

        <section className={`${panelClass} p-4 sm:p-5`}>
          <SectionHeader icon={<Users className="h-5 w-5" />} title="Teams & roster" description="Set league capacity and the number of players each manager can own." />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Maximum teams</label>
              <select className={`${inputClass} mt-2`} value={maxTeams} onChange={(e) => setMaxTeams(Number(e.target.value))}>
                {[2,4,6,8,10,12,16,20,24,32].map((v) => <option key={v} value={v}>{v} teams</option>)}
              </select>
              <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">{joinedTeamsCount} currently joined</p>
            </div>
            <div>
              <label className={labelClass}>Squad size</label>
              <input type="number" min={5} max={50} className={`${inputClass} mt-2`} value={maxSquadSize} onChange={(e) => setMaxSquadSize(Number(e.target.value))} />
              <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">Maximum players per manager</p>
            </div>
            {isEsports && (
              <div className="sm:col-span-2">
                <label className={labelClass}>Active lineup players</label>
                <input type="number" min={1} max={maxSquadSize} className={`${inputClass} mt-2`} value={esportsActiveCount} onChange={(e) => setEsportsActiveCount(Number(e.target.value))} />
              </div>
            )}
          </div>
        </section>

        {isAuction && (
          <section className={`${panelClass} p-4 sm:p-5`}>
            <SectionHeader icon={<Gavel className="h-5 w-5" />} title="Auction rules" description="Control bidding behaviour and the default purse used when teams are created." />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass}>Auction mode</label>
                <div className="mt-2 grid grid-cols-2 border border-[var(--border)] bg-[var(--border)] gap-px">
                  {(['LIVE','MANUAL'] as const).map((value) => (
                    <button key={value} type="button" onClick={() => setAuctionMode(value)} className={`min-h-[46px] px-3 text-xs font-black ${auctionMode === value ? 'bg-[var(--accent)] text-black' : 'bg-[var(--canvas)] text-[var(--text-muted)]'}`}>
                      {value === 'LIVE' ? 'Live bidding' : 'Manual assignment'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelClass}>Team purse (CR)</label>
                <div className="relative mt-2"><DollarSign className="absolute left-3 top-3.5 h-4 w-4 text-[var(--text-muted)]" /><input type="number" min={1} step={0.5} className={`${inputClass} pl-9`} value={totalBudgetPerTeam} onChange={(e) => setTotalBudgetPerTeam(Number(e.target.value))} /></div>
              </div>
              <div>
                <label className={labelClass}>Base player price (CR)</label>
                <input type="number" min={0.1} step={0.1} className={`${inputClass} mt-2`} value={basePlayerPrice} onChange={(e) => setBasePlayerPrice(Number(e.target.value))} />
              </div>
              <div>
                <label className={labelClass}>Minimum bid increment (CR)</label>
                <select className={`${inputClass} mt-2`} value={minBidIncrement} onChange={(e) => setMinBidIncrement(Number(e.target.value))}>
                  {[0.1,0.25,0.5,1,2,5].map((v) => <option key={v} value={v}>{v} CR</option>)}
                </select>
              </div>
              <div className="flex items-end"><Toggle enabled={reauctionEnabled} onClick={() => setReauctionEnabled(!reauctionEnabled)} label="Reauction unsold players" description="Keep skipped/unsold players available for another phase." /></div>
            </div>
          </section>
        )}

        <section className={`${panelClass} p-4 sm:p-5`}>
          <SectionHeader icon={<Zap className="h-5 w-5" />} title="Fantasy scoring" description="Choose which owned players count and, for football, which scoring ruleset drives automatic points." />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Counting roster</label>
              <select className={`${inputClass} mt-2`} value={scoringRosterType} onChange={(e) => setScoringRosterType(e.target.value as 'TOP_11' | 'ALL_PLAYERS')}>
                <option value="TOP_11">Starting / active lineup only</option>
                <option value="ALL_PLAYERS">Entire squad</option>
              </select>
            </div>
            {isFootball && (
              <div>
                <label className={labelClass}>Football scoring system</label>
                <select className={`${inputClass} mt-2`} value={footballScoringRuleset} onChange={(e) => setFootballScoringRuleset(e.target.value as 'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM')}>
                  <option value="CLASSIC_FPL">Classic FPL</option>
                  <option value="AUCTIONROOM_CUSTOM">AuctionVerse Custom</option>
                </select>
                <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">Changing this recalculates synced football points for the league.</p>
              </div>
            )}
          </div>
          <div className="mt-4 border border-[var(--border)] bg-[var(--canvas)] p-3 text-xs leading-5 text-[var(--text-muted)]">
            Captain = <strong className="text-[var(--text-primary)]">2×</strong> and Vice-Captain = <strong className="text-[var(--text-primary)]">1.5×</strong>. Match scoring begins only after the league becomes Season Active.
          </div>
        </section>

        <section className={`${panelClass} p-4 sm:p-5`}>
          <SectionHeader icon={<ArrowLeftRight className="h-5 w-5" />} title="Transfers & waivers" description="Season-management controls for roster changes after the auction or draft is complete." />
          <div className="mt-4 space-y-4">
            <Toggle enabled={tradesEnabled} onClick={() => setTradesEnabled(!tradesEnabled)} label="Player trading" description="Allow player-for-player trades. No purse or budget exchange." />
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className={labelClass}>Waiver purse</label><input type="number" min={0} className={`${inputClass} mt-2`} value={waiverBudget} onChange={(e) => setWaiverBudget(Number(e.target.value))} /></div>
              <div><label className={labelClass}>Weekly waiver limit</label><input type="number" min={0} className={`${inputClass} mt-2`} value={weeklyWaiverLimit} onChange={(e) => setWeeklyWaiverLimit(Number(e.target.value))} /></div>
              <div><label className={labelClass}>Waiver lock (hours)</label><div className="relative mt-2"><Clock className="absolute left-3 top-3.5 h-4 w-4 text-[var(--text-muted)]" /><input type="number" min={0} className={`${inputClass} pl-9`} value={waiverLockHours} onChange={(e) => setWaiverLockHours(Number(e.target.value))} /></div></div>
            </div>
          </div>
        </section>

        <section className={`${panelClass} p-4 sm:p-5`}>
          <div className="flex items-start gap-3">
            <RotateCcw className="mt-0.5 h-5 w-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-sm font-black uppercase tracking-[0.08em] text-[var(--text-primary)]">What changes immediately?</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">League name, roster rules, scoring rules, trades and waiver settings update for everyone after save. Existing purchased/drafted players are not deleted by this page.</p>
            </div>
          </div>
        </section>

        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border)] bg-[var(--canvas)]/95 px-3 py-3 backdrop-blur sm:px-4">
          <div className="mx-auto flex max-w-5xl items-center justify-end gap-2">
            <button type="button" onClick={() => setCurrentTab('lobby')} className="min-h-[44px] border border-[var(--border)] px-4 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)]">Cancel</button>
            <button type="submit" disabled={isSaving} className="inline-flex min-h-[44px] min-w-[180px] items-center justify-center gap-2 bg-[var(--accent)] px-5 text-xs font-black text-black disabled:opacity-50">
              {isSaving ? <><RefreshCw className="h-4 w-4 animate-spin" /> Saving…</> : <><Save className="h-4 w-4" /> Save settings</>}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
