import React, { useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, Trophy, Users, Wallet } from 'lucide-react';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import { DbLeague, fetchLeagueByIdFromDb, fetchTeamsWithManagersFromDb } from '../lib/db';

interface AuctionSummaryProps { activeLeague:League|DbLeague; user:SupabaseUser|null; profile:Profile|null; setCurrentTab:(tab:string)=>void; }

type Tx={id:string;player:string;club:string;team:string;price:number;at:string};

export const AuctionSummary:React.FC<AuctionSummaryProps>=({activeLeague,setCurrentTab})=>{
  const leagueId=activeLeague.id;
  const [loading,setLoading]=useState(true);
  const [transactions,setTransactions]=useState<Tx[]>([]);
  const [teamCount,setTeamCount]=useState(0);
  const [poolCount,setPoolCount]=useState(0);
  const [processedUnsold,setProcessedUnsold]=useState(0);
  const [error,setError]=useState<string|null>(null);

  useEffect(()=>{let cancelled=false;const load=async()=>{setLoading(true);setError(null);try{
    const [league,teams,poolRes,squadRes,unsoldRes]=await Promise.all([
      fetchLeagueByIdFromDb(leagueId),
      fetchTeamsWithManagersFromDb(leagueId),
      supabase.from('league_player_pool').select('player_id',{count:'exact',head:true}).eq('league_id',leagueId),
      supabase.from('squad_members').select('id,team_id,player_id,acquired_price,acquired_at').eq('league_id',leagueId).order('acquired_at',{ascending:false}),
      supabase.from('auction_player_results').select('id',{count:'exact',head:true}).eq('league_id',leagueId).eq('status','UNSOLD'),
    ]);
    if(cancelled)return;
    setTeamCount(teams.length);setPoolCount(poolRes.count||0);setProcessedUnsold(unsoldRes.count||0);
    const squad=squadRes.data||[];const playerIds=Array.from(new Set(squad.map((s:any)=>s.player_id)));const teamIds=Array.from(new Set(squad.map((s:any)=>s.team_id)));
    const [{data:players},{data:teamRows}]=await Promise.all([
      playerIds.length?supabase.from('football_players').select('id,name,team_id').in('id',playerIds):Promise.resolve({data:[] as any[]} as any),
      teamIds.length?supabase.from('teams').select('id,team_name').in('id',teamIds):Promise.resolve({data:[] as any[]} as any),
    ]);
    const realTeamIds=Array.from(new Set((players||[]).map((p:any)=>p.team_id).filter(Boolean)));
    const {data:clubs}=realTeamIds.length?await supabase.from('football_teams').select('id,name').in('id',realTeamIds):{data:[] as any[]};
    const pMap=new Map((players||[]).map((p:any)=>[p.id,p]));const tMap=new Map((teamRows||[]).map((t:any)=>[t.id,t.team_name]));const cMap=new Map((clubs||[]).map((c:any)=>[c.id,c.name]));
    const rows=squad.map((s:any)=>{const p:any=pMap.get(s.player_id);return{id:s.id,player:p?.name||'Unknown Player',club:cMap.get(p?.team_id)||'Unknown Club',team:tMap.get(s.team_id)||'Unknown Team',price:Number(s.acquired_price||0),at:s.acquired_at||''}});
    setTransactions(rows);
    if(league?.sport!=='FOOTBALL'&&rows.length===0)setError('This summary currently has no synced player data for this sport.');
  }catch(e:any){if(!cancelled)setError(e?.message||'Could not load auction summary.');}finally{if(!cancelled)setLoading(false);}};load();return()=>{cancelled=true};},[leagueId]);

  const totalSpent=useMemo(()=>Math.round(transactions.reduce((s,t)=>s+t.price,0)*10)/10,[transactions]);
  const highest=useMemo(()=>transactions.length?[...transactions].sort((a,b)=>b.price-a.price)[0]:null,[transactions]);
  const unsold=Math.max(0,processedUnsold);

  if(loading)return <div className="mx-auto max-w-6xl p-8 text-sm text-[var(--text-muted)]">Loading auction summary…</div>;
  return <div className="mx-auto max-w-6xl space-y-5 pb-12">
    <button onClick={()=>setCurrentTab('auction-league')} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[var(--text-muted)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4"/>Back to league</button>
    <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-6"><div className="text-[11px] font-bold normal-case text-[var(--accent)]">Auction record</div><h1 className="mt-1 text-white av-page-title">{(activeLeague as any).name} Summary</h1><p className="mt-2 text-[var(--text-secondary)] text-[13px] leading-6">Built directly from the saved league player pool, squad purchases and auction results.</p></section>
    {error&&<div className="border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Stat icon={<Users className="h-4 w-4"/>} label="Teams" value={String(teamCount)}/><Stat icon={<Trophy className="h-4 w-4"/>} label="Sold" value={String(transactions.length)}/><Stat icon={<Users className="h-4 w-4"/>} label="Unsold processed" value={String(unsold)}/><Stat icon={<Wallet className="h-4 w-4"/>} label="Total spent" value={`${totalSpent} CR`}/></div>
    <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="grid gap-4 sm:grid-cols-2"><div><div className="text-[11px] font-bold normal-case text-[var(--text-muted)]">Configured pool</div><div className="mt-1 text-xl font-bold text-white">{poolCount} players</div></div><div><div className="text-[11px] font-bold normal-case text-[var(--text-muted)]">Highest purchase</div><div className="mt-1 text-xl font-bold text-white">{highest?`${highest.player} · ${highest.price} CR`:'—'}</div></div></div></section>
    <section className="border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="border-b border-[var(--border)] px-4 py-3 text-[11px] font-bold normal-case text-white">Purchases</div><div className="divide-y divide-[var(--border)]">{transactions.map(t=><div key={t.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_1fr_auto] sm:items-center"><div><div className="text-sm font-bold text-white">{t.player}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{t.club}</div></div><div className="text-xs text-[var(--text-secondary)]">{t.team}</div><div className="text-sm font-bold text-[var(--accent)]">{t.price} CR</div></div>)}{!transactions.length&&<div className="p-6 text-sm text-[var(--text-muted)]">No purchases recorded yet.</div>}</div></section>
  </div>;
};

const Stat=({icon,label,value}:{icon:React.ReactNode;label:string;value:string})=><div className="border border-[var(--border)] bg-[var(--main-surface)] p-4 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="flex items-center gap-2 text-[11px] font-bold normal-case text-[var(--text-muted)]">{icon}{label}</div><div className="mt-2 text-xl font-bold text-white">{value}</div></div>;
