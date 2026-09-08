import React, { useState } from 'react';
import { ArrowRight, Key, Plus, ShieldCheck, Trophy, Users } from 'lucide-react';
import { League } from '../types';
import { UpcomingFixtures } from './UpcomingFixtures';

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
  const selectedLeague = leagues.find((league) => league.id === activeLeagueId) ?? leagues[0] ?? null;

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenJoinLeague(joinCode.trim() || undefined);
  };

  return (
    <div className="mx-auto max-w-[1512px] space-y-8 pb-8">
      <header className="av-page-header flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[var(--text-muted)]">
            <Trophy className="h-4 w-4" />
            <span className="text-[11px] font-semibold normal-case tracking-normal">League Hub</span>
          </div>
          <h1 className="text-[var(--text-primary)] av-page-title">Your leagues</h1>
          <p className="mt-2 max-w-2xl text-[var(--text-secondary)] text-[13px] leading-6">
            Manage competitions, switch rooms, and enter active auction or draft sessions.
          </p>
        </div>

        <div className="flex w-full gap-2 md:w-auto">
          <button
            onClick={() => onOpenJoinLeague()}
            className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-none border border-[var(--border)] bg-[var(--surface-raised,var(--secondary-surface))] px-4 text-sm font-medium text-[var(--text-primary)] transition hover:border-[#29d39c] md:flex-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
          >
            <Key className="h-4 w-4" />
            Join league
          </button>
          <button
            onClick={onOpenCreateLeague}
            className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-none bg-[var(--accent)] px-4 text-sm transition hover:bg-[var(--accent-hover)] md:flex-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"
          >
            <Plus className="h-4 w-4" />
            Create league
          </button>
        </div>
      </header>

      <section className="rounded-none border border-[var(--border)] bg-[var(--main-surface)] p-4 sm:p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-[var(--text-primary)] av-card-title">Join with invite code</h2>
            <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Enter the private code shared by the league commissioner.</p>
          </div>
          <form onSubmit={handleJoinByCode} className="flex w-full flex-col gap-2 sm:flex-row lg:max-w-xl">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Enter invite code"
              className="min-h-[42px] flex-1 rounded-none border border-[var(--border)] bg-[var(--canvas)] px-3.5 [font-family:var(--font-body)] tabular-nums text-sm tracking-normal text-[var(--text-primary)] outline-none transition placeholder:font-sans placeholder:tracking-normal placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:border-[#29d39c]"
            />
            <button
              type="submit"
              className="min-h-[42px] rounded-none border border-[var(--border)] bg-[var(--secondary-surface)] px-5 text-sm font-medium text-[var(--text-primary)] transition hover:border-[#29d39c] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
            >
              Join
            </button>
          </form>
        </div>
      </section>

      <div className="flex items-center justify-between">
        <h2 className="text-[var(--text-primary)] av-card-title">All leagues</h2>
        <span className="text-xs tabular-nums text-[var(--text-muted)]">{leagues.length} total</span>
      </div>

      {leagues.length === 0 ? (
        <div className="rounded-none border border-dashed border-[var(--border)] bg-[var(--main-surface)] px-6 py-14 text-center shadow-[0_18px_35px_rgba(0,0,0,.22)]">
          <ShieldCheck className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <h2 className="mt-4 text-[var(--text-primary)] av-card-title">No leagues yet</h2>
          <p className="mt-1 text-[var(--text-secondary)] text-[13px] leading-6">Create a league or join one with an invite code.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {leagues.map((league) => {
            const isActive = league.id === activeLeagueId;
            const isLive = league.status === 'LIVE_AUCTION';
            const isDraft = league.mode === 'DRAFT';

            return (
              <article
                key={league.id}
                className={`rounded-none border bg-[var(--main-surface)] p-5 transition sm:p-6 shadow-[0_18px_35px_rgba(0,0,0,.22)] ${
                  isActive
                    ? 'border-[var(--accent)]/70'
                    : 'border-[var(--border)] hover:border-[#29d39c]'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">{league.sport}</span>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">{isDraft ? 'Draft' : 'Auction'}</span>
                    </div>
                    <h3 className="truncate text-[var(--text-primary)] av-card-title">{league.name}</h3>
                    <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">
                      Invite code <span className="ml-1 [font-family:var(--font-body)] tabular-nums text-[var(--text-secondary)]">{league.inviteCode}</span>
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold normal-case tracking-normal ${
                      isLive
                        ? 'border-[var(--critical)]/40 bg-[var(--critical)]/5 text-[var(--critical)]'
                        : isActive
                          ? 'border-[var(--accent)]/40 bg-[var(--accent)]/5 text-[var(--accent)]'
                          : 'border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                  >
                    {league.status.replaceAll('_', ' ')}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-3 divide-x divide-[var(--border)] border-y border-[var(--border)] py-3">
                  <div className="px-3 first:pl-0">
                    <div className="text-[11px] text-[var(--text-muted)]">Purse</div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">{league.totalBudgetPerTeam}</div>
                  </div>
                  <div className="px-3">
                    <div className="text-[11px] text-[var(--text-muted)]">Squad limit</div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">{league.maxSquadSize}</div>
                  </div>
                  <div className="px-3 pr-0">
                    <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]"><Users className="h-3 w-3" /> Teams</div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">{league.teamsCount}/{league.maxTeams}</div>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <button
                    onClick={() => {
                      setActiveLeagueId(league.id);
                      setCurrentTab('lobby');
                    }}
                    className={`min-h-[40px] flex-1 rounded-none border px-4 text-sm font-medium transition ${
                      isActive
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--canvas)]'
                        : 'border-[var(--border)] bg-[var(--secondary-surface)] text-[var(--text-primary)] hover:border-[#29d39c]'
                    }`}
                  >
                    {isActive ? 'Active league' : 'Open league'}
                  </button>

                  <button
                    onClick={() => {
                      setActiveLeagueId(league.id);
                      setCurrentTab(isLive ? 'auction' : isDraft ? 'draft' : 'lobby');
                    }}
                    className="flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-none border border-[var(--border)] bg-transparent px-4 text-sm font-medium text-[var(--text-primary)] transition hover:border-[#29d39c] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                  >
                    {isLive ? 'Enter auction' : isDraft ? 'Enter draft' : 'Enter room'}
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <UpcomingFixtures league={selectedLeague} />
    </div>
  );
};
