import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, Shuffle, Trash2, UserPlus, Wallet } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  DetailedSquadMember,
  fetchAvailableWaiverPlayersFromDb,
  fetchLeagueByIdFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchWaiverBidsFromDb,
  submitWaiverBidToDb,
} from '../lib/db';

interface WaiverBiddingProps { leagueId:string; teamId:string; budget:number; competitionId:string; sport:string; }

const utcWeekStart = () => {
  const now = new Date();
  const day = now.getUTCDay();
  const diff = day === 0 ? 6 : day - 1;
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diff);
};

export const WaiverBidding:React.FC<WaiverBiddingProps>=({leagueId,teamId,budget,competitionId,sport})=>{
  const [bids,setBids]=useState<any[]>([]);
  const [myTeam,setMyTeam]=useState<DetailedSquadMember[]>([]);
  const [unsoldPlayers,setUnsoldPlayers]=useState<any[]>([]);
  const [clubNames,setClubNames]=useState<Record<string,string>>({});
  const [weeklyLimit,setWeeklyLimit]=useState(4);
  const [waiversEnabled,setWaiversEnabled]=useState(true);
  const [liveBudget,setLiveBudget]=useState(Number(budget||0));
  const [dropPlayer,setDropPlayer]=useState<DetailedSquadMember|null>(null);
  const [addPlayer,setAddPlayer]=useState<any|null>(null);
  const [bidAmount,setBidAmount]=useState(0);
  const [teamSearch,setTeamSearch]=useState(''); const [teamPos,setTeamPos]=useState(''); const [teamClub,setTeamClub]=useState('');
  const [unsoldSearch,setUnsoldSearch]=useState(''); const [unsoldPos,setUnsoldPos]=useState(''); const [unsoldClub,setUnsoldClub]=useState('');
  const posOptions=sport==='FOOTBALL'?['All','GK','DEF','MID','FWD']:['All','Batter','Bowler'];
  const loadBids=()=>fetchWaiverBidsFromDb(leagueId,teamId).then(res=>{if(res.data)setBids(res.data)});

  useEffect(()=>{setLiveBudget(Number(budget||0));},[budget]);

  useEffect(()=>{let cancelled=false;const load=async()=>{const [league,squad,available,{data:teamRow}]=await Promise.all([fetchLeagueByIdFromDb(leagueId),fetchSquadMembersWithDetailsFromDb(teamId),competitionId?fetchAvailableWaiverPlayersFromDb(leagueId,competitionId):Promise.resolve([]),supabase.from('teams').select('remaining_waiver_budget').eq('id',teamId).maybeSingle()]);if(cancelled)return;setWeeklyLimit(Math.max(0,Number(league?.weekly_waiver_limit??4)));setWaiversEnabled((league as any)?.waivers_enabled!==false);if(teamRow)setLiveBudget(Number((teamRow as any).remaining_waiver_budget??budget??0));setMyTeam(squad);setUnsoldPlayers(available);const ids=Array.from(new Set([...squad.map(p=>p.real_team),...available.map((p:any)=>p.team_id)].filter((v):v is string=>Boolean(v))));if(ids.length){const {data}=await supabase.from('football_teams').select('id,name').in('id',ids);const map:Record<string,string>={};(data||[]).forEach((r:any)=>{map[r.id]=r.name});if(!cancelled)setClubNames(map);}await loadBids();};load();return()=>{cancelled=true};},[leagueId,teamId,competitionId,budget]);

  useEffect(()=>{const channel=supabase.channel(`waiver-budget-${teamId}`).on('postgres_changes',{event:'UPDATE',schema:'public',table:'teams',filter:`id=eq.${teamId}`},(payload)=>{const next=Number((payload.new as any)?.remaining_waiver_budget);if(Number.isFinite(next))setLiveBudget(next);}).subscribe();return()=>{supabase.removeChannel(channel);};},[teamId]);

  const clubOf=(p:any)=>clubNames[p?.team_id||p?.real_team]||p?.realTeam||p?.team_name||p?.club||p?.player_team||'Unknown Club';
  const myClubs=useMemo(()=>Array.from(new Set(myTeam.map(clubOf).filter(Boolean))).sort(),[myTeam,clubNames]);
  const availableClubs=useMemo(()=>Array.from(new Set(unsoldPlayers.map(clubOf).filter(Boolean))).sort(),[unsoldPlayers,clubNames]);
  const filteredTeam=useMemo(()=>myTeam.filter(p=>(p.player_name||'').toLowerCase().includes(teamSearch.toLowerCase())&&(teamPos===''||p.player_role===teamPos)&&(teamClub===''||clubOf(p)===teamClub)),[myTeam,teamSearch,teamPos,teamClub,clubNames]);
  const filteredUnsold=useMemo(()=>unsoldPlayers.filter(p=>(p.name||'').toLowerCase().includes(unsoldSearch.toLowerCase())&&(unsoldPos===''||p.position===unsoldPos)&&(unsoldClub===''||clubOf(p)===unsoldClub)),[unsoldPlayers,unsoldSearch,unsoldPos,unsoldClub,clubNames]);
  const claimsThisWeek=useMemo(()=>{const start=utcWeekStart();return bids.filter(b=>new Date(b.created_at).getTime()>=start).length;},[bids]);

  const handleBid=async()=>{if(!waiversEnabled)return alert('Waivers are disabled in this league.');if(!dropPlayer||!addPlayer)return alert('Choose one player to drop and one player to add.');if(bidAmount<=0)return alert('Enter a waiver bid greater than 0.');if(bidAmount>liveBudget)return alert('This bid is higher than your remaining waiver budget.');if(weeklyLimit>0&&claimsThisWeek>=weeklyLimit)return alert(`Weekly waiver limit reached: ${weeklyLimit} claims.`);if((dropPlayer.player_id||dropPlayer.id)===addPlayer.id)return alert('You cannot drop and add the same player.');const res=await submitWaiverBidToDb(leagueId,teamId,addPlayer.id,dropPlayer.player_id||dropPlayer.id,bidAmount);if(!res.error){setDropPlayer(null);setAddPlayer(null);setBidAmount(0);await loadBids();alert('Waiver claim submitted.');}else alert(res.error.message||'Failed to place waiver claim.');};

  if(!waiversEnabled)return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">Waivers are disabled by the commissioner for this league.</div>;

  return <div className="space-y-6">
    <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex items-center gap-2 text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]"><Shuffle className="h-4 w-4"/>Waiver Center</div><h3 className="mt-2 text-white av-card-title">Replace a player using your waiver budget.</h3><p className="mt-1 text-[var(--text-secondary)] text-[13px] leading-6">Choose who leaves, choose a replacement, then submit a blind bid. This week: {claimsThisWeek}/{weeklyLimit===0?'∞':weeklyLimit} claims.</p></div><div className="flex items-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-3"><Wallet className="h-4 w-4 text-[var(--accent)]"/><div><div className="text-[11px] font-bold normal-case text-[var(--text-muted)]">Waiver budget</div><div className="text-lg font-bold text-white">{liveBudget} CR</div></div></div></div></section>
    <div className="grid gap-6 xl:grid-cols-[1fr_1fr_320px]">
      <PlayerPanel title="1. Choose player to drop" description="This player leaves your squad if the claim wins." search={teamSearch} setSearch={setTeamSearch} position={teamPos} setPosition={setTeamPos} club={teamClub} setClub={setTeamClub} clubs={myClubs} positions={posOptions}>{filteredTeam.map(p=><button key={p.id} onClick={()=>setDropPlayer(p)} className={`w-full border p-3 text-left ${dropPlayer?.id===p.id?'border-amber-400 bg-amber-400/10':'border-[var(--border)] bg-[var(--secondary-surface)]'}`}><div className="flex items-center justify-between"><div><div className="text-sm font-bold text-white">{p.player_name}</div><div className="mt-1 text-[11px] normal-case text-[var(--text-muted)]">{clubOf(p)} · {p.player_role}</div></div>{dropPlayer?.id===p.id&&<Trash2 className="h-4 w-4 text-amber-400"/>}</div></button>)}{!filteredTeam.length&&<Empty text="No squad players match these filters."/>}</PlayerPanel>
      <PlayerPanel title="2. Choose replacement" description="Filter by club first, then position or player name." search={unsoldSearch} setSearch={setUnsoldSearch} position={unsoldPos} setPosition={setUnsoldPos} club={unsoldClub} setClub={setUnsoldClub} clubs={availableClubs} positions={posOptions}>{filteredUnsold.map(p=><button key={p.id} onClick={()=>setAddPlayer(p)} className={`w-full border p-3 text-left ${addPlayer?.id===p.id?'border-emerald-400 bg-emerald-400/10':'border-[var(--border)] bg-[var(--secondary-surface)]'}`}><div className="flex items-center justify-between"><div><div className="text-sm font-bold text-white">{p.name}</div><div className="mt-1 text-[11px] normal-case text-[var(--text-muted)]">{clubOf(p)} · {p.position}</div></div>{addPlayer?.id===p.id&&<UserPlus className="h-4 w-4 text-emerald-400"/>}</div></button>)}{!filteredUnsold.length&&<Empty text="No available players match these filters."/>}</PlayerPanel>
      <aside className="space-y-4"><section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-[11px] font-bold normal-case text-[var(--accent)]">3. Confirm claim</div><div className="mt-4 space-y-3"><Selection label="Drop" value={dropPlayer?.player_name||'Choose from your squad'} tone="amber"/><div className="flex justify-center"><ArrowRight className="h-4 w-4 text-[var(--text-muted)]"/></div><Selection label="Add" value={addPlayer?.name||'Choose an available player'} tone="emerald"/><label className="block"><span className="mb-2 block text-[11px] font-bold normal-case text-[var(--text-muted)]">Blind bid (CR)</span><input type="number" min="1" max={liveBudget} value={bidAmount||''} onChange={e=>setBidAmount(Number(e.target.value))} className="min-h-[44px] w-full border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-sm font-bold text-white focus:border-[#29d39c]"/></label><button onClick={handleBid} disabled={weeklyLimit>0&&claimsThisWeek>=weeklyLimit} className="min-h-[44px] w-full bg-[var(--accent)] px-4 text-[11px] normal-case disabled:opacity-35 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">Submit Waiver Claim</button></div></section><section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="flex items-center justify-between"><div className="text-[11px] font-bold normal-case text-white">Your Waiver History</div><span className="text-[11px] font-bold text-[var(--text-muted)]">{bids.length} claims</span></div><div className="mt-4 max-h-[320px] space-y-2 overflow-y-auto">{bids.map(b=><div key={b.id} className="border border-[var(--border)] bg-[var(--secondary-surface)] p-3"><div className="flex justify-between gap-3"><div><div className="text-xs font-bold text-white">{b.football_players_drop?.name||'Player'} → {b.football_players_add?.name||'Player'}</div><div className="mt-1 text-[11px] normal-case text-[var(--text-muted)]">{new Date(b.created_at).toLocaleDateString()} · {b.status}</div></div><div className="text-xs font-bold text-[var(--accent)]">{b.bid_amount} CR</div></div></div>)}{!bids.length&&<Empty text="You have not submitted a waiver claim yet."/>}</div></section></aside>
    </div>
  </div>;
};

const PlayerPanel=({title,description,search,setSearch,position,setPosition,club,setClub,clubs,positions,children}:any)=><section className="border border-[var(--border)] bg-[var(--main-surface)] p-4 sm:p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><h4 className="text-white av-card-title">{title}</h4><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">{description}</p><div className="mt-4 space-y-2"><select value={club} onChange={e=>setClub(e.target.value)} className="min-h-[42px] w-full border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-xs font-bold text-white focus:border-[#29d39c]"><option value="">All Clubs</option>{clubs.map((x:string)=><option key={x}>{x}</option>)}</select><div className="grid grid-cols-[1fr_auto] gap-2"><label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search player..." className="min-h-[42px] w-full border border-[var(--border)] bg-[var(--secondary-surface)] pl-9 pr-3 text-xs text-white focus:border-[#29d39c]"/></label><select value={position} onChange={e=>setPosition(e.target.value)} className="border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-xs font-bold text-white focus:border-[#29d39c]">{positions.map((x:string)=><option key={x} value={x==='All'?'':x}>{x}</option>)}</select></div></div><div className="mt-4 max-h-[430px] space-y-2 overflow-y-auto">{children}</div></section>;
const Selection=({label,value,tone}:{label:string;value:string;tone:'amber'|'emerald'})=><div className={`border p-3 ${tone==='amber'?'border-amber-500/25 bg-amber-500/[0.08]':'border-emerald-500/25 bg-emerald-500/[0.08]'}`}><div className="text-[11px] font-bold normal-case text-[var(--text-muted)]">{label}</div><div className="mt-1 text-sm font-bold text-white">{value}</div></div>;
const Empty=({text}:{text:string})=><div className="border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">{text}</div>;
