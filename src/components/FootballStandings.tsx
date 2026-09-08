import React, { useState } from 'react';
import { JoinedTeamWithManager } from '../lib/db';
import { useFootballGrades } from '../lib/useFootballGrades';
import { FootballH2H } from './FootballH2H';
import { LeagueFantasyLeaderboard } from './LeagueFantasyLeaderboard';
import { PowerRankings } from './FootballGrades';

export function FootballStandings({ leagueId, teams, h2hSupported = true }: { leagueId: string; teams: JoinedTeamWithManager[]; h2hSupported?: boolean }) {
  const [tab, setTab] = useState('OVERALL');
  const { report, error, loading } = useFootballGrades(leagueId);
  const powerAvailable = Boolean(report?.grades.length);
  const active = (tab === 'POWER' && !powerAvailable) || (tab === 'H2H' && !h2hSupported) ? 'OVERALL' : tab;
  const tabs = [['OVERALL', 'Overall'], ...(h2hSupported ? [['H2H','H2H']] : []), ...(powerAvailable ? [['POWER','Power Rankings']] : [])];
  return <div>
    <div className="mb-5 flex flex-wrap gap-1 rounded-none border border-[#17305e] bg-[#0a1f45] p-1" role="group" aria-label="Standings views">{tabs.map(([id,label]) => <button key={id} onClick={()=>setTab(id)} aria-pressed={active===id} className={`min-h-[40px] rounded-none px-4 text-xs font-semibold ${active===id ? 'bg-[#29d39c] text-[#06253c]' : 'text-[#a8b4ca] hover:text-white'}`}>{label}</button>)}</div>
    {!loading && !powerAvailable && (error || Boolean(report?.unavailable.length)) && <aside className="mb-5 rounded-none border border-[#17305e]/60 bg-[#0a1f45] p-4 text-sm text-[#a8b4ca]" aria-label="Power Rankings availability">
      <p className="font-semibold text-[#f5f8ff] text-[13px] leading-6">Power Rankings unavailable</p>
      <p className="mt-1">{error || 'Waiting for sufficient squad and recorded performance data. No grades have been generated.'}</p>
      {report && report.unavailable.length > 0 && <details className="mt-3 text-xs"><summary className="cursor-pointer text-[#a8b4ca]">View team requirements</summary><ul className="mt-2 space-y-2">{report.unavailable.map(team => <li key={team.teamId} className="break-words"><span className="font-semibold">{team.teamName}:</span> {team.reason}</li>)}</ul></details>}
    </aside>}
    {active === 'OVERALL' && <LeagueFantasyLeaderboard key={leagueId} leagueId={leagueId}/>}
    {active === 'H2H' && <FootballH2H key={leagueId} leagueId={leagueId} teams={teams}/>}
    {active === 'POWER' && report && <PowerRankings key={leagueId} report={report}/>}
  </div>;
}
