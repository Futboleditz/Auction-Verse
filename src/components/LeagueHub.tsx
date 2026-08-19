import React, { useState } from 'react';
import { Trophy, Plus, Users, Key, ArrowRight, ShieldCheck } from 'lucide-react';
import { League } from '../types';

interface LeagueHubProps {
  leagues: League[];
  activeLeagueId: string;
  setActiveLeagueId: (id: string) => void;
  onOpenCreateLeague: () => void;
  onOpenJoinLeague: (code?: string) => void;
  setCurrentTab: (tab: string) => void;
}

export const LeagueHub: React.FC<LeagueHubProps> = ({
  leagues,
  activeLeagueId,
  setActiveLeagueId,
  onOpenCreateLeague,
  onOpenJoinLeague,
  setCurrentTab,
}) => {
  const [joinCode, setJoinCode] = useState('');

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim()) {
      onOpenJoinLeague(joinCode.trim());
    } else {
      onOpenJoinLeague();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h2 className="text-xl font-extrabold text-slate-100">League Hub</h2>
          <p className="text-xs text-slate-400">Manage your private fantasy leagues and join rival rooms</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onOpenJoinLeague()}
            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold px-4 py-2.5 rounded-xl text-xs border border-slate-700 transition-all cursor-pointer min-h-[38px]"
          >
            <Key className="w-4 h-4" />
            <span>Join League</span>
          </button>
          <button
            onClick={onOpenCreateLeague}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2.5 rounded-xl text-xs transition-all cursor-pointer min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>Create New League</span>
          </button>
        </div>
      </div>

      {/* Join League Code Input Box */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3 max-w-xl">
        <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <Key className="w-4 h-4 text-amber-400" />
          <span>Join League via Invite Code</span>
        </h3>
        <form onSubmit={handleJoinByCode} className="flex gap-2 text-xs font-semibold">
          <input
            type="text"
            placeholder="Enter invite code (e.g. VERSE2026)"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            className="flex-1 bg-slate-950 text-slate-100 p-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono tracking-wider"
          />
          <button
            type="submit"
            className="bg-slate-800 hover:bg-slate-700 text-amber-400 px-5 rounded-xl font-bold border border-slate-700 cursor-pointer"
          >
            Join
          </button>
        </form>
      </div>

      {/* Leagues List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {leagues.map((league) => {
          const isActive = league.id === activeLeagueId;

          return (
            <div
              key={league.id}
              className={`p-6 rounded-2xl border transition-all ${
                isActive
                  ? 'bg-slate-900 border-amber-500/40 ring-1 ring-amber-500/20 shadow-xl'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-amber-400 uppercase tracking-wider">
                    {league.sport}
                  </span>
                  <h3 className="text-base font-extrabold text-slate-100 mt-1">{league.name}</h3>
                  <p className="text-xs text-slate-400">Invite Code: <span className="font-mono text-amber-300">{league.inviteCode}</span></p>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                    league.status === 'LIVE_AUCTION'
                      ? 'bg-red-500/10 text-red-400 border border-red-500/30 animate-pulse'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {league.status.replace('_', ' ')}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-950 p-3 rounded-xl text-center text-xs my-4">
                <div>
                  <span className="text-[10px] text-slate-500 block">Purse/Team</span>
                  <span className="font-bold text-slate-200">${league.totalBudgetPerTeam}M</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Squad Limit</span>
                  <span className="font-bold text-slate-200">{league.maxSquadSize}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Teams</span>
                  <span className="font-bold text-amber-400">{league.teamsCount}/{league.maxTeams}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800 gap-2">
                <button
                  onClick={() => {
                    setActiveLeagueId(league.id);
                    setCurrentTab('lobby');
                  }}
                  className={`text-xs font-bold px-3 py-2 rounded-xl transition-all min-h-[38px] ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                >
                  {isActive ? 'Active Lobby' : 'Open Lobby'}
                </button>

                <button
                  onClick={() => {
                    setActiveLeagueId(league.id);
                    if (league.status === 'LIVE_AUCTION') {
                      setCurrentTab('auction');
                    } else {
                      setCurrentTab('lobby');
                    }
                  }}
                  className="text-xs text-amber-400 hover:underline font-semibold flex items-center gap-1 min-h-[38px] px-2"
                >
                  Enter Room <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
