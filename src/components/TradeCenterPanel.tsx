import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeftRight, Clock3, Send } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  DbTeam,
  DetailedSquadMember,
  JoinedTeamWithManager,
  fetchSquadMembersWithDetailsFromDb,
  fetchTeamsWithManagersFromDb,
  fetchUserTeamInLeagueFromDb,
} from '../lib/db';

type TradeStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
type TradeOffer = { id:string; league_id:string; from_team_id:string; to_team_id:string; offered_player_id:string; requested_player_id:string; offered_player_name:string; requested_player_name:string; status:TradeStatus; created_at:string; responded_at:string|null };
interface TradeCenterPanelProps { leagueId:string; user:SupabaseUser|null; enabled:boolean; }

const startOfWeek = () => {
  const now = new Date();
  const day = now.getUTCDay();
  const diff = day === 0 ? 6 : day - 1;
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diff);
};

export const TradeCenterPanel: React.FC<TradeCenterPanelProps> = ({ leagueId, user, enabled }) => {
  const [teams,setTeams]=useState<JoinedTeamWithManager[]>([]);
  const [myTeam,setMyTeam]=useState<DbTeam|null>(null);
  const [mySquad,setMySquad]=useState<DetailedSquadMember[]>([]);
  const [targetTeamId,setTargetTeamId]=useState('');
  const [targetSquad,setTargetSquad]=useState<DetailedSquadMember[]>([]);
  const [clubNames,setClubNames]=useState<Record<string,string>>({});
  const [sendPlayerId,setSendPlayerId]=useState('');
  const [requestPlayerId,setRequestPlayerId]=useState('');
  const [sendClub,setSendClub]=useState('');
  const [requestClub,setRequestClub]=useState('');
  const [offers,setOffers]=useState<TradeOffer[]>([]);
  const [loading,setLoading]=useState(true);
  const [submitting,setSubmitting]=useState(false);
  const [message,setMessage]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);

  const resolveClubs = useCallback(async (players: DetailedSquadMember[]) => {
    const ids=Array.from(new Set(players.map(p=>p.real_team).filter((v):v is string=>Boolean(v))));
    if(!ids.length) return;
    const {data}=await supabase.from('football_teams').select('id,name').in('id',ids);
    setClubNames(prev=>{const next={...prev};(data||[]).forEach((r:any)=>{next[r.id]=r.name});return next;});
  },[]);

  const load=useCallback(async()=>{
    if(!user?.id){setLoading(false);return;}
    setLoading(true);
    try{
      const [allTeams,own]=await Promise.all([fetchTeamsWithManagersFromDb(leagueId),fetchUserTeamInLeagueFromDb(leagueId,user.id)]);
      const ownSquad=own?await fetchSquadMembersWithDetailsFromDb(own.id):[];
      setTeams(allTeams);setMyTeam(own);setMySquad(ownSquad);await resolveClubs(ownSquad);
      const {data,error:offersError}=await supabase.from('trade_offers').select('*').eq('league_id',leagueId).order('created_at',{ascending:false});
      if(offersError) throw offersError;
      setOffers((data||[]) as TradeOffer[]);
    }catch(e:any){setError(e?.message||'Failed to load trades.');}finally{setLoading(false);}
  },[leagueId,user?.id,resolveClubs]);

  useEffect(()=>{load();},[load]);
  useEffect(()=>{const channel=supabase.channel(`trade-offers-${leagueId}`).on('postgres_changes',{event:'*',schema:'public',table:'trade_offers',filter:`league_id=eq.${leagueId}`},()=>load()).subscribe();return()=>{supabase.removeChannel(channel);};},[leagueId,load]);

  const clubOf=(p:any)=>clubNames[p?.real_team]||p?.realTeam||p?.team_name||p?.club||'Unknown Club';
  const otherTeams=useMemo(()=>teams.filter(t=>t.id!==myTeam?.id),[teams,myTeam?.id]);
  const teamMap=useMemo(()=>new Map(teams.map(t=>[t.id,t])),[teams]);
  const pendingIncoming=useMemo(()=>offers.filter(o=>o.status==='PENDING'&&o.to_team_id===myTeam?.id),[offers,myTeam?.id]);
  const pendingOutgoing=useMemo(()=>offers.filter(o=>o.status==='PENDING'&&o.from_team_id===myTeam?.id),[offers,myTeam?.id]);
  const history=useMemo(()=>offers.filter(o=>o.status!=='PENDING'&&(o.from_team_id===myTeam?.id||o.to_team_id===myTeam?.id)),[offers,myTeam?.id]);
  const acceptedThisWeek=useMemo(()=>{const start=startOfWeek();return offers.filter(o=>o.status==='ACCEPTED'&&(o.from_team_id===myTeam?.id||o.to_team_id===myTeam?.id)&&new Date(o.responded_at||o.created_at).getTime()>=start).length;},[offers,myTeam?.id]);
  const sendClubs=useMemo(()=>Array.from(new Set(mySquad.map(clubOf))).filter(Boolean).sort(),[mySquad,clubNames]);
  const requestClubs=useMemo(()=>Array.from(new Set(targetSquad.map(clubOf))).filter(Boolean).sort(),[targetSquad,clubNames]);
  const filteredMySquad=useMemo(()=>mySquad.filter(p=>!sendClub||clubOf(p)===sendClub),[mySquad,sendClub,clubNames]);
  const filteredTargetSquad=useMemo(()=>targetSquad.filter(p=>!requestClub||clubOf(p)===requestClub),[targetSquad,requestClub,clubNames]);

  const handleTargetChange=async(teamId:string)=>{setTargetTeamId(teamId);setRequestPlayerId('');setRequestClub('');const members=teamId?await fetchSquadMembersWithDetailsFromDb(teamId):[];setTargetSquad(members);await resolveClubs(members);};
  const proposeTrade=async()=>{setError(null);setMessage(null);if(!enabled)return setError('Trades are disabled in this league.');if(!myTeam)return setError('Your team could not be found.');if(!targetTeamId||!sendPlayerId||!requestPlayerId)return setError('Choose a team and both players.');if(acceptedThisWeek>=3)return setError('Weekly trade limit reached: 3 accepted trades.');const offered=mySquad.find(p=>p.player_id===sendPlayerId);const requested=targetSquad.find(p=>p.player_id===requestPlayerId);if(!offered||!requested)return setError('One of the selected players is no longer available.');setSubmitting(true);const {error:insertError}=await supabase.from('trade_offers').insert({league_id:leagueId,from_team_id:myTeam.id,to_team_id:targetTeamId,offered_player_id:offered.player_id,requested_player_id:requested.player_id,offered_player_name:offered.player_name,requested_player_name:requested.player_name});setSubmitting(false);if(insertError)return setError(insertError.message);setMessage('Trade offer sent.');setTargetTeamId('');setTargetSquad([]);setSendPlayerId('');setRequestPlayerId('');setSendClub('');setRequestClub('');await load();};
  const respond=async(tradeId:string,action:'ACCEPT'|'REJECT'|'CANCEL')=>{setError(null);setMessage(null);const {error:rpcError}=await supabase.rpc('respond_trade_offer',{p_trade_id:tradeId,p_action:action});if(rpcError)return setError(rpcError.message);setMessage(action==='ACCEPT'?'Trade accepted and squads updated.':action==='REJECT'?'Trade rejected.':'Trade cancelled.');await load();};

  if(!enabled)return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">Trades are disabled for this league.</div>;
  if(!user)return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">Sign in to use the Trade Center.</div>;
  if(loading)return <div className="h-48 animate-pulse border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]"/>;

  return <div className="space-y-6">
    <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Trade Center</div><h3 className="mt-1 text-white av-card-title">Swap one player for one player.</h3><p className="mt-2 text-[var(--text-secondary)] text-[13px] leading-6">The weekly quota resets every Monday. Trade records shown here are only the ones involving your team.</p></div><span className="w-fit border border-[var(--border)] bg-[var(--secondary-surface)] px-3 py-2 text-[11px] font-bold normal-case text-[var(--text-muted)]">{acceptedThisWeek}/3 this week</span></div></section>
    {(message||error)&&<div className={`border p-3 text-sm ${error?'border-red-500/30 bg-red-500/10 text-red-300':'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'}`}>{error||message}</div>}
    <div className="grid gap-6 xl:grid-cols-[1.1fr_.9fr]">
      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Create offer</div><div className="mt-5 grid gap-4">
        <Field label="1. Trade with"><select value={targetTeamId} onChange={e=>handleTargetChange(e.target.value)} className="input-select focus:border-[#29d39c]"><option value="">Select manager/team</option>{otherTeams.map(t=><option key={t.id} value={t.id}>{t.team_name}</option>)}</select></Field>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="2. Your player's club"><select value={sendClub} onChange={e=>{setSendClub(e.target.value);setSendPlayerId('')}} className="input-select focus:border-[#29d39c]"><option value="">All Clubs</option>{sendClubs.map(c=><option key={c}>{c}</option>)}</select></Field><Field label="3. Opponent player's club"><select value={requestClub} onChange={e=>{setRequestClub(e.target.value);setRequestPlayerId('')}} disabled={!targetTeamId} className="input-select disabled:opacity-40 focus:border-[#29d39c]"><option value="">All Clubs</option>{requestClubs.map(c=><option key={c}>{c}</option>)}</select></Field></div>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="4. You send"><select value={sendPlayerId} onChange={e=>setSendPlayerId(e.target.value)} className="input-select focus:border-[#29d39c]"><option value="">Select your player</option>{filteredMySquad.map(p=><option key={p.player_id} value={p.player_id}>{p.player_name} · {clubOf(p)}</option>)}</select></Field><Field label="5. You request"><select value={requestPlayerId} onChange={e=>setRequestPlayerId(e.target.value)} disabled={!targetTeamId} className="input-select disabled:opacity-40 focus:border-[#29d39c]"><option value="">Select requested player</option>{filteredTargetSquad.map(p=><option key={p.player_id} value={p.player_id}>{p.player_name} · {clubOf(p)}</option>)}</select></Field></div>
        <button onClick={proposeTrade} disabled={submitting||!targetTeamId||!sendPlayerId||!requestPlayerId||acceptedThisWeek>=3} className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[var(--accent)] px-4 text-[11px] normal-case disabled:opacity-35 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"><Send className="h-4 w-4"/>{submitting?'Sending...':'Send Trade Offer'}</button>
      </div></section>
      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Pending</div><h3 className="mt-1 text-white av-card-title">Incoming & outgoing</h3><div className="mt-4 space-y-3">{pendingIncoming.map(o=><TradeCard key={o.id} offer={o} direction="incoming" otherTeam={teamMap.get(o.from_team_id)?.team_name||'Manager'} onAccept={()=>respond(o.id,'ACCEPT')} onReject={()=>respond(o.id,'REJECT')}/>)}{pendingOutgoing.map(o=><TradeCard key={o.id} offer={o} direction="outgoing" otherTeam={teamMap.get(o.to_team_id)?.team_name||'Manager'} onCancel={()=>respond(o.id,'CANCEL')}/>)}{!pendingIncoming.length&&!pendingOutgoing.length&&<div className="border border-dashed border-[var(--border)] p-4 text-sm text-[var(--text-muted)]">No pending trade offers.</div>}</div></section>
    </div>
    <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="flex items-center justify-between"><div><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Private</div><h3 className="mt-1 text-white av-card-title">Your Trade History</h3></div><Clock3 className="h-5 w-5 text-[var(--accent)]"/></div><div className="mt-4 space-y-2">{history.map(o=>{const outgoing=o.from_team_id===myTeam?.id;const other=teamMap.get(outgoing?o.to_team_id:o.from_team_id)?.team_name||'Manager';return <div key={o.id} className="grid gap-2 border border-[var(--border)] p-4 sm:grid-cols-[1fr_auto] sm:items-center"><div><div className="text-sm font-bold text-white">{o.offered_player_name} ↔ {o.requested_player_name}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{outgoing?'With':'From'} {other} · {new Date(o.created_at).toLocaleString()}</div></div><span className="text-[11px] font-bold normal-case text-[var(--accent)]">{o.status}</span></div>})}{!history.length&&<div className="border border-dashed border-[var(--border)] p-4 text-sm text-[var(--text-muted)]">No completed trades yet.</div>}</div></section>
  </div>;
};

const Field=({label,children}:{label:string;children:React.ReactNode})=><label className="block"><span className="mb-2 block text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">{label}</span>{children}</label>;
const TradeCard=({offer,direction,otherTeam,onAccept,onReject,onCancel}:{offer:TradeOffer;direction:'incoming'|'outgoing';otherTeam:string;onAccept?:()=>void;onReject?:()=>void;onCancel?:()=>void})=><div className="border border-[var(--border)] p-3"><div className="text-xs font-bold text-white">{offer.offered_player_name} ↔ {offer.requested_player_name}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{direction==='incoming'?'From':'To'} {otherTeam}</div><div className="mt-3 flex gap-2">{onAccept&&<button onClick={onAccept} className="bg-[var(--accent)] px-3 py-2 text-[11px] normal-case transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">Accept</button>}{onReject&&<button onClick={onReject} className="border border-[var(--border)] px-3 py-2 text-[11px] font-bold normal-case text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Reject</button>}{onCancel&&<button onClick={onCancel} className="border border-[var(--border)] px-3 py-2 text-[11px] font-bold normal-case text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Cancel</button>}</div></div>;
