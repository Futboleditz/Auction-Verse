import React, { useState } from 'react';
import { ArrowRight, Key, Plus, ShieldCheck, Trophy, Users } from 'lucide-react';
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
    onOpenJoinLeague(joinCode.trim() || undefined);
  };

  return (
    <div className="space-y-5">
      <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="p-5 sm:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-[var(--accent)] mb-3">
              <Trophy className="w-4 h-4" />
              <span className="text-[10px] uppercase tracking-[0.2em] font-black">League Hub</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-[-0.04em] text-[var(--text-primary)] leading-none">Your Competitions</h1>
            <p className="mt-3 text-sm text-[var(--text-secondary)] max-w-2xl">Create private leagues, switch between rooms, and enter live auction or draft sessions from one command center.</p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
            <button onClick={() => onOpenJoinLeague()} className="min-h-[44px] px-4 border border-[var(--border)] bg-[var(--secondary-surface)] hover:border-[var(--accent)] text-[var(--text-primary)] text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors">
              <Key className="w-4 h-4 text-[var(--accent)]" /> Join League
            </button>
            <button onClick={onOpenCreateLeague} className="min-h-[44px] px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--canvas)] text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors">
              <Plus className="w-4 h-4" /> Create League
            </button>
          </div>
        </div>
      </section>

      <section className="grid lg:grid-cols-[1fr_auto] gap-0 border border-[var(--border)] bg-[var(--main-surface)]">
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <Key className="w-4 h-4 text-[var(--accent)]" />
            <span className="text-[10px] uppercase tracking-[0.18em] font-black text-[var(--text-primary)]">Enter Invite Code</span>
          </div>
          <form onSubmit={handleJoinByCode} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="VERSE2026"
              className="flex-1 min-h-[46px] px-4 bg-[var(--canvas)] border border-[var(--border)] focus:border-[var(--accent)] outline-none text-[var(--text-primary)] font-mono font-black tracking-[0.18em] text-sm uppercase"
            />
            <button type="submit" className="min-h-[46px] px-6 bg-[var(--secondary-surface)] hover:bg-[var(--raised-surface)] border border-[var(--border)] text-[var(--accent)] text-xs font-black uppercase tracking-wider">Join Room</button>
          </form>
        </div>
        <div className="hidden lg:flex items-center px-6 border-l border-[var(--border)] text-center">
          <div>
            <div className="text-3xl font-black text-[var(--text-primary)]">{leagues.length}</div>
            <div className="text-[9px] uppercase tracking-[0.18em] font-black text-[var(--text-muted)]">Total Leagues</div>
          </div>
        </div>
      </section>

      {leagues.length === 0 ? (
        <div className="border border-dashed border-[var(--border)] bg-[var(--main-surface)] p-10 sm:p-14 text-center">
          <ShieldCheck className="w-9 h-9 text-[var(--accent)] mx-auto mb-4" />
          <h2 className="text-2xl font-black uppercase tracking-tight text-[var(--text-primary)]">No leagues yet</h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">Create one or join using an invite code to get started.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {leagues.map((league) => {
            const isActive = league.id === activeLeagueId;
            const isLive = league.status === 'LIVE_AUCTION';
            const isDraft = league.mode === 'DRAFT';

            return (
              <article key={league.id} className={`relative overflow-hidden border bg-[var(--main-surface)] transition-colors ${isActive ? 'border-[var(--accent)]' : 'border-[var(--border)] hover:border-[var(--text-muted)]'}`}>
                {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-[var(--accent)]" />}

                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-3">
                        <span className="text-[9px] font-black uppercase tracking-[0.16em] text-[var(--accent)]">{league.sport}</span>
                        <span className="w-1 h-1 rounded-full bg-[var(--text-muted)]" />
                        <span className="text-[9px] font-black uppercase tracking-[0.16em] text-[var(--text-muted)]">{isDraft ? 'Draft' : 'Auction'}</span>
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-[-0.03em] text-[var(--text-primary)] truncate">{league.name}</h2>
                      <p className="mt-1 text-[10px] uppercase tracking-widest text-[var(--text-muted)]">Code <span className="text-[var(--text-primary)] font-mono font-black ml-1">{league.inviteCode}</span></p>
                    </div>

                    <span className={`shrink-0 text-[9px] font-black uppercase tracking-[0.14em] px-2.5 py-1.5 border ${isLive ? 'border-[var(--critical)] text-[var(--critical)] bg-[color-mix(in_srgb,var(--critical)_8%,transparent)]' : isActive ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>
                      {league.status.replaceAll('_', ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 mt-6 border-y border-l border-[var(--border)]">
                    <div className="p-3 sm:p-4 border-r border-[var(--border)]">
                      <div className="text-[8px] uppercase tracking-[0.15em] font-black text-[var(--text-muted)]">Purse</div>
                      <div className="mt-1.5 text-base sm:text-lg font-black text-[var(--text-primary)]">{league.totalBudgetPerTeam}</div>
                    </div>
                    <div className="p-3 sm:p-4 border-r border-[var(--border)]">
                      <div className="text-[8px] uppercase tracking-[0.15em] font-black text-[var(--text-muted)]">Squad</div>
                      <div className="mt-1.5 text-base sm:text-lg font-black text-[var(--text-primary)]">{league.maxSquadSize}</div>
                    </div>
                    <div className="p-3 sm:p-4 border-r border-[var(--border)]">
                      <div className="text-[8px] uppercase tracking-[0.15em] font-black text-[var(--text-muted)] flex items-center gap-1"><Users className="w-3 h-3" /> Teams</div>
                      <div className="mt-1.5 text-base sm:text-lg font-black text-[var(--accent)]">{league.teamsCount}/{league.maxTeams}</div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-col sm:flex-row gap-2">
                    <button
                      onClick={() => {
                        setActiveLeagueId(league.id);
                        setCurrentTab('lobby');
                      }}
                      className={`flex-1 min-h-[44px] px-4 text-[10px] font-black uppercase tracking-wider border transition-colors ${isActive ? 'bg-[var(--accent)] text-[var(--canvas)] border-[var(--accent)]' : 'bg-[var(--secondary-surface)] text-[var(--text-primary)] border-[var(--border)] hover:border-[var(--accent)]'}`}
                    >
                      {isActive ? 'Active League' : 'Open League'}
                    </button>

                    <button
                      onClick={() => {
                        setActiveLeagueId(league.id);
                        setCurrentTab(isLive ? 'auction' : isDraft ? 'draft' : 'lobby');
                      }}
                      className="flex-1 min-h-[44px] px-4 text-[10px] font-black uppercase tracking-wider border border-[var(--border)] bg-[var(--canvas)] hover:border-[var(--accent)] text-[var(--accent)] flex items-center justify-center gap-2 transition-colors"
                    >
                      {isLive ? 'Enter Auction' : isDraft ? 'Enter Draft' : 'Enter Room'} <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
