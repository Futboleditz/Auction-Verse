import React, { useCallback, useEffect, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { AlertTriangle, ArrowLeft, ArrowLeftRight, Check, Clock, Crown, DollarSign, Gavel, Lock, RefreshCw, Save, Trophy, Users, Zap } from 'lucide-react';
import { League } from '../types';
import { Profile } from '../lib/supabase';
import { DbLeague, fetchLeagueByIdFromDb, fetchProfileByIdFromDb, fetchTeamsFromDb, updateLeagueSettingsInDb } from '../lib/db';

interface CommissionerSettingsProps {
  activeLeague: League;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onUpdateLeagueInState?: (updated: League) => void;
}

type LeadershipChangePolicy = 'UNLIMITED' | 'ONCE_PER_WEEK' | 'LIMITED';

const inputClass = 'w-full min-h-[44px] border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';
const labelClass = 'block text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]';
const panelClass = 'av-panel';

export const CommissionerSettings: React.FC<CommissionerSettingsProps> = ({ activeLeague, user, profile, setCurrentTab, onUpdateLeagueInState }) => {
  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [commissionerName, setCommissionerName] = useState('Commissioner');
  const [joinedTeamsCount, setJoinedTeamsCount] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [maxTeams, setMaxTeams] = useState(8);
  const [maxSquadSize, setMaxSquadSize] = useState(15);
  const [budget, setBudget] = useState(100);
  const [basePrice, setBasePrice] = useState(1);
  const [minIncrement, setMinIncrement] = useState(0.5);
  const [auctionMode, setAuctionMode] = useState<'LIVE' | 'MANUAL'>('LIVE');
  const [reauctionEnabled, setReauctionEnabled] = useState(true);
  const [scoringRosterType, setScoringRosterType] = useState<'TOP_11' | 'ALL_PLAYERS'>('TOP_11');
  const [footballScoringRuleset, setFootballScoringRuleset] = useState<'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM'>('CLASSIC_FPL');
  const [leadershipChangePolicy, setLeadershipChangePolicy] = useState<LeadershipChangePolicy>('UNLIMITED');
  const [leadershipChangeLimit, setLeadershipChangeLimit] = useState(2);
  const [esportsActiveCount, setEsportsActiveCount] = useState(5);
  const [tradesEnabled, setTradesEnabled] = useState(true);
  const [waiversEnabled, setWaiversEnabled] = useState(true);
  const [waiverBudget, setWaiverBudget] = useState(100);
  const [weeklyWaiverLimit, setWeeklyWaiverLimit] = useState(4);
  const [waiverLockHours, setWaiverLockHours] = useState(24);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [league, teams] = await Promise.all([fetchLeagueByIdFromDb(activeLeague.id), fetchTeamsFromDb(activeLeague.id)]);
      setJoinedTeamsCount(teams.length || 1);
      if (league) {
        setDbLeague(league);
        setName(league.name || activeLeague.name);
        setMaxTeams(league.max_teams || 8);
        setMaxSquadSize(league.max_squad_size || 15);
        setBudget(Number(league.total_budget_per_team) || 100);
        setBasePrice(Number(league.base_player_price) || 1);
        setMinIncrement(Number(league.min_bid_increment) || 0.5);
        setAuctionMode(league.auction_mode || 'LIVE');
        setReauctionEnabled(league.reauction_enabled ?? true);
        setScoringRosterType(league.scoring_roster_type || 'TOP_11');
        setFootballScoringRuleset(league.football_scoring_ruleset || 'CLASSIC_FPL');
        setLeadershipChangePolicy(((league as any).leadership_change_policy || activeLeague.leadershipChangePolicy || 'UNLIMITED') as LeadershipChangePolicy);
        setLeadershipChangeLimit(Number((league as any).leadership_change_limit || activeLeague.leadershipChangeLimit || 2));
        setEsportsActiveCount(league.esports_active_count || 5);
        setTradesEnabled(league.trades_enabled ?? activeLeague.tradesEnabled ?? true);
        setWaiversEnabled((league as any).waivers_enabled ?? activeLeague.waiversEnabled ?? true);
        setWaiverBudget(Number(league.default_waiver_budget) || 100);
        setWeeklyWaiverLimit(league.weekly_waiver_limit ?? 4);
        setWaiverLockHours(league.waiver_lock_hours ?? 24);
        if (league.commissioner_id) {
          if (user?.id === league.commissioner_id) setCommissionerName(profile?.username || user.email?.split('@')[0] || 'You');
          else setCommissionerName((await fetchProfileByIdFromDb(league.commissioner_id)) || 'Commissioner');
        }
      }
    } catch (e: any) {
      setError(e?.message || 'Could not load league settings.');
    } finally {
      setLoading(false);
    }
  }, [activeLeague, profile?.username, user?.email, user?.id]);

  useEffect(() => { load(); }, [load]);

  const commissionerId = dbLeague?.commissioner_id || activeLeague.commissionerId;
  const isCommissioner = Boolean(user?.id && commissionerId === user.id);
  const sport = dbLeague?.sport || activeLeague.sport.toUpperCase().replace(' ', '_');
  const mode = dbLeague?.mode || activeLeague.mode || 'AUCTION';
  const isAuction = mode === 'AUCTION';
  const isFootball = sport === 'FOOTBALL';
  const isEsports = sport === 'BGMI' || sport === 'FREE_FIRE';
  const usesCaptaincy = sport === 'FOOTBALL' || sport === 'CRICKET';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCommissioner) return;
    if (!name.trim()) return setError('League name cannot be empty.');
    if (maxTeams < joinedTeamsCount) return setError(`Maximum teams cannot be lower than ${joinedTeamsCount}.`);
    if (maxSquadSize < 5) return setError('Squad size must be at least 5.');
    if (isAuction && (budget <= 0 || basePrice <= 0 || minIncrement <= 0)) return setError('Auction budget and prices must be greater than 0.');
    if (leadershipChangeLimit < 1) return setError('C/VC weekly change limit must be at least 1.');
    setSaving(true);
    setError(null);
    setSuccess(null);

    const payload: any = {
      name: name.trim(),
      max_teams: maxTeams,
      max_squad_size: maxSquadSize,
      total_budget_per_team: budget,
      base_player_price: basePrice,
      min_bid_increment: minIncrement,
      auction_mode: auctionMode,
      reauction_enabled: reauctionEnabled,
      scoring_roster_type: scoringRosterType,
      football_scoring_ruleset: footballScoringRuleset,
      leadership_change_policy: usesCaptaincy ? leadershipChangePolicy : 'UNLIMITED',
      leadership_change_limit: usesCaptaincy ? (leadershipChangePolicy === 'ONCE_PER_WEEK' ? 1 : leadershipChangeLimit) : 1,
      esports_active_count: esportsActiveCount,
      trades_enabled: tradesEnabled,
      waivers_enabled: waiversEnabled,
      default_waiver_budget: waiverBudget,
      weekly_waiver_limit: weeklyWaiverLimit,
      waiver_lock_hours: waiverLockHours,
    };

    try {
      const ok = await updateLeagueSettingsInDb(activeLeague.id, payload);
      if (!ok) throw new Error('Database update failed.');
      if (dbLeague) setDbLeague({ ...dbLeague, ...payload });
      onUpdateLeagueInState?.({
        ...activeLeague,
        name: name.trim(),
        maxTeams,
        maxSquadSize,
        totalBudgetPerTeam: budget,
        basePlayerPrice: basePrice,
        minBidIncrement: minIncrement,
        auctionMode,
        reauctionEnabled,
        scoringRosterType,
        footballScoringRuleset,
        leadershipChangePolicy: payload.leadership_change_policy,
        leadershipChangeLimit: payload.leadership_change_limit,
        esportsActiveCount,
        tradesEnabled,
        waiversEnabled,
        defaultWaiverBudget: waiverBudget,
        weeklyWaiverLimit,
        waiverLockHours,
      });
      setSuccess('League settings saved.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      setError(e?.message || 'Could not save league settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="mx-auto max-w-5xl space-y-3 p-4">{[130,190,210].map((h) => <div key={h} className="animate-pulse border border-[var(--border)] bg-[var(--primary-bg)]" style={{ height: h }} />)}</div>;

  if (!isCommissioner) return <div className="mx-auto max-w-xl p-6"><div className={`${panelClass} p-6 text-center`}><Lock className="mx-auto h-7 w-7 text-[var(--critical)]" /><h2 className="mt-3 text-white av-card-title">League settings are locked</h2><p className="mt-2 text-[var(--text-muted)] text-[13px] leading-6">Only {commissionerName} can change these settings.</p><button onClick={() => setCurrentTab('lobby')} className="mt-5 border border-[var(--border)] px-4 py-2 text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Back to lobby</button></div></div>;

  return (
    <div className="mx-auto max-w-[1150px] space-y-6 pb-28">
      <header className="av-page-header">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex items-center gap-2 text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]"><Crown className="h-4 w-4" /> Commissioner settings</div><h1 className="mt-2 text-white av-page-title">League Settings</h1><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Control auction, scoring, captaincy, trades and waivers.</p></div><button onClick={() => setCurrentTab('lobby')} className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] px-4 text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4" /> Lobby</button></div>
      </header>

      {error && <div className="flex gap-2 border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"><AlertTriangle className="h-4 w-4" />{error}</div>}
      {success && <div className="flex gap-2 border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300"><Check className="h-4 w-4" />{success}</div>}

      <form onSubmit={save} className="space-y-6">
        <Section icon={<Trophy className="h-5 w-5" />} title="League identity" description="Basic league information.">
          <Field label="League name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Maximum teams"><select className={inputClass} value={maxTeams} onChange={(e) => setMaxTeams(Number(e.target.value))}>{[2,4,6,8,10,12,16,20,24,32].map((v) => <option key={v} value={v}>{v} teams</option>)}</select></Field>
          <Field label="Squad size"><input type="number" min={5} className={inputClass} value={maxSquadSize} onChange={(e) => setMaxSquadSize(Number(e.target.value))} /></Field>
        </Section>

        {isAuction && <Section icon={<Gavel className="h-5 w-5" />} title="Auction rules" description="Control purse, bidding and reauction behaviour.">
          <Field label="Team purse (CR)"><input type="number" min={1} className={inputClass} value={budget} onChange={(e) => setBudget(Number(e.target.value))} /></Field>
          <Field label="Base player price (CR)"><input type="number" min={0.1} step={0.1} className={inputClass} value={basePrice} onChange={(e) => setBasePrice(Number(e.target.value))} /></Field>
          <Field label="Minimum increment (CR)"><input type="number" min={0.1} step={0.1} className={inputClass} value={minIncrement} onChange={(e) => setMinIncrement(Number(e.target.value))} /></Field>
          <Field label="Auction mode"><select className={inputClass} value={auctionMode} onChange={(e) => setAuctionMode(e.target.value as 'LIVE' | 'MANUAL')}><option value="LIVE">Live bidding</option><option value="MANUAL">Manual</option></select></Field>
          <div className="sm:col-span-2"><Toggle enabled={reauctionEnabled} onClick={() => setReauctionEnabled(!reauctionEnabled)} label="Reauction unsold players" description="Keep unsold players available for another phase." /></div>
        </Section>}

        <Section icon={<Zap className="h-5 w-5" />} title="Fantasy scoring" description="Choose how fantasy points and leadership work.">
          <Field label="Counting roster"><select className={inputClass} value={scoringRosterType} onChange={(e) => setScoringRosterType(e.target.value as any)}><option value="TOP_11">Starting / active lineup</option><option value="ALL_PLAYERS">Entire squad</option></select></Field>
          {isFootball && <Field label="Football scoring"><select className={inputClass} value={footballScoringRuleset} onChange={(e) => setFootballScoringRuleset(e.target.value as any)}><option value="CLASSIC_FPL">Classic FPL</option><option value="AUCTIONROOM_CUSTOM">AuctionVerse Custom</option></select></Field>}
          {isEsports && <Field label="Active lineup players"><input type="number" min={1} max={maxSquadSize} className={inputClass} value={esportsActiveCount} onChange={(e) => setEsportsActiveCount(Number(e.target.value))} /></Field>}
          {usesCaptaincy && <div className="sm:col-span-2 space-y-3"><div><div className={labelClass}>Captain / Vice-Captain change policy</div><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Controls how often managers can change C/VC after the season starts.</p></div><div className="grid gap-2 sm:grid-cols-3"><PolicyChoice active={leadershipChangePolicy==='UNLIMITED'} title="Unlimited" description="Change C/VC whenever needed." onClick={()=>setLeadershipChangePolicy('UNLIMITED')}/><PolicyChoice active={leadershipChangePolicy==='ONCE_PER_WEEK'} title="Once / Week" description="One C/VC change each week." onClick={()=>setLeadershipChangePolicy('ONCE_PER_WEEK')}/><PolicyChoice active={leadershipChangePolicy==='LIMITED'} title="Limited" description="Use a custom weekly limit." onClick={()=>setLeadershipChangePolicy('LIMITED')}/></div>{leadershipChangePolicy==='LIMITED'&&<Field label="Changes allowed per week"><input type="number" min={1} max={20} className={inputClass} value={leadershipChangeLimit} onChange={(e)=>setLeadershipChangeLimit(Math.max(1, Number(e.target.value)))} /></Field>}</div>}
        </Section>

        <Section icon={<ArrowLeftRight className="h-5 w-5" />} title="Trades & Waivers" description="Choose which post-auction roster tools managers can use.">
          <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2">
            <Toggle enabled={tradesEnabled} onClick={() => setTradesEnabled(!tradesEnabled)} label="Player Trades" description="Allow player-for-player trade offers between managers." />
            <Toggle enabled={waiversEnabled} onClick={() => setWaiversEnabled(!waiversEnabled)} label="Waivers" description="Allow managers to replace players through waiver bidding." />
          </div>
          {waiversEnabled && <>
            <Field label="Waiver purse"><input type="number" min={0} className={inputClass} value={waiverBudget} onChange={(e) => setWaiverBudget(Number(e.target.value))} /></Field>
            <Field label="Weekly waiver limit"><input type="number" min={0} className={inputClass} value={weeklyWaiverLimit} onChange={(e) => setWeeklyWaiverLimit(Number(e.target.value))} /></Field>
            <Field label="Waiver lock (hours)"><div className="relative"><Clock className="absolute left-3 top-3.5 h-4 w-4 text-[var(--text-muted)]" /><input type="number" min={0} className={`${inputClass} pl-9`} value={waiverLockHours} onChange={(e) => setWaiverLockHours(Number(e.target.value))} /></div></Field>
          </>}
        </Section>

        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border)] bg-[var(--canvas)]/95 px-3 py-3 backdrop-blur"><div className="mx-auto flex max-w-5xl justify-end gap-2"><button type="button" onClick={() => setCurrentTab('lobby')} className="min-h-[44px] border border-[var(--border)] px-4 text-xs font-bold text-[var(--text-muted)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Cancel</button><button type="submit" disabled={saving} className="inline-flex min-h-[44px] min-w-[180px] items-center justify-center gap-2 bg-[var(--accent)] px-5 text-xs disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">{saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{saving ? 'Saving…' : 'Save settings'}</button></div></div>
      </form>
    </div>
  );
};

const Section = ({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) => <section className={`${panelClass} p-5 sm:p-6`}><div className="flex items-start gap-3 border-b border-[var(--border)] pb-4"><div className="text-[var(--accent)]">{icon}</div><div><h2 className="normal-case text-white av-card-title">{title}</h2><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">{description}</p></div></div><div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div></section>;
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className={`${labelClass} mb-2`}>{label}</span>{children}</label>;
const Toggle = ({ enabled, onClick, label, description }: { enabled: boolean; onClick: () => void; label: string; description: string }) => <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-4 border border-[var(--border)] bg-[var(--canvas)] p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><div><div className="text-sm font-bold text-white">{label}</div><div className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{description}</div></div><span className={`relative h-6 w-11 shrink-0 border ${enabled ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border)] bg-[var(--secondary-surface)]'}`}><span className={`absolute top-[3px] h-4 w-4 bg-black transition-transform ${enabled ? 'translate-x-[22px]' : 'translate-x-[3px]'}`} /></span></button>;
const PolicyChoice = ({ active, title, description, onClick }: { active: boolean; title: string; description: string; onClick: () => void }) => <button type="button" onClick={onClick} className={`border p-3 text-left ${active ? 'border-[var(--accent)] bg-[var(--accent)]/[0.07]' : 'border-[var(--border)] bg-[var(--canvas)]'}`}><div className="text-sm font-bold text-white">{title}</div><div className="mt-1 text-[11px] leading-4 text-[var(--text-muted)]">{description}</div></button>;
