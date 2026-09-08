import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Gamepad2, Trophy, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Sport = 'CRICKET' | 'BGMI' | 'FREE_FIRE';
type MatchRow = Record<string, any> & { id: string };
type StatRow = Record<string, any> & { match_id: string; player_id: string; total_match_points: number; breakdown?: Record<string, any> };
type CreditRow = { match_id:string; player_id:string; team_id:string; manager_id:string; leadership_role:string; multiplier:number; base_points:number; credited_points:number };

type Props = { leagueId: string; sport: Sport; mode?: string };

const cfg: Record<Sport,{matches:string;stats:string;title:string}> = {
  CRICKET:{matches:'cricket_matches',stats:'cricket_player_stats',title:'Cricket'},
  BGMI:{matches:'bgmi_matches',stats:'bgmi_player_stats',title:'BGMI'},
  FREE_FIRE:{matches:'free_fire_matches',stats:'free_fire_player_stats',title:'Free Fire'},
};

const nice = (key:string) => key.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const fmt = (n:any) => Math.round(Number(n||0)*100)/100;

export const UniversalPerformanceExplorer: React.FC<Props> = ({ leagueId, sport, mode }) => {
  const [matches,setMatches]=useState<MatchRow[]>([]);
  const [stats,setStats]=useState<StatRow[]>([]);
  const [credits,setCredits]=useState<CreditRow[]>([]);
  const [playerNames,setPlayerNames]=useState<Record<string,{name:string;role?:string;real_team?:string}>>({});
  const [teamNames,setTeamNames]=useState<Record<string,string>>({});
  const [managerNames,setManagerNames]=useState<Record<string,string>>({});
  const [selectedPlayer,setSelectedPlayer]=useState<string|null>(null);
  const [selectedMatch,setSelectedMatch]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');

  useEffect(()=>{
    let cancelled=false;
    const load=async()=>{
      setLoading(true);setError('');
      try{
        const c=cfg[sport];
        const [mRes,sRes,cRes,tRes]=await Promise.all([
          supabase.from(c.matches).select('*').eq('league_id',leagueId).order('match_date',{ascending:true}),
          supabase.from(c.stats).select('*').eq('league_id',leagueId),
          supabase.from('sport_match_credits').select('match_id,player_id,team_id,manager_id,leadership_role,multiplier,base_points,credited_points').eq('league_id',leagueId).eq('sport',sport),
          supabase.from('teams').select('id,team_name,manager_id').eq('league_id',leagueId),
        ]);
        if(cancelled)return;
        if(mRes.error) throw mRes.error;
        if(sRes.error) throw sRes.error;
        setMatches((mRes.data||[]) as MatchRow[]);
        setStats((sRes.data||[]) as StatRow[]);
        setCredits((cRes.data||[]) as CreditRow[]);

        const ids=Array.from(new Set((sRes.data||[]).map((r:any)=>r.player_id).filter(Boolean)));
        const nameMap:Record<string,{name:string;role?:string;real_team?:string}>={};
        if(ids.length){
          const {data:sp}=await supabase.from('sport_players').select('id,name,role,real_team').eq('sport',sport).in('id',ids);
          (sp||[]).forEach((p:any)=>{nameMap[p.id]={name:p.name,role:p.role,real_team:p.real_team};});
          const missing=ids.filter(id=>!nameMap[id]);
          if(missing.length){
            const {data:fp}=await supabase.from('football_players').select('id,name,position,team_id').in('id',missing);
            (fp||[]).forEach((p:any)=>{nameMap[p.id]={name:p.name,role:p.position,real_team:p.team_id};});
          }
        }
        setPlayerNames(nameMap);

        const teamMap:Record<string,string>={};
        const managerIds=Array.from(new Set((tRes.data||[]).map((t:any)=>t.manager_id).filter(Boolean)));
        (tRes.data||[]).forEach((t:any)=>{teamMap[t.id]=t.team_name;});
        setTeamNames(teamMap);
        if(managerIds.length){
          const {data:profiles}=await supabase.from('profiles').select('id,username,full_name').in('id',managerIds);
          const mm:Record<string,string>={};
          (profiles||[]).forEach((p:any)=>{mm[p.id]=p.username||p.full_name||`user_${String(p.id).slice(0,6)}`;});
          setManagerNames(mm);
        } else setManagerNames({});
      }catch(e:any){if(!cancelled)setError(e?.message||'Failed to load performance records.');}
      finally{if(!cancelled)setLoading(false);}
    };
    load();return()=>{cancelled=true};
  },[leagueId,sport]);

  const matchMap=useMemo(()=>new Map(matches.map(m=>[String(m.id),m])),[matches]);
  const creditMap=useMemo(()=>new Map(credits.map(c=>[`${c.match_id}:${c.player_id}`,c])),[credits]);
  const playerRows=useMemo(()=>{
    const grouped=new Map<string,{player_id:string;matches:number;raw:number;credited:number}>();
    stats.forEach(s=>{
      const row=grouped.get(s.player_id)||{player_id:s.player_id,matches:0,raw:0,credited:0};
      row.matches++;
      row.raw+=Number(s.total_match_points||0);
      const cr=creditMap.get(`${String(s.match_id)}:${s.player_id}`);
      row.credited+=Number(cr?.credited_points ?? s.total_match_points ?? 0);
      grouped.set(s.player_id,row);
    });
    return [...grouped.values()].sort((a,b)=>b.credited-a.credited);
  },[stats,creditMap]);

  const selectedPlayerStats=useMemo(()=>selectedPlayer?stats.filter(s=>s.player_id===selectedPlayer).sort((a,b)=>new Date(matchMap.get(String(b.match_id))?.match_date||0).getTime()-new Date(matchMap.get(String(a.match_id))?.match_date||0).getTime()):[],[selectedPlayer,stats,matchMap]);
  const selectedMatchStats=useMemo(()=>selectedMatch?stats.filter(s=>String(s.match_id)===selectedMatch).sort((a,b)=>Number(creditMap.get(`${selectedMatch}:${b.player_id}`)?.credited_points||b.total_match_points||0)-Number(creditMap.get(`${selectedMatch}:${a.player_id}`)?.credited_points||a.total_match_points||0)):[],[selectedMatch,stats,creditMap]);

  const matchLabel=(m?:MatchRow)=>{
    if(!m)return 'Match';
    if(sport==='CRICKET') return `GW ${m.gameweek ?? '-'} · ${m.opponent || 'Match'}`;
    return `Match ${m.match_number ?? '-'}${m.map_name?` · ${m.map_name}`:''}`;
  };

  const owner=(matchId:string,playerId:string)=>{
    const c=creditMap.get(`${matchId}:${playerId}`);
    if(!c)return {team:'Unassigned',manager:'—',role:'NONE',multiplier:1,base:0,credited:0};
    return {team:teamNames[c.team_id]||'Team',manager:managerNames[c.manager_id]||'manager',role:c.leadership_role||'NONE',multiplier:Number(c.multiplier||1),base:Number(c.base_points||0),credited:Number(c.credited_points||0)};
  };

  const statSummary=(s:StatRow)=>{
    if(sport==='CRICKET') return [ ['Runs',s.runs],['Wickets',s.wickets],['Catches',s.catches],['Balls',s.balls_faced],['Dots',s.dot_balls] ];
    if(sport==='BGMI') return [['Kills',s.kills],['Assists',s.assists],['Damage',s.damage],['Placement',s.placement],['Survival',s.survival_minutes]];
    return [['Kills',s.kills],['Assists',s.assists],['Damage',s.damage],['Placement',s.placement],['MVP',s.is_mvp?'Yes':'No']];
  };

  const Breakdown=({s}:{s:StatRow})=>{
    const entries=Object.entries(s.breakdown||{}).filter(([k,v])=>!['total_match_points','final_match_points'].includes(k)&&typeof v!=='object');
    return <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{entries.map(([k,v])=><div key={k} className="border border-[var(--border)] bg-[var(--secondary-surface)] p-3"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">{nice(k)}</div><div className="mt-1 text-sm font-bold text-white">{typeof v==='number'?fmt(v):String(v)}</div></div>)}</div>;
  };

  if(loading)return <div className="h-48 animate-pulse border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]"/>;
  if(error)return <div className="border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>;

  if(selectedPlayer){
    const info=playerNames[selectedPlayer];
    const total=playerRows.find(r=>r.player_id===selectedPlayer);
    return <section className="space-y-4 border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
      <button onClick={()=>setSelectedPlayer(null)} className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text-muted)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4"/>All players</button>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">Player record · {cfg[sport].title}</div><h2 className="mt-1 text-white av-card-title">{info?.name||'Player'}</h2><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">{info?.role||'Player'}{info?.real_team?` · ${info.real_team}`:''} · {total?.matches||0} recorded matches</p></div><div className="text-right"><div className="text-[11px] font-bold normal-case text-[var(--text-muted)]">Credited to managers</div><div className="mt-1 text-2xl font-bold text-[var(--accent)]">{fmt(total?.credited)} pts</div></div></div>
      <div className="space-y-3">{selectedPlayerStats.map(s=>{const m=matchMap.get(String(s.match_id));const o=owner(String(s.match_id),s.player_id);return <button key={s.id||`${s.match_id}:${s.player_id}`} onClick={()=>{setSelectedMatch(String(s.match_id));setSelectedPlayer(null);}} className="w-full border border-[var(--border)] p-4 text-left hover:border-[var(--accent)]/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-sm font-bold text-white">{matchLabel(m)}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{m?.match_date?new Date(m.match_date).toLocaleString():''} · {o.team} · @{o.manager}{o.role!=='NONE'?` · ${o.role} ${o.multiplier}×`:''}</div></div><div className="text-right"><div className="text-xs text-[var(--text-muted)]">Raw {fmt(s.total_match_points)}</div><div className="text-lg font-bold text-[var(--accent)]">{fmt(o.credited||s.total_match_points)} pts</div></div></div></button>})}{!selectedPlayerStats.length&&<div className="p-4 text-sm text-[var(--text-muted)]">No match records for this player.</div>}</div>
    </section>;
  }

  if(selectedMatch){
    const m=matchMap.get(selectedMatch);
    return <section className="space-y-4 border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
      <button onClick={()=>setSelectedMatch(null)} className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text-muted)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4"/>All matches</button>
      <div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">Complete match breakdown · {cfg[sport].title}</div><h2 className="mt-1 text-white av-card-title">{matchLabel(m)}</h2><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">{m?.match_date?new Date(m.match_date).toLocaleString():''} · {m?.is_finalized?'Finalized':'Open'}</p></div>
      <div className="space-y-4">{selectedMatchStats.map(s=>{const info=playerNames[s.player_id];const o=owner(selectedMatch,s.player_id);return <div key={s.id||`${s.match_id}:${s.player_id}`} className="border border-[var(--border)] p-4"><button onClick={()=>{setSelectedPlayer(s.player_id);setSelectedMatch(null);}} className="flex w-full flex-col gap-2 text-left sm:flex-row sm:items-center sm:justify-between transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><div><div className="text-sm font-bold text-white">{info?.name||'Player'}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{o.team} · @{o.manager}{o.role!=='NONE'?` · ${o.role} ${o.multiplier}×`:''}</div></div><div className="text-right"><div className="text-xs text-[var(--text-muted)]">Base {fmt(o.base||s.total_match_points)}</div><div className="text-lg font-bold text-[var(--accent)]">{fmt(o.credited||s.total_match_points)} pts</div></div></button><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">{statSummary(s).map(([k,v])=><div key={String(k)} className="border border-[var(--border)] bg-[var(--secondary-surface)] p-2"><div className="text-[11px] font-bold normal-case text-[var(--text-muted)]">{k}</div><div className="mt-1 text-sm font-bold text-white">{String(v??0)}</div></div>)}</div><div className="mt-3"><Breakdown s={s}/></div></div>})}{!selectedMatchStats.length&&<div className="p-4 text-sm text-[var(--text-muted)]">No player stats are stored for this match yet.</div>}</div>
    </section>;
  }

  return <section className="space-y-5 border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="flex items-center gap-2 text-[11px] font-bold normal-case text-[var(--accent)]"><Trophy className="h-4 w-4"/>Performance records</div><h2 className="mt-1 text-white av-card-title">Players & match breakdowns</h2><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Works from the same league scoring records whether this squad was built by {mode==='DRAFT'?'draft':'auction'} or draft.</p></div><span className="border border-[var(--border)] px-3 py-2 text-[11px] font-bold normal-case text-[var(--text-muted)]">{cfg[sport].title}</span></div>
    <div className="grid gap-5 xl:grid-cols-2">
      <div><div className="mb-3 flex items-center gap-2 text-[11px] font-bold normal-case text-white"><UserRound className="h-4 w-4 text-[var(--accent)]"/>Player records</div><div className="max-h-[520px] divide-y divide-[var(--border)] overflow-y-auto border border-[var(--border)]">{playerRows.map(r=>{const info=playerNames[r.player_id];return <button key={r.player_id} onClick={()=>setSelectedPlayer(r.player_id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.025] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><div><div className="text-sm font-bold text-white">{info?.name||'Player'}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{r.matches} matches · raw {fmt(r.raw)} pts</div></div><span className="text-sm font-bold text-[var(--accent)]">{fmt(r.credited)} pts</span></button>})}{!playerRows.length&&<div className="p-6 text-sm text-[var(--text-muted)]">No player performance records yet.</div>}</div></div>
      <div><div className="mb-3 flex items-center gap-2 text-[11px] font-bold normal-case text-white"><Gamepad2 className="h-4 w-4 text-[var(--accent)]"/>Matches</div><div className="max-h-[520px] divide-y divide-[var(--border)] overflow-y-auto border border-[var(--border)]">{matches.map(m=>{const rows=stats.filter(s=>String(s.match_id)===String(m.id));const credited=rows.reduce((sum,s)=>sum+Number(creditMap.get(`${String(m.id)}:${s.player_id}`)?.credited_points??s.total_match_points??0),0);return <button key={m.id} onClick={()=>setSelectedMatch(String(m.id))} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.025] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><div><div className="text-sm font-bold text-white">{matchLabel(m)}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">{m.match_date?new Date(m.match_date).toLocaleString():''} · {rows.length} players</div></div><span className="text-sm font-bold text-[var(--accent)]">{fmt(credited)} pts</span></button>})}{!matches.length&&<div className="p-6 text-sm text-[var(--text-muted)]">No matches have been recorded yet.</div>}</div></div>
    </div>
  </section>;
};
