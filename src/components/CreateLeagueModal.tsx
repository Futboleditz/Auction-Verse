import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, RefreshCw, Search, ShieldCheck, Sparkles, Trophy, X } from 'lucide-react';
import { League, SportType } from '../types';
import { supabase } from '../lib/supabase';

interface CreateLeagueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateLeague: (newLeague: League) => Promise<void> | void;
  isLoggedIn?: boolean;
  presetCompetition?: { id: string; name: string } | null;
}

type PoolPlayer = { id: string; name: string; position: string | null; team_id: string | null };
type PoolTeam = { id: string; name: string };
type LeadershipChangePolicy = 'UNLIMITED' | 'ONCE_PER_WEEK' | 'LIMITED';

function generate6CharInviteCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 6; i += 1) result += chars.charAt(Math.floor(Math.random() * chars.length));
  return result;
}

const sportsList: { id: SportType; label: string; icon: string }[] = [
  { id: 'Cricket', label: 'Cricket', icon: '🏏' },
  { id: 'Football', label: 'Football', icon: '⚽' },
  { id: 'BGMI', label: 'BGMI', icon: '🎮' },
  { id: 'Free Fire', label: 'Free Fire', icon: '🔥' },
];

const fieldClass = 'min-h-[48px] w-full border border-[var(--border)] bg-[#041126] px-3 text-sm font-bold text-white outline-none focus:border-[var(--accent)]';

export const CreateLeagueModal: React.FC<CreateLeagueModalProps> = ({ isOpen, onClose, onCreateLeague, isLoggedIn = true, presetCompetition = null }) => {
  const [step, setStep] = useState(1);
  const [leagueName, setLeagueName] = useState('');
  const [sport, setSport] = useState<SportType>('Football');
  const [numTeams, setNumTeams] = useState(8);
  const [mode, setMode] = useState<'AUCTION' | 'DRAFT'>('AUCTION');
  const [auctionMode, setAuctionMode] = useState<'LIVE' | 'MANUAL'>('LIVE');
  const [totalBudget, setTotalBudget] = useState(110);
  const [maxSquadSize, setMaxSquadSize] = useState(18);
  const [scoringRosterType, setScoringRosterType] = useState<'TOP_11' | 'ALL_PLAYERS'>('TOP_11');
  const [footballScoringRuleset, setFootballScoringRuleset] = useState<'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM'>('AUCTIONROOM_CUSTOM');
  const [leadershipChangePolicy, setLeadershipChangePolicy] = useState<LeadershipChangePolicy>('UNLIMITED');
  const [leadershipChangeLimit, setLeadershipChangeLimit] = useState(2);
  const [footballCompetitions, setFootballCompetitions] = useState<{ id: string; name: string; is_launch_available: boolean }[]>([]);
  const [selectedFootballCompetitionId, setSelectedFootballCompetitionId] = useState('');
  const [tradesEnabled, setTradesEnabled] = useState(true);
  const [waiversEnabled, setWaiversEnabled] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isFetchingCompetitions, setIsFetchingCompetitions] = useState(false);

  const [poolTeams, setPoolTeams] = useState<PoolTeam[]>([]);
  const [poolPlayers, setPoolPlayers] = useState<PoolPlayer[]>([]);
  const [selectedPoolIds, setSelectedPoolIds] = useState<Set<string>>(new Set());
  const [poolLoading, setPoolLoading] = useState(false);
  const [poolSearch, setPoolSearch] = useState('');
  const [poolClub, setPoolClub] = useState('ALL');
  const [poolPosition, setPoolPosition] = useState('ALL');

  useEffect(() => {
    if (!isOpen) return;
    setStep(1); setLeagueName(''); setMode('AUCTION'); setAuctionMode('LIVE'); setNumTeams(8);
    setTotalBudget(110); setMaxSquadSize(18); setScoringRosterType('TOP_11');
    setLeadershipChangePolicy('UNLIMITED'); setLeadershipChangeLimit(2);
    setTradesEnabled(true); setWaiversEnabled(true); setFootballScoringRuleset('AUCTIONROOM_CUSTOM');
    setInviteCode(generate6CharInviteCode()); setErrorMsg(null); setCopiedCode(false);
    setPoolTeams([]); setPoolPlayers([]); setSelectedPoolIds(new Set()); setPoolSearch(''); setPoolClub('ALL'); setPoolPosition('ALL');
    if (presetCompetition) { setSport('Football'); setSelectedFootballCompetitionId(presetCompetition.id); }
    else { setSport('Football'); setSelectedFootballCompetitionId(''); }

    const loadCompetitions = async () => {
      setIsFetchingCompetitions(true);
      try {
        const { fetchFootballCompetitionsFromDb } = await import('../lib/db');
        const comps = await fetchFootballCompetitionsFromDb();
        setFootballCompetitions(comps.filter((comp) => comp.name !== 'CONMEBOL Sudamericana'));
      } finally { setIsFetchingCompetitions(false); }
    };
    loadCompetitions();
  }, [isOpen, presetCompetition?.id]);

  useEffect(() => {
    if (!isOpen || sport !== 'Football' || !selectedFootballCompetitionId || mode !== 'AUCTION') return;
    let cancelled = false;
    const loadPool = async () => {
      setPoolLoading(true); setErrorMsg(null);
      try {
        const { data: teams, error: teamsError } = await supabase
          .from('football_teams')
          .select('id,name,football_team_competitions!inner(competition_id,season)')
          .eq('football_team_competitions.competition_id', selectedFootballCompetitionId)
          .eq('football_team_competitions.season', '2026/27')
          .order('name');
        if (teamsError) throw teamsError;

        const loadedTeams = (teams || []) as unknown as PoolTeam[];
        const teamIds = loadedTeams.map((team) => team.id);
        let loadedPlayers: PoolPlayer[] = [];

        if (teamIds.length > 0) {
          const { data: players, error: playersError } = await supabase
            .from('football_players')
            .select('id,name,position,team_id')
            .in('team_id', teamIds)
            .eq('in_current_squad', true)
            .order('name');
          if (playersError) throw playersError;
          loadedPlayers = (players || []) as unknown as PoolPlayer[];
        }

        if (cancelled) return;
        setPoolTeams(loadedTeams);
        setPoolPlayers(loadedPlayers);
        setSelectedPoolIds(new Set(loadedPlayers.map((p) => p.id)));
      } catch (e: any) {
        if (!cancelled) setErrorMsg(e?.message || 'Could not load players for this competition.');
      } finally { if (!cancelled) setPoolLoading(false); }
    };
    loadPool();
    return () => { cancelled = true; };
  }, [isOpen, sport, mode, selectedFootballCompetitionId]);

  const selectedCompetitionName = useMemo(() => presetCompetition?.id === selectedFootballCompetitionId ? presetCompetition.name : footballCompetitions.find((c) => c.id === selectedFootballCompetitionId)?.name || 'Not selected', [footballCompetitions, presetCompetition, selectedFootballCompetitionId]);
  const teamName = useMemo(() => new Map(poolTeams.map((t) => [t.id, t.name])), [poolTeams]);
  const positions = useMemo(() => Array.from(new Set(poolPlayers.map((p) => p.position).filter(Boolean) as string[])).sort(), [poolPlayers]);
  const visiblePlayers = useMemo(() => poolPlayers.filter((p) => (!poolSearch || p.name.toLowerCase().includes(poolSearch.toLowerCase())) && (poolClub === 'ALL' || p.team_id === poolClub) && (poolPosition === 'ALL' || p.position === poolPosition)), [poolPlayers, poolSearch, poolClub, poolPosition]);

  if (!isOpen) return null;

  const canContinueStep1 = leagueName.trim().length > 0 && (sport !== 'Football' || !!selectedFootballCompetitionId);
  const rulesValid = totalBudget > 0 && maxSquadSize >= 11 && maxSquadSize <= 50 && leadershipChangeLimit >= 1;
  const needsPool = sport === 'Football' && mode === 'AUCTION';
  const poolReady = !needsPool || selectedPoolIds.size > 0;
  const usesCaptaincy = sport === 'Football' || sport === 'Cricket';

  const toggleClub = (teamId: string) => {
    const ids = poolPlayers.filter((p) => p.team_id === teamId).map((p) => p.id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedPoolIds.has(id));
    setSelectedPoolIds((prev) => { const next = new Set(prev); ids.forEach((id) => allSelected ? next.delete(id) : next.add(id)); return next; });
  };
  const togglePlayer = (id: string) => setSelectedPoolIds((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  const leadershipPolicyLabel = leadershipChangePolicy === 'UNLIMITED'
    ? 'Unlimited changes'
    : leadershipChangePolicy === 'ONCE_PER_WEEK'
      ? 'Once per week'
      : `${leadershipChangeLimit} changes per week`;

  const handleSubmit = async () => {
    if (!canContinueStep1 || !rulesValid || !poolReady) return;
    setIsSubmitting(true); setErrorMsg(null);
    const newLeague: League = {
      id: `league-${Date.now()}`,
      name: leagueName.trim(), sport, inviteCode: inviteCode || generate6CharInviteCode(), status: 'UPCOMING', mode, auctionMode,
      totalBudgetPerTeam: totalBudget, maxSquadSize, minBidIncrement: 0.5, teamsCount: 0, maxTeams: numTeams,
      scoringRosterType, tradesEnabled, waiversEnabled,
      leadershipChangePolicy: usesCaptaincy ? leadershipChangePolicy : 'UNLIMITED',
      leadershipChangeLimit: usesCaptaincy ? (leadershipChangePolicy === 'ONCE_PER_WEEK' ? 1 : leadershipChangeLimit) : 1,
      footballScoringRuleset: sport === 'Football' ? footballScoringRuleset : undefined,
      footballCompetitionId: sport === 'Football' ? selectedFootballCompetitionId : null,
      initialPlayerPoolIds: needsPool ? Array.from(selectedPoolIds) : undefined,
      createdAt: new Date().toISOString().split('T')[0],
    };
    try { await onCreateLeague(newLeague); onClose(); }
    catch (err: any) { setErrorMsg(err?.message || 'Failed to create league.'); }
    finally { setIsSubmitting(false); }
  };

  const steps = [
    ['1', 'Basics', 'Name, tournament and mode'],
    ['2', 'League Rules', 'Budget, squad and scoring'],
    ['3', 'Player Pool', 'Choose clubs and eligible players'],
    ['4', 'Review', 'Check everything before creating'],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="relative flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden border border-[var(--border)] bg-[#061633] sm:max-h-[90vh] sm:rounded-[22px]">
        <div className="border-b border-[var(--border)] px-5 py-5 sm:px-7">
          <button onClick={onClose} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-none text-[var(--text-muted)] hover:bg-white/5 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><X className="h-5 w-5" /></button>
          <div className="pr-12"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Create League</div><h2 className="mt-3 text-white av-card-title">Set up your league in 4 simple steps</h2><p className="mt-2 text-[var(--text-secondary)] text-[13px] leading-6">Choose the league rules and player eligibility before the competition starts.</p></div>
        </div>

        <div className="grid grid-cols-2 border-b border-[var(--border)] bg-[#071a3a] sm:grid-cols-4">{steps.map(([number, title, description], index) => { const active = step === index + 1; const complete = step > index + 1; return <div key={number} className={`flex gap-3 border-b border-[var(--border)] px-4 py-3 sm:border-b-0 sm:border-r ${active ? 'bg-white/[0.03]' : ''}`}><div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-xs font-bold ${complete ? 'border-emerald-500 bg-emerald-500 text-black' : active ? 'border-[var(--accent)] bg-[var(--accent)] text-black' : 'border-[var(--border)] text-[var(--text-muted)]'}`}>{complete ? <Check className="h-4 w-4" /> : number}</div><div><div className={`text-xs font-bold ${active || complete ? 'text-white' : 'text-[var(--text-muted)]'}`}>{title}</div><div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{description}</div></div></div>; })}</div>

        <div className="overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {errorMsg && <div className="mb-4 border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{errorMsg}</div>}

          {step === 1 && <div className="grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
            <section className="space-y-5 border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">League identity</div><h3 className="mt-3 text-white av-card-title">Name your league</h3></div><input value={leagueName} onChange={(e) => setLeagueName(e.target.value)} placeholder="e.g. Weekend Warriors" className={fieldClass} />
              <div>{presetCompetition ? <div className="flex items-center gap-3 border border-emerald-500/20 bg-emerald-500/[0.06] p-4"><Trophy className="h-5 w-5 text-emerald-400" /><div><div className="text-sm font-bold text-white">{presetCompetition.name}</div><div className="text-[11px] text-[var(--text-muted)]">Selected tournament</div></div></div> : <div className="space-y-3"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{sportsList.map((item) => <button key={item.id} type="button" onClick={() => { setSport(item.id); if (item.id !== 'Football') setSelectedFootballCompetitionId(''); }} className={`min-h-[70px] border p-3 text-center text-xs font-bold ${sport === item.id ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-white' : 'border-[var(--border)] bg-[#041126] text-[var(--text-secondary)]'}`}><span className="mb-1 block text-xl">{item.icon}</span>{item.label}</button>)}</div>{sport === 'Football' && (isFetchingCompetitions ? <div className="text-xs text-[var(--text-muted)]">Loading competitions...</div> : <select value={selectedFootballCompetitionId} onChange={(e) => setSelectedFootballCompetitionId(e.target.value)} className={fieldClass}><option value="">Choose competition</option>{footballCompetitions.map((comp) => <option key={comp.id} value={comp.id} disabled={!comp.is_launch_available}>{comp.name}{!comp.is_launch_available ? ' — Coming Soon' : ''}</option>)}</select>)}</div>}</div>
            </section>
            <section className="space-y-4 border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">How squads are built</div><h3 className="mt-3 text-white av-card-title">Choose league mode</h3></div>{[['AUCTION','Auction','Managers bid using a fixed budget.'],['DRAFT','Snake Draft','Managers pick in rotating order.']].map(([id,label,desc]) => <button key={id} type="button" onClick={() => setMode(id as 'AUCTION'|'DRAFT')} className={`w-full border p-4 text-left ${mode === id ? 'border-[var(--accent)] bg-[var(--accent)]/[0.07]' : 'border-[var(--border)] bg-[#041126]'}`}><div className="text-sm font-bold text-white">{label}</div><div className="mt-1 text-xs text-[var(--text-muted)]">{desc}</div></button>)}</section>
          </div>}

          {step === 2 && <div className="grid gap-5 lg:grid-cols-2">
            <section className="space-y-4 border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">League structure</div><h3 className="mt-3 text-white av-card-title">Budget and squad size</h3><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Set these values to match the format your group wants to play.</p></div><label className="block"><span className="mb-1.5 block text-[11px] font-bold normal-case text-[var(--text-muted)]">Managers</span><select value={numTeams} onChange={(e) => setNumTeams(Number(e.target.value))} className={fieldClass}>{[2,4,6,8,10,12,16,20].map((n)=><option key={n} value={n}>{n} Teams</option>)}</select></label>{mode === 'AUCTION' && <label className="block"><span className="mb-1.5 block text-[11px] font-bold normal-case text-[var(--text-muted)]">Budget per team (CR)</span><input type="number" min={1} step={1} value={totalBudget} onChange={(e) => setTotalBudget(Number(e.target.value))} className={fieldClass}/></label>}<label className="block"><span className="mb-1.5 block text-[11px] font-bold normal-case text-[var(--text-muted)]">Squad size</span><input type="number" min={11} max={50} value={maxSquadSize} onChange={(e) => setMaxSquadSize(Number(e.target.value))} className={fieldClass}/><span className="mt-1 block text-[11px] text-[var(--text-muted)]">Minimum 11 players. Commissioner chooses the final squad capacity.</span></label>{mode === 'AUCTION' && <div className="grid grid-cols-2 gap-2"><Choice active={auctionMode==='LIVE'} title="Live Auction" description="Timer + real-time bids." onClick={()=>setAuctionMode('LIVE')}/><Choice active={auctionMode==='MANUAL'} title="Manual" description="Commissioner controls pace." onClick={()=>setAuctionMode('MANUAL')}/></div>}</section>
            <section className="space-y-4 border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]">{sport==='Football'&&<><div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Football scoring</div><h3 className="mt-3 text-white av-card-title">How should points count?</h3></div><div className="grid grid-cols-2 gap-2"><Choice active={footballScoringRuleset==='AUCTIONROOM_CUSTOM'} title="AuctionVerse" description="Use the custom event scoring." onClick={()=>setFootballScoringRuleset('AUCTIONROOM_CUSTOM')}/><Choice active={footballScoringRuleset==='CLASSIC_FPL'} title="Classic FPL" description="Use the classic FPL ruleset." onClick={()=>setFootballScoringRuleset('CLASSIC_FPL')}/></div><div><div className="mb-2 text-[11px] font-bold normal-case text-[var(--text-muted)]">Players whose points count</div><div className="grid grid-cols-2 gap-2"><Choice active={scoringRosterType==='TOP_11'} title="Top 11" description="Only the best 11 scoring players count." onClick={()=>setScoringRosterType('TOP_11')}/><Choice active={scoringRosterType==='ALL_PLAYERS'} title="Full Squad" description="Every player in the squad counts." onClick={()=>setScoringRosterType('ALL_PLAYERS')}/></div></div></>}
              {usesCaptaincy && <div className="border-t border-[var(--border)] pt-4"><div className="mb-2 text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Captain / Vice-Captain changes</div><p className="mb-3 text-[var(--text-muted)] text-[13px] leading-6">Choose how often managers may change their C/VC after the season starts.</p><div className="grid gap-2 sm:grid-cols-3"><Choice active={leadershipChangePolicy==='UNLIMITED'} title="Unlimited" description="Change C/VC whenever needed." onClick={()=>setLeadershipChangePolicy('UNLIMITED')}/><Choice active={leadershipChangePolicy==='ONCE_PER_WEEK'} title="Once / Week" description="Only one C/VC change each week." onClick={()=>setLeadershipChangePolicy('ONCE_PER_WEEK')}/><Choice active={leadershipChangePolicy==='LIMITED'} title="Limited" description="Set a custom weekly limit." onClick={()=>setLeadershipChangePolicy('LIMITED')}/></div>{leadershipChangePolicy==='LIMITED'&&<label className="mt-3 block"><span className="mb-1.5 block text-[11px] font-bold normal-case text-[var(--text-muted)]">C/VC changes allowed per week</span><input type="number" min={1} max={20} value={leadershipChangeLimit} onChange={(e)=>setLeadershipChangeLimit(Math.max(1, Number(e.target.value)))} className={fieldClass}/></label>}</div>}
              <ToggleCard label="Player Trades" description="Allow player-for-player swaps after the auction." enabled={tradesEnabled} onToggle={()=>setTradesEnabled(v=>!v)} /><ToggleCard label="Waivers" description="Allow managers to replace players from the unsold pool." enabled={waiversEnabled} onToggle={()=>setWaiversEnabled(v=>!v)} /></section>
          </div>}

          {step === 3 && (needsPool ? <section className="space-y-4 border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Required before auction</div><h3 className="mt-3 text-white av-card-title">Choose the Player Pool</h3><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Select whole clubs, then remove any individual players you do not want in this auction.</p></div>{poolLoading ? <div className="h-48 animate-pulse bg-white/[0.03]" /> : <><div className="flex gap-2 overflow-x-auto pb-2">{poolTeams.map((team)=>{const ids=poolPlayers.filter(p=>p.team_id===team.id).map(p=>p.id);const count=ids.filter(id=>selectedPoolIds.has(id)).length;const all=ids.length>0&&count===ids.length;return <button type="button" key={team.id} disabled={ids.length===0} onClick={()=>toggleClub(team.id)} className={`min-w-max border px-3 py-2 text-left ${all?'border-[var(--accent)] bg-[var(--accent)]/[0.08] text-white':'border-[var(--border)] bg-[#041126] text-[var(--text-muted)]'} disabled:opacity-45`}><div className="text-xs font-bold">{team.name}</div><div className="text-[11px]">{count}/{ids.length} selected</div></button>})}</div><div className="grid gap-2 sm:grid-cols-[1fr_180px_180px]"><div className="relative"><Search className="absolute left-3 top-3.5 h-4 w-4 text-[var(--text-muted)]"/><input value={poolSearch} onChange={e=>setPoolSearch(e.target.value)} placeholder="Search player" className={`${fieldClass} pl-9`}/></div><select value={poolPosition} onChange={e=>setPoolPosition(e.target.value)} className={fieldClass}><option value="ALL">All positions</option>{positions.map(p=><option key={p}>{p}</option>)}</select><select value={poolClub} onChange={e=>setPoolClub(e.target.value)} className={fieldClass}><option value="ALL">All clubs</option>{poolTeams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></div><div className="max-h-[300px] overflow-y-auto border border-[var(--border)]">{visiblePlayers.map(p=><button type="button" key={p.id} onClick={()=>togglePlayer(p.id)} className="grid w-full grid-cols-[28px_1fr_auto] items-center gap-3 border-b border-[var(--border)] px-3 py-3 text-left last:border-b-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><span className={`grid h-6 w-6 place-items-center border ${selectedPoolIds.has(p.id)?'border-[var(--accent)] bg-[var(--accent)] text-black':'border-[var(--border)]'}`}><Check className="h-4 w-4"/></span><span><span className="block text-sm font-bold text-white">{p.name}</span><span className="block text-[11px] text-[var(--text-muted)]">{teamName.get(p.team_id||'')||'Unknown club'}</span></span><span className="text-[11px] font-bold normal-case text-[var(--text-muted)]">{p.position||'N/A'}</span></button>)}</div><div className="flex items-center justify-between border border-[var(--border)] bg-[#041126] p-3"><span className="text-sm text-[var(--text-secondary)]"><strong className="text-white">{selectedPoolIds.size}</strong> players selected</span><div className="flex gap-3 text-xs font-bold"><button type="button" onClick={()=>setSelectedPoolIds(new Set(poolPlayers.map(p=>p.id)))} className="text-[var(--accent)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Select all</button><button type="button" onClick={()=>setSelectedPoolIds(new Set())} className="text-[var(--text-muted)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Clear</button></div></div></>}</section> : <section className="border border-[var(--border)] bg-[var(--main-surface)] p-6 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><h3 className="text-white av-card-title">Player Pool</h3><p className="mt-2 text-[var(--text-muted)] text-[13px] leading-6">This step is required for football auctions. Your selected format does not need it here.</p></section>)}

          {step === 4 && <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]"><section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-400"/><div><div className="text-[11px] font-bold normal-case tracking-normal text-emerald-400">Ready to create</div><h3 className="mt-3 text-white av-card-title">Review your league</h3></div></div><div className="mt-5 divide-y divide-[var(--border)] border border-[var(--border)]"><ReviewRow label="League" value={leagueName||'Untitled'}/><ReviewRow label="Competition" value={sport==='Football'?selectedCompetitionName:sport}/><ReviewRow label="Mode" value={mode==='AUCTION'?`${auctionMode==='LIVE'?'Live':'Manual'} Auction`:'Snake Draft'}/><ReviewRow label="Teams" value={String(numTeams)}/>{mode==='AUCTION'&&<ReviewRow label="Budget" value={`${totalBudget} CR`}/>}<ReviewRow label="Squad" value={`${maxSquadSize} players`}/>{sport==='Football'&&<><ReviewRow label="Scoring" value={footballScoringRuleset==='CLASSIC_FPL'?'Classic FPL':'AuctionVerse Custom'}/><ReviewRow label="Points Count" value={scoringRosterType==='TOP_11'?'Top 11 players':'Full squad'}/></>}{usesCaptaincy&&<ReviewRow label="C/VC Changes" value={leadershipPolicyLabel}/>}<ReviewRow label="Trades" value={tradesEnabled?'Enabled':'Disabled'}/><ReviewRow label="Waivers" value={waiversEnabled?'Enabled':'Disabled'}/>{needsPool&&<ReviewRow label="Player Pool" value={`${selectedPoolIds.size} players selected`}/>}</div></section><section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Invite managers</div><h3 className="mt-3 text-white av-card-title">Your league code</h3><div className="mt-5 border border-[var(--border)] bg-[#041126] p-5 text-center"><div className="[font-family:var(--font-body)] tabular-nums text-3xl font-bold tracking-normal text-[var(--accent)]">{inviteCode}</div></div><div className="mt-3 grid grid-cols-2 gap-2"><button type="button" onClick={()=>{navigator.clipboard.writeText(inviteCode);setCopiedCode(true);setTimeout(()=>setCopiedCode(false),1800)}} className="inline-flex min-h-[42px] items-center justify-center gap-2 border border-[var(--border)] bg-[#041126] text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">{copiedCode?<Check className="h-4 w-4 text-emerald-400"/>:<Copy className="h-4 w-4"/>}{copiedCode?'Copied':'Copy'}</button><button type="button" onClick={()=>setInviteCode(generate6CharInviteCode())} className="inline-flex min-h-[42px] items-center justify-center gap-2 border border-[var(--border)] bg-[#041126] text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><RefreshCw className="h-4 w-4"/>New Code</button></div></section></div>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[#071a3a] px-5 py-4 sm:px-7"><button type="button" onClick={step===1?onClose:()=>setStep(s=>Math.max(1,s-1))} className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border)] px-4 text-xs font-bold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4"/>{step===1?'Cancel':'Back'}</button>{step<4?<button type="button" onClick={()=>setStep(s=>Math.min(4,s+1))} disabled={(step===1&&!canContinueStep1)||(step===2&&!rulesValid)||(step===3&&!poolReady)} className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--accent)] px-5 text-xs disabled:opacity-35 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">Continue <ArrowRight className="h-4 w-4"/></button>:<button type="button" onClick={handleSubmit} disabled={isSubmitting||!canContinueStep1||!rulesValid||!poolReady||!isLoggedIn} className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--accent)] px-5 text-xs disabled:opacity-35 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">{isSubmitting?<RefreshCw className="h-4 w-4 animate-spin"/>:<Sparkles className="h-4 w-4"/>}{isSubmitting?'Creating...':'Create League'}</button>}</div>
      </div>
    </div>
  );
};

const Choice = ({ active, title, description, onClick }: { active: boolean; title: string; description: string; onClick: () => void }) => <button type="button" onClick={onClick} className={`border p-4 text-left ${active?'border-[var(--accent)] bg-[var(--accent)]/[0.07]':'border-[var(--border)] bg-[#041126]'}`}><div className="text-sm font-bold text-white">{title}</div><div className="mt-1 text-[11px] leading-4 text-[var(--text-muted)]">{description}</div></button>;
const ToggleCard = ({ label, description, enabled, onToggle }: { label: string; description: string; enabled: boolean; onToggle: () => void }) => <div className="flex items-start justify-between gap-4 border border-[var(--border)] bg-[#041126] p-4"><div><div className="text-sm font-bold text-white">{label}</div><div className="mt-1 text-[11px] leading-4 text-[var(--text-muted)]">{description}</div></div><button type="button" onClick={onToggle} className={`relative mt-1 h-6 w-11 shrink-0 rounded-full ${enabled?'bg-[var(--accent)]':'bg-[#0a1f45]'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-black transition ${enabled?'left-[22px]':'left-0.5'}`}/></button></div>;
const ReviewRow = ({ label, value }: { label: string; value: string }) => <div className="grid grid-cols-[110px_1fr] gap-3 px-4 py-3"><span className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">{label}</span><span className="text-sm font-bold text-white">{value}</span></div>;
