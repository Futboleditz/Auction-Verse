import React, { useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, ArrowLeftRight, Gavel, LayoutGrid, Shuffle, Trophy, Users } from 'lucide-react';
import { League } from '../types';
import { Profile } from '../lib/supabase';
import { DbTeam, JoinedTeamWithManager, fetchTeamsWithManagersFromDb, fetchUserTeamInLeagueFromDb } from '../lib/db';
import { WaiverBidding } from './WaiverBidding';
import { TradeCenterPanel } from './TradeCenterPanel';
import { AllTeamsSquadBoard } from './AllTeamsSquadBoard';
import { LeagueFantasyLeaderboard } from './LeagueFantasyLeaderboard';
import { FootballStandings } from './FootballStandings';
import { AuctionTeamRoster } from './AuctionTeamRoster';
import { AuctionAI } from './AuctionAI';

interface AuctionLeaguePageProps { activeLeague:League; user:SupabaseUser|null; profile:Profile|null; setCurrentTab:(tab:string)=>void; onBackToTournament:()=>void; }
type Tab='team'|'hub'|'leaderboard'|'compare';
type HubTab='waivers'|'trades';
type CompareMode='pair'|'all';

export const AuctionLeaguePage:React.FC<AuctionLeaguePageProps>=({activeLeague,user,profile,setCurrentTab,onBackToTournament})=>{
  const [tab,setTab]=useState<Tab>('team');
  const [hubTab,setHubTab]=useState<HubTab>(activeLeague.waiversEnabled===false?'trades':'waivers');
  const [compareMode,setCompareMode]=useState<CompareMode>('all');
  const [teams,setTeams]=useState<JoinedTeamWithManager[]>([]);
  const [myTeam,setMyTeam]=useState<DbTeam|null>(null);
  const [compareA,setCompareA]=useState('');
  const [compareB,setCompareB]=useState('');

  useEffect(()=>{if(activeLeague.waiversEnabled===false&&hubTab==='waivers')setHubTab('trades');},[activeLeague.waiversEnabled,hubTab]);
  useEffect(()=>{let cancelled=false;const load=async()=>{const allTeams=await fetchTeamsWithManagersFromDb(activeLeague.id);const own=user?.id?await fetchUserTeamInLeagueFromDb(activeLeague.id,user.id):null;if(cancelled)return;setTeams(allTeams);setMyTeam(own);setCompareA(own?.id||allTeams[0]?.id||'');setCompareB(allTeams.find(t=>t.id!==(own?.id||allTeams[0]?.id))?.id||'');};load();return()=>{cancelled=true};},[activeLeague.id,user?.id]);

  const status=(activeLeague.status||'UPCOMING').replaceAll('_',' ');
  const teamMap=useMemo(()=>new Map(teams.map(t=>[t.id,t])),[teams]);

  return <div className="space-y-8 pb-12">
    <button onClick={onBackToTournament} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[var(--text-secondary)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4"/>Back to tournament</button>
    <section className="av-page-header"><div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><div className="av-eyebrow">Auction league</div><h1 className="mt-2 text-white av-page-title">{activeLeague.name}</h1><div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold normal-case text-[var(--text-muted)]"><span>{status}</span><span>•</span><span>{teams.length}/{activeLeague.maxTeams} teams</span><span>•</span><span>{activeLeague.inviteCode}</span></div></div>{activeLeague.status==='LIVE_AUCTION'&&<button onClick={()=>setCurrentTab('auction')} className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[var(--accent)] px-4 text-[11px] normal-case transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"><Gavel className="h-4 w-4"/>Enter Live Auction</button>}</div></section>

    <div className="overflow-x-auto border border-[var(--border)] bg-[var(--main-surface)] scrollbar-none shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="flex min-w-max">{([['team','My Team',Users],['hub','Tournament Hub',LayoutGrid],['leaderboard','Leaderboard',Trophy],['compare','Compare',ArrowLeftRight]] as const).map(([id,label,Icon])=><button key={id} onClick={()=>setTab(id)} className={`flex min-h-[48px] items-center gap-2 border-b-2 px-4 text-[11px] font-bold normal-case ${tab===id?'border-[var(--accent)] text-white':'border-transparent text-[var(--text-muted)]'}`}><Icon className="h-4 w-4"/>{label}</button>)}</div></div>

    {tab==='team'&&<div className="space-y-5"><AuctionTeamRoster activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setCurrentTab}/><AuctionAI activeLeague={activeLeague} teams={teams} myTeam={myTeam}/></div>}

    {tab==='hub'&&<section className="space-y-4"><div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">League operations</div><h2 className="mt-1 text-white av-card-title">Tournament Hub</h2><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Waivers and real player-for-player trades live here.</p></div><div className="grid grid-cols-2 gap-2 border border-[var(--border)] bg-[var(--main-surface)] p-1 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><button disabled={activeLeague.waiversEnabled===false} onClick={()=>setHubTab('waivers')} className={`min-h-[42px] text-[11px] font-bold normal-case disabled:opacity-35 ${hubTab==='waivers'?'bg-[var(--accent)] text-black':'text-[var(--text-secondary)]'}`}><Shuffle className="mr-2 inline h-4 w-4"/>Waivers</button><button disabled={activeLeague.tradesEnabled===false} onClick={()=>setHubTab('trades')} className={`min-h-[42px] text-[11px] font-bold normal-case disabled:opacity-35 ${hubTab==='trades'?'bg-[var(--accent)] text-black':'text-[var(--text-secondary)]'}`}><ArrowLeftRight className="mr-2 inline h-4 w-4"/>Trades</button></div>{hubTab==='waivers'&&(activeLeague.waiversEnabled===false?<Disabled text="Waivers are disabled by the commissioner."/>:myTeam&&activeLeague.footballCompetitionId?<WaiverBidding leagueId={activeLeague.id} teamId={myTeam.id} budget={Number(myTeam.remaining_waiver_budget||0)} competitionId={activeLeague.footballCompetitionId} sport="FOOTBALL"/>:<Disabled text="Waivers become available when your team and competition are ready."/>)}{hubTab==='trades'&&<TradeCenterPanel leagueId={activeLeague.id} user={user} enabled={activeLeague.tradesEnabled!==false}/>}</section>}

    {tab==='leaderboard'&&<section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6 shadow-[0_18px_35px_rgba(0,0,0,.22)]">{String(activeLeague.sport).toUpperCase()==='FOOTBALL'?<FootballStandings key={activeLeague.id} leagueId={activeLeague.id} teams={teams} h2hSupported={Boolean(activeLeague.footballCompetitionId)}/>:<LeagueFantasyLeaderboard leagueId={activeLeague.id}/>}</section>}

    {tab==='compare'&&<section className="space-y-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">Compare squads</div><h2 className="mt-1 text-white av-card-title">See how teams were built.</h2></div><div className="grid grid-cols-2 border border-[var(--border)] bg-[var(--main-surface)] p-1 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><button onClick={()=>setCompareMode('all')} className={`min-h-[38px] px-3 text-[11px] font-bold normal-case ${compareMode==='all'?'bg-[var(--accent)] text-black':'text-[var(--text-secondary)]'}`}>Squad Board</button><button onClick={()=>setCompareMode('pair')} className={`min-h-[38px] px-3 text-[11px] font-bold normal-case ${compareMode==='pair'?'bg-[var(--accent)] text-black':'text-[var(--text-secondary)]'}`}>Head-to-Head</button></div></div>{compareMode==='all'?<AllTeamsSquadBoard teams={teams} leagueId={activeLeague.id}/>:<><div className="grid gap-3 sm:grid-cols-2"><TeamPicker label="Team A" value={compareA} onChange={setCompareA} teams={teams}/><TeamPicker label="Team B" value={compareB} onChange={setCompareB} teams={teams}/></div><div className="grid gap-3 sm:grid-cols-2"><CompareCard team={teamMap.get(compareA)}/><CompareCard team={teamMap.get(compareB)}/></div></>}</section>}
  </div>;
};

const Stat=({label,value}:{label:string;value:string})=><div className="border border-[var(--border)] bg-[var(--main-surface)] p-4 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-[11px] font-bold normal-case text-[var(--text-muted)]">{label}</div><div className="mt-2 truncate text-xl font-bold text-white">{value}</div></div>;
const Disabled=({text}:{text:string})=><div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">{text}</div>;
const TeamPicker=({label,value,onChange,teams}:{label:string;value:string;onChange:(v:string)=>void;teams:JoinedTeamWithManager[]})=><label className="border border-[var(--border)] bg-[var(--main-surface)] p-4 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><span className="mb-2 block text-[11px] font-bold normal-case text-[var(--text-muted)]">{label}</span><select value={value} onChange={e=>onChange(e.target.value)} className="w-full bg-[var(--secondary-surface)] px-3 py-3 text-sm font-bold text-white focus:border-[#29d39c]">{teams.map(t=><option key={t.id} value={t.id}>{t.team_name}</option>)}</select></label>;
const CompareCard=({team}:{team?:JoinedTeamWithManager})=><div className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]">{team?<><h3 className="text-white av-card-title">{team.team_name}</h3><div className="mt-1 text-xs text-[var(--text-muted)]">@{team.manager_username||'manager'}</div><div className="mt-5 grid grid-cols-2 gap-3"><Stat label="Players" value={String(team.players_count)}/><Stat label="Budget" value={`${team.remaining_budget} CR`}/></div></>:<div className="text-sm text-[var(--text-muted)]">Select a team.</div>}</div>;
