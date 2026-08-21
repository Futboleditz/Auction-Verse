import React, { useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, BookOpen, CalendarDays, Gavel, LogIn, Plus, Radio, Trophy, Users } from 'lucide-react';
import { DbLeague, fetchUserLeaguesFromDb } from '../lib/db';

export type TournamentSelection = {
  id: string;
  name: string;
  seasonLabel: string | null;
  status: 'LIVE' | 'UPCOMING' | 'COMPLETED';
  isLaunchAvailable: boolean;
};

interface TournamentPageProps {
  tournament: TournamentSelection;
  user: SupabaseUser | null;
  onBack: () => void;
  onCreateLeague: () => void;
  onJoinLeague: () => void;
  setCurrentTab: (tab: string) => void;
  setActiveLeagueId: (id: string) => void;
}

type MainTab = 'auctions' | 'drafts' | 'fantasy' | 'fixtures' | 'rules';
type AuctionSubTab = 'yours' | 'active';

const statusClass: Record<TournamentSelection['status'], string> = {
  LIVE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
  UPCOMING: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  COMPLETED: 'border-slate-600 bg-slate-800 text-slate-300',
};

export const TournamentPage: React.FC<TournamentPageProps> = ({
  tournament,
  user,
  onBack,
  onCreateLeague,
  onJoinLeague,
  setCurrentTab,
  setActiveLeagueId,
}) => {
  const [tab, setTab] = useState<MainTab>('auctions');
  const [auctionSubTab, setAuctionSubTab] = useState<AuctionSubTab>('yours');
  const [userLeagues, setUserLeagues] = useState<DbLeague[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const leagues = user?.id ? await fetchUserLeaguesFromDb(user.id) : [];
        if (!cancelled) setUserLeagues(leagues || []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [user?.id]);

  const tournamentLeagues = useMemo(
    () => userLeagues.filter((league) => league.football_competition_id === tournament.id),
    [userLeagues, tournament.id],
  );

  const auctionLeagues = useMemo(
    () => tournamentLeagues.filter((league) => (league.mode || 'AUCTION') === 'AUCTION'),
    [tournamentLeagues],
  );

  const draftLeagues = useMemo(
    () => tournamentLeagues.filter((league) => league.mode === 'DRAFT'),
    [tournamentLeagues],
  );

  const activeAuctionLeagues = useMemo(
    () => auctionLeagues.filter((league) => ['UPCOMING', 'LOBBY', 'LIVE_AUCTION', 'SEASON_ACTIVE'].includes(league.status)),
    [auctionLeagues],
  );

  const openLeague = (league: DbLeague, destination: 'auction' | 'draft' | 'lobby' = 'lobby') => {
    setActiveLeagueId(league.id);
    if (destination === 'auction' && league.status === 'LIVE_AUCTION') setCurrentTab('auction');
    else if (destination === 'draft') setCurrentTab('draft');
    else setCurrentTab('lobby');
  };

  const actionsEnabled = tournament.status === 'LIVE' && tournament.isLaunchAvailable;

  return (
    <div className="space-y-5 pb-12">
      <button onClick={onBack} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[var(--text-secondary)] transition hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to tournaments
      </button>

      <section className="overflow-hidden border border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_auto] lg:items-end lg:p-8">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`border px-2 py-1 text-[8px] font-black uppercase tracking-[0.14em] ${statusClass[tournament.status]}`}>{tournament.status}</span>
              <span className="text-[9px] font-black uppercase tracking-[0.16em] text-[var(--text-muted)]">Football</span>
            </div>
            <h1 className="mt-4 text-3xl font-black tracking-[-0.04em] text-white sm:text-5xl">{tournament.name}</h1>
            <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
              {tournament.seasonLabel || 'Current season'}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              onClick={onCreateLeague}
              disabled={!actionsEnabled}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-[#080a08] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Plus className="h-4 w-4" /> Create League
            </button>
            <button
              onClick={onJoinLeague}
              disabled={!actionsEnabled}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <LogIn className="h-4 w-4" /> Join League
            </button>
          </div>
        </div>

        {!actionsEnabled && (
          <div className="border-t border-[var(--border)] px-5 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)] sm:px-7 lg:px-8">
            {tournament.status === 'UPCOMING' ? 'Create and Join unlock when this tournament goes live.' : 'This tournament is archived.'}
          </div>
        )}
      </section>

      <div className="overflow-x-auto border border-[var(--border)] bg-[var(--main-surface)] scrollbar-none">
        <div className="flex min-w-max">
          {([
            ['auctions', 'Auctions', Gavel],
            ['drafts', 'Drafts', Users],
            ['fantasy', 'Fantasy Points', Trophy],
            ['fixtures', 'Fixtures', CalendarDays],
            ['rules', 'Rules', BookOpen],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex min-h-[48px] items-center gap-2 border-b-2 px-4 text-[10px] font-black uppercase tracking-[0.09em] transition ${tab === id ? 'border-[var(--accent)] text-white' : 'border-transparent text-[var(--text-muted)] hover:text-white'}`}
            >
              <Icon className={`h-4 w-4 ${tab === id ? 'text-[var(--accent)]' : ''}`} /> {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'auctions' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[9px] font-black uppercase tracking-[0.16em] text-[var(--accent)]">Auction mode</div>
              <h2 className="mt-1 text-2xl font-black text-white">Auction leagues</h2>
            </div>
            <Radio className="h-5 w-5 text-[var(--accent)]" />
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-none border border-[var(--border)] bg-[var(--main-surface)] p-1">
            <button onClick={() => setAuctionSubTab('yours')} className={`min-h-[40px] px-3 text-[10px] font-black uppercase tracking-[0.08em] ${auctionSubTab === 'yours' ? 'bg-[var(--accent)] text-[#080a08]' : 'text-[var(--text-secondary)]'}`}>Your Auctions</button>
            <button onClick={() => setAuctionSubTab('active')} className={`min-h-[40px] px-3 text-[10px] font-black uppercase tracking-[0.08em] ${auctionSubTab === 'active' ? 'bg-[var(--accent)] text-[#080a08]' : 'text-[var(--text-secondary)]'}`}>Active</button>
          </div>

          {loading ? (
            <div className="h-36 animate-pulse border border-[var(--border)] bg-[var(--main-surface)]" />
          ) : (
            <LeagueList
              leagues={auctionSubTab === 'yours' ? auctionLeagues : activeAuctionLeagues}
              emptyText={auctionSubTab === 'yours' ? 'You have not joined an auction league in this tournament yet.' : 'You have no active auction leagues in this tournament.'}
              onOpen={(league) => openLeague(league, 'lobby')}
            />
          )}
        </section>
      )}

      {tab === 'drafts' && (
        <section className="space-y-4">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.16em] text-[var(--accent)]">Draft mode</div>
            <h2 className="mt-1 text-2xl font-black text-white">Your draft leagues</h2>
          </div>
          <LeagueList leagues={draftLeagues} emptyText="You have not joined a draft league in this tournament yet." onOpen={(league) => openLeague(league, 'draft')} />
        </section>
      )}

      {tab === 'fantasy' && (
        <InfoPanel title="Fantasy Points" text="Tournament-wide fantasy points will live here. Until the tournament-level feed is wired, open one of your leagues to view its current fantasy scoring." />
      )}

      {tab === 'fixtures' && (
        <InfoPanel title="Fixtures" text="Real-world fixtures for this tournament will live here. This section is intentionally separate from league-specific squads, standings, waivers and trades." />
      )}

      {tab === 'rules' && (
        <section className="grid gap-3 lg:grid-cols-2">
          <div className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.1em] text-[var(--accent)]"><Gavel className="h-4 w-4" /> Auction mode</div>
            <h3 className="mt-3 text-lg font-black text-white">Auction rules</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Live or manual auction, configurable squad size and budget, followed by league management features such as waivers and trades when enabled by the commissioner.</p>
          </div>
          <div className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.1em] text-[var(--accent)]"><Users className="h-4 w-4" /> Draft mode</div>
            <h3 className="mt-3 text-lg font-black text-white">Draft rules</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Snake-draft based squad building with turn order and timers. League-specific scoring and roster settings remain visible once the league is opened.</p>
          </div>
        </section>
      )}
    </div>
  );
};

const LeagueList = ({ leagues, emptyText, onOpen }: { leagues: DbLeague[]; emptyText: string; onOpen: (league: DbLeague) => void }) => {
  if (!leagues.length) return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-7 text-sm text-[var(--text-muted)]">{emptyText}</div>;
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {leagues.map((league) => (
        <button key={league.id} onClick={() => onOpen(league)} className="border border-[var(--border)] bg-[var(--main-surface)] p-5 text-left transition hover:border-[var(--accent)]/50 hover:bg-[var(--secondary-surface)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-lg font-black text-white">{league.name}</div>
              <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">{(league.status || 'UPCOMING').replaceAll('_', ' ')}</div>
            </div>
            <span className="border border-[var(--border)] px-2 py-1 text-[8px] font-black uppercase tracking-[0.08em] text-[var(--accent)]">Open</span>
          </div>
        </button>
      ))}
    </div>
  );
};

const InfoPanel = ({ title, text }: { title: string; text: string }) => (
  <section className="border border-[var(--border)] bg-[var(--main-surface)] p-6 sm:p-8">
    <h2 className="text-2xl font-black text-white">{title}</h2>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">{text}</p>
  </section>
);
