import React, { useState } from 'react';
import { JoinedTeamWithManager } from '../lib/db';
import { useFootballGrades } from '../lib/useFootballGrades';
import { FootballH2H } from './FootballH2H';
import { LeagueFantasyLeaderboard } from './LeagueFantasyLeaderboard';
import { PowerRankings } from './FootballGrades';

export function FootballStandings({ leagueId, teams, h2hSupported = true }: { leagueId: string; teams: JoinedTeamWithManager[]; h2hSupported?: boolean }) {
  const [tab, setTab] = useState('OVERALL');
  const { report } = useFootballGrades(leagueId);
  const powerAvailable = Boolean(report?.grades.length);
  const active = (tab === 'POWER' && !powerAvailable) || (tab === 'H2H' && !h2hSupported) ? 'OVERALL' : tab;
  const tabs = [['OVERALL', 'Overall'], ...(h2hSupported ? [['H2H','H2H']] : []), ...(powerAvailable ? [['POWER','Power Rankings']] : [])];
  return <div>
    <div className="mb-5 flex flex-wrap gap-1 rounded-lg border border-slate-700 bg-[#131d29] p-1" role="group" aria-label="Standings views">{tabs.map(([id,label]) => <button key={id} onClick={()=>setTab(id)} aria-pressed={active===id} className={`min-h-[40px] rounded-md px-4 text-xs font-semibold ${active===id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}>{label}</button>)}</div>
    {active === 'OVERALL' && <LeagueFantasyLeaderboard key={leagueId} leagueId={leagueId}/>}
    {active === 'H2H' && <FootballH2H key={leagueId} leagueId={leagueId} teams={teams}/>}
    {active === 'POWER' && report && <PowerRankings key={leagueId} report={report}/>}
  </div>;
}
